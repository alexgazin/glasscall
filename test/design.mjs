// Design QA: screenshots of every screen/state on desktop, phone and phone-landscape + axe-core accessibility audit (contrast, names, roles).
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright'); const AXE = require.resolve('axe-core/axe.min.js');
import { FAKE_SHARE } from './annot-lib.mjs';
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m'; const PORT = +process.env.PORT || 3130; const OUT = process.env.OUT || 'shots/design';
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800)); process.on('exit', () => srv.kill()); // (also when a step fails: a server left behind would answer the next run)
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox'] });
const VPS = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const issues = {}, PART = (process.env.PART || '').split(',').filter(Boolean), on = (n) => !PART.length || PART.includes(n); // PART=call,land,draw,book,marks,lesson runs some parts (the whole takes ~10 minutes)
const AXE_SRC = fs.readFileSync(AXE, 'utf8'); // injected through the debugger protocol: the page's CSP (script-src 'self') rightly refuses an inline <script>
const openChat = async (p) => { if (await p.isVisible('#bChat')) await p.click('#bChat'); else { await p.click('#bMore'); await p.click('#mChat'); } }; // mouse: the dock key; touch: More → Chat
const audit = async (page, name) => { await page.mouse.move(1, 1).catch(() => {}); await page.waitForTimeout(280); await page.evaluate(AXE_SRC); // (a tooltip over a key is transient and sits outside the landmarks: the pointer is parked in a corner first)
  const r = await page.evaluate(async () => { const x = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'], resultTypes: ['violations'] }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes.slice(0, 2).map((n) => (n.html || '').slice(0, 90) + ' :: ' + (n.any?.[0]?.message || n.failureSummary || '').slice(0, 110)) })); }); if (r.length) issues[name] = r; };
const mk = async (kind, name, room) => { const ctx = await b.newContext({ ...VPS[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = true; }); await ctx.addInitScript(FAKE_SHARE); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}${room}`); if (name) await p.fill('#lobbyName', name); return p; };
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
if (on('call')) for (const kind of ['desktop', 'phone']) {
  const h = await mk(kind, null, '/'); await h.waitForTimeout(700); await shot(h, `${kind}-1-home`); await audit(h, `${kind}-home`);
  const A = await mk(kind, 'Alex', '/r/design-1'); await A.waitForTimeout(1800); await shot(A, `${kind}-2-lobby`); await audit(A, `${kind}-lobby`);
  await A.click('.adv summary'); await A.waitForTimeout(300); await shot(A, `${kind}-3-lobby-more`);
  const B = await mk(kind, 'Masha', '/r/design-1'); const C = await mk('desktop', 'Dima', '/r/design-1');
  for (const p of [A, B, C]) { await p.click('#joinBtn'); await p.waitForTimeout(500); } await A.waitForTimeout(5500);
  await shot(A, `${kind}-4-call-3`); await audit(A, `${kind}-call`);
  await A.click('#bMic'); await A.click('#bCam'); await A.waitForTimeout(500); await shot(A, `${kind}-5-muted`); await A.click('#bMic'); await A.click('#bCam'); await A.waitForTimeout(400);
  await A.click('#bMore'); await A.waitForTimeout(300); await shot(A, `${kind}-6-menu`); await audit(A, `${kind}-menu`);
  await A.click('#mSettings'); await A.waitForTimeout(400); await shot(A, `${kind}-7-settings`); await audit(A, `${kind}-settings`); await A.click('#sheetClose');
  await openChat(A); await openChat(B); await B.fill('#chatInput', 'Привет! Меня видно?'); await B.press('#chatInput', 'Enter'); await A.waitForTimeout(500); await shot(A, `${kind}-8-chat`); await audit(A, `${kind}-chat`);
  // chat states: a reaction, a file card, a picture sent as a file, the open menu (shots + axe)
  await B.setInputFiles('#fAny', { name: 'zadanie.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + 'x'.repeat(30000)) }); await B.waitForFunction(() => document.querySelector('#chatSend').getAttribute('aria-disabled') === 'false'); await B.click('#chatSend');
  const png = await B.evaluate(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#fff'; g.font = '60px sans-serif'; g.fillText('x² + y² = r²', 80, 320); const bl = await new Promise((r) => c.toBlob(r, 'image/png')); return [...new Uint8Array(await bl.arrayBuffer())]; });
  await B.setInputFiles('#fPhoto', { name: 'доска.png', mimeType: 'image/png', buffer: Buffer.from(png) }); await B.waitForFunction(() => /\d+×\d+ · /.test(document.querySelector('#traySub').textContent), null, { timeout: 10000 }); await B.click('#trayAs'); await B.click('#chatSend');
  await A.waitForSelector('#chatLog .fcard.withimg'); await A.locator('#chatLog .msg').first().locator('.txt').click(); await A.click('#chatLog .msg.sel [data-rxp="👍"]'); await A.waitForTimeout(700);
  await shot(A, `${kind}-8b-chat-files`); await audit(A, `${kind}-chat-files`);
  await A.locator('#chatLog .fcard.withimg .fsub').last().click(); await A.waitForTimeout(350); await shot(A, `${kind}-8c-chat-menu`); await audit(A, `${kind}-chat-menu`); await A.keyboard.press('Escape');
  await A.click('#chatClose');
  await A.click('#bMore'); await A.click('#mFx'); await A.waitForTimeout(500); await shot(A, `${kind}-9-effects`); await audit(A, `${kind}-effects`); await A.click('#fxClose');
  await A.click('#bMore'); await A.click('#mStats'); await A.waitForTimeout(2500); await shot(A, `${kind}-10-stats`); await A.click('#statsClose');
  await A.click('.tile.self'); await A.waitForTimeout(700); await shot(A, `${kind}-10b-self-pinned`); await audit(A, `${kind}-self-pinned`); // yourself as the big picture: label, Back chip, zoom control
  await A.click('#bMore'); await A.click('#mZoom'); await A.waitForTimeout(600); await shot(A, `${kind}-10c-zoom`); await audit(A, `${kind}-zoom-pop`); await A.keyboard.press('Escape'); await A.evaluate(() => document.activeElement?.blur()); await A.mouse.move(700, 300); await A.waitForTimeout(900);
  await C.dblclick('#bLeave'); await A.waitForTimeout(1500); await shot(A, `${kind}-11-call-1on1`); await audit(A, `${kind}-self-big`); // the pin stays when someone leaves (1:1 on desktop: yourself as the big picture)
  await A.click('.tile.self .tile-foot .selfback'); await A.waitForTimeout(500);
  await A.evaluate(() => { window.__noIdle = false; }); await A.mouse.move(5, 5); await A.waitForTimeout(5200); await shot(A, `${kind}-12-idle`);
}
if (on('land')) { const L = await mk('land', 'Lio', '/r/design-2'); await L.waitForTimeout(1500); await shot(L, 'land-1-lobby'); await L.click('#joinBtn'); await L.waitForTimeout(1500); await shot(L, 'land-2-call'); await audit(L, 'land-call'); }
// shared drawing: the presenter's preview, a viewer's toolbar (desktop and phone), the "everyone can draw" switch, the whiteboard
if (on('draw')) for (const [pk, vk] of [['desktop', 'phone'], ['desktop', 'desktop'], ['desktop', 'land']]) {
  const room = `/r/design-draw-${vk}`, P = await mk(pk, 'Mia', room), V = await mk(vk, 'Ben', room); for (const p of [P, V]) { await p.click('#joinBtn'); await p.waitForTimeout(500); } await P.waitForTimeout(2500);
  await P.click('#bShare'); await V.waitForSelector('#deskRail .an-fab, .tile.share .an-fab', { timeout: 9000 }); await P.waitForTimeout(1500); await shot(P, `draw-${vk}-presenter`); await audit(P, `draw-${vk}-presenter`); await audit(V, `draw-${vk}-viewer-key`);
  await V.click('.an-fab'); await V.waitForSelector('.an-bar'); await V.waitForTimeout(500); await shot(V, `draw-${vk}-viewer-bar`); await audit(V, `draw-${vk}-viewer-bar`);
  { // the bin asks first (armed state), then clears and offers "Вернуть"
    const q = await V.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return [bb.left + sf.rect.x + sf.rect.w * 0.2, bb.top + sf.rect.y + sf.rect.h * 0.3, bb.left + sf.rect.x + sf.rect.w * 0.5, bb.top + sf.rect.y + sf.rect.h * 0.32]; });
    await V.mouse.move(q[0], q[1]); await V.mouse.down(); await V.mouse.move(q[2], q[3], { steps: 6 }); await V.mouse.up(); await V.waitForTimeout(300);
    const cmp = await V.evaluate(() => !!document.querySelector('.an-bar.an-compact')); if (cmp) { await V.click('.an-bar [data-act="fly:c"]'); await V.waitForTimeout(250); await shot(V, `draw-${vk}-flyout-colours`); await audit(V, `draw-${vk}-flyout-colours`); await V.click('.an-bar [data-act="fly:m"]'); await V.waitForTimeout(250); await shot(V, `draw-${vk}-flyout-more`); await audit(V, `draw-${vk}-flyout-more`); }
    await V.click('.an-bar [data-act="clear"]'); await V.waitForTimeout(250); await shot(V, `draw-${vk}-clear-asks`); await audit(V, `draw-${vk}-clear-asks`);
    await V.click('.an-bar [data-act="clear"]'); await V.waitForTimeout(500); await shot(V, `draw-${vk}-restore-toast`); await audit(V, `draw-${vk}-restore-toast`);
  }
  if (vk === 'desktop') { await P.click('.an-fab'); await P.waitForSelector('.an-bar'); await P.waitForTimeout(400); await audit(P, 'draw-presenter-bar'); await P.click('#anPerm'); await V.waitForTimeout(500); await shot(V, 'draw-desktop-perm-off'); await audit(V, 'draw-viewer-perm-off'); }
  if (pk === 'desktop' && vk === 'desktop') { // the lesson panel: idle, menu, folded, large faces, a viewer with the palette open
    await P.keyboard.press('Escape'); await P.waitForTimeout(300); await shot(P, 'desk-presenter-idle'); await audit(P, 'desk-presenter-idle'); await audit(V, 'desk-viewer-palette');
    await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await P.waitForTimeout(300); await shot(P, 'desk-presenter-menu'); await audit(P, 'desk-presenter-menu'); await P.keyboard.press('Escape'); await P.waitForTimeout(250);
    await P.keyboard.press('KeyB'); await P.waitForTimeout(800); await shot(P, 'desk-presenter-fold'); await audit(P, 'desk-presenter-fold'); await P.keyboard.press('KeyB'); await P.waitForTimeout(700);
    await P.click('#deskChip'); await P.click('#dmFaces [data-f="L"]'); await P.keyboard.press('Escape'); await P.waitForTimeout(900); await shot(P, 'desk-presenter-large'); await audit(P, 'desk-presenter-large');
    await P.click('#deskChip'); await P.click('#dmFaces [data-f="N"]'); await P.keyboard.press('Escape'); await P.waitForTimeout(700);
    await P.keyboard.press('KeyD'); await P.waitForTimeout(400); await audit(P, 'desk-presenter-drawing'); await P.keyboard.press('Escape'); await P.waitForTimeout(300);
  }
  if (vk !== 'desktop') { await V.keyboard.press('Escape').catch(() => {}); await P.click('#anPerm'); await V.waitForTimeout(700); await shot(V, `draw-${vk}-viewer-off`); await audit(V, `draw-${vk}-viewer-off`); await P.click('#anPerm'); await V.waitForTimeout(400); }
  await P.click('#stopShare'); await P.waitForTimeout(300); await P.evaluate(() => document.querySelector('#stopShare')?.click()); await P.waitForTimeout(800); await P.click('#bMore'); await P.click('#mBoard'); await P.waitForSelector('#deskRail .an-bar'); await P.waitForTimeout(600); await shot(P, `draw-${vk}-board-owner`); await audit(P, `draw-${vk}-board-owner`);
  await V.waitForSelector('#boardCard'); await V.waitForTimeout(400); await shot(V, `draw-${vk}-board-guest`); await audit(V, `draw-${vk}-board-guest`);
}

// the notebook: the offer on an empty board, the chooser, the page keys, the list, a student looking at another page (laptop, phone, phone on its side, tablet)
VPS.tablet = { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
if (on('book')) for (const k of ['desktop', 'phone', 'land', 'tablet']) {
  const room = `/r/design-book-${k}`, P = await mk(k, 'Mia', room), V = await mk(k, 'Ben', room); for (const p of [P, V]) { await p.click('#joinBtn'); await p.waitForTimeout(500); } await P.waitForTimeout(1500); await P.click('#bMore'); await P.click('#mBoard'); await P.waitForSelector('#bookStart'); await P.waitForTimeout(600); await shot(P, `book-${k}-empty`); await audit(P, `book-${k}-empty`);
  const pdf = fs.readFileSync(new URL('./fixtures/textbook.pdf', import.meta.url)).toString('base64'); await P.evaluate((d) => window.__glass.openOnBoard([new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], 'a.pdf', { type: 'application/pdf' })]), pdf); await P.waitForSelector('#imGrid .im-th canvas'); await P.waitForTimeout(700); await shot(P, `book-${k}-choose`); await audit(P, `book-${k}-choose`); await P.click('#pgImport [data-i="add"]');
  await V.waitForFunction(() => window.__glass.an().order.length === 6, null, { timeout: 30000 }); await P.waitForTimeout(3600); await shot(P, `book-${k}-leader`); await audit(P, `book-${k}-leader`); await P.click('#bookBar [data-b="a"]'); await P.waitForTimeout(900); await shot(P, `book-${k}-list`); await audit(P, `book-${k}-list`); await P.keyboard.press('Escape'); await V.click('#bookBar [data-b="n"]'); await V.waitForTimeout(900); await shot(V, `book-${k}-away`); await audit(V, `book-${k}-away`); await P.context().close(); await V.context().close();
}
// wave 1: the map of marks and the list (whole screen), the page chip, the phone's zoom chip, the phone board stage, the share menu with its new rows
if (on('marks')) {
  const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
  const P = await mk('desktop', 'Mia', '/r/design-w1'), V = await mk('phone', 'Ben', '/r/design-w1'); for (const p of [P, V]) { await p.click('#joinBtn'); await p.waitForTimeout(500); } await P.waitForTimeout(2500);
  await P.evaluate(() => { window.__surface = 'monitor'; localStorage.setItem('gc-shh', '9'); }); await P.click('#bShare'); await V.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await P.waitForTimeout(1500);
  await AN(V, (a) => a.setDrawing(true)); const q = await V.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return [bb.left + sf.rect.x + sf.rect.w * 0.2, bb.top + sf.rect.y + sf.rect.h * 0.3, bb.left + sf.rect.x + sf.rect.w * 0.5, bb.top + sf.rect.y + sf.rect.h * 0.32]; });
  const c = await V.context().newCDPSession(V); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q[0], y: q[1] }] }); for (let k = 1; k <= 6; k++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: q[0] + ((q[2] - q[0]) * k) / 6, y: q[1] + ((q[3] - q[1]) * k) / 6 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await P.waitForTimeout(900);
  await shot(P, 'w1-map-and-marks'); await audit(P, 'w1-map-and-marks');
  await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await P.waitForTimeout(300); await shot(P, 'w1-share-menu'); await audit(P, 'w1-share-menu'); await P.keyboard.press('Escape'); await P.waitForTimeout(250);
  // zoom chip on the phone
  const g = await V.evaluate(() => { const b = [...window.__glass.an().surfaces][0].box.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const two = (d) => [{ x: g.x - d / 2, y: g.y, id: 0 }, { x: g.x + d / 2, y: g.y, id: 1 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(60) }); for (let k = 1; k <= 6; k++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(60 + k * 20) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await V.waitForTimeout(500);
  await shot(V, 'w1-phone-zoomed'); await audit(V, 'w1-phone-zoomed');
  // the page chip: another shape
  await P.evaluate(() => { window.__surface = 'browser'; window.__shareW = 1000; window.__shareH = 1300; }); await P.click('#deskChip'); await P.click('#dmOther'); await P.waitForSelector('#pageChip:not([hidden])', { timeout: 8000 }); await P.waitForTimeout(400); await shot(P, 'w1-page-chip'); await audit(P, 'w1-page-chip');
  await P.click('#pageChip [data-a="keep"]'); await P.click('#stopShare'); await P.waitForTimeout(500); await P.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((x) => /Остановить|^Stop$/.test(x.textContent))?.click()); await P.waitForTimeout(1200);
  // the board on a phone: the stage, the compact keys
  // (round 2: only the host opens a board, so the host opens it and the phone shows it)
  await P.click('#bMore'); await P.click('#mBoard'); await V.waitForSelector('#boardSheet'); await V.waitForTimeout(900); await shot(V, 'w1-phone-board-stage'); await audit(V, 'w1-phone-board-stage');
  await V.evaluate(() => window.__glass.an().setDrawing(true)); await V.waitForTimeout(400); await shot(V, 'w1-phone-board-keys'); await audit(V, 'w1-phone-board-keys');
}

// wave 2: text and stickers (editor over the page, the bar of the selected object, stickers on the phone's flyout, the phone's editor above the keyboard), the timer and poll chips, the people list, a muted student
if (on('lesson')) {
  const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
  const where = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + sf.rect.w * nx, y: bb.top + sf.rect.y + sf.rect.h * ny }; }, [nx, ny]);
  const P = await mk('desktop', 'Mia', '/r/design-w2'), V = await mk('phone', 'Ben', '/r/design-w2'), S = await mk('desktop', 'Sam', '/r/design-w2'); for (const p of [P, V, S]) { await p.click('#joinBtn'); await p.waitForTimeout(500); } await P.waitForTimeout(2500);
  await P.evaluate(() => localStorage.setItem('gc-shh', '9')); await P.click('#bShare'); await V.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await S.waitForSelector('#deskRail .an-fab, .tile.share .an-fab', { timeout: 9000 }); await P.waitForTimeout(1500);
  for (const p of [V, S]) await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
  await AN(P, (a) => { a.setDrawing(true); a.setTool('t'); }); await P.waitForTimeout(300); const w = await where(P, 0.15, 0.55); await P.mouse.click(w.x, w.y); await P.waitForTimeout(300); await P.keyboard.insertText('Привет, мир!\nHello'); await P.waitForTimeout(250);
  await shot(P, 'w2-text-editing'); await audit(P, 'w2-text-editing'); await P.keyboard.press('Control+Enter'); await P.waitForTimeout(400); await shot(P, 'w2-text-selected'); await audit(P, 'w2-text-selected');
  await P.click('.an-bar [data-act="fly:s"]'); await P.waitForTimeout(250); await shot(P, 'w2-desk-sticker-card'); await audit(P, 'w2-desk-sticker-card'); await P.click('.an-flyS [data-act="k:s"]'); const w2 = await where(P, 0.7, 0.3); await P.mouse.click(w2.x, w2.y); await P.waitForTimeout(300); await P.click('.an-bar [data-act="fly:s"]'); await P.click('.an-flyS [data-act="k:c"]'); await P.mouse.click(w2.x + 120, w2.y + 60); await P.waitForTimeout(400); await AN(P, (a) => a.O.deselect()); await P.waitForTimeout(300); await shot(P, 'w2-desk-stickers'); await audit(P, 'w2-desk-stickers');
  // the phone: bar, flyout with stickers, selected object, editor above the keyboard
  await V.click('.tile.share .an-fab, .an-fab'); await V.waitForSelector('.an-bar.an-compact'); await V.waitForTimeout(400); await shot(V, 'w2-phone-bar'); await audit(V, 'w2-phone-bar');
  await V.click('.an-bar [data-act="fly:m"]'); await V.waitForTimeout(300); await shot(V, 'w2-phone-flyout'); await audit(V, 'w2-phone-flyout'); await V.click('.an-bar [data-act="fly:m"]');
  await V.click('.an-bar [data-act="t:t"]'); const vw = await where(V, 0.12, 0.7); const cdp = await V.context().newCDPSession(V); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [vw] }); await V.waitForTimeout(40); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await V.waitForSelector('.an-ted textarea'); await V.keyboard.insertText('Я здесь'); await V.waitForTimeout(300);
  await shot(V, 'w2-phone-editor'); await audit(V, 'w2-phone-editor'); await V.click('.an-ted-ok'); await V.waitForTimeout(400); await shot(V, 'w2-phone-selected'); await audit(V, 'w2-phone-selected');
  // the leader's helpers: the menu, a timer, a poll, the list of people; a muted student
  await P.keyboard.press('Escape'); await P.waitForTimeout(200); await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await P.click('#dmPeople'); await P.waitForTimeout(400); await shot(P, 'w2-share-menu-people'); await audit(P, 'w2-share-menu-people');
  await P.click('#dmPeopleList [data-mu]'); await P.waitForTimeout(500); await shot(P, 'w2-people-muted'); await audit(P, 'w2-people-muted'); await audit(S, 'w2-viewer-S'); await audit(V, 'w2-viewer-V');
  if (!(await P.evaluate(() => window.__glass.S.hostId === window.__glass.S.id && window.__glass.an().isMod()))) throw new Error('design: the leader of the lesson must be the host (the one who created the room): only the host or the board opener runs the timer and the poll');
  if (!(await P.isVisible('#deskMenu'))) { await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); }
  await P.click('#dmTimer [data-s="180"]'); await P.waitForSelector('#lessonChips .dk-tmr', { timeout: 6000 }); await P.click('#deskChip'); await P.waitForSelector('#deskMenu', { state: 'visible' }); await P.click('#dmPoll [data-n="3"]'); await P.waitForSelector('#lessonChips .dk-poll', { timeout: 6000 }); await P.waitForTimeout(600);
  await shot(P, 'w2-leader-chips'); await audit(P, 'w2-leader-chips'); await shot(V, 'w2-phone-chips'); await audit(V, 'w2-phone-chips'); await shot(S, 'w2-student-chips'); await audit(S, 'w2-student-chips');
  const sv = await S.evaluate(() => [...document.querySelectorAll('.dk-pv')].length); if (sv) { await S.click('.dk-pv[data-v="1"]'); await S.waitForTimeout(300); await shot(S, 'w2-student-voted'); await audit(S, 'w2-student-voted'); }
  // the poll as closed (the leader's labelled result, the student's "closed" with their own answer)
  await P.click('#lessonChips [data-l="pend"]'); await P.waitForTimeout(700); await shot(P, 'w3-leader-result'); await audit(P, 'w3-leader-result'); await shot(S, 'w3-student-closed'); await audit(S, 'w3-student-closed'); await audit(V, 'w3-phone-closed');
  await V.setViewportSize({ width: 844, height: 390 }); await V.waitForTimeout(800); await shot(V, 'w2-land-chips'); await audit(V, 'w2-land-chips');
}
fs.writeFileSync(`${OUT}/axe.json`, JSON.stringify(issues, null, 1)); console.log(Object.keys(issues).length ? JSON.stringify(issues, null, 1).slice(0, 6000) : 'axe: no violations');
await b.close(); srv.kill();
