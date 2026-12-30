// Glass — text and stickers on the shared picture ("objects"). Part of the drawing engine (loaded together with annot.js, lazily, never at page load).
// An object is { from, id, k: 't' | 's', x, y, w, r, c, t?, fs?, s? }: x, y = its CENTRE in 0..10000 of the shared frame (like the strokes), w = its width in 1/10000 of the frame width, r = its turn in whole degrees,
// a text also has fs (the size of its letters, same unit as w) and t (the words, up to 200 characters, 8 lines), a sticker has s ('s' star, 'c' tick, 'k' cross). So the picture scales it: on a phone it is small, like the page.
// Everything is sent whole (create, move, resize, turn, new words are all one message 'ob'), so a lost message never leaves a half object; 'od' deletes. The server checks, limits and relays; the one who made it (and the moderators) may change it.
// Typing happens in a REAL <textarea> (so the keyboards, IME, Cyrillic, dictation all work as they do everywhere): over the object on a laptop, in a bar above the keyboard on a phone. The canvas only draws.
export const STICKERS = { s: { c: '#f5a524', n: 'anStickStar' }, c: { c: '#1fa98a', n: 'anStickTick' }, k: { c: '#e5484d', n: 'anStickCross' } };
// the drawings of the three (a 100 x 100 box; [path, fill, stroke, width], one over the other; a white contour first, so they read on any page). Their colours are their own: `c` of a sticker still travels, for pages of an older version, which draw their own signs
const DRAWN = { s: [['M50 11L60.87 37.03L88.99 39.33L67.59 57.72L74.1 85.17L50 70.5L25.9 85.17L32.41 57.72L11.01 39.33L39.13 37.03Z', '', '#fffaf0', 14], ['M50 11L60.87 37.03L88.99 39.33L67.59 57.72L74.1 85.17L50 70.5L25.9 85.17L32.41 57.72L11.01 39.33L39.13 37.03Z', '', '#3a2413', 6], ['M50 11L60.87 37.03L88.99 39.33L67.59 57.72L74.1 85.17L50 70.5L25.9 85.17L32.41 57.72L11.01 39.33L39.13 37.03Z', '#e9b949', '', 0], ['M50 52L50 11L39.13 37.03ZM50 52L88.99 39.33L60.87 37.03ZM50 52L74.1 85.17L67.59 57.72ZM50 52L25.9 85.17L50 70.5ZM50 52L11.01 39.33L32.41 57.72Z', '#c98f2a', '', 0], ['M50 52L50 11L60.87 37.03ZM50 52L88.99 39.33L67.59 57.72ZM50 52L74.1 85.17L50 70.5ZM50 52L25.9 85.17L32.41 57.72ZM50 52L11.01 39.33L39.13 37.03Z', '#f6d687', '', 0], ['M49.18 36.75L46.35 43.53M48.86 30.94L44.95 40.3M48.55 25.13L43.56 37.07M48.24 19.32L42.17 33.84M64.25 46.51L56.93 45.91M69.68 44.41L59.57 43.59M75.11 42.32L62.21 41.26M80.54 40.23L64.85 38.94M59.63 63.86L57.94 56.71M63.3 68.37L60.96 58.5M66.97 72.89L63.98 60.29M70.64 77.41L67.01 62.09M41.7 64.82L47.98 61M38.54 69.71L47.2 64.43M35.38 74.59L46.43 67.86M32.21 79.48L45.66 71.29M35.24 48.07L40.81 52.86M29.62 46.57L37.31 53.18M24 45.07L33.81 53.51M18.37 43.58L30.31 53.84', '', '#8a5a17', 0.9], ['M50 52L50 11M50 52L88.99 39.33M50 52L74.1 85.17M50 52L25.9 85.17M50 52L11.01 39.33', '', '#8a5a17', 1.1]], c: [['M10.28 59.72L41.67 91.1L91.32 31.05L76.68 18.95L40.33 62.9L23.72 46.28Z', '', '#fffaf0', 14], ['M10.28 59.72L41.67 91.1L91.32 31.05L76.68 18.95L40.33 62.9L23.72 46.28Z', '', '#1f3a22', 6], ['M10.28 59.72L41.67 91.1L91.32 31.05L76.68 18.95L40.33 62.9L23.72 46.28Z', '#3f7a45', '', 0], ['M23.72 46.28L40.33 62.9L76.68 18.95L84 25L41 77L17 53Z', '#6da565', '', 0], ['M19.56 58.92L15.87 62.62M22.53 61.89L18.84 65.59M25.5 64.86L21.81 68.56M28.47 67.83L24.78 71.53M31.44 70.8L27.75 74.5M34.41 73.77L30.72 77.47M46.65 73.89L50.68 77.22M49.33 70.65L53.36 73.98M52.01 67.42L56.03 70.75M54.68 64.18L58.71 67.51M57.36 60.94L61.39 64.27M60.04 57.71L64.06 61.04M62.71 54.47L66.74 57.8M65.39 51.23L69.42 54.56M68.07 48L72.09 51.33M70.74 44.76L74.77 48.09M73.42 41.52L77.45 44.85M76.1 38.29L80.12 41.62M78.77 35.05L82.8 38.38M81.45 31.81L85.48 35.14', '', '#24502c', 1], ['M17 53L41 77L84 25', '', '#24502c', 1.2]], k: [['M15.28 28.72L71.28 84.72L84.72 71.28L28.72 15.28ZM71.28 15.28L15.28 71.28L28.72 84.72L84.72 28.72Z', '', '#fffaf0', 14], ['M15.28 28.72L71.28 84.72L84.72 71.28L28.72 15.28ZM71.28 15.28L15.28 71.28L28.72 84.72L84.72 28.72Z', '', '#4a190c', 6], ['M15.28 28.72L71.28 84.72L84.72 71.28L28.72 15.28Z', '#a83c23', '', 0], ['M28.72 15.28L84.72 71.28L78 78L22 22Z', '#d3694a', '', 0], ['M24.56 27.92L20.87 31.62M27.53 30.89L23.84 34.59M30.5 33.86L26.81 37.56M33.47 36.83L29.78 40.53M36.44 39.8L32.75 43.5M39.41 42.77L35.72 46.47M42.38 45.74L38.69 49.44M45.35 48.71L41.66 52.41M48.32 51.68L44.63 55.38M51.29 54.65L47.6 58.35M54.26 57.62L50.57 61.32M57.23 60.59L53.54 64.28M60.2 63.56L56.51 67.25M63.17 66.53L59.48 70.22M66.14 69.5L62.45 73.19M69.11 72.47L65.42 76.16M72.08 75.44L68.39 79.13', '', '#6f2210', 1], ['M22 22L78 78', '', '#6f2210', 1.2], ['M71.28 15.28L15.28 71.28L28.72 84.72L84.72 28.72Z', '', '#4a190c', 2.2], ['M71.28 15.28L15.28 71.28L28.72 84.72L84.72 28.72Z', '#a83c23', '', 0], ['M84.72 28.72L28.72 84.72L22 78L78 22Z', '#d3694a', '', 0], ['M72.08 24.56L68.38 20.87M69.11 27.53L65.41 23.84M66.14 30.5L62.44 26.81M63.17 33.47L59.47 29.78M60.2 36.44L56.5 32.75M57.23 39.41L53.53 35.72M54.26 42.38L50.56 38.69M51.29 45.35L47.59 41.66M48.32 48.32L44.62 44.63M45.35 51.29L41.65 47.6M42.38 54.26L38.68 50.57M39.41 57.23L35.72 53.54M36.44 60.2L32.75 56.51M33.47 63.17L29.78 59.48M30.5 66.14L26.81 62.45M27.53 69.11L23.84 65.42M24.56 72.08L20.87 68.39', '', '#6f2210', 1], ['M78 22L22 78', '', '#6f2210', 1.2]] };
export const stickerSvg = (s) => `<svg class="ic an-pic" viewBox="0 0 100 100" aria-hidden="true">${DRAWN[s].map(([d, f, c, w]) => `<path d="${d}" fill="${f || 'none'}"${c ? ` stroke="${c}" stroke-width="${w}"` : ' stroke="none"'}/>`).join('')}</svg>`;
let P2D = null; const layers = (s) => (P2D ||= Object.fromEntries(Object.entries(DRAWN).map(([k, l]) => [k, l.map(([d, f, c, w]) => [new Path2D(d), f, c, w])])))[s] || P2D.s;
const SIGNS = /[\u2705\u274C\u2764\u2B50\u{1F389}-\u{1F973}]/u, FONT = '"Glass Signs","Onest","Glass Sans Fallback",system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const DEF_FS = 400, DEF_STK = 640, MIN_FS = 60, MAX_FS = 1600, MIN_W = 200, MAXC = 10000, TEXT_MAX = 200, LINES_MAX = 8, SNAP = [0, 45, 90, 135, 180, 225, 270, 315];
const rad = (d) => (d * Math.PI) / 180;

export function installObjects(A, X) {
  const { env, tr, ico, toPx, V, measure, dirty, emit, me, clampI, rid, haloOf, phoneQ, coarse, key, bars } = X;
  const O = (A.O = {}); A.objs = new Map(); A.sel = ''; A.edit = null; A.stk = 's'; A.og = null; A.og2 = null;
  const mctx = document.createElement('canvas').getContext('2d'); let fontReady = 0, signsP = null; // (how many times the letters have changed: the lines are broken again after it)
  try { document.fonts?.load('600 20px "Onest"', 'Аa').then(() => fresh()).catch(() => {}); } catch {}
  const fresh = () => { fontReady++; for (const o of A.objs.values()) o._l = null; dirty(); };
  const needSigns = (s) => { if (!signsP && SIGNS.test(s)) signsP = Promise.resolve(document.fonts?.load('20px "Glass Signs"', '\u{1F525}')).then(fresh, () => {}); }; // our signs are a font of their own, fetched when the first of them is written (asked for by its own name: a list with a local face in it is refused where that face is missing, as on Android)
  O.ready = async () => { for (const o of A.objs.values()) if (o.t) needSigns(o.t); await signsP; }; // before a picture is saved
  const ok = (k) => typeof k === 'string' && A.objs.get(k);
  const mineId = () => me().id;
  const canMod = (o) => !!o && !!A.sess && (o.from === mineId() ? A.canDraw() : A.isMod());
  O.canMod = canMod;
  const isHand = (o) => !!o && (A.edit?.o === o || A.og?.o === o || A.og2?.o === o); // being dragged, or its words are being written, here and now (an object that is only selected is not in the hand)
  O.inHand = isHand;
  const sigOf = (o) => [Math.round(o.x), Math.round(o.y), Math.round(o.w), ((Math.round(o.r) % 360) + 360) % 360, o.c, Math.round(o.fs || 0), o.k === 't' ? o.t : o.st].join('|'); // everything that is drawn of it, as it goes over the wire
  const state = (o) => ({ x: o.x, y: o.y, w: o.w, r: o.r, c: o.c, ...(o.k === 't' ? { t: o.t, fs: o.fs, auto: o.auto } : {}) });
  function note(o, was, kind) { // one step of "Отменить": how it was before (a row of small steps of one kind, a key held down, is one)
    const k = key(o.from, o.id), now = state(o), at = performance.now(), last = A.mine[A.mine.length - 1]?.ch; A.redoSt = [];
    if (last && last.k === k && last.kind === kind && kind !== 'drag' && at - last.at < 1200) { last.now = now; last.at = at; } else A.mine.push({ ch: { k, kind, was, now, at } }); bars();
  }
  O.change = (ch, which) => { // a change is taken back, or done again: only what this step had changed. What somebody has written, moved or enlarged since stays (a move that is taken back moves it by the same way)
    const o = A.objs.get(ch.k); if (!o || !canMod(o) || isHand(o)) return false; const to = ch[which], from = ch[which === 'was' ? 'now' : 'was']; let exact = true, did = false; if (from.t !== to.t && o.t !== from.t) return false; // (other words are there by now)
    for (const f of ['t', 'c', 'auto', 'x', 'y', 'r', 'w', 'fs']) { if (from[f] === to[f]) continue; if (o[f] === from[f]) o[f] = to[f]; else if (typeof o[f] !== 'number') continue; else { exact = false; o[f] = f === 'r' ? (((o.r + to.r - from.r) % 360) + 360) % 360 : f === 'w' ? Math.max(MIN_W, Math.min(MAXC, o.w * to.w / from.w)) : f === 'fs' ? Math.max(MIN_FS, Math.min(MAX_FS, o.fs * to.fs / from.fs)) : Math.max(0, Math.min(MAXC, o[f] + to[f] - from[f])); } did = true; }
    if (!did) return false; o._l = null; if (!exact) { const sf = [...A.surfaces][0]; try { if (sf) { measure(sf); fitIn(o, sf); } } catch {} } send(o, true); if (A.tool === 't' || A.tool === 'k') A.sel = ch.k; syncUI(); dirty(); return true;
  };

  // ---------- geometry (everything in layout px of the picture box: the same px as the strokes, before the viewer's zoom) ----------
  function lay(sf, o) { // the lines of a text at this picture size
    const fs = Math.max(4, (o.fs / MAXC) * sf.rect.w), W = Math.max(8, (o.w / MAXC) * sf.rect.w), pad = fs * 0.3, sig = o.t + '|' + o.w + '|' + o.fs + '|' + Math.round(sf.rect.w * 4) + fontReady;
    if (o._l && o._l.sig === sig) return o._l; needSigns(o.t || '');
    mctx.font = `600 ${fs}px ${FONT}`; const avail = Math.max(fs, W - 2 * pad), lines = [], wd = (s) => mctx.measureText(s).width;
    for (const para of String(o.t || '').split('\n')) {
      let line = ''; for (const word of para.split(' ')) {
        const test = line ? line + ' ' + word : word; if (wd(test) <= avail || !line && !word) { line = test; continue; }
        if (line) { lines.push(line); line = ''; }
        if (wd(word) <= avail) { line = word; continue; }
        let chunk = ''; for (const ch of [...word]) { if (chunk && wd(chunk + ch) > avail) { lines.push(chunk); chunk = ch; } else chunk += ch; } line = chunk;
      }
      lines.push(line);
    }
    const lh = fs * 1.22, widest = lines.reduce((m, l) => Math.max(m, wd(l)), 0);
    return (o._l = { sig, fs, W, H: Math.max(1, lines.length) * lh + 2 * pad, lh, pad, lines, widest });
  }
  function natural(sf, o) { // the width the words need on ONE line each (what 'fit to the words' means)
    const fs = Math.max(4, (o.fs / MAXC) * sf.rect.w); mctx.font = `600 ${fs}px ${FONT}`; let m = 0; for (const para of String(o.t || ' ').split('\n')) m = Math.max(m, mctx.measureText(para || ' ').width); return m + 2 * fs * 0.3 + 4;
  }
  function box(sf, o) { const [cx, cy] = toPx(sf, o.x, o.y); if (o.k === 's') { const S = (o.w / MAXC) * sf.rect.w; return { cx, cy, W: S, H: S }; } const L = lay(sf, o); return { cx, cy, W: L.W, H: L.H, L }; }
  const toLocal = (b, o, p) => { const a = -rad(o.r), dx = p[0] - b.cx, dy = p[1] - b.cy; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
  const fromLocal = (b, o, l) => { const a = rad(o.r); return [b.cx + l[0] * Math.cos(a) - l[1] * Math.sin(a), b.cy + l[0] * Math.sin(a) + l[1] * Math.cos(a)]; };
  const lpx = (sf, e) => { const bb = sf.box.getBoundingClientRect(), v = V(sf); return [((e.clientX - bb.left) * ((sf.W || bb.width) / (bb.width || 1)) - v.x) / v.k, ((e.clientY - bb.top) * ((sf.H || bb.height) / (bb.height || 1)) - v.y) / v.k]; };
  const unit = (sf, px) => [clampI(((px[0] - sf.rect.x) / sf.rect.w) * MAXC), clampI(((px[1] - sf.rect.y) / sf.rect.h) * MAXC)];
  const hitObj = (sf, o, p, tol = 0) => { const b = box(sf, o), l = toLocal(b, o, p); return Math.abs(l[0]) <= b.W / 2 + tol && Math.abs(l[1]) <= b.H / 2 + tol; };
  const topHit = (sf, p) => { const tol = (coarse.matches ? 10 : 5) / V(sf).k; let r = null; for (const o of A.objs.values()) if ((A.tool !== 'k' || o.k === 's') && hitObj(sf, o, p, tol)) r = o; return r; }; // (the last drawn is the one on top; with a sticker in the hand a word is no obstacle: the tick goes on the answer)
  O.hit = (sf, p) => { for (const o of [...A.objs.values()].reverse()) if (hitObj(sf, o, p, 4)) return o; return null; };

  // ---------- drawing ----------
  function drawObj(ctx, sf, o) {
    const b = box(sf, o); ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate(rad(o.r)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.k === 't') {
      const L = b.L; ctx.font = `600 ${L.fs}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = o.c; ctx.strokeStyle = haloOf(o.c); ctx.lineWidth = Math.max(2, L.fs * 0.15); ctx.miterLimit = 2;
      L.lines.forEach((ln, i) => { const x = -L.W / 2 + L.pad, y = -L.H / 2 + L.pad + (i + 0.5) * L.lh; if (!ln) return; if (!SIGNS.test(ln)) { ctx.strokeText(ln, x, y); ctx.fillText(ln, x, y); return; }
        let at = 0; for (const part of ln.split(/((?:[\u2705\u274C\u2764\u2B50\u{1F389}-\u{1F973}]\uFE0F?)+)/u)) { if (part) { const px = x + ctx.measureText(ln.slice(0, at)).width; if (!SIGNS.test(part)) ctx.strokeText(part, px, y); ctx.fillText(part, px, y); } at += part.length; } }); // (a sign is a picture: it gets no edge of paint)
    } else {
      const k = b.W / 100; ctx.scale(k, k); ctx.translate(-50, -50); for (const [p, f, c, w] of layers(o.st)) { if (f) { ctx.fillStyle = f; ctx.fill(p); } if (c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(p); } }
    }
    ctx.restore();
  }
  const isLive = (k) => k === A.sel || (A.edit && key(A.edit.o.from, A.edit.o.id) === k) || (A.og?.o && key(A.og.o.from, A.og.o.id) === k);
  O.hash = () => { let h = (A.objs.size + fontReady * 7919) | 0; for (const [k, o] of A.objs) { if (isLive(k)) continue; const s = o.id + sigOf(o); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h | 0; };
  O.paintCommitted = (ctx, sf) => { for (const [k, o] of A.objs) if (!isLive(k) && !(A.edit?.inPlace && key(A.edit.o.from, A.edit.o.id) === k)) drawObj(ctx, sf, o); };
  O.paintLive = (ctx, sf, now) => {
    void now; for (const [k, o] of A.objs) if (isLive(k) && !(A.edit?.inPlace && key(A.edit.o.from, A.edit.o.id) === k)) drawObj(ctx, sf, o);
  };
  O.paintSel = (ctx, sf) => { const s = A.sel && A.objs.get(A.sel); if (s && A.drawing && !A.edit?.inPlace) drawSel(ctx, sf, s); if (A.edit?.inPlace && A.edit.sf === sf) placeEdit(A.edit); };
  O.draw = (ctx, sf) => { for (const o of A.objs.values()) drawObj(ctx, sf, o); }; // (a picture to save, a recording: all of them, no frames)
  const HR = () => (coarse.matches ? 8 : 5.5), INK_BLUE = '#1d2c7c';
  function handles(sf, o) { // positions in the object's own space (px, unzoomed); the handles keep their size on screen
    const b = box(sf, o), k = V(sf).k, hw = b.W / 2, hh = b.H / 2, near = Math.min(b.W, b.H) * k < (coarse.matches ? 44 : 26), h = near ? [{ n: 'scale', l: [hw + (coarse.matches ? 16 : 4) / k, hh + (coarse.matches ? 16 : 4) / k] }] : [{ n: 'scale', l: [-hw, -hh] }, { n: 'scale', l: [hw, -hh] }, { n: 'scale', l: [hw, hh] }, { n: 'scale', l: [-hw, hh] }]; // (a small object has one corner to pull, a little outside it: four would lie under one finger)
    if (o.k === 't' && b.H * k >= 46) h.push({ n: 'stretch', l: [hw, 0], s: 1 }, { n: 'stretch', l: [-hw, 0], s: -1 }); // (a one-line label is too low for side handles next to the corner ones: its width follows the words, or the corners)
    const up = (coarse.matches ? (near ? 46 : 34) : 26) / k; h.push({ n: 'rotate', l: [0, -hh - up] }); return { b, h, k, up };
  }
  function drawSel(ctx, sf, o) {
    const { b, h, k, up } = handles(sf, o), hw = b.W / 2, hh = b.H / 2, mine = canMod(o) && !A.edit; ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate(rad(o.r));
    ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(255,243,224,.9)'; ctx.strokeRect(-hw, -hh, b.W, b.H); ctx.lineWidth = 1.2 / k; ctx.strokeStyle = INK_BLUE; ctx.strokeRect(-hw, -hh, b.W, b.H); // (a fine gold line with a light one under it: it is seen on a white page and on a dark one)
    if (mine) {
      ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(0, -hh - up + HR() / k); ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(255,243,224,.9)'; ctx.stroke(); ctx.lineWidth = 1.2 / k; ctx.strokeStyle = INK_BLUE; ctx.stroke();
      for (const q of h) { const r = HR() / k; ctx.beginPath(); if (q.n === 'rotate') { const R2 = r * 1.35, i2 = R2 * 0.42; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, d = i % 2 ? i2 : i % 4 ? R2 * 0.72 : R2; ctx[i ? 'lineTo' : 'moveTo'](q.l[0] + Math.sin(a) * d, q.l[1] - Math.cos(a) * d); } ctx.closePath(); } else if (q.n === 'stretch') ctx.roundRect ? ctx.roundRect(q.l[0] - r * 0.7, q.l[1] - r * 1.15, r * 1.4, r * 2.3, r * 0.5) : ctx.rect(q.l[0] - r * 0.7, q.l[1] - r * 1.15, r * 1.4, r * 2.3); else ctx.arc(q.l[0], q.l[1], r, 0, 6.3);
        ctx.fillStyle = q.n === 'rotate' ? '#ffd79d' : '#fff3e0'; ctx.lineJoin = 'round'; ctx.lineWidth = 3 / k; ctx.strokeStyle = INK_BLUE; ctx.stroke(); ctx.fill(); }
    }
    ctx.restore();
  }
  function hitHandle(sf, o, p) {
    const { b, h, k } = handles(sf, o), tol = (coarse.matches ? 22 : 12) / k; let best = null, bd = 1e9;
    for (const q of h) { const [hx, hy] = fromLocal(b, o, q.l), d = Math.hypot(p[0] - hx, p[1] - hy); if (d <= tol && d < bd) { best = q; bd = d; } } return best;
  }

  // ---------- messages ----------
  // (n: this one is new, or brought back on purpose; without it the server refuses what somebody else has just deleted)
  const wire = (o) => ({ a: 'ob', id: o.id, ...(o._sent || o.from !== mineId() ? {} : { n: 1 }), ...(o.pg ? { pg: o.pg } : {}), k: o.k, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), r: ((Math.round(o.r) % 360) + 360) % 360, c: o.c, ...(o.k === 't' ? { t: o.t, fs: Math.round(o.fs) } : { st: o.st }), ...(o.from !== mineId() ? { who: o.from } : {}) });
  function send(o, force) { // a drag sends ~14 a second; the last position always goes
    const now = performance.now(); if (!force && now - (o._tx || 0) < 70) { clearTimeout(o._tt); o._tt = setTimeout(() => { if ([...A.pgs.values()].some((p) => p.objs.get(key(o.from, o.id)) === o)) send(o, true); }, 80); return; } // (not when it was deleted or replaced meanwhile)
    clearTimeout(o._tt); o._tx = now; if (o.k === 't' && !String(o.t || '').trim()) return; const q = wire(o); o.x = q.x; o.y = q.y; o.w = q.w; o.r = q.r; if (o.fs != null) o.fs = q.fs; /* (what is kept here is what went out: the same numbers everywhere) */ if (emit(q)) { o._sent = true; o._w = sigOf(o); } o._q = A.sq;
  }
  O.send = send;
  function put(from, m, own) { // an object arrived (or was created here): kept as it came
    const k = key(from, m.id), old = A.objs.get(k); if (old && isHand(old)) { if (A.edit?.o === old) theirs(A.edit, m); else (A.og?.o === old ? A.og : A.og2).late = m; return old; } // (it is in the hand here as well: whoever lets go last decides, and a touch that changed nothing takes over what the other one did)
    const o = old || { from, id: m.id }; o.pg = A.pg; Object.assign(o, { k: m.k, x: m.x, y: m.y, w: m.w, r: m.r, c: m.c }); if (m.k === 't') { o.t = String(m.t || ''); o.fs = m.fs; } else o.st = m.st; o._l = null; if (!own) { o._sent = true; o._w = sigOf(o); } A.objs.set(k, o); return o;
  }
  function theirs(E, m) { // somebody else changed the text that is open here (the teacher corrects, the pupil is still in it): as long as nothing new was typed here their words come into the field; otherwise what is written here goes out when it is finished
    const o = E.o, ta = E.ta, was = E.orig = { t: String(m.t || ''), x: m.x, y: m.y, w: m.w, r: m.r, c: m.c, fs: m.fs, auto: false }; o._sent = true; o._w = sigOf({ ...was, k: 't' }); if (cleanText(ta.value) !== E.base) return;
    const p = ta.selectionStart; Object.assign(o, was); o._l = null; E.base = ta.value = was.t; try { ta.setSelectionRange(Math.min(p, was.t.length), Math.min(p, was.t.length)); } catch {}
    if (E.inPlace) { const b = box(E.sf, { ...o, t: o.t || 'Аy' }); E.left = b.cx - b.W / 2; E.top = b.cy - b.H / 2; E.cx = b.cx; E.cy = b.cy; } onInput(E, true);
  }
  const gone = (k) => { if (A.sel === k) A.sel = ''; if (A.edit && key(A.edit.o.from, A.edit.o.id) === k) closeEdit(true, true); if (A.og?.o && key(A.og.o.from, A.og.o.id) === k) A.og = null; if (A.og2?.o && A.og2.o === A.objs.get(k)) A.og2 = null; A.objs.delete(k); };
  O.onMsg = (m) => { // true: handled here
    const me0 = mineId();
    if (m.a === 'ob' && m.q) { const o = A.objs.get(key(m.from, m.id)); if (o && o._q === m.q && (m.no || A.edit?.o !== o)) { put(m.from, m, false); dirty(); } return true; } // the answer to our own last change of it: somebody else changed the same thing in the same moment, or it was not taken (no); this is what everybody has now. Whatever was done with it here since then has an answer of its own
    if (m.a === 'ob') { if (m.from === me0 && !m.by) return true; const had = A.objs.has(key(m.from, m.id)); const o = put(m.from, m, false); if (!had) env.objNew?.(m.from, o); dirty(); return true; }
    if (m.a === 'od' && m.q && ((m.from === me0 ? A.tq.get('o:' + m.id) : A.fq.get('o:' + m.from + ':' + m.id)?.q) || 0) > m.q) return true; // our own taking away, told back; it has been brought back here since
    if (m.a === 'od') { gone(key(m.from, m.id)); A.mine = A.mine.filter((i) => i !== 'o:' + m.id || m.from !== me0); dirty(); bars(); if (m.ev && m.from === me0) env.evicted?.(); return true; }
    if (m.a === 'obulk') { for (const o of m.objs || []) { const k = key(o.from, o.id), own = o.from === me0; if (A.snap) { A.snap.seenO.set(k, o); if (own && (A.objs.has(k) || (A.tq.get('o:' + o.id) || 0) > A.snap.aq)) continue; } put(o.from, o, false); if (own && !A.mine.includes('o:' + o.id)) A.mine.push('o:' + o.id); } X.more(); dirty(); bars(); return true; }
    if (m.a === 'orej') { const k = key(me0, m.id); if (m.q && (A.tq.get('o:' + m.id) || 0) > m.q) return true; if (A.objs.has(k)) { gone(k); A.mine = A.mine.filter((i) => i !== 'o:' + m.id); emit({ a: 'od', id: m.id }); syncUI(); dirty(); bars(); } return true; }
    if (m.a === 'rm') { const K = m.o ? X.keysOf(m.o) : null; for (const [k, o] of [...A.objs]) if (K ? K.has(k) : o.from === m.who) gone(k); syncUI(); dirty(); bars(); return false; } // (the engine removes the strokes: it carries on)
    return false;
  };
  O.onClear = (all, from, keys, before) => { // keys: exactly these; before: a clear that is given again: what was made after it stays. Words that are being written here at this moment outlive somebody's clear, like a line in the hand: they go out when they are finished
    let n = 0; for (const [k, o] of [...A.objs]) {
      if (keys ? !keys.has(k) : !(all || o.from === from)) continue; if (before && o.from === mineId() && ((A.tq.get('o:' + o.id) || 0) > before || !o._sent)) continue;
      const E = A.edit; if (keys && E?.o === o && o.from === mineId() && cleanText(E.ta.value).trim() && (E.isNew || cleanText(E.ta.value) !== E.base)) { o._sent = false; o._w = ''; E.isNew = true; continue; } gone(k); n++;
    } if (n) syncUI(); return n;
  };

  // ---------- creating, selecting, deleting ----------
  function select(o) { const k = o ? key(o.from, o.id) : ''; if (A.sel === k) return; A.sel = k; if (o) env.live?.(tr(o.k === 't' ? 'anSelText' : 'anSelStick', { t: (o.t || '').slice(0, 40), n: tr(STICKERS[o.st]?.n || 'anStickStar') })); syncUI(); dirty(); }
  O.select = select; O.deselect = (quiet) => { if (A.edit) closeEdit(false); if (A.sel) { A.sel = ''; syncUI(); dirty(); } void quiet; };
  function create(sf, kind, p, s) {
    if (!A.sess || !A.canDraw()) return null; measure(sf); const id = rid(), c = kind === 's' ? STICKERS[s].c : A.col();
    const o = kind === 't' ? { from: mineId(), id, k: 't', x: p[0], y: p[1], w: 1600, r: 0, c, t: '', fs: DEF_FS, auto: true, _sent: false } : { from: mineId(), id, k: 's', x: p[0], y: p[1], w: DEF_STK, r: 0, c, st: s, _sent: false };
    if (kind === 't') { const L = lay(sf, { ...o, t: 'Аy' }); o.y = clampI(p[1] + ((L.H / 2) / sf.rect.h) * MAXC); o.x = clampI(p[0] + ((L.W / 2) / sf.rect.w) * MAXC); } // the corner of the box sits where the finger was
    fitIn(o, sf); o.pg = A.pg; A.objs.set(key(o.from, o.id), o); return o;
  }
  const fitIn = (o, sf) => { // the object stays inside the picture: its whole width and (when the picture is known) its whole height
    o.w = Math.min(o.w, MAXC); const half = o.w / 2; o.x = Math.max(Math.min(half, MAXC / 2), Math.min(MAXC - Math.min(half, MAXC / 2), o.x)); o.y = Math.max(0, Math.min(MAXC, o.y));
    if (sf?.rect) { const hh = Math.min(MAXC / 2, (o.k === 't' ? lay(sf, o).H / 2 / sf.rect.h : (o.w / 2 / MAXC) * (sf.rect.w / sf.rect.h)) * MAXC); o.y = Math.max(hh, Math.min(MAXC - hh, o.y)); } o.x = Math.round(o.x); o.y = Math.round(o.y); o.w = Math.round(o.w); // (whole numbers, as on the wire)
  };
  function placeSticker(sf, p) { const o = create(sf, 's', p, A.stk); if (!o) return; fitIn(o, sf); A.mine.push('o:' + o.id); A.redoSt = []; send(o, true); select(o); dirty(); bars(); env.changed?.(); }
  O.remove = (o) => { if (!o) return; const k = key(o.from, o.id), was = o._sent; if (A.edit && key(A.edit.o.from, A.edit.o.id) === k) closeEdit(true, true); gone(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (was || o.from !== mineId()) emit({ a: 'od', id: o.id, ...(o.from !== mineId() ? { who: o.from } : {}) }); env.live?.(tr('anObjDeleted')); syncUI(); dirty(); bars(); env.changed?.(); };
  const takeOut = (o) => { // the bin, the Delete key, a text that was emptied: one step of "Отменить", like a sweep of the eraser
    if (!o || !canMod(o)) return; const c = { ...o, _l: null }, sent = o._sent; O.remove(o); if (c.from === mineId()) A.mine.push({ er: [{ o: c, at: -1 }] }); else if (sent) A.mine.push({ er: [{ o: c, at: -1, who: c.from }] }); A.redoSt = []; bars(); };
  O.removeSel = () => takeOut(A.objs.get(A.sel));
  O.recolor = (c) => { const o = A.objs.get(A.sel); if (o && o.k === 't' && canMod(o) && o.c !== c) { const was = state(o); o.c = c; if (A.edit?.o === o) A.edit.orig.c = c; /* (its words are open: closing them does not bring the old colour back) */ send(o, true); note(o, was, 'c'); dirty(); } };
  O.undoObj = (id) => { const o = A.objs.get(key(mineId(), id)); if (!o) return false; A.redoSt.push({ objUndo: { ...o, _l: null } }); gone(key(mineId(), id)); emit({ a: 'od', id }); syncUI(); dirty(); return true; };
  O.redoObj = (o, at = -1) => { const k = key(o.from, o.id); if (A.objs.has(k)) return false; o._sent = false; A.objs.set(k, o); if (at >= 0) A.mine.splice(Math.min(at, A.mine.length), 0, 'o:' + o.id); else A.mine.push('o:' + o.id); send(o, true); if (A.tool === 't' || A.tool === 'k') A.sel = k; syncUI(); dirty(); return true; };
  O.eraseAt = (sf, p) => { const o = O.hit(sf, p); if (o && canMod(o)) { const c = { ...o, _l: null }, at = o.from === mineId() ? A.mine.indexOf('o:' + o.id) : -1; O.remove(o); return { o: c, at, ...(o.from === mineId() ? {} : { who: o.from }) }; } return false; }; // (returns a copy of what was taken, whose it was and where it stood in the undo list, so the sweep can be undone)
  O.geom = (sf, o) => { measure(sf); const { b, h } = handles(sf, o), v = V(sf), bb = sf.box.getBoundingClientRect(), scr = (q) => [bb.left + q[0] * v.k + v.x, bb.top + q[1] * v.k + v.y]; return { centre: scr([b.cx, b.cy]), W: b.W * v.k, H: b.H * v.k, handles: h.map((q) => ({ n: q.n, s: q.s, p: scr(fromLocal(b, o, q.l)) })) }; }; // (where everything is on the screen: for tests and for the keyboard helpers)
  O.count = (own) => { let n = 0; for (const o of A.objs.values()) if (!own || o.from === mineId()) n++; return n; };
  O.wipe = () => { closeEdit(true, true); A.objs.clear(); A.sel = ''; A.og = A.og2 = null; syncUI(); };
  O.again = (k, m) => { // a moderator's change of somebody else's text or sticker that was lost on the way
    if (m.a === 'od') { gone(k); emit(m); return; } const o = put(m.who, m, true); if (!isHand(o)) send(o, true); };
  O.finishSnap = (sn, todo) => { // the picture the server holds is complete (see the engine: todo = what is done again, by number)
    const meId = mineId(), q = (id) => A.tq.get('o:' + id) || 0;
    A.eachPage((p) => { for (const [k, o] of [...A.objs]) { const srv = sn.seenO.get(k); if (o.from !== meId) { if (!srv && sn.kept.has(o)) gone(k); continue; } // (kept only because it was in the hand here: it was deleted meanwhile)
      if (q(o.id) > sn.aq) todo.push([q(o.id), () => A.inPage(p.id, () => { if (A.objs.get(k) === o) send(o, true); })]); else if (!srv) { if (o._sent) gone(k); else if (!isHand(o)) todo.push([Number.MAX_SAFE_INTEGER, () => A.inPage(p.id, () => { if (A.objs.get(k) === o) send(o, true); })]); /* (made and cleared without a connection, brought back later: nobody but this page has it) */ } else if (!isHand(o) && sigOf(srv) !== sigOf(o)) put(meId, srv, false); } }); // (a text of yours that the teacher moved or corrected during the gap: theirs is what everybody sees)
    for (const [i, n] of A.tq) if (n > sn.aq && i.startsWith('o:')) { const id = i.slice(2), k = key(meId, id); if (sn.seenO.has(k) && ![...A.pgs.values()].some((p) => p.objs.has(k))) todo.push([n, () => emit({ a: 'od', id })]); }
  };

  // ---------- pointer: tools T (text) and K (stickers) are the ones that touch objects ----------
  const wantsPtr = () => A.tool === 't' || A.tool === 'k' || !!A.og;
  O.pointer = (sf, e, type) => {
    if (type === 'down') {
      if (!(A.tool === 't' || A.tool === 'k') || !A.drawing || !A.canDraw() || e.button > 0) return false; if (A.og) return true;
      if (A.edit) { closeEdit(false); }
      measure(sf); const p = lpx(sf, e), sel = A.sel && A.objs.get(A.sel);
      e.preventDefault(); try { sf.cv.setPointerCapture(e.pointerId); } catch {}
      const start = (type2, o, extra) => { A.og = { type: type2, o, o0: o ? state(o) : null, pid: e.pointerId, p0: p, sf, moved: false, touch: e.pointerType === 'touch', ...extra }; };
      if (sel && canMod(sel)) { const h = hitHandle(sf, sel, p); if (h) { const b = box(sf, sel); start(h.n, sel, { h, d0: Math.max(4, Math.hypot(p[0] - b.cx, p[1] - b.cy)), b0: b }); return true; } }
      const o = topHit(sf, p);
      if (o) { const was = A.sel === key(o.from, o.id); select(o); if (canMod(o)) start('move', o, { was }); return true; }
      start('create', null, { pt: unit(sf, p) }); // (made when the finger LIFTS, still and alone: a second finger is a pinch, a drag is not a tap)
      return true;
    }
    const g = A.og; if (!g || e.pointerId !== g.pid) return false;
    if (type === 'move' && g.type === 'create') { const p = lpx(g.sf, e); if (Math.hypot((p[0] - g.p0[0]) * V(g.sf).k, (p[1] - g.p0[1]) * V(g.sf).k) > 8) g.moved = true; return true; }
    if (type === 'move') { e.preventDefault(); const sf2 = g.sf; measure(sf2); const p = lpx(sf2, e), o = g.o; if (!g.moved && Math.hypot((p[0] - g.p0[0]) * V(sf2).k, (p[1] - g.p0[1]) * V(sf2).k) < 4) return true; g.moved = true; dragTo(sf2, g, p); send(o, false); dirty(); return true; }
    if (type === 'up' && g.type === 'create') { A.og = null; if (g.moved || e.type === 'pointercancel') return true; if (A.tool === 'k') placeSticker(g.sf, g.pt); else { const n = create(g.sf, 't', g.pt); if (n) { select(n); A.mine.push('o:' + n.id); A.redoSt = []; openEdit(g.sf, n, true); } } return true; }
    if (type === 'up') { const o = g.o; A.og = null; letGo(g); if (!g.moved && e.type !== 'pointercancel' && g.type === 'move' && g.was && o.k === 't' && canMod(o)) openEdit(g.sf, o, false); syncUI(); dirty(); return true; }
    return false;
  };
  function letGo(g) { const o = g.o; clearTimeout(o._tt); if (g.moved) { send(o, true); note(o, g.o0, 'drag'); env.changed?.(); } else if (g.late) put(o.from, g.late, false); } // (out of the hand: where it was put goes to everybody)
  function dragTo(sf, g, p) {
    const o = g.o, o0 = g.o0, b0 = g.b0 || box(sf, { ...o, ...o0 });
    if (g.type === 'move') { const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1]; o.x = o0.x + (dx / sf.rect.w) * MAXC; o.y = o0.y + (dy / sf.rect.h) * MAXC; fitIn(o, sf); o.x = Math.max(0, Math.min(MAXC, o.x)); }
    else if (g.type === 'scale') { const k = Math.max(0.15, Math.min(8, Math.hypot(p[0] - b0.cx, p[1] - b0.cy) / g.d0)); setScale(o, o0, k); }
    else if (g.type === 'stretch') { const l = toLocal(b0, { ...o0, r: o0.r }, p), W0 = b0.W, s = g.h.s, edge = s * W0 / 2, anchor = -edge, nw = Math.max((MIN_W / MAXC) * sf.rect.w, s * l[0] - s * anchor), shift = (nw - W0) / 2 * s, c = fromLocal(b0, { r: o0.r }, [shift, 0]); o.auto = false;
      o.w = Math.max(MIN_W, Math.min(MAXC, (nw / sf.rect.w) * MAXC)); const u = unit(sf, c); o.x = u[0]; o.y = u[1]; }
    else if (g.type === 'rotate') { let a = (Math.atan2(p[1] - b0.cy, p[0] - b0.cx) * 180) / Math.PI + 90; a = ((a % 360) + 360) % 360; for (const s of SNAP) if (Math.min(Math.abs(a - s), Math.abs(a - s - 360)) < 4) { a = s; break; } o.r = Math.round(a) % 360; }
    o._l = null;
  }
  function setScale(o, o0, k) { if (o.k === 't') { o.fs = Math.max(MIN_FS, Math.min(MAX_FS, o0.fs * k)); const real = o.fs / o0.fs; o.w = Math.max(MIN_W, Math.min(MAXC, o0.w * real)); o.auto = false; } else o.w = Math.max(MIN_W, Math.min(MAXC * 0.9, o0.w * k)); o._l = null; }
  // two fingers on a selected object: size and turn (and move) it; anywhere else they zoom the picture (bindView asks first)
  O.twoStart = (sf, a, b) => {
    const o = A.sel && A.objs.get(A.sel); if (!o || !A.drawing || !canMod(o)) return null; measure(sf); const v = V(sf), L = (q) => [(q[0] - v.x) / v.k, (q[1] - v.y) / v.k], pa = L(a), pb = L(b), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    if (!hitObj(sf, o, mid, 56 / v.k) && !hitObj(sf, o, pa, 30 / v.k) && !hitObj(sf, o, pb, 30 / v.k)) return null;
    let o0 = state(o); if (A.og) { clearTimeout(A.og.o?._tt); if (A.og.o === o) o0 = A.og.o0; A.og = null; } const g = (A.og2 = { sf, o, was: o0, o0: state(o), d0: Math.max(10, Math.hypot(pb[0] - pa[0], pb[1] - pa[1])), a0: Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), m0: mid, moved: false }); return g;
  };
  O.twoMove = (g, a, b) => {
    const sf = g.sf, v = V(sf), L = (q) => [(q[0] - v.x) / v.k, (q[1] - v.y) / v.k], pa = L(a), pb = L(b), o = g.o, d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), an = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    g.moved = true; setScale(o, g.o0, Math.max(0.15, Math.min(8, d / g.d0))); let r = g.o0.r + ((an - g.a0) * 180) / Math.PI; r = ((Math.round(r) % 360) + 360) % 360; for (const s of SNAP) if (Math.min(Math.abs(r - s), Math.abs(r - s - 360)) < 3) { r = s; break; } o.r = r;
    o.x = g.o0.x + ((mid[0] - g.m0[0]) / sf.rect.w) * MAXC; o.y = g.o0.y + ((mid[1] - g.m0[1]) / sf.rect.h) * MAXC; fitIn(o); o._l = null; send(o, false); dirty();
  };
  O.twoEnd = (g) => { if (!g || g.over) return; g.over = true; if (A.og2 === g) A.og2 = null; else return; /* (deleted by somebody meanwhile) */ letGo({ ...g, o0: g.was }); dirty(); };
  O.cancelDrag = () => { const g = A.og; if (!g) return; A.og = null; if (g.type !== 'create') letGo(g); dirty(); };

  // ---------- the text editor: a real textarea ----------
  const docked = () => phoneQ.matches || coarse.matches;
  const cleanText = (v) => { let s = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ''); s = [...s].slice(0, TEXT_MAX).join(''); s = s.split('\n').slice(0, LINES_MAX).join('\n'); return s; };
  function openEdit(sf, o, isNew) {
    closeEdit(false); if (o.auto === undefined) { const w = (o.w / MAXC) * sf.rect.w, n = Math.max((MIN_W / MAXC) * sf.rect.w, Math.min(0.7 * sf.rect.w, natural(sf, o))); o.auto = Math.abs(w - n) <= Math.max(12, w * 0.04); } // (that is not said on the wire: a box as wide as its words was not stretched by anybody)
    const ta = document.createElement('textarea'), dock = docked(); ta.className = 'an-ta' + (dock ? ' docked' : ''); ta.value = o.t || ''; ta.rows = 1; ta.setAttribute('aria-label', tr('anTextAria')); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('spellcheck', 'false'); ta.setAttribute('enterkeyhint', 'enter'); ta.setAttribute('inputmode', 'text'); ta.maxLength = TEXT_MAX; ta.placeholder = tr('anTextPh'); ta.lang = document.documentElement.lang || 'ru';
    const E = (A.edit = { sf, o, ta, isNew, inPlace: !dock, orig: { ...state(o), t: o.t || '' }, base: o.t || '', tm: 0, left: 0, top: 0, bar: null }); o._l = null;
    if (dock) { const bar = document.createElement('div'); bar.className = 'an-ted'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', tr('anTextEdit'));
      bar.innerHTML = `<button type="button" class="an-k an-ted-x" data-ed="del" aria-label="${tr('anTextDel')}">${ico('trash')}</button>`; bar.appendChild(ta); bar.insertAdjacentHTML('beforeend', `<button type="button" class="an-k an-dn an-ted-ok" data-ed="ok" aria-label="${tr('anDone')}">${ico('done')}</button>`);
      document.body.appendChild(bar); E.bar = bar; placeDock(E); const vv = window.visualViewport; E.vv = () => placeDock(E); vv?.addEventListener('resize', E.vv); vv?.addEventListener('scroll', E.vv); }
    else { sf.box.appendChild(ta); const b = box(sf, { ...o, t: o.t || 'Аy' }); E.left = b.cx - b.W / 2; E.top = b.cy - b.H / 2; E.cx = b.cx; E.cy = b.cy; }
    ta.addEventListener('input', () => onInput(E)); ta.addEventListener('keydown', (e) => keyEdit(E, e)); ta.addEventListener('blur', () => { setTimeout(() => { if (A.edit === E && document.activeElement !== ta && !E.bar?.contains(document.activeElement)) closeEdit(false); }, 60); });
    if (E.bar) { E.bar.addEventListener('pointerdown', (e) => { if (e.target !== ta) e.preventDefault(); }); E.bar.addEventListener('click', (e) => { const b = e.target.closest('[data-ed]'); if (!b) return; if (b.dataset.ed === 'ok') closeEdit(false); else binEdit(E); }); }
    if (!dock) placeEdit(E); syncUI(); onInput(E, true); ta.focus({ preventScroll: true }); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {} dirty(); env.live?.(tr('anTextEdit'));
  }
  function placeDock(E) { const vv = window.visualViewport, bar = E.bar; if (!bar) return; const w = vv ? vv.width : innerWidth, top = vv ? vv.offsetTop : 0, left = vv ? vv.offsetLeft : 0, h = vv ? vv.height : innerHeight; const bw = Math.min(w, 600); bar.style.left = Math.round(left + (w - bw) / 2) + 'px'; bar.style.width = Math.round(bw) + 'px'; bar.style.top = 'auto'; bar.style.bottom = 'auto'; bar.style.transform = `translateY(${Math.round(top + h - bar.offsetHeight)}px)`; }
  function placeEdit(E) { // the textarea sits exactly over the object (same size, same turn), also while the picture is zoomed
    const sf = E.sf, o = E.o; measure(sf); sf.box.scrollTop = 0; sf.box.scrollLeft = 0; { const p = E.R, q = sf.rect; if (p && (p.x !== q.x || p.y !== q.y || p.w !== q.w || p.h !== q.h)) { const X = (x) => q.x + ((x - p.x) / p.w) * q.w, Y = (y) => q.y + ((y - p.y) / p.h) * q.h; E.left = X(E.left); E.top = Y(E.top); E.cx = X(E.cx); E.cy = Y(E.cy); } E.R = { x: q.x, y: q.y, w: q.w, h: q.h }; } /* (the window, the chat or a panel has changed the size of the picture under the open field: the words stay at their place of the page) */ const L = lay(sf, { ...o, t: E.ta.value || ' ' }), v = V(sf), k = v.k; if (o.auto) { const need = Math.min(0.7 * sf.rect.w, natural(sf, { ...o, t: E.ta.value || ' ' })); if (Math.abs(need - L.W) > 1) { o.w = Math.max(MIN_W, Math.round((Math.max(need, (MIN_W / MAXC) * sf.rect.w) / sf.rect.w) * MAXC)); o._l = null; } }
    const L2 = lay(sf, { ...o, t: E.ta.value || ' ' }), W = L2.W, H = L2.H, ta = E.ta, R = sf.rect;
    const free = o.auto && !o.r; if (free) { E.left = Math.max(R.x, Math.min(R.x + R.w - W, E.left)); E.top = Math.max(R.y, Math.min(R.y + R.h - H, E.top)); } // (typing near the right or bottom edge pushes the box back in, it never grows out of the picture)
    else if (!o.r) { E.cx = Math.max(R.x + Math.min(W, R.w) / 2, Math.min(R.x + R.w - Math.min(W, R.w) / 2, E.cx)); E.cy = Math.max(R.y + Math.min(H, R.h) / 2, Math.min(R.y + R.h - Math.min(H, R.h) / 2, E.cy)); }
    const cx = free ? E.left + W / 2 : E.cx, cy = free ? E.top + H / 2 : E.cy; // (a text that was turned grows around its middle)
    ta.style.width = W * k + 'px'; ta.style.height = H * k + 'px'; ta.style.fontSize = L2.fs * k + 'px'; ta.style.lineHeight = L2.lh * k + 'px'; ta.style.padding = L2.pad * k + 'px'; ta.style.color = o.c; ta.style.caretColor = o.c; ta.style.setProperty('--hl', haloOf(o.c)); // own: слова на листе урока меряются листом, у всех одинаково
    const sx = cx * k + v.x, sy = cy * k + v.y; ta.style.transform = `translate(${(sx - (W * k) / 2).toFixed(1)}px,${(sy - (H * k) / 2).toFixed(1)}px) rotate(${o.r}deg)`;
    if (!o.r) { const u = unit(sf, [cx, cy]); o.x = u[0]; o.y = u[1]; }
  }
  function onInput(E, init) {
    const ta = E.ta, o = E.o, v = cleanText(ta.value); if (v !== ta.value) { const p = ta.selectionStart; ta.value = v; try { ta.setSelectionRange(Math.min(p, v.length), Math.min(p, v.length)); } catch {} }
    o.t = v; o._l = null; if (E.inPlace) placeEdit(E); else { measure(E.sf); if (o.auto) { const need = Math.min(0.7 * E.sf.rect.w, natural(E.sf, { ...o, t: v || ' ' })); o.w = Math.max(MIN_W, Math.round((Math.max(need, (MIN_W / MAXC) * E.sf.rect.w) / E.sf.rect.w) * MAXC)); o._l = null; fitIn(o, E.sf); } }
    if (E.bar) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; placeDock(E); }
    if (!init) { clearTimeout(E.tm); E.tm = setTimeout(() => { if (A.edit === E && o.t.trim()) { send(o, true); E.base = o.t; } }, 900); } dirty();
  }
  function keyEdit(E, e) {
    e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { e.preventDefault(); closeEdit(!E.isNew); return; } // (a new text stays as it was typed: the key beside it says "Done, Esc", and undo takes it away; an old one gets its former words back)
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeEdit(false); return; }
    if (e.key === 'Enter' && E.ta.value.split('\n').length >= LINES_MAX) e.preventDefault();
  }
  function binEdit(E) { // the bin beside the field: the text goes, also one that was there before (it is one step of "Отменить")
    if (E.isNew) return closeEdit(true); const o = E.o; closeEdit(true, true); Object.assign(o, E.orig); o._l = null; takeOut(o); syncUI(); dirty();
  }
  function closeEdit(cancel, silent) {
    const E = A.edit; if (!E) return; A.edit = null; clearTimeout(E.tm); const o = E.o, k = key(o.from, o.id); E.ta.remove(); E.bar?.remove(); const vv = window.visualViewport; if (E.vv) { vv?.removeEventListener('resize', E.vv); vv?.removeEventListener('scroll', E.vv); }
    if (silent) { dirty(); return; }
    const txt = cleanText(E.ta.value).replace(/\s+$/, '');
    if (cancel) { if (E.isNew) { A.objs.delete(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (o._sent) emit({ a: 'od', id: o.id }); A.sel = ''; } else { Object.assign(o, E.orig); o._l = null; if (sigOf(o) !== o._w) send(o, true); } }
    else if (!txt.trim()) { if (E.isNew) { A.objs.delete(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (o._sent) emit({ a: 'od', id: o.id }); } else { Object.assign(o, E.orig); o._l = null; takeOut(o); } A.sel = ''; }
    else if (!E.isNew && txt === E.orig.t) { Object.assign(o, E.orig); o._l = null; if (sigOf(o) !== o._w) send(o, true); } // (opened, looked at, or written back as it was: the others may have seen the words in between)
    else { o.t = txt; o._l = null; try { measure(E.sf); fitIn(o, E.sf); } catch {} if (sigOf(o) !== o._w || !o._sent) { send(o, true); env.changed?.(); } if (E.isNew) { A.redoSt = []; bars(); } else note(o, E.orig, 't'); }
    syncUI(); dirty(); bars();
  }
  O.closeEdit = closeEdit;
  O.edit = (o) => { const sf = [...A.surfaces][0]; if (sf && o && o.k === 't' && canMod(o)) openEdit(sf, o, false); };

  // ---------- keys, one bar of buttons for the selected object ----------
  const sizeBy = (o, f) => { const o0 = { fs: o.fs, w: o.w }; if (o.k === 't') { o.fs = Math.max(MIN_FS, Math.min(MAX_FS, o.fs * f)); o.w = Math.max(MIN_W, Math.min(MAXC, o.w * (o.fs / o0.fs))); o.auto = false; } else o.w = Math.max(MIN_W, Math.min(MAXC * 0.9, o.w * f)); o._l = null; };
  O.act = (a) => {
    const o = A.objs.get(A.sel); if (!o || !canMod(o)) return false;
    const was = state(o), put2 = (kind) => { send(o, true); note(o, was, kind); };
    if (a === 'del') takeOut(o); else if (a === 'edit') O.edit(o); else if (a === 'big') { sizeBy(o, 1.15); put2('s'); } else if (a === 'small') { sizeBy(o, 1 / 1.15); put2('s'); }
    else if (a === 'rl') { o.r = (o.r + 345) % 360; put2('r'); } else if (a === 'rr') { o.r = (o.r + 15) % 360; put2('r'); } else if (a === 'done') O.deselect(); else return false;
    dirty(); syncUI(); return true;
  };
  function syncUI() { // the bar of the selected object (a few buttons over the top of the picture), on every surface
    for (const sf of A.surfaces) {
      const o = A.sel && A.objs.get(A.sel), show = !!o && A.drawing && A.canDraw() && !A.edit;
      if (!show) { if (sf.osel) { sf.osel.remove(); sf.osel = null; } continue; }
      const mine = canMod(o), sig = o.k + mine + A.sel + (o.k === 't') + document.documentElement.lang; if (sf.osel && sf.osel.dataset.s === sig) continue;
      if (!sf.osel) { const el = document.createElement('div'); el.className = 'an-osel'; el.setAttribute('role', 'toolbar'); sf.box.appendChild(el); sf.osel = el;
        el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('button')) e.preventDefault(); }); el.addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('[data-oa]'); if (b) { O.act(b.dataset.oa); const nb = sf.osel?.querySelector(`[data-oa="${b.dataset.oa}"]`); if (nb && e.detail === 0) nb.focus(); } });
        el.addEventListener('keydown', (e) => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; const bs = [...el.querySelectorAll('button')], i = bs.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length].focus(); }); }
      sf.osel.dataset.s = sig; sf.osel.setAttribute('aria-label', tr('anObjBar'));
      const b = (a, ic, n) => `<button type="button" class="an-k" data-oa="${a}" data-tip="${n}" aria-label="${tr(n)}">${ico(ic)}</button>`;
      sf.osel.innerHTML = mine ? (o.k === 't' ? b('edit', 'pen', 'anObjEdit') : '') + b('small', 'minus', 'anObjSmaller') + b('big', 'plus', 'anObjBigger') + b('rl', 'rotl', 'anObjRotL') + b('rr', 'rotr', 'anObjRotR') + b('del', 'trash', 'anObjDel') + b('done', 'done', 'anObjClose') : b('done', 'done', 'anObjClose');
    }
  }
  O.sync = syncUI;
  const stepU = (e) => (e.shiftKey ? 250 : 50);
  O.key = (e) => { // true: handled. Only while drawing.
    if (!A.drawing) return false; const o = A.objs.get(A.sel), tool = A.tool === 't' || A.tool === 'k', at = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.' }[e.code] || e.key; // (by the place on the keyboard: a Russian layout has letters there)
    if (o && e.key === 'Escape') { O.deselect(); return true; } // (the first Escape lets go of the object, the next one leaves drawing)
    if (o && canMod(o)) {
      const was = state(o); if (e.key === 'Delete' || e.key === 'Backspace') { takeOut(o); return true; }
      if (e.key === 'Enter' && o.k === 't') { O.edit(o); return true; }
      if (e.key.startsWith('Arrow')) { const d = stepU(e); if (e.key === 'ArrowLeft') o.x -= d; else if (e.key === 'ArrowRight') o.x += d; else if (e.key === 'ArrowUp') o.y -= d; else o.y += d; o.x = Math.max(0, Math.min(MAXC, o.x)); o.y = Math.max(0, Math.min(MAXC, o.y)); send(o, false); note(o, was, 'm'); dirty(); return true; }
      if (e.key === '+' || e.key === '=') { sizeBy(o, 1.12); send(o, true); note(o, was, 's'); dirty(); return true; } if (e.key === '-' || e.key === '_') { sizeBy(o, 1 / 1.12); send(o, true); note(o, was, 's'); dirty(); return true; }
      if (at === '[') { o.r = (o.r + 345) % 360; send(o, true); note(o, was, 'r'); dirty(); return true; } if (at === ']') { o.r = (o.r + 15) % 360; send(o, true); note(o, was, 'r'); dirty(); return true; }
    }
    if (tool && (at === ',' || at === '.')) { const all = [...A.objs.keys()]; if (!all.length) return false; let i = all.indexOf(A.sel); i = at === '.' ? (i + 1) % all.length : (i <= 0 ? all.length - 1 : i - 1); select(A.objs.get(all[i])); return true; }
    if (tool && e.key === 'Enter' && !o) { const sf = [...A.surfaces][0]; if (!sf) return false; measure(sf); const c = [5000, 5000]; if (A.tool === 'k') placeSticker(sf, c); else { const n = create(sf, 't', [3500, 4500]); if (n) { select(n); A.mine.push('o:' + n.id); openEdit(sf, n, true); } } return true; }
    return false;
  };
  // the words of the picture for a screen reader: what is written on it, and by whom
  O.summary = () => { const t = [], s = []; for (const o of A.objs.values()) { if (o.k === 't') t.push(`${env.nameOf(o.from)}: ${o.t.replace(/\n/g, ' ')}`); else s.push(tr(STICKERS[o.st]?.n || 'anStickStar')); } return { texts: t, stickers: s }; };
  void ok;
}
