// The drawn pictures (public/art/v1): which medallion stands for which stored emoji, which sticker for which reaction, and the few lines of markup they need. No picture is loaded from here: each one arrives when it is shown.
// What is stored and sent stays an emoji (gc-people, gc-rooms, the server's calls file, reactions), so an older tab understands everything; it is only never drawn as one. A file under /art/v1 never changes: a new drawing gets a new folder.
export const ART = '/art/v1/', ART2 = '/art/v2/';
const list = (s) => s.trim().split(/\s*\n\s*/).map((l) => l.split('|')); // file | emoji | Russian | English
const M = list(`sun|🙂|Улыбающееся солнце|Smiling sun
woman|👩|Девушка|Young woman
man|👨|Молодой мужчина|Young man
grandma|👵|Бабушка в очках|Grandmother in glasses
grandpa|👴|Дедушка в кепке|Grandfather in a cap
girl|👧|Девочка с косичками|Girl with braids
boy|👦|Мальчик|Boy
teacher|👩‍🏫|Учительница|Teacher
teen|🎧|Подросток в наушниках|Teenager with headphones
baby|👶|Малыш|Baby
cat|🐱|Рыжий кот|Ginger cat
dog|🐶|Собака|Dog
fox|🦊|Лиса|Fox
heart|❤️|Сердце|Heart
blossom|🌸|Цветок сакуры|Cherry blossom
star|⭐|Звезда|Star
moon|🌙|Спящий месяц|Sleeping moon
clover|🍀|Четырёхлистный клевер|Four-leaf clover
notes|🎵|Ноты|Musical notes
books|📚|Стопка книг|Stack of books
palette|🎨|Палитра с кистью|Palette and brush
game|🎮|Игровой джойстик|Game controller
ball|⚽|Футбольный мяч|Football
plane|✈️|Самолёт|Aeroplane
house|🏡|Дом с горящими окнами|House with lit windows
cap|🎓|Шапочка выпускника|Graduation cap
briefcase|💼|Портфель|Briefcase`);
const R = list(`heart|❤️|Сердце|Heart
laugh|😂|Смех до слёз|Tears of joy
clap|👏|Аплодисменты|Applause
fire|🔥|Огонь|Fire
party|🎉|Хлопушка|Party popper
thumb|👍|Палец вверх|Thumbs up
wow|😮|Удивление|Wow
sad|😢|Грусть|Sad
thanks|🙏|Спасибо|Thank you
love|😍|Влюблённость|In love
think|🤔|Задумчивость|Thinking
smile|😊|Улыбка|Smile
nervous|😅|Неловкий смех|Nervous laugh
hands|🙌|Поднятые ладони|Raised hands
rosette|💯|Награда|Award
check|✅|Да|Yes
eyes|👀|Смотрю|Looking
cool|😎|Круто|Cool
celebrate|🥳|Праздник|Celebration
shake|🤝|Рукопожатие|Handshake
cry|😭|Плач|Crying
angry|😡|Злость|Angry
strong|💪|Сила|Strong
hug|🤗|Объятие|Hug
wink|😉|Подмигивание|Wink
star|⭐|Звезда|Star
cross|❌|Нет|No`);
const key = (e) => String(e || '').trim().replace(/[\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, ''), index = (l) => new Map(l.map((x) => [key(x[1]), x])), MI = index(M), RI = index(R), name = (x) => (document.documentElement.lang === 'en' ? x[3] : x[2]);
const same = { '👩‍🎓': 'cap', '👨‍🎓': 'cap', '🏠': 'house', '♥': 'heart', '🐈': 'cat', '🐕': 'dog', '🌞': 'sun', '☀': 'sun', '👨‍🏫': 'teacher', '🌟': 'star' };
export const MED = { // the two pickers: everything that was ever offered is still there
  people: M.slice(0, 24).map((x) => x[1]),
  rooms: ['house', 'heart', 'grandma', 'grandpa', 'baby', 'cap', 'teacher', 'books', 'briefcase', 'palette', 'notes', 'game', 'ball', 'clover', 'star', 'moon', 'sun', 'blossom', 'plane', 'cat', 'dog', 'fox', 'woman'].map((f) => M.find((x) => x[0] === f)[1]),
};
export const medFile = (e, or = 'sun') => MI.get(key(e))?.[0] || same[key(e)] || or;
export const medName = (e) => name(MI.get(key(e)) || M[0]);
// a medallion: `px` is its size on the page; the large picture only from 60 px up. `photo`: the person's own photo (a data: address kept on this device)
export function med(e, px, { photo = '', or, lazy, cls = '' } = {}) {
  const src = photo && /^data:image\/(webp|jpeg|png);base64,[\w+/=]+$/.test(photo) ? photo : `${ART}m/${px > 60 ? '' : 's/'}${medFile(e, or)}.webp`;
  return `<span class="med${src === photo ? ' is-photo' : ''}${cls ? ' ' + cls : ''}"${px ? ` style="--m:${px / 16}rem"` : ''} aria-hidden="true"><img src="${src}" alt="" draggable="false" decoding="async"${lazy ? ' loading="lazy"' : ''}></span>`;
}
export const hasStk = (e) => RI.has(key(e)), stkName = (e) => { const x = RI.get(key(e)); return x ? name(x) : String(e); }, stkSrc = (e) => { const x = RI.get(key(e)); return x ? `${ART}r/${x[0]}.webp` : ''; };
export const stk = (e, cls = '', lazy = false) => (hasStk(e) ? `<img class="stk${cls ? ' ' + cls : ''}" src="${stkSrc(e)}" alt="" width="128" height="128" draggable="false" decoding="async"${lazy ? ' loading="lazy"' : ''}>` : ''); // (a reaction nobody drew, from a page of another version: the caller shows its text)
// a scene or a cover; `two` = the browser may take the large one (a laptop, a tablet). Always decorative: the words next to it say everything
export const scene = (n, cls = '', two = false, w = 720, h = 720, A = ART) => { const s = (x) => (two ? `${A}${n}.${x} ${w}w, ${A}${n}-2.${x} ${w === 640 ? 1280 : 1200}w` : `${A}${n}.${x}`), z = two ? ' sizes="(min-width:700px) and (min-height:481px) 460px, 300px"' : '';
  return `<picture class="scene${cls ? ' ' + cls : ''}" aria-hidden="true"><source type="image/avif" srcset="${s('avif')}"${z}><img src="${A}${n}.webp"${two ? ` srcset="${s('webp')}"${z}` : ''} width="${w}" height="${h}" alt="" draggable="false" decoding="async"></picture>`; };
// the second set (/art/v2/s): the torn wire, the curtain, the cup, the dove, the key, the lens, the cat in the film, the hourglass
export const scene2 = (n, cls = '', two = false) => (n === 'blocked' || n === 'reel' ? scene('s/' + n, cls, two, 640, 480, ART2) : scene('s/' + n, cls, two, 720, 720, ART2));
export const cover = (n, cls = '') => scene('c/' + n, 'cover ' + cls, false, 640, 480);
// a face in the laurel ring, for the call screens
export const ringed = (e, photo) => `<div class="wreath" aria-hidden="true">${med(e, 0, { photo, cls: 'wreath-face' }).replace('/m/s/', '/m/')}<picture class="wreath-ring"><source type="image/avif" srcset="${ART}ring.avif"><img src="${ART}ring.webp" width="720" height="720" alt="" draggable="false" decoding="async"></picture></div>`;
// ---- the missing face: a letter in an engraved medallion, wherever a picture of a person is not there (a tile, the lobby, the mini window, a toast; on a canvas for the recording and the photo). One drawing for all of them, made of numbers: no file is fetched. The box is 200 x 200
const N = (v) => +v.toFixed(1), PT = (a, r) => `${N(100 + Math.cos(a) * r)} ${N(100 + Math.sin(a) * r)}`, D = Math.PI / 180, times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const RAYS = times(72, (i) => { const a = i * 5 * D, r = [98, 82, 89, 80, 94, 82, 89, 80][i % 8], w = 0.021; return `M${PT(a - w, 69)}L${PT(a, r)}L${PT(a + w, 69)}Z`; }), CUTS = [0, 1, 2, 3, 4].map((i) => { const r = 52 - i * 4.5, w = (62 - i * 9) * D; return `M${PT(Math.PI / 2 + w, r)}A${r} ${r} 0 0 0 ${PT(Math.PI / 2 - w, r)}`; }).join('');
const leaf = (a, r, tilt, l, w) => { const x = 100 + Math.cos(a) * r, y = 100 + Math.sin(a) * r, q = (u, v) => `${N(x + Math.cos(tilt) * u - Math.sin(tilt) * v)} ${N(y + Math.sin(tilt) * u + Math.cos(tilt) * v)}`; return `M${q(0, 0)}Q${q(l * 0.4, w)} ${q(l, 0)}Q${q(l * 0.4, -w)} ${q(0, 0)}Z`; };
const sprig = (s, odd) => times(11, (i) => { const a = (90 - s * (10 + i * 8)) * D, up = a - (s * Math.PI) / 2, l = 30 - i * 1.1; return ((i >> 1) + i) % 2 === +odd ? leaf(a, 100, up + s * (i % 2 ? 0.72 : -0.72), l, 9.5 - i * 0.25) : ''; }), LEAF = [0, 1].map((o) => sprig(1, o) + sprig(-1, o)), STEM = [1, -1].map((s) => `M${PT((90 + s * 5) * D, 104)}A100 100 0 0 ${s > 0 ? 0 : 1} ${PT((90 - s * 98) * D, 100)}`).join('');
const GOLD = [[0, '#f0d49a'], [0.45, '#b98238'], [1, '#e3b768']], DISC = [[0, '#4a3018'], [0.6, '#20150c'], [1, '#110b07']];
export const MEDAL_DEFS = () => `<defs><linearGradient id="dmg" gradientUnits="userSpaceOnUse" x1="40" y1="20" x2="160" y2="180">${GOLD.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient><radialGradient id="dmd" gradientUnits="userSpaceOnUse" cx="100" cy="62" r="94">${DISC.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient></defs>
<symbol id="dm-r" viewBox="0 0 200 200"><path d="${RAYS}" fill="#d0a055"/></symbol>
<symbol id="dm-f" viewBox="0 0 200 200"><circle cx="100" cy="100" r="64" fill="url(#dmd)" stroke="url(#dmg)" stroke-width="4"/><circle cx="100" cy="100" r="58" fill="none" stroke="#b98238" stroke-width="1"/><path d="${CUTS}" fill="none" stroke="#b98238" stroke-opacity=".34" stroke-width=".8"/></symbol>
<symbol id="dm-l" viewBox="-30 -30 260 260"><path d="${STEM}" fill="none" stroke="#8f6429" stroke-width="1.4"/><path d="${LEAF[0]}" fill="#c99a50"/><path d="${LEAF[1]}" fill="#a65a35"/></symbol>`;
export const letterMed = (l = '', cls = '') => `<span class="monogram${cls ? ' ' + cls : ''}" aria-hidden="true"><svg class="dm-r"><use href="#dm-r"/></svg><svg class="dm-l"><use href="#dm-l"/></svg><svg class="dm-f"><use href="#dm-f"/></svg><span>${String(l).replace(/[<&>]/g, '')}</span></span>`;
let P2 = null; export function drawLetter(cx, x, y, size, letter) { // the same on a canvas: the recording, the group photo
  P2 ||= { r: new Path2D(RAYS), c: new Path2D(CUTS), s: new Path2D(STEM), l: LEAF.map((d) => new Path2D(d)) }; const g = (o, l) => { for (const [k, c] of l) o.addColorStop(k, c); return o; }, k = size / 200, line = (p, c, w) => { cx.strokeStyle = c; cx.lineWidth = w; cx.stroke(p); }, ring = (r) => { const p = new Path2D(); p.arc(100, 100, r, 0, 7); return p; };
  cx.save(); cx.translate(x - size / 2, y - size / 2); cx.scale(k, k); cx.lineCap = 'round'; if (size >= 170) { line(P2.s, '#8f6429', 1.4); cx.fillStyle = '#c99a50'; cx.fill(P2.l[0]); cx.fillStyle = '#a65a35'; cx.fill(P2.l[1]); } cx.fillStyle = '#d0a055'; cx.fill(P2.r);
  cx.fillStyle = g(cx.createRadialGradient(100, 62, 0, 100, 62, 94), DISC); cx.fill(ring(64)); line(ring(64), g(cx.createLinearGradient(40, 20, 160, 180), GOLD), 4); line(ring(58), '#b98238', 1); line(P2.c, 'rgba(185,130,56,.34)', 0.8);
  cx.fillStyle = '#f1ebde'; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.font = '400 66px "Noto Serif Display",Georgia,serif'; cx.fillText(letter, 100, 123.5); cx.restore();
}
// ---- "Своё фото": small round pictures of people and rooms, on this device only ('gc-photos': key -> data: address; a key is 'p:' + a person's id or 'r:' + a room's code)
export function photos() { try { const o = JSON.parse(localStorage.getItem('gc-photos') || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
export function setPhoto(k, url) { const o = photos(); if (url) o[k] = url; else delete o[k]; try { localStorage.setItem('gc-photos', JSON.stringify(o)); return !url || localStorage.getItem('gc-photos').includes(url.slice(-40)); } catch { return false; } }
// the picture chooser of the device. Called in the tap itself, before anything is loaded: iOS opens it only then (a module that is still on its way used up the tap, so the first press did nothing)
let pickTry = 0; export const loadPick = () => import('./photopick.js?v=1' + (pickTry ? '&r=' + pickTry : '')).catch(() => { pickTry++; return null; }); // (some browsers remember a failed address for good: the next try asks under another one)
export function chooseFile() { document.getElementById('photoFile')?.remove(); return new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.id = 'photoFile'; i.className = 'sr'; i.tabIndex = -1; i.setAttribute('aria-hidden', 'true'); document.body.append(i); const end = (f) => { i.remove(); ok(f || null); }; i.onchange = () => end(i.files[0]); i.oncancel = () => end(null); i.click(); }); }
