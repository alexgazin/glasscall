// Movement: one spring for everything that moves, and the few journeys that explain a change (a medallion that travels, a picture that opens out of it, a page that turns).
// Rules: only transform, opacity and clip-path; a live <video> is never copied, moved to another parent or photographed for a transition; whatever moves takes no taps away and can be replaced at any moment;
// with "less motion" every function here leaves the finished state at once.
const mq = (q) => globalThis.matchMedia?.(q) || { matches: false }, RM = mq('(prefers-reduced-motion: reduce)'), FINGER = mq('(hover: none) and (pointer: coarse)'), on = (...a) => globalThis.addEventListener?.(...a); // (the tests read this file outside a browser too)
// An iPhone (every browser with Safari's engine) hands a movement to its graphics chip only when its curve is a plain cubic one. One made with linear() is counted by the page itself, frame by frame, and stutters as soon as the page
// has anything else to do (KeyframeEffect::canBeAccelerated in WebKit). So there each spring moves by its cubic twin.
const LINEAR = !!globalThis.CSS?.supports?.('transition-timing-function', 'linear(0,1)') && !CSS.supports('font', '-apple-system-body');

// ---- the spring. r: response in seconds (how long one swing would take), z: damping (1 = no overshoot). The easings of styles.css (--sp-*) are these same numbers: scripts/springs.mjs writes them, test/motion.mjs compares them
// c: the cubic twin, fitted to the spring (never further than 4% from it; test/motion.mjs measures)
export const SPRINGS = { snap: { r: 0.26, z: 1, c: [0.28, 0.42, 0.12, 1.02] }, sheet: { r: 0.3, z: 1, c: [0.28, 0.42, 0.12, 1.02] }, pop: { r: 0.3, z: 0.7, c: [0.35, 0.58, 0.11, 1.22] }, soft: { r: 0.48, z: 0.88, c: [0.24, 0.12, 0.27, 1.01] } };
export function curve({ r, z }, v = 0, n = 28) { // the way from 0 to 1 as { ms, pts }; v: the speed at the start, in whole ways per second (what a finger gave it)
  const w = (2 * Math.PI) / r, d = w * Math.sqrt(Math.max(0, 1 - z * z)), x = (t) => (d ? Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w - v) / d) * Math.sin(d * t)) : (1 + (w - v) * t) * Math.exp(-w * t));
  let T = 0.08; for (let t = 1.4; t > 0.08; t -= 0.01) if (Math.abs(x(t)) > 0.003) { T = t + 0.01; break; }
  return { ms: Math.round(T * 1000), pts: Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : +(1 - x((T * i) / n)).toFixed(3))) };
}
const memo = {};
export function spring(name, v = 0) { // { duration, easing } for element.animate() or an inline transition
  if (!v && memo[name]) return memo[name]; const c = curve(SPRINGS[name], v), o = { duration: c.ms, easing: LINEAR ? `linear(${c.pts.join()})` : `cubic-bezier(${twin(SPRINGS[name].c, v, c.ms)})` }; if (!v) memo[name] = o; return o;
}
export function twin([a, b, c, d], v, ms) { // the same with the speed of a finger: the curve leaves at that slope
  const k = Math.min(1, Math.abs(v) / 10), n = (x) => +x.toFixed(3); return (v ? [0.26, n(Math.max(-0.6, Math.min(1, v * ms * 0.00026 + b * (1 - k)))), n(c + (0.32 - c) * k), 1] : [a, b, c, d]).join();
}

// ---- one movement of a kind per element: the next one takes over from where the last one is
const going = new WeakMap();
export function stop(el, k = 'm') { const m = going.get(el), a = m?.[k]; if (a) { delete m[k]; a.cancel(); } }
export function move(el, frames, opt, k = 'm', done) {
  if (!el?.animate) return done?.(); stop(el, k); const a = el.animate(frames, opt), m = going.get(el) || {}; m[k] = a; going.set(el, m);
  a.onfinish = () => { if (m[k] === a) { delete m[k]; done?.(); } }; return a;
}
const box = (el) => { const r = el?.getBoundingClientRect(); return r && r.width > 1 && r.bottom > 0 && r.top < innerHeight ? r : null; };

// ---- a person's medallion goes with you: home -> the lobby -> the ring of the call -> the picture. Nobody owns it: whoever is about to disappear says where it stood, whoever appears starts from there
let last = null;
export const stood = (el) => { const r = box(el); if (r) last = { r, at: performance.now() }; return !!r; };
export const from = (ms = 4000) => (last && performance.now() - last.at < ms && !RM.matches && !document.hidden ? last.r : null);
export const forget = () => { last = null; };
export function carry(el) { // el arrives from where the last one stood
  const a = from(), b = a && box(el); if (!b) return false; const s = a.width / b.width, dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
  const w = el.closest('.wreath'); if (w) { w.style.animation = 'none'; const g = w.querySelector('.wreath-ring'); if (g) move(g, [{ opacity: 0, transform: 'scale(.86) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { ...spring('soft'), delay: 160, fill: 'backwards' }); }
  move(el, [{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: 'none' }], spring('soft')); return true;
}
// they have answered: the medallion of the ring stays exactly where it is (a copy of a drawing, never of a video) until their picture opens out of its middle and covers it
let held = null;
export function hold(wreath, room) { // room: on a ground of its own, while one screen gives way to the next
  const face = wreath?.querySelector('.wreath-face'), r = box(face); drop(); if (!r || RM.matches || document.hidden) return false; const a = box(wreath), W = document.createElement('div'), put = (e, q) => { const c = e.cloneNode(true); Object.assign(c.style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px' }); c.style.setProperty('--m', q.width + 'px'); W.append(c); return c; };
  const g = put(wreath.querySelector('.wreath-ring'), a); put(face, r); W.className = 'med-hold' + (room ? ' room' : ''); W.setAttribute('aria-hidden', 'true'); document.body.append(W);
  held = { W, g, r, at: performance.now(), tile: null, t: setTimeout(drop, 12000) }; return true;
}
export const holding = () => held;
export function drop(slow) { const h = held; if (!h) return; held = null; clearTimeout(h.t); h.tile?.classList.remove('held'); if (slow !== true) return h.W.remove(); h.W.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); setTimeout(() => h.W.remove(), 220); }
export function holdIn(tile) { // it belongs to their tile now: over the empty place, later under the picture
  if (!held || held.tile === tile) return; if (held.tile || !tile) return drop(true); const b = tile.getBoundingClientRect(), W = held.W; W.classList.remove('room'); Object.assign(W.style, { left: -b.left - tile.clientLeft + 'px', top: -b.top - tile.clientTop + 'px' }); tile.insertBefore(W, tile.querySelector('.tile-media')); tile.classList.add('held'); held.g.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.06)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' }); /* (the laurels go, the face stays) */ held.tile = tile;
}
export function openHeld(media) { // the first frame is here
  const h = held; if (!h) return false; const b = box(media); if (!b || !h.tile?.contains(media)) { drop(true); return false; } held = null; clearTimeout(h.t); h.tile.classList.remove('held'); const W = h.W, o = spring('soft'), end = () => W.remove(); W.classList.add('under');
  const x = Math.max(0, Math.min(b.width, h.r.left + h.r.width / 2 - b.left)), y = Math.max(0, Math.min(b.height, h.r.top + h.r.height / 2 - b.top)), R = Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y)), at = (r) => ({ clipPath: `circle(${r}px at ${x}px ${y}px)` });
  move(media, [at(0), at(R)], o, 'clip'); W.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], { duration: o.duration, fill: 'forwards' }); setTimeout(end, o.duration + 60); return true;
}

// ---- a sheet of the notebook turns like paper: the old page lifts off at its edge, the new one already lies there and takes the pen
export function turn(cv, r, dir) {
  if (RM.matches || !cv?.width || !(r?.w > 40) || document.hidden) return; const host = cv.parentElement; host.querySelectorAll('.leaf-3d').forEach((e) => e.remove());
  const k = cv.width / cv.clientWidth, q = Math.min(1, 1100 / (Math.max(r.w, r.h) * k)), W = document.createElement('div'), c = document.createElement('canvas'), L = document.createElement('div'); c.width = Math.round(r.w * k * q); c.height = Math.round(r.h * k * q); c.getContext('2d').drawImage(cv, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
  W.className = 'leaf-3d'; L.className = 'leaf'; W.setAttribute('aria-hidden', 'true'); Object.assign(W.style, { left: r.x + cv.offsetLeft + 'px', top: r.y + cv.offsetTop + 'px', width: r.w + 'px', height: r.h + 'px' }); L.style.transformOrigin = dir > 0 ? '0 50%' : '100% 50%'; const sh = document.createElement('i'); L.append(c, sh); W.append(L); host.append(W);
  const end = () => { W.remove(); host.removeEventListener('pointerdown', end, true); }; host.addEventListener('pointerdown', end, true); // (a pen that lands at once finds the new page)
  const o = { duration: 460, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' }; sh.animate([{ opacity: 0 }, { opacity: 1 }], o); move(L, [{ transform: 'rotateY(0)' }, { transform: `rotateY(${dir > 0 ? -96 : 96}deg)` }], o, 'm', end); setTimeout(end, 900);
}

// ---- the light that leads on. The main key of a page is the corner of a sheet of light as large as the window, most of it below the edge. Pressed, the whole sheet slides in, the page changes under it,
// and then it draws back to the lit key of the next page (home -> the lobby -> alone in a call) or, with somebody there, goes down into the lit keys of the dock and leaves the picture. One rectangle that only slides:
// nothing is stretched, a touch or the next change of page ends it at once
const MASS = '#newCall,#joinByCode,#joinBtn,#passGo,#waitShare,#waitCopy,#rejoin'; let flood = null;
export const mass = (sec) => { for (const e of sec?.querySelectorAll(MASS) || []) if (!e.closest('[inert]')) { const r = box(e); if (r) return { r, el: e }; } return null; };
export function pour(m, old, sec) {
  flood?.(); if (!m || !old || RM.matches || document.hidden || !old.animate) return; const s = document.createElement('div'), w = document.createElement('span'), cs = getComputedStyle(m.el), X = m.r.left, Y = m.r.top, up = (x, y) => ({ transform: `translate3d(${x}px,${y}px,0)` });
  s.className = 'light-sheet'; s.setAttribute('aria-hidden', 'true'); s.style.borderTopLeftRadius = cs.borderTopLeftRadius; w.textContent = m.el.innerText.trim(); s.style.background = cs.backgroundColor; s.style.color = cs.color; /* (the light of the key itself: on the first page it is the light of the other hour) */ for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'lineHeight', 'letterSpacing', 'wordSpacing']) w.style[k] = cs[k]; w.style.top = cs.paddingTop; w.style.left = cs.paddingLeft; s.append(w); document.body.append(s); old.classList.add('leaving');
  let a = s.animate([up(X, Y), up(0, 0)], { duration: 340, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'forwards' }); w.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 340, fill: 'forwards' });
  const end = flood = () => { if (flood === end) flood = null; a.onfinish = null; a.cancel(); s.remove(); old.classList.remove('leaving'); }; s.addEventListener('pointerdown', end); setTimeout(end, 1600);
  a.onfinish = () => { old.classList.remove('leaving'); const n = mass(sec), h = innerHeight + 8, to = n ? getComputedStyle(n.el).backgroundColor : cs.backgroundColor; if (to !== s.style.backgroundColor) { const o = document.createElement('i'); o.style.background = to; s.append(o); o.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'both' }); }
    const k = n && n.r.bottom > innerHeight * 0.4 ? [n.r.left, n.r.top] : [0, h]; a = s.animate([up(0, 0), up(...k)], { duration: 460, easing: 'cubic-bezier(.45,0,.12,1)', fill: 'forwards' }); a.onfinish = end; };
}

// ---- somebody comes in. Until now the whole window was my sky: theirs comes in from the side and fills the empty half, their name stands in it and grows heavy, then the edge between the two runs away, and there is the face.
// Under a second, transform and opacity only; a touch, a key or the next change ends it
let come = null;
export function arrive(name, dress) {
  come?.(); if (RM.matches || document.hidden) return; const d = document.createElement('div'), sky = document.createElement('i'), n = document.createElement('p'), low = innerHeight > innerWidth, ax = low ? 'Y' : 'X', T = (v) => ({ transform: `translate${ax}(${v}%)` });
  d.className = 'arrive-sky' + (low ? ' is-low' : ''); d.setAttribute('aria-hidden', 'true'); d.style.background = getComputedStyle(document.documentElement).getPropertyValue('--onyx-0'); dress(d); for (const w of [420, 640, 900]) { const b = document.createElement('b'); b.textContent = name; b.style.fontWeight = w; n.append(b); } d.append(sky, n); document.body.append(d);
  const w = [...n.children].map((b) => b.offsetWidth), k = Math.min(1, ((low ? innerWidth : innerWidth / 2) - 48) / w[2]), [a, b, c] = n.children, f = 'both', soft = 'cubic-bezier(.2,.8,.2,1)', X = (i, s = 1) => `scaleX(${((w[2] / w[i]) * s).toFixed(4)})`; n.style.scale = k; // (the three weights are drawn to one width: the letters stay where they are and only gain weight)
  const go = [sky.animate([{ ...T(100), easing: soft }, { ...T(50), offset: 0.34 }, { ...T(50), offset: 0.64, easing: 'cubic-bezier(.6,0,.2,1)' }, T(0)], { duration: 720, fill: f }),
    a.animate([{ opacity: 0, transform: X(0, 0.94) }, { opacity: 1, transform: X(0), offset: 0.6 }, { opacity: 1, transform: X(0) }], { duration: 250, delay: 60, fill: f }),
    b.animate([{ opacity: 0, transform: X(1) }, { opacity: 1, transform: X(1) }], { duration: 110, delay: 260, fill: f }), c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, delay: 360, fill: f }),
    n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: 690, fill: f }), d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, delay: 720, fill: f })];
  const end = come = () => { if (come === end) come = null; for (const x of go) x.cancel(); d.remove(); for (const e of ['pointerdown', 'keydown']) removeEventListener(e, end, true); }; for (const e of ['pointerdown', 'keydown']) addEventListener(e, end, true); go[5].onfinish = end; setTimeout(end, 1400);
}

// ---- a change of whole screens without a video on them. The page answers taps while the two screens cross (see ::view-transition in styles.css)
export function screens(fn) {
  if (!document.startViewTransition || RM.matches || document.hidden || document.querySelector('.view:not([hidden]) video')?.srcObject) return void fn();
  let done = false; const once = () => { if (!done) { done = true; fn(); } }; try { const v = document.startViewTransition(once); v.ready.catch(() => {}); v.finished.catch(() => {}); addEventListener('pointerdown', () => v.skipTransition(), { once: true, capture: true }); } catch { once(); }
}

// ---- touch. Vibration exists on Android only (Safari and Firefox have none): a short knock where something is caught, let go or switched. It follows the switch "Sounds", like the melody of a call
let quiet = () => false; export const quietWhen = (f) => { quiet = f; };
export const buzz = (ms) => { if (FINGER.matches && !quiet() && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };
// the light on the lacquer stands where the finger is: two numbers on the pressed key, read by its own gradient
const LIT = '.btn.primary,.btn.tonal,.room-go,.gmp-g'; let lit = null;
const shine = (e) => { const r = lit.getBoundingClientRect(); lit.style.setProperty('--lx', Math.round(e.clientX - r.left) + 'px'); lit.style.setProperty('--ly', Math.round(e.clientY - r.top) + 'px'); };
on('pointerdown', (e) => { lit = e.target.closest?.(LIT) || null; if (lit) shine(e); }, { passive: true, capture: true });
on('pointermove', (e) => { if (document.body.dataset.view === 'call') return; if (e.pointerType === 'mouse' && !e.buttons) lit = e.target.closest?.(LIT) || null; if (lit?.isConnected) shine(e); }, { passive: true }); // (in a call the light stays where the key was touched: nothing is repainted while video plays)
for (const n of ['pointerup', 'pointercancel']) on(n, () => { lit = null; }, { passive: true, capture: true });
// the speed of a finger, from the last tenth of a second only: one that stopped before it let go has no speed
export function speed(trail, now) { const b = trail[trail.length - 1], n = trail.length - 2; if (n < 0 || now - b.t > 100) return [0, 0]; const a = trail.find((p, i) => i === n || now - p.t < 100), /* (a slow phone that reports a finger ten times a second still has its last two points) */ dt = Math.max(8, b.t - a.t) / 1000; return [(b.x - a.x) / dt, (b.y - a.y) / dt]; }

// ---- living drawings (home, nobody answers, the end of a call). Never where a picture of a person is; nothing at all with "less motion" or "save data"
export const lively = () => !RM.matches && navigator.connection?.saveData !== true;
export const hourOf = (h = new Date().getHours()) => (h < 5 ? 'night' : h < 10 ? 'morning' : h < 17 ? 'day' : h < 22 ? 'evening' : 'night');
