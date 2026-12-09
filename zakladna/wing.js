// WhyUs PRO – odposlechy přes Behringer WING (OSC, UDP 2223)
// Každý člen kapely ovládá jen svůj odposlech (bus). Fader „skupiny“ posouvá všechny kanály skupiny
// do daného busu najednou a zachovává jejich vzájemný poměr.
'use strict';
const dgram = require('dgram');

/* ---------- OSC ---------- */
const pad = n => (4 - (n % 4)) % 4 || 0;
function oscStr(s) { const b = Buffer.from(s + '\0', 'utf8'); return Buffer.concat([b, Buffer.alloc(pad(b.length))]); }
function oscMsg(addr, args = []) {
  const tags = ',' + args.map(a => typeof a === 'number' ? 'f' : 's').join('');
  const parts = [oscStr(addr), oscStr(tags)];
  for (const a of args) { if (typeof a === 'number') { const b = Buffer.alloc(4); b.writeFloatBE(a); parts.push(b); } else parts.push(oscStr(a)); }
  return Buffer.concat(parts);
}
function readStr(buf, o) { let e = o; while (e < buf.length && buf[e] !== 0) e++; const s = buf.toString('utf8', o, e); e++; return [s, e + pad(e)]; }
function oscParse(buf) {
  try {
    let [addr, o] = readStr(buf, 0); let tags = ''; if (buf[o] === 0x2c) [tags, o] = readStr(buf, o);
    const args = [];
    for (const t of tags.slice(1)) {
      if (t === 'f') { args.push(buf.readFloatBE(o)); o += 4; }
      else if (t === 'i') { args.push(buf.readInt32BE(o)); o += 4; }
      else if (t === 's') { let s; [s, o] = readStr(buf, o); args.push(s); }
      else break;
    }
    return { addr, args };
  } catch (e) { return null; }
}

/* ---------- WING ---------- */
const NEG = -144;
const clampDb = (v, max) => Math.max(NEG, Math.min(max, v));
// Wing odpovídá na dotaz ,sff = [text, 0..1, dB]; při nastavení posíláme dB jako float
const dbOf = args => { const f = args.filter(a => typeof a === 'number'); if (f.length >= 2) return f[1]; if (f.length === 1) return f[0]; const s = args.find(a => typeof a === 'string'); return s && /-?oo/.test(s) ? NEG : s ? parseFloat(s) : NaN; };

function makeWing(getCfg) {
  const sock = dgram.createSocket('udp4');
  const vals = new Map(), waiters = new Map();
  let lastRx = 0, bound = false;
  sock.on('message', m => { const p = oscParse(m); if (!p) return; lastRx = Date.now(); vals.set(p.addr, p.args); const w = waiters.get(p.addr); if (w) { waiters.delete(p.addr); w.forEach(f => f(p.args)); } });
  sock.on('error', () => {});
  const ensure = () => { if (!bound) { sock.bind(0); bound = true; } };
  const port = () => +(getCfg().port || 2223);
  function send(addr, args) { const c = getCfg(); if (!c.ip) return; ensure(); sock.send(oscMsg(addr, args), port(), c.ip); }
  function query(addr, ms = 700) {
    return new Promise(res => { const arr = waiters.get(addr) || []; let done = false; const f = a => { if (!done) { done = true; res(a); } }; arr.push(f); waiters.set(addr, arr); send(addr, []); setTimeout(() => f(null), ms); });
  }
  const sendAddr = (ch, bus) => `/ch/${ch}/send/${bus}/lvl`;
  // stav skupin: offset = úroveň skupiny, bal = rozdíl kanálu proti skupině
  const groupState = new Map(); // key bus|gi -> {g, bal:{ch:db}, sig}
  async function readBus(bus) {
    const c = getCfg(), out = { ok: false, master: NEG, groups: [] };
    const m = await query(`/bus/${bus}/fdr`); if (!m) return out;
    out.ok = true; out.master = dbOf(m);
    for (let gi = 0; gi < (c.groups || []).length; gi++) {
      const chs = c.groups[gi].ch || [], lv = {};
      await Promise.all(chs.map(async ch => { const a = await query(sendAddr(ch, bus)); lv[ch] = a ? dbOf(a) : NEG; }));
      const key = bus + '|' + gi, sig = chs.map(ch => lv[ch].toFixed(1)).join(',');
      let st = groupState.get(key);
      if (!st || st.sig !== sig) { const g = chs.length ? Math.max(...chs.map(ch => lv[ch])) : NEG; st = { g, bal: {}, sig }; chs.forEach(ch => st.bal[ch] = lv[ch] - g); groupState.set(key, st); }
      out.groups.push(+st.g.toFixed(1));
    }
    return out;
  }
  function setGroup(bus, gi, db) {
    const c = getCfg(), max = +(c.max ?? 0), grp = (c.groups || [])[gi]; if (!grp) return false;
    const key = bus + '|' + gi; let st = groupState.get(key); if (!st) { st = { g: NEG, bal: {}, sig: '' }; grp.ch.forEach(ch => st.bal[ch] = 0); }
    // když je celá skupina na -∞, rozjedou se kanály spolu (poměr 0 dB)
    if (st.g <= NEG + 1) grp.ch.forEach(ch => { if (!(st.bal[ch] > -60)) st.bal[ch] = 0; });
    st.g = clampDb(db, max);
    const lv = []; grp.ch.forEach(ch => { const v = st.g <= NEG + 1 ? NEG : clampDb(st.g + (st.bal[ch] || 0), max); lv.push(v); send(sendAddr(ch, bus), [v]); });
    st.sig = lv.map(v => v.toFixed(1)).join(','); groupState.set(key, st);
    return true;
  }
  function setMaster(bus, db) { const c = getCfg(); send(`/bus/${bus}/fdr`, [clampDb(db, +(c.masterMax ?? 0))]); }
  async function names() { const out = {}; await Promise.all(Array.from({ length: 48 }, (_, i) => i + 1).map(async ch => { const a = await query(`/ch/${ch}/name`, 900); if (a) out[ch] = String(a.find(x => typeof x === 'string') || ''); })); return out; }
  async function test() { const a = await query('/bus/1/fdr', 1200); return !!a; }
  return { readBus, setGroup, setMaster, names, test, get online() { return Date.now() - lastRx < 15000; } };
}

module.exports = { makeWing, oscMsg, oscParse };
