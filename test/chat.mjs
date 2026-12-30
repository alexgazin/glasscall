// Chat test: names, reply + jump, edit/delete (server-enforced), history for late joiners, typing, @mentions, safe links, grouping, presence, reactions, emoji, composer, a stale client.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import WebSocket from 'ws';
import { oldAmbient } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3191; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, MAX_PEERS: '20' }, stdio: 'ignore' }); await wait(900); // (20 seats: the reaction cap needs more than eight people)
const VPORT = PORT + 1; let vsrv = null; const startV = async (build) => { vsrv = spawn('node', ['server.js'], { env: { ...process.env, PORT: VPORT, BUILD_ID: build }, stdio: 'ignore' }); await wait(900); }; const stopV = async () => { if (vsrv) { vsrv.kill(); await new Promise((r) => vsrv.once('exit', r)); vsrv = null; await wait(150); } };
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const mk = async (name, room, { route, viewport = { width: 1280, height: 800 }, port = PORT } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); if (route) await route(p);
  await p.goto(`http://localhost:${port}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p;
};
const open = async (p) => { if ((await p.getAttribute('#chat', 'data-open')) !== 'true') { await p.waitForSelector('#chat', { state: 'hidden' }).catch(() => {}); await p.click('#bChat'); } await p.waitForSelector('#chat[data-open="true"]'); };
const log = (p) => p.innerText('#chatLog'); const idOf = (p) => p.evaluate(() => window.__glass.S.id);
const say = async (p, text) => { await open(p); await p.fill('#chatInput', text); await p.press('#chatInput', 'Enter'); };
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); } return false; };
const conn = (room, id, name = id, extra = {}, port = PORT, headers = {}) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${port}/ws`, { headers }); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 2, ...extra })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
let xff = 0; const connRx = (room, id, name = id) => conn(room, id, name, { rx: 1 }, PORT, { 'x-forwarded-for': `10.9.${(++xff >> 8) & 255}.${xff & 255}` }); // a page that speaks the one-reaction protocol
const SHOTS = '/tmp/claude-0/s/107279260170/scratchpad/design/chatfix-shots'; execSync(`mkdir -p ${SHOTS}`);
const J = (w, o) => w.send(JSON.stringify(o)); const all = (w, t) => w.msgs.filter((m) => m.type === t);
try {
  const A = await mk('Алекс', 'chat-1'), B = await mk('Маша', 'chat-1'); await A.waitForTimeout(1500);
  await open(A); await open(B);
  check((await A.innerText('#chatEmpty')).includes('исчезают'), 'empty state says messages disappear when the call ends');
  // names, presence, enter / shift+enter, multi-line
  await A.fill('#chatInput', 'привет'); await A.press('#chatInput', 'Enter'); await B.waitForFunction(() => document.querySelector('#chatLog .msg'));
  check((await B.innerText('#chatLog .msg .who b')) === 'Алекс' && (await A.innerText('#chatLog .msg .who b')) === 'Вы', 'author name on the message (others see the name, you see "Вы")');
  check((await log(A)).replace(/\u00a0/g, ' ').includes('Маша в звонке'), 'presence line: "Участник Маша в звонке" (no gendered verb)');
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
  check((await aFirst.locator('.rx').getAttribute('data-rx')) === '👍' && /r\/thumb\.webp$/.test(await aFirst.locator('.rx img').getAttribute('src')), 'reaction syncs to the author, as a drawn sticker');
  await B.locator('#chatLog .msg').nth(0).locator('.txt').click(); await B.click('#chatLog .msg.sel [data-rxmore]'); check((await B.locator('#chatLog .msg.sel .rx-more button').count()) === 24, 'the "…" opens 24 emoji'); await B.click('#chatLog .msg.sel .rx-more [data-rxp="🎉"]');
  check(await until(async () => (await aFirst.locator('.rx').count()) === 1 && (await aFirst.locator('.rx').getAttribute('data-rx')) === '🎉'), 'one reaction per person: a second emoji from B REPLACES the first (one chip, now 🎉)'); await B.locator('#chatLog .msg').nth(0).locator('.txt').click(); await B.waitForTimeout(100); if (await B.locator('#chatLog .msg.sel').count()) await B.keyboard.press('Escape');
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
  const C = await mk('Дима', 'chat-1'); await open(C); await wait(2500); await Promise.all([B.type('#chatInput', 'у', { delay: 30 }), C.type('#chatInput', 'ка', { delay: 30 })]); /* (she goes on typing: opening a third page can take longer than the sign lives) */ let two = ''; check(await until(async () => /^(Маша, Дима|Дима, Маша) печатают…$/.test(two = await A.innerText('#chatTyping')), 3000), 'typing indicator for two people (' + two + ')'); /* (both start at once: whichever is heard first stands first) */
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
  // ============ ONE REACTION PER PERSON ============
  // the server decides: a second emoji from one seat replaces the first, the same again takes it back; a page of the older kind (no rx flag) is sent the same thing as toggles
  const R1 = await connRx('rx-1', 'p1', 'П1'), R2 = await connRx('rx-1', 'p2', 'П2'), OLD = await conn('rx-1', 'p3', 'Старый'); J(R1, { type: 'chat', text: 'цель' }); await wait(300); const rid = all(R2, 'chat')[0].id;
  J(R2, { type: 'chat-react', id: rid, emoji: '👍' }); J(R2, { type: 'chat-react', id: rid, emoji: '🎉' }); await wait(300);
  const rxm = all(R1, 'chat-rx').filter((m) => m.from === 'p2'); check(rxm.length === 2 && rxm[0].emoji === '👍' && rxm[1].emoji === '🎉' && rxm.every((m) => m.id === rid), 'two reactions from one seat: the server answers with the RESULT each time (👍, then 🎉 replacing it)');
  check(all(R1, 'chat-react').length === 0, 'a page that speaks the new protocol is not sent the old toggle message');
  const late1 = await connRx('rx-1', 'p4', 'П4'); const hm1 = all(late1, 'chat-history')[0].msgs.find((m) => m.id === rid); check(JSON.stringify(hm1.rx) === JSON.stringify([['🎉', ['p2']]]), 'history after joining follows the same rule: one emoji for that person');
  J(R1, { type: 'chat-react', id: rid, emoji: '🎉' }); await wait(250); const hm2 = all(await connRx('rx-1', 'p5', 'П5'), 'chat-history')[0].msgs.find((m) => m.id === rid); check(JSON.stringify(hm2.rx) === JSON.stringify([['🎉', ['p2', 'p1']]]), 'another person on the same emoji: counted once each');
  J(R2, { type: 'chat-react', id: rid, emoji: '🎉' }); await wait(250); check(all(R1, 'chat-rx').pop().emoji === null && all(R1, 'chat-rx').pop().from === 'p2', 'the same emoji again takes it back (emoji: null)');
  check(all(OLD, 'chat-rx').length === 0 && all(OLD, 'chat-react').map((m) => m.from + m.emoji).join() === 'p2👍,p2👍,p2🎉,p1🎉,p2🎉', 'a page of the older kind gets toggles that add up to the same result (replace = take back + add)');
  J(OLD, { type: 'chat-react', id: rid, emoji: '😮' }); J(OLD, { type: 'chat-react', id: rid, emoji: '😮' }); J(OLD, { type: 'chat-react', id: rid, emoji: '🔥' }); await wait(300);
  const hm3 = all(await connRx('rx-1', 'p6', 'П6'), 'chat-history')[0].msgs.find((m) => m.id === rid); check(JSON.stringify(hm3.rx) === JSON.stringify([['🎉', ['p1']], ['🔥', ['p3']]]), 'an older page that toggles still gets the one-per-person rule (😮 on, 😮 off, 🔥 on)');
  J(R2, { type: 'chat-react', id: 999999, emoji: '👍' }); await wait(200); const ghost = all(R1, 'chat-rx').pop(); check(ghost.id === 999999 && ghost.tog === 1, 'a message the room no longer keeps is relayed as a toggle for the pages to apply to what they hold');
  // the cap of distinct emoji on one message (12) holds
  const CAP = []; for (let i = 0; i < 13; i++) CAP.push(await connRx('rx-cap', 'q' + i, 'Q' + i)); J(CAP[0], { type: 'chat', text: 'много' }); await wait(300); const cid = all(CAP[1], 'chat')[0].id;
  const E12 = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '👏', '🤔', '✅', '🚀', '💯']; for (let i = 0; i < 13; i++) J(CAP[i], { type: 'chat-react', id: cid, emoji: E12[i] }); await wait(500);
  const capH = all(await connRx('rx-cap', 'q99', 'Q99'), 'chat-history')[0].msgs.find((m) => m.id === cid); check(capH.rx.length === 12 && !capH.rx.some(([e]) => e === '💯'), 'at most 12 different emoji on one message: the 13th is refused'); J(CAP[0], { type: 'chat-react', id: cid, emoji: '💯' }); await wait(300);
  const capH2 = all(await connRx('rx-cap', 'q98', 'Q98'), 'chat-history')[0].msgs.find((m) => m.id === cid); check(capH2.rx.length === 12 && capH2.rx.some(([e]) => e === '💯') && !capH2.rx.some(([e]) => e === '👍'), 'replacing the only holder of an emoji frees its slot (👍 -> 💯)');
  for (const w of [R1, R2, OLD, late1, ...CAP]) w.close();
  // the page: replace, take back, no empty rows, the picker floats
  const A2 = await mk('Алекс', 'chat-rx'), B2 = await mk('Маша', 'chat-rx'); await A2.waitForTimeout(1200); await say(A2, 'цель'); await say(A2, 'второе сообщение'); await open(B2); await B2.waitForFunction(() => document.querySelectorAll('#chatLog .msg').length >= 2);
  const msg0 = B2.locator('#chatLog .msg').nth(0), pickRx = async (p, e) => { await p.locator('#chatLog .msg').nth(0).locator('.txt').click(); await p.click(`#chatLog .msg.sel [data-rxp="${e}"]`); };
  const chips = (p) => p.evaluate(() => [...document.querySelectorAll('#chatLog .msg')[0].querySelectorAll('.rx')].map((c) => c.dataset.rx + ':' + c.lastChild.textContent + ':' + c.getAttribute('aria-pressed')).join(' '));
  await pickRx(B2, '👍'); check(await until(async () => (await chips(B2)) === '👍:1:true' && (await chips(A2)) === '👍:1:false'), 'a reaction: one chip, pressed for its author, not for the others');
  await pickRx(B2, '😂'); check(await until(async () => (await chips(B2)) === '😂:1:true' && (await chips(A2)) === '😂:1:false'), 'another emoji replaces it on both pages');
  await B2.locator('#chatLog .msg').nth(0).locator('.txt').click(); check((await B2.getAttribute('#chatLog .msg.sel [data-rxp="😂"]', 'aria-pressed')) === 'true' && (await B2.getAttribute('#chatLog .msg.sel [data-rxp="👍"]', 'aria-pressed')) === 'false', 'the picker shows which emoji is yours'); await B2.keyboard.press('Escape');
  await B2.click('#chatLog .msg >> nth=0 >> .rx'); check(await until(async () => (await chips(B2)) === '' && (await chips(A2)) === ''), 'tapping your own chip takes the reaction back');
  check(await B2.evaluate(() => [...document.querySelectorAll('#chatLog .msg:not(.deleted)')].every((m) => { const b = m.querySelector('.rxs'); return !b || b.children.length > 0 || b.getBoundingClientRect().height === 0; })), 'an empty reaction row takes no height');
  // spacing with a crowd: 11 people, 11 different emoji (wrapped rows)
  const crowd = []; for (let i = 0; i < 11; i++) crowd.push(await connRx('chat-rx', 'cr' + i, 'К' + i)); const emo11 = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '👏', '🤔', '✅']; const mid0 = await A2.evaluate(() => document.querySelector('#chatLog .msg').dataset.mid);
  crowd.forEach((w, i) => J(w, { type: 'chat-react', id: +mid0, emoji: emo11[i] })); await A2.waitForFunction(() => document.querySelectorAll('#chatLog .msg')[0].querySelectorAll('.rx').length === 11, null, { timeout: 5000 }); await wait(450); // (the chips fade in: measure when they have settled)
  const geo = (p) => p.evaluate(async () => { await Promise.all(document.querySelector('#chatLog').getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0))); /* (a slow machine is still in the middle of the movement) */ const m = document.querySelectorAll('#chatLog .msg')[0], tb = m.querySelector('.txt').getBoundingClientRect(), rb = m.querySelector('.rxs').getBoundingClientRect(), cs = [...m.querySelectorAll('.rx')].map((c) => c.getBoundingClientRect()), tops = [...new Set(cs.map((c) => Math.round(c.top)))]; return { gap: Math.round(rb.top - tb.bottom), h: [...new Set(cs.map((c) => Math.round(c.height)))], pitch: tops.slice(1).map((t, i) => t - tops[i]), rows: tops.length, hs: Math.round(rb.height), lastGap: Math.round(document.querySelectorAll('#chatLog .msg')[1].getBoundingClientRect().top - rb.bottom) }; });
  const gd = await geo(A2); check(gd.gap >= 2 && gd.gap <= 8 && gd.h.join() === '36' && gd.pitch.every((x) => x === 44) && gd.rows >= 2 && gd.hs === 36 * gd.rows + 8 * (gd.rows - 1), `desktop: the chips sit ${gd.gap}px under the bubble, all 36px high, rows 44px apart (${JSON.stringify(gd)})`);
  const PH = await mk('Тач', 'chat-rx', { viewport: { width: 390, height: 844 } }); await PH.waitForTimeout(800); await open(PH); await PH.waitForFunction(() => document.querySelectorAll('#chatLog .msg')[0]?.querySelectorAll('.rx').length === 11, null, { timeout: 5000 }); await wait(450);
  const gp = await geo(PH); check(gp.gap >= 2 && gp.gap <= 8 && gp.h.join() === '36' && gp.pitch.every((x) => x === 44), `phone 390x844: ${gp.gap}px under the bubble, 36px chips, ${gp.rows} rows 44px apart`);
  // the picker stands in the line of things since DESIGN.md sec. 3 (before, it floated over the next message and cut its words): the message that was pressed keeps its shape, what stood below it goes down by exactly the picker, and no word is covered
  const lie = (p) => p.evaluate(() => { const m = document.querySelectorAll('#chatLog .msg'), R = (e) => e.getBoundingClientRect(), t = R(m[0].querySelector('.txt')), r = R(m[0].querySelector('.rxs')), u = m[0].querySelector('.msg-menu'), q = u && u.checkVisibility() ? R(u) : null; return { own: [t.width, t.height, r.top - t.top, r.height].map(Math.round).join(), next: Math.round(R(m[1]).top - t.top), menu: q && [q.left, q.right, q.top - r.bottom, R(m[1]).top - q.bottom].map(Math.round) }; }); const t1 = await lie(PH);
  await PH.locator('#chatLog .msg').nth(0).locator('.txt').click(); await PH.waitForSelector('#chatLog .msg.sel .msg-menu', { state: 'visible' }); await wait(300); const t2 = await lie(PH);
  check(t1.own === t2.own && t2.menu[2] >= 0 && t2.menu[3] >= 0, `opening the picker: the message keeps its shape, nothing is covered (${t1.own} -> ${t2.own}; ${t2.menu})`); check(t2.menu[0] >= 0 && t2.menu[1] <= 390, 'the picker stays inside the screen');
  await PH.click('#chatLog .msg.sel [data-rxmore]'); await wait(300); const t3 = await lie(PH); check(t3.own === t1.own && t3.menu[2] >= 0 && t3.menu[3] >= 0 && (await PH.locator('#chatLog .msg.sel .rx-more button').count()) === 24, 'the 24-emoji grid too: nothing is covered ' + t3.menu); await PH.keyboard.press('Escape'); await wait(300); check((await lie(PH)).next === t1.next, 'closed: everything stands where it stood');
  await PH.screenshot({ path: SHOTS + '/phone-reactions.png' }); await A2.screenshot({ path: SHOTS + '/desktop-reactions.png' });
  for (const w of crowd) w.close(); await PH.close();
  // ============ THE NEW-VERSION PROMPT ============
  await startV('bA'); const vj = await (await fetch(`http://localhost:${VPORT}/api/version`)).json(), vh = await fetch(`http://localhost:${VPORT}/api/version`); const html = await (await fetch(`http://localhost:${VPORT}/r/x`)).text();
  check(vj.build === 'bA' && /no-store/.test(vh.headers.get('cache-control')) && new RegExp('name="glass-build" content="bA"').test(html) && !html.includes('__BUILD__'), '/api/version answers {build} without caching, and the page shell names its own build');
  const vr = await conn('ver-0', 'vr', 'В', {}, VPORT); check(all(vr, 'joined')[0]?.build === 'bA', "'joined' carries the build id"); vr.close();
  const V = await mk('Вера', 'ver-1', { port: VPORT }); await V.evaluate(() => { window.__mark = 7; }); const verSeen = () => V.evaluate(() => window.__glass.ver.seen);
  const nTo = () => V.evaluate(() => [...document.querySelectorAll('#toasts .toast')].filter((x) => /Доступна новая версия/.test(x.innerText)).length); check((await verSeen()) === 'bA' && (await nTo()) === 0, 'same build: no prompt');
  await V.evaluate(() => { window.__glass.ver.seen = ''; }); await stopV(); await startV('bA'); check(await until(async () => (await verSeen()) === 'bA', 25000), 'the page reconnected to a restarted server'); check((await nTo()) === 0, 'a restart with the SAME build does not prompt');
  await V.evaluate(() => { window.__glass.ver.seen = ''; }); await stopV(); await startV('bB'); check(await until(async () => (await verSeen()) === 'bB', 25000), 'the page reconnected to the new build');
  check(await until(async () => (await nTo()) === 1, 4000), 'a different build: a calm "Доступна новая версия" appears'); const tt = await V.innerText('#toasts .toast'); check(/Обновить/.test(tt) && /переписка сохранится/.test(tt.replace(/\u00a0/g, ' ')), 'it offers "Обновить" and says the room and chat are kept');
  check((await V.evaluate(() => window.__mark)) === 7 && (await V.evaluate(() => window.__glass.S.live)), 'it does not reload the page by itself, the call stays');
  await V.click('#toasts .toast .btn.primary'); await V.waitForFunction(() => window.__mark === undefined, null, { timeout: 8000 }); await V.waitForSelector('#lobbyName'); check((await V.evaluate(() => document.querySelector('meta[name="glass-build"]').content)) === 'bB' && (await nTo()) === 0, '"Обновить" reloads onto the new build (room kept in the URL) and the prompt is gone');
  await stopV(); await startV('bC'); await V.evaluate(() => window.__glass.verCheck()); check(await until(async () => (await nTo()) === 1, 4000), 'the periodic check (fetch /api/version) finds it too, even before joining'); await stopV();
  // touch: swipe right = reply
  const T = await mk('Тач', 'chat-1', { viewport: { width: 390, height: 844 } }); await open(T); await T.waitForSelector('#chatLog .msg:not(.deleted) .txt');
  await T.evaluate(() => { const el = [...document.querySelectorAll('#chatLog .msg:not(.deleted)')].pop(), r = el.querySelector('.txt').getBoundingClientRect(), ev = (type, dx) => el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles: true, clientX: r.left + 10 + dx, clientY: r.top + 5, pointerId: 1 })); ev('pointerdown', 0); ev('pointermove', 20); ev('pointermove', 100); ev('pointerup', 100); });
  check(await T.isVisible('#chatCtx'), 'swipe right on a message starts a reply'); await T.keyboard.press('Escape'); check(!(await T.isVisible('#chatCtx')), 'Esc cancels it');
  await T.close();
  // a stale client (the previous version of the whole page) keeps chatting with a new one
  const old = (f) => sh(`git show 6837131:public/${f}`), oldApp = old('app.js'), oldHtml = old('index.html'), oldCss = old('styles.css');
  const O = await mk('Старый', 'chat-old', { route: async (p) => { await p.route('**/ambient.js*', oldAmbient); await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/chat-old', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); } });
  const N = await mk('Новый', 'chat-old'); await open(N); await O.click('#bChat'); await O.waitForTimeout(500); check((await O.evaluate(() => document.querySelector('#chatInput').tagName)) === 'INPUT' && (await N.evaluate(() => document.querySelector('#chatInput').tagName)) === 'TEXTAREA', 'one page runs the previous client, one the new');
  await O.fill('#chatInput', 'от старого'); await O.press('#chatInput', 'Enter'); check(await N.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('от старого'), null, { timeout: 4000 }).then(() => true, () => false), 'new client receives the old one\'s message');
  await N.fill('#chatInput', 'от нового'); await N.type('#chatInput', ' и печатаю', { delay: 20 }); await N.press('#chatInput', 'Enter'); check(await O.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('от нового и печатаю'), null, { timeout: 4000 }).then(() => true, () => false), 'old client receives the new one\'s message (typing and history types are ignored)');
  await N.locator('#chatLog .msg').last().locator('.txt').click(); await N.click('#chatLog .msg.sel [data-act="reply"]'); await N.fill('#chatInput', 'ответ старому'); await N.press('#chatInput', 'Enter'); check(await O.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('ответ старому'), null, { timeout: 4000 }).then(() => true, () => false), 'a reply arrives as a plain message on the old client');
  await O.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); vsrv?.kill(); console.log(ok ? 'CHAT OK' : 'CHAT FAILED'); process.exit(ok ? 0 : 1);
