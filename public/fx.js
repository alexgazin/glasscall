// Glass — camera effects engine: background replace/blur, face fixes & warps, masks, colour filters.
// Pipeline: raw camera track -> <video> -> 2D canvas (+MediaPipe face/segmentation) -> canvas.captureStream().
// Everything runs locally in the browser; models are served from this server.

import { build as buildMaskLib } from './fxlib/mask.js';
import { build as buildFaceLib } from './fxlib/face.js';
import { build as buildBgLib } from './fxlib/bg.js';
import { build as buildFilterLib } from './fxlib/filter.js';

export const CATALOG = {
  bg: [
    { id: 'none', e: '🚫', ru: 'Нет', en: 'None' },
    { id: 'blur', e: '🌫️', ru: 'Размытие', en: 'Blur' },
    { id: 'blur2', e: '💨', ru: 'Сильное', en: 'Heavy blur' },
    { id: 'sunset', e: '🌇', ru: 'Закат', en: 'Sunset' },
    { id: 'ocean', e: '🏝️', ru: 'Пляж', en: 'Beach' },
    { id: 'synth', e: '🕹️', ru: 'Синтвейв', en: 'Synthwave' },
    { id: 'space', e: '🪐', ru: 'Космос', en: 'Space' },
    { id: 'mountain', e: '🏔️', ru: 'Горы', en: 'Mountains' },
    { id: 'city', e: '🌃', ru: 'Город', en: 'City night' },
    { id: 'image', e: '🖼️', ru: 'Своё фото', en: 'Your photo' },
  ],
  face: [
    { id: 'none', e: '🚫', ru: 'Нет', en: 'None' },
    { id: 'youth', e: '✨', ru: 'Молодость', en: 'Youth' },
    { id: 'old', e: '👴', ru: 'Старость', en: 'Old age' },
    { id: 'baby', e: '👶', ru: 'Малыш', en: 'Baby' },
    { id: 'bigeyes', e: '👀', ru: 'Глазищи', en: 'Big eyes' },
    { id: 'bighead', e: '🎈', ru: 'Большая голова', en: 'Big head' },
    { id: 'bigmouth', e: '👄', ru: 'Огромный рот', en: 'Huge mouth' },
    { id: 'alien', e: '👽', ru: 'Инопланетянин', en: 'Alien' },
  ],
  mask: [
    { id: 'none', e: '🚫', ru: 'Нет', en: 'None' },
    { id: 'shades', e: '😎', ru: 'Очки', en: 'Shades' },
    { id: 'clown', e: '🤡', ru: 'Клоун', en: 'Clown' },
    { id: 'cat', e: '🐱', ru: 'Кот', en: 'Cat' },
    { id: 'dog', e: '🐶', ru: 'Пёс', en: 'Dog' },
    { id: 'crown', e: '👑', ru: 'Корона', en: 'Crown' },
    { id: 'tophat', e: '🎩', ru: 'Цилиндр', en: 'Top hat' },
    { id: 'mustache', e: '🥸', ru: 'Усы', en: 'Mustache' },
    { id: 'pirate', e: '🏴‍☠️', ru: 'Пират', en: 'Pirate' },
    { id: 'unicorn', e: '🦄', ru: 'Единорог', en: 'Unicorn' },
    { id: 'love', e: '😍', ru: 'Влюблённый', en: 'In love' },
  ],
  filter: [
    { id: 'none', e: '🚫', ru: 'Нет', en: 'None' },
    { id: 'retro', e: '📼', ru: 'Ретро', en: 'Retro' },
    { id: 'bw', e: '🎞️', ru: 'Ч/Б кино', en: 'B&W' },
    { id: 'cyber', e: '🌆', ru: 'Киберпанк', en: 'Cyberpunk' },
    { id: 'comic', e: '💥', ru: 'Комикс', en: 'Comic' },
    { id: 'warm', e: '🌅', ru: 'Тёплый', en: 'Warm' },
    { id: 'dream', e: '💭', ru: 'Мечта', en: 'Dream' },
    { id: 'mosaic', e: '🧱', ru: 'Пиксели', en: 'Pixels' },
    { id: 'mirror', e: '🪞', ru: 'Зеркало', en: 'Mirror' },
  ],
};

export const cfg = { bg: 'none', face: 'none', mask: 'none', filter: 'none', frame: false, light: false };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('gc-fx') || '{}')); if (cfg.bg === 'image') cfg.bg = 'none'; } catch {}
export const save = () => { try { localStorage.setItem('gc-fx', JSON.stringify(cfg)); } catch {} };
export const isActive = () => cfg.bg !== 'none' || cfg.face !== 'none' || cfg.mask !== 'none' || cfg.filter !== 'none' || !!cfg.frame || !!cfg.light;
export let status = 'idle'; // idle | loading | ready | error
export const onStatus = { cb: null };
const setStatus = (s) => { status = s; onStatus.cb?.(s); };

let bgImage = null;
export const setBgImage = (img) => { bgImage = img; cache.bgKey = ''; };

// ---------- feature detection ----------
const probe = document.createElement('canvas').getContext('2d');
probe.filter = 'blur(1px)';
export const supportsFilter = probe.filter === 'blur(1px)';
const FILTER_CSS = {
  retro: 'sepia(.55) contrast(1.1) saturate(1.25) brightness(1.03)', bw: 'grayscale(1) contrast(1.2)',
  cyber: 'hue-rotate(-35deg) saturate(1.9) contrast(1.15)', comic: 'saturate(2.3) contrast(1.6) brightness(1.05)',
  warm: 'sepia(.28) saturate(1.25) brightness(1.06)',
};
export const filterAvailable = (id) => !FILTER_CSS[id] || supportsFilter;

// ---------- ML models (lazy) ----------
const ML = { mod: null, fileset: null, face: null, seg: null, faceP: null, segP: null };
async function createTask(cls, asset, extra) {
  for (const delegate of ['GPU', 'CPU']) {
    try { return await cls.createFromOptions(ML.fileset, { baseOptions: { modelAssetPath: asset, delegate }, runningMode: 'VIDEO', ...extra }); }
    catch (e) { console.warn(`${asset} ${delegate} failed`, e); }
  }
  return null;
}
export async function ensureModels() {
  const needFace = cfg.face !== 'none' || cfg.mask !== 'none' || cfg.frame || cfg.light, needSeg = cfg.bg !== 'none' && cfg.bg !== 'none';
  if (!needFace && !needSeg) return;
  if ((needFace && !ML.face) || (needSeg && !ML.seg)) setStatus('loading');
  try {
    if (!ML.fileset) { ML.mod = await import('/vendor/mediapipe/vision_bundle.mjs'); ML.fileset = await ML.mod.FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm'); }
    if (needFace && !ML.faceP) ML.faceP = createTask(ML.mod.FaceLandmarker, '/models/face_landmarker.task', { numFaces: 1 }).then((m) => (ML.face = m));
    if (needSeg && !ML.segP) ML.segP = createTask(ML.mod.ImageSegmenter, '/models/selfie_segmenter.tflite', { outputConfidenceMasks: true, outputCategoryMask: false }).then((m) => (ML.seg = m));
    await Promise.all([needFace && ML.faceP, needSeg && ML.segP]);
    setStatus('ready');
  } catch (e) { console.warn('fx models', e); setStatus('error'); }
}

// ---------- canvas helpers ----------
const pool = {}; const cache = { bgKey: '', bg: null };
function cv(name, w, h) {
  let o = pool[name]; if (!o) { const c = document.createElement('canvas'); o = pool[name] = { c, x: c.getContext('2d', { willReadFrequently: false }) }; }
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; } else o.x.clearRect(0, 0, w, h);
  o.x.globalCompositeOperation = 'source-over'; o.x.globalAlpha = 1; o.x.setTransform(1, 0, 0, 1, 0, 0);
  return o;
}
function keep(name, w, h) { // persistent canvas (not cleared between frames)
  let o = pool['k_' + name]; if (!o) { const c = document.createElement('canvas'); o = pool['k_' + name] = { c, x: c.getContext('2d') }; }
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; } return o;
}
function blurInto(dst, src, w, h, factor) { // cross-browser blur: downscale then upscale
  const s = cv('blurSmall', w / factor, h / factor); s.x.imageSmoothingQuality = 'high'; s.x.drawImage(src, 0, 0, s.c.width, s.c.height);
  dst.imageSmoothingEnabled = true; dst.imageSmoothingQuality = 'high'; dst.drawImage(s.c, 0, 0, w, h);
}
const OFF = 6000;
function featherPoly(x, pts, blur, op = 'source-over', color = '#000') { // soft-edged polygon without ctx.filter
  x.save(); x.globalCompositeOperation = op; x.shadowColor = color; x.shadowBlur = blur; x.shadowOffsetX = OFF;
  x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px - OFF, py) : x.moveTo(px - OFF, py))); x.closePath(); x.fillStyle = color; x.fill(); x.restore();
}

// ---------- landmarks ----------
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]; const BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
let prevLm = null;
function smoothLm(raw) { // EMA to kill jitter
  if (!prevLm || prevLm.length !== raw.length) { prevLm = raw.map((p) => ({ x: p.x, y: p.y })); return prevLm; }
  for (let i = 0; i < raw.length; i++) { prevLm[i].x += (raw[i].x - prevLm[i].x) * 0.6; prevLm[i].y += (raw[i].y - prevLm[i].y) * 0.6; }
  return prevLm;
}
function faceGeom(lm, w, h) {
  const P = (i) => [lm[i].x * w, lm[i].y * h];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const eR = mid(P(33), P(133)), eL = mid(P(263), P(362));
  const [a, b] = eR[0] < eL[0] ? [eR, eL] : [eL, eR];
  const roll = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const eyeC = mid(a, b), fw = dist(P(234), P(454)), mouth = mid(P(13), P(14));
  const open = dist(P(13), P(14)) / fw;
  const cs = Math.cos(-roll), sn = Math.sin(-roll);
  const L = (i) => { const p = Array.isArray(i) ? i : P(i); const dx = p[0] - eyeC[0], dy = p[1] - eyeC[1]; return [(dx * cs - dy * sn) / fw, (dx * sn + dy * cs) / fw]; };
  return { P, eyeC, eR, eL, roll, fw, mouth, open, L, poly: (idx) => idx.map(P) };
}
function inFace(ctx, g, fn) { ctx.save(); ctx.translate(g.eyeC[0], g.eyeC[1]); ctx.rotate(g.roll); ctx.scale(g.fw, g.fw); fn(g.L); ctx.restore(); }
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function emoji(ctx, ch, x, y, size, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = `100px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.scale(size / 100, size / 100); ctx.fillText(ch, 0, 0); ctx.restore(); }
function bulge(ctx, src, cx, cy, r, k) { // magnify (k>1) or pinch (k<1) a soft circle
  const d = Math.ceil(r * 2); if (d < 4) return; const t = cv('bulge', d, d); const sr = r / k;
  t.x.drawImage(src, cx - sr, cy - sr, sr * 2, sr * 2, 0, 0, d, d);
  const g = t.x.createRadialGradient(r, r, r * 0.55, r, r, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  t.x.globalCompositeOperation = 'destination-in'; t.x.fillStyle = g; t.x.fillRect(0, 0, d, d);
  ctx.drawImage(t.c, cx - r, cy - r);
}

// ---------- backgrounds (procedural, cached) ----------
function buildBg(kind, w, h) {
  const libDef = LIB.bg.defs[kind]; if (libDef && !libDef.dyn) { const lo = cv('bg', w, h); libDef(lo.x, w, h); return lo.c; }
  const o = cv('bg', w, h), x = o.x; const lin = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = h) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => g.addColorStop(p, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  if (kind === 'image' && bgImage) { const s = Math.max(w / bgImage.width, h / bgImage.height); x.drawImage(bgImage, (w - bgImage.width * s) / 2, (h - bgImage.height * s) / 2, bgImage.width * s, bgImage.height * s); }
  else if (kind === 'sunset') { lin([[0, '#2b1055'], [.45, '#d4507a'], [.75, '#ff9a5a'], [1, '#ffd37a']]); x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(w * .5, h * .72, h * .13, 0, 7); x.fill(); x.fillStyle = '#1b0f3a'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 20; i++) x.lineTo(w * i / 20, h * (.84 + .05 * Math.sin(i * 1.7))); x.lineTo(w, h); x.fill(); }
  else if (kind === 'ocean') { lin([[0, '#5ec8ff'], [.55, '#bfe9ff'], [.56, '#1fb5d8'], [1, '#0a5a8a']]); x.fillStyle = '#ffe27a'; x.beginPath(); x.arc(w * .8, h * .2, h * .08, 0, 7); x.fill(); x.fillStyle = '#f3d9a0'; x.beginPath(); x.ellipse(w * .3, h * 1.05, w * .7, h * .22, 0, 0, 7); x.fill(); x.fillStyle = '#3a8a3a'; for (const px of [.12, .2]) { x.fillRect(w * px, h * .62, w * .008, h * .3); for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(w * px + (i - 2) * w * .02, h * .62, w * .04, h * .012, (i - 2) * .4, 0, 7); x.fill(); } } }
  else if (kind === 'synth') { lin([[0, '#1a0033'], [.5, '#7a1fa2'], [.6, '#ff4fa3'], [.6, '#12002b'], [1, '#12002b']]); x.fillStyle = '#ffd34d'; x.beginPath(); x.arc(w * .5, h * .42, h * .2, 0, 7); x.fill(); x.strokeStyle = '#ff4fd8'; x.lineWidth = 2; for (let i = -10; i <= 10; i++) { x.beginPath(); x.moveTo(w * .5, h * .6); x.lineTo(w * .5 + i * w * .12, h); x.stroke(); } for (let j = 1; j < 9; j++) { const y = h * .6 + (h * .4) * (j / 9) ** 2; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } }
  else if (kind === 'space') { lin([[0, '#02030f'], [1, '#1a0f3d']]); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${.3 + r() * .7})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } const g = x.createRadialGradient(w * .2, h * .3, 0, w * .2, h * .3, h * .5); g.addColorStop(0, 'rgba(120,80,255,.45)'); g.addColorStop(1, 'rgba(120,80,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#d9a066'; x.beginPath(); x.arc(w * .82, h * .72, h * .16, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,230,190,.8)'; x.lineWidth = h * .012; x.beginPath(); x.ellipse(w * .82, h * .72, h * .28, h * .06, -.35, 0, 7); x.stroke(); }
  else if (kind === 'mountain') { lin([[0, '#7ec8ff'], [1, '#e8f6ff']]); const ridge = (c, base, amp, seed) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 40; i++) x.lineTo(w * i / 40, h * base - Math.abs(Math.sin(i * seed)) * h * amp); x.lineTo(w, h); x.fill(); }; ridge('#9db8d6', .62, .3, .55); ridge('#5f86b0', .74, .26, .9); ridge('#2f4f73', .88, .2, 1.3); }
  else if (kind === 'city') { lin([[0, '#080a24'], [1, '#2a1b5a']]); let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let layer = 0; layer < 2; layer++) { x.fillStyle = layer ? '#0b0b22' : '#171344'; for (let bx = 0; bx < w; bx += w * .05) { const bh = h * (.25 + r() * (layer ? .35 : .25)); x.fillRect(bx, h - bh, w * .045, bh); if (layer) { x.fillStyle = 'rgba(255,220,120,.85)'; for (let wy = h - bh + 8; wy < h - 6; wy += 16) for (let wx = bx + 5; wx < bx + w * .04; wx += 10) if (r() > .6) x.fillRect(wx, wy, 4, 6); x.fillStyle = '#0b0b22'; } } } }
  else lin([[0, '#222'], [1, '#444']]);
  return o.c;
}
function drawBg(ctx, w, h) {
  const k = cfg.bg + (bgImage?.src || '') + w + 'x' + h;
  if (cache.bgKey !== k) { cache.bgKey = k; const src = buildBg(cfg.bg, w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0); cache.bg = c; }
  ctx.drawImage(cache.bg, 0, 0);
}

// ---------- segmentation mask ----------
const maskState = { c: document.createElement('canvas'), prev: null, ready: false, invert: null };
function updateMask(res) {
  const m = res.confidenceMasks?.[res.confidenceMasks.length > 1 ? 1 : 0]; if (!m) return;
  const arr = m.getAsFloat32Array(), mw = m.width, mh = m.height;
  if (maskState.invert === null) { // single-mask models may output background prob; detect once: person is in the centre
    let c = 0, e = 0, nc = 0, ne = 0;
    for (let y = 0; y < mh; y += 4) for (let xx = 0; xx < mw; xx += 4) { const v = arr[y * mw + xx], inC = xx > mw * .35 && xx < mw * .65 && y > mh * .3 && y < mh * .8; if (inC) { c += v; nc++; } else if (xx < mw * .12 || xx > mw * .88) { e += v; ne++; } }
    maskState.invert = res.confidenceMasks.length === 1 && c / nc < e / ne;
  }
  if (maskState.c.width !== mw || maskState.c.height !== mh) { maskState.c.width = mw; maskState.c.height = mh; maskState.prev = new Float32Array(mw * mh); maskState.img = new ImageData(mw, mh); }
  const img = maskState.img, d = img.data, pv = maskState.prev, inv = maskState.invert;
  for (let i = 0; i < arr.length; i++) {
    let p = inv ? 1 - arr[i] : arr[i]; p = Math.min(1, Math.max(0, (p - 0.3) / 0.45)); p = pv[i] * 0.4 + p * 0.6; pv[i] = p;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = p * 255;
  }
  maskState.c.getContext('2d').putImageData(img, 0, 0); maskState.ready = true;
}

// ---------- face effects ----------
function skinMasks(g, w, h, withBrows = true) { // soft face-skin alpha mask excluding eyes, brows and lips
  const m = cv('skinMask', w, h); const b = g.fw * 0.05;
  featherPoly(m.x, g.poly(OVAL), b * 2);
  featherPoly(m.x, g.poly(EYE_R), b, 'destination-out'); featherPoly(m.x, g.poly(EYE_L), b, 'destination-out'); featherPoly(m.x, g.poly(LIPS), b, 'destination-out');
  if (withBrows) { featherPoly(m.x, g.poly(BROW_R), b, 'destination-out'); featherPoly(m.x, g.poly(BROW_L), b, 'destination-out'); }
  return m.c;
}
function smoothSkin(ctx, snap, g, w, h, amount) {
  const bl = cv('blurFull', w, h); blurInto(bl.x, snap, w, h, Math.max(3, g.fw / 30));
  const sk = cv('skin', w, h); sk.x.drawImage(bl.c, 0, 0); sk.x.globalCompositeOperation = 'destination-in'; sk.x.drawImage(skinMasks(g, w, h), 0, 0);
  ctx.globalAlpha = amount; ctx.drawImage(sk.c, 0, 0); ctx.globalAlpha = 1;
}
function tintSkin(ctx, g, w, h, op, color, alpha) {
  const t = cv('tint', w, h); t.x.drawImage(skinMasks(g, w, h, false), 0, 0); t.x.globalCompositeOperation = 'source-in'; t.x.fillStyle = color; t.x.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = alpha; ctx.drawImage(t.c, 0, 0); ctx.restore();
}
function applyFace(ctx, snap, g, w, h, now) {
  const fd = LIB.face.defs[cfg.face]; if (fd) { LIB.face.apply(ctx, snap, g, w, h, fd, now); return; }
  applyFaceLegacy(ctx, snap, g, w, h);
}
function legacyFace(id, ctx, snap, g, w, h) { const old = cfg.face; cfg.face = id; try { applyFaceLegacy(ctx, snap, g, w, h); } finally { cfg.face = old; } }
function applyFaceLegacy(ctx, snap, g, w, h) {
  const f = cfg.face, eyes = [g.eR, g.eL], eyeR = g.fw * 0.2;
  if (f === 'youth') {
    smoothSkin(ctx, snap, g, w, h, 0.85); tintSkin(ctx, g, w, h, 'soft-light', '#fff', 0.45); tintSkin(ctx, g, w, h, 'screen', 'rgb(40,28,22)', 0.35);
    for (const e of eyes) bulge(ctx, snap, e[0], e[1], eyeR, 1.12);
  } else if (f === 'old') {
    tintSkin(ctx, g, w, h, 'saturation', 'rgb(128,128,128)', 0.5); tintSkin(ctx, g, w, h, 'multiply', 'rgb(215,190,165)', 0.55);
    inFace(ctx, g, (L) => {
      ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(60,28,18,.62)'; ctx.shadowColor = 'rgba(60,28,18,.6)'; ctx.shadowBlur = 3;
      const top = L(10)[1], nose = L(1)[1], mo = L(g.mouth)[1];
      for (let k = 0; k < 4; k++) { ctx.lineWidth = 0.015 - k * 0.002; ctx.beginPath(); const y = top + 0.13 + k * 0.06; ctx.moveTo(-0.3, y); ctx.quadraticCurveTo(0, y - 0.04, 0.3, y); ctx.stroke(); }
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) { ctx.lineWidth = 0.009; ctx.beginPath(); ctx.moveTo(s * 0.12, 0.085 + k * 0.035); ctx.quadraticCurveTo(s * 0.2, 0.13 + k * 0.035, s * 0.29, 0.085 + k * 0.035); ctx.stroke(); }
        ctx.lineWidth = 0.014; ctx.beginPath(); ctx.moveTo(s * 0.13, nose + 0.02); ctx.quadraticCurveTo(s * 0.24, (nose + mo) / 2, s * 0.2, mo + 0.03); ctx.stroke();
        for (let k = -1; k <= 1; k++) { ctx.lineWidth = 0.007; ctx.beginPath(); ctx.moveTo(s * 0.34, k * 0.03 - 0.01); ctx.lineTo(s * 0.43, k * 0.06 - 0.02); ctx.stroke(); }
      }
    });
    // white eyebrows
    ctx.save(); ctx.strokeStyle = 'rgba(245,245,245,.92)'; ctx.lineCap = 'round'; ctx.lineWidth = g.fw * 0.035; for (const br of [BROW_R, BROW_L]) { ctx.beginPath(); g.poly(br.slice(0, 5)).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); } ctx.restore();
    // white beard + moustache
    const oval = g.poly(OVAL).filter((p) => p[1] > g.mouth[1] - g.fw * 0.02); const beard = cv('beard', w, h);
    featherPoly(beard.x, oval, g.fw * 0.05, 'source-over', 'rgba(238,238,238,1)'); featherPoly(beard.x, g.poly(LIPS), g.fw * 0.025, 'destination-out');
    ctx.save(); ctx.globalAlpha = 0.92; ctx.drawImage(beard.c, 0, 0); ctx.restore();
    inFace(ctx, g, (L) => { const [mx, my] = L(0); ctx.fillStyle = '#f2f2f2'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(mx, my + 0.01); ctx.bezierCurveTo(mx + s * 0.1, my - 0.06, mx + s * 0.24, my - 0.03, mx + s * 0.3, my + 0.05); ctx.bezierCurveTo(mx + s * 0.2, my + 0.02, mx + s * 0.1, my + 0.06, mx, my + 0.05); ctx.fill(); } });
  } else if (f === 'baby') {
    smoothSkin(ctx, snap, g, w, h, 0.9); bulge(ctx, snap, g.P(168)[0], g.P(168)[1] + g.fw * 0.1, g.fw * 0.85, 1.22);
    for (const e of eyes) bulge(ctx, snap, e[0], e[1], eyeR * 1.1, 1.45);
    for (const i of [50, 280]) { const [x, y] = g.P(i); const gr = ctx.createRadialGradient(x, y, 0, x, y, g.fw * 0.16); gr.addColorStop(0, 'rgba(255,90,120,.5)'); gr.addColorStop(1, 'rgba(255,90,120,0)'); ctx.fillStyle = gr; ctx.fillRect(x - g.fw * 0.2, y - g.fw * 0.2, g.fw * 0.4, g.fw * 0.4); }
  } else if (f === 'bigeyes') { for (const e of eyes) bulge(ctx, snap, e[0], e[1], eyeR * 1.15, 2.1); }
  else if (f === 'bighead') { const c = g.P(168); bulge(ctx, snap, c[0], c[1] + g.fw * 0.2, g.fw * 1.05, 1.7); }
  else if (f === 'bigmouth') { bulge(ctx, snap, g.mouth[0], g.mouth[1], g.fw * 0.34, 2.1); }
  else if (f === 'alien') {
    tintSkin(ctx, g, w, h, 'color', 'rgb(80,235,110)', 0.75); for (const e of eyes) bulge(ctx, snap, e[0], e[1], eyeR * 1.2, 2.6);
    inFace(ctx, g, (L) => { const top = L(10); ctx.strokeStyle = '#4ee06d'; ctx.lineWidth = 0.018; ctx.lineCap = 'round'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.12, top[1] + 0.05); ctx.quadraticCurveTo(s * 0.2, top[1] - 0.22, s * 0.3, top[1] - 0.3); ctx.stroke(); ctx.fillStyle = '#ff5fd0'; ctx.beginPath(); ctx.arc(s * 0.3, top[1] - 0.3, 0.045, 0, 7); ctx.fill(); } });
  }
}

// ---------- masks / accessories ----------
function applyMask(ctx, g, now) {
  const md = LIB.mask.defs[cfg.mask]; if (md) { LIB.mask.draw(ctx, g, now, md); return; }
  const m = cfg.mask;
  inFace(ctx, g, (L) => {
    const top = L(10), nose = L(1), mouth = L(g.mouth), lip = L(0), chin = L(152), eR = L(g.eR), eL = L(g.eL);
    const [lx, rx] = eR[0] < eL[0] ? [eR, eL] : [eL, eR];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const lens = (c, rad) => { ctx.beginPath(); ctx.ellipse(c[0], c[1], rad * 1.15, rad * 0.9, 0, 0, 7); };
    if (m === 'shades') {
      for (const c of [lx, rx]) { lens(c, 0.15); const gr = ctx.createLinearGradient(c[0], c[1] - 0.12, c[0], c[1] + 0.12); gr.addColorStop(0, '#2a2a3e'); gr.addColorStop(1, '#050508'); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 0.022; ctx.strokeStyle = '#0a0a0a'; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.014; ctx.beginPath(); ctx.moveTo(c[0] - 0.1, c[1] - 0.05); ctx.lineTo(c[0] - 0.02, c[1] - 0.09); ctx.stroke(); }
      ctx.strokeStyle = '#0a0a0a'; ctx.lineWidth = 0.022; ctx.beginPath(); ctx.moveTo(lx[0] + 0.17, lx[1] - 0.02); ctx.quadraticCurveTo((lx[0] + rx[0]) / 2, lx[1] - 0.07, rx[0] - 0.17, rx[1] - 0.02); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx[0] - 0.17, lx[1] - 0.01); ctx.lineTo(-0.52, lx[1] - 0.02); ctx.moveTo(rx[0] + 0.17, rx[1] - 0.01); ctx.lineTo(0.52, rx[1] - 0.02); ctx.stroke();
    } else if (m === 'clown') {
      const cols = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#bf5af2', '#ff375f']; const n = 9;
      for (let i = 0; i < n; i++) { const a = Math.PI * (1.05 + (i / (n - 1)) * 0.9); ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.arc(Math.cos(a) * 0.52, top[1] + 0.2 + Math.sin(a) * 0.4, 0.15, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#ff2d2d'; ctx.beginPath(); ctx.arc(nose[0], nose[1], 0.085, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(nose[0] - 0.025, nose[1] - 0.03, 0.025, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,45,45,.9)'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(L(61)[0] - 0.04, L(61)[1]); ctx.quadraticCurveTo(0, mouth[1] + 0.12, L(291)[0] + 0.04, L(291)[1]); ctx.stroke();
    } else if (m === 'cat') {
      for (const s of [-1, 1]) { ctx.fillStyle = '#7d7d8c'; ctx.beginPath(); ctx.moveTo(s * 0.12, top[1] + 0.08); ctx.lineTo(s * 0.46, top[1] - 0.3); ctx.lineTo(s * 0.5, top[1] + 0.18); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffa6c1'; ctx.beginPath(); ctx.moveTo(s * 0.2, top[1] + 0.06); ctx.lineTo(s * 0.43, top[1] - 0.2); ctx.lineTo(s * 0.45, top[1] + 0.12); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#ff8fb1'; ctx.beginPath(); ctx.moveTo(nose[0] - 0.05, nose[1] - 0.025); ctx.lineTo(nose[0] + 0.05, nose[1] - 0.025); ctx.lineTo(nose[0], nose[1] + 0.03); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2; ctx.lineWidth = 0.008;
      for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(s * 0.1, nose[1] + 0.05 + k * 0.025); ctx.lineTo(s * 0.5, nose[1] + 0.03 + k * 0.08); ctx.stroke(); }
    } else if (m === 'dog') {
      for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 0.46, top[1] + 0.1); ctx.rotate(s * 0.25); ctx.fillStyle = '#8b5a2b'; ctx.beginPath(); ctx.ellipse(0, 0.14, 0.11, 0.26, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#6b3f17'; ctx.beginPath(); ctx.ellipse(0, 0.16, 0.06, 0.2, 0, 0, 7); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#16161a'; ctx.beginPath(); ctx.ellipse(nose[0], nose[1] + 0.005, 0.075, 0.055, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(nose[0] - 0.02, nose[1] - 0.012, 0.022, 0.012, 0, 0, 7); ctx.fill();
      if (g.open > 0.06) { const len = Math.min(0.32, g.open * 1.6); ctx.fillStyle = '#ff6f91'; ctx.beginPath(); ctx.roundRect(mouth[0] - 0.07, mouth[1] - 0.01, 0.14, len, 0.07); ctx.fill(); ctx.strokeStyle = '#d94a6f'; ctx.lineWidth = 0.008; ctx.beginPath(); ctx.moveTo(mouth[0], mouth[1] + 0.02); ctx.lineTo(mouth[0], mouth[1] + len * 0.7); ctx.stroke(); }
    } else if (m === 'crown') { emoji(ctx, '👑', 0, top[1] - 0.12, 0.8); }
    else if (m === 'tophat') { emoji(ctx, '🎩', 0, top[1] - 0.15, 1.05); }
    else if (m === 'mustache') {
      ctx.fillStyle = '#2b1a10'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(lip[0], lip[1] - 0.005); ctx.bezierCurveTo(lip[0] + s * 0.08, lip[1] - 0.09, lip[0] + s * 0.25, lip[1] - 0.05, lip[0] + s * 0.33, lip[1] - 0.14); ctx.bezierCurveTo(lip[0] + s * 0.3, lip[1] + 0.03, lip[0] + s * 0.15, lip[1] + 0.05, lip[0], lip[1] + 0.045); ctx.fill(); }
    } else if (m === 'pirate') {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(-0.55, -0.35); ctx.lineTo(rx[0] + 0.05, rx[1] - 0.04); ctx.lineTo(0.55, 0.28); ctx.stroke();
      ctx.fillStyle = '#0d0d0d'; ctx.beginPath(); ctx.ellipse(rx[0], rx[1], 0.13, 0.115, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.moveTo(-0.55, top[1] + 0.22); ctx.quadraticCurveTo(0, top[1] - 0.12, 0.55, top[1] + 0.22); ctx.lineTo(0.6, top[1] + 0.02); ctx.quadraticCurveTo(0, top[1] - 0.3, -0.6, top[1] + 0.02); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.arc(i * 0.14, top[1] + 0.08 - Math.abs(i) * 0.03 - 0.06, 0.016, 0, 7); ctx.fill(); }
      emoji(ctx, '🏴‍☠️', 0, top[1] - 0.08, 0.28);
    } else if (m === 'unicorn') {
      const gr = ctx.createLinearGradient(0, top[1] - 0.6, 0, top[1]); gr.addColorStop(0, '#fff6c8'); gr.addColorStop(1, '#ffb3e6'); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-0.09, top[1] + 0.03); ctx.lineTo(0, top[1] - 0.6); ctx.lineTo(0.09, top[1] + 0.03); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 0.012; for (let i = 0; i < 4; i++) { const y = top[1] - 0.08 - i * 0.12; ctx.beginPath(); ctx.moveTo(-0.07 + i * 0.016, y + 0.06); ctx.lineTo(0.07 - i * 0.016, y); ctx.stroke(); }
      const cols = ['#ff6b9d', '#c77dff', '#4cc9f0']; cols.forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-0.46 - i * 0.03, top[1] + 0.12 + i * 0.13, 0.1, 0, 7); ctx.fill(); });
    } else if (m === 'love') {
      for (let i = 0; i < 5; i++) { const a = now / 900 + (i * Math.PI * 2) / 5; emoji(ctx, i % 2 ? '💖' : '💕', Math.cos(a) * 0.62, top[1] - 0.05 + Math.sin(a) * 0.14 + Math.sin(now / 400 + i) * 0.03, 0.2); }
      for (const s of [-1, 1]) { const gr = ctx.createRadialGradient(s * 0.3, nose[1] + 0.05, 0, s * 0.3, nose[1] + 0.05, 0.16); gr.addColorStop(0, 'rgba(255,80,120,.55)'); gr.addColorStop(1, 'rgba(255,80,120,0)'); ctx.fillStyle = gr; ctx.fillRect(s * 0.3 - 0.18, nose[1] - 0.13, 0.36, 0.36); }
      for (const c of [lx, rx]) emoji(ctx, '😍', c[0], c[1], 0.001); // keeps font cache warm
    }
  });
}

// ---------- colour filters ----------
function applyFilter(ctx, w, h, now) {
  const f = cfg.filter; const snap = cv('fsnap', w, h); snap.x.drawImage(ctx.canvas, 0, 0);
  const fdef = LIB.filter.defs[f]; if (fdef) { fdef(ctx, snap.c, w, h, now); return; }
  if (f === 'mosaic') { const px = Math.max(6, Math.round(w / 80)); const t = cv('mos', w / px, h / px); t.x.imageSmoothingQuality = 'medium'; t.x.drawImage(snap.c, 0, 0, t.c.width, t.c.height); ctx.imageSmoothingEnabled = false; ctx.drawImage(t.c, 0, 0, w, h); ctx.imageSmoothingEnabled = true; }
  else if (f === 'mirror') { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(snap.c, 0, 0, w / 2, h, 0, 0, w / 2, h); ctx.restore(); }
  else if (f === 'dream') { const bl = cv('dreamBlur', w, h); blurInto(bl.x, snap.c, w, h, 14); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; ctx.drawImage(bl.c, 0, 0); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5; ctx.drawImage(bl.c, 0, 0); ctx.restore(); }
  else if (FILTER_CSS[f] && supportsFilter) {
    ctx.filter = FILTER_CSS[f]; ctx.drawImage(snap.c, 0, 0); ctx.filter = 'none';
    if (f === 'retro') {
      const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    }
  }
}

// ---------- extra libraries (bg / face / mask / filter) ----------
const KIT = { cv, keep, blurInto, bulge, emoji, inFace, featherPoly, skinMasks, tintSkin, smoothSkin, legacyFace, OVAL, EYE_R, EYE_L, LIPS, BROW_R, BROW_L, EMOJI_FONT };
const LIB = { bg: buildBgLib(KIT), face: buildFaceLib(KIT), mask: buildMaskLib(KIT), filter: buildFilterLib(KIT) };
CATALOG.enh = [{ id: 'frame', e: '🎯', ru: 'Автокадр', en: 'Auto-frame', g: 'classic' }, { id: 'light', e: '💡', ru: 'Студийный свет', en: 'Studio light', g: 'classic' }];
export const GROUPS = {};
for (const k of ['bg', 'face', 'mask', 'filter']) {
  const have = new Set(CATALOG[k].map((i) => i.id));
  CATALOG[k].forEach((i) => (i.g ||= 'classic'));
  CATALOG[k].push(...LIB[k].list.filter((i) => !have.has(i.id)));
  GROUPS[k] = { classic: ['Классика', 'Classic'], ...LIB[k].groups };
}
export const debugCanvas = () => st?.out || null;

// ---------- pipeline ----------
let st = null; // running pipeline state
export const running = () => !!st;
export const faceFound = () => !!st && performance.now() - (st.faceAt || 0) < 1500;
export const track = () => st?.track || null;

export async function start(rawTrack, { maxW = 1920 } = {}) {
  stop(); ensureModels();
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = new MediaStream([rawTrack]);
  await video.play().catch(() => {});
  if (!video.videoWidth) await new Promise((r) => { video.onloadedmetadata = r; setTimeout(r, 1500); });
  const sc = Math.min(1, maxW / (video.videoWidth || 1280)); const w = Math.round((video.videoWidth || 1280) * sc) & ~1, h = Math.round((video.videoHeight || 720) * sc) & ~1;
  const out = document.createElement('canvas'); out.width = w; out.height = h; const ctx = out.getContext('2d', { alpha: false });
  const stream = out.captureStream(30); const tr = stream.getVideoTracks()[0]; tr.contentHint = 'motion';
  st = { video, out, ctx, track: tr, w, h, last: 0, alive: true, nofaceSince: 0 }; prevLm = null; maskState.prev = null; maskState.ready = false;
  const run = () => {
    if (!st || st.video !== video) return;
    try { render(performance.now()); } catch (e) { console.warn('fx render', e); }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(run); else requestAnimationFrame(run);
  };
  run();
  return tr;
}
export function resume() { if (st?.video?.paused) st.video.play().catch(() => {}); } // iOS can pause the camera element of the pipeline while the app is in the background
export function stop() {
  if (!st) return; const s = st; st = null; s.track.stop(); s.video.pause(); s.video.srcObject = null; prevLm = null;
}

// ---- FaceTime-style enhancements ----
// Studio Light: dim the surroundings slightly and relight the face (soft key light)
function studioLight(ctx, g, w, h) {
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.3; ctx.fillStyle = 'rgb(200,202,214)'; ctx.fillRect(0, 0, w, h); ctx.restore();
  tintSkin(ctx, g, w, h, 'soft-light', '#ffffff', 0.55); tintSkin(ctx, g, w, h, 'screen', 'rgb(62,46,36)', 0.55);
}
// Center Stage: a smooth digital crop/zoom that follows the face and keeps it framed
function autoFrame(ctx, g, w, h) {
  const c = st.crop || (st.crop = { cx: w / 2, cy: h / 2, z: 1 }); let tz = 1, tx = w / 2, ty = h / 2;
  if (g) { const faceH = g.fw * 1.5; tz = Math.min(2.4, Math.max(1, (0.4 * h) / faceH)); const f = g.P(168); tx = f[0]; ty = f[1] + g.fw * 0.3; }
  const k = g ? 0.07 : 0.025; c.z += (tz - c.z) * k; c.cx += (tx - c.cx) * k; c.cy += (ty - c.cy) * k;
  if (c.z < 1.03) return; const sw = w / c.z, sh = h / c.z; const sx = Math.min(w - sw, Math.max(0, c.cx - sw / 2)), sy = Math.min(h - sh, Math.max(0, c.cy - sh / 2));
  const snap = cv('afsnap', w, h); snap.x.drawImage(ctx.canvas, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(snap.c, sx, sy, sw, sh, 0, 0, w, h);
}

function render(now) {
  const { video, ctx, w, h } = st; if (video.readyState < 2) return;
  const needFace = (cfg.face !== 'none' || cfg.mask !== 'none' || cfg.frame || cfg.light) && ML.face, needSeg = cfg.bg !== 'none' && ML.seg;
  let ts = Math.max(now, st.last + 1); st.last = ts;
  let g = null;
  if (needFace || needSeg) {
    const sw = 640, sh = Math.round((640 * h) / w); const small = cv('small', sw, sh); small.x.drawImage(video, 0, 0, sw, sh);
    if (needFace) { const r = ML.face.detectForVideo(small.c, ts); const lm = r.faceLandmarks?.[0]; if (lm) { st.faceAt = now; g = faceGeom(smoothLm(lm), w, h); } else { prevLm = null; } }
    if (needSeg && (cfg.bg === 'blur' || cfg.bg === 'blur2' || true)) { try { ML.seg.segmentForVideo(small.c, ts, updateMask); } catch (e) { console.warn('seg', e); } }
  }
  // layer 0: background + person
  if (needSeg && maskState.ready) {
    const bd = LIB.bg.defs[cfg.bg]; if (cfg.bg === 'blur' || cfg.bg === 'blur2') { blurInto(ctx, video, w, h, cfg.bg === 'blur' ? 10 : 22); } else if (bd?.dyn) bd.v(ctx, video, w, h, now); else drawBg(ctx, w, h);
    const fg = cv('fg', w, h); fg.x.drawImage(video, 0, 0, w, h); fg.x.globalCompositeOperation = 'destination-in'; fg.x.imageSmoothingQuality = 'high'; fg.x.drawImage(maskState.c, 0, 0, w, h);
    ctx.drawImage(fg.c, 0, 0);
  } else ctx.drawImage(video, 0, 0, w, h);
  if (g && cfg.light) studioLight(ctx, g, w, h);
  // face effects
  if (g) {
    if (cfg.face !== 'none') { const snap = cv('snap', w, h); snap.x.drawImage(st.out, 0, 0); applyFace(ctx, snap.c, g, w, h, now); }
    if (cfg.mask !== 'none') applyMask(ctx, g, now);
  }
  if (cfg.filter !== 'none') applyFilter(ctx, w, h, now);
  if (cfg.frame) autoFrame(ctx, g, w, h);
}
