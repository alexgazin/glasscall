// Chat test: names, reply + jump, edit/delete (server-enforced), history for late joiners, typing, @mentions, safe links, grouping, presence, reactions, emoji, composer, a stale client.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import WebSocket from 'ws';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3191; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const mk = async (name, room, { route, viewport = { width: 1280, height: 800 } } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = true; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); if (route) await route(p);
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p;
};
const open = async (p) => { if ((await p.getAttribute('#chat', 'data-open')) !== 'true') { await p.waitForSelector('#chat', { state: 'hidden' }).catch(() => {}); await p.click('#bChat'); } await p.waitForSelector('#chat[data-open="true"]'); };
const log = (p) => p.innerText('#chatLog'); const idOf = (p) => p.evaluate(() => window.__glass.S.id);
const say = async (p, text) => { await open(p); await p.fill('#chatInput', text); await p.press('#chatInput', 'Enter'); };
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); } return false; };
const conn = (room, id, name = id) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 2 })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const all = (w, t) => w.msgs.filter((m) => m.type === t);
try {
  const A = await mk('Алекс', 'chat-1'), B = await mk('Маша', 'chat-1'); await A.waitForTimeout(1500);
  await open(A); await open(B);
  check((await A.innerText('#chatEmpty')).includes('исчезают'), 'empty state says messages disappear when the call ends');
  // names, presence, enter / shift+enter, multi-line
  await A.fill('#chatInput', 'привет'); await A.press('#chatInput', 'Enter'); await B.waitForFunction(() => document.querySelector('#chatLog .msg'));
  check((await B.innerText('#chatLog .msg .who b')) === 'Алекс' && (await A.innerText('#chatLog .msg .who b')) === 'Вы', 'author name on the message (others see the name, you see "Вы")');
  check((await log(A)).includes('Маша вошёл'), 'presence line: "Маша вошёл"');
  await A.fill('#chatInput', ''); await A.type('#chatInput', 'строка1'); await A.press('#chatInput', 'Shift+Enter'); await A.type('#chatInput', 'строка2');
  check((await A.inputValue('#chatInput')).includes('\n') && (await A.evaluate(() => document.querySelector('#chatInput').offsetHeight)) > 44, 'Shift+Enter makes a new line and the field grows'); await A.press('#chatInput', 'Enter');
  await B.waitForFunction(() => document.querySelectorAll('#chatLog .msg').length >= 2); check((await B.innerText('#chatLog .msg:last-of-type .txt')).includes('строка1\nстрока2'), 'multi-line message delivered');
  check(await B.evaluate(() => document.querySelectorAll('#chatLog .msg')[1].classList.contains('grp')) && !(await B.evaluate(() => document.querySelectorAll('#chatLog .msg')[0].classList.contains('grp'))), 'grouping: the second message from the same author within 2 minutes shares the header');
  // reply + jump + Esc
  const firstB = B.locator('#chatLog .msg').first(); await firstB.locator('.txt').click(); await B.click('#chatLog .msg.sel [data-act="reply"]');
  check(await B.isVisible('#chatCtx') && (await B.innerText('#chatCtx')).includes('привет'), 'reply chip with the quoted text');
  await B.keyboard.press('Escape'); check(!(await B.isVisible('#chatCtx')) && await B.isVisible('#chat'), 'Esc cancels the reply and keeps the chat open');
  await firstB.locator('.txt').click(); await B.click('#chatLog .msg.sel [data-act="reply"]'); await B.fill('#chatInput', 'ответ тебе'); await B.press('#chatInput', 'Enter');
  await A.waitForSelector('.quote'); check((await A.innerText('.quote')).includes('Маша') === false && (await A.innerText('.quote')).includes('Вы') && (await A.innerText('.quote')).includes('привет'), 'the reply shows a quote with author and first line');
  await A.evaluate(() => { document.querySelector('#chatLog').scrollTop = document.querySelector('#chatLog').scrollHeight; }); await A.click('.quote'); check(await A.waitForSelector('.msg.hl', { timeout: 2000 }).then(() => true, () => false), 'tap on the quote jumps to and highlights the original');
  // reactions (quick, more)
  const aFirst = A.locator('#chatLog .msg').nth(0); await B.locator('#chatLog .msg').nth(0).locator('.txt').click(); await B.click('#chatLog .msg.sel [data-rxp="👍"]'); await A.waitForSelector('.rx');
  check((await aFirst.locator('.rx').innerText()).includes('👍'), 'reaction syncs to the author');
  await B.locator('#chatLog .msg').nth(0).locator('.txt').click(); await B.click('#chatLog .msg.sel [data-rxmore]'); check((await B.locator('#chatLog .msg.sel .rx-more button').count()) === 24, 'the "…" opens 24 emoji'); await B.click('#chatLog .msg.sel .rx-more [data-rxp="🎉"]');
  check(await until(async () => (await aFirst.locator('.rx').count()) === 2), 'a reaction from the larger set syncs'); await B.locator('#chatLog .msg').nth(0).locator('.txt').click(); await B.waitForTimeout(100); if (await B.locator('#chatLog .msg.sel').count()) await B.keyboard.press('Escape');
  // edit / delete
  const aId = await idOf(A), mid = await A.evaluate(() => document.querySelectorAll('#chatLog .msg')[0].dataset.mid);
  check((await B.locator('#chatLog .msg').nth(0).locator('.txt').click().then(() => B.locator('#chatLog .msg.sel [data-act="edit"]').count())) === 0, "someone else's message has no Edit/Delete"); await B.keyboard.press('Escape');
  await aFirst.locator('.txt').click(); await A.click('#chatLog .msg.sel [data-act="edit"]'); check((await A.inputValue('#chatInput')) === 'привет' && await A.isVisible('#chatCtx'), 'edit loads the text into the composer');
  await A.fill('#chatInput', 'привет, всем'); await A.press('#chatInput', 'Enter'); await B.waitForFunction(() => document.querySelector('#chatLog .msg .txt').textContent === 'привет, всем');
  check(await B.evaluate(() => !document.querySelector('#chatLog .msg .ed').hidden), 'edited message shows "изменено" for others');
  const raw = await conn('chat-1', 'raw-x', 'Хакер'); const before = await log(A);
  J(raw, { type: 'chat-edit', id: +mid, text: 'взлом', from: aId }); J(raw, { type: 'chat-del', id: +mid, from: aId }); J(raw, { type: 'chat', text: 'x', re: 99999 }); await wait(500);
  check((await log(B)).includes('привет, всем') && !(await log(B)).includes('взлом') && !(await log(A)).includes('Сообщение удалено'), "another seat's edit and delete are refused by the server, even with a forged author");
  check(all(raw, 'chat-edit').length === 0 && all(raw, 'chat-del').length === 0, 'and nothing was broadcast for them');
  const imp = await conn('chat-1', aId, 'Подмена'); check(all(imp, 'denied')[0]?.reason === 'taken' && all(imp, 'chat-history').length === 0, 'a seat id cannot be taken without its token: no history either'); imp.close();
  await aFirst.locator('.txt').click(); await A.click('#chatLog .msg.sel [data-act="del"]'); check((await A.locator('#chatLog .msg').nth(0).count()) === 1 && (await A.locator('#chatLog .msg.deleted').count()) === 0, 'delete needs a second tap'); await A.click('#chatLog .msg.sel [data-act="del"]');
  await B.waitForSelector('.msg.deleted'); check((await B.innerText('.msg.deleted')).includes('Сообщение удалено') && !(await log(B)).includes('привет, всем'), 'deleted for everyone: a quiet placeholder, the text is gone');
  check(await B.evaluate(() => document.querySelector('.quote.gone')?.innerText.includes('Сообщение удалено') ?? false), 'quotes of a deleted message show the placeholder');
  // links and HTML
  await say(A, 'смотри https://example.com/path?x=1, и javascript:alert(1) и <img src=x onerror=alert(1)> и https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.');
  await B.waitForFunction(() => document.querySelectorAll('#chatLog a').length >= 2);
  const links = await B.evaluate(() => [...document.querySelectorAll('#chatLog a')].map((a) => ({ h: a.href, r: a.rel, t: a.target, x: a.textContent })));
  check(links.length === 2 && links.every((l) => /^https:\/\//.test(l.h) && /noopener/.test(l.r) && /noreferrer/.test(l.r) && l.t === '_blank'), 'only http(s) URLs become links (noopener noreferrer, new tab)');
  check(links[1].x.length <= 40 && links[1].x.endsWith('…') && !links[0].h.endsWith(','), 'long URLs are shortened, trailing punctuation stays outside');
  check((await B.locator('#chatLog img').count()) === 0 && (await log(B)).includes('<img src=x onerror=alert(1)>') && (await log(B)).includes('javascript:alert(1)'), 'HTML and javascript: stay plain text');
  // typing
  await B.fill('#chatInput', ''); await B.type('#chatInput', 'пиш', { delay: 30 }); check(await until(async () => (await A.innerText('#chatTyping')) === 'Маша печатает…', 3000), 'typing indicator for one person');
  check((await B.innerText('#chatTyping')) === '', 'never shown for yourself');
  const C = await mk('Дима', 'chat-1'); await open(C); await C.type('#chatInput', 'ка', { delay: 30 }); check(await until(async () => (await A.innerText('#chatTyping')) === 'Маша, Дима печатают…', 3000), 'typing indicator for two people');
  check(await until(async () => (await A.innerText('#chatTyping')) === '', 6500), 'typing expires by itself'); await C.fill('#chatInput', ''); await B.fill('#chatInput', '');
  // history for a late joiner
  await open(C); const ln = await log(C);
  check(ln.includes('ответ тебе') && ln.includes('строка1') && ln.includes('Сообщение удалено') && !ln.includes('привет, всем') && ln.includes('Алекс'), 'late joiner sees the history (names, replies, deleted placeholder, no deleted text)');
  check(!(await C.isVisible('#chatBadge')), 'history does not raise the unread badge');
  check(all(raw, 'chat-history').length === 1, 'a newcomer gets exactly one history push');
  const raw2 = await conn('chat-1', 'raw-y', 'Поздний'); const h2 = all(raw2, 'chat-history')[0]; check(!!h2 && h2.msgs.length >= 4 && h2.msgs.every((m) => typeof m.id === 'number' && typeof m.ts === 'number') && !JSON.stringify(h2).includes('привет, всем'), 'history is sent right after joined, deleted text is not in it'); raw2.close(); raw.close();
  // mentions
  await open(A); await A.fill('#chatInput', ''); await A.type('#chatInput', 'эй @');
  const opts = await A.locator('#mentionList [role="option"]').allInnerTexts(); check(await A.isVisible('#mentionList') && opts.includes('Маша') && opts.includes('Дима') && !opts.includes('Алекс'), 'typing @ offers the people in the call (not yourself)');
  await A.type('#chatInput', 'Д'); await A.keyboard.press('ArrowDown'); await A.keyboard.press('Enter'); const mv = await A.inputValue('#chatInput'); check(mv === 'эй @Дима ' && !(await A.isVisible('#mentionList')), 'keyboard picks a mention');
  await A.fill('#chatInput', ''); await A.type('#chatInput', 'привет @Ма'); await A.click('#mentionList [role="option"]'); check((await A.inputValue('#chatInput')) === 'привет @Маша ', 'a tap picks a mention');
  await B.click('#chatClose'); await A.press('#chatInput', 'Enter'); await B.waitForSelector('#toasts .toast');
  check((await B.innerText('#toasts')).includes('упоминает вас') && (await B.innerText('#chatBadge')) === '1', 'a mention while the chat is closed: stronger toast and badge');
  await open(B); check((await B.locator('.mention.me').count()) === 1 && (await B.locator('.msg.mentioned').count()) === 1, 'the mention is highlighted'); check(await B.locator('.sys.unread').count() === 1, 'unread divider at the first unread message'); await B.click('#chatClose'); check((await B.locator('.sys.unread').count()) === 0, 'the divider goes when the chat closes');
  for (let i = 0; i < 12; i++) await say(A, 'заполнение ' + i); await open(B); await B.evaluate(() => { document.querySelector('#chatLog').scrollTop = 0; }); await B.waitForTimeout(200); await say(A, 'ещё раз @Маша?');
  await B.waitForFunction(() => document.querySelectorAll('#toasts .toast').length > 0); check((await B.innerText('#chatBadge')) === '1' && (await B.innerText('#toasts')).includes('упоминает вас'), 'mention while the chat is open but scrolled up: toast and badge'); await B.evaluate(() => { const l = document.querySelector('#chatLog'); l.scrollTop = l.scrollHeight; });
  // draft, counter, emoji, enterkeyhint
  await B.fill('#chatInput', 'черновик'); await B.click('#chatClose'); await B.click('#bChat'); await B.waitForSelector('#chat[data-open="true"]'); check((await B.inputValue('#chatInput')) === 'черновик', 'the draft survives closing the panel');
  await B.fill('#chatInput', 'x'.repeat(900)); check(await B.isVisible('#chatCount') && (await B.innerText('#chatCount')) === '100', 'counter appears near the limit'); await B.fill('#chatInput', 'y'.repeat(1200)); check((await B.inputValue('#chatInput')).length === 1000, 'paste is cut at the limit'); await B.fill('#chatInput', 'ab');
  await B.click('#chatEmo'); check((await B.locator('#emoGrid button').count()) === 24, 'emoji grid with 24 emoji'); await B.click('#emoGrid [data-emo="🎉"]'); check((await B.inputValue('#chatInput')).includes('🎉') && !(await B.isVisible('#emoGrid')), 'emoji button inserts and closes'); await B.fill('#chatInput', '');
  check((await B.getAttribute('#chatInput', 'enterkeyhint')) === 'send', 'enterkeyhint=send');
  // typing cannot starve chat: a burst of typing events, then a message still goes through
  const flood = await conn('chat-flood', 'f1', 'F1'), f2 = await conn('chat-flood', 'f2', 'F2'); for (let i = 0; i < 60; i++) J(flood, { type: 'typing' }); J(flood, { type: 'chat', text: 'после шума' }); await wait(400);
  check(all(f2, 'chat').length === 1 && all(f2, 'typing').length <= 2, 'typing is rate-limited on its own and does not use up the chat budget'); flood.close(); f2.close();
  // limits: 100 messages kept, text clamped, reply must exist, emoji validated
  const c1 = await conn('chat-cap', 'c1', 'C1'); for (let i = 0; i < 112; i++) { J(c1, { type: 'chat', text: 'm' + i }); if (i % 15 === 14) await wait(1700); } await wait(300);
  const c2 = await conn('chat-cap', 'c2', 'C2'); const hh = all(c2, 'chat-history')[0]; check(hh?.msgs.length === 100 && hh.msgs[0].text === 'm12' && hh.msgs[99].text === 'm111', 'the server keeps the last 100 messages per room');
  J(c2, { type: 'chat', text: '  ' + 'z'.repeat(2000) + '\u202e\u0007 ' }); J(c2, { type: 'chat', text: 'ответ', re: 'abc' }); J(c2, { type: 'chat', text: 'ответ2', re: 5 }); J(c2, { type: 'chat-react', id: 111, emoji: '<b>' }); J(c2, { type: 'chat-react', id: 111, emoji: '👍' }); await wait(500);
  const cm = all(c1, 'chat').slice(-3); check(cm[0].text.length === 1000 && !/[\u202e\u0007]/.test(cm[0].text) && cm[1].re === undefined && cm[2].re === undefined, 'text clamped to 1000 without control/bidi characters; a reply to a missing message is a plain message'); check(all(c1, 'chat-react').length === 1, 'reaction emoji is validated');
  c1.close(); c2.close();
  // touch: swipe right = reply
  const T = await mk('Тач', 'chat-1', { viewport: { width: 390, height: 844 } }); await open(T); await T.waitForSelector('#chatLog .msg:not(.deleted) .txt');
  await T.evaluate(() => { const el = [...document.querySelectorAll('#chatLog .msg:not(.deleted)')].pop(), r = el.querySelector('.txt').getBoundingClientRect(), ev = (type, dx) => el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles: true, clientX: r.left + 10 + dx, clientY: r.top + 5, pointerId: 1 })); ev('pointerdown', 0); ev('pointermove', 20); ev('pointermove', 100); ev('pointerup', 100); });
  check(await T.isVisible('#chatCtx'), 'swipe right on a message starts a reply'); await T.keyboard.press('Escape'); check(!(await T.isVisible('#chatCtx')), 'Esc cancels it');
  await T.close();
  // a stale client (the previous version of the whole page) keeps chatting with a new one
  const old = (f) => sh(`git show 6837131:public/${f}`), oldApp = old('app.js'), oldHtml = old('index.html'), oldCss = old('styles.css');
  const O = await mk('Старый', 'chat-old', { route: async (p) => { await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/chat-old', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); } });
  const N = await mk('Новый', 'chat-old'); await open(N); await O.click('#bChat'); await O.waitForTimeout(500); check((await O.evaluate(() => document.querySelector('#chatInput').tagName)) === 'INPUT' && (await N.evaluate(() => document.querySelector('#chatInput').tagName)) === 'TEXTAREA', 'one page runs the previous client, one the new');
  await O.fill('#chatInput', 'от старого'); await O.press('#chatInput', 'Enter'); check(await N.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('от старого'), null, { timeout: 4000 }).then(() => true, () => false), 'new client receives the old one\'s message');
  await N.fill('#chatInput', 'от нового'); await N.type('#chatInput', ' и печатаю', { delay: 20 }); await N.press('#chatInput', 'Enter'); check(await O.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('от нового и печатаю'), null, { timeout: 4000 }).then(() => true, () => false), 'old client receives the new one\'s message (typing and history types are ignored)');
  await N.locator('#chatLog .msg').last().locator('.txt').click(); await N.click('#chatLog .msg.sel [data-act="reply"]'); await N.fill('#chatInput', 'ответ старому'); await N.press('#chatInput', 'Enter'); check(await O.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('ответ старому'), null, { timeout: 4000 }).then(() => true, () => false), 'a reply arrives as a plain message on the old client');
  await O.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'CHAT OK' : 'CHAT FAILED'); process.exit(ok ? 0 : 1);
