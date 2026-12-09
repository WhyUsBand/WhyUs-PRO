// WhyUs PRO – týmová databáze (Supabase)
// Každý počítač má celou knihovnu u sebe (funguje i bez internetu). Tento modul ji
// průběžně slaďuje se sdílenou databází týmu: písně, sety, pozadí, pohotovost a historii hraní.
// Videa a obrázky se nesdílí (jsou velké) a token Planning Center zůstává jen na tomto počítači.
'use strict';
const crypto = require('crypto');

const SQL = `-- WhyUs PRO: tabulka pro sdílenou knihovnu týmu (spustit jednou v Supabase → SQL Editor)
create table if not exists public.whyus_items (
  team text not null,
  kind text not null,
  id   text not null,
  data jsonb,
  t    bigint not null default 0,
  del  boolean not null default false,
  primary key (team, kind, id)
);
alter table public.whyus_items enable row level security;
drop policy if exists whyus_team on public.whyus_items;
create policy whyus_team on public.whyus_items for all to anon
  using (team = coalesce(current_setting('request.headers', true)::json->>'x-team', ''))
  with check (team = coalesce(current_setting('request.headers', true)::json->>'x-team', ''));
grant select, insert, update, delete on public.whyus_items to anon;
`;

const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const stable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
const hOf = o => hash(stable(o)).slice(0, 16);

// Druhy položek a kde jsou v databázi programu
const KINDS = { song: 'lib', set: 'sets', bg: 'bgs' };

function makeInvite(c) { return 'WHYUS-' + Buffer.from(JSON.stringify({ u: c.url, k: c.key, c: c.code })).toString('base64url'); }
function readInvite(s) {
  const t = String(s || '').trim().replace(/^WHYUS-/, '');
  const j = JSON.parse(Buffer.from(t, 'base64url').toString('utf8'));
  if (!j.u || !j.k || !j.c) throw new Error('Pozvánka je neúplná.');
  return { url: j.u, key: j.k, code: j.c };
}
const newCode = () => crypto.randomBytes(15).toString('base64url');
const normUrl = u => { let s = String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''); if (s && !/^https?:\/\//.test(s)) s = 'https://' + s; return s; };

function client(c) {
  const team = hash('whyus:' + c.code);
  const headers = { apikey: c.key, 'x-team': team, 'Content-Type': 'application/json', Accept: 'application/json' };
  if (!/^sb_/.test(c.key)) headers.Authorization = 'Bearer ' + c.key; // starší „anon“ klíč je JWT
  const base = normUrl(c.url) + '/rest/v1/whyus_items';
  async function req(method, q, body, extra) {
    let r;
    try { r = await fetch(base + q, { method, headers: Object.assign({}, headers, extra || {}), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) }); }
    catch (e) { throw new Error('Nepodařilo se spojit s databází týmu (' + ((e.cause && e.cause.code) || e.name || e.message) + ').'); }
    const txt = await r.text();
    if (!r.ok) {
      let msg = txt; try { const j = JSON.parse(txt); msg = j.message || j.msg || j.error || txt; } catch (e) {}
      if (r.status === 404 || /whyus_items/.test(msg) && /exist|find|schema cache/i.test(msg)) throw Object.assign(new Error('V databázi chybí tabulka. Spusťte jednou SQL z nastavení týmu.'), { code: 'NOTABLE' });
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Databáze odmítla přístup – zkontrolujte adresu a klíč, nebo znovu spusťte SQL.'), { code: 'AUTH' });
      if (r.status === 540 || r.status === 503) throw new Error('Databáze týmu je uspaná nebo nedostupná. Majitel ji probudí v Supabase tlačítkem Restore/Resume.');
      throw new Error('Databáze týmu vrátila chybu ' + r.status + ': ' + String(msg).slice(0, 160));
    }
    return txt ? JSON.parse(txt) : null;
  }
  return {
    team,
    async all() {
      const out = []; const step = 1000;
      for (let from = 0; ; from += step) {
        const rows = await req('GET', `?team=eq.${team}&select=kind,id,data,t,del&order=kind,id`, null, { Range: `${from}-${from + step - 1}`, 'Range-Unit': 'items' });
        out.push(...rows); if (rows.length < step) break;
      }
      return out;
    },
    async put(rows) {
      for (let i = 0; i < rows.length; i += 200) {
        await req('POST', '?on_conflict=team,kind,id', rows.slice(i, i + 200).map(r => Object.assign({ team }, r)), { Prefer: 'resolution=merge-duplicates,return=minimal' });
      }
    }
  };
}

/*
  Slaďování: každá položka (píseň, set, pozadí, pohotovost) má čas poslední změny.
  Novější verze vyhrává. Smazání se pamatuje (náhrobek), aby se položka nevrátila.
  Historie hraní se nesčítá „kdo dřív“, ale slučuje (data hraní ze všech počítačů).
*/
async function sync({ cfg, db, meta, history, now = Date.now() }) {
  const cl = client(cfg);
  const rows = await cl.all();
  const R = new Map(rows.map(r => [r.kind + ':' + r.id, r]));
  const out = { db: JSON.parse(JSON.stringify(db || {})), metaT: {}, metaDel: {}, history: JSON.parse(JSON.stringify(history || {})), push: [], pulled: 0, pushed: 0, changed: false, histChanged: false };
  const D = out.db; for (const col of Object.values(KINDS)) D[col] = D[col] || [];
  const tOf = k => (meta.items[k] && meta.items[k].t) || 0;
  const local = new Map();
  for (const [kind, col] of Object.entries(KINDS)) D[col].forEach((it, i) => local.set(kind + ':' + it.id, { kind, col, it }));
  local.set('ready:main', { kind: 'ready', it: { id: 'main', ids: D.ready || [] } });

  for (const [k, r] of R) {
    if (r.kind === 'hist') continue;
    const L = local.get(k), tL = L ? tOf(k) : 0, tDel = meta.del[k] || 0;
    if (r.del) {
      if (L && r.t > tL) { removeLocal(D, L); out.metaDel[k] = r.t; out.changed = true; out.pulled++; }
      else if (L && tL > r.t) { out.push.push({ kind: r.kind, id: r.id, data: L.it, t: tL, del: false }); }
      continue;
    }
    if (!L) {
      if (tDel >= r.t) out.push.push({ kind: r.kind, id: r.id, data: null, t: tDel, del: true });
      else if (KINDS[r.kind] || r.kind === 'ready') { addLocal(D, r); out.metaT[k] = r.t; out.changed = true; out.pulled++; }
      continue;
    }
    if (hOf(L.it) === hOf(r.data)) { if (r.t > tL) out.metaT[k] = r.t; continue; }
    if (r.t > tL) { replaceLocal(D, L, r); out.metaT[k] = r.t; out.changed = true; out.pulled++; }
    else out.push.push({ kind: L.kind, id: L.it.id, data: L.it, t: tL || now, del: false });
  }
  for (const [k, L] of local) if (!R.has(k)) {
    if (k === 'ready:main' && !L.it.ids.length && !tOf(k)) continue;
    out.push.push({ kind: L.kind, id: L.it.id, data: L.it, t: tOf(k) || now, del: false });
  }
  for (const [k, t] of Object.entries(meta.del)) if (!R.has(k) && !local.has(k)) { const [kind, id] = k.split(/:(.*)/s); out.push.push({ kind, id, data: null, t, del: true }); }

  // historie hraní: sjednocení dat
  const H = out.history, remoteH = new Map(rows.filter(r => r.kind === 'hist' && !r.del && IDRE.test(String(r.id)) && r.id !== '__proto__').map(r => [r.id, ((r.data && Array.isArray(r.data.d)) ? r.data.d : []).filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))]));
  for (const id of new Set([...Object.keys(H), ...remoteH.keys()])) {
    const mine = H[id] || [], theirs = remoteH.get(id) || [];
    const all = [...new Set([...mine, ...theirs])].sort().slice(-60), key = a => [...new Set(a)].sort().slice(-60).join(',');
    if (key(mine) !== all.join(',')) { H[id] = all; out.histChanged = true; }
    if (key(theirs) !== all.join(',')) out.push.push({ kind: 'hist', id, data: { d: all }, t: now, del: false });
  }

  if (out.push.length) { await cl.put(out.push); out.pushed = out.push.filter(r => r.kind !== 'hist').length; }
  return out;
}
// Data od týmu nikdy nepouštíme do programu bez kontroly: jiné typy, HTML značky a obří texty se odfiltrují.
const IDRE = /^[A-Za-z0-9_-]{1,80}$/;
const NUM = new Set(['bpm', 'size', 'glowY', 'eMul', 'dMul', 'vi']);
function scrub(v, key, depth, keepText) {
  if (depth > 6) return undefined;
  if (typeof v === 'string') return keepText ? v.slice(0, 100000) : v.replace(/[<>"`]/g, '').slice(0, 2000);
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 500).map(x => scrub(x, key, depth + 1, false)).filter(x => x !== undefined);
  if (typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v).slice(0, 200)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype' || !/^[\w$-]{1,40}$/.test(k)) continue; const y = scrub(x, k, depth + 1, false); if (y !== undefined) o[k] = NUM.has(k) ? (+y || 0) : y; } return o; }
  return undefined;
}
function clean(kind, d, id) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  if (kind === 'ready') return { id: 'main', ids: (Array.isArray(d.ids) ? d.ids : []).filter(x => typeof x === 'string' && IDRE.test(x)).slice(0, 10) };
  if (!IDRE.test(String(id)) || d.id !== id) return null;
  const o = scrub(d, '', 0, false);
  if (kind === 'song') { o.text = typeof d.text === 'string' ? d.text.slice(0, 100000) : ''; o.title = String(o.title || 'Píseň'); }
  if (kind === 'set') o.ids = (Array.isArray(d.ids) ? d.ids : []).filter(x => typeof x === 'string' && IDRE.test(x)).slice(0, 200);
  if (kind === 'bg') { for (const k of ['pal']) if (o[k]) o[k] = (Array.isArray(o[k]) ? o[k] : []).slice(0, 3).map(c => (Array.isArray(c) ? c : [0, 0, 0]).slice(0, 3).map(n => Math.max(0, Math.min(255, Math.round(+n || 0)))));
    for (const k of ['bg', 'dustCol', 'elCol', 'ink']) if (Array.isArray(o[k])) o[k] = o[k].slice(0, 3).map(n => Math.max(0, Math.min(255, Math.round(+n || 0))));
    if (o.bp && typeof o.bp === 'object') for (const [k, v] of Object.entries(o.bp)) if (typeof v === 'string' && k !== 'gShape') o.bp[k] = +v || 0; }
  return o;
}
function removeLocal(D, L) { if (L.kind === 'ready') D.ready = []; else D[L.col] = D[L.col].filter(x => x.id !== L.it.id); if (L.kind === 'song') (D.sets || []).forEach(s => s.ids = (s.ids || []).filter(x => x !== L.it.id)); }
function addLocal(D, r) { const c = clean(r.kind, r.data, r.id); if (!c) return; if (r.kind === 'ready') { D.ready = c.ids; return; } D[KINDS[r.kind]].push(c); }
function replaceLocal(D, L, r) { const c = clean(L.kind, r.data, r.id); if (!c) return; if (L.kind === 'ready') { D.ready = c.ids; return; } const i = D[L.col].findIndex(x => x.id === L.it.id); if (i > -1) D[L.col][i] = c; }

// Rozdíl dvou verzí databáze → které položky se změnily / zmizely (pro časy změn)
function diff(prev, next) {
  const changed = [], removed = [];
  const add = (kind, a, b) => {
    const A = new Map((a || []).map(x => [x.id, x])), B = new Map((b || []).map(x => [x.id, x]));
    for (const [id, x] of B) if (!A.has(id) || hOf(A.get(id)) !== hOf(x)) changed.push(kind + ':' + id);
    for (const id of A.keys()) if (!B.has(id)) removed.push(kind + ':' + id);
  };
  for (const [kind, col] of Object.entries(KINDS)) add(kind, prev && prev[col], next && next[col]);
  if (hOf((prev && prev.ready) || []) !== hOf((next && next.ready) || [])) changed.push('ready:main');
  return { changed, removed };
}

// Sloučení: Studio poslalo změny vůči verzi „base“, mezitím se databáze mohla změnit (živý pult, tým).
function merge3(base, mine, theirs) {
  if (!base) return mine;
  const res = Object.assign({}, mine);
  for (const col of Object.values(KINDS)) {
    const B = new Map((base[col] || []).map(x => [x.id, x])), M = new Map((mine[col] || []).map(x => [x.id, x])), T = new Map((theirs[col] || []).map(x => [x.id, x]));
    const order = [...(mine[col] || []).map(x => x.id), ...(theirs[col] || []).map(x => x.id).filter(id => !M.has(id))];
    const list = [];
    for (const id of order) {
      const b = B.get(id), m = M.get(id), t = T.get(id);
      if (m && t) { list.push(b && hOf(m) === hOf(b) ? t : m); continue; }
      if (m && !t) { if (b && hOf(m) === hOf(b)) continue; list.push(m); continue; } // smazáno jinde
      if (!m && t) { if (b && hOf(t) === hOf(b)) continue; list.push(t); }              // smazáno ve Studiu / přidáno jinde
    }
    res[col] = list;
  }
  const rb = hOf(base.ready || []), rm = hOf(mine.ready || []);
  res.ready = rm === rb ? (theirs.ready || []) : (mine.ready || []);
  return res;
}

module.exports = { clean, SQL, sync, diff, merge3, makeInvite, readInvite, newCode, normUrl, client, hOf };
