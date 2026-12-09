/* WhyUs PRO – sdílené jádro (Studio, živé promítání, výstupy)
   Animace pozadí, obrazovka pro kapelu, čtení textů s akordy, převod z Planning Center, exporty. */
'use strict';
(function (G) {

/* ======================= ANIMACE PRO LIDI ======================= */
function ENGINE() {
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), T = document.getElementById('t'), ML = document.getElementById('m');
  let W = 0, H = 0, loopL = 0, loop0 = 0;
  function rs() { const d = loopL ? 1 : Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0); oc.width = Math.max(64, Math.round(W / 4)); oc.height = Math.max(36, Math.round(H / 4)); }
  const tgt = { dust: .5, edge: 0, edgeW: 0, spd: 0, glow: 0, glowW: 0, cen: 0, cenW: 0, black: 0 }, cur = Object.assign({}, tgt, { dust: 0 });
  const SLOW = { edgeW: 1, glowW: 1, cenW: 1 };
  let pal = [[246, 198, 80], [240, 118, 138], [212, 46, 150]], palT = pal.map(c => c.slice()), bg = [255, 255, 255], bgT = bg.slice(), glowY = .56, eMul = 1, dMul = 1, dustCol = [18, 18, 18];
  let bpm = 104, beat0 = performance.now(), lastKey = null, last = performance.now(), orbit = 0, bloom = null, cenR = 0, cenA = 0, media = null, mediaUrl = '';
  let mode = 'glow', baseL = 'ash', drops = [], spawnT = 0, dark = false, bp = {}, elCol = null;
  const BP0 = { rSpd: 35, rGlow: 60, rW: 1.5, rN: 8, lSpd: 30, lGlow: 120, lW: 1.5, lN: 5, gShape: 'circle', gSize: 45, gN: 3, gSpd: 30, gW: 1.5, sN: 90, sSpd: 30, sSz: 2, sHalo: true };
  const RP = Array.from({ length: 14 }, () => ({ ph: Math.random() * 6.28, k: 1 + Math.random() * 1.6, k2: 2.5 + Math.random() * 2, a: .35 + Math.random() * .65, sp: .6 + Math.random() * .8 }));
  const LL = Array.from({ length: 12 }, (_, i) => ({ y: .08 + .84 * ((i * .618 + .3) % 1), dir: Math.random() < .5 ? -1 : 1, sp: .4 + Math.random() * .9 }));
  const GG = Array.from({ length: 5 }, () => ({ x: .2 + Math.random() * .6, y: .2 + Math.random() * .6, vx: (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .6), vy: (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .6), rot: Math.random() * 6.28, vr: (Math.random() - .5) * .6 }));
  const SN = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random(), ph: Math.random() * 6.28, sw: .4 + Math.random() }));
  const oc = document.createElement('canvas'), ox = oc.getContext('2d');
  const P = Array.from({ length: 300 }, () => { const big = Math.random() < .14; return { x: Math.random(), y: Math.random(), r: big ? Math.random() * 2.4 + 2 : Math.random() * 1.5 + .5, el: Math.random() * .6 + .35, rot: Math.random() * 6.28, a: Math.random() * .5 + .25, o: Math.random() * 6.28, s: Math.random() * .7 + .4, rank: Math.random(), v: 0, m: 1 + Math.floor(Math.random() * 3), rs: Math.random() < .5 ? -1 : 1 }; });
  const CL = Array.from({ length: 8 }, (_, i) => ({ a: i / 8 * 6.283 + Math.random() * .4, k: Math.random(), r: .26 + Math.random() * .16, w: Math.random() * .8 + .6, ph: Math.random() * 6.28, lk: 1 + Math.floor(Math.random() * 2) }));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const fire = w => (w = Math.max(0, Math.min(1, w)), w < .5 ? mix(pal[0], pal[1], w * 2) : mix(pal[1], pal[2], (w - .5) * 2));
  const fill = g => { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  function blob(x, y, r, c, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(.5, `rgba(${c},${a * .45})`); g.addColorStop(1, `rgba(${c},0)`); fill(g); }
  function burst() { if (cenA > .02) { bloom = { t: 0, c: fire(cur.cenW), r: cenR, a: cenA }; cur.cen = 0; } }
  function setMedia(m) {
    const url = m && m.url || '';
    if (url === mediaUrl) return; mediaUrl = url; media = m && m.url ? m : null;
    [...ML.children].forEach(o => { o.style.opacity = 0; setTimeout(() => o.remove(), 900); });
    if (!media) return;
    let el;
    if (media.kind === 'image') { el = document.createElement('div'); el.style.backgroundImage = `url("${encodeURI(decodeURI(url))}")`; }
    else { el = document.createElement('video'); el.src = url; el.muted = true; el.loop = true; el.autoplay = true; el.playsInline = true; el.play().catch(() => {}); }
    el.className = 'ly'; el.style.opacity = 0; ML.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.style.opacity = 1));
  }
  /* --- další typy pohybu --- */
  const lerp = (a, b, t) => a + (b - a) * t;
  function energy() { return Math.min(1.2, Math.max(cur.edge, cur.cen, cur.glow * .6)); }
  function warmth() { return cur.cen > .05 ? cur.cenW : cur.edge > .05 ? cur.edgeW : cur.glow > .05 ? cur.glowW * .8 : .05; }
  function blit(op) { ctx.save(); ctx.globalCompositeOperation = op; ctx.imageSmoothingEnabled = true; ctx.drawImage(oc, 0, 0, W, H); ctx.restore(); }
  function drawAurora(t, u, TAU, br) {
    const w4 = oc.width, h4 = oc.height, E = energy() * eMul, wm = warmth(), conv = cur.cen, n = 4;
    ox.globalCompositeOperation = 'source-over'; ox.clearRect(0, 0, w4, h4); ox.filter = 'blur(' + Math.round(h4 / 40) + 'px)';
    for (let i = 0; i < n; i++) {
      const ph = loopL ? TAU * u * (1 + i % 2) + i * 1.7 : t * (.06 + .14 * cur.spd * eMul) * (1 + i * .3) + i * 1.7;
      const baseY = h4 * (.22 + .56 * (i / (n - 1))), cy = lerp(baseY, h4 * .5, conv * .75);
      const amp = h4 * (.07 + .05 * E) * (1 + .15 * br), th = h4 * (.09 + .1 * E + .1 * conv);
      const col = fire(wm + (i - 1.5) * .14), a = Math.min(.9, (.2 + .5 * E) * (i % 2 ? .8 : 1));
      const Y = x => cy + amp * Math.sin(x / w4 * TAU * (1 + i * .35) + ph) + amp * .5 * Math.sin(x / w4 * TAU * 2.3 - ph * 1.3);
      ox.beginPath(); for (let x = 0; x <= w4; x += 3) { const y = Y(x) - th; x ? ox.lineTo(x, y) : ox.moveTo(x, y); }
      for (let x = w4; x >= 0; x -= 3) ox.lineTo(x, Y(x) + th * .35); ox.closePath();
      const g = ox.createLinearGradient(0, cy - th - amp, 0, cy + th); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(.62, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ox.fillStyle = g; ox.fill();
    }
    ox.filter = 'none'; blit(dark ? 'lighter' : 'source-over');
  }
  function drawInk(dt, t) {
    const w4 = oc.width, h4 = oc.height, E = energy() * eMul, wm = warmth();
    spawnT -= dt; if (spawnT <= 0 && drops.length < 40) {
      spawnT = 1 / (.14 + 1.1 * E);
      let x, y; if (cur.cen > .1) { x = .5 + (Math.random() - .5) * .25; y = .5 + (Math.random() - .5) * .25; }
      else if (cur.edge > .1) { const an = Math.random() * 6.283; x = .5 + Math.cos(an) * (.45 + Math.random() * .12); y = .5 + Math.sin(an) * (.42 + Math.random() * .12); }
      else { x = .12 + Math.random() * .76; y = .12 + Math.random() * .76; }
      drops.push({ x, y, age: 0, life: 9 + Math.random() * 7 - 3 * cur.spd, r: .03 + Math.random() * .03, g: .05 + .06 * Math.random() + .05 * E, rot: Math.random() * 6.28, c: fire(wm + (Math.random() - .5) * .4), a: .35 + .35 * Math.random() });
    }
    ox.globalCompositeOperation = 'source-over'; ox.clearRect(0, 0, w4, h4); ox.globalCompositeOperation = dark ? 'lighter' : 'multiply';
    const M4 = Math.max(w4, h4);
    drops = drops.filter(d => {
      d.age += dt * (.7 + .5 * cur.spd); if (d.age > d.life) return false;
      const k = d.age / d.life, R = (d.r + d.g * Math.sqrt(d.age)) * M4, A = d.a * Math.min(1, d.age * 1.5) * (1 - k) ** 1.4;
      for (let j = 0; j < 5; j++) {
        const an = d.rot + j * 1.2566 + .35 * Math.sin(d.age * .3 + j), off = R * .38 * (1 + .2 * Math.sin(d.age * .5 + j * 2)), cx = d.x * w4 + Math.cos(an) * off, cy = d.y * h4 + Math.sin(an) * off, rr = R * (.5 + .22 * Math.sin(d.age * .4 + j * 1.7));
        const g = ox.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, `rgba(${d.c},${A * .8})`); g.addColorStop(.6, `rgba(${d.c},${A * .38})`); g.addColorStop(1, `rgba(${d.c},0)`);
        ox.fillStyle = g; ox.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      return true;
    });
    ox.globalCompositeOperation = 'source-over'; blit(dark ? 'lighter' : 'multiply');
  }
  function drawBeams(t, u, TAU, br) {
    const E = energy() * eMul, wm = warmth(), conv = cur.cen, n = 8, Lb = Math.hypot(W, H) * 1.1;
    ctx.save(); ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const hz = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * .9); const hc = fire(wm); hz.addColorStop(0, `rgba(${hc},${(dark ? .18 : .1) * (.4 + E)})`); hz.addColorStop(1, `rgba(${hc},0)`); ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const x0 = W * (i + .5) / n, y0 = -H * .04;
      const ph = loopL ? TAU * u * (1 + i % 3) + i * 1.3 : t * (.22 + .8 * cur.spd * eMul) * (.7 + .3 * (i % 3)) + i * 1.3;
      const sweep = (.18 + .32 * E) * Math.sin(ph), base = Math.PI / 2 + (i - (n - 1) / 2) * .05;
      const tgtA = Math.atan2(H * .55 - y0, W / 2 - x0), ang = lerp(base + sweep, tgtA + sweep * .25, conv * .85), hw = .028 + .028 * E;
      const col = fire(wm + (i / (n - 1) - .5) * .5), a = (dark ? .1 + .32 * E : .05 + .2 * E) * (.8 + .2 * br);
      const ex = x0 + Math.cos(ang) * Lb, ey = y0 + Math.sin(ang) * Lb;
      const g = ctx.createLinearGradient(x0, y0, ex, ey); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.55, `rgba(${col},${a * .35})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang - hw) * Lb, y0 + Math.sin(ang - hw) * Lb); ctx.lineTo(x0 + Math.cos(ang + hw) * Lb, y0 + Math.sin(ang + hw) * Lb); ctx.closePath(); ctx.fill();
      const og = ctx.createRadialGradient(x0, 0, 0, x0, 0, H * .06); og.addColorStop(0, `rgba(${col},${a * 1.6})`); og.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = og; ctx.fillRect(x0 - H * .06, 0, H * .12, H * .06);
    }
    if (bloom && !loopL) { bloom.t += .016; const k = bloom.t / 3; if (k >= 1) bloom = null; else blob(W / 2, H / 2, bloom.r * (1 + (1 - (1 - k) ** 3) * 1.4), bloom.c, bloom.a * (1 - k) ** 1.6); }
    ctx.restore();
  }
  /* --- vrstvy pozadí: provazy, čáry, geometrie, sníh --- */
  const B = k => (bp[k] != null ? bp[k] : BP0[k]);
  function elc() { return elCol || (dark ? [240, 240, 240] : baseL === 'snow' ? [150, 165, 185] : [20, 20, 20]); }
  function glowPaths(paths, w, glow, t) {
    const gcol = fire(warmth()), g1 = Math.min(1, glow), ec = elc();
    if (g1 > 0) paths.forEach(p => { p(ctx, 0, 0); ctx.strokeStyle = `rgba(${gcol},${.10 * g1})`; ctx.lineWidth = w + H * .03 * g1; ctx.stroke(); p(ctx, 0, 0); ctx.strokeStyle = `rgba(${gcol},${.22 * g1})`; ctx.lineWidth = w + H * .01 * g1; ctx.stroke(); });
    if (glow > 1) {
      const s = Math.min(1, glow - 1), sx = oc.width / W;
      ox.setTransform(1, 0, 0, 1, 0, 0); ox.globalCompositeOperation = 'source-over'; ox.clearRect(0, 0, oc.width, oc.height); ox.filter = 'blur(' + Math.round((4 + 10 * s) * oc.width / 320) + 'px)'; ox.setTransform(sx, 0, 0, sx, 0, 0);
      paths.forEach((p, i) => { for (let k = 0; k < 4; k++) { const rise = -((t * 12 + k * H * .06 + i * 17) % (H * .22)) * s, wob = Math.sin(t * .7 + k * 1.9 + i) * H * .02; p(ox, rise, wob); ox.strokeStyle = `rgba(${gcol},${(.22 - .045 * k) * s})`; ox.lineWidth = H * (.02 + .025 * k) * (.6 + s); ox.stroke(); } });
      ox.filter = 'none'; ox.setTransform(1, 0, 0, 1, 0, 0); blit(dark ? 'lighter' : 'multiply');
    }
    paths.forEach(p => { p(ctx, 0, 0); ctx.strokeStyle = `rgba(${ec},.78)`; ctx.lineWidth = w; ctx.stroke(); });
  }
  const eSpd = () => .7 + .6 * energy(), eGlow = () => .8 + .5 * energy();
  function drawRopes(t) {
    const n = B('rN'), spd = B('rSpd') / 100 * eSpd(), glow = B('rGlow') / 100 * eGlow(), w = B('rW'), paths = [];
    for (let i = 0; i < n; i++) { const p = RP[i], base = H * (.12 + .76 * (i + .5) / n), amp = H * .05 * p.a, ph = t * (.15 + 1.2 * spd) * p.sp + p.ph;
      paths.push((c, dy, wob) => { c.beginPath(); for (let x = 0; x <= W; x += 4) { const y = base + dy + amp * Math.sin(x / W * 6.283 * p.k + ph) + amp * .35 * Math.sin(x / W * 6.283 * p.k2 - ph * 1.4) + wob * Math.sin(x / W * 9 + t); x ? c.lineTo(x, y) : c.moveTo(x, y); } }); }
    glowPaths(paths, w, glow, t);
  }
  function drawLines(t, dt) {
    const n = B('lN'), spd = B('lSpd') / 100 * eSpd(), glow = B('lGlow') / 100 * eGlow(), w = B('lW'), paths = [];
    for (let i = 0; i < n; i++) { const l = LL[i]; l.y += l.dir * dt * (.01 + .09 * spd) * l.sp; if (l.y < .06) { l.y = .06; l.dir = 1; } if (l.y > .94) { l.y = .94; l.dir = -1; }
      const y = l.y * H; paths.push((c, dy, wob) => { c.beginPath(); if (wob) { for (let x = 0; x <= W; x += 6) { const yy = y + dy + wob * Math.sin(x / W * 7 + t * .8 + i); x ? c.lineTo(x, yy) : c.moveTo(x, yy); } } else { c.moveTo(0, y + dy); c.lineTo(W, y + dy); } }); }
    glowPaths(paths, w, glow, t);
  }
  function drawGeo(dt) {
    const n = B('gN'), f = Math.exp(Math.log(1 / 30) + (Math.log(1 / 5) - Math.log(1 / 30)) * B('gSize') / 100), spd = B('gSpd') / 100 * eSpd(), w = B('gW'), A = W * H * f, sh = B('gShape');
    const R = sh === 'circle' ? Math.sqrt(A / Math.PI) : sh === 'square' ? Math.sqrt(A) * Math.SQRT1_2 : Math.sqrt(4 * A / Math.sqrt(3)) / Math.sqrt(3);
    const ec = elc(), E = energy(), gcol = fire(warmth());
    for (let i = 0; i < n; i++) { const g = GG[i], s = (20 + 160 * spd) * dt * (W / 960); let x = g.x * W + g.vx * s, y = g.y * H + g.vy * s;
      if (x < R) { x = R; g.vx = Math.abs(g.vx); } if (x > W - R) { x = W - R; g.vx = -Math.abs(g.vx); } if (y < R) { y = R; g.vy = Math.abs(g.vy); } if (y > H - R) { y = H - R; g.vy = -Math.abs(g.vy); }
      g.x = x / W; g.y = y / H; g.rot += g.vr * dt * (.3 + spd);
      ctx.save(); ctx.translate(x, y); ctx.rotate(sh === 'circle' ? 0 : g.rot); ctx.beginPath();
      if (sh === 'circle') ctx.arc(0, 0, R, 0, 6.283); else if (sh === 'square') { const a = R * Math.SQRT2; ctx.rect(-a / 2, -a / 2, a, a); }
      else { for (let k = 0; k < 3; k++) { const an = -Math.PI / 2 + k * 2.0944; k ? ctx.lineTo(Math.cos(an) * R, Math.sin(an) * R) : ctx.moveTo(Math.cos(an) * R, Math.sin(an) * R); } ctx.closePath(); }
      if (E > .05) { ctx.strokeStyle = `rgba(${gcol},${.25 * E})`; ctx.lineWidth = w + H * .012 * E; ctx.stroke(); }
      ctx.strokeStyle = `rgba(${ec},.8)`; ctx.lineWidth = w; ctx.stroke(); ctx.restore(); }
  }
  function drawSnow(dt, t) {
    const n = B('sN'), spd = B('sSpd') / 100 * eSpd(), sz = B('sSz'), halo = B('sHalo') !== false, c = elc();
    for (let i = 0; i < n; i++) { const f = SN[i], depth = .35 + .65 * f.r; f.y += dt * (.015 + .07 * spd) * depth; f.x += Math.sin(t * .5 * f.sw + f.ph) * dt * .006 * depth; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
      const r = (.6 + 1.6 * f.r) * sz * .6 * (H / 540), a = dark ? .35 + .5 * depth : .25 + .35 * depth;
      if (halo) { ctx.fillStyle = `rgba(${c},${a * .18})`; ctx.beginPath(); ctx.arc(f.x * W, f.y * H, r * 3, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = `rgba(${c},${a})`; ctx.beginPath(); ctx.arc(f.x * W, f.y * H, r, 0, 6.283); ctx.fill(); }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const TAU = 6.2832; let u = 0, t = now / 1000, bt;
    if (loopL) { Object.assign(cur, tgt); pal = palT.map(c => c.slice()); bg = bgT.slice(); u = (((now - loop0) / 1000) % loopL) / loopL; bt = u * 64; }
    else {
      for (const k in tgt) cur[k] += (tgt[k] - cur[k]) * Math.min(1, dt * (k === 'black' ? 3.5 : SLOW[k] ? .5 : .9));
      const pr = Math.min(1, dt * .6); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) pal[i][j] += (palT[i][j] - pal[i][j]) * pr;
      for (let j = 0; j < 3; j++) bg[j] += (bgT[j] - bg[j]) * pr; bt = ((now - beat0) / 1000) * bpm / 60;
    }
    const br = .5 - .5 * Math.cos(bt / 8 * TAU), hb = .5 - .5 * Math.cos(bt / 4 * TAU), M = Math.max(W, H);
    if (!loopL) orbit += dt * (.015 + .05 * cur.spd) * eMul;
    if (media) ctx.clearRect(0, 0, W, H);
    else if (mode !== 'glow') {
      ctx.fillStyle = `rgb(${bg.map(Math.round)})`; ctx.fillRect(0, 0, W, H);
      if (cur.glow > .01 && mode !== 'aurora' && mode !== 'none') blob(W / 2, H * glowY, M * .62, fire(cur.glowW), (dark ? .35 : .5) * cur.glow);
      cenR = M * (.1 + .45 * cur.cen); cenA = cur.cen > .01 ? Math.min(1, .25 + .4 * cur.cen) : 0;
      if (mode === 'aurora') drawAurora(t, u, TAU, br); else if (mode === 'ink') drawInk(dt, t); else if (mode === 'beams') drawBeams(t, u, TAU, br);
      if (bloom && !loopL && mode !== 'beams') { bloom.t += dt; const k = bloom.t / 3; if (k >= 1) bloom = null; else { const e = 1 - (1 - k) ** 3; blob(W / 2, H / 2, bloom.r * (1 + e * 1.4), bloom.c, bloom.a * (1 - k) ** 1.6); } }
    }
    else {
      ctx.fillStyle = `rgb(${bg.map(Math.round)})`; ctx.fillRect(0, 0, W, H);
      if (cur.glow > .01) blob(W / 2, H * glowY, M * .62, fire(cur.glowW), .7 * cur.glow);
      cenR = M * (.1 + .45 * cur.cen) * (1 + .03 * hb * cur.cen); cenA = cur.cen > .01 ? Math.min(1, .35 + .5 * cur.cen) * (.93 + .07 * hb) : 0;
      if (cenA > 0) blob(W / 2, H / 2, cenR, fire(cur.cenW), cenA);
      if (bloom && !loopL) { bloom.t += dt; const k = bloom.t / 3; if (k >= 1) bloom = null; else { const e = 1 - (1 - k) ** 3; blob(W / 2, H / 2, bloom.r * (1 + e * 1.4), bloom.c, bloom.a * (1 - k) ** 1.6); } }
      if (cur.edge > .01) CL.forEach(b => {
        const an = loopL ? b.a + (.35 + .5 * cur.spd * eMul) * Math.sin(TAU * u * b.lk + b.ph) : b.a + orbit * b.w, x = W / 2 + Math.cos(an) * W * .56, y = H / 2 + Math.sin(an) * H * .62,
          fl = loopL ? Math.sin(TAU * u * 2 + b.ph) : Math.sin(t * .25 + b.ph), col = fire(cur.edgeW + (b.k - .5) * .5), a = Math.min(.9, cur.edge * eMul * (.55 + .2 * br)) * (.75 + .25 * fl);
        blob(x, y, M * b.r * (1 + .1 * br), col, a);
      });
    }
    if (!media) { if (baseL === 'ropes') drawRopes(t); else if (baseL === 'lines') drawLines(t, dt); else if (baseL === 'geo') drawGeo(dt); else if (baseL === 'snow') drawSnow(dt, t); }
    const sp = .6 + cur.spd * .7, dl = (baseL !== 'ash' && !media) ? 0 : Math.min(1, cur.dust * dMul);
    P.forEach(p => {
      const want = p.rank < dl ? 1 : 0; let x, y, rot;
      if (loopL) { p.v = want; if (!p.v) return; const n = 1 + (p.s > .85 && cur.spd > .5 ? 1 : 0); y = (p.y + n * u) % 1; x = p.x + .02 * Math.sin(TAU * u * p.m + p.o); rot = p.rot + TAU * u * p.rs; }
      else {
        p.v += (want - p.v) * Math.min(1, dt * .7); if (p.v < .01) return;
        p.y += dt * .013 * p.s * sp; p.x += (Math.sin(t * .4 + p.o) * .013 + Math.sin(t * .13 + p.o * 3) * .008) * dt * sp; p.rot += dt * .6 * p.s;
        if (p.y > 1.03) { p.y = -.03; p.x = Math.random(); } if (p.x < -.03) p.x = 1.03; if (p.x > 1.03) p.x = -.03; x = p.x; y = p.y; rot = p.rot;
      }
      ctx.fillStyle = `rgba(${dustCol},${p.a * p.v})`; ctx.beginPath(); ctx.ellipse(x * W, (y * 1.06 - .03) * H, p.r, p.r * p.el, rot, 0, 6.29); ctx.fill();
    });
    if (cur.black > .002) { ctx.fillStyle = `rgba(0,0,0,${cur.black})`; ctx.fillRect(0, 0, W, H); }
    ML.style.opacity = 1 - cur.black; T.style.opacity = 1 - cur.black;
    requestAnimationFrame(frame);
  }
  function swap(line) {
    T.querySelectorAll('.ln:not(.out)').forEach(o => { o.classList.remove('in'); o.classList.add('out'); setTimeout(() => o.remove(), 320); });
    if (!line) return;
    const el = document.createElement('div'); el.className = 'ln';
    const s = document.createElement('span'); s.className = 's'; s.textContent = line; el.appendChild(s);
    T.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  }
  const FONTS = { mono: '"JetBrains Mono",ui-monospace,Consolas,monospace', sans: 'Manrope,"Segoe UI",Arial,sans-serif', serif: '"Playfair Display",Georgia,serif', cond: 'Oswald,"Arial Narrow",sans-serif' };
  window.show = s => {
    for (const k in tgt) if (k !== 'black' && s[k] != null) tgt[k] = s[k]; tgt.black = s.black ? 1 : 0;
    if (s.pal) palT = s.pal.map(c => c.slice()); if (s.bg) bgT = s.bg.slice(); if (s.glowY) glowY = s.glowY; if (s.eMul) eMul = s.eMul; if (s.dMul != null) dMul = s.dMul;
    if (s.dustCol) dustCol = s.dustCol;
    bp = s.bp || {}; elCol = s.elCol || null;
    const lt = s.light || (s.mode ? (s.mode === 'ash' ? 'glow' : s.mode) : null); if (s.base) baseL = s.base;
    if (lt && lt !== mode) { mode = lt; drops = []; spawnT = 0; if (mode === 'ink') for (let i = 0; i < 3; i++) drops.push({ x: .2 + .6 * Math.random(), y: .2 + .6 * Math.random(), age: 2 + Math.random() * 4, life: 12 + Math.random() * 4, r: .04, g: .08, rot: Math.random() * 6.28, c: fire(.1 + .3 * Math.random()), a: .5 }); }
    if (s.bg) dark = (s.bg[0] * .299 + s.bg[1] * .587 + s.bg[2] * .114) < 110;
    if (s.bpm) bpm = s.bpm; if (s.beatEpoch) beat0 = performance.now() - (Date.now() - s.beatEpoch);
    const st = document.body.style, ink = s.ink || [17, 17, 17];
    st.setProperty('--ink', `rgb(${ink})`); st.setProperty('--font', FONTS[s.font] || FONTS.mono); st.setProperty('--tt', s.upper === false ? 'none' : 'uppercase');
    const lum = (ink[0] * .299 + ink[1] * .587 + ink[2] * .114) / 255; st.setProperty('--halo', lum < .5 ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.6)');
    st.setProperty('--size', (s.size || 6.6) + 'vh');
    setMedia(s.media);
    if (s.loopL && !loopL) { loopL = s.loopL; rs(); const h = document.getElementById('h'); if (h) h.remove(); }
    if (s.key !== lastKey) { if (s.burst) burst(); swap(s.line); lastKey = s.key; }
  };
  window.loopReset = () => { loop0 = performance.now(); };
  addEventListener('resize', rs); rs(); requestAnimationFrame(frame);
  if (window.__init) window.show(window.__init);
}
// CSP: vložené skripty v náhledech musí nést stejný jednorázový klíč (nonce) jako stránka
const NONCE = (document.currentScript && document.currentScript.nonce) || '';
const FONT_LINK = '<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;800&family=Manrope:wght@600;800&family=Playfair+Display:wght@700&family=Oswald:wght@600&display=swap" rel="stylesheet">';
const STAGE_HTML = `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>Lidé</title>${FONT_LINK}
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;cursor:none}
#m,#m .ly{position:fixed;inset:0;width:100%;height:100%}#m .ly{object-fit:cover;background:center/cover no-repeat;transition:opacity .9s ease}
#cv{position:fixed;inset:0;width:100%;height:100%}
#t{position:fixed;inset:0;display:grid;place-items:center;padding:0 4vw}
.ln{grid-area:1/1;max-width:86vw;overflow-wrap:break-word;text-align:center;color:var(--ink,#111);font:800 var(--size,6.6vh)/1.12 var(--font,"JetBrains Mono",monospace);text-transform:var(--tt,uppercase);letter-spacing:.01em;text-wrap:balance;opacity:0;transform:translateY(1.6vh);filter:blur(4px);transition:opacity .26s ease,transform .32s cubic-bezier(.2,.7,.2,1),filter .26s}
.ln.in{opacity:1;transform:none;filter:none}
.ln.out{opacity:0;transform:translateY(-1.2vh);filter:blur(4px);transition-duration:.18s}
.ln .s{display:inline-block;text-shadow:0 0 1.6vh var(--halo,rgba(255,255,255,.75)),0 0 .4vh var(--halo,rgba(255,255,255,.6))}
#h{position:fixed;top:12px;left:50%;transform:translateX(-50%);font:14px system-ui;color:#fff;background:rgba(0,0,0,.45);padding:6px 12px;border-radius:6px;transition:opacity 1s}
@media (prefers-reduced-motion:reduce){.ln{transition:opacity .2s!important;filter:none!important;transform:none!important}}
</style></head><body><div id="m"></div><canvas id="cv"></canvas><div id="t"></div><div id="h">Lidé · dvojklik = celá obrazovka</div>
<script nonce="${NONCE}">document.ondblclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})};setTimeout(()=>{const h=document.getElementById('h');if(h)h.style.opacity=0},3500);(${ENGINE.toString()})();<\/script></body></html>`;

/* ======================= OBRAZOVKA PRO KAPELU ======================= */
function BANDENG() {
  const $ = id => document.getElementById(id);
  const mmss = ms => { ms = Math.max(0, ms); const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  function fit(el, maxVh, chars, k) { const W = innerWidth, H = innerHeight; const px = Math.min(H * maxVh * k / 100, (W * .94) / (Math.max(chars, 8) * .6)); el.style.fontSize = px + 'px'; }
  let lastD = null;
  function render(d) {
    lastD = d; const o = d.opt || {}, k = Math.max(.6, Math.min(1.6, +o.size || 1));
    $('ti').textContent = d.title || ''; $('mt').textContent = [d.key ? 'Tónina ' + d.key : '', d.bpm ? d.bpm + ' BPM' : '', d.sig && d.sig !== '4/4' ? d.sig : ''].filter(Boolean).join('   ');
    $('sec').textContent = d.sec || ''; $('sec').style.background = d.secCol || '#f6c650'; $('sec').style.display = d.sec ? '' : 'none';
    $('rep').textContent = d.rep || ''; $('rep').style.display = d.rep && o.rep !== false ? '' : 'none';
    $('pos').textContent = d.pos || ''; $('cue').textContent = d.cue ? '→ ' + d.cue : ''; $('cue').style.display = d.cue ? '' : 'none';
    const big = $('big'), cur = $('cur'), nx = $('nx');
    big.textContent = d.blank || ''; big.style.display = d.blank ? '' : 'none';
    const chords = o.chords !== false;
    const put = (el, l, vh) => { if (!l) { el.style.display = 'none'; return; } el.style.display = ''; const c = chords ? l.c || '' : ''; el.querySelector('.c').textContent = c; el.querySelector('.c').style.display = c ? '' : 'none'; el.querySelector('.l').textContent = l.l; fit(el, vh, Math.max(c.length, l.l.length), k); };
    put(cur, d.cur, 10.5); put(nx, d.next, 6);
    $('nsec').textContent = d.nextSec ? 'Další: ' + (o.rep === false ? d.nextSec.replace(/\s*↻.*$/, '') : d.nextSec) : ''; $('nsong').textContent = d.nextSong ? 'Další píseň: ' + d.nextSong : '';
    document.body.classList.toggle('black', !!d.black);
    tick();
  }
  function tick() {
    const d = lastD; if (!d) return; const o = d.opt || {}, now = Date.now(), parts = [];
    if (o.timer !== false && d.t0Song) parts.push('<span title="Píseň">♪ ' + mmss(now - d.t0Song) + '</span>');
    if (o.timer !== false && d.t0All) parts.push('<span title="Celkem">Σ ' + mmss(now - d.t0All) + '</span>');
    if (o.clock !== false) parts.push('<b>' + new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) + '</b>');
    const h = parts.join(''); if ($('clk').innerHTML !== h) $('clk').innerHTML = h;
  }
  setInterval(tick, 500);
  let dots = [...document.querySelectorAll('#beat i')];
  (function beat() {
    const d = lastD, c = d && d.click, show = !!(c && c.on && (d.opt || {}).vclick !== false && c.per);
    $('beat').style.display = show ? '' : 'none';
    if (show) { const per = c.per, bpb = c.bpb || 4, t = Date.now() - c.epoch, n = Math.floor(t / per), ph = t / per - n, abs = (c.n0 || 0) + n, b = ((abs % bpb) + bpb) % bpb, on = t >= 0 && ph < .3, ci = abs < (c.ci || 0);
      if ($('beat').dataset.n != bpb) { $('beat').dataset.n = bpb; $('beat').innerHTML = '<i></i>'.repeat(bpb); dots = [...$('beat').querySelectorAll('i')]; }
      $('beat').classList.toggle('ci', ci); $('cin').textContent = ci ? 'PŘEDPOČÍTÁNÍ ' + (Math.floor(abs / bpb) + 1) + '/' + Math.ceil((c.ci || 0) / bpb) : '';
      dots.forEach((el, i) => { el.className = (t >= 0 && i === b ? (on ? 'on' : 'was') : '') + (i === 0 ? ' one' : '') + (bpb === 6 && i === 3 ? ' mid' : ''); }); } else $('cin').textContent = '';
    requestAnimationFrame(beat);
  })();
  window.band = render; addEventListener('resize', () => lastD && render(lastD));
  if (window.__init) render(window.__init);
}
const BAND_HTML = `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>Kapela</title>${FONT_LINK}
<style>html,body{margin:0;height:100%;background:#000;color:#fff;overflow:hidden;cursor:none;font-family:"JetBrains Mono",ui-monospace,Consolas,"Courier New",monospace}
#top{position:fixed;top:0;left:0;right:0;display:flex;align-items:center;gap:2vw;padding:2.2vh 3vw;font-size:3vh;font-weight:800;border-bottom:.3vh solid #222}
#ti{flex:1;color:#ddd;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#mt{color:#999;font-weight:500}
#sec{color:#111;padding:.4vh 1.2vw;border-radius:.6vh;text-transform:uppercase}
#cue{color:#111;background:#46c26a;padding:.4vh 1.2vw;border-radius:.6vh;text-transform:uppercase}
#pos{color:#999}
#main{position:fixed;left:3vw;right:3vw;top:12vh;bottom:13vh;display:flex;flex-direction:column;justify-content:center;gap:4vh}
.blk .c{color:#f6c650;font-weight:800;white-space:pre;line-height:1.1}
.blk .l{white-space:pre;font-weight:800;line-height:1.15}
#nx{opacity:.42}
#big{font-size:11vh;font-weight:800;color:#888;text-transform:uppercase}
#bot{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:space-between;gap:2vw;padding:2.2vh 3vw;font-size:3.4vh;font-weight:800;color:#e6e6e6;border-top:.3vh solid #222}
#nsong{color:#f6c650}
body.black #main{opacity:.25}
#h{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);font:16px system-ui;color:#fff;background:#222;padding:8px 14px;border-radius:6px;transition:opacity 1s}
#rep{color:#111;background:#9ad7ff;padding:.4vh 1.2vw;border-radius:.6vh}
#clk{display:flex;gap:2.4vw;color:#aaa}#clk b{color:#fff}
#beat{position:fixed;top:9.2vh;left:3vw;right:3vw;display:flex;gap:1vw}
#beat i{flex:1;height:1.4vh;border-radius:1vh;background:#1c1c1f;transition:background .06s}
#beat i.on{background:#f6c650;box-shadow:0 0 2vh #f6c650}#beat i.one.on{background:#ff4fb4;box-shadow:0 0 2vh #ff4fb4}#beat i.mid.on{background:#ffb36b}#beat i.was{background:#3a3220}
#beat.ci i.on{background:#fff;box-shadow:0 0 2vh #fff}#cin{position:fixed;top:11.4vh;left:0;right:0;text-align:center;font-weight:800;font-size:3vh;color:#fff;letter-spacing:.1em}
</style></head><body>
<div id="top"><span id="ti"></span><span id="mt"></span><span id="cue"></span><span id="sec"></span><span id="rep"></span><span id="pos"></span></div>
<div id="beat" style="display:none"><i></i><i></i><i></i><i></i></div><div id="cin"></div>
<div id="main"><div id="big"></div><div id="cur" class="blk"><div class="c"></div><div class="l"></div></div><div id="nx" class="blk"><div class="c"></div><div class="l"></div></div></div>
<div id="bot"><span id="nsec"></span><span id="clk"></span><span id="nsong"></span></div>
<div id="h">Kapela · dvojklik = celá obrazovka</div>
<script nonce="${NONCE}">document.ondblclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})};setTimeout(()=>{const h=document.getElementById('h');if(h)h.style.opacity=0},3500);(${BANDENG.toString()})();<\/script></body></html>`;

/* ======================= POZADÍ ======================= */
const BUILTIN = [
  { id: 'b1', n: 'Fuchsie', pal: [[246, 198, 80], [240, 118, 138], [212, 46, 150]], bg: [255, 255, 255], glowY: .56, eMul: 1, dMul: 1 },
  { id: 'b2', n: 'Zlatý úsvit', pal: [[248, 214, 110], [246, 168, 92], [226, 110, 70]], bg: [255, 253, 248], glowY: .85, eMul: .9, dMul: 1 },
  { id: 'b3', n: 'Levandule', pal: [[246, 214, 150], [196, 168, 232], [132, 100, 206]], bg: [255, 255, 255], glowY: .56, eMul: .9, dMul: 1 },
  { id: 'b4', n: 'Moře', pal: [[236, 226, 160], [130, 206, 204], [52, 130, 190]], bg: [251, 254, 255], glowY: .6, eMul: 1, dMul: 1 },
  { id: 'b5', n: 'Korál', pal: [[250, 206, 130], [246, 146, 120], [222, 84, 104]], bg: [255, 255, 255], glowY: .7, eMul: 1.1, dMul: 1 },
  { id: 'b6', n: 'Šalvěj', pal: [[230, 220, 150], [164, 200, 150], [84, 150, 120]], bg: [252, 253, 250], glowY: .6, eMul: .85, dMul: 1 },
  { id: 'b7', n: 'Popel', pal: [[214, 214, 214], [168, 168, 168], [110, 110, 110]], bg: [255, 255, 255], glowY: .56, eMul: .8, dMul: 1 },
  { id: 'b8', n: 'Noc', pal: [[90, 110, 170], [150, 90, 190], [230, 120, 170]], bg: [12, 12, 20], glowY: .6, eMul: 1, dMul: .6, ink: [245, 245, 245], dustCol: [235, 235, 235] },
  { id: 'b9', n: 'Aurora', light: 'aurora', pal: [[160, 228, 205], [150, 175, 248], [212, 130, 228]], bg: [255, 255, 255], glowY: .56, eMul: 1, dMul: .35 },
  { id: 'b10', n: 'Aurora noc', light: 'aurora', pal: [[90, 230, 180], [90, 150, 255], [220, 90, 230]], bg: [8, 10, 22], glowY: .56, eMul: 1.1, dMul: .4, ink: [245, 245, 245], dustCol: [230, 240, 255] },
  { id: 'b11', n: 'Inkoust', light: 'ink', pal: [[140, 185, 235], [120, 100, 210], [205, 60, 140]], bg: [255, 255, 255], glowY: .56, eMul: 1, dMul: .25 },
  { id: 'b12', n: 'Inkoust zlato', light: 'ink', pal: [[246, 205, 110], [236, 140, 90], [200, 70, 90]], bg: [255, 253, 248], glowY: .6, eMul: 1, dMul: .25 },
  { id: 'b13', n: 'Světla pódia', light: 'beams', pal: [[255, 205, 100], [255, 95, 150], [125, 95, 255]], bg: [9, 9, 14], glowY: .6, eMul: 1, dMul: .5, ink: [250, 250, 250], dustCol: [240, 240, 240] },
  { id: 'b15', n: 'Provazy', base: 'ropes', pal: [[246, 198, 80], [240, 118, 138], [212, 46, 150]], bg: [255, 255, 255], glowY: .56, eMul: .8, dMul: 0 },
  { id: 'b16', n: 'Čáry v kouři', base: 'lines', light: 'none', pal: [[255, 190, 120], [235, 110, 170], [150, 110, 255]], bg: [10, 10, 16], glowY: .6, eMul: 1, dMul: 0, ink: [245, 245, 245], bp: { lGlow: 150, lN: 5 } },
  { id: 'b17', n: 'Geometrie', base: 'geo', pal: [[246, 214, 150], [196, 168, 232], [132, 100, 206]], bg: [255, 255, 255], glowY: .56, eMul: .8, dMul: 0, bp: { gSize: 30, gN: 3 } },
  { id: 'b18', n: 'Sníh', base: 'snow', light: 'none', pal: [[220, 230, 245], [180, 200, 235], [140, 165, 220]], bg: [255, 255, 255], glowY: .56, eMul: 1, dMul: 0 },
  { id: 'b19', n: 'Sníh noc', base: 'snow', light: 'aurora', pal: [[90, 230, 180], [90, 150, 255], [170, 120, 240]], bg: [8, 10, 22], glowY: .56, eMul: .7, dMul: 0, ink: [245, 245, 245] },
  { id: 'b14', n: 'Světla pódia – bílá', light: 'beams', pal: [[246, 198, 80], [240, 118, 138], [212, 46, 150]], bg: [255, 255, 255], glowY: .6, eMul: 1.1, dMul: .5 }
].map(b => Object.assign({ type: 'gen', base: 'ash', light: 'glow', ink: [17, 17, 17], font: 'mono', upper: true, size: 6.6, dustCol: [18, 18, 18] }, b));
const BASES = [['ash', 'Popel'], ['ropes', 'Provazy'], ['lines', 'Čáry'], ['geo', 'Geometrie'], ['snow', 'Sníh'], ['none', 'Čisté plátno'], ['video', 'Vlastní video / obrázek']];
const BP_DEFAULT = { rSpd: 35, rGlow: 60, rW: 1.5, rN: 8, lSpd: 30, lGlow: 120, lW: 1.5, lN: 5, gShape: 'circle', gSize: 45, gN: 3, gSpd: 30, gW: 1.5, sN: 90, sSpd: 30, sSz: 2, sHalo: true };
const LIGHTS = [['glow', 'Záře'], ['aurora', 'Aurora'], ['ink', 'Inkoust'], ['beams', 'Světla pódia'], ['none', 'Bez světla']];
const baseOf = b => b.type === 'media' ? 'video' : (b.base || 'ash');
const lightOf = b => b.type === 'media' ? 'none' : (b.light || (b.mode && b.mode !== 'ash' ? b.mode : 'glow'));
const MODES = LIGHTS;
const secMediaKey = ty => ty === 'R' || ty === 'T' ? 'R' : ty === 'B' ? 'B' : ty === 'P' || ty === 'M' || ty === 'O' ? 'M' : 'S';
function bgState(b, ty) {
  const s = { pal: b.pal || BUILTIN[0].pal, bg: b.bg || [0, 0, 0], glowY: b.glowY || .56, eMul: b.eMul || 1, dMul: b.dMul == null ? 1 : b.dMul,
    light: lightOf(b), base: baseOf(b) === 'video' ? 'ash' : baseOf(b), bp: b.bp || {}, elCol: b.elCol || null, ink: b.ink || [17, 17, 17], font: b.font || 'mono', upper: b.upper !== false, size: b.size || 6.6, dustCol: b.dustCol || [18, 18, 18], media: null };
  if (b.type === 'media' && b.files) { const f = b.files[secMediaKey(ty || 'S')] || b.files.all; if (f && f.url) s.media = f; }
  return s;
}

/* ======================= TEXTY A AKORDY ======================= */
const CHORD = /^[A-H](#|b|is|es)?(m|mi|min|maj|M|dim|aug|sus|add|°|\+)?[0-9]*((sus|add|maj|b|#)[0-9]+)*(\/[A-H](#|b)?)?$/;
const strip = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function secKey(name) {
  const n = strip(name).replace(/\(.*?\)|\bx\s*\d+\b|\b\d+\s*x\b|[:.]/g, ' ').replace(/\s+/g, ' ').trim(), num = (n.match(/\d+/) || [''])[0];
  if (/^(predrefren|pred-refren|pre-?chorus|pre chorus|prechorus)/.test(n) || /^pr\d*$/.test(n)) return 'PR' + num;
  if (/^(refren|chorus|ref)/.test(n) || /^r\d*$/.test(n) || /^c\d*$/.test(n)) return 'R' + num;
  if (/^(bridge|most)/.test(n) || /^b\d*$/.test(n)) return 'B' + num;
  if (/^(sloka|verse|vers)/.test(n) || /^(s|v)\d*$/.test(n)) return 'S' + (num || '');
  if (/^(predehra|intro)/.test(n) || n === 'p') return 'P';
  if (/^(mezihra|instrumental|interlude|turnaround|inter|solo)/.test(n) || /^m\d*$/.test(n)) return 'M' + num;
  if (/^(outro|dohra|zaver|ending|konec)/.test(n) || n === 'o') return 'O';
  if (/^(tag|coda|vamp)/.test(n) || /^t\d*$/.test(n)) return 'T' + num;
  return null;
}
const TYPE = k => k.startsWith('PR') ? 'PR' : k[0];
function secName(k) { const ty = TYPE(k), num = k.replace(/^[A-Z]+/, ''); return ({ S: 'Sloka', PR: 'Předrefrén', R: 'Refrén', B: 'Bridge', P: 'Předehra', M: 'Mezihra', O: 'Outro', T: 'Tag' }[ty] || k) + (num ? ' ' + num : ''); }
const SECCOL = { S: '#d9d9d9', PR: '#9fd0c8', R: '#f6c650', B: '#e57ab6', P: '#777', M: '#777', O: '#777', T: '#f6c650' };
const MARK = /^((?:sloka|refr[eé]n|chorus|verse|bridge|most|p[řr]edrefr[eé]n|pre[- ]?chorus|p[řr]edehra|intro|mezihra|instrumental|interlude|turnaround|outro|dohra|ending|tag|coda|vamp)\s*\d*)\s*(\(.*\)|x\s*\d+|\d+\s*x)?\s*:?$/i;
function parseSong(text) {
  const secs = {}, order = []; let k = null, skip = false, pend = null, autoV = 0;
  String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
    let l = raw.replace(/\s+$/, ''); const tr0 = l.trim();
    if (/^(PAGE_BREAK|COLUMN_BREAK)$/i.test(tr0)) return;
    let tr = tr0;
    const dir = tr.match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i);
    if (dir) { const d = dir[1].toLowerCase(), v = dir[2] || '';
      if (/^(soc|start_of_chorus)$/.test(d)) tr = v || 'Chorus'; else if (/^(sov|start_of_verse)$/.test(d)) tr = v || 'Verse'; else if (/^(sob|start_of_bridge)$/.test(d)) tr = v || 'Bridge';
      else if (/^(c|comment|ci|comment_italic)$/.test(d) && secKey(v)) tr = v; else return; l = tr; }
    if (!tr) { pend = null; return; }
    const m = tr.match(/^\[([^\]]+)\]\s*:?$/) || tr.match(MARK);
    if (m && !CHORD.test(m[1].trim()) && secKey(m[1])) {
      k = secKey(m[1]);
      if (k === 'S') { autoV++; k = 'S' + autoV; } else if (/^S\d+$/.test(k)) autoV = Math.max(autoV, +k.slice(1));
      order.push(k);
      if (secs[k] && secs[k].lines.length) skip = true; else { skip = false; secs[k] = secs[k] || { lines: [] }; }
      pend = null; return;
    }
    const toks = tr.split(/\s+/);
    if (toks.every(t => CHORD.test(t.replace(/[()]/g, '')) || /^[|\-/.x%]+$/.test(t)) && toks.some(t => CHORD.test(t.replace(/[()]/g, '')))) {
      const ch = [], re = /\S+/g; let mm; while ((mm = re.exec(l))) if (CHORD.test(mm[0].replace(/[()]/g, ''))) ch.push({ pos: mm.index, c: mm[0] }); pend = ch; return;
    }
    let ly = '', ch = [], last = 0, mm; const re = /\[([^\]]+)\]/g;
    while ((mm = re.exec(l))) { ly += l.slice(last, mm.index); if (CHORD.test(mm[1].trim())) ch.push({ pos: ly.length, c: mm[1].trim() }); else ly += mm[0]; last = mm.index + mm[0].length; }
    ly += l.slice(last);
    const lead = ly.length - ly.trimStart().length;
    ch = (pend || ch).map(c => ({ pos: Math.max(0, c.pos - lead), c: c.c })); pend = null;
    if (skip) return;
    if (!k) { k = 'S1'; autoV = 1; order.push(k); secs[k] = { lines: [] }; }
    if (ly.trim()) secs[k].lines.push({ t: ly.trim().replace(/\s{2,}/g, ' '), ch });
  });
  return { secs, order };
}
function chordLine(ch) { let s = ''; (ch || []).forEach(c => { const p = Math.max(c.pos, s.length ? s.length + 1 : 0); s = s.padEnd(p, ' ') + c.c; }); return s; }
const DEMO = { secs: {
  S1: { lines: [1, 2, 3, 4].map(i => ({ t: 'Sloka 1 · řádek ' + i, ch: [{ pos: 0, c: ['G', 'D', 'Em', 'C'][i - 1] }], ph: 1 })) },
  R: { lines: [1, 2, 3, 4].map(i => ({ t: 'Refrén · řádek ' + i, ch: [{ pos: 0, c: ['C', 'G', 'D', 'Em'][i - 1] }], ph: 1 })) },
  S2: { lines: [1, 2, 3, 4].map(i => ({ t: 'Sloka 2 · řádek ' + i, ch: [{ pos: 0, c: ['G', 'D', 'Em', 'C'][i - 1] }], ph: 1 })) },
  B: { lines: [1, 2].map(i => ({ t: 'Bridge · řádek ' + i, ch: [{ pos: 0, c: ['Em', 'C'][i - 1] }], ph: 1 })) } }, order: ['P', 'S1', 'R', 'S2', 'R', 'B', 'B', 'R', 'O'] };
function resolveTok(tk, secs) {
  if (secs[tk]) return tk;
  const ty = TYPE(tk), base = tk.replace(/\d+$/, '');
  if (secs[base]) return base; if (secs[base + '1']) return base + '1';
  if (ty === 'S' && /^S$/.test(tk) && secs.S1) return 'S1';
  return tk;
}
function buildSlides(song) {
  let p = parseSong(song.text); const demo = !Object.values(p.secs).some(s => s.lines.length);
  if (demo) p = DEMO;
  const { secs, order } = p;
  let toks = String(song.arr || '').split(/[\s,]+/).filter(Boolean).map(t => t.toUpperCase());
  if (!toks.length) toks = order.slice();
  toks = toks.map(t => resolveTok(t, secs));
  const base = { dust: .6, edge: 0, edgeW: 0, spd: .1, glow: 0, glowW: 0, cen: 0, cenW: 0 };
  const L = t => (secs[t] && secs[t].lines) || [];
  const bTot = toks.filter(t => TYPE(t) === 'B').reduce((a, t) => a + L(t).length, 0);
  let afterB = false, verseN = 0, bLine = 0; const out = [];
  toks.forEach((tk, ti) => {
    const ty = TYPE(tk), lines = L(tk), n = lines.length, prevB = ti > 0 && TYPE(toks[ti - 1]) === 'B';
    if (ty === 'S') verseN++;
    if (!n) {
      const look = Object.assign({}, base, ty === 'P' ? { dust: .5 } : ty === 'O' ? { dust: .4, edge: .15, edgeW: .5 } : ty === 'M' ? { edge: .3, edgeW: afterB ? .55 : .3, spd: .3 } : {});
      out.push({ tk, ty, ti, li: 0, n: 1, t: '', ch: [], look, blank: true }); return;
    }
    lines.forEach((l, li) => {
      let look;
      if (ty === 'B') { const q = bTot > 1 ? bLine / (bTot - 1) : 1; look = Object.assign({}, base, { dust: .04 + .96 * q, cen: .12 + .88 * q, cenW: q, spd: .1 + .4 * q }); bLine++; }
      else if (ty === 'R' || ty === 'T') { look = afterB ? Object.assign({}, base, { dust: .9, edge: 1.1, edgeW: .55, spd: 1 }) : verseN >= 2 ? Object.assign({}, base, { edge: .65, edgeW: .85, glow: .2, glowW: 1, spd: .5 }) : Object.assign({}, base, { edge: .6, edgeW: .12, spd: .4 }); }
      else if (ty === 'PR') look = Object.assign({}, base, { glow: .32, glowW: .2 + .3 * (n > 1 ? li / (n - 1) : 1), spd: .2 });
      else look = verseN <= 1 ? base : Object.assign({}, base, { glow: .6, glowW: n > 1 ? li / (n - 1) : 1, spd: .15 });
      out.push({ tk, ty, ti, li, n, t: l.t, ch: l.ch, ph: l.ph, look, burst: (ty === 'R' || ty === 'T') && li === 0 && prevB });
    });
    if (ty === 'B') afterB = true;
  });
  return { slides: out, demo, order, secs, toks };
}
/* Planning Center -> naše píseň */
function pcoToSong(x) {
  const text = (x.chart && x.chart.trim()) ? x.chart : (x.lyrics || '');
  const p = parseSong(text);
  const toks = (x.sequence || []).map(s => secKey(s)).filter(Boolean).map(t => t === 'S' ? 'S1' : t).map(t => resolveTok(t, p.secs));
  const mt = String(x.meter || '').replace(/\s/g, ''), sig = mt === '3/4' ? '3/4' : /^(6|12)\/8$/.test(mt) ? '6/8' : mt ? '4/4' : '';
  return { title: x.title, author: x.author || '', key: x.key || '', bpm: x.bpm || 0, sig, arr: toks.join(' '), text, pco: { song: x.pcoSongId, arr: x.pcoArrId, arrangement: x.arrangement || '' } };
}

/* ======================= EXPORT ======================= */
const safeName = s => (s || 'pisen').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'pisen';
const EN = { S: 'Verse', PR: 'Pre-Chorus', R: 'Chorus', B: 'Bridge', T: 'Tag', P: 'Intro', M: 'Instrumental', O: 'Outro' };
const secEn = k => { const ty = TYPE(k), n = k.replace(/^[A-Z]+/, ''); return EN[ty] + (n ? ' ' + n : ''); };
const OLN = { S: 'v', PR: 'p', R: 'c', B: 'b', T: 'e', P: 'i', M: 'i', O: 'o' };
const olName = k => { const ty = TYPE(k), n = k.replace(/^[A-Z]+/, ''); return OLN[ty] + (n || '1'); };
function withChords(l) { let s = l.t; [...(l.ch || [])].sort((a, b) => b.pos - a.pos).forEach(c => { const p = Math.min(c.pos, s.length); s = s.slice(0, p) + '[' + c.c + ']' + s.slice(p); }); return s; }
function songParts(sg) { const p = parseSong(sg.text); const defined = [...new Set(p.order)].filter(k => p.secs[k] && p.secs[k].lines.length);
  let toks = String(sg.arr || '').split(/[\s,]+/).filter(Boolean).map(t => resolveTok(t.toUpperCase(), p.secs)); if (!toks.length) toks = p.order.slice(); return { p, defined, toks }; }
function toTxt(sg) { const { p, defined } = songParts(sg); let o = sg.title + '\n'; defined.forEach(k => { o += '\n' + secEn(k) + '\n'; p.secs[k].lines.forEach(l => { o += l.t + '\n\n'; }); o = o.replace(/\n\n$/, '\n'); }); return o.trim() + '\n'; }
function toCho(sg) { const { p, defined, toks } = songParts(sg);
  let o = `{title: ${sg.title}}\n` + (sg.author ? `{artist: ${sg.author}}\n` : '') + (sg.key ? `{key: ${sg.key}}\n` : '') + (sg.bpm ? `{tempo: ${sg.bpm}}\n` : '') + (toks.length ? `{comment: Pořadí: ${toks.map(secName).join(', ')}}\n` : '');
  const env = { S: 'verse', R: 'chorus', B: 'bridge' };
  defined.forEach(k => { const e = env[TYPE(k)]; o += '\n' + (e ? `{start_of_${e}: ${secName(k)}}` : `{comment: ${secName(k)}}`) + '\n'; p.secs[k].lines.forEach(l => o += withChords(l) + '\n'); if (e) o += `{end_of_${e}}\n`; });
  return o; }
function toXml(sg) { const { p, defined, toks } = songParts(sg); const x = esc;
  const order = toks.filter(t => p.secs[t] && p.secs[t].lines.length).map(olName).join(' ');
  const line = l => { let s = '', last = 0; [...(l.ch || [])].sort((a, b) => a.pos - b.pos).forEach(c => { const pp = Math.min(c.pos, l.t.length); s += x(l.t.slice(last, pp)) + `<chord name="${x(c.c)}"/>`; last = pp; }); return s + x(l.t.slice(last)); };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9" createdIn="WhyUs PRO" modifiedDate="${new Date().toISOString().slice(0, 19)}">\n <properties>\n  <titles><title>${x(sg.title)}</title></titles>\n` + (sg.author ? `  <authors><author>${x(sg.author)}</author></authors>\n` : '') + (order ? `  <verseOrder>${order}</verseOrder>\n` : '') + (sg.key ? `  <key>${x(sg.key)}</key>\n` : '') + (sg.bpm ? `  <tempo type="bpm">${sg.bpm}</tempo>\n` : '') + ` </properties>\n <lyrics>\n` +
    defined.map(k => `  <verse name="${olName(k)}">\n   <lines>${p.secs[k].lines.map(line).join('<br/>')}</lines>\n  </verse>\n`).join('') + ` </lyrics>\n</song>\n`; }
function toBook(list) {
  const body = list.map((sg, n) => { const { p, defined, toks } = songParts(sg);
    return `<section><h1>${n + 1}. ${esc(sg.title)}</h1><p class="m">${[sg.author, sg.key ? 'Tónina ' + sg.key : '', sg.bpm ? sg.bpm + ' BPM' : ''].filter(Boolean).map(esc).join(' · ')}</p>${toks.length ? `<p class="m">Pořadí: ${esc(toks.map(secName).join(' → '))}</p>` : ''}` +
      defined.map(k => `<h2>${esc(secName(k))}</h2><pre>${p.secs[k].lines.map(l => { const c = chordLine(l.ch); return (c ? `<b>${esc(c)}</b>\n` : '') + esc(l.t); }).join('\n')}</pre>`).join('') + '</section>'; }).join('');
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>Zpěvník</title><style>body{font:14px/1.4 Arial,sans-serif;margin:16mm}section{page-break-after:always}h1{font-size:22px;margin:0 0 4px}h2{font-size:13px;margin:14px 0 2px;text-transform:uppercase;color:#555}.m{margin:0;color:#555}pre{font:14px/1.35 Consolas,"Courier New",monospace;margin:0}pre b{color:#b0006b}</style></head><body>${body}<script nonce="${NONCE}">window.onload=()=>window.print()<\/script></body></html>`; }

G.CH = { ENGINE, BANDENG, STAGE_HTML, BAND_HTML, BUILTIN, MODES, BASES, BP_DEFAULT, LIGHTS, baseOf, lightOf, bgState, secMediaKey, CHORD, strip, esc, secKey, TYPE, secName, SECCOL, parseSong, chordLine, buildSlides, resolveTok, pcoToSong,
  safeName, toTxt, toCho, toXml, toBook, songParts };
})(window);
