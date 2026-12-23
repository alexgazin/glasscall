// Glass — the group photo of a call. One person calls everybody together; every screen shows the picture as it is going to be, live, with a countdown and a plain way out ("Без меня") until the last moment. At zero each page takes a still of its OWN camera
// (as sharp as the camera gives it, with the effects that are on) and passes it to the others; every page puts the same picture together and keeps it until its owner saves it or lets it go. The server passes the pieces on and keeps none of them.
// Whoever said no is in nobody's picture. A person without a camera is there as their initial. Loaded with the first photo, never in a plain call.
import { cover, drawLetter } from '/art.js?v=1';
export const STR = {
  ru: {
    gpT: 'Общее фото', gpCall: '{name} зовёт сделать общее фото. Его получат все в~звонке.', gpMine: 'Все видят отсчёт и~могут отказаться.', gpIn: 'Снимок через {n}~с', gpReady: 'Готовы: {n} из~{m}', gpNo: 'Без меня', gpBack: 'Всё-таки со~мной', gpOk: 'Готово!', gpWait: 'Ждём остальных', gpStop: 'Отменить', gpOut: 'Вас не~будет на~фото.',
    gpOld: 'Без {l}: там открыта старая страница.', gpOldT: 'Чтобы попасть на~фото, остальным нужно обновить страницу Glass.', gpTake: 'Собираем фото…', gpDone: 'Фото готово', gpDoneP: 'Оно только на~этом экране. Сохраните, если нравится.', gpDoneTouch: 'Нажмите «Сохранить», потом «Сохранить изображение».', gpSave: 'Сохранить', gpDrop: 'Не~сохранять', gpAgain: 'Переснять', gpPrev: 'Предыдущее фото', gpAlt: 'Общее фото: {l}. {d}',
    gpOffStop: '{name} отменяет фото.', gpOffNone: 'Обойдёмся без общего фото.', gpOffLesson: 'Общее фото можно сделать, когда закончится показ или доска.', gpOffFew: 'Для общего фото нужен кто-то ещё.', gpOffBusy: 'Фото уже собирается. Подождите немного.', gpOffFast: 'Слишком часто. Подождите минуту.', gpFail: 'Не~получилось собрать фото.', gpThree: 'Три', gpTwo: 'Два', gpOne: 'Один',
  },
  en: {
    gpT: 'Group photo', gpCall: '{name} is taking a group photo. Everybody in the call gets it.', gpMine: 'Everybody sees the countdown and can say no.', gpIn: 'Photo in {n} s', gpReady: 'Ready: {n} of {m}', gpNo: 'Without me', gpBack: 'Count me in', gpOk: 'Ready!', gpWait: 'Waiting for the others', gpStop: 'Cancel', gpOut: 'You will not be in the photo.',
    gpOld: 'Without {l}: their page is an old version.', gpOldT: 'To be in the photo, the others need to reload Glass.', gpTake: 'Putting the photo together…', gpDone: 'The photo is ready', gpDoneP: 'It is only on this screen. Save it if you like it.', gpDoneTouch: 'Press “Save”, then “Save Image”.', gpSave: 'Save', gpDrop: 'Do not save', gpAgain: 'Take another', gpPrev: 'The photo before', gpAlt: 'Group photo: {l}. {d}',
    gpOffStop: '{name} has called the photo off.', gpOffNone: 'No group photo this time.', gpOffLesson: 'A group photo can be taken when the share or the board is over.', gpOffFew: 'A group photo needs somebody else.', gpOffBusy: 'A photo is being put together. Wait a moment.', gpOffFast: 'Too often. Wait a minute.', gpFail: 'The photo could not be put together.', gpThree: 'Three', gpTwo: 'Two', gpOne: 'One',
  },
};
const PIECE = 18000, WAIT = 9000, PAPER = '#f1ebde', INK = '#14100d';

// ---------- the composition: every row has the same height, so every face has the same size; a shorter row stands in the middle; nobody is cropped by more than a fifth or so
export function arrange(src) { // src: the shape (width / height) of every picture, 0 = no camera -> { rows: [[{ i, ar }]], w, r } in units of a row's height
  const lo = src.map((s) => (!s ? 1 : s >= 1 ? Math.min(s, 1.4) : Math.max(s, 0.72))), hi = src.map((s) => (!s ? 1.4 : s >= 1 ? Math.max(1, Math.min(s, 1.78)) : 0.82)), n = src.length; let best = null;
  const sum = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += lo[i]; return s; };
  const judge = (cuts) => { const ws = cuts.map((c, k) => sum(c, cuts[k + 1] ?? n)), w = Math.max(...ws), r = ws.length, cost = Math.abs(Math.log(w / r / 1.25)) + 1.6 * (1 - ws.reduce((a, b) => a + b, 0) / (w * r)); if (!best || cost < best.cost - 1e-9) best = { cost, cuts, w, r }; };
  if (n <= 9) (function go(cuts, from) { judge(cuts); if (cuts.length < 5) for (let c = from; c < n; c++) go([...cuts, c], c + 1); })([0], 1); else for (let r = 2; r <= 5; r++) judge(Array.from({ length: r }, (_, k) => Math.round((k * n) / r)));
  const rows = best.cuts.map((c, k) => { const ids = Array.from({ length: (best.cuts[k + 1] ?? n) - c }, (_, j) => c + j); let ars = ids.map((i) => lo[i]); const w = ars.reduce((a, b) => a + b, 0), most = ids.reduce((a, i) => a + hi[i], 0); if (w < best.w - 1e-6 && most >= best.w) { const k2 = (best.w - w) / (most - w); ars = ids.map((i, j) => ars[j] + (hi[i] - ars[j]) * k2); } return ids.map((i, j) => ({ i, ar: ars[j] })); });
  return { rows, w: best.w, r: best.r };
}
export function plan(src, rowH) { // the places on the paper, in pixels, for rows of this height
  const a = arrange(src), gap = Math.max(2, rowH * 0.022), long = Math.max(a.w, a.r), pad = Math.max(8, rowH * 0.105 * Math.sqrt(long)), foot = Math.max(20, pad * 2.42), most = Math.max(...a.rows.map((r) => r.length)), W = a.w * rowH + gap * (most - 1), cells = [];
  a.rows.forEach((row, k) => { const f = row.length < most ? 1 : (W - gap * (row.length - 1)) / (row.reduce((s, c) => s + c.ar, 0) * rowH), rw = row.reduce((s, c) => s + c.ar * rowH * Math.min(1.02, f), 0) + gap * (row.length - 1); let x = pad + (W - rw) / 2; const last = x + rw; for (const c of row) { const w = c.ar * rowH * Math.min(1.02, f); cells[c.i] = { x, y: pad + k * (rowH + gap), w: Math.min(w, last - x), h: rowH }; x += w + gap; } });
  return { w: Math.round(W + pad * 2), h: Math.round(pad + a.r * rowH + gap * (a.r - 1) + foot), cells, pad, foot };
}
// ---------- the mount: engraved lines and corners in the margin, the day between two stars at the foot, the name of the site with its small sun. Nothing of it touches a picture. u = a 62nd part of the margin
const CORNER = [['M100 12H12V100', '', '#a97c3c', 2.2], ['M100 18H18V100', '', '#4a3420', 0.8], ['M30.98 18.73L50.98 19.15A33 33 0 0 1 49.72 27.09L30.57 21.32A13 13 0 0 0 30.98 18.73Z', '#a97c3c', '', 0], ['M30.12 22.7L49.01 29.29A33 33 0 0 1 45.36 36.45L28.93 25.04A13 13 0 0 0 30.12 22.7Z', '#c9a465', '', 0], ['M28.07 26.22L44 38.32A33 33 0 0 1 38.32 44L26.22 28.07A13 13 0 0 0 28.07 26.22Z', '#a97c3c', '', 0], ['M25.04 28.93L36.45 45.36A33 33 0 0 1 29.29 49.01L22.7 30.12A13 13 0 0 0 25.04 28.93Z', '#c9a465', '', 0], ['M21.32 30.57L27.09 49.72A33 33 0 0 1 19.15 50.98L18.73 30.98A13 13 0 0 0 21.32 30.57Z', '#a97c3c', '', 0], ['M54.89 20.9L60.87 21.37M54.54 23.79L65.41 25.51M53.98 26.64L59.81 28.04M53.19 29.43L63.65 32.83M52.18 32.16L57.73 34.46M50.97 34.8L60.77 39.79M49.55 37.33L54.66 40.47M47.93 39.75L56.83 46.21M46.14 42.03L50.7 45.93M44.16 44.16L51.94 51.94M42.03 46.14L45.93 50.7M39.75 47.93L46.21 56.83M37.33 49.55L40.47 54.66M34.8 50.97L39.79 60.77M32.16 52.18L34.46 57.73M29.43 53.19L32.83 63.65M26.64 53.98L28.04 59.81M23.79 54.54L25.51 65.41M20.9 54.89L21.37 60.87', '', '#4a3420', 0.8], ['M28 18A10 10 0 0 1 18 28', '', '#4a3420', 1.6], ['M53 18A35 35 0 0 1 18 53', '', '#4a3420', 0.9]];
const STAR = [['M20 3Q20 20 37 20Q20 20 20 37Q20 20 3 20Q20 20 20 3Z', '#a97c3c', '', 0], ['M12 12L28 28M28 12L12 28', '', '#4a3420', 0.8]];
const SUN = [['M27 20A7 7 0 1 1 13 20A7 7 0 1 1 27 20Z', '#a97c3c', '', 0], ['M16.5 14.3V25.7M20 13V27M23.5 14.3V25.7', '', '#f4e2bd', 0.9], ['M30 20L37 20M29.24 23.83L33.4 25.55M27.07 27.07L32.02 32.02M23.83 29.24L25.55 33.4M20 30L20 37M16.17 29.24L14.45 33.4M12.93 27.07L7.98 32.02M10.76 23.83L6.6 25.55M10 20L3 20M10.76 16.17L6.6 14.45M12.93 12.93L7.98 7.98M16.17 10.76L14.45 6.6M20 10L20 3M23.83 10.76L25.55 6.6M27.07 12.93L32.02 7.98M29.24 16.17L33.4 14.45', '', '#a97c3c', 1.5]];
function mount(cx, P, words) {
  const u = P.pad / 62, W = P.w, H = P.h, lay = (l) => { for (const [d, fill, stroke, w] of l) { const p = new Path2D(d); if (fill) { cx.fillStyle = fill; cx.fill(p); } if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = w; cx.stroke(p); } } }, put = (l, x, y, k, fx = 1, fy = 1) => { cx.save(); cx.translate(x, y); cx.scale(k * fx, k * fy); cx.lineCap = 'butt'; cx.lineJoin = 'round'; lay(l); cx.restore(); };
  for (const [at, w, c] of [[12, 2.2, '#a97c3c'], [18, 0.8, '#4a3420']]) { cx.strokeStyle = c; cx.lineWidth = Math.max(w * u, w > 1 ? 1 : 0.6); cx.strokeRect(at * u, at * u, W - 2 * at * u, H - 2 * at * u); } for (const [x, y, fx, fy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) put(CORNER, x, y, u, fx, fy);
  const y = H - P.foot + (P.foot - 18 * u) * 0.5; let fs = Math.max(9, 36 * u); cx.textBaseline = 'middle'; cx.textAlign = 'center'; cx.fillStyle = INK; const font = (n) => (cx.font = `400 ${n}px "Glass Signs","Noto Serif Display",Georgia,serif`); font(fs); let tw = cx.measureText(words[0]).width; const room = W - 2 * 62 * u, brand = room > tw + 330 * u; if (tw > room - 90 * u) { fs *= (room - 90 * u) / tw; font(fs); tw = cx.measureText(words[0]).width; }
  cx.fillText(words[0], W / 2, y); for (const s of [-1, 1]) put(STAR, W / 2 + s * (tw / 2 + 32 * u) - 13 * u, y - 13 * u, 0.65 * u); if (brand) { font(24 * u); cx.textAlign = 'right'; cx.fillStyle = '#6b5a40'; cx.fillText(words[1], W - 62 * u, y); put(SUN, W - 62 * u - cx.measureText(words[1]).width - 32 * u, y - 13 * u, 0.65 * u); }
}
export function mounted(img, day) { // one still picture in the same mount ("Сделать снимок" → "В рамке")
  const w = img.width, h = img.height, pad = Math.round(Math.min(w, h) * 0.105), P = { pad, foot: Math.round(pad * 2.42), w: w + pad * 2 }, c = document.createElement('canvas'); P.h = Math.round(h + pad + P.foot); c.width = P.w; c.height = P.h; const cx = c.getContext('2d'); cx.fillStyle = PAPER; cx.fillRect(0, 0, P.w, P.h); cx.drawImage(img, pad, pad); mount(cx, P, [day, 'Glass']); return c;
}
function paint(cx, P, pics, words) { // pics: [{ el, w, h, flip, name, hue }], el null = no camera
  cx.fillStyle = PAPER; cx.fillRect(0, 0, P.w, P.h); cx.imageSmoothingQuality = 'high';
  pics.forEach((p, i) => {
    const c = P.cells[i], r = Math.max(2, c.h * 0.012); cx.save(); cx.beginPath(); if (cx.roundRect) cx.roundRect(c.x, c.y, c.w, c.h, r); else cx.rect(c.x, c.y, c.w, c.h); cx.clip();
    if (p.el && p.w > 0) { const k = Math.max(c.w / p.w, c.h / p.h), sw = c.w / k, sh = c.h / k, sx = (p.w - sw) / 2, sy = (p.h - sh) * 0.34; if (p.flip) { cx.translate(c.x * 2 + c.w, 0); cx.scale(-1, 1); } try { cx.drawImage(p.el, sx, sy, sw, sh, c.x, c.y, c.w, c.h); } catch { cx.fillStyle = INK; cx.fillRect(c.x, c.y, c.w, c.h); } } // (what is cut off an upright picture is cut mostly at the bottom: heads are at the top)
    else { cx.fillStyle = INK; cx.fillRect(c.x, c.y, c.w, c.h); const g = cx.createRadialGradient(c.x + c.w / 2, c.y + c.h * 0.43, 0, c.x + c.w / 2, c.y + c.h * 0.43, c.h * 0.8); g.addColorStop(0, 'rgba(196,128,56,.36)'); g.addColorStop(1, 'rgba(12,9,6,0)'); cx.fillStyle = g; cx.fillRect(c.x, c.y, c.w, c.h); drawLetter(cx, c.x + c.w / 2, c.y + c.h * 0.43, Math.min(c.w, c.h) * 0.56, p.ini); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `500 ${Math.round(c.h * 0.06)}px Onest,system-ui,sans-serif`; cx.fillStyle = '#cac3b9'; cx.fillText(p.name, c.x + c.w / 2, c.y + c.h * 0.85, c.w * 0.86); }
    cx.restore();
  });
  mount(cx, P, words);
}

export function createPhoto(x) { // x: what the page lends, see photoLoad in app.js
  const { t, esc, live, toast } = x; const G = { st: '', q: 0, ids: [], no: [], ok: [], in: [], old: [], got: new Map(), blob: null, url: '', prev: null, end: 0, said: 0, tick: 0 };
  const el = document.createElement('dialog'); el.className = 'gp'; el.id = 'gp'; el.setAttribute('aria-labelledby', 'gpT');
  el.innerHTML = '<div class="gp-stage" id="gpStage"><canvas id="gpCv" aria-hidden="true"></canvas><img id="gpImg" alt="" hidden></div><div class="gp-bar"><div class="gp-cam" aria-hidden="true">' + cover('photo') + '</div><b class="gp-n" id="gpN" aria-hidden="true"></b><div class="gp-w"><h2 class="title-serif" id="gpT" tabindex="-1"></h2><p id="gpP"></p><p class="gp-s" id="gpS"></p></div><div class="gp-b" id="gpB"></div></div>'; document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), cv = $('#gpCv'), cx = cv.getContext('2d'), mine = () => G.by === x.me(), date = () => new Date().toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  const picOf = (id) => { const tl = x.tile(id), v = tl?.video, off = !v || !v.videoWidth || tl.el.classList.contains('cam-off'); return { id, el: off ? null : v, w: off ? 0 : v.videoWidth, h: off ? 0 : v.videoHeight, name: x.name(id), ini: x.initial(x.name(id)), hue: x.hue(id) }; };
  const btn = (a, k, cls) => `<button type="button" class="btn lg ${cls}" data-g="${a}">${esc(t(k))}</button>`;
  const whoIn = () => (G.st === 'ask' ? G.ids.filter((id) => !G.no.includes(id)) : G.in), left = () => Math.max(0, G.end - performance.now());

  function fit(pics, box) { // rows as tall as the picture may be on the screen
    let lo = 20, hi = 2000; const src = pics.map((p) => (p.el ? p.w / p.h : 0)); for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2, P = plan(src, m); if (P.w <= box[0] && P.h <= box[1]) lo = m; else hi = m; } return plan(src, lo);
  }
  function frame() { // the picture as it is going to be, live
    if (G.st !== 'ask') return; const ids = whoIn(), pics = ids.map(picOf); for (const p of pics) if (p.id === x.me()) p.flip = x.mirror(); const s = $('#gpStage'), d = Math.min(2, window.devicePixelRatio || 1); if (!pics.length || s.clientWidth < 40) return;
    const P = fit(pics, [s.clientWidth * d, s.clientHeight * d]); if (cv.width !== P.w || cv.height !== P.h) { cv.width = P.w; cv.height = P.h; cv.style.width = P.w / d + 'px'; cv.style.height = P.h / d + 'px'; } paint(cx, P, pics, [date(), 'Glass']);
  }
  function second() { // the words and the sounds of the countdown
    if (G.st !== 'ask') return; if (performance.now() - G.end > 5000) return shut(); /* (the moment itself was missed: the line was down) */ const ms = left(), n = Math.ceil(ms / 1000), big = $('#gpN'), s = $('#gpS'); if (n === G.said) return; G.said = n;
    if (n <= 3 && n > 0) { if (big.textContent !== String(n)) { big.textContent = String(n); if (!x.still()) big.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' }); x.tone(660, 0, 0.5, 0.07); live(t(['', 'gpOne', 'gpTwo', 'gpThree'][n])); } } else big.textContent = '';
    const yes = G.ids.filter((id) => !G.no.includes(id)); s.textContent = t('gpIn', { n: Math.max(1, n) }) + (yes.length > 1 ? ' · ' + t('gpReady', { n: G.ok.length, m: yes.length }) : '');
  }
  function bar() {
    const b = $('#gpB'), me = x.me(), out = G.no.includes(me); el.dataset.st = G.st; let h = '';
    if (G.st === 'ask') {
      $('#gpT').textContent = t('gpT'); $('#gpP').textContent = out ? t('gpOut') : mine() ? (G.old.length ? t('gpOld', { l: G.old.map(x.name).join(', ') }) : t('gpMine')) : t('gpCall', { name: x.name(G.by) }); G.said = 0; second();
      h = mine() ? btn('stop', 'gpStop', 'ghost') : out ? btn('yes', 'gpBack', 'ghost') : btn('no', 'gpNo', 'ghost') + (G.ok.includes(me) ? `<span class="gp-wait">${x.svg('check', 'ic-m')}${esc(t('gpWait'))}</span>` : btn('ok', 'gpOk', 'primary'));
    } else if (G.st === 'take') { $('#gpT').textContent = t('gpTake'); $('#gpP').textContent = ''; $('#gpS').textContent = ''; } else {
      $('#gpT').textContent = t(G.shown ? 'gpPrev' : 'gpDone'); $('#gpP').textContent = t(x.ios ? 'gpDoneTouch' : 'gpDoneP'); $('#gpS').textContent = ''; h = btn('drop', 'gpDrop', 'ghost') + btn('save', 'gpSave', 'primary') + (mine() && !G.shown ? `<button type="button" class="textbtn" data-g="again">${esc(t('gpAgain'))}</button>` : '');
    }
    if (b._h !== h) { const f = b.contains(document.activeElement); b.innerHTML = b._h = h; if (f) (b.querySelector('button') || $('#gpT')).focus({ preventScroll: true }); }
  }
  function openIt() { if (!el.open) { x.before(); el.showModal(); $('#gpT').focus({ preventScroll: true }); } }
  function stop() { clearInterval(G.tick); G.tick = 0; clearTimeout(G.late); $('#gpN').textContent = ''; }
  function shut() { stop(); if (G.url) URL.revokeObjectURL(G.url); G.url = ''; G.blob = null; G.st = ''; G.shown = false; for (const g of G.got.values()) g.bmp?.close?.(); G.got.clear(); const p = G.prev; G.prev = null; $('#gpImg').hidden = true; $('#gpImg').removeAttribute('src'); cv.hidden = false; if (p) { G.shown = true; return result(p); } if (el.open) el.close(); }

  function still() { const s = $('#gpStage'), d = Math.min(2, window.devicePixelRatio || 1); if (G.st !== 'take' || !G.pics?.length || s.clientWidth < 40) return; const P = fit(G.pics, [s.clientWidth * d, s.clientHeight * d]); cv.width = P.w; cv.height = P.h; cv.style.width = P.w / d + 'px'; cv.style.height = P.h / d + 'px'; paint(cx, P, G.pics, [date(), 'Glass']); } // what is on the screen while the stills travel
  async function shoot() { // NOW
    stop(); G.st = 'take'; const me = x.me(), pics = G.in.map(picOf); G.seen = new Map();
    for (const p of pics) if (p.el) { const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; try { c.getContext('2d').drawImage(p.el, 0, 0); p.el = c; } catch { p.el = null; } G.seen.set(p.id, p); } else G.seen.set(p.id, p); // everybody as this page sees them this very moment: what is shown if somebody's own still does not arrive
    x.tone(1320, 0, 0.12, 0.06); x.tone(880, 0.07, 0.16, 0.05); if (!x.still()) $('#gpStage').animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    G.pics = pics; still(); bar();
    const q = G.q; G.late = setTimeout(() => { if (G.q === q && G.st === 'take') finish(); }, WAIT); if (G.in.includes(me)) { const p = G.seen.get(me); if (p?.el) { const c = scaled(p); G.got.set(me, { done: true, el: c, w: c.width, h: c.height }); give(c, q); } else { G.got.set(me, { done: true, el: null }); x.send({ a: 'e', q }); } } all();
  }
  function scaled(p) { // my own still: sharp enough for its place on the paper, and the same one here as at the others
    const side = G.in.length <= 2 ? 1920 : G.in.length <= 4 ? 1600 : 1280, k = Math.min(1, side / Math.max(p.w, p.h)); let c = p.el; if (k < 1) { c = document.createElement('canvas'); c.width = Math.round(p.w * k); c.height = Math.round(p.h * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(p.el, 0, 0, c.width, c.height); } return c;
  }
  async function give(c, q) { // to the others
    let b = null; for (const ql of [0.9, 0.82, 0.7, 0.55]) { b = await new Promise((r) => c.toBlob(r, 'image/jpeg', ql)); if (b && b.size <= PIECE * 39) break; } if (!b || b.size > PIECE * 40) return x.send({ a: 'e', q }); G.sent = b.size;
    const u = new Uint8Array(await b.arrayBuffer()), n = Math.ceil(u.length / PIECE); for (let i = 0; i < n; i++) { for (let w = 0; x.backlog() > 120000 && w < 60; w++) await new Promise((r) => setTimeout(r, 50)); if (G.q !== q) return; const s = u.subarray(i * PIECE, (i + 1) * PIECE); let bin = ''; for (let j = 0; j < s.length; j += 6000) bin += String.fromCharCode(...s.subarray(j, j + 6000)); x.send({ a: 'f', q, i, n, d: btoa(bin) }); await new Promise((r) => setTimeout(r, 28)); } // (gently: the call itself goes over the same line)
  }
  async function piece(m) {
    if (m.q !== G.q || G.st !== 'take' || !G.in.includes(m.from) || m.from === x.me()) return; if (m.a === 'e') { G.got.set(m.from, { done: true, el: null }); return all(); }
    let g = G.got.get(m.from); if (!g) G.got.set(m.from, (g = { parts: [], n: m.n })); if (g.done || m.i !== g.parts.length) return; try { g.parts.push(Uint8Array.from(atob(m.d), (c) => c.charCodeAt(0))); } catch { return; } if (g.parts.length < g.n) return; const q = G.q, blob = new Blob(g.parts, { type: 'image/jpeg' }); g.parts = []; g.n = 0;
    try { const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); URL.revokeObjectURL(img.src); if (!img.naturalWidth || img.naturalWidth > 4096 || img.naturalHeight > 4096) throw new Error('size'); if (G.q !== q) return; Object.assign(g, { el: img, w: img.naturalWidth, h: img.naturalHeight }); } catch { g.bad = true; } g.done = true; all(); // (a still that cannot be read: the picture of the call takes its place)
  }
  function all() { if (G.st === 'take' && G.in.every((id) => G.got.get(id)?.done)) finish(); }
  async function finish() {
    clearTimeout(G.late); if (G.busy) return; G.busy = true; const q = G.q; G.used = [];
    try {
      const pics = G.in.map((id) => { const own = G.got.get(id), seen = G.seen.get(id) || picOf(id), sharp = own?.done && !own.bad && own.el; G.used.push(sharp ? 'own' : seen.el ? 'seen' : 'none'); return sharp ? { ...seen, el: own.el, w: own.w, h: own.h } : seen; }), src = pics.map((p) => (p.el ? p.w / p.h : 0));
      const hs = pics.filter((p) => p.el).map((p) => (p.w >= p.h ? p.h : p.w / 0.76)).sort((a, b) => a - b); let rh = Math.max(480, Math.min(1440, hs[Math.floor(hs.length / 2)] || 720)), P = plan(src, rh); const k = Math.min(1, 3400 / Math.max(P.w, P.h), Math.sqrt(9.5e6 / (P.w * P.h))); if (k < 1) P = plan(src, rh * k);
      try { await Promise.all([document.fonts.load('400 40px "Noto Serif Display"', date() + 'Glass'), document.fonts.load('500 20px Onest', 'Аа')]); } catch { /* the fallback serif */ }
      const c = document.createElement('canvas'); c.width = P.w; c.height = P.h; paint(c.getContext('2d'), P, pics, [date(), 'Glass']); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)); if (!b) throw new Error('blob'); if (G.q !== q || G.st !== 'take') return; result({ blob: b, w: P.w, h: P.h, alt: t('gpAlt', { l: G.in.map(x.name).join(', '), d: date() }) });
    } catch (e) { console.warn('photo', e); if (G.q === q) { shut(); toast({ kind: 'err', icon: 'alert', text: t('gpFail'), dwell: 4000 }); } } finally { G.busy = false; }
  }
  function result(r) { G.st = 'done'; G.res = r; G.blob = r.blob; G.url = URL.createObjectURL(r.blob); const i = $('#gpImg'); i.width = r.w; i.height = r.h; i.alt = r.alt; i.src = G.url; i.hidden = false; cv.hidden = true; for (const g of G.got.values()) { g.el = null; } G.seen = G.pics = null; bar(); live(t('gpDone')); } // (an ordinary picture: a long press on a phone offers to save it too)

  function onMsg(m) {
    if (m.a === 'ask') {
      if (m.q !== G.q || G.st !== 'ask') { if (G.st === 'done' && G.blob) { const r = G.res; G.prev = null; shut(); G.prev = r; } else if (G.st) { G.prev = null; shut(); } G.shown = false; G.q = m.q; G.st = 'ask'; G.said = 0; cv.hidden = false; $('#gpImg').hidden = true; x.tone(523, 0, 0.5, 0.05); x.tone(784, 0.14, 0.6, 0.05); if (m.by !== x.me()) live(t('gpCall', { name: x.name(m.by) })); G.tick = setInterval(() => { second(); frame(); }, 90); }
      Object.assign(G, { by: m.by, ids: m.ids, no: m.no, ok: m.ok, old: m.old || [], end: performance.now() + m.rem }); openIt(); bar(); frame(); return;
    }
    if (m.a === 'go') { if (m.q !== G.q) return; const me = x.me(); if (G.st === 'take') { const g = G.got.get(me); if (g) { if (g.el) give(g.el, G.q); else x.send({ a: 'e', q: G.q }); } return; } /* (said again after a break in the line: my still never got there) */ if (G.st !== 'ask') return; G.in = G.no.includes(me) ? m.in.filter((id) => id !== me) : m.in; /* ("Без меня" was pressed a moment before: no still of mine is taken) */ G.got.clear(); if (!el.open) openIt(); shoot(); return; }
    if (m.a === 'f' || m.a === 'e') { piece(m); return; }
    if (m.a === 'x') { if (m.q !== G.q || G.st !== 'take') return; G.in = G.in.filter((id) => id !== m.from); G.pics = G.pics?.filter((p) => p.id !== m.from); G.got.delete(m.from); still(); all(); return; }
    if (m.a === 'off') { if (m.snap) { if (G.st === 'ask') shut(); return; } if ((G.st === 'ask' || G.st === 'take') && m.q === G.q) { const by = G.by; shut(); if (!(m.why === 'stop' && by === x.me())) toast({ icon: 'snap', text: t(m.why === 'stop' ? 'gpOffStop' : m.why === 'lesson' ? 'gpOffLesson' : 'gpOffNone', { name: x.name(by) }), dwell: 4000 }); return; } if (!m.q) { const say = t({ lesson: 'gpOffLesson', few: 'gpOffFew', old: 'gpOldT', busy: 'gpOffBusy', fast: 'gpOffFast' }[m.why] || 'gpOffNone'); if (el.open) { $('#gpP').textContent = say; live(say); } else toast({ icon: 'snap', text: say, dwell: 5000 }); } } // (while the last photo is on the screen the answer stands on it: a notice would be under it)
  }
  el.addEventListener('click', async (e) => {
    const a = e.target.closest?.('[data-g]')?.dataset.g; if (!a) return; if (a === 'no' || a === 'yes' || a === 'ok' || a === 'stop') { const me = x.me(); if (a === 'no') { G.no = [...G.no, me]; G.ok = G.ok.filter((id) => id !== me); } if (a === 'yes') G.no = G.no.filter((id) => id !== me); if (a === 'ok') G.ok = [...G.ok, me]; x.send({ a, q: G.q }); if (a === 'stop') shut(); else { bar(); frame(); } return; } // (what was pressed is seen at once; the server's answer follows)
    if (a === 'drop') return shut(); if (a === 'again') { G.prev = null; const r = G.res; x.send({ a: 'start' }); void r; return; }
    if (a === 'save' && G.blob && !G.saving) { G.saving = true; const b = G.blob; let r; try { r = await x.save(b, `glass-${x.stamp()}.jpg`); } finally { G.saving = false; } if (r !== 'kept' && G.blob === b) shut(); } // ('kept': the share sheet was closed without choosing anything: the picture stays)
  });
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (G.st === 'done') shut(); else if (G.st === 'ask') el.querySelector('[data-g="stop"],[data-g="no"]')?.click(); }); el.addEventListener('keydown', (e) => e.stopPropagation()); // (the keys of the call do nothing here)
  addEventListener('resize', () => { frame(); still(); });
  return { onMsg, start: () => x.send({ a: 'start' }), leave: () => { G.prev = null; shut(); G.prev = null; if (el.open) el.close(); }, G, words: () => { if (G.st) bar(); } };
}
