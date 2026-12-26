// Glass — camera effects engine: background replace/blur, face fixes & warps, masks, colour filters.
// Pipeline: raw camera track -> <video> -> 2D canvas (+MediaPipe face/segmentation) -> canvas.captureStream().
// Everything runs locally in the browser; models are served from this server.

import { FACE_ITEMS, MASK_ITEMS, FACE_GROUPS, MASK_GROUPS, ITEMS } from './fxlib/funcat.js?v=1';
import { makeTracker } from './fxlib/track.js?v=1';

export const CATALOG = {
  bg: [
    { id: 'none', ru: 'Нет', en: 'None' },
    { id: 'blur', ru: 'Размытие', en: 'Blur' },
    { id: 'blur2', ru: 'Сильное', en: 'Heavy blur' },
    { id: 'sunset', ru: 'Закат', en: 'Sunset' },
    { id: 'ocean', ru: 'Пляж', en: 'Beach' },
    { id: 'synth', ru: 'Синтвейв', en: 'Synthwave' },
    { id: 'space', ru: 'Космос', en: 'Space' },
    { id: 'mountain', ru: 'Горы', en: 'Mountains' },
    { id: 'city', ru: 'Город', en: 'City night' },
    { id: 'image', ru: 'Своё фото', en: 'Your photo' },
  ],
  face: FACE_ITEMS.map((i) => ({ ...i })),
  mask: MASK_ITEMS.map((i) => ({ ...i })),
  filter: [
    { id: 'none', ru: 'Нет', en: 'None' },
    { id: 'retro', ru: 'Ретро', en: 'Retro' },
    { id: 'bw', ru: 'Ч/Б кино', en: 'B&W' },
    { id: 'cyber', ru: 'Киберпанк', en: 'Cyberpunk' },
    { id: 'comic', ru: 'Комикс', en: 'Comic' },
    { id: 'warm', ru: 'Тёплый', en: 'Warm' },
    { id: 'dream', ru: 'Мечта', en: 'Dream' },
    { id: 'mosaic', ru: 'Пиксели', en: 'Pixels' },
    { id: 'mirror', ru: 'Зеркало', en: 'Mirror' },
  ],
};

export const cfg = { bg: 'none', face: 'none', mask: 'none', filter: 'none', frame: false, light: false };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('gc-fx') || '{}')); } catch {}
for (const k of ['face', 'mask']) if (!CATALOG[k].some((i) => i.id === cfg[k])) cfg[k] = 'none'; // saved ids of retired effects -> none
export const debug = { bs: null, open: 0, patient: false }; // tests: force expression channels; patient: two people even on a slow machine
export const save = () => { try { localStorage.setItem('gc-fx', JSON.stringify(cfg)); } catch {} };
export const needsFace = () => (cfg.face !== 'none' && !ITEMS[cfg.face]?.nf) || cfg.mask !== 'none' || !!cfg.frame || !!cfg.light;
// Digital camera zoom (crop + upscale of the finished picture, so it composes with every effect). z/cx/cy are the target; the pipeline eases the shown values towards it.
export const zoom = { z: 1, cx: 0.5, cy: 0.5 }; const zshow = { z: 1, cx: 0.5, cy: 0.5 };
export const ZOOM_MAX = 6; // the hard ceiling of the digital crop; app.js sets the real cap per camera
export const zoomStats = { sharp: 0 }; // tests: how many frames were sharpened
const zclamp = (z, cx, cy) => { z = Math.min(ZOOM_MAX, Math.max(1, z || 1)); const m = 0.5 / z; return { z, cx: Math.min(1 - m, Math.max(m, cx ?? 0.5)), cy: Math.min(1 - m, Math.max(m, cy ?? 0.5)) }; };
export function setZoom(z, cx = zoom.cx, cy = zoom.cy, instant = false) { Object.assign(zoom, zclamp(z, cx, cy)); if (instant || (zoom.z <= 1.001 && !st)) Object.assign(zshow, zoom); return zoom; }
export const zoomActive = () => zoom.z > 1.001 || zshow.z > 1.001; // still showing a crop (a glide back to 1x counts)
export const isActive = () => zoomActive() || cfg.bg !== 'none' || cfg.face !== 'none' || cfg.mask !== 'none' || cfg.filter !== 'none' || !!cfg.frame || !!cfg.light;
export let status = 'idle'; // idle | loading | ready | error
export const onStatus = { cb: null };
export const bgReady = () => cfg.bg === 'none' || (!!ML.seg && maskState.ready); // until then the whole picture is blurred
export const onLib = { cb: null }; // the extra background / filter libraries arrived: the effects panel draws its lists again
const setStatus = (s) => { status = s; onStatus.cb?.(s); };

let bgImage = null;
export const setBgImage = (img) => { bgImage = img; cache.bgKey = ''; };
// Your own photo behind you is kept in this browser (IndexedDB): forgotten by a reload it would leave the room in plain view.
const bgDb = (mode, fn) => new Promise((res) => { try { const q = indexedDB.open('gc-fx', 1); q.onupgradeneeded = () => q.result.createObjectStore('bg'); q.onerror = q.onblocked = () => res(null); q.onsuccess = () => { try { const r = fn(q.result.transaction('bg', mode).objectStore('bg')); r.onsuccess = () => res(r.result ?? null); r.onerror = () => res(null); } catch { res(null); } }; } catch { res(null); } });
export const keepBgImage = (blob) => { cfg.kept = 1; save(); return bgDb('readwrite', (o) => o.put(blob, 'photo')); };
if (cfg.bg === 'image') bgDb('readonly', (o) => o.get('photo')).then(async (b) => { try { const im = new Image(); im.src = URL.createObjectURL(b); await im.decode(); if (!bgImage) setBgImage(im); } catch { if (cfg.bg === 'image' && !bgImage) { cfg.bg = cfg.kept ? 'blur' : 'none'; save(); } } }); // (it could not be kept, an old browser: blurred is the nearest thing that still hides the room. Without the mark the choice comes from the time when a photo lasted for one visit only: nothing was in force)

// ---------- feature detection ----------
export const supportsFilter = 'filter' in CanvasRenderingContext2D.prototype; // (Safari has none; written to the object all the same, a value reads back as if it had)
const FILTER_CSS = {
  retro: 'sepia(.55) contrast(1.1) saturate(1.25) brightness(1.03)', bw: 'grayscale(1) contrast(1.2)',
  cyber: 'hue-rotate(-35deg) saturate(1.9) contrast(1.15)', comic: 'saturate(2.3) contrast(1.6) brightness(1.05)',
  warm: 'sepia(.28) saturate(1.25) brightness(1.06)',
};
export const filterAvailable = (id) => (ITEMS[id] ? !ITEMS[id].gl || funSupported() : true); // (without canvas filters the five first looks are mixed by hand, see the "plain:" recipes in fxlib/filter.js)

// ---------- ML models (lazy) ----------
const ML = { mod: null, fileset: null, face: null, seg: null, faceP: null, segP: null };
async function createTask(kind, cls, asset, extra) {
  for (const delegate of ['GPU', 'CPU']) {
    const canvas = document.createElement('canvas');
    try { const m = await cls.createFromOptions(ML.fileset, { baseOptions: { modelAssetPath: asset, delegate }, runningMode: 'VIDEO', canvas, ...extra }); canvas.addEventListener('webglcontextlost', () => lostTask(kind, m)); return m; }
    catch (e) { console.warn(`${asset} ${delegate} failed`, e); }
  }
  return null;
}
let lostN = 0;
function lostTask(kind, m) { // the browser took the graphics context away (a phone short of memory, the app in the background for a while): with it the model sees nobody any more, the person would vanish from the own picture. A new one is made; until then nothing of the room is shown
  if (ML[kind] !== m) return; ML[kind] = ML[kind + 'P'] = null; if (kind === 'seg') maskState.ready = false; else { ML.faces = 0; nobody(); } try { m.close(); } catch {}
  const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); ensureModels(); }; document.addEventListener('visibilitychange', again); setTimeout(again, Math.min(20000, 300 * 2 ** lostN++));
}
export async function ensureModels() {
  ensureLib(); // (the lists of the effects panel; a running effect waits for it in start)
  const needFace = needsFace(), needSeg = cfg.bg !== 'none';
  if (wantsFun()) loadFun().then((e) => e?.warm(cfg.face));
  if (!needFace && !needSeg) return;
  if ((needFace && !ML.face) || (needSeg && !ML.seg)) setStatus('loading');
  try {
    if (!ML.fileset) { ML.mod = await import('/vendor/mediapipe/vision_bundle.mjs'); ML.fileset = await ML.mod.FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm'); }
    const asked = twoFaces(); if (needFace && !ML.faceP) ML.faceP = createTask('face', ML.mod.FaceLandmarker, '/models/face_landmarker.task', { numFaces: asked, outputFaceBlendshapes: true }).then((m) => { ML.faces = asked; return (ML.face = m); });
    if (needSeg && !ML.segP) ML.segP = createTask('seg', ML.mod.ImageSegmenter, '/models/selfie_segmenter.tflite', { outputConfidenceMasks: true, outputCategoryMask: false }).then((m) => (ML.seg = m));
    await Promise.all([needFace && ML.faceP, needSeg && ML.segP]);
    if (needFace && !ML.face) ML.faceP = null; if (needSeg && !ML.seg) ML.segP = null; // (did not load: the next choice asks for it again)
    setStatus((needFace && !ML.face) || (needSeg && !ML.seg) || (wantsFun() && FUN.failAt) ? 'error' : 'ready');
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
// everybody in the picture: two at most, each with an own smoothing and a number that stays theirs from frame to frame
let folk = [], lastId = 0, main = 0, front = 0, weak = false; const nobody = () => { folk = []; if (st) st.lm = null; FUN.eng?.resetState(); };
const spotOf = (lm) => ({ x: lm[1].x * st.w, y: lm[1].y * st.h, r: Math.hypot((lm[454].x - lm[234].x) * st.w, (lm[454].y - lm[234].y) * st.h) || 1, hi: Math.hypot((lm[152].x - lm[10].x) * st.w, (lm[152].y - lm[10].y) * st.h) || 1 });
function carry(now) { // a slow device looks at every other frame: in between the points go on the way they were going, else the face would swim behind the picture
  for (const f of folk) { if (!f.prev || !(f.gap > 0) || debug.open) { f.view = f.lm; continue; } const k = Math.min(0.6, (now - f.looked) / f.gap) * 0.85, v = (f.ext ||= f.lm.map((q) => ({ ...q }))); for (let i = 0; i < v.length; i++) { const a = f.lm[i], b = f.prev[i]; v[i].x = a.x + (a.x - b.x) * k; v[i].y = a.y + (a.y - b.y) * k; v[i].z = a.z; } f.view = v; }
}
debug.folk = () => ({ ms: st?.ms || 0, faces: ML.faces || 0, folk: folk.map((f) => ({ id: f.id, x: f.x, y: f.y, size: f.size })), now: FUN.eng?.now() || '' });
const copy = (a, b) => { for (let i = 0; i < a.length; i++) { b[i].x = a[i].x; b[i].y = a[i].y; b[i].z = a[i].z; } return b; };
function meet(r, now) { // the faces found in this frame go to the people of the last one
  const seen = []; (r.faceLandmarks || []).forEach((raw, i) => { const p = { raw, i, ...spotOf(raw) }; p.size = Math.max(p.r, p.hi * 0.75); if (!seen.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.4 * Math.max(p.size, q.size))) seen.push(p); }); // (one face found twice counts once)
  if (seen.length) st.faceAt = now;
  const pairs = []; for (const f of folk) for (const p of seen) { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < 0.9 * Math.max(p.size, f.size)) pairs.push([d, f, p]); } pairs.sort((a, b) => a[0] - b[0]);
  const put = (f, p) => { f.x = p.x; f.y = p.y; f.size = p.size; f.at = now; f.prev = f.lm ? copy(f.lm, f.spare ||= f.lm.map(() => ({ x: 0, y: 0, z: 0 }))) : null; f.gap = now - (f.looked || now); f.looked = now; f.lm = f.view = f.tr.update(p.raw, now, st.h / st.w); p.used = f.now = true; FUN.eng?.update(f.id, r.faceBlendshapes?.[p.i]?.categories, now); };
  for (const f of folk) f.now = false; for (const [, f, p] of pairs) if (!f.now && !p.used) put(f, p);
  for (const p of seen) if (!p.used) { // somebody new, or the same face after a jump: then it takes the place, the old one does not stay on the wall
    let f = folk.find((q) => !q.now && (now - q.at > 80 || (seen.length === 1 && folk.length === 1)) && q.size / p.size > 0.6 && q.size / p.size < 1.6); if (f) { f.tr.reset(); f.lm = null; } else folk.push((f = { id: ++lastId, tr: makeTracker() })); put(f, p); if (!f.prev) f.gap = 0;
  }
  folk = folk.filter((f) => now - f.at < 250).sort((a, b) => b.at - a.at).slice(0, 2); // (a hiccup of the model: the last pose stays instead of flickering)
  const [a, b] = folk; if (b) { const f = folk.find((q) => q.id === front) || (a.size > b.size ? a : b), o = f === a ? b : a; front = (o.size > f.size * 1.15 ? o : f).id; folk.sort((p, q) => (p.id === front) - (q.id === front)); } // (the one in front comes last, and two of the same size do not change places all the time)
  const big = folk.reduce((x, f) => (!x || f.size > x.size ? f : x), null), m = folk.find((f) => f.id === main); if (big && (!m || big.size > m.size * 1.25)) main = big.id; // (the light and the framing keep to one person)
}
const FUN = { mod: null, eng: null, loading: null, failAt: 0 };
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
function emoji(ctx, ch, x, y, size, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = `100px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.scale(size / 100, size / 100); ctx.fillStyle = '#000'; ctx.fillText(ch, 0, 0); ctx.restore(); }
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
const maskState = { c: document.createElement('canvas'), prev: null, ready: false, invert: null, inv: 0 };
function updateMask(res) {
  const m = res.confidenceMasks?.[res.confidenceMasks.length > 1 ? 1 : 0]; if (!m) return;
  const arr = m.getAsFloat32Array(), mw = m.width, mh = m.height;
  // Our model gives the probability of a person. Should a browser hand it over the other way round, that is unmistakable: both upper corners and both sides "a person", the middle "nobody", several frames in a row.
  // (Guessed from one frame before, an empty chair, a dark room or somebody sitting to one side turned everything inside out for the whole call: the room in plain view, the person cut out.)
  if (maskState.invert === null && res.confidenceMasks.length === 1) {
    let c = 0, e = 0, k = 0, nc = 0, ne = 0, nk = 0;
    for (let y = 0; y < mh; y += 4) for (let xx = 0; xx < mw; xx += 4) { const v = arr[y * mw + xx], side = xx < mw * .12 || xx > mw * .88; if (xx > mw * .35 && xx < mw * .65 && y > mh * .3 && y < mh * .8) { c += v; nc++; } else if (side) { e += v; ne++; } if (side && y < mh * .2) { k += v; nk++; } }
    c /= nc; e /= ne; k /= nk; if (c > .5 && k < .5) maskState.invert = false; else if (c < .15 && e > .85 && k > .85) { if (++maskState.inv >= 8) maskState.invert = true; } else maskState.inv = 0;
  }
  if (!maskState.prev || maskState.c.width !== mw || maskState.c.height !== mh) { /* (start() throws the last mask away: the camera switched off and on) */ maskState.c.width = mw; maskState.c.height = mh; maskState.prev = new Float32Array(mw * mh); maskState.img = new ImageData(mw, mh); }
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
// ---------- colour filters ----------
function applyFilter(ctx, w, h, now) {
  const f = cfg.filter; const snap = cv('fsnap', w, h); snap.x.drawImage(ctx.canvas, 0, 0);
  const fdef = LIB.filter.defs[f]; if (fdef) { fdef(ctx, snap.c, w, h, now); return; }
  if (f === 'mosaic') { const px = Math.max(6, Math.round(w / 80)); const t = cv('mos', w / px, h / px); t.x.imageSmoothingQuality = 'medium'; t.x.drawImage(snap.c, 0, 0, t.c.width, t.c.height); ctx.imageSmoothingEnabled = false; ctx.drawImage(t.c, 0, 0, w, h); ctx.imageSmoothingEnabled = true; }
  else if (f === 'mirror') { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(snap.c, 0, 0, w / 2, h, 0, 0, w / 2, h); ctx.restore(); }
  else if (f === 'dream') { const bl = cv('dreamBlur', w, h); blurInto(bl.x, snap.c, w, h, 14); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; ctx.drawImage(bl.c, 0, 0); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5; ctx.drawImage(bl.c, 0, 0); ctx.restore(); }
  else if (FILTER_CSS[f] && !supportsFilter) LIB.filter.defs['plain:' + f]?.(ctx, snap.c, w, h, now);
  else if (FILTER_CSS[f]) {
    ctx.filter = FILTER_CSS[f]; ctx.drawImage(snap.c, 0, 0); ctx.filter = 'none';
    if (f === 'retro') {
      const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    }
  }
}

// ---------- extra libraries (bg / face / mask / filter) ----------
const KIT = { cv, keep, blurInto, bulge, emoji, inFace, featherPoly, skinMasks, tintSkin, smoothSkin, faceGeom, OVAL, EYE_R, EYE_L, LIPS, BROW_R, BROW_L, EMOJI_FONT };
// The background and filter libraries (~100 KB of code) are not part of the page's first download: nobody needs them until an effect is on or the effects panel opens.
let LIB = { bg: { defs: {}, list: [], groups: {} }, filter: { defs: {}, list: [], groups: {} } }, libP = null;
export function ensureLib() {
  return (libP ||= Promise.all([import('./fxlib/bg.js?v=1'), import('./fxlib/filter.js?v=1')]).then(([b, fl]) => {
    LIB = { bg: b.build(KIT), filter: fl.build(KIT) }; mergeLib(); try { onLib.cb?.(); } catch {} return LIB;
  }).catch((e) => { console.warn('fx libraries', e); setTimeout(() => { libP = null; }, 4000); /* (not asked for again and again meanwhile) */ try { dispatchEvent(new CustomEvent('gc-stale', { detail: '/fxlib/bg.js?v=1' })); } catch {} return null; }));
}
async function loadFun() { // heavy face-effect engine (WebGL warp, props, particles): fetched only when such an effect is first chosen
  if (FUN.eng) return FUN.eng; if (FUN.failAt && performance.now() - FUN.failAt < 15000) return null; if (!FUN.loading) FUN.loading = import('./fxlib/fun.js?v=1').then((m) => { FUN.failAt = 0; if (status === 'error') setStatus('ready'); return (FUN.eng = m.create(KIT)); }).catch((e) => { console.warn('fx engine', e); FUN.loading = null; FUN.failAt = performance.now(); setStatus('error'); /* (asked from every frame: not again for a while) */ try { dispatchEvent(new CustomEvent('gc-stale', { detail: '/fxlib/fun.js?v=1' })); } catch {} return null; }); return FUN.loading;
}
const twoFaces = () => (wantsFun() && !weak ? 2 : 1);
const wantsFun = () => (cfg.face !== 'none' && !ITEMS[cfg.face]?.nf) || cfg.mask !== 'none' || cfg.face === 'comic';
let glOk = null; // asked once: every probe creates a WebGL context, and browsers only keep ~16 alive
export const funSupported = () => { if (glOk === null) { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); glOk = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { glOk = false; } } return glOk; };
CATALOG.enh = [{ id: 'frame', ru: 'Автокадр', en: 'Auto-frame', g: 'classic' }, { id: 'light', ru: 'Студийный свет', en: 'Studio light', g: 'classic' }];
export const GROUPS = {};
function mergeLib() { // the classic entries first, then what the libraries add
  for (const k of ['bg', 'filter']) {
    const have = new Set(CATALOG[k].map((i) => i.id));
    CATALOG[k].forEach((i) => (i.g ||= 'classic'));
    CATALOG[k].push(...LIB[k].list.filter((i) => !have.has(i.id)));
    GROUPS[k] = { classic: ['Классика', 'Classic'], ...LIB[k].groups };
  }
}
mergeLib();
GROUPS.face = FACE_GROUPS; GROUPS.mask = MASK_GROUPS;
export const zoomShown = () => ({ ...zshow });
export const debugCanvas = () => st?.out || null;
export const renderMs = () => st?.ms || 0; // smoothed cost of one pipeline frame (ms), for tests and the slow-device path

// ---------- pipeline ----------
let st = null, gen = 0; // running pipeline state; a start that was overtaken (the camera turned twice, switched off meanwhile) must not take the place of the later one
export const running = () => !!st;
export const faceFound = () => !!st && performance.now() - (st.faceAt || 0) < 1500;
export const track = () => st?.track || null;

export async function start(rawTrack, { maxW = 1920 } = {}) {
  stop(); const my = ++gen; ensureModels(); await ensureLib(); if (my !== gen) return null; // (an effect that is on may be one of the library's)
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = new MediaStream([rawTrack]);
  await video.play().catch(() => {});
  if (!video.videoWidth) await new Promise((r) => { video.onloadedmetadata = r; setTimeout(r, 1500); });
  if (my !== gen) { video.srcObject = null; return null; }
  const sc = Math.min(1, maxW / Math.max(video.videoWidth || 1280, video.videoHeight || 720)); const w = Math.round((video.videoWidth || 1280) * sc) & ~1, h = Math.round((video.videoHeight || 720) * sc) & ~1;
  const out = document.createElement('canvas'); out.width = w; out.height = h; const ctx = out.getContext('2d', { alpha: false });
  const stream = out.captureStream(); /* (each drawn frame is sent once. With a rate the browser runs a clock of its own beside the camera's and drops the frames that fall between) */ const tr = stream.getVideoTracks()[0]; tr.contentHint = 'motion';
  st = { video, out, ctx, track: tr, w, h, maxW, last: 0, alive: true, nofaceSince: 0, ms: 0, n: 0, heavy: 0, lm: null }; nobody(); maskState.prev = null; maskState.ready = false;
  let drawn = 0; const byCam = !!video.requestVideoFrameCallback, run = (now) => {
    if (!st || st.video !== video) return; if (!byCam && now - drawn < 30) return void requestAnimationFrame(run); drawn = now || 0;
    try { render(performance.now()); } catch (e) { console.warn('fx render', e); }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(run); else requestAnimationFrame(run);
  };
  run();
  return tr;
}
export function resume() { if (st?.video?.paused) st.video.play().catch(() => {}); } // iOS can pause the camera element of the pipeline while the app is in the background
export function stop() {
  gen++; if (!st) return; const s = st; st = null; s.track.stop(); s.video.pause(); s.video.srcObject = null; nobody();
}

// ---- FaceTime-style enhancements ----
// Studio Light: dim the surroundings slightly and relight the face (soft key light)
function studioLight(ctx, g, w, h) {
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.3; ctx.fillStyle = 'rgb(200,202,214)'; ctx.fillRect(0, 0, w, h); ctx.restore();
  // the soft mask of the face is made once, small, on a canvas that never changes its size, and laid over the face twice
  const P = g.poly(OVAL), pad = g.fw * 0.12; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [px, py] of P) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); } x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const MW = 160, MH = 208, kx = MW / (x1 - x0), ky = MH / (y1 - y0), m = cv('lightMask', MW, MH), at = (ids) => ids.map((i) => { const [px, py] = g.P(i); return [(px - x0) * kx, (py - y0) * ky]; }), b = g.fw * 0.05 * kx;
  m.x.globalCompositeOperation = 'source-over'; featherPoly(m.x, at(OVAL), b * 2); for (const e of [EYE_R, EYE_L, LIPS]) featherPoly(m.x, at(e), b, 'destination-out');
  for (const [op, col] of [['soft-light', '#ffffff'], ['screen', 'rgb(62,46,36)']]) { m.x.globalCompositeOperation = 'source-in'; m.x.fillStyle = col; m.x.fillRect(0, 0, MW, MH); ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = 0.55; ctx.drawImage(m.c, x0, y0, x1 - x0, y1 - y0); ctx.restore(); }
}
// Center Stage: a smooth digital crop/zoom that follows the face and keeps it framed
function autoFrame(ctx, g, w, h) {
  const c = st.crop || (st.crop = { cx: w / 2, cy: h / 2, z: 1 }); let tz = 1, tx = w / 2, ty = h / 2;
  if (g) { const faceH = g.fw * 1.5; tz = Math.min(2.4, Math.max(1, (0.4 * h) / faceH)); const f = g.P(168); tx = f[0]; ty = f[1] + g.fw * 0.3; }
  const k = g ? 0.07 : 0.025; c.z += (tz - c.z) * k; c.cx += (tx - c.cx) * k; c.cy += (ty - c.cy) * k;
  if (c.z < 1.03) return; const sw = w / c.z, sh = h / c.z; const sx = Math.min(w - sw, Math.max(0, c.cx - sw / 2)), sy = Math.min(h - sh, Math.max(0, c.cy - sh / 2));
  const snap = cv('afsnap', w, h); snap.x.drawImage(ctx.canvas, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(snap.c, sx, sy, sw, sh, 0, 0, w, h);
}

function sharpen(ctx, w, h) { // an upscaled crop is soft: a subtle high-pass overlay (blur by down/up-scaling, inverted, mixed to grey, hard-light at low strength). Only while digitally zoomed beyond 1.5x.
  const b = cv('shb', w / 3, h / 3); b.x.imageSmoothingQuality = 'high'; b.x.drawImage(ctx.canvas, 0, 0, b.c.width, b.c.height);
  const u = cv('shu', w, h); u.x.imageSmoothingQuality = 'high'; u.x.drawImage(b.c, 0, 0, w, h); u.x.globalCompositeOperation = 'difference'; u.x.fillStyle = '#fff'; u.x.fillRect(0, 0, w, h);
  const hp = cv('shh', w, h); hp.x.drawImage(ctx.canvas, 0, 0); hp.x.globalAlpha = 0.5; hp.x.drawImage(u.c, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'hard-light'; ctx.globalAlpha = Math.min(0.55, 0.2 + (zshow.z - 1.5) * 0.1); ctx.drawImage(hp.c, 0, 0); ctx.restore(); zoomStats.sharp++;
}
function zoomStep() { // ease the shown crop towards the target; returns the source window (fractions of the frame) or null at 1x
  const k = 0.35, a = zoom, b = zshow;
  for (const p of ['z', 'cx', 'cy']) { const d = a[p] - b[p]; b[p] = Math.abs(d) < 0.002 ? a[p] : b[p] + d * k; }
  if (b.z <= 1.001) return null; const c = zclamp(b.z, b.cx, b.cy), sw = 1 / c.z;
  return { sw, sh: sw, sx: Math.min(1 - sw, Math.max(0, c.cx - sw / 2)), sy: Math.min(1 - sw, Math.max(0, c.cy - sw / 2)) };
}
function fitSource() { // the phone was turned: the camera's picture lies down or stands up, and the canvas with it (else everybody saw it squeezed)
  const vw = st.video.videoWidth, vh = st.video.videoHeight; if (!vw || !vh || Math.abs(vw / vh - st.w / st.h) < 0.02) return;
  const sc = Math.min(1, st.maxW / Math.max(vw, vh)); st.w = st.out.width = Math.round(vw * sc) & ~1; st.h = st.out.height = Math.round(vh * sc) & ~1; st.crop = null; nobody(); maskState.prev?.fill(0);
}
function render(now) {
  if (st.video.readyState < 2) return; fitSource(); const t0 = performance.now(); const { video, ctx, w, h } = st;
  const needFace = needsFace() && ML.face, needSeg = cfg.bg !== 'none' && ML.seg;
  const zc = zoomStep(); const zoomOnly = !!zc && cfg.bg === 'none' && !needsFace() && !wantsFun() && cfg.filter === 'none' && !cfg.frame && !cfg.light;
  if (!needFace && folk.length) nobody(); // (nobody looks: a pose from before would be drawn when an effect is chosen again)
  let ts = Math.max(now, st.last + 1); st.last = ts;
  let g = null, lm = null;
  if (needFace || needSeg) {
    const sk = 640 / Math.max(w, h), sw = Math.round(w * sk), sh = Math.round(h * sk); const small = cv('small', sw, sh); small.x.drawImage(video, 0, 0, sw, sh);
    if (needFace) {
      const slow = st.ms > 24 && (st.n++ & 1) && st.lm && folk.some((f) => now - f.at < 250); // slow device: look for the face every other frame, carry the smoothed landmarks on in between
      if (slow) carry(now); else {
        const want = weak ? 1 : Math.max(twoFaces(), ML.faces || 1); if (ML.faces !== want) { ML.faces = want; ML.face.setOptions({ numFaces: want })?.catch?.(() => {}); }
        meet(ML.face.detectForVideo(small.c, ts), now);
      }
      lm = st.lm = folk.find((f) => f.id === main)?.view || null;
      if (debug.open && !slow) for (const { lm } of folk) { const lw = Math.hypot(lm[454].x - lm[234].x, lm[454].y - lm[234].y); for (const i of [14, 17, 84, 181, 91, 146, 375, 321, 405, 314, 87, 178, 88, 95, 317, 402, 318, 324, 152, 148, 176, 377, 400, 378]) lm[i] = { x: lm[i].x, y: lm[i].y + lw * debug.open * (i === 152 || i === 148 || i === 176 || i === 377 || i === 400 || i === 378 ? 1 : 0.9), z: lm[i].z }; }
      if (lm) g = faceGeom(lm, w, h);
    }
    if (needSeg && (cfg.bg === 'blur' || cfg.bg === 'blur2' || true)) { try { ML.seg.segmentForVideo(small.c, ts, updateMask); } catch (e) { console.warn('seg', e); } }
  }
  // layer 0: background + person
  if (needSeg && maskState.ready) {
    const bd = LIB.bg.defs[cfg.bg]; if (cfg.bg === 'blur' || cfg.bg === 'blur2') { blurInto(ctx, video, w, h, cfg.bg === 'blur' ? 10 : 22); } else if (bd?.dyn) bd.v(ctx, video, w, h, now); else drawBg(ctx, w, h);
    const fg = cv('fg', w, h); fg.x.drawImage(video, 0, 0, w, h); fg.x.globalCompositeOperation = 'destination-in'; fg.x.imageSmoothingQuality = 'high'; fg.x.drawImage(maskState.c, 0, 0, w, h);
    ctx.drawImage(fg.c, 0, 0);
  } else if (cfg.bg !== 'none') { blurInto(ctx, video, w, h, Math.max(w, h) / 26); } // the background was chosen and is not ready (or did not load): nothing of the room is shown, the whole picture is a blur
  else if (zoomOnly && zc) ctx.drawImage(video, zc.sx * video.videoWidth, zc.sy * video.videoHeight, zc.sw * video.videoWidth, zc.sh * video.videoHeight, 0, 0, w, h); // zoom alone: one crop straight from the camera, nothing else runs
  else ctx.drawImage(video, 0, 0, w, h);
  if (g && cfg.light) studioLight(ctx, g, w, h);
  // face effects (warp / re-skin / props / particles): heavy engine loaded on first use
  if (wantsFun()) { if (FUN.eng) FUN.eng.run(ctx, folk.map((f) => ({ id: f.id, lm: f.view, g: f.view === lm ? g : faceGeom(f.view, w, h), lost: !f.now && now - f.at > 100 })), debug.bs, now, w, h, cfg.face, cfg.mask); else loadFun(); }
  if (cfg.filter !== 'none') applyFilter(ctx, w, h, now);
  if (cfg.frame) autoFrame(ctx, g, w, h);
  if (zc && zoomOnly && zshow.z > 1.5) sharpen(ctx, w, h);
  if (zc && !zoomOnly) { const snap = cv('zsnap', w, h); snap.x.drawImage(ctx.canvas, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(snap.c, zc.sx * w, zc.sy * h, zc.sw * w, zc.sh * h, 0, 0, w, h); if (zshow.z > 1.5) sharpen(ctx, w, h); } // on top of everything, auto-frame included
  st.ms += (performance.now() - t0 - st.ms) * 0.1;
  if (st.ms > 34 && needFace && folk.length === 2 && !debug.patient) { if (++st.heavy > 60) weak = true; } else st.heavy = 0; // (too much for this device: one face from now on, until the page is opened again)
  if (FUN.eng) { FUN.eng.quality.n = st.ms > 26 ? 64 : st.ms > 18 ? 88 : 112; if (st.ms > 28) FUN.eng.quality.samples = 2; else if (st.ms < 18) FUN.eng.quality.samples = 4; } // slow device: coarser warp mesh
}
