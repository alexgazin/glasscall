// Screenshots of the Wave 0 states (desktop 1440x900 and phone 390x844): the first-use hint, the bin asking, the "Вернуть" toast, drawing switched off, the host moderating a student's share, the stop-share question.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3297; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/wave0-shots/'; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
const mk = async (name, room, { phone = false, vp = { width: 1440, height: 900 }, idle = false } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport: phone ? { width: 390, height: 844 } : vp, permissions: ['camera', 'microphone'], ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  if (!idle) await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p;
};
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const line = async (p, pts, tool) => { await AN(p, (a, t) => { a.setDrawing(true); a.setTool(t); }, tool || 'p'); const P = []; for (const q of pts) P.push(await pos(p, q[0], q[1])); await p.mouse.move(P[0].x, P[0].y); await p.mouse.down(); for (let i = 1; i < P.length; i++) await p.mouse.move(P[i].x, P[i].y, { steps: 6 }); await p.mouse.up(); };
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
try {
  // ---- desktop: teacher presents, student (desktop) and a phone watch
  const T = await mk('Анна', 'w0-d'), S = await mk('Ben', 'w0-d'), M = await mk('Катя', 'w0-d', { phone: true }); await wait(1200);
  await T.click('#bShare'); await until(async () => !!(await S.$('.an-fab')) && !!(await M.$('.an-fab')), 9000); await wait(1400);
  await shot(S, 'd1-hint-desktop-student'); await shot(M, 'p1-hint-phone-student');
  await T.evaluate(() => { for (const t of document.querySelectorAll('.toast .btn.ghost, .toast')) t.remove(); });
  await line(T, [[0.07, 0.29], [0.3, 0.42]], 'o'); await line(S, [[0.55, 0.55], [0.9, 0.55]], 'p'); await wait(500);
  await T.keyboard.press('KeyD').catch(() => {}); await AN(T, (a) => a.setDrawing(true)); await wait(300);
  await T.click('.an-bar [data-act="clear"]'); await wait(250); await shot(T, 'd2-clear-asks-desktop');
  await AN(M, (a) => a.setDrawing(true)); await wait(300); await line(M, [[0.1, 0.62], [0.4, 0.66]], 'p'); await M.click('.an-bar [data-act="clear"]'); await wait(250); await shot(M, 'p2-clear-asks-phone');
  await T.click('.an-bar [data-act="clear"]'); await wait(500); await shot(T, 'd3-restore-toast-desktop'); await shot(S, 'd3b-restore-toast-student-sees-empty');
  await T.evaluate(() => { for (const t of document.querySelectorAll('.toast')) t.remove(); });
  await T.click('.toast .btn.primary').catch(() => {});
  // drawing off
  await AN(S, (a) => a.setDrawing(false)); await AN(M, (a) => a.setDrawing(false)); await T.click('#anPerm'); await wait(900); await shot(S, 'd4-drawing-off-student-desktop'); await shot(T, 'd4b-drawing-off-teacher-desktop'); await shot(M, 'p3-drawing-off-phone');
  await T.click('#anPerm'); await wait(500);
  // stop share with ink on it asks
  await AN(T, (a) => a.setDrawing(true)); await line(T, [[0.55, 0.28], [0.78, 0.42]], 'o'); await wait(300); await T.click('#stopShare'); await wait(500); await shot(T, 'd5-stop-asks-desktop');
  await T.evaluate(() => { for (const t of document.querySelectorAll('.toast')) t.remove(); }); await T.click('#stopShare').catch(() => {}); await T.evaluate(() => [...document.querySelectorAll('.toast .btn.primary')].find((x) => x.textContent.includes('Остановить'))?.click()); await wait(800);
  // ---- host moderation: the STUDENT shares, the teacher (the host) is a viewer who can still moderate
  await S.click('#bShare'); await until(async () => !!(await T.$('.an-fab')), 9000); await wait(1000); await AN(T, (a) => a.setDrawing(true)); await AN(M, (a) => a.setDrawing(true)); await wait(400);
  await line(M, [[0.1, 0.62], [0.4, 0.66]], 'p'); await T.hover('.an-bar [data-act="t:x"]'); await wait(900); await shot(T, 'd6-host-moderates-students-share-desktop');
  await T.click('.an-bar [data-act="t:x"]'); await wait(200); await T.hover('.an-bar [data-act="t:x"]'); await wait(900); await shot(T, 'd7-host-eraser-tip-desktop');
  await S.click('#anPerm'); await wait(300);
  // phone: the toolbar of the student, armed bin, off chip
  console.log('shots in', OUT);
} catch (e) { console.error(e); }
await b.close(); srv.kill(); process.exit(0);
