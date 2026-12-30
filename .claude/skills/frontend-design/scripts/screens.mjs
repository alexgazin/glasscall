// The one file of the skill that knows THIS project: how its server starts, how each screen is reached, which changed file belongs to which screens, which places are excused and why.
// Copied into another project: rewrite this file and references/project.md; look.mjs and measure.mjs stay as they are.
import { doors } from './scenes-door.mjs';
import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { play } from './scenes-play.mjs';
const face = process.env.FACE && fs.existsSync(process.env.FACE) ? [`--use-file-for-fake-video-capture=${fs.realpathSync(process.env.FACE)}`] : []; // (the browser refuses a path with .. in it. A drawn face; without it the browser's own test picture)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const rules = 'DESIGN.md';
export const server = {
  cmd: 'node', args: ['server.js'], ready: '/healthz',
  links: ['node_modules', 'public/vendor'], // not in git: a copy of another commit borrows them
  env: async (dir) => { const { newVapid } = await import(path.join(dir, 'server-push.js')), V = newVapid(), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'glass-look-')), 'c.json'); return { MINIFY: '0', TOMB_FILE: '', CALLS_FILE: f, VAPID_PUBLIC_KEY: V.publicKey, VAPID_PRIVATE_KEY: V.privateKey, VAPID_SUBJECT: 'https://glass.example' }; }, // (without them nobody can be rung)
};
export const browser = { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--autoplay-policy=no-user-gesture-required', ...face], permissions: ['camera', 'microphone'] };

// ---------- the scale and the colour, read from the page; the numbers are those of DESIGN.md, section 2, and serve while a token is not declared yet
export const scale = {
  space: [0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 80, 96], spaceVars: '^--(s-\\d+|gutter)$',
  type: [12, 13, 14, 15, 16, 17, 20, 24, 30], typeVars: '^--(t-\\d+|d-(s|m|l|xl))$',
  radius: [7, 13, 18, 20, 28, 32, 40], radiusVars: '^--(cut|round)',
};
// The selectors of the rules that carry the mark `own: reason` (section 7): measured by their own thing, so the scale does not ask them. dir: the project or the copy of another commit
export const marks = (dir) => { const out = new Set(), pub = path.join(dir, 'public'); for (const f of fs.readdirSync(pub).filter((n) => n.endsWith('.css'))) { const s = fs.readFileSync(path.join(pub, f), 'utf8'); for (const m of s.matchAll(/\/\*\s*own:/g)) { let i = m.index, line = s.slice(s.lastIndexOf('\n', i) + 1, i), end = /\}\s*$/.test(line) ? s.lastIndexOf('}', i) : i, open = s.lastIndexOf('{', end), from = Math.max(s.lastIndexOf('}', open - 1), s.lastIndexOf('{', open - 1), s.lastIndexOf('*/', open - 1) + 1); const q = s.slice(from + 1, open).replace(/::[\w-]+(\([^)]*\))?/g, '').trim(); if (q && !q.startsWith('@') && !q.startsWith(':root')) out.add(q); } } return [...out]; };
export const lamp = 'var(--lamp)';
export const measure = {
  names: '.nm,.room,.url,.iv-url,.name,.room-n,.p-name,.chat-name,.row-v,.fm-title', // names and values may end in three dots; a button never
  values: '.row-v,.switch,.select,.kbd', // what stands at the right end of a row
  skip: '.sr,#live,.react-layer,.caps', seam: 4, // px between slabs of one mass
  surface: '.tile,[data-tile-body],.scrim,.pbox', // a surface: a picture one can press; the keys lie on it on purpose
  own: '.monogram,.emoji-row,.bd,.gm-board,.an-layer,canvas', // measured by their own thing (section 7)
  noSize: '.monogram,.badge,.kbd,.tile,.emoji-row,.wordmark,.display,.display *,.statement,.title-room,.figure,.btn.primary', // (DESIGN.md, section 2: the name Glass, the words of the screen and the main key do not count)
};
// Rule → where it is written
export const law = { sideways: 'раздел 8', cut: 'раздел 8', overlap: 'раздел 3', outside: 'раздел 8', safe: 'раздел 8', target: 'раздел 8', gap: 'раздел 8', edge: 'раздел 3, п. 3 и 4', 'edge-right': 'раздел 3, п. 3', step: 'раздел 3, п. 6', scale: 'разделы 2 и 7', lamp: 'раздел 5, п. 1', sizes: 'раздел 2, шрифт', small: 'раздел 2, шрифт', line: 'раздел 6, п. 5', contrast: 'раздел 8', open: 'снимок не получился', script: 'ошибка на странице' };

// ---------- a place that is excused, with the reason. rule as in `law`, sel: the thing itself or anything around it; screens: only there. An excuse that no longer meets anything is named in the report.
export const excuse = [
  { rule: 'overlap', sel: '.fm[data-st="ask"] .fm-h', why: 'заголовок здесь только для голосового помощника: вопрос говорит сам' },
  { rule: 'scale', sel: '#grid', why: 'поле вокруг картинок это место под панель звонка и верхнюю строку, их высоты, а не воздух' },
  { rule: 'scale', sel: '#homeTitle,#ringN,.figure,.gp-n,.gm-word,.gm-mid h3', why: 'слово экрана меряется шириной своего места (cqw), DESIGN.md, раздел 2' },
  { rule: 'step', sel: '#chatLog', why: 'слова одного человека подряд стоят тесно, между людьми шире: это и есть группы' },
  { rule: 'edge', sel: '.turns', why: 'колесо крутится: рамка повёрнутого знака шире самого знака' },
  { rule: 'safe', sel: '.iv-url', why: 'адрес кончается тремя точками до края: дальше лежит только невидимый остаток строки' },
];

// ---------- devices: a bare width means this window
export const devices = { 320: [320, 568], 390: [390, 844], 820: [820, 1180], 1280: [1280, 800], 1920: [1920, 1080] };
export const defaults = ['320', '390', '844x390', '667x375', '640x360', '820', '640x400m', '1280', '1920']; // (640x400m: a laptop with its page enlarged to 200 %, with the mouse)
// what an iPhone without a frame takes from the page (the app from the Home Screen); 320 is the small one with a Home button
export const safe = { '390x844': { t: 59, b: 34 }, '844x390': { l: 59, r: 59, b: 21 } };

// ---------- the people and the way to every screen
// Larger text as the page itself takes it: textSize() in app.js keeps it within 1.2 to 1.5 by the window; a page without app.js takes the browser's
export const enlarge = (p, k) => p.evaluate((k) => { if (window.__glass || document.documentElement.style.getPropertyValue('--tsi')) { window.__textScale = k === 100 ? undefined : k / 100; dispatchEvent(new Event('resize')); } else document.documentElement.style.fontSize = k === 100 ? '' : k + '%'; }, k);
const init = ({ hour, name, key }) => { window.__noIdle = window.__robot = true; window.__hour = hour; try { if (name && !localStorage.getItem('gc-name')) localStorage.setItem('gc-name', name); if (key) localStorage.setItem('gc-callkey', key); } catch { /* a page without storage */ } };
const SHARE = async (dir) => (await import(path.join(dir, 'test/annot-lib.mjs'))).FAKE_SHARE;
const person = async (t, name, o = {}) => { const p = await t.page({ viewport: o.vp || { width: 900, height: 600 }, tz: o.tz, plain: !o.main, init: [init, { hour: t.hour, name: o.stored ? name : '', key: o.key }], script: await SHARE(t.dir) }); p.nick = name; return p; };
const join = async (t, p, room, q = '') => { await p.goto(`${t.url}/r/${room}${q}`); await p.waitForSelector('#lobbyName'); await p.fill('#lobbyName', p.nick); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])', { timeout: 15000 }); };
const both = (p, n = 1) => p.waitForFunction((n) => window.__glass?.peers.size === n && [...document.querySelectorAll('.tile:not(.self) video')].filter((v) => v.videoWidth > 0).length >= n, n, { timeout: 20000 });
const hush = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
const esc = async (p) => { await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement?.blur()); await wait(260); }, pick = (id) => async (p) => { await p.click('#bMore'); await wait(260); await p.click(id); };
const friends = [['family-tea-41', 'Семья', '🏡'], ['anna-petrovna-7', 'Анна Петровна', '👩‍🏫'], ['grandma-12', 'Бабушка', '👵']];

// A scene is a page brought into a state; its screens share it. to: opens the screen, back: leaves it. still: the screen is opened once and only the window changes (a call that rings, a call that is over).  apart (of a scene): a tablet opens it for itself. mouse: the pointer stays where the screen has put it.
export const scenes = {
  page: { open: (t) => person(t, 'Маша', { main: 1, vp: t.vp }), screens: {
    home: { title: 'Главная', root: 'body', to: async (p, t) => { await p.goto(t.url); await p.waitForSelector('#home:not([hidden])'); await p.evaluate(() => localStorage.clear()); await wait(500); } },
    code: { title: 'Главная: вход по коду', root: 'body', to: async (p, t) => { await p.goto(t.url); await p.click('#haveCode'); await wait(400); } },
    home2: { title: 'Главная того, кто уже был', root: 'body', to: async (p, t) => { await p.goto(t.url); await p.evaluate((f) => { localStorage.setItem('gc-name', 'Маша'); localStorage.setItem('gc-rooms', JSON.stringify(f.map(([c, n, e]) => ({ c, n, e, at: Date.now() })))); }, friends); await p.reload(); await wait(700); } }, // (after `home` and `code`: the page keeps a second copy of its rooms in IndexedDB, and what was once there comes back)
    lost: { title: 'Такой страницы нет', root: 'body', to: (p, t) => p.goto(t.url + '/nope/nope') },
  } },
  lobby: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }); await p.goto(`${t.url}/r/${t.id}`); await p.waitForSelector('#lobbyName'); await p.fill('#lobbyName', 'Маша'); await wait(900); return p; }, screens: { lobby: { title: 'Перед входом в звонок', root: 'body' } } },
  alone: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }); await join(t, p, t.id); return p; }, screens: { alone: { title: 'В комнате один', root: 'body' } } },
  pair: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }), q = await person(t, 'Дима'); await join(t, p, t.id); await join(t, q, t.id); await both(p); t.q = q; await wait(1800); await hush(p); return p; }, screens: {
    call: { title: 'Звонок вдвоём', root: '#call' },
    more: { title: 'Меню «Ещё»', root: '#morePop', to: (p) => p.click('#bMore'), back: esc },
    settings: { title: 'Настройки', root: '#sheet', beside: ['#dock', '#topbar'], to: pick('#mSettings'), back: esc },
    chat: { title: 'Чат', root: '#chat', beside: ['#dock', '#topbar'], to: async (p, t) => { if (!t.said) { t.said = 1; const q = t.q; await q.click('#bChat'); await q.fill('#chatInput', 'Привет! Как вы там?'); await q.keyboard.press('Enter'); await q.fill('#chatInput', 'Бабушка спрашивает, приедете ли вы в субботу к обеду'); await q.keyboard.press('Enter'); await esc(q); await wait(300); } await hush(p); if (await p.isVisible('#bChat')) await p.click('#bChat'); else { await p.click('#bMore'); await wait(260); await p.click('#mChat'); } if (t.said === 1) { t.said = 2; await p.fill('#chatInput', 'Хорошо, только снег идёт'); await p.click('#chatSend'); } }, back: esc },
    film: { title: 'Смотрим вместе', root: '#film', beside: ['#dock', '#topbar'], to: pick('#mFilm'), back: esc },
    games: { title: 'Игры', root: '#games', beside: ['#dock', '#topbar'], to: pick('#mGames'), back: esc },
    effects: { title: 'Эффекты', root: '#fxWrap', beside: ['#dock', '#topbar'], to: async (p) => { await pick('#mFx')(p); await wait(500); }, back: esc },
    invite: { title: 'Пригласить', root: '#invitePop', to: (p) => p.evaluate(() => document.querySelector('#copyLink').click()), back: esc },
    group: { title: 'Звонок втроём', root: '#call', to: async (p, t) => { if (!t.third) { t.third = await person(t, 'Анна Петровна'); await join(t, t.third, t.id); await both(p, 2); await wait(1500); } await hush(p); }, last: async (p, t) => { await t.third?.context().close(); await p.waitForFunction(() => window.__glass.peers.size === 1, null, { timeout: 15000 }).catch(() => {}); } },
    end: { title: 'Звонок закончен', root: 'body', still: 1, to: async (p) => { await p.click('#bLeave'); await p.waitForSelector('#ended:not([hidden])'); await wait(1600); } },
  } },
  // by mouse this is the teacher who shows a page, on a touch screen the pupil who sees it (a phone cannot show its screen)
  lesson: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }), q = await person(t, 'Анна Петровна', { vp: { width: 1280, height: 800 } }); await join(t, p, t.id); await join(t, q, t.id); await both(p); const T = t.touch ? q : p; await T.click('#bShare'); await p.waitForFunction(() => window.__glass.an()?.surfaces.size > 0, null, { timeout: 15000 }); await wait(1800); await hush(p); return p; }, screens: { lesson: { title: 'Урок', root: '#call' } } },
  board: { open: async (t) => { const p = await person(t, 'Маша', { main: 1, vp: t.vp }), q = await person(t, 'Дима'); await join(t, p, t.id); await join(t, q, t.id); await both(p); await pick('#mBoard')(p); await p.waitForFunction(() => window.__glass.an()?.sess?.kind === 'board', null, { timeout: 9000 }); await wait(1500); await hush(p); return p; }, screens: { board: { title: 'Доска', root: '#call' } } },
  simple: { open: async (t) => { const p = await person(t, 'Бабушка', { main: 1, vp: t.vp }), q = await person(t, 'Маша'); await join(t, p, t.id, '?simple=1'); await join(t, q, t.id); await both(p); await wait(1500); await hush(p); return p; }, screens: { simple: { title: 'Простой вид', root: '#call' } } },
  ...doors({ person, join, both, hush, esc, pick, wait, noSize: measure.noSize }),
  ring: { open: async (t) => { const k = () => crypto.randomBytes(32).toString('hex'), a = k(), b = k(), api = (key, m) => fetch(t.url + '/api/calls', { method: 'POST', headers: { 'x-call-key': key }, body: JSON.stringify(m) }).then((r) => r.json()); await api(a, { a: 'set', n: 'Дима' }); await api(b, { a: 'set', n: 'Маша' }); const i = await api(a, { a: 'invite', k: 'f', n: 'Дима' }), x = await api(b, { a: 'accept', c: i.c, n: 'Маша' }); if (!x.f) throw new Error('друзья не подружились: ' + JSON.stringify([i, x]).slice(0, 160));
    const p = await person(t, 'Маша', { main: 1, vp: t.vp, stored: 1, key: b }), q = await person(t, 'Дима', { stored: 1, key: a }); await p.goto(t.url); await q.goto(t.url); await p.waitForSelector('[data-person]'); await q.waitForSelector('[data-person]'); await wait(500); await q.click('[data-person]'); await p.waitForSelector('#ringing[open]', { timeout: 12000 }); await wait(900); return p; }, screens: { ring: { title: 'Вам звонят', root: '#ringing', still: 1 } } },
  ...play({ person, join, both, hush, esc, pick, wait }),
};

// ---------- `changed`: which screens a changed file shows on. in: the same, but by the changed lines (the big stylesheet serves everybody); a line that no pattern knows means `common`
export const common = ['home', 'lobby', 'call', 'more', 'settings', 'end'];
export const files = [
  { file: /^public\/(home|art|hour)\.js$|^public\/art\//, screens: ['home', 'home2', 'code', 'alone', 'end', 'ring', 'lost'] },
  { file: /^public\/(calls\.(css|js)|names\.js)$/, screens: ['home2', 'ring', 'callout', 'noanswer', 'people', 'invited', 'invcode'] }, { file: /^public\/(film(-link)?\.(css|js)|film\.html)$/, screens: ['film'] }, { file: /^public\/games\.(css|js)$/, screens: ['games', 'gamepick', 'croc', 'crocguess', 'crocwin', 'ttt', 'tttwin', 'word', 'wordwin'] },
  { file: /^public\/(invite\.(css|js)|qr\.js)$/, screens: ['invite', 'alone'] }, { file: /^public\/(annot.*|words)\.(css|js)$/, screens: ['lesson', 'board'] }, { file: /^public\/(fx\.js|fxlib\/)/, screens: ['effects'] }, { file: /^public\/motion\.js$/, screens: ['more', 'settings', 'call'] },
  { file: /^server\.js$/, screens: ['lost'] },
  { file: /^public\/(styles\.css|index\.html|app\.js)$/, in: [
    [/==\/?TOKENS==|^\s*--[\w-]+:/, 'all'], [/\.home|masthead|\.hero|\.faces?\b|#home|newCall|haveCode|colophon/, ['home', 'home2', 'code']], [/\.rooms|room-card|\.mine/, ['home2']], [/lobby|\.ptile|preview|join-bar|\.meter/, ['lobby']], [/\.alone|#wait|linkrow|stage-art/, ['alone']], [/ended|\.figure\b/, ['end']], [/\.dock|\.key\b|\.topbar|\.tile|\.grid|\.chip|#call\b/, ['call', 'group', 'alone']], [/\.menu-|morePop|\.mg-|sheet-quick/, ['more']],
    [/has-panel/, ['settings', 'chat', 'film', 'games', 'effects']], [/\.chat|\.msg|#chat|\.att-|\.fcard/, ['chat']], [/\.sec\b|\.seg\b|#sheet\b|\.select/, ['settings']], [/\.fx-|#fx|panel-fx/, ['effects']], [/desk|\.an-|board|share/i, ['lesson', 'board']], [/simple/, ['simple']], [/\.panel|\.pop\b|\.row\b|\.switch|sheetable/, ['more', 'settings', 'chat', 'film', 'games', 'effects', 'invite']], [/\.btn|\.input|\.textbtn/, ['home', 'code', 'lobby', 'alone', 'settings', 'film', 'end']],
  ] },
  { file: /^public\/(photo|miniwin|photopick)\.(css|js)$/, screens: ['photoask', 'photo'], note: 'маленькое окно этот прибор не снимает: смотреть руками' },
];
