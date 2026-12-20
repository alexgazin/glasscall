// Glass — shared drawing: ink over a shared screen (or a blank board), live for everybody. Loaded on first use (a share or a board starts), never at page load.
// Strokes live in a coordinate space of their own: integers 0..10000 across the SHARED FRAME (the picture, not the tile), so every screen puts them on the same spot of the picture
// whatever its tile size, aspect or fit. The canvas covers the tile's media box; the picture sits inside it with object-fit:contain, and that rectangle is recomputed on resize / rotation /
// layout change / change of the share's own resolution. Plain 2D canvas: it repaints only on change (rAF), the laser and the remote easing use rAF only while they are active.
export const PAL = ['#e5484d', '#3b8cff', '#2fb36d', '#f5a524', '#a66cff', '#14100d', '#ffffff']; // red blue green amber violet ink white: the first five are the default colours of the first five seats
export const WIDTHS = [20, 38, 70]; // 1/10000 of the frame width: ~4, 7, 13 px on a 1920 px share (never under 1.6 px on screen)
const HL = 4.5, LASER_MS = 1500, FLAG_MS = 1400, MAXC = 10000, SHAPES = 'orna';
const IC = {
  pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1z"/><path d="M14 7l3 3"/>',
  hl: '<path d="M4 20h7"/><path d="M9.5 15.5l6.8-6.8 3 3-6.8 6.8H9.5z"/><path d="M14 11l3 3" />',
  laser: '<circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>',
  o: '<ellipse cx="12" cy="12" rx="8.5" ry="6"/>', r: '<rect x="4" y="6" width="16" height="12" rx="2"/>', a: '<path d="M5 19L19 5M10 5h9v9"/>',
  eraser: '<path d="M8 20h11"/><path d="M5.6 14.4l7-7a2 2 0 012.8 0l2.6 2.6a2 2 0 010 2.8L12.5 17.5H8.6l-3-3z"/><path d="M9 11.5l4.5 4.5"/>',
  undo: '<path d="M9 5L4.5 9.5 9 14"/><path d="M4.5 9.5H14a5.5 5.5 0 010 11h-3"/>', redo: '<path d="M15 5l4.5 4.5L15 14"/><path d="M19.5 9.5H10a5.5 5.5 0 000 11h3"/>', trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.9 12h8.2L17 7"/>', done: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  users: '<path d="M15.5 19v-1a3.5 3.5 0 00-3.5-3.5H8A3.5 3.5 0 004.5 18v1"/><circle cx="10" cy="8.5" r="3"/><path d="M19.5 19v-1a3.4 3.4 0 00-2.4-3.2M15.6 5.7a3 3 0 010 5.6"/>',
  eye: '<path d="M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6S2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.6"/>',
};
const ico = (n, c = 'ic-m') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const TOOLS = [['p', 'pen', 'anPen', 'P'], ['h', 'hl', 'anHl', 'H'], ['l', 'laser', 'anLaser', 'L'], ['o', 'o', 'anEllipse', 'O'], ['r', 'r', 'anRect', 'R'], ['a', 'a', 'anArrow', 'A'], ['x', 'eraser', 'anErase', 'E']];
const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const clampI = (v) => Math.max(0, Math.min(MAXC, Math.round(v)));
const lum = (hex) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const flagInk = (hex) => (lum(hex) > 0.3 ? '#14100d' : '#f1ebde');

export function createAnnot(env) { // env: { send(msg) -> bool, me() -> { id, n }, nameOf(id), t(key, vars), canWatch() }
  const A = { sess: null, strokes: new Map(), surfaces: new Set(), tool: 'p', color: null, wi: 1, drawing: false, lasers: new Map(), flags: new Map(), mine: [], redoSt: [], down: false, penAt: 0, penSeen: false, raf: 0 };
  const key = (from, id) => from + ':' + id;
  const me = () => env.me();
  A.defaultColor = () => PAL[Math.max(0, ((me().n || 1) - 1) % 5)];
  A.col = () => A.color || A.defaultColor();
  A.isOwner = () => !!A.sess && A.sess.owner === me().id;
  A.canDraw = () => !!A.sess && (A.isOwner() || A.sess.allow);
  const emit = (m) => env.send({ type: 'an', s: A.sess?.s, ...m });

  // ---------- geometry ----------
  function measure(sf) {
    const b = sf.box.getBoundingClientRect(), w = Math.max(1, b.width), h = Math.max(1, b.height), dpr = Math.min(3, window.devicePixelRatio || 1);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr); if (sf.cv.width !== cw || sf.cv.height !== ch) { sf.cv.width = cw; sf.cv.height = ch; }
    const v = sf.video, ar = v && v.videoWidth > 0 && v.videoHeight > 0 ? v.videoWidth / v.videoHeight : A.sess?.ar ? A.sess.ar / 100 : 16 / 9;
    let rw = w, rh = w / ar; if (rh > h) { rh = h; rw = h * ar; }
    sf.W = w; sf.H = h; sf.dpr = dpr; sf.rect = { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh }; sf.ar = ar; sf.left = b.left; sf.top = b.top; return sf;
  }
  const toPx = (sf, x, y) => [sf.rect.x + (x / MAXC) * sf.rect.w, sf.rect.y + (y / MAXC) * sf.rect.h];
  const wPx = (sf, w) => Math.max(1.6, (w / MAXC) * sf.rect.w);
  const fromEv = (sf, e) => { const b = sf.box.getBoundingClientRect(); return [clampI(((e.clientX - b.left - sf.rect.x) / sf.rect.w) * MAXC), clampI(((e.clientY - b.top - sf.rect.y) / sf.rect.h) * MAXC)]; };

  // ---------- painting ----------
  function path(ctx, sf, st, n) { // quadratic smoothing through the midpoints
    const p = st.p, np = n == null ? p.length / 2 : n; if (np < 1) return;
    const P = (i) => toPx(sf, p[2 * i], p[2 * i + 1]); let [x, y] = P(0);
    if (st.t === 'p' || st.t === 'h') {
      ctx.moveTo(x, y); if (np === 1) { ctx.lineTo(x + 0.01, y); return; }
      for (let i = 1; i < np - 1; i++) { const [cx, cy] = P(i), [nx, ny] = P(i + 1); ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2); }
      const [lx, ly] = P(np - 1); ctx.lineTo(lx, ly); return;
    }
    if (np < 2) return; const [x2, y2] = P(1), lw = wPx(sf, st.w);
    if (st.t === 'o') { ctx.ellipse((x + x2) / 2, (y + y2) / 2, Math.max(0.5, Math.abs(x2 - x) / 2), Math.max(0.5, Math.abs(y2 - y) / 2), 0, 0, Math.PI * 2); }
    else if (st.t === 'r') { ctx.rect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y)); }
    else { ctx.moveTo(x, y); ctx.lineTo(x2, y2); if (st.t === 'a') { const a = Math.atan2(y2 - y, x2 - x), L = Math.min(Math.hypot(x2 - x, y2 - y) * 0.6, Math.max(lw * 4.5, 16)); for (const d of [0.46, -0.46]) { ctx.moveTo(x2, y2); ctx.lineTo(x2 - L * Math.cos(a - d), y2 - L * Math.sin(a - d)); } } }
  }
  function drawStroke(ctx, sf, st) {
    const n = st.vis != null && st.vis < st.p.length / 2 ? Math.max(1, Math.floor(st.vis)) : null; ctx.beginPath(); path(ctx, sf, st, n);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = wPx(sf, st.w); ctx.strokeStyle = st.c; ctx.globalAlpha = st.t === 'h' ? 0.38 : 1; if (st.t === 'h') ctx.lineCap = 'butt';
    if (st.p.length === 4 && (st.t === 'p' || st.t === 'h') ) { /* a dot */ }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function paint(sf, now) {
    measure(sf); const ctx = sf.ctx; ctx.setTransform(sf.dpr, 0, 0, sf.dpr, 0, 0); ctx.clearRect(0, 0, sf.W, sf.H);
    if (sf.paper) { ctx.fillStyle = sf.paper; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h, 6) : ctx.rect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h); ctx.fill(); ctx.save(); ctx.beginPath(); ctx.rect(sf.rect.x, sf.rect.y, sf.rect.w, sf.rect.h); ctx.clip(); }
    for (const st of A.strokes.values()) drawStroke(ctx, sf, st);
    for (const [who, L] of A.lasers) { // the laser: a dot and a short tail that fade within LASER_MS of the last position
      const pts = L.pts.filter((q) => now - q.t < LASER_MS); L.pts = pts; if (!pts.length) continue;
      for (let i = 0; i < pts.length; i++) { const q = pts[i], a = 1 - (now - q.t) / LASER_MS, [x, y] = toPx(sf, q.x, q.y), last = i === pts.length - 1; ctx.beginPath(); ctx.arc(x, y, last ? 7 : 3 + 3 * a, 0, 6.3); ctx.fillStyle = L.c; ctx.globalAlpha = Math.max(0, a) * (last ? 0.95 : 0.5); ctx.fill(); if (last) { ctx.beginPath(); ctx.arc(x, y, 13, 0, 6.3); ctx.globalAlpha = a * 0.28; ctx.fill(); } }
      ctx.globalAlpha = 1;
    }
    if (sf.paper) ctx.restore();
    sf.flagsEl && flags(sf, now);
  }
  function flags(sf, now) { // the name beside the pen, in the pen's colour
    const seen = new Set();
    for (const [who, F] of A.flags) { if (who === me().id) continue; const age = now - F.t; if (age > FLAG_MS) continue; seen.add(who);
      let el = sf.fl.get(who); if (!el) { el = document.createElement('span'); el.className = 'an-flag'; el.textContent = env.nameOf(who); sf.flagsEl.appendChild(el); sf.fl.set(who, el); }
      const [x, y] = toPx(sf, F.x, F.y); el.style.setProperty('--c', F.c); el.style.setProperty('--ink', flagInk(F.c)); el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; el.style.opacity = age > FLAG_MS - 300 ? String((FLAG_MS - age) / 300) : '1';
      if (el.textContent !== env.nameOf(who)) el.textContent = env.nameOf(who);
      const bx = sf.W - 6; el.classList.toggle('flip', x > bx - 110); el.classList.toggle('below', y < 26); }
    for (const [who, el] of sf.fl) if (!seen.has(who)) { el.remove(); sf.fl.delete(who); }
  }
  const busy = (now) => { for (const st of A.strokes.values()) if (st.vis != null && st.vis < st.p.length / 2) return true; for (const L of A.lasers.values()) if (L.pts.length) return true; for (const F of A.flags.values()) if (now - F.t < FLAG_MS) return true; return false; };
  function tick(now) {
    A.raf = 0; const dt = Math.min(64, now - (A.last || now)); A.last = now;
    for (const st of A.strokes.values()) if (st.vis != null) { const tg = st.p.length / 2; if (st.vis < tg) st.vis = Math.min(tg, st.vis + Math.max(0.35, (tg - st.vis) * dt / 55)); else if (st.done) st.vis = null; } // remote strokes are revealed over ~55 ms instead of in jumps
    for (const sf of A.surfaces) if (sf.live) paint(sf, now);
    if (busy(now)) A.raf = requestAnimationFrame(tick); else A.last = 0;
  }
  const bars = () => { for (const sf of A.surfaces) if (sf.bar) paintBar(sf); }; // the undo and redo keys say whether there is anything to take back
  const dirty = () => { if (!A.raf && A.surfaces.size) A.raf = requestAnimationFrame(tick); };
  A.dirty = dirty;

  // ---------- surfaces ----------
  A.measure = measure;
  A.attach = (opt) => { // { box: element the canvas fills, video?: element whose picture is annotated, host: element that gets the toolbar, kind }
    for (const o of A.surfaces) if (o.box === opt.box) { // the same picture: only the places for the keys may have moved (the desk rail is rebuilt when a share restarts)
      if (o.host !== opt.host || o.barHost !== opt.barHost || o.fabHost !== opt.fabHost) { o.host?.classList.remove('an-open', 'an-eraser'); o.bar?.remove(); o.bar = null; o.fab?.remove(); o.fab = null; o.host = opt.host; o.barHost = opt.barHost; o.fabHost = opt.fabHost; applyMode(o); }
      return o;
    }
    const cv = document.createElement('canvas'); cv.className = 'an-cv'; const fl = document.createElement('div'); fl.className = 'an-flags'; opt.box.append(cv, fl);
    const sf = { ...opt, cv, ctx: cv.getContext('2d'), flagsEl: fl, fl: new Map(), live: true, rect: { x: 0, y: 0, w: 1, h: 1 } };
    sf.ro = new ResizeObserver(() => dirty()); sf.ro.observe(opt.box); if (opt.video) for (const ev of ['loadedmetadata', 'resize', 'loadeddata']) opt.video.addEventListener(ev, dirty);
    bindPointer(sf); A.surfaces.add(sf); applyMode(sf); dirty(); return sf;
  };
  A.detach = (sf) => { if (!sf || !A.surfaces.has(sf)) return; sf.ro.disconnect(); if (sf.video) for (const ev of ['loadedmetadata', 'resize', 'loadeddata']) sf.video.removeEventListener(ev, dirty); sf.bar?.remove(); sf.fab?.remove(); sf.cv.remove(); sf.flagsEl.remove(); sf.host?.classList.remove('an-open'); sf.host?.classList.remove('an-eraser'); sf.host?.style.removeProperty('--an-b'); sf.host?.style.removeProperty('--an-r'); A.surfaces.delete(sf); if (!A.surfaces.size) A.down = false; };
  A.detachAll = () => { for (const sf of [...A.surfaces]) A.detach(sf); };
  const applyMode = (sf) => { const on = A.drawing && A.canDraw(); sf.cv.classList.toggle('on', on); sf.cv.style.touchAction = on ? 'none' : ''; sf.cv.dataset.tool = A.tool; sf.host?.classList.toggle('an-open', on); sf.host?.classList.toggle('an-eraser', on && A.tool === 'x'); sf.box.classList.toggle('an-live', on); buildUI(sf); };
  A.refresh = () => { if (A.drawing && !A.canDraw()) A.drawing = false; for (const sf of A.surfaces) applyMode(sf); dirty(); };
  A.setDrawing = (on) => { A.drawing = !!on && A.canDraw(); if (A.drawing) A.penSeen = false; A.refresh(); env.changed?.(); return A.drawing; };
  A.setTool = (tl) => { A.tool = tl; A.refresh(); };

  // ---------- local drawing ----------
  function bindPointer(sf) {
    const cv = sf.cv; let cur = null;
    const sendPts = () => { if (!cur) return; cur.timer = 0; const st = cur.st; if (SHAPES.includes(st.t)) { if (cur.dirtyG) { cur.dirtyG = false; emit({ a: 'g', id: st.id, p: st.p.slice(2, 4) }); } return; } if (cur.sent >= st.p.length) return; const out = []; let px = st.p[cur.sent - 2], py = st.p[cur.sent - 1]; for (let i = cur.sent; i < st.p.length; i += 2) { out.push(st.p[i] - px, st.p[i + 1] - py); px = st.p[i]; py = st.p[i + 1]; } for (let i = 0; i < out.length; i += 160) emit({ a: 'p', id: st.id, p: out.slice(i, i + 160) }); cur.sent = st.p.length; };
    const sched = () => { if (cur && !cur.timer) cur.timer = setTimeout(sendPts, 50); }; // ~20 messages a second, however fast the pointer reports
    const pointAt = (e) => { measure(sf); return fromEv(sf, e); };
    cv.addEventListener('pointerdown', (e) => {
      if (!A.drawing || !A.canDraw() || cur || e.button > 0) return;
      if (e.pointerType === 'pen') { A.penAt = performance.now(); A.penSeen = true; } else if (e.pointerType === 'touch' && A.penSeen) return; // palm rejection: once a pencil has drawn, fingers do not
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} measure(sf); const p = fromEv(sf, e); A.down = true; env.stroke?.(true);
      if (A.tool === 'x') { cur = { erase: true, pid: e.pointerId }; erase(sf, p); return; }
      if (A.tool === 'l') { cur = { laser: true, pid: e.pointerId, at: 0 }; laser(p, true); return; }
      const t = A.tool, w = Math.round(WIDTHS[A.wi] * (t === 'h' ? HL : 1)), st = { from: me().id, id: rid(), t, c: A.col(), w, p: [p[0], p[1]], done: false };
      A.strokes.set(key(st.from, st.id), st); A.mine.push(st.id); A.redoSt = []; cur = { st, pid: e.pointerId, sent: 2, timer: 0 }; if (SHAPES.includes(t)) { st.p.push(p[0], p[1]); } emit({ a: 'b', id: st.id, t, c: st.c, w, p }); dirty();
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'pen') { A.penAt = performance.now(); A.penSeen = true; }
      if (!cur || e.pointerId !== cur.pid) return; e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null, list = evs && evs.length ? evs : [e];
      if (cur.erase) { for (const ev of list) erase(sf, fromEv(sf, ev)); return; }
      if (cur.laser) { const now = performance.now(); if (now - cur.at > 36) { cur.at = now; laser(fromEv(sf, e)); } return; }
      const st = cur.st;
      for (const ev of list) { const p = fromEv(sf, ev); if (SHAPES.includes(st.t)) { st.p[2] = p[0]; st.p[3] = p[1]; cur.dirtyG = true; continue; }
        const n = st.p.length, dx = p[0] - st.p[n - 2], dy = p[1] - st.p[n - 1]; if (dx * dx + dy * dy < 9 || n / 2 >= 2000) continue; st.p.push(p[0], p[1]); }
      sched(); dirty();
    });
    const up = (e) => {
      if (!cur || (e.pointerId != null && e.pointerId !== cur.pid)) return; const c = cur; cur = null; A.down = false; env.stroke?.(false); clearTimeout(c.timer);
      if (c.erase) return; if (c.laser) { emit({ a: 'l', p: null }); return; }
      cur = c; sendPts(); cur = null; const st = c.st;
      if (SHAPES.includes(st.t) && Math.abs(st.p[2] - st.p[0]) < 25 && Math.abs(st.p[3] - st.p[1]) < 25) { A.strokes.delete(key(st.from, st.id)); A.mine.pop(); emit({ a: 'u', id: st.id }); dirty(); return; } // a tap with a shape tool is no shape
      st.done = true; emit({ a: 'e', id: st.id, ...(SHAPES.includes(st.t) ? { p: st.p.slice(2, 4) } : {}) }); dirty(); bars(); env.changed?.();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    void pointAt;
  }
  function laser(p, first) { const L = A.lasers.get(me().id) || { pts: [], c: A.col() }; L.c = A.col(); L.pts.push({ x: p[0], y: p[1], t: performance.now() }); if (L.pts.length > 40) L.pts.shift(); A.lasers.set(me().id, L); emit({ a: 'l', p, c: L.c }); dirty(); void first; }
  function dist2seg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0, x = ax + t * dx - px, y = ay + t * dy - py; return Math.sqrt(x * x + y * y); }
  function hit(sf, st, x, y, tol) { // is the point (x, y) in px within tol of the ink of this stroke
    const P = (i) => toPx(sf, st.p[2 * i], st.p[2 * i + 1]), n = st.p.length / 2, r = tol + wPx(sf, st.w) / 2;
    if (st.t === 'p' || st.t === 'h') { if (n === 1) { const [a, b] = P(0); return Math.hypot(a - x, b - y) <= r; } for (let i = 0; i < n - 1; i++) { const [a, b] = P(i), [c, d] = P(i + 1); if (dist2seg(x, y, a, b, c, d) <= r) return true; } return false; }
    if (n < 2) return false; const [a, b] = P(0), [c, d] = P(1);
    if (st.t === 'n' || st.t === 'a') return dist2seg(x, y, a, b, c, d) <= r;
    if (st.t === 'r') { const x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d); return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some((s) => dist2seg(x, y, ...s) <= r); }
    const cx = (a + c) / 2, cy = (b + d) / 2, rx = Math.abs(c - a) / 2, ry = Math.abs(d - b) / 2; let px = cx + rx, py = cy; for (let i = 1; i <= 48; i++) { const t = (i / 48) * Math.PI * 2, qx = cx + rx * Math.cos(t), qy = cy + ry * Math.sin(t); if (dist2seg(x, y, px, py, qx, qy) <= r) return true; px = qx; py = qy; } return false;
  }
  function erase(sf, p) { // whole strokes, only your own
    const [x, y] = toPx(sf, p[0], p[1]); const tol = Math.max(8, sf.W < 520 ? 11 : 8); let gone = false;
    for (const [k, st] of [...A.strokes]) if (st.from === me().id && hit(sf, st, x, y, tol)) { A.strokes.delete(k); emit({ a: 'u', id: st.id }); gone = true; }
    if (gone) { dirty(); env.changed?.(); }
  }
  A.undo = () => { while (A.mine.length) { const id = A.mine.pop(), k = key(me().id, id), st = A.strokes.get(k); if (st) { A.strokes.delete(k); A.redoSt.push(st); if (A.redoSt.length > 50) A.redoSt.shift(); emit({ a: 'u', id }); dirty(); bars(); env.changed?.(); return true; } } return false; };
  A.redo = () => { // the stroke you took back comes again, to everybody, as a fresh stroke with the same id (the server forgot it when it was undone)
    const st = A.redoSt.pop(); if (!st || !A.sess) return false; const k = key(me().id, st.id); if (A.strokes.has(k)) return false;
    st.done = true; st.vis = null; A.strokes.set(k, st); A.mine.push(st.id);
    emit({ a: 'b', id: st.id, t: st.t, c: st.c, w: st.w, p: [st.p[0], st.p[1]] });
    if (SHAPES.includes(st.t)) { if (st.p.length >= 4) emit({ a: 'g', id: st.id, p: st.p.slice(2, 4) }); emit({ a: 'e', id: st.id, p: st.p.slice(2, 4) }); }
    else { const out = []; let px = st.p[0], py = st.p[1]; for (let i = 2; i < st.p.length; i += 2) { out.push(st.p[i] - px, st.p[i + 1] - py); px = st.p[i]; py = st.p[i + 1]; } for (let i = 0; i < out.length; i += 160) emit({ a: 'p', id: st.id, p: out.slice(i, i + 160) }); emit({ a: 'e', id: st.id }); }
    dirty(); bars(); env.changed?.(); return true;
  };
  A.clear = (all) => { if (!A.sess) return; for (const [k, st] of [...A.strokes]) if (all || st.from === me().id) A.strokes.delete(k); A.mine = []; A.redoSt = []; emit({ a: 'cl', ...(all ? { all: true } : {}) }); dirty(); bars(); env.changed?.(); };
  A.setAllow = (on) => { if (A.isOwner()) emit({ a: 'perm', allow: !!on }); };
  // the page as a picture: the video frame (or the paper of a board) with everybody's ink on it, at the size of the frame
  A.exportImage = ({ video, ar, paper, maxW = 2560 } = {}) => {
    const vw = video?.videoWidth || 0, vh = video?.videoHeight || 0, a = vw && vh ? vw / vh : ar || (A.sess?.ar ? A.sess.ar / 100 : 16 / 9);
    let W = vw && vh ? vw : 1600, H = vw && vh ? vh : Math.round(1600 / a); const k = Math.min(1, maxW / W); W = Math.round(W * k); H = Math.round(H * k);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    ctx.fillStyle = paper || '#14100d'; ctx.fillRect(0, 0, W, H);
    if (!paper && vw && vh) { try { ctx.drawImage(video, 0, 0, W, H); } catch { return Promise.resolve(null); } }
    const sf = { rect: { x: 0, y: 0, w: W, h: H } };
    for (const st of A.strokes.values()) drawStroke(ctx, sf, { ...st, vis: null });
    return new Promise((res) => { try { cv.toBlob((b) => res(b), 'image/png'); } catch { res(null); } });
  };
  A.count = (own) => { let n = 0; for (const st of A.strokes.values()) if (!own || st.from === me().id) n++; return n; };

  // ---------- messages from the server (the sender is whoever the server says) ----------
  function flag(from, st, now) { const n = st.p.length; A.flags.set(from, { x: st.p[n - 2], y: st.p[n - 1], c: st.c, t: now }); }
  A.onMsg = (m) => {
    const now = performance.now(), from = m.from;
    if (m.a === 'sess') {
      const was = A.sess; if (m.snap || !was || was.s !== m.s || was.kind !== m.kind) { A.strokes.clear(); A.mine = []; A.redoSt = []; A.lasers.clear(); A.flags.clear(); }
      A.sess = { s: m.s, kind: m.kind, owner: m.owner, allow: m.allow !== false, ar: m.ar || 0 }; if (A.drawing && !A.canDraw()) A.drawing = false; env.session?.(A.sess, was); A.refresh(); return;
    }
    if (m.a === 'off') { A.sess = null; A.strokes.clear(); A.mine = []; A.redoSt = []; A.lasers.clear(); A.flags.clear(); A.drawing = false; env.session?.(null); for (const sf of A.surfaces) applyMode(sf); dirty(); return; }
    if (!A.sess || (m.s != null && m.s !== A.sess.s)) return;
    if (m.a === 'bulk') { for (const o of m.strokes || []) { const st = { from: o.from, id: o.id, t: o.t, c: o.c, w: o.w, p: o.p.slice(), done: !!o.d }; A.strokes.set(key(st.from, st.id), st); if (st.from === me().id) A.mine.push(st.id); } dirty(); return; }
    if (from === me().id) return;
    if (m.a === 'b') { const st = { from, id: m.id, t: m.t, c: m.c, w: m.w, p: m.p.slice(), done: false, vis: 1 }; if (SHAPES.includes(st.t)) st.p.push(st.p[0], st.p[1]); A.strokes.set(key(from, m.id), st); flag(from, st, now); env.remoteInk?.(from); }
    else if (m.a === 'p') { const st = A.strokes.get(key(from, m.id)); if (!st) return; let x = st.p[st.p.length - 2], y = st.p[st.p.length - 1]; for (let i = 0; i < m.p.length; i += 2) { x += m.p[i]; y += m.p[i + 1]; st.p.push(x, y); } if (st.vis == null) st.vis = st.p.length / 2 - m.p.length / 2; flag(from, st, now); }
    else if (m.a === 'g') { const st = A.strokes.get(key(from, m.id)); if (!st) return; st.p[2] = m.p[0]; st.p[3] = m.p[1]; flag(from, st, now); }
    else if (m.a === 'e') { const st = A.strokes.get(key(from, m.id)); if (!st) return; if (m.p) { st.p[2] = m.p[0]; st.p[3] = m.p[1]; } st.done = true; const F = A.flags.get(from); if (F) F.t = Math.min(F.t, now - FLAG_MS + 500); } // the flag goes soon after the pen is lifted
    else if (m.a === 'u') { A.strokes.delete(key(from, m.id)); }
    else if (m.a === 'cl') { for (const [k, st] of [...A.strokes]) if (m.all || st.from === from) A.strokes.delete(k); if (m.all) A.mine = []; else if (from === me().id) A.mine = []; }
    else if (m.a === 'l') { if (m.p === null) { return; } const L = A.lasers.get(from) || { pts: [], c: '#e5484d' }; L.c = /^#[0-9a-f]{6}$/.test(m.c || '') ? m.c : A.colOf(from); L.pts.push({ x: m.p[0], y: m.p[1], t: now }); if (L.pts.length > 40) L.pts.shift(); A.lasers.set(from, L); A.flags.set(from, { x: m.p[0], y: m.p[1], c: L.c, t: now }); env.remoteInk?.(from); }
    else return; dirty(); env.changed?.();
  };
  A.colOf = (who) => { let c = null; for (const st of A.strokes.values()) if (st.from === who) c = st.c; return c || env.colorOf?.(who) || '#e5484d'; };

  // ---------- toolbar ----------
  // Two homes. The desk (a presenter, a board, a laptop viewer): sf.barHost / sf.fabHost are slots of the side panel, the keys stand in three columns and the picture never changes size when the keys open.
  // Everywhere else (a phone, the old card): the bar is a pill in the host, as before.
  function buildUI(sf) {
    if (!sf.host) return; const on = A.drawing && A.canDraw(), want = !!A.sess && A.canDraw(), desk = !!sf.barHost;
    // the entry key: a pill in the slot (or in the caption band), only while drawing is allowed and not yet on
    if (want && !on) { if (!sf.fab) { const b = document.createElement('button'); b.type = 'button'; b.className = 'an-fab'; b.setAttribute('aria-keyshortcuts', 'D'); b.dataset.tip = 'anDrawTip'; b.dataset.key = 'D'; b.onclick = (e) => { e.stopPropagation(); A.setDrawing(true); if (e.detail === 0) sf.bar?.querySelector('.an-t.on')?.focus(); }; (sf.fabHost || sf.host).appendChild(b); sf.fab = b; } sf.fab.innerHTML = ico('pen', 'ic-m') + `<span>${env.t('anDraw')}</span>` + (desk ? '<kbd class="an-kk" aria-hidden="true">D</kbd>' : ''); sf.fab.setAttribute('aria-label', env.t('anDraw')); }
    else if (sf.fab) { sf.fab.remove(); sf.fab = null; }
    if (!on) { if (sf.bar) { sf.bar.remove(); sf.bar = null; sf.host.style.removeProperty('--an-b'); sf.host.style.removeProperty('--an-r'); sf.bro?.disconnect(); } return; }
    if (!sf.bar) { sf.bar = document.createElement('div'); sf.bar.className = 'an-bar' + (desk ? ' in-desk' : ''); sf.bar.setAttribute('role', 'toolbar'); sf.bar.setAttribute('aria-label', env.t('anBar')); (sf.barHost || sf.host).appendChild(sf.bar); sf.bar.addEventListener('pointerdown', (e) => e.stopPropagation()); sf.bar.addEventListener('click', (e) => e.stopPropagation());
      sf.bar.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const bs = [...sf.bar.querySelectorAll('button')].filter((b) => !b.disabled), i = bs.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); bs[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); });
      if (!desk) { sf.bro = new ResizeObserver(() => { const h = sf.bar.offsetHeight, w = sf.bar.offsetWidth, side = sf.bar.classList.contains('side') || getComputedStyle(sf.bar).getPropertyValue('--side').trim() === '1'; sf.host.style.setProperty('--an-b', side ? '0px' : h + 'px'); sf.host.style.setProperty('--an-r', side ? w + 'px' : '0px'); dirty(); }); sf.bro.observe(sf.bar); } }
    paintBar(sf);
  }
  const btn = (cls, tip, key, icon, label, pressed) => `<button type="button" class="an-k ${cls}" data-tip="${tip}" ${key ? `data-key="${key}" aria-keyshortcuts="${key}"` : ''} aria-label="${label}"${pressed != null ? ` aria-pressed="${pressed}"` : ''}>${icon}</button>`;
  const WN = ['anWidthThin', 'anWidthMid', 'anWidthThick'];
  function paintBar(sf) {
    const bar = sf.bar, T = env.t, owner = A.isOwner(), col = A.col(), desk = !!sf.barHost;
    const focused = bar.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    let h = '';
    h += `<div class="an-g an-tools" role="group" aria-label="${T('anTools')}">` + TOOLS.map(([id, ic, k, hk]) => btn('an-t' + (A.tool === id ? ' on' : ''), k, hk, ico(ic), T(k), A.tool === id).replace('<button ', `<button data-act="t:${id}" `)).join('') + '</div>';
    if (desk) h += '<i class="an-sep" aria-hidden="true"></i>';
    h += `<div class="an-g an-ink" role="group" aria-label="${T('anColor')}">` + PAL.map((c, i) => `<button type="button" class="an-sw${c === col ? ' on' : ''}" data-act="c:${c}" style="--c:${c}" aria-label="${T('anColorN', { n: i + 1 })}" aria-pressed="${c === col}"></button>`).join('')
      + (desk ? `<button type="button" class="an-k an-size" data-act="w:next" data-tip="anWidth" aria-label="${T('anWidth')}: ${T(WN[A.wi])}"><i style="--d:${[5, 9, 14][A.wi]}px"></i></button>` : '') + '</div>';
    if (!desk) h += `<div class="an-g an-wid" role="group" aria-label="${T('anWidth')}">` + WIDTHS.map((w, i) => `<button type="button" class="an-wd${A.wi === i ? ' on' : ''}" data-act="w:${i}" aria-label="${T('anWidthN', { n: i + 1 })}" aria-pressed="${A.wi === i}"><i style="--d:${[2, 4, 7][i]}px"></i></button>`).join('') + '</div>';
    else h += '<i class="an-sep" aria-hidden="true"></i>';
    h += `<div class="an-g an-acts">` + btn('an-u', 'anUndo', 'Ctrl+Z', ico('undo'), T('anUndo')).replace('<button ', `<button data-act="undo"${A.mine.length ? '' : ' aria-disabled="true"'} `)
      + btn('an-r', 'anRedo', 'Ctrl+Shift+Z', ico('redo'), T('anRedo')).replace('<button ', `<button data-act="redo"${A.redoSt.length ? '' : ' aria-disabled="true"'} `)
      + btn('an-cl', owner ? 'anClearAll' : 'anClear', '', ico('trash'), T(owner ? 'anClearAll' : 'anClear')).replace('<button ', '<button data-act="clear" ');
    if (desk) h += '</div>' + `<button type="button" class="an-dn" data-act="done" data-tip="anDone" data-key="Esc" aria-keyshortcuts="Escape" aria-label="${T('anDone')}">${ico('done')}<span>${T('anDone')}</span><kbd class="an-kk" aria-hidden="true">Esc</kbd></button>`;
    else h += btn('an-dn', 'anDone', 'Esc', ico('done'), T('anDone')).replace('<button ', '<button data-act="done" ') + '</div>';
    if (sf.note) h += `<p class="an-note">${sf.note}</p>`;
    bar.innerHTML = h; bar.style.setProperty('--c', col);
    bar.onclick = (e) => { const b = e.target.closest('[data-act]'); if (!b) return; const [a, v] = b.dataset.act.split(':'); e.stopPropagation();
      if (a === 't') A.setTool(v); else if (a === 'c') { A.color = v; A.refresh(); } else if (a === 'w') { A.wi = v === 'next' ? (A.wi + 1) % WIDTHS.length : +v; A.refresh(); }
      else if (a === 'undo') { A.undo(); A.refresh(); } else if (a === 'redo') { A.redo(); A.refresh(); } else if (a === 'clear') { A.clear(owner); A.refresh(); } else if (a === 'done') { const kb = e.detail === 0; A.setDrawing(false); env.afterDone?.(); if (kb) sf.fab?.focus(); }
      const nb = sf.bar?.querySelector(`[data-act="${b.dataset.act}"]`); if (nb && e.detail === 0) nb.focus(); };
    if (focused) sf.bar.querySelector(`[data-act="${focused}"]`)?.focus();
  }
  A.repaintBars = () => { for (const sf of A.surfaces) if (sf.bar) paintBar(sf); for (const sf of A.surfaces) if (sf.fab) sf.fab.querySelector('span').textContent = env.t('anDraw'); };
  A.setNote = (txt) => { for (const sf of A.surfaces) { sf.note = txt || ''; if (sf.bar) paintBar(sf); } };

  // ---------- keyboard ----------
  A.key = (e) => { // D toggles drawing, Esc leaves it, Ctrl/Cmd+Z undoes your last stroke; tool letters while drawing. Returns true when it handled the key.
    if (!A.sess || e.target.closest?.('input, textarea, select, [contenteditable]')) return false;
    if (e.key === 'Escape' && A.drawing) { A.setDrawing(false); env.afterDone?.(); return true; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && A.drawing) { A.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && ((e.code === 'KeyZ' && e.shiftKey) || e.code === 'KeyY') && A.drawing) { A.redo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.code === 'KeyD') { if (A.canDraw() && A.surfaces.size) { A.setDrawing(!A.drawing); if (!A.drawing) env.afterDone?.(); return true; } return false; }
    if (A.drawing) { const tl = TOOLS.find(([, , , k]) => 'Key' + k === e.code); if (tl) { A.setTool(tl[0]); return true; } }
    return false;
  };
  A.destroy = () => { A.detachAll(); cancelAnimationFrame(A.raf); A.raf = 0; A.sess = null; A.drawing = false; A.down = false; A.strokes.clear(); A.mine = []; A.redoSt = []; A.lasers.clear(); A.flags.clear(); };
  A.openBoard = (ar) => env.send({ type: 'an', a: 'open', ar });
  A.closeBoard = () => emit({ a: 'close' });
  return A;
}
