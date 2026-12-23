// Screenshots of the drawing feature (phone 390x844@2, phone landscape 844x390@2, desktop 1440x900) into OUT (default: the design scratch folder). Not part of the test run.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/annot-shots/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = +process.env.PORT || 3198; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(fs.existsSync(FACE) ? [`--use-file-for-fake-video-capture=${FACE}`] : []), '--no-sandbox'] });
const VP = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const mk = async (kind, name, room) => { const ctx = await b.newContext({ locale: process.env.LANG_EN ? 'en-US' : 'ru-RU', ...VP[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', name, e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.kind = kind; return p; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const draw = async (p, pts, tool = 'p', up = true) => { if (!(await AN(p, (a) => a.drawing))) { await p.keyboard.press('KeyD'); await wait(300); } await p.click(`.an-bar [data-act="t:${tool}"]`); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1]));
  if (p.kind === 'desktop') { await p.mouse.move(P[0].x, P[0].y); await p.mouse.down(); for (let i = 1; i < P.length; i++) await p.mouse.move(P[i].x, P[i].y, { steps: 10 }); if (up) await p.mouse.up(); return; }
  const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P[0]] }); for (let i = 1; i < P.length; i++) for (let k = 1; k <= 8; k++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: P[i - 1].x + ((P[i].x - P[i - 1].x) * k) / 8, y: P[i - 1].y + ((P[i].y - P[i - 1].y) * k) / 8 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); };
const circle = (cx, cy, rx, ry) => Array.from({ length: 25 }, (_, i) => [cx + rx * Math.cos((i / 24) * Math.PI * 2 - 2.2), cy + ry * Math.sin((i / 24) * Math.PI * 2 - 2.2)]);
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
try {
  const P = await mk('desktop', 'Маша', 'shots-1'), V = await mk('phone', 'Петя', 'shots-1'), D = await mk('desktop', 'Катя', 'shots-1'); await wait(1500);
  await P.click('#bShare'); await V.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await D.waitForSelector('.tile.share .an-fab'); await wait(1500);
  await shot(V, 'phone-viewer-key-collapsed'); await shot(D, 'desktop-viewer-key-collapsed'); await shot(P, 'desktop-presenter-preview');
  await draw(D, circle(0.2, 0.37, 0.14, 0.11), 'o'.length ? 'p' : 'p'); await wait(300);
  await V.click('.tile.share .an-fab'); await wait(500); await draw(V, [[0.54, 0.62], [0.9, 0.62]], 'p'); await wait(300);
  await draw(P, [[0.55, 0.3], [0.7, 0.34]], 'a'); await P.click('.an-bar [data-act="t:o"]');
  await draw(D, [[0.52, 0.2], [0.82, 0.4]], 'o'); await wait(700);
  await shot(V, 'phone-viewer-drawing'); await shot(D, 'desktop-viewer-drawing'); await shot(P, 'desktop-presenter-annotated');
  // a name flag while somebody is drawing
  await draw(D, [[0.1, 0.8], [0.3, 0.84], [0.45, 0.8]], 'p', false); await wait(400); await shot(P, 'desktop-presenter-flag'); await shot(V, 'phone-viewer-flag'); await D.mouse.up();
  await P.click('#anPerm'); await wait(700); await shot(P, 'desktop-presenter-perm-off'); await shot(V, 'phone-viewer-perm-off'); await P.click('#anPerm'); await wait(600); await V.click('.tile.share .an-fab'); await wait(400);
  const Lw = await mk('land', 'Лиза', 'shots-1'); await wait(2500); await Lw.waitForSelector('.tile.share .an-fab'); await shot(Lw, 'land-viewer-key'); await Lw.click('.tile.share .an-fab'); await wait(600); await draw(Lw, circle(0.2, 0.37, 0.14, 0.11), 'p'); await wait(500); await shot(Lw, 'land-viewer-drawing');
  await Lw.click('.an-bar [data-act="t:l"]'); await V.click('.an-bar [data-act="t:l"]'); const lp = await pos(V, 0.7, 0.8); const vc = await V.context().newCDPSession(V); await vc.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [lp] }); for (let k = 1; k <= 6; k++) await vc.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: lp.x + k * 6, y: lp.y - k * 3 }] }); await wait(150); await shot(D, 'desktop-viewer-laser'); await vc.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await Lw.dblclick('#bLeave').catch(() => {});
  // whiteboard
  await P.click('#stopShare'); await wait(900); await P.click('#bMore'); await P.click('#mBoard'); await wait(1200);
  await draw(P, [[0.08, 0.3], [0.2, 0.2], [0.3, 0.3], [0.4, 0.2], [0.5, 0.3]], 'p'); await P.click('.an-bar [data-act="c:#14100d"]').catch(() => {}); await V.click('#boardCard .an-fab'); await wait(400); await draw(V, [[0.1, 0.6], [0.45, 0.6]], 'p'); await wait(500);
  await shot(P, 'desktop-board-owner'); await shot(V, 'phone-board-guest'); await shot(D, 'desktop-board-guest');
  await P.click('#boardClose'); if (await P.isVisible('#ask')) await P.click('#askYes'); /* (something is drawn on it: the page asks first) */ await wait(600);
  // a whole screen: the preview stays small
  await P.evaluate(() => { window.__surface = 'monitor'; }); await P.click('#bShare'); await wait(2000); await shot(P, 'desktop-presenter-monitor-small'); await P.click('#pvToggle'); await wait(500); await shot(P, 'desktop-presenter-preview-hidden'); await P.click('#stopShare');
  for (const p of [P, V, D]) await p.dblclick('#bLeave').catch(() => {});
  // 1:1 lesson, English
  const P1 = await mk('desktop', 'Anna', 'shots-2'), V1 = await mk('phone', 'Ben', 'shots-2'); await wait(1500); await P1.click('#bShare'); await V1.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await wait(1500);
  await shot(V1, 'phone-1on1-viewer'); await shot(P1, 'desktop-1on1-presenter'); await V1.click('.tile.share .an-fab'); await wait(300); await draw(V1, circle(0.2, 0.37, 0.14, 0.11), 'p'); await wait(500); await shot(V1, 'phone-1on1-viewer-drawing'); await shot(P1, 'desktop-1on1-presenter-annotated');
} catch (e) { console.log('ERR', e); } finally { await b.close(); srv.kill(); }
