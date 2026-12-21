// Glass — text and stickers on the shared picture ("objects"). Part of the drawing engine (loaded together with annot.js, lazily, never at page load).
// An object is { from, id, k: 't' | 's', x, y, w, r, c, t?, fs?, s? }: x, y = its CENTRE in 0..10000 of the shared frame (like the strokes), w = its width in 1/10000 of the frame width, r = its turn in whole degrees,
// a text also has fs (the size of its letters, same unit as w) and t (the words, up to 200 characters, 8 lines), a sticker has s ('s' star, 'c' tick, 'k' cross). So the picture scales it: on a phone it is small, like the page.
// Everything is sent whole (create, move, resize, turn, new words are all one message 'ob'), so a lost message never leaves a half object; 'od' deletes. The server checks, limits and relays; the one who made it (and the moderators) may change it.
// Typing happens in a REAL <textarea> (so the keyboards, IME, Cyrillic, dictation all work as they do everywhere): over the object on a laptop, in a bar above the keyboard on a phone. The canvas only draws.
export const STICKERS = { s: { c: '#f5a524', n: 'anStickStar' }, c: { c: '#1fa98a', n: 'anStickTick' }, k: { c: '#e5484d', n: 'anStickCross' } };
const FONT = '"Onest","Glass Sans Fallback",system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const DEF_FS = 400, DEF_STK = 640, MIN_FS = 60, MAX_FS = 1600, MIN_W = 200, MAXC = 10000, TEXT_MAX = 200, LINES_MAX = 8, SNAP = [0, 45, 90, 135, 180, 225, 270, 315];
const rad = (d) => (d * Math.PI) / 180;

export function installObjects(A, X) {
  const { env, tr, ico, toPx, V, measure, dirty, emit, me, clampI, rid, haloOf, phoneQ, coarse, key, bars } = X;
  const O = (A.O = {}); A.objs = new Map(); A.sel = ''; A.edit = null; A.stk = 's'; A.og = null; A.pendO = new Set(); A.pendDelO = new Set();
  const mctx = document.createElement('canvas').getContext('2d'); let fontReady = false;
  try { document.fonts?.load(`600 20px ${FONT}`, 'Аa').then(() => { fontReady = true; for (const o of A.objs.values()) o._l = null; dirty(); }).catch(() => {}); } catch {}
  const ok = (k) => typeof k === 'string' && A.objs.get(k);
  const mineId = () => me().id;
  const canMod = (o) => !!o && !!A.sess && (o.from === mineId() ? A.canDraw() : A.isMod());
  O.canMod = canMod;

  // ---------- geometry (everything in layout px of the picture box: the same px as the strokes, before the viewer's zoom) ----------
  function lay(sf, o) { // the lines of a text at this picture size
    const fs = Math.max(4, (o.fs / MAXC) * sf.rect.w), W = Math.max(8, (o.w / MAXC) * sf.rect.w), pad = fs * 0.3, sig = o.t + '|' + o.w + '|' + o.fs + '|' + Math.round(sf.rect.w * 4) + fontReady;
    if (o._l && o._l.sig === sig) return o._l;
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
  const lpx = (sf, e) => { const bb = sf.box.getBoundingClientRect(), v = V(sf); return [(e.clientX - bb.left - v.x) / v.k, (e.clientY - bb.top - v.y) / v.k]; };
  const unit = (sf, px) => [clampI(((px[0] - sf.rect.x) / sf.rect.w) * MAXC), clampI(((px[1] - sf.rect.y) / sf.rect.h) * MAXC)];
  const hitObj = (sf, o, p, tol = 0) => { const b = box(sf, o), l = toLocal(b, o, p); return Math.abs(l[0]) <= b.W / 2 + tol && Math.abs(l[1]) <= b.H / 2 + tol; };
  const topHit = (sf, p) => { const tol = (coarse.matches ? 10 : 5) / V(sf).k; let r = null; for (const o of A.objs.values()) if (hitObj(sf, o, p, tol)) r = o; return r; }; // (the last drawn is the one on top)
  O.hit = (sf, p) => { for (const o of [...A.objs.values()].reverse()) if (hitObj(sf, o, p, 4)) return o; return null; };

  // ---------- drawing ----------
  function stickerPath(ctx, s, S) {
    ctx.beginPath();
    if (s === 's') { const R = S * 0.46, r = R * 0.45; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q * 1.0 + S * 0.02); } ctx.closePath(); }
    else if (s === 'c') { ctx.moveTo(-0.3 * S, 0.02 * S); ctx.lineTo(-0.08 * S, 0.27 * S); ctx.lineTo(0.33 * S, -0.26 * S); }
    else { ctx.moveTo(-0.27 * S, -0.27 * S); ctx.lineTo(0.27 * S, 0.27 * S); ctx.moveTo(0.27 * S, -0.27 * S); ctx.lineTo(-0.27 * S, 0.27 * S); }
  }
  function drawObj(ctx, sf, o) {
    const b = box(sf, o); ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate(rad(o.r)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.k === 't') {
      const L = b.L; ctx.font = `600 ${L.fs}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = o.c; ctx.strokeStyle = haloOf(o.c); ctx.lineWidth = Math.max(2, L.fs * 0.15); ctx.miterLimit = 2;
      L.lines.forEach((ln, i) => { const x = -L.W / 2 + L.pad, y = -L.H / 2 + L.pad + (i + 0.5) * L.lh; if (ln) { ctx.strokeText(ln, x, y); ctx.fillText(ln, x, y); } });
    } else {
      const S = b.W; stickerPath(ctx, o.st, S);
      if (o.st === 's') { ctx.lineWidth = Math.max(2, S * 0.07); ctx.strokeStyle = 'rgba(20,16,13,.78)'; ctx.stroke(); ctx.fillStyle = o.c; ctx.fill(); }
      else { ctx.lineWidth = Math.max(4, S * 0.2) + Math.max(2, S * 0.08); ctx.strokeStyle = haloOf(o.c); ctx.stroke(); ctx.lineWidth = Math.max(4, S * 0.2); ctx.strokeStyle = o.c; ctx.stroke(); }
    }
    ctx.restore();
  }
  const isLive = (k) => k === A.sel || (A.edit && key(A.edit.o.from, A.edit.o.id) === k) || (A.og?.o && key(A.og.o.from, A.og.o.id) === k);
  O.hash = () => { let h = A.objs.size | 0; for (const [k, o] of A.objs) { if (isLive(k)) continue; h = (Math.imul(h, 31) + o.x * 3 + o.y * 7 + o.w * 11 + o.r * 13 + (o.fs || 0) + (o.t ? o.t.length * 17 + o.t.charCodeAt(0) + o.t.charCodeAt(o.t.length - 1) * 5 : o.st.charCodeAt(0)) + o.id.charCodeAt(0) + o.c.charCodeAt(2) * 3) | 0; } return h; };
  O.paintCommitted = (ctx, sf) => { for (const [k, o] of A.objs) if (!isLive(k) && !(A.edit?.inPlace && key(A.edit.o.from, A.edit.o.id) === k)) drawObj(ctx, sf, o); };
  O.paintLive = (ctx, sf, now) => {
    void now; for (const [k, o] of A.objs) if (isLive(k) && !(A.edit?.inPlace && key(A.edit.o.from, A.edit.o.id) === k)) drawObj(ctx, sf, o);
  };
  O.paintSel = (ctx, sf) => { const s = A.sel && A.objs.get(A.sel); if (s && A.drawing && !A.edit?.inPlace) drawSel(ctx, sf, s); if (A.edit?.inPlace && A.edit.sf === sf) placeEdit(A.edit); };
  O.draw = (ctx, sf) => { for (const o of A.objs.values()) drawObj(ctx, sf, o); }; // (a picture to save, a recording: all of them, no frames)
  const HR = () => (coarse.matches ? 8 : 6);
  function handles(sf, o) { // positions in the object's own space (px, unzoomed); the handles keep their size on screen
    const b = box(sf, o), k = V(sf).k, hw = b.W / 2, hh = b.H / 2, h = [{ n: 'scale', l: [-hw, -hh] }, { n: 'scale', l: [hw, -hh] }, { n: 'scale', l: [hw, hh] }, { n: 'scale', l: [-hw, hh] }];
    if (o.k === 't' && b.H * k >= 46) h.push({ n: 'stretch', l: [hw, 0], s: 1 }, { n: 'stretch', l: [-hw, 0], s: -1 }); // (a one-line label is too low for side handles next to the corner ones: its width follows the words, or the corners)
    h.push({ n: 'rotate', l: [0, -hh - (coarse.matches ? 34 : 26) / k] }); return { b, h, k };
  }
  function drawSel(ctx, sf, o) {
    const { b, h, k } = handles(sf, o), hw = b.W / 2, hh = b.H / 2, mine = canMod(o); ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate(rad(o.r));
    ctx.lineWidth = 1.6 / k; ctx.strokeStyle = '#f1ebde'; ctx.setLineDash([5 / k, 4 / k]); ctx.strokeRect(-hw, -hh, b.W, b.H); ctx.setLineDash([]);
    ctx.lineWidth = 1 / k; ctx.strokeStyle = 'rgba(20,16,13,.75)'; ctx.strokeRect(-hw - 1 / k, -hh - 1 / k, b.W + 2 / k, b.H + 2 / k);
    if (mine) {
      ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(0, -hh - (coarse.matches ? 34 : 26) / k + HR() / k); ctx.lineWidth = 1.4 / k; ctx.strokeStyle = '#f1ebde'; ctx.stroke();
      for (const q of h) { const r = HR() / k; ctx.beginPath(); if (q.n === 'rotate') ctx.arc(q.l[0], q.l[1], r, 0, 6.3); else if (q.n === 'stretch') ctx.roundRect ? ctx.roundRect(q.l[0] - r * 0.7, q.l[1] - r * 1.15, r * 1.4, r * 2.3, r * 0.5) : ctx.rect(q.l[0] - r * 0.7, q.l[1] - r * 1.15, r * 1.4, r * 2.3); else ctx.rect(q.l[0] - r, q.l[1] - r, r * 2, r * 2);
        ctx.fillStyle = '#f1ebde'; ctx.fill(); ctx.lineWidth = 1.6 / k; ctx.strokeStyle = '#14100d'; ctx.stroke(); }
    }
    ctx.restore();
  }
  function hitHandle(sf, o, p) {
    const { b, h, k } = handles(sf, o), tol = (coarse.matches ? 22 : 12) / k; let best = null, bd = 1e9;
    for (const q of h) { const [hx, hy] = fromLocal(b, o, q.l), d = Math.hypot(p[0] - hx, p[1] - hy); if (d <= tol && d < bd) { best = q; bd = d; } } return best;
  }

  // ---------- messages ----------
  const wire = (o) => ({ a: 'ob', id: o.id, ...(o.pg ? { pg: o.pg } : {}), k: o.k, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), r: ((Math.round(o.r) % 360) + 360) % 360, c: o.c, ...(o.k === 't' ? { t: o.t, fs: Math.round(o.fs) } : { st: o.st }), ...(o.from !== mineId() ? { who: o.from } : {}) });
  function send(o, force) { // a drag sends ~14 a second; the last position always goes
    const now = performance.now(); if (!force && now - (o._tx || 0) < 70) { clearTimeout(o._tt); o._tt = setTimeout(() => send(o, true), 80); return; }
    clearTimeout(o._tt); o._tx = now; if (o.k === 't' && !String(o.t || '').trim()) return; const q = wire(o); o.x = q.x; o.y = q.y; o.w = q.w; o.r = q.r; if (o.fs != null) o.fs = q.fs; /* (what is kept here is what went out: the same numbers everywhere) */ if (emit(q)) o._sent = true;
  }
  O.send = send;
  function put(from, m, own) { // an object arrived (or was created here): kept as it came
    const k = key(from, m.id), old = A.objs.get(k); if (old && (isLive(k) && from === mineId())) return old;
    const o = old || { from, id: m.id }; o.pg = A.pg; Object.assign(o, { k: m.k, x: m.x, y: m.y, w: m.w, r: m.r, c: m.c }); if (m.k === 't') { o.t = String(m.t || ''); o.fs = m.fs; } else o.st = m.st; o._l = null; if (!own) o._sent = true; A.objs.set(k, o); return o;
  }
  const gone = (k) => { if (A.sel === k) A.sel = ''; if (A.edit && key(A.edit.o.from, A.edit.o.id) === k) closeEdit(true, true); if (A.og?.o && key(A.og.o.from, A.og.o.id) === k) A.og = null; A.objs.delete(k); };
  O.onMsg = (m) => { // true: handled here
    const me0 = mineId();
    if (m.a === 'ob') { if (m.from === me0 && !m.by) return true; const had = A.objs.has(key(m.from, m.id)); const o = put(m.from, m, false); if (!had) env.objNew?.(m.from, o); dirty(); return true; }
    if (m.a === 'od') { gone(key(m.from, m.id)); A.mine = A.mine.filter((i) => i !== 'o:' + m.id || m.from !== me0); dirty(); bars(); if (m.ev && m.from === me0) env.evicted?.(); return true; }
    if (m.a === 'obulk') { for (const o of m.objs || []) { const k = key(o.from, o.id), own = o.from === me0; if (A.snap && own) { A.snap.seenO = A.snap.seenO || new Set(); A.snap.seenO.add(k); if (A.objs.has(k)) continue; } put(o.from, o, false); if (own && !A.mine.includes('o:' + o.id)) A.mine.push('o:' + o.id); } dirty(); bars(); return true; }
    if (m.a === 'orej') { const k = key(me0, m.id); if (A.objs.has(k)) { gone(k); A.mine = A.mine.filter((i) => i !== 'o:' + m.id); A.pendO.delete(m.id); emit({ a: 'od', id: m.id }); dirty(); bars(); } return true; }
    if (m.a === 'rm') { for (const [k, o] of [...A.objs]) if (o.from === m.who) gone(k); if (m.who === me0) A.mine = A.mine.filter((i) => String(i).startsWith('o:') ? false : true); dirty(); bars(); return false; } // (the engine removes the strokes: it carries on)
    return false;
  };
  O.onClear = (all, from) => { for (const [k, o] of [...A.objs]) if (all || o.from === from) gone(k); };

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
    if (sf?.rect) { const hh = Math.min(MAXC / 2, (o.k === 't' ? lay(sf, o).H / 2 / sf.rect.h : (o.w / 2 / MAXC) * (sf.rect.w / sf.rect.h)) * MAXC); o.y = Math.max(hh, Math.min(MAXC - hh, o.y)); }
  };
  function placeSticker(sf, p) { const o = create(sf, 's', p, A.stk); if (!o) return; fitIn(o, sf); A.mine.push('o:' + o.id); A.redoSt = []; send(o, true); select(o); dirty(); bars(); env.changed?.(); }
  O.remove = (o) => { if (!o) return; const k = key(o.from, o.id), was = o._sent; if (A.edit && key(A.edit.o.from, A.edit.o.id) === k) closeEdit(true, true); gone(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (was || o.from !== mineId()) emit({ a: 'od', id: o.id, ...(o.from !== mineId() ? { who: o.from } : {}) }); env.live?.(tr('anObjDeleted')); syncUI(); dirty(); bars(); env.changed?.(); };
  O.removeSel = () => { const o = A.objs.get(A.sel); if (o && canMod(o)) O.remove(o); };
  O.recolor = (c) => { const o = A.objs.get(A.sel); if (o && o.k === 't' && canMod(o)) { o.c = c; send(o, true); dirty(); } };
  O.undoObj = (id) => { const o = A.objs.get(key(mineId(), id)); if (!o) return false; A.redoSt.push({ objUndo: { ...o, _l: null } }); gone(key(mineId(), id)); emit({ a: 'od', id }); syncUI(); dirty(); return true; };
  O.redoObj = (o) => { const k = key(o.from, o.id); if (A.objs.has(k)) return false; o._sent = false; A.objs.set(k, o); A.mine.push('o:' + o.id); send(o, true); A.sel = k; syncUI(); dirty(); return true; };
  O.eraseAt = (sf, p) => { const o = O.hit(sf, p); if (o && canMod(o)) { const c = { ...o, _l: null }; O.remove(o); return c; } return false; }; // (returns a copy of what was taken, so the sweep can be undone)
  O.geom = (sf, o) => { measure(sf); const { b, h } = handles(sf, o), v = V(sf), bb = sf.box.getBoundingClientRect(), scr = (q) => [bb.left + q[0] * v.k + v.x, bb.top + q[1] * v.k + v.y]; return { centre: scr([b.cx, b.cy]), W: b.W * v.k, H: b.H * v.k, handles: h.map((q) => ({ n: q.n, s: q.s, p: scr(fromLocal(b, o, q.l)) })) }; }; // (where everything is on the screen: for tests and for the keyboard helpers)
  O.count = (own) => { let n = 0; for (const o of A.objs.values()) if (!own || o.from === mineId()) n++; return n; };
  O.wipe = () => { closeEdit(true, true); A.objs.clear(); A.sel = ''; A.og = null; A.pendO.clear(); A.pendDelO.clear(); syncUI(); };
  O.resend = (o) => { emit({ a: 'od', id: o.id }); send(o, true); };
  O.unsent = (m) => { if (m.a === 'ob') { if (A.pendO.size < 120) A.pendO.add(m.id); } else if (m.a === 'od' && !m.who) { A.pendO.delete(m.id); if (A.pendDelO.size < 200) A.pendDelO.add(m.id); } };
  O.finishSnap = (sn) => { // the picture the server holds is complete: what was made while away goes again
    const meId = mineId(), now = performance.now(), seen = sn.seenO || new Set();
    for (const id of A.pendDelO) { const k = key(meId, id); if (seen.has(k)) emit({ a: 'od', id }); for (const p of A.pgs.values()) p.objs.delete(k); } A.pendDelO.clear();
    A.eachPage(() => { for (const [k, o] of [...A.objs]) { if (o.from !== meId) continue; const srv = seen.has(k);
      if (!srv) { if (A.pendO.has(o.id) || !o._sent || now - (o._tx || 0) < 4000) send(o, true); else gone(k); } else if (A.pendO.has(o.id)) send(o, true); } });
    A.pendO.clear();
  };

  // ---------- pointer: tools T (text) and K (stickers) are the ones that touch objects ----------
  const wantsPtr = () => A.tool === 't' || A.tool === 'k' || !!A.og;
  O.pointer = (sf, e, type) => {
    if (type === 'down') {
      if (!(A.tool === 't' || A.tool === 'k') || !A.drawing || !A.canDraw() || e.button > 0) return false; if (A.og) return true;
      if (A.edit) { closeEdit(false); }
      measure(sf); const p = lpx(sf, e), sel = A.sel && A.objs.get(A.sel);
      e.preventDefault(); try { sf.cv.setPointerCapture(e.pointerId); } catch {}
      const start = (type2, o, extra) => { A.og = { type: type2, o, o0: o ? { x: o.x, y: o.y, w: o.w, fs: o.fs, r: o.r } : null, pid: e.pointerId, p0: p, sf, moved: false, touch: e.pointerType === 'touch', ...extra }; };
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
    if (type === 'up') { const o = g.o; A.og = null; clearTimeout(o._tt); if (g.moved) { send(o, true); A.redoSt = []; env.changed?.(); } else if (g.type === 'move' && g.was && o.k === 't' && canMod(o)) openEdit(g.sf, o, false); syncUI(); dirty(); return true; }
    return false;
  };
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
    if (A.og) { clearTimeout(A.og.o._tt); A.og = null; } const g = { sf, o, o0: { x: o.x, y: o.y, w: o.w, fs: o.fs, r: o.r }, d0: Math.max(10, Math.hypot(pb[0] - pa[0], pb[1] - pa[1])), a0: Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), m0: mid, moved: false }; return g;
  };
  O.twoMove = (g, a, b) => {
    const sf = g.sf, v = V(sf), L = (q) => [(q[0] - v.x) / v.k, (q[1] - v.y) / v.k], pa = L(a), pb = L(b), o = g.o, d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), an = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    g.moved = true; setScale(o, g.o0, Math.max(0.15, Math.min(8, d / g.d0))); let r = g.o0.r + ((an - g.a0) * 180) / Math.PI; r = ((Math.round(r) % 360) + 360) % 360; for (const s of SNAP) if (Math.min(Math.abs(r - s), Math.abs(r - s - 360)) < 3) { r = s; break; } o.r = r;
    o.x = g.o0.x + ((mid[0] - g.m0[0]) / sf.rect.w) * MAXC; o.y = g.o0.y + ((mid[1] - g.m0[1]) / sf.rect.h) * MAXC; fitIn(o); o._l = null; send(o, false); dirty();
  };
  O.twoEnd = (g) => { if (g?.moved) { clearTimeout(g.o._tt); send(g.o, true); env.changed?.(); } dirty(); };
  O.cancelDrag = () => { const g = A.og; if (!g) return; A.og = null; if (g.type !== 'create' && g.moved) { clearTimeout(g.o._tt); send(g.o, true); } dirty(); };

  // ---------- the text editor: a real textarea ----------
  const docked = () => phoneQ.matches || coarse.matches;
  const cleanText = (v) => { let s = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ''); s = [...s].slice(0, TEXT_MAX).join(''); s = s.split('\n').slice(0, LINES_MAX).join('\n'); return s; };
  function openEdit(sf, o, isNew) {
    closeEdit(false); const ta = document.createElement('textarea'), dock = docked(); ta.className = 'an-ta' + (dock ? ' docked' : ''); ta.value = o.t || ''; ta.rows = 1; ta.setAttribute('aria-label', tr('anTextAria')); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('spellcheck', 'false'); ta.setAttribute('enterkeyhint', 'enter'); ta.setAttribute('inputmode', 'text'); ta.maxLength = TEXT_MAX; ta.placeholder = tr('anTextPh'); ta.lang = document.documentElement.lang || 'ru';
    const E = (A.edit = { sf, o, ta, isNew, inPlace: !dock, orig: { t: o.t || '', w: o.w, fs: o.fs, x: o.x, y: o.y }, tm: 0, left: 0, top: 0, bar: null }); o._l = null;
    if (dock) { const bar = document.createElement('div'); bar.className = 'an-ted'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', tr('anTextEdit'));
      bar.innerHTML = `<button type="button" class="an-k an-ted-x" data-ed="del" aria-label="${tr('anTextDel')}">${ico('trash')}</button>`; bar.appendChild(ta); bar.insertAdjacentHTML('beforeend', `<button type="button" class="an-k an-dn an-ted-ok" data-ed="ok" aria-label="${tr('anDone')}">${ico('done')}</button>`);
      document.body.appendChild(bar); E.bar = bar; placeDock(E); const vv = window.visualViewport; E.vv = () => placeDock(E); vv?.addEventListener('resize', E.vv); vv?.addEventListener('scroll', E.vv); }
    else { sf.box.appendChild(ta); const b = box(sf, { ...o, t: o.t || 'Аy' }); E.left = b.cx - b.W / 2; E.top = b.cy - b.H / 2; E.cx = b.cx; E.cy = b.cy; }
    ta.addEventListener('input', () => onInput(E)); ta.addEventListener('keydown', (e) => keyEdit(E, e)); ta.addEventListener('blur', () => { setTimeout(() => { if (A.edit === E && document.activeElement !== ta && !E.bar?.contains(document.activeElement)) closeEdit(false); }, 60); });
    if (E.bar) { E.bar.addEventListener('pointerdown', (e) => { if (e.target !== ta) e.preventDefault(); }); E.bar.addEventListener('click', (e) => { const b = e.target.closest('[data-ed]'); if (!b) return; if (b.dataset.ed === 'ok') closeEdit(false); else closeEdit(true); }); }
    if (!dock) placeEdit(E); syncUI(); onInput(E, true); ta.focus({ preventScroll: true }); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {} dirty(); env.live?.(tr('anTextEdit'));
  }
  function placeDock(E) { const vv = window.visualViewport, bar = E.bar; if (!bar) return; const w = vv ? vv.width : innerWidth, top = vv ? vv.offsetTop : 0, left = vv ? vv.offsetLeft : 0, h = vv ? vv.height : innerHeight; const bw = Math.min(w - 12, 600); bar.style.left = Math.round(left + (w - bw) / 2) + 'px'; bar.style.width = Math.round(bw) + 'px'; bar.style.top = 'auto'; bar.style.bottom = 'auto'; bar.style.transform = `translateY(${Math.round(top + h - bar.offsetHeight - 6)}px)`; }
  function placeEdit(E) { // the textarea sits exactly over the object (same size, same turn), also while the picture is zoomed
    const sf = E.sf, o = E.o; measure(sf); sf.box.scrollTop = 0; sf.box.scrollLeft = 0; const L = lay(sf, { ...o, t: E.ta.value || ' ' }), v = V(sf), k = v.k; if (o.auto) { const need = Math.min(0.7 * sf.rect.w, natural(sf, { ...o, t: E.ta.value || ' ' })); if (Math.abs(need - L.W) > 1) { o.w = Math.max(MIN_W, Math.round((Math.max(need, (MIN_W / MAXC) * sf.rect.w) / sf.rect.w) * MAXC)); o._l = null; } }
    const L2 = lay(sf, { ...o, t: E.ta.value || ' ' }), W = L2.W, H = L2.H, ta = E.ta, R = sf.rect;
    if (o.auto) { E.left = Math.max(R.x, Math.min(R.x + R.w - W, E.left)); E.top = Math.max(R.y, Math.min(R.y + R.h - H, E.top)); } // (typing near the right or bottom edge pushes the box back in, it never grows out of the picture)
    else if (!o.r) { E.cx = Math.max(R.x + Math.min(W, R.w) / 2, Math.min(R.x + R.w - Math.min(W, R.w) / 2, E.cx)); E.cy = Math.max(R.y + Math.min(H, R.h) / 2, Math.min(R.y + R.h - Math.min(H, R.h) / 2, E.cy)); }
    const cx = o.auto ? E.left + W / 2 : E.cx, cy = o.auto ? E.top + H / 2 : E.cy;
    ta.style.width = W * k + 'px'; ta.style.height = H * k + 'px'; ta.style.fontSize = L2.fs * k + 'px'; ta.style.lineHeight = L2.lh * k + 'px'; ta.style.padding = L2.pad * k + 'px'; ta.style.color = o.c; ta.style.caretColor = o.c; ta.style.setProperty('--hl', haloOf(o.c));
    const sx = cx * k + v.x, sy = cy * k + v.y; ta.style.transform = `translate(${(sx - (W * k) / 2).toFixed(1)}px,${(sy - (H * k) / 2).toFixed(1)}px) rotate(${o.r}deg)`;
    if (o.auto || !o.r) { const u = unit(sf, [cx, cy]); o.x = u[0]; o.y = u[1]; }
  }
  function onInput(E, init) {
    const ta = E.ta, o = E.o, v = cleanText(ta.value); if (v !== ta.value) { const p = ta.selectionStart; ta.value = v; try { ta.setSelectionRange(Math.min(p, v.length), Math.min(p, v.length)); } catch {} }
    o.t = v; o._l = null; if (E.inPlace) placeEdit(E); else { measure(E.sf); if (o.auto) { const need = Math.min(0.7 * E.sf.rect.w, natural(E.sf, { ...o, t: v || ' ' })); o.w = Math.max(MIN_W, Math.round((Math.max(need, (MIN_W / MAXC) * E.sf.rect.w) / E.sf.rect.w) * MAXC)); o._l = null; fitIn(o, E.sf); } }
    if (E.bar) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; placeDock(E); }
    if (!init) { clearTimeout(E.tm); E.tm = setTimeout(() => { if (A.edit === E && o.t.trim()) { send(o, true); if (E.isNew && !E.pushed) { E.pushed = true; } } }, 900); } dirty();
  }
  function keyEdit(E, e) {
    e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { e.preventDefault(); closeEdit(true); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeEdit(false); return; }
    if (e.key === 'Enter' && E.ta.value.split('\n').length >= LINES_MAX) e.preventDefault();
  }
  function closeEdit(cancel, silent) {
    const E = A.edit; if (!E) return; A.edit = null; clearTimeout(E.tm); const o = E.o, k = key(o.from, o.id); E.ta.remove(); E.bar?.remove(); const vv = window.visualViewport; if (E.vv) { vv?.removeEventListener('resize', E.vv); vv?.removeEventListener('scroll', E.vv); }
    if (silent) { dirty(); return; }
    const txt = cleanText(E.ta.value).replace(/\s+$/, '');
    if (cancel) { if (E.isNew) { A.objs.delete(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (o._sent) emit({ a: 'od', id: o.id }); A.sel = ''; } else { Object.assign(o, E.orig); o._l = null; send(o, true); } }
    else if (!txt.trim()) { A.objs.delete(k); A.mine = A.mine.filter((i) => i !== 'o:' + o.id); if (o._sent) emit({ a: 'od', id: o.id }); A.sel = ''; }
    else { const changed = o.t !== E.orig.t || E.isNew || !o._sent; o.t = txt; o._l = null; try { measure(E.sf); fitIn(o, E.sf); } catch {} if (changed) { send(o, true); env.changed?.(); } if (E.isNew) A.redoSt = []; }
    syncUI(); dirty(); bars();
  }
  O.closeEdit = closeEdit;
  O.edit = (o) => { const sf = [...A.surfaces][0]; if (sf && o && o.k === 't' && canMod(o)) openEdit(sf, o, false); };

  // ---------- keys, one bar of buttons for the selected object ----------
  const sizeBy = (o, f) => { const o0 = { fs: o.fs, w: o.w }; if (o.k === 't') { o.fs = Math.max(MIN_FS, Math.min(MAX_FS, o.fs * f)); o.w = Math.max(MIN_W, Math.min(MAXC, o.w * (o.fs / o0.fs))); o.auto = false; } else o.w = Math.max(MIN_W, Math.min(MAXC * 0.9, o.w * f)); o._l = null; };
  O.act = (a) => {
    const o = A.objs.get(A.sel); if (!o || !canMod(o)) return false;
    if (a === 'del') O.remove(o); else if (a === 'edit') O.edit(o); else if (a === 'big') { sizeBy(o, 1.15); send(o, true); } else if (a === 'small') { sizeBy(o, 1 / 1.15); send(o, true); }
    else if (a === 'rl') { o.r = (o.r + 345) % 360; send(o, true); } else if (a === 'rr') { o.r = (o.r + 15) % 360; send(o, true); } else if (a === 'done') O.deselect(); else return false;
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
    if (!A.drawing) return false; const o = A.objs.get(A.sel), tool = A.tool === 't' || A.tool === 'k';
    if (o && e.key === 'Escape') { O.deselect(); return true; } // (the first Escape lets go of the object, the next one leaves drawing)
    if (o && canMod(o)) {
      if (e.key === 'Delete' || e.key === 'Backspace') { O.remove(o); return true; }
      if (e.key === 'Enter' && o.k === 't') { O.edit(o); return true; }
      if (e.key.startsWith('Arrow')) { const d = stepU(e); if (e.key === 'ArrowLeft') o.x -= d; else if (e.key === 'ArrowRight') o.x += d; else if (e.key === 'ArrowUp') o.y -= d; else o.y += d; o.x = Math.max(0, Math.min(MAXC, o.x)); o.y = Math.max(0, Math.min(MAXC, o.y)); send(o, false); dirty(); return true; }
      if (e.key === '+' || e.key === '=') { sizeBy(o, 1.12); send(o, true); dirty(); return true; } if (e.key === '-' || e.key === '_') { sizeBy(o, 1 / 1.12); send(o, true); dirty(); return true; }
      if (e.key === '[') { o.r = (o.r + 345) % 360; send(o, true); dirty(); return true; } if (e.key === ']') { o.r = (o.r + 15) % 360; send(o, true); dirty(); return true; }
    }
    if (tool && (e.key === ',' || e.key === '.')) { const all = [...A.objs.keys()]; if (!all.length) return false; let i = all.indexOf(A.sel); i = e.key === '.' ? (i + 1) % all.length : (i <= 0 ? all.length - 1 : i - 1); select(A.objs.get(all[i])); return true; }
    if (tool && e.key === 'Enter' && !o) { const sf = [...A.surfaces][0]; if (!sf) return false; measure(sf); const c = [5000, 5000]; if (A.tool === 'k') placeSticker(sf, c); else { const n = create(sf, 't', [3500, 4500]); if (n) { select(n); A.mine.push('o:' + n.id); openEdit(sf, n, true); } } return true; }
    return false;
  };
  // the words of the picture for a screen reader: what is written on it, and by whom
  O.summary = () => { const t = [], s = []; for (const o of A.objs.values()) { if (o.k === 't') t.push(`${env.nameOf(o.from)}: ${o.t.replace(/\n/g, ' ')}`); else s.push(tr(STICKERS[o.st]?.n || 'anStickStar')); } return { texts: t, stickers: s }; };
  void ok;
}
