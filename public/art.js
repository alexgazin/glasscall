// The drawn pictures (public/art/v1): which medallion stands for which stored emoji, which sticker for which reaction, and the few lines of markup they need. No picture is loaded from here: each one arrives when it is shown.
// What is stored and sent stays an emoji (gc-people, gc-rooms, the server's calls file, reactions), so an older tab understands everything; it is only never drawn as one. A file under /art/v1 never changes: a new drawing gets a new folder.
export const ART = '/art/v1/';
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
export const scene = (n, cls = '', two = false, w = 720, h = 720) => { const s = (x) => (two ? `${ART}${n}.${x} 720w, ${ART}${n}-2.${x} 1200w` : `${ART}${n}.${x}`), z = two ? ' sizes="(min-width:700px) and (min-height:481px) 460px, 300px"' : '';
  return `<picture class="scene${cls ? ' ' + cls : ''}" aria-hidden="true"><source type="image/avif" srcset="${s('avif')}"${z}><img src="${ART}${n}.webp"${two ? ` srcset="${s('webp')}"${z}` : ''} width="${w}" height="${h}" alt="" draggable="false" decoding="async"></picture>`; };
export const cover = (n, cls = '') => scene('c/' + n, 'cover ' + cls, false, 640, 480);
// a face in the laurel ring, for the call screens
export const ringed = (e, photo) => `<div class="wreath" aria-hidden="true">${med(e, 0, { photo, cls: 'wreath-face' }).replace('/m/s/', '/m/')}<picture class="wreath-ring"><source type="image/avif" srcset="${ART}ring.avif"><img src="${ART}ring.webp" width="720" height="720" alt="" draggable="false" decoding="async"></picture></div>`;
// ---- "Своё фото": small round pictures of people and rooms, on this device only ('gc-photos': key -> data: address; a key is 'p:' + a person's id or 'r:' + a room's code)
export function photos() { try { const o = JSON.parse(localStorage.getItem('gc-photos') || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
export function setPhoto(k, url) { const o = photos(); if (url) o[k] = url; else delete o[k]; try { localStorage.setItem('gc-photos', JSON.stringify(o)); return !url || localStorage.getItem('gc-photos').includes(url.slice(-40)); } catch { return false; } }
