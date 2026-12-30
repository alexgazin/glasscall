// Shared drawing test: strokes over a screen share (viewer -> presenter + a third viewer, presenter -> viewer), a phone-sized viewer, laser, undo / erase / clear rules,
// the "everyone can draw" switch (UI and server), late joiners, a socket gap, share stop, the whiteboard, server caps and identity rules (raw sockets), an old client,
// drawing mode not hijacking taps, coordinates after a resize / rotation, the presenter's preview (tab / real screen capture), and the face-window layout while someone presents.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import WebSocket from 'ws';
import { oldAmbient } from './annot-lib.mjs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3197; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TOK = 'test-admin-token-0123456789abcdef'; // (the kill switch endpoint exists only when ADMIN_TOKEN is set)
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, ADMIN_TOKEN: TOK }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, touch = false, stub = true, route, scale = 1 } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { deviceScaleFactor: scale }) });
  await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); if (route) await route(p);
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.nm = name; return p;
};
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const idOf = (p) => p.evaluate(() => window.__glass.S.id);
const nStrokes = (p, own) => AN(p, (a, own) => (a ? a.count(own) : -1), own);
const sess = (p) => AN(p, (a) => (a?.sess ? { ...a.sess } : null));
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const ink = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; if (!sf) return null; a.measure(sf); const x0 = Math.round((sf.rect.x + nx * sf.rect.w) * sf.dpr), y0 = Math.round((sf.rect.y + ny * sf.rect.h) * sf.dpr), d = sf.ctx.getImageData(x0 - 3, y0 - 3, 7, 7).data; const sc = (i) => d[i + 3] * 1000 + Math.abs(d[i] - 241) + Math.abs(d[i + 1] - 235) + Math.abs(d[i + 2] - 222); let best = 0; for (let i = 0; i < d.length; i += 4) if (sc(i) > sc(best)) best = i; return [...d.slice(best, best + 4)]; }, [nx, ny]); // (the most inky pixel within 3 px (opaque, and far from the paper colour): a thin line is anti-aliased and its sizes differ per window)
const near = (px, rgb, tol = 40) => px && px[3] > 200 && px.slice(0, 3).every((v, i) => Math.abs(v - rgb[i]) <= tol);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const drawing = async (p, on = true) => { if ((await AN(p, (a) => a.drawing)) !== on) { await p.keyboard.press('KeyD'); await until(async () => (await AN(p, (a) => a.drawing)) === on, 2000); } };
const tool = (p, id) => p.click(`.an-bar [data-act="t:${id}"]`);
const clearBin = async (p) => { await p.click('.an-bar [data-act="clear"]'); await p.waitForSelector('.an-bar .an-cl.armed', { timeout: 2000 }); await p.click('.an-bar [data-act="clear"]'); }; // two taps: the first only asks
const stopShareOk = async (p) => { await p.click('#stopShare'); await wait(200); await p.evaluate(() => { const b = [...document.querySelectorAll('.toast .btn.primary')].find((x) => x.textContent.includes('Остановить')); b?.click(); }); }; // a share with ink asks first
const stroke = async (p, pts, { tool: t = 'p', up = true, steps = 6 } = {}) => {
  await drawing(p); await tool(p, t); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1]));
  await p.mouse.move(P[0].x, P[0].y); await p.mouse.down(); for (let i = 1; i < P.length; i++) await p.mouse.move(P[i].x, P[i].y, { steps }); if (up) await p.mouse.up();
};
const cdpTouch = async (p, pts) => { const c = await p.context().newCDPSession(p); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1]));
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: P[0].x, y: P[0].y }] });
  for (let i = 1; i < P.length; i++) for (let k = 1; k <= 4; k++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: P[i - 1].x + ((P[i].x - P[i - 1].x) * k) / 4, y: P[i - 1].y + ((P[i].y - P[i - 1].y) * k) / 4 }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); };
let xffN = 0; const conn = (room, id, name = id, extra = {}) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': `10.7.${(++xffN >> 8) & 255}.${xffN & 255}` } }); // (each raw socket has its own address: the join limit is per address)
  w.msgs = []; w.on('message', (d) => { const m = JSON.parse(d); w.msgs.push(m); if (m.type === 'joined') w.token = m.token; }); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 4, ...extra })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const an = (w, a) => w.msgs.filter((m) => m.type === 'an' && (!a || m.a === a));
const RED = hex('#d8403a'), BLUE = hex('#2f63c4'), GREEN = hex('#d99a1f');
const inter = (a, c) => a[0] < c[2] - 1 && a[2] > c[0] + 1 && a[1] < c[3] - 1 && a[3] > c[1] + 1;
const boxes = (p) => p.evaluate(() => { const r = (el) => { const x = el.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; }; const lead = document.querySelector('#presentCard, #boardCard, .tile.share'); const oth = [...document.querySelectorAll('#grid .tile')].filter((t) => t !== lead && !t.classList.contains('pip')).map(r);
  const a = window.__glass.an(), sf = a && [...a.surfaces][0], bar = document.querySelector('.an-bar'); let pic = null; if (sf) { a.measure(sf); const bb = sf.box.getBoundingClientRect(); pic = [bb.left + sf.rect.x, bb.top + sf.rect.y, bb.left + sf.rect.x + sf.rect.w, bb.top + sf.rect.y + sf.rect.h]; }
  return { lead: lead && r(lead), oth, pic, bar: bar && r(bar), vw: innerWidth, vh: innerHeight }; });
const layoutOk = (L, floats) => L.lead && L.oth.length > 0 && L.oth.every((o) => !inter(o, L.lead) && o[2] - o[0] > 38 && o[3] - o[1] > 38 && o[0] >= -1 && o[1] >= -1 && o[2] <= L.vw + 1 && o[3] <= L.vh + 1) && (floats || !L.bar || !L.pic || !inter(L.bar, L.pic));
const SH = '/tmp/claude-0/s/107279260170/scratchpad/annot/shots/';
try {
  // ---------- a lesson: Маша presents, Петя (desktop, other size) and Катя (a phone, portrait) watch ----------
  const A = await mk('Маша', 'an-1'), B = await mk('Петя', 'an-1', { viewport: { width: 1000, height: 760 } }), C = await mk('Катя', 'an-1', { viewport: { width: 390, height: 844 }, touch: true });
  await wait(1200);
  check((await A.evaluate(() => window.__glass.an())) === null && (await B.evaluate(() => window.__glass.an())) === null, 'the drawing module is not loaded before a share or a board starts');
  await A.click('#bShare'); check(await until(async () => (await sess(B))?.kind === 'share' && (await sess(C))?.kind === 'share' && (await sess(A))?.kind === 'share', 8000), 'a share starts a drawing session for everybody (owner = the presenter)');
  const aId = await idOf(A), bId = await idOf(B); check((await sess(B)).owner === aId && (await sess(B)).allow === true, 'the presenter owns it; everyone may draw by default');
  check(await until(async () => (await AN(B, (a) => a.surfaces.size)) === 1 && (await AN(C, (a) => a.surfaces.size)) === 1 && (await AN(A, (a) => a.surfaces.size)) === 1), 'a drawing layer on the viewers\' share tiles and on the presenter\'s preview');
  check(await B.isVisible('.an-fab') && await C.isVisible('.an-fab') && await A.isVisible('#deskRail .an-fab'), 'a "Рисовать" key for viewers and for the presenter');
  check((await B.evaluate(() => getComputedStyle(document.querySelector('.an-cv')).pointerEvents)) === 'none' && (await B.evaluate(() => getComputedStyle(document.querySelector('.an-cv')).touchAction)) === 'auto', 'not drawing: the layer lets every tap through and does not block scrolling (touch-action stays auto)');
  // taps are not hijacked while not drawing
  await B.mouse.click(...Object.values(await pos(B, 0.3, 0.4))); await wait(200); check((await nStrokes(B)) === 0, 'not in drawing mode: a click on the share draws nothing');
  const L1 = await boxes(C); check(layoutOk(L1), 'phone viewer, 1:1+: share is the lead and face tiles stay outside it and on screen');
  // viewer draws a circle around "horse" ("horse" is at ~0.09..0.30 x 0.31..0.42)
  await B.click('.an-fab'); check(await until(() => AN(B, (a) => a.drawing)), 'the key switches drawing mode on');
  check((await B.evaluate(() => getComputedStyle(document.querySelector('.an-cv')).touchAction)) === 'none' && (await B.isVisible('.an-bar')), 'drawing mode: touch-action none and the toolbar is there');
  await B.keyboard.press('Escape'); check(!(await AN(B, (a) => a.drawing)), 'Esc leaves drawing mode');
  await B.focus('.an-fab'); await B.keyboard.press('Enter'); check(await until(async () => (await B.evaluate(() => document.activeElement?.closest('.an-bar') !== null))), 'from the keyboard the key opens the toolbar and moves focus into it'); await B.keyboard.press('ArrowRight'); check(await B.evaluate(() => document.activeElement?.dataset.act !== 't:p'), 'arrow keys move along the toolbar'); await B.keyboard.press('Escape'); await B.keyboard.press('KeyD'); check(await AN(B, (a) => a.drawing), 'D toggles drawing mode');
  await wait(400); const LB = await boxes(B); check(layoutOk(LB), 'desktop viewer in drawing mode: toolbar is outside the picture, faces outside the share');
  await stroke(B, [[0.07, 0.3], [0.2, 0.3], [0.32, 0.3]], { tool: 'p' }); await stroke(B, [[0.32, 0.3], [0.2, 0.5], [0.07, 0.41], [0.07, 0.3]], { tool: 'p' }); await wait(600);
  check((await nStrokes(B, true)) === 2, 'strokes are created at once on the author\'s screen (optimistic)');
  const i3 = async () => [await ink(A, 0.2, 0.3), await ink(C, 0.2, 0.3), await ink(B, 0.2, 0.3)]; const ok3 = await until(async () => (await i3()).every((q) => near(q, BLUE))); if (!ok3) { console.log('ink', JSON.stringify(await i3())); for (const [n, pg] of [['A', A], ['B', B], ['C', C]]) { await pg.screenshot({ path: SH + 'dbg-first-' + n + '.png' }); console.log(n, JSON.stringify(await AN(pg, (a) => ({ s: a.surfaces.size, st: [...a.strokes.values()].map((x) => x.t + x.p.length), r: [...a.surfaces].map((sf) => [sf.rect, sf.W, sf.H, sf.dpr]) })))); } }
  check(ok3, 'Петя\'s stroke is at the same spot of the picture (0.20, 0.30) for the presenter\'s preview, the phone and himself, in his colour');
  const px = [await ink(A, 0.3, 0.3), await ink(C, 0.3, 0.3), await ink(B, 0.3, 0.3)]; check(px.every((q) => near(q, BLUE)), 'also at a second point, on three different tile sizes / aspects');
  check(!near(await ink(A, 0.6, 0.8), BLUE) && (await ink(A, 0.6, 0.8))[3] === 0, 'and nowhere else');
  // the name flag follows the pen on the others' screens, then goes
  await stroke(B, [[0.1, 0.7], [0.3, 0.72], [0.4, 0.75]], { up: false }); await wait(250);
  check(await until(async () => (await A.locator('.an-flag').count()) === 1 && (await A.innerText('.an-flag')) === 'Петя', 3000) && (await C.innerText('.an-flag')) === 'Петя', 'a name flag "Петя" follows the pen on the others\' screens while he draws');
  check((await A.evaluate(() => getComputedStyle(document.querySelector('.an-flag')).backgroundColor)) === 'rgb(47, 99, 196)', 'the flag has the pen\'s colour');
  await B.mouse.up(); check(await until(async () => (await A.locator('.an-flag').count()) === 0, 3500), 'the flag leaves after the pen is lifted');
  // presenter draws, viewer sees it
  await stroke(A, [[0.55, 0.2], [0.75, 0.42]], { tool: 'r' }); await wait(300);
  check(await until(async () => near(await ink(B, 0.65, 0.2), RED) && near(await ink(C, 0.65, 0.2), RED)), 'the presenter\'s rectangle shows on both viewers (red = seat 1)');
  await stroke(A, [[0.1, 0.9], [0.4, 0.9]], { tool: 'a' }); await wait(300); check(await until(async () => near(await ink(B, 0.25, 0.9), RED)), 'arrow tool');
  await stroke(B, [[0.45, 0.55], [0.6, 0.75]], { tool: 'o' }); check(await until(async () => near(await ink(A, 0.525, 0.55), BLUE) || near(await ink(A, 0.525, 0.75), BLUE) || near(await ink(A, 0.45, 0.65), BLUE)), 'ellipse tool (final geometry from corner to corner)');
  // highlighter is translucent
  await stroke(B, [[0.09, 0.2], [0.3, 0.2]], { tool: 'h' }); await wait(300); const hl = await ink(A, 0.2, 0.2); check(hl && hl[3] > 60 && hl[3] < 130, 'the highlighter is semi-transparent (alpha ' + (hl && hl[3]) + ')');
  // laser: seen by others, fades
  await drawing(B); await tool(B, 'l'); const lp = await pos(B, 0.8, 0.8); await B.mouse.move(lp.x, lp.y); await B.mouse.down(); await B.mouse.move(lp.x + 6, lp.y + 4, { steps: 3 }); await wait(200);
  check(await until(async () => (await ink(A, 0.8, 0.8))[3] > 30 || (await ink(A, 0.805, 0.805))[3] > 30), 'laser shows on the presenter\'s picture'); const nBefore = await nStrokes(A); await B.mouse.up();
  check(await until(async () => (await ink(A, 0.8, 0.8))[3] === 0 && (await ink(A, 0.805, 0.805))[3] === 0, 3000) && (await nStrokes(A)) === nBefore, 'the laser fades by itself (about 1.5 s) and leaves no stroke');
  // undo / erase only own; clear rules
  const before = await nStrokes(A); await tool(B, 'p');
  await stroke(B, [[0.1, 0.62], [0.3, 0.62]]); await wait(300); check((await nStrokes(A)) === before + 1, 'one more stroke at the presenter');
  await B.keyboard.press('Control+z'); await wait(300); check((await nStrokes(A)) === before && (await nStrokes(B)) === before, 'Ctrl+Z removes the author\'s last stroke for everybody');
  const mineB = await nStrokes(B, true), othersB = (await nStrokes(B)) - mineB;
  for (let i = 0; i < mineB + 2; i++) await B.keyboard.press('Control+z'); await wait(400); check((await nStrokes(B, true)) === 0 && (await nStrokes(B)) === othersB && (await nStrokes(A, true)) === othersB, 'undo walks back through own strokes only; the presenter\'s ink stays');
  await stroke(B, [[0.1, 0.9], [0.4, 0.9]], { tool: 'p' }); await wait(300); // a stroke of Петя crossing the presenter's arrow
  await tool(B, 'x'); const ap = await pos(B, 0.25, 0.9); await B.mouse.move(ap.x, ap.y - 2); await B.mouse.down(); await B.mouse.move(ap.x + 10, ap.y, { steps: 4 }); await B.mouse.up(); await wait(300);
  check((await nStrokes(B, true)) === 0 && near(await ink(A, 0.25, 0.9), RED, 60), 'the eraser removes the viewer\'s own stroke and leaves the presenter\'s arrow under it');
  const arrowP = await pos(B, 0.25, 0.9); await B.mouse.move(arrowP.x, arrowP.y); await B.mouse.down(); await B.mouse.move(arrowP.x + 14, arrowP.y, { steps: 4 }); await B.mouse.up(); await wait(300); check(near(await ink(A, 0.25, 0.9), RED, 60), 'erasing over somebody else\'s ink removes nothing');
  await stroke(B, [[0.1, 0.55], [0.3, 0.55]]); await wait(300); await clearBin(B); await wait(400);
  check((await nStrokes(B, true)) === 0 && (await nStrokes(A)) > 0 && (await nStrokes(A, true)) > 0, 'a viewer\'s "clear" removes only their own strokes');
  await stroke(B, [[0.1, 0.55], [0.3, 0.55]]); await wait(300); await drawing(A); await clearBin(A); await wait(500);
  check((await nStrokes(A)) === 0 && (await nStrokes(B)) === 0 && (await nStrokes(C)) === 0, 'the presenter\'s "clear" removes everybody\'s ink');
  // phone viewer draws with a finger (touch events) and the presenter sees it
  await C.click('.an-fab'); await until(() => AN(C, (a) => a.drawing)); await tool(C, 'p'); await cdpTouch(C, [[0.1, 0.62], [0.2, 0.64], [0.3, 0.62], [0.4, 0.66]]); await wait(500);
  check(await until(async () => (await nStrokes(A)) === 1 && near(await ink(A, 0.2, 0.64), GREEN, 60)), 'a finger on the phone draws; the presenter sees it at the same place (green = seat 3)');
  { const c = await C.context().newCDPSession(C), q = await pos(C, 0.5, 0.5); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [q] }); await wait(900); const menu = await C.isVisible('#tilePop'); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); check(!menu, 'while drawing, a finger held still on the picture is a pen at rest: it does not open the tile menu'); }
  await C.keyboard.press('Escape'); await C.click('.an-fab'); await until(() => AN(C, (a) => a.drawing));
  const LC = await boxes(C); check(layoutOk(LC) && LC.bar && LC.pic, 'phone portrait in drawing mode: toolbar band is below the picture, face tiles are separate and on screen');
  const bh = LC.bar[3] - LC.bar[1]; check(bh < 160 && LC.pic[2] - LC.pic[0] > 340, 'the toolbar takes a band of ' + Math.round(bh) + ' px and the picture keeps the full width');
  await C.screenshot({ path: SH + 'test-phone-draw.png' });
  // permission off: UI and server
  check((await A.getAttribute('#anPerm', 'aria-checked')) === 'true' && (await A.innerText('#anPerm')).includes('Все могут рисовать'), 'the presenter has a labelled switch "Все могут рисовать" (on), also outside drawing mode'); await A.click('#anPerm');
  check(await until(async () => (await sess(B))?.allow === false && (await sess(C))?.allow === false), 'the presenter\'s switch reaches everybody');
  check(await until(async () => !(await B.isVisible('.an-bar')) && !(await B.isVisible('.an-fab')) && !(await C.isVisible('.an-fab')) && !(await AN(C, (a) => a.drawing))), 'with "Everyone can draw" off viewers have no draw key and leave drawing mode');
  check(await A.isVisible('.an-bar') || await A.isVisible('#deskRail .an-fab'), 'the presenter still can');
  await stroke(A, [[0.1, 0.8], [0.2, 0.8]]); await wait(300); check((await nStrokes(B)) >= 1, 'strokes are still visible to viewers');
  check((await A.getAttribute('#anPerm', 'aria-checked')) === 'false', 'the switch shows off'); await A.click('#anPerm'); await until(async () => (await sess(B))?.allow === true); check(await B.isVisible('.an-fab'), 'turned on again: the key is back');
  // late joiner
  const D = await mk('Дима', 'an-1', { viewport: { width: 900, height: 700 } }); await wait(800);
  check(await until(async () => (await nStrokes(D)) === (await nStrokes(A)) && (await nStrokes(D)) >= 2), 'a late joiner gets the ink that is already there');
  check(await until(async () => near(await ink(D, 0.2, 0.64), GREEN, 60)), 'and sees it at the right place');
  // socket gap: C loses its socket, the presenter draws meanwhile
  await C.evaluate(() => window.__glass.S.ws.close()); await stroke(A, [[0.5, 0.95], [0.7, 0.95]]); await wait(100); const total = await nStrokes(A);
  check(await until(async () => (await nStrokes(C)) === total && near(await ink(C, 0.6, 0.95), RED), 9000), 'after a socket gap the phone has the whole current ink again (snapshot on resume)');
  // resize / rotate keep coordinates
  await B.setViewportSize({ width: 700, height: 900 }); await wait(500); check(near(await ink(B, 0.2, 0.64), GREEN, 60), 'a viewer window resized to another aspect keeps the ink on the same spot of the picture');
  if (!(await AN(C, (a) => a.drawing))) await C.click('.an-fab'); await C.setViewportSize({ width: 844, height: 390 }); await wait(900); check(near(await ink(C, 0.2, 0.64), GREEN, 60), 'a phone turned to landscape keeps it too');
  const LL = await boxes(C); const wide = LL.pic && (LL.pic[2] - LL.pic[0]) / LL.vw >= 0.75 && (LL.pic[3] - LL.pic[1]) / LL.vh >= 0.9; if (!(layoutOk(LL, true) && wide && LL.bar && LL.bar[0] >= LL.lead[0] - 1 && LL.bar[2] <= LL.lead[2] + 1)) console.log('land', JSON.stringify(LL)); check(layoutOk(LL, true) && wide && LL.bar && LL.bar[0] >= LL.lead[0] - 1 && LL.bar[2] <= LL.lead[2] + 1, 'phone landscape: the picture takes the screen (>= 75% of the width, full height), the compact keys float over it inside its tile, the faces are a strip outside the share');
  await C.screenshot({ path: SH + 'test-phone-land.png' });
  await C.setViewportSize({ width: 390, height: 844 }); await wait(500);
  // share stop clears everything
  await A.click('#stopShare'); check(await A.locator('.toast', { hasText: 'Пометки пропадут' }).count() === 1 && (await sess(B)) !== null, 'stopping a share that has ink on it asks first ("Пометки пропадут. Остановить?") and does not stop'); await stopShareOk(A); check(await until(async () => (await sess(B)) === null && (await sess(C)) === null && (await sess(D)) === null && (await sess(A)) === null), 'confirming ends the session for everybody');
  check((await nStrokes(B)) === 0 && (await B.locator('.an-cv, .an-bar, .an-fab').count()) === 0, 'and the ink and the controls are gone');
  await A.click('#bShare'); await until(async () => (await sess(B))?.kind === 'share'); check((await sess(B)).s > 1 && (await nStrokes(B)) === 0, 'a new share is a new, empty session');
  await A.click('#stopShare');

  // ---------- presenter preview: tab vs real screen ----------
  await A.evaluate(() => { window.__surface = 'monitor'; }); await A.click('#bShare'); await until(async () => !!(await A.$('#pv:not([hidden])')));
  check(await A.evaluate(() => document.querySelector('#presentCard').classList.contains('has-pv-s') && document.querySelector('#pv').classList.contains('is-map') && !document.querySelector('#pvStage video').srcObject), 'a whole screen gets a map of marks, not a live copy (hall of mirrors)');
  const pvw = await A.evaluate(() => document.querySelector('#pv').getBoundingClientRect().width); check(pvw <= 561 && pvw >= 200, 'the map is of a fixed, modest size (' + Math.round(pvw) + ' px)');
  check((await A.innerText('#pvHint')).includes('карта'), 'a short hint line says why');
  await A.click('#deskChip'); await A.click('#dmPic'); check(await A.evaluate(() => document.querySelector('#pv').hidden), 'the preview can be hidden (menu: Hide picture)'); await A.click('#deskChip'); check((await A.innerText('#dmPicL')) === 'Показать картинку', 'and the menu row then says Show picture'); await A.keyboard.press('Escape');
  await A.click('#stopShare'); await A.evaluate(() => { window.__surface = 'browser'; });
  await A.click('#bShare'); check(await until(async () => !!(await A.$('#presentCard.has-pv'))), 'a tab share gets the large preview again (and the hide choice resets per share)');
  const LA = await boxes(A); check(layoutOk(LA), 'presenter, large preview: face tiles outside the card');
  await A.click('#stopShare');
  // the real capture path (no stub): headless picks the whole screen
  const R = await mk('Настоящий', 'an-real', { stub: false }), R2 = await mk('Второй', 'an-real'); await wait(800); await R.click('#bShare'); await until(async () => !!(await R.$('#pv:not([hidden])')), 8000);
  const surf = await R.evaluate(() => window.__glass.S.screenTrack?.getSettings?.().displaySurface); check(!!surf && (surf !== 'browser' ? await R.evaluate(() => document.querySelector('#presentCard').classList.contains('has-pv-s')) : true), 'real getDisplayMedia (' + surf + '): preview mode follows the surface');
  check(await until(async () => (await sess(R2))?.kind === 'share'), 'a real capture starts a session too'); await R.click('#stopShare');
  await R.dblclick('#bLeave').catch(() => {}); await R2.dblclick('#bLeave').catch(() => {});

  // ---------- whiteboard ----------
  await A.click('#bShare').catch(() => {}); await A.click('#stopShare').catch(() => {}); await until(async () => (await sess(B)) === null);
  await A.click('#bMore'); await A.click('#mBoard'); check(await until(async () => (await sess(B))?.kind === 'board' && (await sess(C))?.kind === 'board' && (await sess(D))?.kind === 'board'), 'the whiteboard opens for everybody from More');
  check(await B.isVisible('#boardCard') && await C.isVisible('#boardCard') && !(await B.isVisible('#boardClose')) && await A.isVisible('#boardClose'), 'a board is the lead tile; only the opener sees "Close"');
  check(await A.isVisible('.an-bar') && !(await B.isVisible('.an-bar')) && await B.isVisible('.an-fab'), 'the opener starts in drawing mode, others get the key');
  await stroke(A, [[0.1, 0.3], [0.4, 0.3]], { tool: 'p' }); await wait(300); await stroke(B, [[0.1, 0.6], [0.4, 0.6]]); await wait(400);
  const bi = async () => [await ink(B, 0.25, 0.3), await ink(A, 0.25, 0.6), await ink(C, 0.25, 0.3)]; const okb = await until(async () => { const [x, y, z] = await bi(); return near(x, RED) && near(y, BLUE) && near(z, RED); }); if (!okb) { console.log('board px', JSON.stringify(await bi())); for (const [n, pg] of [['A', A], ['B', B], ['C', C]]) { await pg.screenshot({ path: SH + 'dbg-board-' + n + '.png' }); console.log(n, JSON.stringify(await AN(pg, (a) => ({ n: a.surfaces.size, k: [...a.surfaces].map((sf) => sf.kind + ':' + sf.box.id), st: [...a.strokes.values()].map((x) => x.from.slice(0, 4) + x.t + x.p.length) })))); } }
  check(okb, 'both draw on the board and everybody sees both');
  const paper = await ink(A, 0.9, 0.9); check(near(paper, hex('#fff3e0'), 6), 'the board is a sheet of paper (ivory) and the ink sits on it');
  check(await A.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0]; a.measure(sf); return Math.abs(sf.rect.w / sf.rect.h - a.sess.ar / 100) < 0.02; }), 'the board has the opener\'s aspect ratio for everybody');
  const LBd = await boxes(A); check(layoutOk(LBd), 'board: faces stay in the strip, toolbar below the paper');
  const LBc = await boxes(C); if (!layoutOk(LBc, true)) console.log('LBc', JSON.stringify(LBc)); check(layoutOk(LBc, true), 'board on a phone: same');
  await A.screenshot({ path: SH + 'test-board.png' });
  await A.click('#boardClose'); if (await A.isVisible('#ask')) await A.click('#askYes'); /* (something is drawn on it: the page asks first) */ check(await until(async () => (await sess(B)) === null && (await sess(D)) === null) && !(await B.isVisible('#boardCard')), 'closing the board closes it for everybody');
  // (changed on purpose, round 2: only the host opens a board; a guest may once the host allows it, and not within 20 s after the host closed one)
  await B.click('#bMore'); check(!(await B.isVisible('#mBoard')), 'a guest has no board row while the host has not allowed it'); await B.keyboard.press('Escape');
  await A.click('#bMore'); await A.click('#mProtect'); await A.click('#protBoard'); await A.click('#protSave'); await A.waitForTimeout(21500);
  await B.click('#bMore'); await B.click('#mBoard'); await until(async () => (await sess(A))?.kind === 'board'); await B.keyboard.press('Escape'); await stroke(B, [[0.1, 0.3], [0.3, 0.3]]);
  await C.click('#bMore'); check(!(await C.isVisible('#mBoard')), 'someone else\'s board has no "open" row for an ordinary member'); await C.keyboard.press('Escape'); await A.click('#bMore'); check((await A.isVisible('#mBoard')) && (await A.innerText('#mBoard')).includes('Закрыть'), 'but the host (the creator of the room) may close it'); await A.keyboard.press('Escape');
  const np0 = await A.evaluate(() => window.__glass.peers.size), ns0 = await AN(A, (a) => a.strokes.size); await B.dblclick('#bLeave'); const gone0 = await until(async () => (await A.evaluate(() => window.__glass.peers.size)) < np0, 6000); await wait(700);
  check(gone0 && ns0 > 0 && (await sess(A))?.kind === 'board' && (await AN(A, (a) => a.strokes.size)) === ns0, 'a board that a guest had opened stays with the host when the guest leaves, with everything on it');
  await A.click('#boardClose'); if (await A.isVisible('#ask')) await A.click('#askYes'); await until(async () => (await sess(A)) === null, 6000);
  await C.dblclick('#bLeave').catch(() => {}); await D.dblclick('#bLeave').catch(() => {});
  await A.click('#bShare'); await until(async () => (await sess(A))?.kind === 'share'); await A.click('#bMore'); check(!(await A.isVisible('#mBoard')), 'no whiteboard row while a screen is shared'); await A.keyboard.press('Escape'); await A.click('#stopShare').catch(() => {});

  // ---------- group layout while someone presents (faces stay visible) ----------
  const G1 = await mk('Ведущая', 'an-g'), G2 = await mk('Ученик 1', 'an-g'), G3 = await mk('Ученик 2', 'an-g', { viewport: { width: 390, height: 844 }, touch: true }); await wait(1500);
  await G1.click('#bShare'); await until(async () => (await sess(G2))?.kind === 'share' && !!(await G2.$('.tile.share')));
  const lg = [await boxes(G1), await boxes(G2), await boxes(G3)]; check(lg.every((l) => layoutOk(l) && l.oth.length >= 2), 'three people: the share leads for viewers, the presenter sees the preview card, and the other people\'s tiles stay visible beside / under it on desktop and phone');
  await G2.screenshot({ path: SH + 'test-group-viewer.png' }); await G1.screenshot({ path: SH + 'test-group-presenter.png' });
  await G1.click('#stopShare'); for (const g of [G1, G2, G3]) await g.dblclick('#bLeave').catch(() => {});

  // ---------- 1:1: faces while one person presents ----------
  for (const [nm, vp, touch] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 844 }, true]]) {
    const room = 'an-11' + nm, X = await mk('Ведущая', room), Y = await mk('Ученик', room, { viewport: vp, touch }); await wait(1200); await X.click('#bShare'); await until(async () => !!(await Y.$('.tile.share')) && (await sess(Y))?.kind === 'share', 8000); await wait(800);
    const lx = await boxes(X), ly = await boxes(Y);
    check(layoutOk(lx) && lx.oth.length === 2, '1:1 ' + nm + ' viewer / presenter: the presenter sees the other person in a window of their own, outside the preview');
    check(layoutOk(ly) && ly.oth.length === 2, '1:1 ' + nm + ' viewer: the share leads, the presenter\'s face and the viewer\'s own face stay in separate windows');
    check(await X.evaluate(() => { const t = [...document.querySelectorAll('#grid .tile:not(.self)')][0]; return !!t && t.querySelector('video').videoWidth > 0; }), '1:1 ' + nm + ': the presenter really sees the other person\'s picture (their camera keeps going)');
    await Y.click('.an-fab'); await wait(500); const ly2 = await boxes(Y); check(layoutOk(ly2) && ly2.bar && ly2.oth.length === 2, '1:1 ' + nm + ': with the toolbar open nothing overlaps');
    await X.click('#stopShare'); await X.dblclick('#bLeave').catch(() => {}); await Y.dblclick('#bLeave').catch(() => {});
  }

  // ---------- server: identities, permissions, caps, rate limits (raw sockets) ----------
  const P = await conn('an-raw', 'p1', 'Pres'), V = await conn('an-raw', 'v1', 'View'), V2 = await conn('an-raw', 'v2', 'View2');
  check(an(V, 'sess').length === 0 && an(V, 'off').length === 1, 'no session, nothing to draw on: a joiner is told so');
  J(P, { type: 'meta', name: 'Pres', state: { sharing: true } }); await wait(300); const s0 = an(V, 'sess').pop(); check(s0 && s0.kind === 'share' && s0.owner === 'p1' && s0.allow === true, 'the sender of state.sharing becomes the owner');
  const S0 = s0.s, ab = (w, o) => J(w, { type: 'an', s: S0, ...o });
  ab(V, { a: 'b', id: 'x1', t: 'p', c: '#3b8cff', w: 38, p: [100, 100], from: 'p1' }); ab(V, { a: 'p', id: 'x1', p: [10, 10, 10, 10] }); ab(V, { a: 'e', id: 'x1' }); await wait(200);
  const rb = an(P, 'b').pop(); check(rb && rb.from === 'v1' && rb.id === 'x1', 'the author is the seat that sent it, never a field of the message (forged "from" ignored)');
  check(an(P, 'p').length === 1 && an(P, 'e').length === 1 && an(V, 'b').length === 0, 'relayed to the others, not echoed to the sender');
  ab(P, { a: 'b', id: 'pp1', t: 'o', c: '#e5484d', w: 38, p: [500, 500] }); ab(P, { a: 'g', id: 'pp1', p: [900, 800] }); ab(P, { a: 'e', id: 'pp1' }); await wait(200);
  ab(V, { a: 'u', id: 'pp1', from: 'p1' }); ab(V, { a: 'cl', all: true }); await wait(200);
  check(an(P, 'u').length === 0, 'a viewer cannot undo somebody else\'s stroke (by id or by forging the author)');
  check(an(P, 'cl').pop() && !an(P, 'cl').pop().all, '"clear all" from a viewer is only a clear of their own strokes');
  J(V2, { type: 'an', s: S0, a: 'perm', allow: false }); await wait(150); check(an(P, 'sess').length === 1 && an(V2, 'sess').length === 1, 'a viewer cannot change the permission');
  const V3 = await conn('an-raw', 'v3', 'View3'); const snap = an(V3); check(snap.some((m) => m.a === 'sess' && m.snap) && snap.some((m) => m.a === 'bulk' && m.strokes.some((x) => x.id === 'pp1' && x.p.length === 4 && x.t === 'o')) && !snap.some((m) => m.a === 'bulk' && m.strokes.some((x) => x.id === 'x1')), 'a late joiner gets the session and the strokes still there (the viewer\'s own were cleared, the presenter\'s kept)');
  J(P, { type: 'an', s: S0, a: 'perm', allow: false }); await wait(150); const nb = an(P, 'b').length; ab(V, { a: 'b', id: 'x9', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); await wait(150); check(an(P, 'b').length === nb && an(V, 'sess').pop().allow === false, 'permission off: the server drops viewers\' strokes');
  ab(P, { a: 'b', id: 'pp2', t: 'p', c: '#e5484d', w: 38, p: [1, 1] }); await wait(100); check(an(V, 'b').some((m) => m.id === 'pp2'), 'the presenter can still draw'); J(P, { type: 'an', s: S0, a: 'perm', allow: true }); await wait(100);
  ab(V, { a: 'b', id: 'bad1', t: 'p', c: 'red', w: 38, p: [1, 1] }); ab(V, { a: 'b', id: 'bad2', t: 'z', c: '#3b8cff', w: 38, p: [1, 1] }); ab(V, { a: 'b', id: 'bad3', t: 'p', c: '#3b8cff', w: 38, p: [99999, 1] }); ab(V, { a: 'b', id: 'bad 4', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); J(V, { type: 'an', s: S0 + 5, a: 'b', id: 'bad5', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); await wait(200);
  check(!an(P, 'b').some((m) => m.id.startsWith('bad')), 'malformed begin messages (colour, tool, range, id, stale session) are refused');
  // caps: points per stroke
  ab(V, { a: 'b', id: 'long', t: 'p', c: '#3b8cff', w: 38, p: [0, 0] }); for (let i = 0; i < 30; i++) { ab(V, { a: 'p', id: 'long', p: Array.from({ length: 160 }, () => 1) }); await wait(12); } await wait(300);
  const V4 = await conn('an-raw', 'v4', 'View4'); const longS = an(V4, 'bulk').flatMap((m) => m.strokes).find((x) => x.id === 'long'); check(longS && longS.p.length / 2 <= 2000 && longS.p.length / 2 > 1900, 'a stroke is capped at 2000 points (' + (longS && longS.p.length / 2) + ')');
  ab(V, { a: 'p', id: 'long', p: [1, 1] }); // deltas that leave the frame are refused
  ab(V, { a: 'b', id: 'edge', t: 'p', c: '#3b8cff', w: 38, p: [9990, 9990] }); ab(V, { a: 'p', id: 'edge', p: [50, 50] }); await wait(150); const V5 = await conn('an-raw', 'v5', 'View5'); const edge = an(V5, 'bulk').flatMap((m) => m.strokes).find((x) => x.id === 'edge'); check(edge && edge.p.length === 2, 'points outside 0..10000 are refused');
  // caps: strokes per AUTHOR (oldest of their own first), strokes per room (whoever holds most first, moderators last), flood isolation
  const flood = async (w, tag, n, color = '#3b8cff') => { for (let i = 0; i < n; i++) { ab(w, { a: 'b', id: tag + i, t: 'p', c: color, w: 20, p: [i, i] }); if (i % 8 === 7) await wait(80); } };
  await flood(P, 'k', 340, '#e5484d'); await wait(500);
  const V6 = await conn('an-raw', 'v6', 'View6'); let kept = an(V6, 'bulk').flatMap((m) => m.strokes); const byP = kept.filter((x) => x.from === 'p1');
  check(byP.length === 160 && byP.some((x) => x.id === 'k339') && !byP.some((x) => x.id === 'k0') && !byP.some((x) => x.id === 'k179') && byP.some((x) => x.id === 'k180'), 'over a shared screen one author keeps at most 160 strokes, their OWN oldest go first (' + byP.length + ' kept of 340)');
  check(an(P, 'u').some((m) => m.from === 'p1' && m.id === 'k0' && m.ev === 1), 'the author is told about the eviction of their own stroke (ev:1: not an echo, the server\'s doing)');
  check(an(V, 'u').some((m) => m.from === 'p1' && m.id === 'k0'), 'and so is everybody else');
  const teacherK = 'k339';
  await flood(V2, 'm', 300); await wait(500);
  const V8 = await conn('an-raw', 'v8', 'View8'); kept = an(V8, 'bulk').flatMap((m) => m.strokes); J(V8, { type: 'bye' }); await wait(200); V8.close();
  check(kept.some((x) => x.from === 'p1' && x.id === teacherK) && kept.filter((x) => x.from === 'p1').length === 160 && kept.filter((x) => x.from === 'v2').length === 160, 'a student\'s 300-stroke flood leaves the presenter\'s ink alone (160 of the student\'s own kept)');
  const J2 = []; for (const [w, t] of [[V, 'a'], [V3, 'b'], [V4, 'c'], [V5, 'd']]) { J2.push(flood(w, t, 80)); } await Promise.all(J2); await wait(600);
  const V9 = await conn('an-raw', 'v9', 'View9'); kept = an(V9, 'bulk').flatMap((m) => m.strokes);
  check(kept.length <= 400 && kept.length >= 390 && kept.filter((x) => x.from === 'p1').length === 160, 'at most 400 strokes per room: a moderator\'s ink goes last (' + kept.length + ' kept, ' + kept.filter((x) => x.from === 'p1').length + ' of the presenter\'s)');
  check(an(V, 'u').length > 0, 'clients are told which strokes were dropped'); J(V9, { type: 'bye' }); await wait(200); V9.close();
  // the moderator erases ANY stroke (by key); a student cannot; the warning at 80% of the quota
  const vk = kept.find((x) => x.from === 'v2'); if (vk) { ab(V, { a: 'u', id: vk.id, who: 'v2' }); await wait(150); check(!an(P, 'u').some((m) => m.from === 'v2' && m.id === vk.id && m.by), 'a student cannot erase somebody else\'s stroke by naming the author'); ab(P, { a: 'u', id: vk.id, who: 'v2' }); await wait(200);
    check(an(V2, 'u').some((m) => m.from === 'v2' && m.id === vk.id && m.by === 'p1' && m.ev === 1) && an(V, 'u').some((m) => m.from === 'v2' && m.id === vk.id), 'the presenter (owner) erases a student\'s stroke: the student and the others are told'); } else check(false, 'no v2 stroke to erase');
  check(an(V2, 'warn').length >= 1 && an(V2, 'warn')[0].k === 'quota' && an(P, 'warn').length >= 1 && an(V6, 'warn').length === 0, 'an author is warned once when they near the quota (and nobody else is)');
  // isolation: a drawing flood does not delay chat, a chat flood does not stop drawing
  const nChat0 = V2.msgs.filter((m) => m.type === 'chat').length; for (let i = 0; i < 1000; i++) ab(V, { a: 'l', p: [i % 9000, 10] }); J(V2, { type: 'chat', text: 'во время потока' }); await wait(500);
  check(V2.msgs.filter((m) => m.type === 'chat').length === nChat0 + 1 && P.msgs.some((m) => m.type === 'chat' && m.text === 'во время потока'), 'chat from another member gets through while somebody floods drawing messages');
  const lasers = an(P, 'l').length; check(lasers > 50 && lasers < 700, 'the flood itself is cut by the drawing bucket (' + lasers + ' of 1000 relayed)');
  for (let i = 0; i < 300; i++) J(V2, { type: 'chat', text: 'флуд ' + i }); const nb2 = an(V3, 'b').length; ab(P, { a: 'b', id: 'after', t: 'p', c: '#e5484d', w: 20, p: [5, 5] }); await wait(400); check(an(V3, 'b').length === nb2 + 1, 'drawing still goes through while another member floods chat');
  // reconnect keeps / returns state
  const tok = V3.token; V3.terminate(); await wait(300); const V3b = await conn('an-raw', 'v3', 'View3', { token: tok, resume: true }); check(V3b.msgs.some((m) => m.type === 'joined' && m.resumed) && an(V3b, 'sess').length === 1 && an(V3b, 'bulk').length > 0, 'a resumed seat is sent the current drawing again');
  J(P, { type: 'meta', name: 'Pres', state: { sharing: false } }); await wait(300); check(an(V, 'off').length === 2 && an(V3b, 'off').length === 1, 'the share stopping ends the session for everybody');
  const V7 = await conn('an-raw', 'v7', 'View7'); check(an(V7, 'bulk').length === 0 && an(V7, 'off').length === 1, 'nothing is kept after the share: a joiner finds no ink');
  ab(V, { a: 'b', id: 'ghost', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); await wait(100); check(an(P, 'b').every((m) => m.id !== 'ghost'), 'messages for a session that is over are ignored');
  // board owner rules (raw)
  // (changed on purpose, round 2: a guest cannot open a board; the host (the creator, P) does)
  const nS = an(P, 'sess').length; J(V, { type: 'an', a: 'open', ar: 133 }); await wait(200); check(an(P, 'sess').length === nS && V.msgs.some((m) => m.type === 'mod-denied' && m.what === 'board'), 'a guest cannot open a board');
  J(P, { type: 'an', a: 'open', ar: 133 }); await wait(200); const bs = an(P, 'sess').pop(); check(bs.kind === 'board' && bs.owner === 'p1' && bs.ar === 133, 'whoever opens a board owns it (aspect ratio is theirs)');
  J(V2, { type: 'an', s: bs.s, a: 'close' }); await wait(150); check(an(P, 'off').length === 0 || an(P, 'sess').pop().kind === 'board', 'only the opener closes it');
  J(P, { type: 'meta', name: 'Pres', state: { sharing: true } }); await wait(250); check(an(V2, 'sess').pop().kind === 'share', 'a share replaces an open board');
  for (const w of [P, V, V2, V3b, V4, V5, V6, V7]) w.close();

  // ---------- Wave 0: ownership, host moderation, creator-bound host, undo of a clear, rejections, names (raw sockets) ----------
  { const nj = (w, n) => w.msgs.filter((m) => m.type === n); const as = (w, s, o) => J(w, { type: 'an', s, ...o }); const lastSess = (w) => an(w, 'sess').pop();
    const H = await conn('an-own', 'h1', 'Teacher'), S1 = await conn('an-own', 's1', 'Student1'), S2 = await conn('an-own', 's2', 'Student2');
    check(nj(H, 'joined')[0].host === 'h1' && nj(S1, 'joined')[0].host === 'h1' && nj(H, 'joined')[0].annot === true, 'the creator of the room is the host; every welcome says drawing is available (annot:true)');
    J(S1, { type: 'an', a: 'open', ar: 160 }); await wait(250); check(!an(H, 'sess').some((m) => m.kind === 'board'), 'a student cannot open a board by default (round 2)');
    J(H, { type: 'an', a: 'oa', on: true }); await wait(150); J(S1, { type: 'an', a: 'open', ar: 160 }); await wait(250); const bs0 = lastSess(H); check(bs0.kind === 'board' && bs0.owner === 's1', 'a student opens a board once the host has allowed it');
    as(S1, bs0.s, { a: 'b', id: 'b1', t: 'p', c: '#3b8cff', w: 38, p: [100, 100] }); as(S1, bs0.s, { a: 'p', id: 'b1', p: [50, 50] }); as(S1, bs0.s, { a: 'e', id: 'b1' }); await wait(200);
    const nSess = an(H, 'sess').length, nOff = an(H, 'off').length; J(S2, { type: 'meta', name: 'Student2', state: { sharing: true } }); await wait(400);
    check(an(H, 'sess').length === nSess && an(H, 'off').length === nOff, 'FORGED CLAIM: a student\'s bare sharing:true does not replace an open board');
    const lj = await conn('an-own', 's9', 'Late'); check(an(lj, 'bulk').flatMap((m) => m.strokes).some((x) => x.id === 'b1') && an(lj, 'sess').pop().kind === 'board', 'the board and its strokes are intact for a late joiner'); lj.close();
    J(S2, { type: 'meta', name: 'Student2', state: { sharing: false } }); await wait(200);
    // host moderation on a student-owned board
    as(H, bs0.s, { a: 'perm', allow: false }); await wait(150); check(lastSess(S1).allow === false && lastSess(S1).owner === 's1', 'the HOST switches drawing off on a student-owned board');
    as(S2, bs0.s, { a: 'perm', allow: true }); await wait(100); check(lastSess(S1).allow === false, 'a plain student cannot switch it back');
    as(H, bs0.s, { a: 'perm', allow: true }); await wait(100);
    as(S2, bs0.s, { a: 'b', id: 'x1', t: 'p', c: '#2fb36d', w: 38, p: [200, 200] }); await wait(100);
    as(H, bs0.s, { a: 'perm', allow: false }); await wait(100); const nb = an(S1, 'b').length; as(S2, bs0.s, { a: 'p', id: 'x1', p: [5, 5] }); as(S2, bs0.s, { a: 'b', id: 'x2', t: 'p', c: '#2fb36d', w: 38, p: [1, 1] }); await wait(200);
    check(an(S2, 'rej').some((m) => m.id === 'x2') && an(S2, 'rej').some((m) => m.id === 'x1'), 'a rejected stroke or point (no right to draw) is answered with rej, so the author drops it too');
    as(H, bs0.s, { a: 'perm', allow: true }); await wait(100);
    as(H, bs0.s, { a: 'cl', all: true }); await wait(200); check(an(S1, 'cl').pop()?.all === 1 && an(S2, 'cl').pop()?.all === 1, 'the host clears everything on a student\'s board');
    // the clear can be taken back (only by who made it), the strokes return with their own authors
    as(S1, bs0.s, { a: 'rs' }); await wait(150); check(an(H, 'bulk').length === 0 || !an(H, 'bulk').flatMap((m) => m.strokes).some((x) => x.id === 'b1') , 'somebody else cannot take a clear back');
    as(H, bs0.s, { a: 'rs' }); await wait(250); const rb = an(S1, 'bulk').flatMap((m) => m.strokes).filter((x) => x.id === 'b1'); check(rb.length >= 1 && rb.at(-1).from === 's1' && rb.at(-1).p.length === 4 && an(S2, 'bulk').flatMap((m) => m.strokes).some((x) => x.id === 'b1') && an(H, 'bulk').flatMap((m) => m.strokes).some((x) => x.id === 'b1'), 'the host takes the clear back: the strokes come again, to everybody (the sender too), with their own authors');
    const o1 = an(S1, 'off').length, o2 = an(S2, 'off').length; as(H, bs0.s, { a: 'close' }); await wait(200); check(an(S1, 'off').length === o1 + 1 && an(S2, 'off').length === o2 + 1, 'the host closes a student\'s board');
    // host sharing takes over a session that a claimant holds: the ink stays
    J(S2, { type: 'meta', name: 'Student2', state: { sharing: true } }); await wait(250); const ss = lastSess(H); check(ss.kind === 'share' && ss.owner === 's2', 'with no board and no share, the first claimant gets the session');
    as(S1, ss.s, { a: 'b', id: 'i1', t: 'p', c: '#3b8cff', w: 38, p: [300, 300] }); as(S1, ss.s, { a: 'e', id: 'i1' }); await wait(120);
    const nS = an(H, 'sess').length; J(H, { type: 'meta', name: 'Teacher', state: { sharing: true } }); await wait(300); const ts = lastSess(S1);
    check(an(H, 'sess').length === nS + 1 && ts.owner === 'h1' && ts.s === ss.s && !ts.snap, 'the HOST sharing takes the session over without a new session: the ink stays');
    as(S2, ss.s, { a: 'perm', allow: false }); await wait(100); check(lastSess(S1).allow === true, 'and the one who held it before can no longer switch drawing off');
    // flapping claims are limited
    const n0 = an(H, 'sess').length + an(H, 'off').length; J(H, { type: 'meta', name: 'Teacher', state: { sharing: false } }); await wait(200); J(S1, { type: 'meta', name: 'Student1', state: { sharing: true } }); await wait(100);
    for (let i = 0; i < 12; i++) { J(S2, { type: 'meta', name: 'Student2', state: { sharing: i % 2 === 0 } }); J(S1, { type: 'meta', name: 'Student1', state: { sharing: i % 2 === 1 } }); await wait(40); } await wait(300);
    check(an(H, 'sess').length + an(H, 'off').length - n0 <= 8, 'a seat that flips its sharing claim back and forth cannot churn the session (' + (an(H, 'sess').length + an(H, 'off').length - n0) + ' messages for 24 flips)');
    for (const w of [H, S1, S2]) w.close(); await wait(200);
    // creator-bound host: a teacher who drops for 9 s and comes back is still the host
    const T = await conn('an-host', 't1', 'Teacher'), K = await conn('an-host', 'k1', 'Kid'); const ttok = T.token; check(nj(K, 'joined')[0].host === 't1', 'the first to arrive is the host');
    T.terminate(); await wait(9600); check(nj(K, 'host').pop()?.id === 'k1', 'after about 8 s of silence the host role moves to the student who is there');
    const T2 = await conn('an-host', 't1', 'Teacher', { token: ttok, resume: true }); await wait(300); check(nj(T2, 'joined')[0].host === 't1' && nj(K, 'host').pop()?.id === 't1', 'the creator comes back (resumed seat, 9 s later) and is the host again; the others are told');
    const t2tok = T2.token; J(T2, { type: 'bye' }); await wait(300); check(nj(K, 'host').pop()?.id === 'k1', 'the creator leaves: the student is host'); T2.close();
    const T3 = await conn('an-host', 't1', 'Teacher', { token: t2tok }); await wait(300); check(nj(T3, 'joined')[0].host === 't1' && nj(K, 'host').pop()?.id === 't1', 'the creator rejoins with their secret token (a reload, a closed tab and a new socket): host again');
    const imp = await conn('an-host', 't2', 'Teacher'); await wait(200); check(nj(imp, 'joined')[0].host === 't1', 'somebody with the same name (or even the same seat id, without the token) never becomes host');
    const imp2 = await conn('an-host', 't1', 'Teacher', { token: 'not-the-token' }); await wait(200); check(nj(imp2, 'denied').length === 1 && nj(imp2, 'joined').length === 0, 'a stolen seat id without the token is refused'); for (const w of [T3, K, imp, imp2]) w.close();
    // names: no bidi / zero-width characters
    const NM = await conn('an-names', 'n1', '\u202eevil\u200b  name\u2066'), NM2 = await conn('an-names', 'n2', 'x'); check(nj(NM2, 'joined')[0].peers[0].name === 'evil name', 'names are cleaned of bidi-override and zero-width characters'); NM.close(); NM2.close();
  }

  // ---------- the kill switch: POST /admin/annot (needs ADMIN_TOKEN), read at message time ----------
  { const url = `http://localhost:${PORT}/admin/annot`, adm = (body, tok = TOK, method) => fetch(url, { method: method || (body ? 'POST' : 'GET'), headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const nj = (w, n) => w.msgs.filter((m) => m.type === n);
    check((await adm(null, 'nope')).status === 401 && (await adm(null, null)).status === 401, 'the admin endpoint refuses a wrong or missing token (401)');
    check((await adm(null)).status === 200 && (await (await adm(null)).json()).annot === true, 'GET with the token says drawing is on');
    const KP = await conn('an-kill', 'p1', 'Pres'), KV = await conn('an-kill', 'v1', 'View'); J(KP, { type: 'meta', name: 'Pres', state: { sharing: true } }); await wait(300); const ks = an(KV, 'sess').pop(); check(ks?.kind === 'share', 'a session is running');
    J(KV, { type: 'an', s: ks.s, a: 'b', id: 'k1', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); await wait(100);
    const r1 = await adm({ on: false }); check(r1.status === 200 && (await r1.json()).annot === false, 'POST {"on":false} switches drawing off');
    await wait(300); check(an(KP, 'off').length >= 1 && an(KV, 'off').length >= 1 && nj(KV, 'caps').pop()?.annot === false && nj(KP, 'caps').pop()?.annot === false, 'a live session is closed for everybody at once, and every page is told drawing is off (caps)');
    const nb0 = an(KP, 'b').length; J(KV, { type: 'an', s: ks.s, a: 'b', id: 'k2', t: 'p', c: '#3b8cff', w: 38, p: [1, 1] }); J(KV, { type: 'an', a: 'open', ar: 160 }); await wait(300);
    check(an(KP, 'b').length === nb0 && an(KP, 'sess').length === 1 && an(KV, 'sess').length === 1, 'messages are dropped and a board cannot be opened while it is off');
    J(KP, { type: 'meta', name: 'Pres', state: { sharing: false } }); J(KP, { type: 'meta', name: 'Pres', state: { sharing: true } }); await wait(300); check(an(KP, 'sess').length === 1, 'a new share starts no session while it is off');
    const KL = await conn('an-kill', 'l1', 'Late'); check(nj(KL, 'joined')[0].annot === false && an(KL, 'sess').length === 0, 'a joiner is told drawing is off (annot:false in the welcome)');
    const bad = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + TOK }, body: '{"on":"maybe"}' }); check(bad.status === 400, 'a nonsense body is refused (400)');
    const r2 = await adm({ on: true }); check((await r2.json()).annot === true, 'POST {"on":true} switches it back'); await wait(300);
    check(an(KV, 'sess').length === 2 && nj(KV, 'caps').pop()?.annot === true, 'back on: the share that is still running gets a session again, pages are told');
    for (let i = 0; i < 12; i++) await adm(null, 'wrong-token-' + i); check((await adm(null, 'wrong')).status === 429 || (await adm(null)).status === 429, 'many wrong tokens are rate limited (429)');
    for (const w of [KP, KV, KL]) w.close();
    // without a token configured the endpoint does not exist
    const srv2 = spawn('node', ['server.js'], { env: { ...process.env, PORT: PORT + 1, ADMIN_TOKEN: '' }, stdio: 'ignore' }); await wait(900);
    const q = await fetch(`http://localhost:${PORT + 1}/admin/annot`, { method: 'POST', headers: { authorization: 'Bearer anything-at-all-1234567890' }, body: '{"on":false}' }); check(q.status === 404, 'no ADMIN_TOKEN configured: the endpoint is disabled (404)');
    const srv3 = spawn('node', ['server.js'], { env: { ...process.env, PORT: PORT + 2, ADMIN_TOKEN: 'short', ANNOT: '0' }, stdio: 'ignore' }); await wait(900);
    check((await fetch(`http://localhost:${PORT + 2}/admin/annot`, { method: 'POST', headers: { authorization: 'Bearer short' }, body: '{"on":true}' })).status === 404, 'a token shorter than 16 characters counts as none');
    const e0 = await new Promise((res) => { const w = new WebSocket(`ws://localhost:${PORT + 2}/ws`); const got = []; w.on('message', (d) => got.push(JSON.parse(d))); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room: 'x-off', id: 'z', name: 'Z', v: 5 })); setTimeout(() => { w.close(); res(got); }, 300); }); });
    check(e0.find((m) => m.type === 'joined')?.annot === false, 'ANNOT=0 in the environment starts the server with drawing off'); srv2.kill(); srv3.kill(); }

  // ---------- the kill switch in the pages: nothing to draw with, nothing fetched; live sessions end within seconds ----------
  { const flip = (on) => fetch(`http://localhost:${PORT}/admin/annot`, { method: 'POST', headers: { authorization: 'Bearer ' + TOK, 'x-forwarded-for': '10.99.0.' + (++xffN & 255) }, body: JSON.stringify({ on }) }); // (its own address: the admin endpoint is rate limited per address, and the raw tests above used it up)
    await flip(false); const reqs = { A: 0, B: 0 }; const K1 = await mk('Маша', 'an-ksw'); K1.on('request', (r) => { if (/\/annot\.js/.test(r.url())) reqs.A++; }); const K2 = await mk('Петя', 'an-ksw'); K2.on('request', (r) => { if (/\/annot\.js/.test(r.url())) reqs.B++; }); await wait(1200);
    await K1.click('#bMore'); check(!(await K1.isVisible('#mBoard')), 'drawing off: the "Доска" row is not in the menu'); await K1.keyboard.press('Escape');
    await K1.click('#bShare'); await wait(2500); check(reqs.A === 0 && reqs.B === 0 && (await K2.evaluate(() => window.__glass.an())) === null && !(await K2.isVisible('.an-fab')) && !(await K1.isVisible('#deskRail .an-fab')), 'drawing off: a share shows no "Рисовать" key and annot.js is not even requested');
    await flip(true); check(await until(async () => await K2.isVisible('.an-fab') && await K1.isVisible('#deskRail .an-fab'), 6000) && reqs.B >= 1, 'switched on again while the share runs: the keys appear and the module is fetched');
    await K2.click('.an-fab'); await stroke(K2, [[0.1, 0.3], [0.3, 0.32]]); check(await until(async () => (await nStrokes(K1)) === 1), 'drawing works');
    const t0 = Date.now(); await flip(false); const gone = await until(async () => (await sess(K2)) === null && (await sess(K1)) === null && !(await K2.isVisible('.an-bar')) && !(await K2.isVisible('.an-fab')) && !(await K1.isVisible('#deskRail .an-fab')), 5000);
    check(gone, 'switched off during a live session: drawing is closed for everybody within 5 s (' + (Date.now() - t0) + ' ms), bars and keys gone'); await K1.click('#bMore'); check(!(await K1.isVisible('#mBoard')), 'and the board row is gone too'); await K1.keyboard.press('Escape');
    check((await K2.evaluate(() => window.__glass.S.annotOn)) === false && (await K1.evaluate(() => !document.querySelector('.an-cv, .an-flags'))), 'the pages know (S.annotOn) and carry no drawing layers');
    await flip(true); await K1.click('#stopShare').catch(() => {}); await K1.dblclick('#bLeave').catch(() => {}); await K2.dblclick('#bLeave').catch(() => {}); }

  // ---------- an old client (the previous page) ----------
  const old = (f) => sh(`git show a73c487:public/${f}`), oldApp = old('app.js'), oldHtml = old('index.html'), oldCss = old('styles.css');
  const oldRoute = async (p) => { await p.route('**/ambient.js*', oldAmbient); await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/an-old*', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); };
  const N = await mk('Новый', 'an-old'), O = await mk('Старый', 'an-old', { route: oldRoute }); await wait(1200);
  check(!(await O.evaluate(() => document.querySelector('#mBoard') !== null)), 'one page runs the previous client');
  await N.click('#bShare'); await until(async () => (await sess(N))?.kind === 'share'); await stroke(N, [[0.2, 0.2], [0.4, 0.2]]); await wait(500);
  check((await O.evaluate(() => document.querySelectorAll('.tile.share').length)) === 1 && (await O.locator('.an-cv').count()) === 0, 'an old viewer simply ignores the new messages and still sees the share');
  check((await N.innerText('#pvHint')).includes('старая версия'), 'the presenter is told that someone has an old page and does not see the ink');
  await stopShareOk(N);
  await O.click('#bShare').catch(() => {}); await wait(2500);
  if (await O.evaluate(() => document.querySelector('#presentCard') !== null)) {
    await until(async () => (await sess(N))?.kind === 'share' && !!(await N.$('.tile.share'))); check(await until(() => N.isVisible('.an-fab')), 'viewers can draw over an old client\'s share (they see it, the old presenter cannot)');
    await N.click('.an-fab'); check(await until(async () => (await N.locator('.an-note').count()) === 1 && (await N.innerText('.an-note')).includes('старая версия')), 'the viewer is told the old presenter will not see the drawing');
  } else check(true, 'old client cannot share here (skipped)');
  await O.dblclick('#bLeave').catch(() => {}); await N.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ANNOT OK' : 'ANNOT FAILED'); process.exit(ok ? 0 : 1);
