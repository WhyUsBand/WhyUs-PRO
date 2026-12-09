// WhyUs PRO – základna
// Malý místní server bez dalších knihoven. Spouští se přes Spustit.bat (node zakladna/server.js).
// Drží data (písně, sety, pozadí, média), mluví s Planning Center, přeposílá živý stav
// na výstupy a telefon zpěvačky a otevírá okna Chrome na správných monitorech.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const zlib = require('zlib');
const cloud = require('./cloud.js');
const { makeWing } = require('./wing.js');
const qr = require('./qr.js');

const PORT = +process.env.CHVALY_PORT || 8765;
const ROOT = __dirname;
const WEB = path.join(ROOT, 'web');
const DATA = process.env.CHVALY_DATA || path.join(ROOT, '..', 'data');
const MEDIA = path.join(DATA, 'media');
const BACKUP = path.join(DATA, 'zalohy');
const DB_FILE = path.join(DATA, 'db.json');
const CFG_FILE = path.join(DATA, 'config.json');
const META_FILE = path.join(DATA, 'meta.json');       // časy změn položek (pro slaďování s týmem)
const HIST_FILE = path.join(DATA, 'historie.json');   // kdy se která píseň hrála
const CLOUD_FILE = path.join(DATA, 'tym.json');
const MON_FILE = path.join(DATA, 'odposlechy.json');   // nastavení odposlechů (WING)
const NO_OPEN = process.argv.includes('--no-open');
// Režim bezpečnostního testu: oddělená data, nic se neotevírá, neaktualizuje ani nepřepíná obrazovky
const TEST_MODE = process.env.CHVALY_TEST === '1';
const PCO_MOCK = process.env.PCO_MOCK ? require('./mock-pco.js') : null;
const PIN = String(crypto.randomInt(100000, 1000000)); // 6 číslic, nový při každém spuštění
const APP_ROOT = path.join(ROOT, '..');
const VERSION = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version; } catch (e) { return '0.0.0'; } })();
const UPD = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'update.json'), 'utf8')); } catch (e) { return {}; } })();

for (const d of [DATA, MEDIA, BACKUP]) fs.mkdirSync(d, { recursive: true });

/* ---------- pomocné ---------- */
const readJSON = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } };
function writeJSON(f, obj) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 1)); fs.renameSync(tmp, f); }
// Bezpečnostní hlavičky: žádné vkládání do cizích stránek, žádné hádání typu souboru, neposílat adresy ven
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin' };
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function send(res, code, body, type) {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store' }, SEC_HEADERS));
  res.end(b);
}
function readBody(req, limit = 20e6) {
  return new Promise((ok, no) => { const ch = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { no(new Error('too big')); req.destroy(); } else ch.push(c); });
    req.on('end', () => ok(Buffer.concat(ch))); req.on('error', no); });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const safeName = s => String(s || 'soubor').normalize('NFC').replace(/[^\p{L}\p{N}._ -]+/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'soubor';
function ips() {
  const r = [];
  for (const [name, l] of Object.entries(os.networkInterfaces())) for (const a of l || []) {
    if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254')) continue;
    const n = name.toLowerCase(), virt = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier|hamachi|vpn|npcap/.test(n);
    const pref = /wi-?fi|wlan|wireless|bezdr/.test(n) ? 0 : /ethernet|eth|lan|m[ií]stn/.test(n) ? 1 : 2;
    r.push({ address: a.address, name, score: (virt ? 10 : 0) + pref });
  }
  return r.sort((x, y) => x.score - y.score).map(x => x.address);
}
function ipsNamed() { return Object.entries(os.networkInterfaces()).flatMap(([name, l]) => (l || []).filter(a => a.family === 'IPv4' && !a.internal).map(a => name + ': ' + a.address)); }

function serveFile(req, res, file, extra = {}) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'nenalezeno' });
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range); let a = m && m[1] ? +m[1] : 0, b = m && m[2] ? +m[2] : st.size - 1;
      if (m && !m[1] && m[2]) { a = Math.max(0, st.size - +m[2]); b = st.size - 1; }
      if (a >= st.size || b < a) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      b = Math.min(b, st.size - 1);
      res.writeHead(206, Object.assign({ 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1 }, SEC_HEADERS, extra));
      fs.createReadStream(file, { start: a, end: b }).pipe(res);
    } else {
      res.writeHead(200, Object.assign({ 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': type.startsWith('text/') ? 'no-store' : 'max-age=3600' }, SEC_HEADERS, extra));
      fs.createReadStream(file).pipe(res);
    }
  });
}

// HTML stránky: každá odpověď dostane jednorázový klíč (nonce) – spustí se jen skripty programu, nic vloženého zvenku
function serveHtml(res, file) {
  fs.readFile(file, 'utf8', (err, html) => {
    if (err) return send(res, 404, { error: 'nenalezeno' });
    const n = crypto.randomBytes(16).toString('base64');
    const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${n}'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`, `font-src 'self' https://fonts.gstatic.com`,
      `img-src 'self' data: blob:`, `media-src 'self' blob:`, `connect-src 'self'`, `frame-src 'self'`, `worker-src 'self' blob:`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'self'`].join('; ');
    const b = Buffer.from(html.replace(/<script(?=[\s>])/g, `<script nonce="${n}"`));
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'Content-Security-Policy': csp }, SEC_HEADERS));
    res.end(b);
  });
}

/* ---------- databáze ---------- */
let db = readJSON(DB_FILE, null);
const meta = Object.assign({ items: {}, del: {} }, readJSON(META_FILE, {}));
let history = readJSON(HIST_FILE, {});
let rev = Date.now();
const snaps = new Map(); // rev → kopie databáze (pro sloučení souběžných změn)
const snap = () => { snaps.set(rev, JSON.stringify(db || {})); while (snaps.size > 30) snaps.delete(snaps.keys().next().value); };
snap();
function saveDb(obj, o = {}) {
  const now = Date.now(), d = cloud.diff(db, obj);
  for (const k of d.changed) { meta.items[k] = { t: (o.metaT && o.metaT[k]) || now }; delete meta.del[k]; }
  for (const k of d.removed) { delete meta.items[k]; meta.del[k] = (o.metaDel && o.metaDel[k]) || now; }
  for (const [k, t] of Object.entries(o.metaT || {})) if (meta.items[k]) meta.items[k].t = t;
  const cut = now - 180 * 864e5; for (const [k, t] of Object.entries(meta.del)) if (t < cut) delete meta.del[k];
  if (d.changed.length || d.removed.length || o.metaT) writeJSON(META_FILE, meta);
  db = obj; writeJSON(DB_FILE, db); rev = Math.max(now, rev + 1); snap();
  const day = new Date().toISOString().slice(0, 10), bf = path.join(BACKUP, `db-${day}.json`);
  if (!fs.existsSync(bf)) { try { fs.copyFileSync(DB_FILE, bf); const all = fs.readdirSync(BACKUP).filter(f => f.startsWith('db-')).sort(); all.slice(0, -30).forEach(f => fs.unlinkSync(path.join(BACKUP, f))); } catch (e) {} }
  if (o.source !== 'cloud' && (d.changed.length || d.removed.length)) soonSync();
}
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function played(id) {
  id = String(id || '').slice(0, 80); if (!/^[A-Za-z0-9_-]+$/.test(id) || id === '__proto__') return;
  const a = history[id] = history[id] || [], d = today();
  if (!a.includes(d)) { a.push(d); a.sort(); if (a.length > 60) a.splice(0, a.length - 60); writeJSON(HIST_FILE, history); soonSync(); }
}

/* ---------- odposlechy (WING) ---------- */
let mon = Object.assign({ ip: '', port: 2223, people: [], groups: [], max: 0, masterMax: 0, lock: false }, readJSON(MON_FILE, {}));
const wing = makeWing(() => mon);
const monCache = new Map();
async function monRead(bus) { const c = monCache.get(bus); if (c && Date.now() - c.t < 700) return c.v; const v = await wing.readBus(bus); monCache.set(bus, { t: Date.now(), v }); return v; }
const monPublic = () => ({ configured: !!(mon.ip && mon.people.length), lock: !!mon.lock, max: mon.max, masterMax: mon.masterMax, people: mon.people.map(x => ({ name: x.name, bus: x.bus })), groups: mon.groups.map(g => g.name) });

/* ---------- týmová databáze ---------- */
let team = readJSON(CLOUD_FILE, null);
const teamSt = { busy: false, last: 0, error: '', code: '', pulled: 0, pushed: 0 };
let syncT = null;
function soonSync(ms = 4000) { if (!team) return; clearTimeout(syncT); syncT = setTimeout(runSync, ms); }
async function runSync() {
  if (!team || teamSt.busy) return teamSt;
  teamSt.busy = true;
  const startRev = rev, startDb = JSON.parse(JSON.stringify(db || {}));
  try {
    const r = await cloud.sync({ cfg: team, db: startDb, meta, history });
    let next = r.db;
    if (rev !== startRev) next = cloud.merge3(startDb, r.db, db); // mezitím se něco uložilo – sloučit
    if (r.changed || rev !== startRev) saveDb(next, { source: 'cloud', metaT: r.metaT, metaDel: r.metaDel });
    else if (Object.keys(r.metaT).length) { for (const [k, t] of Object.entries(r.metaT)) meta.items[k] = { t }; writeJSON(META_FILE, meta); }
    if (r.histChanged) { for (const [id, a] of Object.entries(r.history)) history[id] = a; writeJSON(HIST_FILE, history); }
    Object.assign(teamSt, { last: Date.now(), error: '', code: '', pulled: r.pulled, pushed: r.pushed });
  } catch (e) { Object.assign(teamSt, { error: e.message, code: e.code || '' }); }
  finally { teamSt.busy = false; }
  return teamSt;
}
setInterval(() => runSync(), 60000);
const teamStatus = () => ({ connected: !!team, url: team ? team.url : '', name: team ? team.name || '' : '', busy: teamSt.busy, last: teamSt.last, error: teamSt.error, needSql: teamSt.code === 'NOTABLE', pulled: teamSt.pulled, pushed: teamSt.pushed });

/* ---------- Planning Center ---------- */
let cfg = readJSON(CFG_FILE, {});
function pco(p) {
  if (PCO_MOCK) return PCO_MOCK(p);
  const c = cfg.pco; if (!c || !c.id || !c.secret) return Promise.reject(Object.assign(new Error('Planning Center není připojené'), { code: 401 }));
  return new Promise((ok, no) => {
    const r = https.request({ host: 'api.planningcenteronline.com', path: p, method: 'GET', headers: {
      Authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64'), 'User-Agent': 'WhyUsPRO (mistni zakladna)', Accept: 'application/json' } }, res => {
      const ch = []; res.on('data', d => ch.push(d)); res.on('end', () => {
        const t = Buffer.concat(ch).toString('utf8');
        if (res.statusCode >= 400) return no(Object.assign(new Error(res.statusCode === 401 ? 'Planning Center odmítlo přihlášení – zkontrolujte token.' : 'Planning Center vrátilo chybu ' + res.statusCode), { code: res.statusCode }));
        try { ok(JSON.parse(t)); } catch (e) { no(new Error('Neplatná odpověď z Planning Center')); }
      }); });
    r.on('error', e => no(new Error('Nepodařilo se spojit s Planning Center (' + e.code + ')')));
    r.setTimeout(20000, () => r.destroy(new Error('timeout')));
    r.end();
  });
}
async function pcoPlan(st, plan) {
  const j = await pco(`/services/v2/service_types/${encodeURIComponent(st)}/plans/${encodeURIComponent(plan)}/items?include=song,arrangement,key&per_page=100`);
  const inc = {}; (j.included || []).forEach(o => inc[o.type + ':' + o.id] = o);
  const rel = (it, k) => it.relationships && it.relationships[k] && it.relationships[k].data;
  const out = [];
  for (const it of j.data || []) {
    const a = it.attributes || {};
    if (a.item_type && a.item_type !== 'song') continue;
    const sR = rel(it, 'song'), aR = rel(it, 'arrangement'), kR = rel(it, 'key');
    if (!sR) continue;
    const song = (inc['Song:' + sR.id] || {}).attributes || {};
    let arr = aR ? (inc['Arrangement:' + aR.id] || {}).attributes : null;
    if (aR && (!arr || (arr.chord_chart == null && arr.lyrics == null))) {
      try { arr = (await pco(`/services/v2/songs/${sR.id}/arrangements/${aR.id}`)).data.attributes; } catch (e) { arr = arr || {}; }
    }
    arr = arr || {};
    const key = kR ? ((inc['Key:' + kR.id] || {}).attributes || {}) : {};
    out.push({ pcoSongId: sR.id, pcoArrId: aR && aR.id, title: song.title || a.title || 'Píseň', author: song.author || '', ccli: song.ccli_number || '',
      key: a.key_name || key.starting_key || key.name || arr.chord_chart_key || '', bpm: Math.round(+arr.bpm || 0) || 0, meter: arr.meter || '',
      arrangement: arr.name || '', sequence: arr.sequence || [], chart: arr.chord_chart || '', lyrics: arr.lyrics || '' });
  }
  return out;
}

/* ---------- živý stav (SSE) ---------- */
let liveState = { v: 0 };
const clients = new Set();
function broadcast(ev, data) { const msg = `event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`; for (const c of clients) { try { c.write(msg); } catch (e) {} } }
setInterval(() => { for (const c of clients) { try { c.write(': ping\n\n'); } catch (e) {} } }, 15000);

/* ---------- Chrome ---------- */
function findBrowser() {
  if (process.platform !== 'win32') return null;
  const env = process.env, c = [];
  for (const base of [env['PROGRAMFILES'], env['PROGRAMFILES(X86)'], env['LOCALAPPDATA']]) if (base) c.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  for (const base of [env['PROGRAMFILES(X86)'], env['PROGRAMFILES']]) if (base) c.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
  return c.find(f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } }) || null;
}
const BROWSER = findBrowser();
const outputs = {};
function openBrowser(args) {
  if (!BROWSER) return false;
  try { const p = spawn(BROWSER, args, { detached: true, stdio: 'ignore' }); p.unref(); return p; } catch (e) { return false; }
}
function openUrl(url, mode, o = {}) {
  const base = ['--no-first-run', '--no-default-browser-check'];
  if (mode === 'app') return !!openBrowser([...base, `--app=${url}`, '--window-size=1500,950']);
  if (mode === 'output') {
    const name = safeName(o.name || 'vystup').replace(/\s/g, '');
    if (outputs[name]) { try { outputs[name].kill(); } catch (e) {} }
    const p = openBrowser([...base, `--user-data-dir=${path.join(DATA, 'chrome-' + name)}`, `--app=${url}`,
      `--window-position=${Math.round(o.x || 0)},${Math.round(o.y || 0)}`, `--window-size=${Math.round(o.w || 1280)},${Math.round(o.h || 720)}`,
      o.full === false ? '' : '--start-fullscreen', '--autoplay-policy=no-user-gesture-required', '--disable-features=Translate,TranslateUI'].filter(Boolean));
    if (p) outputs[name] = p; return !!p;
  }
  if (openBrowser([...base, '--new-window', url])) return true;
  // bez příkazového řádku (cmd by vykonal znaky & | ^ v adrese)
  if (process.platform === 'win32' && /^http:\/\/localhost:\d+\/[\w\/?=&%.-]*$/.test(url)) { spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref(); return true; }
  return false;
}

/* ---------- aktualizace ---------- */
function fetchBuf(url, n = 6) {
  return new Promise((ok, no) => {
    const mod = url.startsWith('http:') ? http : https;
    const r = mod.get(url, { headers: { 'User-Agent': 'WhyUsPRO-update', Accept: '*/*' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && n > 0) { res.resume(); return ok(fetchBuf(new URL(res.headers.location, url).toString(), n - 1)); }
      if (res.statusCode !== 200) { res.resume(); return no(new Error('Server aktualizací vrátil ' + res.statusCode)); }
      const ch = []; res.on('data', d => ch.push(d)); res.on('end', () => ok(Buffer.concat(ch)));
    });
    r.on('error', e => no(new Error('Nepodařilo se spojit se serverem aktualizací (' + (e.code || e.message) + ')')));
    r.setTimeout(30000, () => r.destroy(new Error('timeout')));
  });
}
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Poškozený balíček aktualizace');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Poškozený balíček aktualizace');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + el + cl;
    if (name.endsWith('/')) continue;
    const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28), start = off + 30 + lnl + lel, raw = buf.slice(start, start + csize);
    out.push({ name, data: method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null });
  }
  return out;
}
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
const updBase = () => process.env.CHVALY_UPDATE_BASE || (UPD.repo ? `https://raw.githubusercontent.com/${UPD.repo}/${UPD.branch || 'main'}` : '');
const updZip = () => process.env.CHVALY_UPDATE_ZIP || (UPD.repo ? `https://codeload.github.com/${UPD.repo}/zip/refs/heads/${UPD.branch || 'main'}` : '');
async function checkUpdate() {
  if (!updBase()) return { current: VERSION, configured: false };
  const j = JSON.parse((await fetchBuf(updBase() + '/zakladna/version.json?t=' + Date.now())).toString('utf8'));
  return { current: VERSION, latest: j.version, notes: j.notes || '', available: cmpVer(j.version, VERSION) > 0, configured: true };
}
let updating = false;
async function applyUpdate() {
  if (updating) throw new Error('Aktualizace už běží');
  updating = true;
  try {
    const files = unzip(await fetchBuf(updZip()));
    const root = files.length && files[0].name.includes('/') ? files[0].name.split('/')[0] + '/' : '';
    // jen známá místa; žádné „..“, zpětná lomítka ani disky (ochrana proti zápisu mimo složku programu)
    const ok = rel => !/[\\:]|(^|\/)\.\.?(\/|$)/.test(rel) && (/^zakladna\/(web\/)?[\w.-]+$/.test(rel) && !/mock-pco\.js$/.test(rel) || /^(NAVOD\.txt|Povolit-telefon\.bat|Vytvorit-zastupce\.bat|Spustit\.bat|Test-bezpecnosti\.bat)$/.test(rel));
    const todo = files.map(f => ({ rel: f.name.startsWith(root) ? f.name.slice(root.length) : f.name, data: f.data })).filter(f => f.data && ok(f.rel));
    if (!todo.some(f => f.rel === 'zakladna/server.js')) throw new Error('Balíček aktualizace neobsahuje program');
    const bk = path.join(DATA, 'zalohy', 'program-' + VERSION); fs.mkdirSync(bk, { recursive: true });
    for (const f of todo) {
      const dest = path.resolve(APP_ROOT, f.rel); if (!dest.startsWith(path.resolve(APP_ROOT) + path.sep)) continue;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (fs.existsSync(dest)) { const b = path.join(bk, f.rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(dest, b); }
      const tmp = dest + '.new'; fs.writeFileSync(tmp, f.data); fs.renameSync(tmp, dest);
    }
    fs.writeFileSync(path.join(DATA, '.restart'), String(Date.now()));
    return { ok: true, files: todo.length };
  } finally { updating = false; }
}

/* ---------- směrování ---------- */
const PAGES = { '/studio': 'studio.html', '/live': 'live.html', '/vystup': 'vystup.html', '/telefon': 'telefon.html', '/napoveda': 'napoveda.html', '/shared.js': 'shared.js', '/icon.png': 'icon.png', '/manifest.json': 'manifest.json' };
const LAN_OK = new Set(['/vystup', '/telefon', '/shared.js', '/icon.png', '/manifest.json']);

/* ---------- ochrana ---------- */
// 1) Host: jen adresy tohoto počítače (brání útoku „DNS rebinding“ z cizí webové stránky)
let hostCache = { t: 0, set: new Set() };
function hostOk(h) {
  if (Date.now() - hostCache.t > 30000) { hostCache = { t: Date.now(), set: new Set(['localhost', '127.0.0.1', '[::1]', os.hostname().toLowerCase(), ...ips(), ...ipsNamed().map(x => x.split(': ')[1])].map(x => x + ':' + PORT)) }; }
  return hostCache.set.has(String(h || '').toLowerCase());
}
// 2) Odkud přišel požadavek: cizí web nesmí na základnu nic posílat (CSRF)
function sameSite(req) {
  const sfs = req.headers['sec-fetch-site'];
  if (sfs && !['same-origin', 'none'].includes(sfs)) return false;
  const o = req.headers.origin; if (!o) return true; if (o === 'null') return false;
  try { return hostOk(new URL(o).host); } catch (e) { return false; }
}
// 3) PIN: po 8 chybách z jedné adresy pauza 10 minut (4 číslice se jinak dají uhodnout za pár vteřin)
const pinFails = new Map();
function pinCheck(req) {
  const ip = req.socket.remoteAddress, f = pinFails.get(ip) || { n: 0, until: 0 };
  if (f.until > Date.now()) return 'blocked';
  const given = Buffer.from(String(req.headers['x-pin'] || '')), ok = given.length === PIN.length && crypto.timingSafeEqual(given, Buffer.from(PIN));
  if (ok) { pinFails.delete(ip); return 'ok'; }
  f.n++; if (f.n >= 8) { f.until = Date.now() + 10 * 60000; f.n = 0; console.log(`   ! Zablokováno na 10 min: příliš mnoho špatných PINů z ${String(ip).replace(/[^\w:.]/g, '?')}`); }
  pinFails.set(ip, f); return 'bad';
}
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const API_NAMES = new Set(['/api/db', '/api/media', '/api/pco/plan', '/api/pco/plans', '/api/pco/service_types', '/api/pco/token', '/api/team/connect', '/api/team/sync', '/api/update/check', '/api/live/state', '/api/save-file', '/api/mon/setup', '/api/mon/set', '/api/mon/state']);
const OPEN_PATH = /^\/(studio|live|vystup|telefon|napoveda)(\?[\w=&%.-]*)?$/;

const server = http.createServer(async (req, res) => {
  let u, p; const local = isLocal(req), m = req.method;
  try { u = new URL(req.url, 'http://x'); p = decodeURIComponent(u.pathname); } catch (e) { return send(res, 400, { error: 'Neplatná adresa' }); }
  if (!hostOk(req.headers.host)) return send(res, 421, 'Neznámá adresa základny.', 'text/plain; charset=utf-8');
  if ((p.startsWith('/api/') || m !== 'GET') && !sameSite(req)) { console.log('   ! Zablokován požadavek z cizí webové stránky.'); return send(res, 403, { error: 'Požadavek z cizí stránky byl zablokován.' }); }
  try {
    if (p === '/') { res.writeHead(302, { Location: local ? '/studio' : '/telefon' }); return res.end(); }
    if (PAGES[p]) { if (!local && !LAN_OK.has(p)) return send(res, 403, 'Jen na počítači se základnou.', 'text/plain; charset=utf-8'); if (PAGES[p].endsWith('.html')) return serveHtml(res, path.join(WEB, PAGES[p])); return serveFile(req, res, path.join(WEB, PAGES[p])); }
    if (p.startsWith('/media/')) { const f = path.join(MEDIA, path.basename(p)); if (!/^(video|image)\//.test(MIME[path.extname(f).toLowerCase()] || '') || /\.svg$/i.test(f)) return send(res, 404, {}); return serveFile(req, res, f, { 'Content-Security-Policy': "default-src 'none'; sandbox" }); }

    /* veřejné pro telefon a výstupy v síti */
    if (p === '/api/live/stream') {
      if (clients.size >= 40) return send(res, 503, { error: 'Příliš mnoho připojených zařízení.' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1000\n\n'); res.write(`event: state\ndata: ${JSON.stringify(liveState)}\n\n`);
      clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    if (p === '/api/live/state' && m === 'GET') return send(res, 200, liveState);
    if (p === '/api/pin') { const r = pinCheck(req); return send(res, r === 'blocked' ? 429 : 200, { ok: r === 'ok', blocked: r === 'blocked' }); }
    if (p === '/api/live/cmd' && m === 'POST') {
      if (!local) { const r = pinCheck(req); if (r !== 'ok') return send(res, r === 'blocked' ? 429 : 403, { ok: false }); }
      const c = JSON.parse((await readBody(req, 4000)).toString() || '{}');
      const cmd = { c: String(c.c || '').replace(/[^a-z]/g, '').slice(0, 12), a: String(c.a || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40), t: Date.now() };
      broadcast('cmd', cmd); return send(res, 200, { ok: true });
    }

    if (p.startsWith('/api/mon/')) { // odposlechy z telefonu (s PINem)
      if (!local) { const r = pinCheck(req); if (r !== 'ok') return send(res, r === 'blocked' ? 429 : 403, { ok: false }); }
      if (p === '/api/mon/config' && m === 'GET') return send(res, 200, monPublic());
      const bus = +u.searchParams.get('bus');
      if ((p === '/api/mon/state' || p === '/api/mon/set') && !mon.people.some(x => +x.bus === bus)) return send(res, 400, { error: 'Neznámý odposlech' });
      if (p === '/api/mon/state' && m === 'GET') { const v = await monRead(bus); return send(res, 200, Object.assign({ lock: !!mon.lock }, v)); }
      if (p === '/api/mon/set' && m === 'POST') {
        if (mon.lock) return send(res, 423, { error: 'Odposlechy jsou zamčené zvukařem.' });
        const o = JSON.parse((await readBody(req, 2000)).toString()); const db = Math.max(-144, Math.min(10, +o.db));
        if (!isFinite(db)) return send(res, 400, {});
        if (o.g === 'm') wing.setMaster(bus, db); else wing.setGroup(bus, +o.g, db);
        monCache.delete(bus); return send(res, 200, { ok: true });
      }
      if (!local) return send(res, 403, { error: 'Jen na počítači se základnou.' });
      if (p === '/api/mon/setup') {
        if (m === 'GET') return send(res, 200, mon);
        if (m === 'POST') { const o = JSON.parse((await readBody(req, 20000)).toString());
          mon = { ip: String(o.ip || '').trim().slice(0, 60), port: +o.port || 2223, max: Math.min(10, +o.max || 0), masterMax: Math.min(10, +o.masterMax || 0), lock: !!o.lock,
            people: (o.people || []).filter(x => x.name && +x.bus).slice(0, 16).map(x => ({ name: String(x.name).slice(0, 30), bus: Math.max(1, Math.min(16, +x.bus)) })),
            groups: (o.groups || []).filter(g => g.name).slice(0, 10).map(g => ({ name: String(g.name).slice(0, 20), ch: [...new Set((g.ch || []).map(Number).filter(n => n >= 1 && n <= 48))] })) };
          writeJSON(MON_FILE, mon); monCache.clear(); return send(res, 200, { ok: true }); }
      }
      if (p === '/api/mon/test') return send(res, 200, { ok: await wing.test() });
      if (p === '/api/mon/names') return send(res, 200, await wing.names());
      return send(res, 404, {});
    }

    /* dál jen z tohoto počítače */
    if (!local) return send(res, 403, { error: 'Jen na počítači se základnou.' });
    if (p === '/api/update/check') { try { return send(res, 200, await checkUpdate()); } catch (e) { return send(res, 200, { current: VERSION, configured: true, error: e.message }); } }
    if (TEST_MODE && ['/api/update/apply', '/api/display/extend', '/api/open', '/api/open-folder', '/api/close-outputs', '/api/team/connect', '/api/team/sync'].includes(p)) return send(res, 200, { ok: false, test: true });
    if (p === '/api/update/apply' && m === 'POST') {
      let r; try { r = await applyUpdate(); } catch (e) { return send(res, 200, { ok: false, error: 'Aktualizace se nepovedla: ' + String(e.message || '').replace(/[\r\n]/g, ' ').slice(0, 200) }); }
      send(res, 200, r); setTimeout(() => process.exit(3), 600); return; }
    if (p === '/api/qr') { const t = String(u.searchParams.get('t') || '').slice(0, 300); return send(res, 200, qr.svg(t), 'image/svg+xml'); }
    if (p === '/api/info') return send(res, 200, { version: VERSION, port: PORT, pin: PIN, ips: ips(), nets: ipsNamed(), browser: !!BROWSER, platform: process.platform, data: DATA });
    if (p === '/api/db') {
      if (m === 'GET') return send(res, 200, Object.assign({}, db || {}, { _rev: rev }));
      if (m === 'PUT') {
        const o = JSON.parse((await readBody(req)).toString()), base = o._rev; delete o._rev;
        let next = o;
        if (base && base !== rev && db) { const b = snaps.get(base); next = cloud.merge3(b ? JSON.parse(b) : null, o, db); }
        saveDb(next);
        return send(res, 200, { ok: true, rev, reload: next !== o && cloud.hOf(next) !== cloud.hOf(o) });
      }
    }
    if (p === '/api/db/rev') return send(res, 200, { rev, team: teamStatus() });
    if (p === '/api/set/add' && m === 'POST') { // z živého pultu: přidat píseň do setu
      const o = JSON.parse((await readBody(req, 4000)).toString()), d = JSON.parse(JSON.stringify(db || {}));
      if (!ID.test(String(o.set)) || !ID.test(String(o.id))) return send(res, 400, {});
      const st = (d.sets || []).find(x => x.id === o.set), sg = (d.lib || []).find(x => x.id === o.id);
      if (!st || !sg) return send(res, 404, { error: 'Set nebo píseň nenalezena' });
      st.ids = (st.ids || []).filter(x => x !== o.id); st.ids.splice(Math.max(0, Math.min(+o.pos || 0, st.ids.length)), 0, o.id);
      saveDb(d); return send(res, 200, { ok: true, ids: st.ids });
    }
    if (p === '/api/history') {
      if (m === 'GET') return send(res, 200, history);
      if (m === 'POST') { const o = JSON.parse((await readBody(req, 4000)).toString()); played(String(o.id || '')); return send(res, 200, { ok: true }); }
    }
    if (p === '/api/settings/band' && m === 'POST') { // volby obrazovky kapely (z živého pultu)
      const o = JSON.parse((await readBody(req, 4000)).toString()), d = JSON.parse(JSON.stringify(db || {})), b = o.band || {}, band = {};
      for (const k of ['clock', 'timer', 'chords', 'rep', 'vclick']) if (k in b) band[k] = !!b[k];
      if (isFinite(+b.size)) band.size = Math.max(.6, Math.min(1.6, +b.size));
      d.settings = Object.assign({}, d.settings, { band }); saveDb(d); return send(res, 200, { ok: true });
    }
    if (p === '/api/display/extend' && m === 'POST') { // Windows: přepnout na „Rozšířit tyto obrazovky“
      if (process.platform !== 'win32') return send(res, 200, { ok: false, error: 'Jen ve Windows' });
      require('child_process').exec('DisplaySwitch.exe /extend', { windowsHide: true }, e => {});
      return send(res, 200, { ok: true });
    }
    if (p === '/api/team/status') return send(res, 200, teamStatus());
    if (p === '/api/team/sql') return send(res, 200, { sql: cloud.SQL });
    if (p === '/api/team/invite') return send(res, 200, { invite: team ? cloud.makeInvite(team) : '' });
    if (p === '/api/team/sync' && m === 'POST') { await runSync(); return send(res, 200, teamStatus()); }
    if (p === '/api/team/disconnect' && m === 'POST') { team = null; try { fs.unlinkSync(CLOUD_FILE); } catch (e) {} Object.assign(teamSt, { error: '', code: '', last: 0 }); return send(res, 200, teamStatus()); }
    if (p === '/api/team/connect' && m === 'POST') {
      const o = JSON.parse((await readBody(req, 20000)).toString());
      let c;
      if (o.invite) { try { c = cloud.readInvite(o.invite); } catch (e) { return send(res, 400, { error: 'Pozvánka není platná – zkopírujte ji celou.' }); } }
      else { const url = cloud.normUrl(o.url), key = String(o.key || '').trim(); if (!/^https?:\/\/[^/]+/.test(url) || key.length < 20) return send(res, 400, { error: 'Vyplňte adresu projektu (Project URL) a veřejný klíč (anon / publishable key).' }); c = { url, key, code: cloud.newCode() }; }
      c.name = String(o.name || (team && team.name) || '').slice(0, 60);
      team = c; writeJSON(CLOUD_FILE, team);
      await runSync(); return send(res, 200, Object.assign(teamStatus(), { invite: cloud.makeInvite(team) }));
    }
    if (p === '/api/live/state' && m === 'POST') { liveState = JSON.parse((await readBody(req, 2e6)).toString()); broadcast('state', liveState); return send(res, 200, { ok: true }); }
    if (p === '/api/open' && m === 'POST') { const o = JSON.parse((await readBody(req, 4000)).toString()); if (!OPEN_PATH.test(String(o.path || ''))) return send(res, 400, { error: 'Neplatná stránka' }); return send(res, 200, { ok: openUrl(`http://localhost:${PORT}${o.path}`, ['app', 'window', 'output'].includes(o.mode) ? o.mode : 'window', o) }); }
    if (p === '/api/close-outputs' && m === 'POST') { for (const k in outputs) { try { outputs[k].kill(); } catch (e) {} delete outputs[k]; } return send(res, 200, { ok: true }); }

    if (p === '/api/media') {
      if (m === 'GET') {
        const list = fs.readdirSync(MEDIA).filter(f => MIME[path.extname(f).toLowerCase()]).map(f => { const st = fs.statSync(path.join(MEDIA, f)); return { name: f, size: st.size, url: '/media/' + encodeURIComponent(f), kind: /^image/.test(MIME[path.extname(f).toLowerCase()]) ? 'image' : 'video' }; });
        return send(res, 200, list);
      }
      if (m === 'POST') {
        const orig = safeName(u.searchParams.get('name')), ext = path.extname(orig).toLowerCase();
        if (!MIME[ext] || !/^(video|image)/.test(MIME[ext]) || ext === '.svg') return send(res, 400, { error: 'Podporované jsou MP4, WebM, MOV, PNG, JPG, GIF a WebP.' });
        let name = orig, i = 1; while (fs.existsSync(path.join(MEDIA, name))) name = path.basename(orig, ext) + ' (' + (++i) + ')' + ext;
        const ws = fs.createWriteStream(path.join(MEDIA, name)); req.pipe(ws);
        ws.on('finish', () => send(res, 200, { ok: true, name, url: '/media/' + encodeURIComponent(name), kind: /^image/.test(MIME[ext]) ? 'image' : 'video' }));
        ws.on('error', e => send(res, 500, { error: e.message })); return;
      }
      if (m === 'DELETE') { const nm = path.basename(u.searchParams.get('name') || ''); if (!nm || nm.startsWith('.')) return send(res, 400, {}); const f = path.join(MEDIA, nm); try { fs.unlinkSync(f); } catch (e) {} return send(res, 200, { ok: true }); }
    }
    if (p === '/api/save-file' && m === 'POST') { // uložení exportu do složky data/export
      const dir = path.join(DATA, 'export'); fs.mkdirSync(dir, { recursive: true });
      const name = safeName(u.searchParams.get('name')); const buf = await readBody(req, 2e9);
      fs.writeFileSync(path.join(dir, name), buf); return send(res, 200, { ok: true, path: path.join(dir, name) });
    }
    if (p === '/api/open-folder' && m === 'POST') {
      const dir = path.join(DATA, u.searchParams.get('d') === 'media' ? 'media' : 'export'); fs.mkdirSync(dir, { recursive: true });
      if (process.platform === 'win32') spawn('explorer', [dir], { detached: true, stdio: 'ignore' }).unref();
      return send(res, 200, { ok: true, path: dir });
    }

    /* Planning Center */
    if (p === '/api/pco/status') {
      if (!PCO_MOCK && !(cfg.pco && cfg.pco.id)) return send(res, 200, { configured: false });
      try { await pco('/services/v2/service_types?per_page=1'); return send(res, 200, { configured: true, ok: true }); }
      catch (e) { return send(res, 200, { configured: true, ok: false, error: e.message }); }
    }
    if (p === '/api/pco/token') {
      if (m === 'POST') { const o = JSON.parse((await readBody(req)).toString()); cfg.pco = { id: String(o.id || '').trim(), secret: String(o.secret || '').trim() }; writeJSON(CFG_FILE, cfg);
        try { await pco('/services/v2/service_types?per_page=1'); return send(res, 200, { ok: true }); } catch (e) { return send(res, 200, { ok: false, error: e.message }); } }
      if (m === 'DELETE') { delete cfg.pco; writeJSON(CFG_FILE, cfg); return send(res, 200, { ok: true }); }
    }
    if (p === '/api/pco/service_types') { const j = await pco('/services/v2/service_types?per_page=50'); return send(res, 200, (j.data || []).map(d => ({ id: d.id, name: d.attributes.name }))); }
    if (p === '/api/pco/plans') {
      const past = u.searchParams.get('past') === '1';
      const j = await pco(`/services/v2/service_types/${encodeURIComponent(u.searchParams.get('st'))}/plans?filter=${past ? 'past' : 'future'}&order=${past ? '-' : ''}sort_date&per_page=15`);
      return send(res, 200, (j.data || []).map(d => ({ id: d.id, title: d.attributes.title || '', series: d.attributes.series_title || '', dates: d.attributes.dates || '', sort: d.attributes.sort_date || '', items: d.attributes.items_count })));
    }
    if (p === '/api/pco/plan') return send(res, 200, await pcoPlan(u.searchParams.get('st'), u.searchParams.get('plan')));

    send(res, 404, { error: 'nenalezeno' });
  } catch (e) {
    // ven jen srozumitelná zpráva (chyby Planning Center), nikdy výpis chyby (stack trace)
    const known = e.code >= 400 && e.code < 600;
    if (!known && !(e instanceof SyntaxError)) console.error('   Chyba základny při požadavku ' + m + ' ' + (PAGES[p] || API_NAMES.has(p) ? p : '(jiná adresa)'));
    if (!res.headersSent) send(res, e instanceof SyntaxError ? 400 : known ? e.code : 500, { error: e instanceof SyntaxError ? 'Neplatná data' : known ? String(e.message).replace(/[\r\n]/g, ' ').slice(0, 300) : 'Interní chyba základny.' });
  }
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') { console.log(`\n  Základna už běží (port ${PORT} je obsazený). Otevírám Studio…`); if (!NO_OPEN) openUrl(`http://localhost:${PORT}/studio`, 'app'); setTimeout(() => process.exit(0), 1500); }
  else { console.error(e); process.exit(1); }
});
server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ==========================================');
  console.log(`   WHYUS PRO ${VERSION} – základna běží`);
  if (TEST_MODE) console.log('   *** TESTOVACÍ REŽIM (bezpečnostní test) – oddělená data, nic se neotevírá ani neaktualizuje ***');
  console.log('  ==========================================');
  console.log(`   Studio:   http://localhost:${PORT}/studio`);
  for (const ip of ips()) console.log(`   Telefon:  http://${ip}:${PORT}/telefon`);
  console.log(`   PIN pro telefon: ${PIN}`);
  console.log(`   Data:     ${DATA}`);
  if (!BROWSER && process.platform === 'win32') console.log('   POZOR: Nenašel jsem Google Chrome. Nainstalujte ho pro rozpoznávání zpěvu.');
  console.log('\n   Toto okno nechte otevřené. Zavřením se základna vypne.\n');
  const rf = path.join(DATA, '.restart'); let restarted = false; try { restarted = fs.existsSync(rf); if (restarted) fs.unlinkSync(rf); } catch (e) {}
  if (restarted) console.log(`   Aktualizováno na verzi ${VERSION}.`);
  if (!NO_OPEN && !restarted) openUrl(`http://localhost:${PORT}/studio`, 'app');
  if (team) { console.log('   Týmová databáze: připojeno, slaďuji…'); setTimeout(runSync, 1500); }
});
