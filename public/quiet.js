// Small things that are needed now and then: the four words of a direct connection, a person's local time in words, the chat as a text, confetti for a birthday. Loaded by the first of them.
import { genitive } from './names.js?v=1';
export const STR = {
  ru: {
    sasL: 'Код связи', sasP: 'Назовите друг другу эти четыре слова. Если у~обоих они одинаковые, между вами никто не~подключился.',
    tzAt: 'У~{gen} сейчас {time}', tzAtX: '{name}: сейчас {time}', tzNext: ', уже завтра', tzPrev: ', ещё вчера',
    chHead: 'Чат в~Glass, {date}', chImg: '[картинка]', chFile: '[файл: {name}]', chRe: '(ответ: {name})', chEd: '(изменено)', chNo: 'В~чате ничего не~осталось.',
  },
  en: {
    sasL: 'Safety code', sasP: 'Read these four words to each other. If they are the same for both, nobody has stepped in between you.',
    tzAt: '{gen}: it is {time} there', tzAtX: '{name}: it is {time} there', tzNext: ', already tomorrow', tzPrev: ', still yesterday',
    chHead: 'Chat in Glass, {date}', chImg: '[picture]', chFile: '[file: {name}]', chRe: '(reply to {name})', chEd: '(edited)', chNo: 'Nothing is left in the chat.',
  },
};
// ---- four words from the fingerprints of both ends of the encrypted connection. Whoever sat in the middle would have fingerprints of their own, and the two people would read different words. 256 words, so 32 bits;
// each guess costs a slow hash (PBKDF2), so matching words cannot be tried out while a call is being set up. The first version of this showed 256 emoji: every word NAMES the emoji that had its place, in the same order,
// so somebody whose tab still shows the four pictures reads out the same thing. Nothing may be moved or inserted here.
const RU_W = 'собака кошка мышь хомяк заяц лиса медведь панда коала тигр лев корова свинья лягушка обезьяна курица пингвин птица цыплёнок утка орёл сова нетопырь волк кабан лошадь единорог пчела гусеница бабочка улитка жук муравей паук скорпион черепаха змея ящерица осьминог кальмар креветка краб ёрш рыба дельфин кит акула крокодил леопард зебра горилла слон носорог верблюд жираф буйвол скакун овца козёл олень петух индюк кролик белка ёж кактус ёлка сосна пальма росток клевер клён гриб тюльпан роза подсолнух ромашка месяц звезда молния огонь радуга солнце облако снежинка снеговик капля волна антоновка яблоко груша апельсин лимон банан арбуз виноград клубника вишня персик ананас кокос киви помидор баклажан авокадо брокколи морковь кукуруза картошка круассан хлеб сыр яйцо блины ножка бургер фри пицца бутерброд тако спагетти суши мороженое пончик печенье торт пирожное шоколад конфета леденец мёд молоко кофе чай бокал футбол баскетбол регби бейсбол теннис волейбол бильярд ракетка бадминтон бокс гольф лук удочка лыжи санки кубок медаль цирк палитра кино микрофон наушники пианино барабан саксофон труба гитара скрипка кубик мишень боулинг джойстик пазл машина такси автобус болид полиция скорая пожарная трактор велосипед мопед паровоз самолёт ракета тарелка вертолёт парусник корабль якорь светофор статуя идол замок колесо фонтан дом палатка вулкан часы телефон ноутбук принтер фотоаппарат телевизор радио будильник песок батарейка лампочка фонарик свеча алмаз гайка молоток винт шестерня магнит бомба нож щит телескоп микроскоп таблетка градусник метла ключ дверь диван кровать подарок шарик бант хлопушка письмо коробка кнопка скрепка ножницы линейка книги лупа засов корона цилиндр очки зонт кроссовок ботинок сапог перчатки шарф платье галстук сумка кольцо ложка вилка ваза компас'.split(' ');
const EN_W = 'dog cat mouse hamster hare fox bear panda koala tiger lion cow pig frog monkey hen penguin bird chick duck eagle owl bat wolf boar horse unicorn bee caterpillar butterfly snail beetle ant spider scorpion turtle snake lizard octopus squid shrimp crab pufferfish fish dolphin whale shark crocodile leopard zebra gorilla elephant rhino camel giraffe buffalo racehorse sheep goat deer rooster turkey rabbit squirrel hedgehog cactus christmas-tree pine palm seedling clover maple mushroom tulip rose sunflower daisy moon star lightning fire rainbow sun cloud snowflake snowman drop wave green-apple apple pear orange lemon banana watermelon grapes strawberry cherry peach pineapple coconut kiwi tomato eggplant avocado broccoli carrot corn potato croissant bread cheese egg pancakes drumstick burger fries pizza sandwich taco spaghetti sushi ice-cream doughnut cookie cake pastry chocolate candy lollipop honey milk coffee tea wineglass soccer basketball rugby baseball tennis volleyball billiards ping-pong badminton boxing golf bow fishing-rod skis sled trophy medal circus palette cinema microphone headphones piano drum saxophone trumpet guitar violin dice target bowling gamepad puzzle car taxi bus racing-car police ambulance fire-engine tractor bicycle scooter locomotive airplane rocket saucer helicopter sailboat ship anchor traffic-light statue moai castle ferris-wheel fountain house tent volcano watch phone laptop printer camera television radio alarm-clock hourglass battery light-bulb flashlight candle diamond wrench hammer bolt gear magnet bomb knife shield telescope microscope pill thermometer broom key door sofa bed gift balloon ribbon confetti letter box pushpin paperclip scissors ruler books magnifier padlock crown top-hat glasses umbrella sneaker shoe boot gloves scarf dress tie handbag ring spoon fork vase compass'.split(' ').map((w) => w.replace('-', ' '));
export const signs = () => ({ ru: RU_W, en: EN_W });
const print = (sdp) => { const m = /^a=fingerprint:(\S+) ([0-9A-Fa-f:]+)/m.exec(sdp || ''); return m ? m[1].toLowerCase() + ' ' + m[2].toUpperCase() : ''; };
export const pairKey = (pc) => { const a = print(pc?.currentLocalDescription?.sdp), b = print(pc?.currentRemoteDescription?.sdp); return a && b ? [a, b].sort().join('|') : ''; };
export async function code(key) { const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(key), 'PBKDF2', false, ['deriveBits']), d = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('glass-signs-1'), iterations: 200000 }, k, 32)); return [...d]; } // -> four numbers 0-255

// ---- "У Маши сейчас 23:40": from the minutes her clock is ahead of UTC, the only thing her page tells
export function theirTime(name, tz, t, lang, now = Date.now()) {
  const here = -new Date(now).getTimezoneOffset(); if (!Number.isInteger(tz) || tz === here) return ''; const at = (m) => new Date(now + m * 60000), a = at(tz), b = at(here), day = Math.floor(a / 864e5) - Math.floor(b / 864e5);
  const time = `${String(a.getUTCHours()).padStart(2, '0')}:${String(a.getUTCMinutes()).padStart(2, '0')}` + (day > 0 ? t('tzNext') : day < 0 ? t('tzPrev') : ''), gen = lang === 'ru' ? genitive(name) : name; return gen ? t('tzAt', { gen, time }) : t('tzAtX', { name, time });
}

// ---- the chat as a text file: who, when, what; pictures and files by name only
export function chatText(msgs, t, lang, now = new Date()) {
  const list = [...msgs].filter((m) => !m.del).sort((a, b) => a.id - b.id); if (!list.length) return ''; const day = (ts) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(ts), hm = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', hour12: false });
  const plain = (s) => s.replace(/\u00a0/g, ' '), out = [plain(t('chHead', { date: day(list[0].ts || now) }))], byId = new Map(list.map((m) => [m.id, m])); let was = day(list[0].ts || now);
  for (const m of list) { const d = day(m.ts); if (d !== was) { out.push('', d); was = d; } const what = [m.re ? plain(t('chRe', { name: byId.get(m.re)?.name || m.rq?.n || '…' })) : '', m.img ? t('chImg') : '', m.file ? (m.img ? m.file.name : t('chFile', { name: m.file.name })) : '', m.img || m.file ? '' : m.text, m.ed ? t('chEd') : ''].filter(Boolean).join(' ');
    out.push('', `${m.name || '…'}, ${hm.format(m.ts)}`, ...what.split('\n')); }
  return out.join('\r\n').replace(/^(\r\n)+/, '') + '\r\n';
}

// ---- the pieces, drawn the way the pictures are: a laurel leaf with its vein, a four-pointed star, a curl of ribbon, a lamp's bead; dark edge, lit from above
function piece(kind, colour, dpr) {
  const S = 34, c = document.createElement('canvas'); c.width = c.height = S * dpr; const g = c.getContext('2d'); g.scale(dpr * S / 34, dpr * S / 34); g.translate(17, 17); const l = g.createLinearGradient(0, -14, 0, 14); l.addColorStop(0, '#fff3cf'); l.addColorStop(0.35, colour); l.addColorStop(1, '#6b3f14'); g.fillStyle = l; g.strokeStyle = 'rgba(40,22,6,.75)'; g.lineWidth = 1; g.lineJoin = g.lineCap = 'round'; g.beginPath();
  if (kind === 0) { g.moveTo(0, -14); g.bezierCurveTo(9, -7, 8, 6, 0, 13); g.bezierCurveTo(-8, 6, -9, -7, 0, -14); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -10); g.quadraticCurveTo(1.5, 2, 0, 16); for (const y of [-5, 0, 5]) { g.moveTo(0, y + 2); g.lineTo(4.5, y - 2); g.moveTo(0, y + 2); g.lineTo(-4.5, y - 2); } g.stroke(); }
  else if (kind === 1) { for (let i = 0; i < 8; i++) { const r = i % 2 ? 3 : 13, a = i * Math.PI / 4; g[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); g.stroke(); }
  else if (kind === 2) { g.lineWidth = 5.5; g.strokeStyle = '#3a2008'; const p = () => { g.beginPath(); g.moveTo(-5, -13); g.bezierCurveTo(12, -9, -12, -1, 3, 2); g.bezierCurveTo(12, 5, -6, 8, 4, 13); g.stroke(); }; p(); g.lineWidth = 3.8; g.strokeStyle = l; p(); }
  else { g.arc(0, 0, 5.5, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.fillStyle = 'rgba(255,250,232,.85)'; g.arc(-1.6, -2, 1.5, 0, 7); g.fill(); }
  return c;
}
// ---- a handful of confetti: two seconds, nothing to press, nothing left behind
export const isBirthday = (s) => /(^|[^\p{L}])(с\s+дн[её]м\s+рожден(?:и[яе]|ья)|с\s+днюхой|happy\s+b(irth)?[\s-]?day)([^\p{L}]|$)/iu.test(s);
let flying = null;
export function confetti(colors) {
  if (flying) return false; const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.className = 'confetti'; c.setAttribute('aria-hidden', 'true'); c.width = W * dpr; c.height = H * dpr; document.body.append(c); const g = c.getContext('2d'); if (!g) { c.remove(); return false; } g.scale(dpr, dpr);
  const n = W < 700 ? 60 : 100, r = Math.random, cut = [0, 0, 1, 2, 3].flatMap((k) => colors.slice(0, 4).map((x) => piece(k, x, dpr))), bits = Array.from({ length: n }, (_, i) => { const left = i % 2; return { x: left ? -10 : W + 10, y: H * (0.62 + r() * 0.2), vx: (left ? 1 : -1) * W * (0.25 + r() * 0.55), vy: -H * (0.55 + r() * 0.6), s: 20 + r() * 16, a: r() * 6.3, va: (r() - 0.5) * 12, f: r() * 6.3, p: cut[(i * 7) % cut.length] }; });
  const t0 = performance.now(), end = () => { flying = null; c.remove(); }; let was = t0; const guard = setTimeout(end, 3500);
  flying = requestAnimationFrame(function step(now) { const dt = Math.min(0.05, (now - was) / 1000), T = (now - t0) / 1000; was = now; g.clearRect(0, 0, W, H); if (T > 2.4) { clearTimeout(guard); return end(); } g.globalAlpha = T > 1.8 ? Math.max(0, 1 - (T - 1.8) / 0.6) : 1;
    for (const b of bits) { b.vy += H * 1.25 * dt; b.vx *= 1 - 1.1 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(Math.cos(T * 7 + b.f), 1); g.drawImage(b.p, -b.s / 2, -b.s / 2, b.s, b.s); g.restore(); } flying = requestAnimationFrame(step); }); return true;
}
