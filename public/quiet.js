// Small things that are needed now and then: the emoji code of a direct connection, a person's local time in words, the chat as a text, confetti for a birthday. Loaded by the first of them.
import { genitive } from './names.js?v=1';
export const STR = {
  ru: {
    sasL: 'Код связи', sasP: 'Назовите друг другу эти четыре знака. Если у~обоих они одинаковые, между вами никто не~подключился.',
    tzAt: 'У~{gen} сейчас {time}', tzAtX: '{name}: сейчас {time}', tzNext: ', уже завтра', tzPrev: ', ещё вчера',
    chHead: 'Чат в~Glass, {date}', chImg: '[картинка]', chFile: '[файл: {name}]', chRe: '(ответ: {name})', chEd: '(изменено)', chNo: 'В~чате ничего не~осталось.',
  },
  en: {
    sasL: 'Safety code', sasP: 'Read these four signs to each other. If they are the same for both, nobody has stepped in between you.',
    tzAt: '{gen}: it is {time} there', tzAtX: '{name}: it is {time} there', tzNext: ', already tomorrow', tzPrev: ', still yesterday',
    chHead: 'Chat in Glass, {date}', chImg: '[picture]', chFile: '[file: {name}]', chRe: '(reply to {name})', chEd: '(edited)', chNo: 'Nothing is left in the chat.',
  },
};
// ---- four signs from the fingerprints of both ends of the encrypted connection. Whoever sat in the middle would have fingerprints of their own, and the two people would read different signs. 256 signs, so 32 bits;
// each guess costs a slow hash (PBKDF2), so matching signs cannot be tried out while a call is being set up.
const SIGNS = '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🕷️ 🦂 🐢 🐍 🦎 🐙 🦑 🦐 🦀 🐡 🐠 🐬 🐳 🦈 🐊 🐆 🦓 🦍 🐘 🦏 🐪 🦒 🐃 🐎 🐑 🐐 🦌 🐓 🦃 🐇 🐿️ 🦔 🌵 🎄 🌲 🌴 🌱 🍀 🍁 🍄 🌷 🌹 🌻 🌼 🌙 ⭐ ⚡ 🔥 🌈 ☀️ ☁️ ❄️ ⛄ 💧 🌊 🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥕 🌽 🥔 🥐 🍞 🧀 🥚 🥞 🍗 🍔 🍟 🍕 🥪 🌮 🍝 🍣 🍦 🍩 🍪 🎂 🍰 🍫 🍬 🍭 🍯 🥛 ☕ 🍵 🍷 ⚽ 🏀 🏈 ⚾ 🎾 🏐 🎱 🏓 🏸 🥊 ⛳ 🏹 🎣 🎿 🛷 🏆 🏅 🎪 🎨 🎬 🎤 🎧 🎹 🥁 🎷 🎺 🎸 🎻 🎲 🎯 🎳 🎮 🧩 🚗 🚕 🚌 🏎️ 🚓 🚑 🚒 🚜 🚲 🛵 🚂 ✈️ 🚀 🛸 🚁 ⛵ 🚢 ⚓ 🚦 🗽 🗿 🏰 🎡 ⛲ 🏠 ⛺ 🌋 ⌚ 📱 💻 🖨️ 📷 📺 📻 ⏰ ⌛ 🔋 💡 🔦 🕯️ 💎 🔧 🔨 🔩 ⚙️ 🧲 💣 🔪 🛡️ 🔭 🔬 💊 🌡️ 🧹 🔑 🚪 🛋️ 🛏️ 🎁 🎈 🎀 🎉 ✉️ 📦 📌 📎 ✂️ 📏 📚 🔍 🔒 👑 🎩 👓 🌂 👟 👞 👢 🧤 🧣 👗 👔 👜 💍 🥄 🍴 🏺 🧭'.split(' ');
export const signs = () => SIGNS;
const print = (sdp) => { const m = /^a=fingerprint:(\S+) ([0-9A-Fa-f:]+)/m.exec(sdp || ''); return m ? m[1].toLowerCase() + ' ' + m[2].toUpperCase() : ''; };
export const pairKey = (pc) => { const a = print(pc?.currentLocalDescription?.sdp), b = print(pc?.currentRemoteDescription?.sdp); return a && b ? [a, b].sort().join('|') : ''; };
export async function code(key) { const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(key), 'PBKDF2', false, ['deriveBits']), d = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('glass-signs-1'), iterations: 200000 }, k, 32)); return [...d].map((x) => SIGNS[x]); }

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

// ---- a handful of confetti: two seconds, nothing to press, nothing left behind
export const isBirthday = (s) => /(^|[^\p{L}])(с\s+дн[её]м\s+рожден(?:и[яе]|ья)|с\s+днюхой|happy\s+b(irth)?[\s-]?day)([^\p{L}]|$)/iu.test(s);
let flying = null;
export function confetti(colors) {
  if (flying) return false; const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.className = 'confetti'; c.setAttribute('aria-hidden', 'true'); c.width = W * dpr; c.height = H * dpr; document.body.append(c); const g = c.getContext('2d'); if (!g) { c.remove(); return false; } g.scale(dpr, dpr);
  const n = W < 700 ? 70 : 120, r = Math.random, bits = Array.from({ length: n }, (_, i) => { const left = i % 2; return { x: left ? -10 : W + 10, y: H * (0.62 + r() * 0.2), vx: (left ? 1 : -1) * W * (0.25 + r() * 0.55), vy: -H * (0.55 + r() * 0.6), w: 5 + r() * 5, h: 8 + r() * 7, a: r() * 6.3, va: (r() - 0.5) * 12, f: r() * 6.3, c: colors[i % colors.length] }; });
  const t0 = performance.now(), end = () => { flying = null; c.remove(); }; let was = t0; const guard = setTimeout(end, 3500);
  flying = requestAnimationFrame(function step(now) { const dt = Math.min(0.05, (now - was) / 1000), T = (now - t0) / 1000; was = now; g.clearRect(0, 0, W, H); if (T > 2.4) { clearTimeout(guard); return end(); } g.globalAlpha = T > 1.8 ? Math.max(0, 1 - (T - 1.8) / 0.6) : 1;
    for (const b of bits) { b.vy += H * 1.25 * dt; b.vx *= 1 - 1.1 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(Math.cos(T * 7 + b.f), 1); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore(); } flying = requestAnimationFrame(step); }); return true;
}
