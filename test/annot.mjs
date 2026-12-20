// Shared drawing test: strokes over a screen share (viewer -> presenter + a third viewer, presenter -> viewer), a phone-sized viewer, laser, undo / erase / clear rules,
// the "everyone can draw" switch (UI and server), late joiners, a socket gap, share stop, the whiteboard, server caps and identity rules (raw sockets), an old client,
// drawing mode not hijacking taps, coordinates after a resize / rotation, the presenter's preview (tab / real screen capture), and the face-window layout while someone presents.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import WebSocket from 'ws';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3197; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, touch = false, stub = true, route, scale = 1 } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { deviceScaleFactor: scale }) });
  await ctx.addInitScript(() => { window.__noIdle = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE);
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
const stroke = async (p, pts, { tool: t = 'p', up = true, steps = 6 } = {}) => {
  await drawing(p); await tool(p, t); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1]));
  await p.mouse.move(P[0].x, P[0].y); await p.mouse.down(); for (let i = 1; i < P.length; i++) await p.mouse.move(P[i].x, P[i].y, { steps }); if (up) await p.mouse.up();
};
const cdpTouch = async (p, pts) => { const c = await p.context().newCDPSession(p); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1]));
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: P[0].x, y: P[0].y }] });
  for (let i = 1; i < P.length; i++) for (let k = 1; k <= 4; k++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: P[i - 1].x + ((P[i].x - P[i - 1].x) * k) / 4, y: P[i - 1].y + ((P[i].y - P[i - 1].y) * k) / 4 }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); };
const conn = (room, id, name = id, extra = {}) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`); w.msgs = []; w.on('message', (d) => { const m = JSON.parse(d); w.msgs.push(m); if (m.type === 'joined') w.token = m.token; }); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 4, ...extra })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const an = (w, a) => w.msgs.filter((m) => m.type === 'an' && (!a || m.a === a));
const RED = hex('#e5484d'), BLUE = hex('#3b8cff'), GREEN = hex('#2fb36d');
const inter = (a, c) => a[0] < c[2] - 1 && a[2] > c[0] + 1 && a[1] < c[3] - 1 && a[3] > c[1] + 1;
const boxes = (p) => p.evaluate(() => { const r = (el) => { const x = el.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; }; const lead = document.querySelector('#presentCard, #boardCard, .tile.share'); const oth = [...document.querySelectorAll('#grid .tile')].filter((t) => t !== lead && !t.classList.contains('pip')).map(r);
  const a = window.__glass.an(), sf = a && [...a.surfaces][0], bar = document.querySelector('.an-bar'); let pic = null; if (sf) { a.measure(sf); const bb = sf.box.getBoundingClientRect(); pic = [bb.left + sf.rect.x, bb.top + sf.rect.y, bb.left + sf.rect.x + sf.rect.w, bb.top + sf.rect.y + sf.rect.h]; }
  return { lead: lead && r(lead), oth, pic, bar: bar && r(bar), vw: innerWidth, vh: innerHeight }; });
const layoutOk = (L) => L.lead && L.oth.length > 0 && L.oth.every((o) => !inter(o, L.lead) && o[2] - o[0] > 38 && o[3] - o[1] > 38 && o[0] >= -1 && o[1] >= -1 && o[2] <= L.vw + 1 && o[3] <= L.vh + 1) && (!L.bar || !L.pic || !inter(L.bar, L.pic));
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
  check((await A.evaluate(() => getComputedStyle(document.querySelector('.an-flag')).backgroundColor)) === 'rgb(59, 140, 255)', 'the flag has the pen\'s colour');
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
  await stroke(B, [[0.1, 0.55], [0.3, 0.55]]); await wait(300); await B.click('.an-bar [data-act="clear"]'); await wait(400);
  check((await nStrokes(B, true)) === 0 && (await nStrokes(A)) > 0 && (await nStrokes(A, true)) > 0, 'a viewer\'s "clear" removes only their own strokes');
  await stroke(B, [[0.1, 0.55], [0.3, 0.55]]); await wait(300); await A.click('.an-bar [data-act="clear"]').catch(async () => { await drawing(A); await A.click('.an-bar [data-act="clear"]'); }); await wait(500);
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
  const LL = await boxes(C); if (!(layoutOk(LL) && LL.bar && LL.bar[0] >= LL.pic[2] - 2)) console.log('land', JSON.stringify(LL)); check(layoutOk(LL) && LL.bar && LL.bar[0] >= LL.pic[2] - 2, 'phone landscape: the toolbar is a rail to the right of the picture, faces stay outside the share');
  await C.screenshot({ path: SH + 'test-phone-land.png' });
  await C.setViewportSize({ width: 390, height: 844 }); await wait(500);
  // share stop clears everything
  await A.click('#stopShare'); check(await until(async () => (await sess(B)) === null && (await sess(C)) === null && (await sess(D)) === null && (await sess(A)) === null), 'stopping the share ends the session for everybody');
  check((await nStrokes(B)) === 0 && (await B.locator('.an-cv, .an-bar, .an-fab').count()) === 0, 'and the ink and the controls are gone');
  await A.click('#bShare'); await until(async () => (await sess(B))?.kind === 'share'); check((await sess(B)).s > 1 && (await nStrokes(B)) === 0, 'a new share is a new, empty session');
  await A.click('#stopShare');

  // ---------- presenter preview: tab vs real screen ----------
  await A.evaluate(() => { window.__surface = 'monitor'; }); await A.click('#bShare'); await until(async () => !!(await A.$('#pv:not([hidden])')));
  check(await A.evaluate(() => document.querySelector('#presentCard').classList.contains('has-pv-s') && document.querySelector('#pv').classList.contains('compact')), 'a whole screen gets a small, fixed-size preview (hall of mirrors)');
  const pvw = await A.evaluate(() => document.querySelector('#pv').getBoundingClientRect().width); check(pvw <= 301 && pvw >= 200, 'its size is fixed and small (' + Math.round(pvw) + ' px)');
  check((await A.innerText('#pvHint')).includes('уменьшено'), 'a short hint line says why');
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
  const paper = await ink(A, 0.9, 0.9); check(near(paper, hex('#f1ebde'), 6), 'the board is a sheet of paper (ivory) and the ink sits on it');
  check(await A.evaluate(() => { const a = window.__glass.an(), sf = [...a.surfaces][0]; a.measure(sf); return Math.abs(sf.rect.w / sf.rect.h - a.sess.ar / 100) < 0.02; }), 'the board has the opener\'s aspect ratio for everybody');
  const LBd = await boxes(A); check(layoutOk(LBd), 'board: faces stay in the strip, toolbar below the paper');
  const LBc = await boxes(C); check(layoutOk(LBc), 'board on a phone: same');
  await A.screenshot({ path: SH + 'test-board.png' });
  await A.click('#boardClose'); check(await until(async () => (await sess(B)) === null && (await sess(D)) === null) && !(await B.isVisible('#boardCard')), 'closing the board closes it for everybody');
  await B.click('#bMore'); await B.click('#mBoard'); await until(async () => (await sess(A))?.kind === 'board'); await B.keyboard.press('Escape'); await stroke(B, [[0.1, 0.3], [0.3, 0.3]]);
  await A.click('#bMore'); check(!(await A.isVisible('#mBoard')), 'someone else\'s board has no "open" row for you'); await A.keyboard.press('Escape');
  await B.dblclick('#bLeave'); check(await until(async () => (await sess(A)) === null, 6000), 'the board closes when the one who opened it leaves');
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
  // caps: strokes per room (oldest first), flood isolation
  for (let i = 0; i < 340; i++) { ab(P, { a: 'b', id: 'k' + i, t: 'p', c: '#e5484d', w: 20, p: [i, i] }); if (i % 8 === 7) await wait(80); } await wait(600);
  const V6 = await conn('an-raw', 'v6', 'View6'); const kept = an(V6, 'bulk').flatMap((m) => m.strokes); check(kept.length <= 300 && kept.length >= 290 && kept.some((x) => x.id === 'k339') && !kept.some((x) => x.id === 'k0'), 'at most 300 strokes per room, the oldest go first (' + kept.length + ' kept)');
  check(an(V, 'u').some((m) => m.id === 'k0' || m.from === 'v1') || an(V, 'u').length > 0, 'clients are told which strokes were dropped');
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
  J(V, { type: 'an', a: 'open', ar: 133 }); await wait(200); const bs = an(P, 'sess').pop(); check(bs.kind === 'board' && bs.owner === 'v1' && bs.ar === 133, 'whoever opens a board owns it (aspect ratio is theirs)');
  J(V2, { type: 'an', s: bs.s, a: 'close' }); await wait(150); check(an(P, 'off').length === 0 || an(P, 'sess').pop().kind === 'board', 'only the opener closes it');
  J(P, { type: 'meta', name: 'Pres', state: { sharing: true } }); await wait(250); check(an(V2, 'sess').pop().kind === 'share', 'a share replaces an open board');
  for (const w of [P, V, V2, V3b, V4, V5, V6, V7]) w.close();

  // ---------- an old client (the previous page) ----------
  const old = (f) => sh(`git show a73c487:public/${f}`), oldApp = old('app.js'), oldHtml = old('index.html'), oldCss = old('styles.css');
  const oldRoute = async (p) => { await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/an-old*', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); };
  const N = await mk('Новый', 'an-old'), O = await mk('Старый', 'an-old', { route: oldRoute }); await wait(1200);
  check(!(await O.evaluate(() => document.querySelector('#mBoard') !== null)), 'one page runs the previous client');
  await N.click('#bShare'); await until(async () => (await sess(N))?.kind === 'share'); await stroke(N, [[0.2, 0.2], [0.4, 0.2]]); await wait(500);
  check((await O.evaluate(() => document.querySelectorAll('.tile.share').length)) === 1 && (await O.locator('.an-cv').count()) === 0, 'an old viewer simply ignores the new messages and still sees the share');
  check((await N.innerText('#pvHint')).includes('старая версия'), 'the presenter is told that someone has an old page and does not see the ink');
  await N.click('#stopShare');
  await O.click('#bShare').catch(() => {}); await wait(2500);
  if (await O.evaluate(() => document.querySelector('#presentCard') !== null)) {
    await until(async () => (await sess(N))?.kind === 'share' && !!(await N.$('.tile.share'))); check(await until(() => N.isVisible('.an-fab')), 'viewers can draw over an old client\'s share (they see it, the old presenter cannot)');
    await N.click('.an-fab'); check(await until(async () => (await N.locator('.an-note').count()) === 1 && (await N.innerText('.an-note')).includes('старая версия')), 'the viewer is told the old presenter will not see the drawing');
  } else check(true, 'old client cannot share here (skipped)');
  await O.dblclick('#bLeave').catch(() => {}); await N.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ANNOT OK' : 'ANNOT FAILED'); process.exit(ok ? 0 : 1);
