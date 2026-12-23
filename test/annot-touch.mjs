// Pen and touch on the drawing layer (Chrome DevTools input events, real pointer events): a finger draws; once a pencil has drawn, fingers do not (palm rejection); a palm that began a line loses to the pencil;
// a second finger takes the line back (the picture is being handled, not drawn on); pointercancel leaves nothing stuck. And the first tap on "Рисовать" of a phone viewer works even when the UI had gone quiet.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3199; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room, { touch = false, idle = false, share = false, viewport = { width: 1000, height: 760 } } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  if (!idle) await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (share) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.cdp = await ctx.newCDPSession(p); return p;
};
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const n = (p, own) => AN(p, (a, own) => a.count(own), own);
const idle = (p) => AN(p, (a) => ({ cur: !!a.cur, down: a.down }));
const touch = (p, type, pts) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: q.id ?? i })) });
const pen = (p, type, q, extra = {}) => p.cdp.send('Input.dispatchMouseEvent', { type, x: q.x, y: q.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', ...extra });
try {
  const A = await mk('Маша', 'at-1', { touch: true }), B = await mk('Петя', 'at-1'); await wait(1200);
  await A.click('#bMore'); await A.click('#mBoard'); await until(async () => (await AN(B, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(A, (a) => a?.surfaces.size)) === 1); await until(async () => (await AN(B, (a) => a?.surfaces.size)) === 1);
  await AN(A, (a) => a.setDrawing(true)); await wait(300);
  const P = async (...xy) => Promise.all(xy.map(([x, y]) => pos(A, x, y)));
  // 1. a finger draws
  { const [p0, p1, p2] = await P([0.1, 0.2], [0.2, 0.22], [0.3, 0.2]); await touch(A, 'touchStart', [p0]); await touch(A, 'touchMove', [p1]); await touch(A, 'touchMove', [p2]); await touch(A, 'touchEnd', []); await wait(400);
    check((await n(A, true)) === 1 && (await until(async () => (await n(B)) === 1)), 'a finger draws a line; the other page sees it'); check(JSON.stringify(await idle(A)) === '{"cur":false,"down":false}', 'nothing stuck afterwards'); }
  // 2. two fingers: the line of the first is taken back, a two-finger touch draws nothing
  { const [p0, p1, p2] = await P([0.1, 0.5], [0.2, 0.52], [0.6, 0.6]); await touch(A, 'touchStart', [p0]); await touch(A, 'touchMove', [p1]); await wait(120); await touch(A, 'touchStart', [p1, p2]); await touch(A, 'touchMove', [p1, { x: p2.x + 10, y: p2.y }]); await touch(A, 'touchEnd', []); await wait(500);
    check((await n(A, true)) === 1 && (await n(B)) === 1, 'a second finger takes the line of the first back: nothing is kept here or at the other page (' + (await n(A, true)) + '/' + (await n(B)) + ')');
    await touch(A, 'touchStart', [p0, p2]); await touch(A, 'touchMove', [p1, p2]); await touch(A, 'touchEnd', []); await wait(300); check((await n(A, true)) === 1, 'a touch with two fingers from the start draws nothing'); check(JSON.stringify(await idle(A)) === '{"cur":false,"down":false}', 'nothing stuck'); }
  // 3. pointercancel: the browser takes the touch away: nothing stuck, the line is ended (and kept)
  { const [p0, p1] = await P([0.1, 0.7], [0.25, 0.72]); await touch(A, 'touchStart', [p0]); await touch(A, 'touchMove', [p1]); await wait(100); await touch(A, 'touchCancel', []); await wait(500);
    check(JSON.stringify(await idle(A)) === '{"cur":false,"down":false}', 'pointercancel: no stuck stroke and no stuck pointer'); check((await n(A, true)) === 2 && (await until(async () => (await n(B)) === 2)), 'the line up to the cancel is kept, and the same at the other page');
    const k = await AN(A, (a) => [...a.strokes.values()].every((s) => s.done)); check(k, 'and it is finished (not left open)'); }
  // 4. the pencil: draws; after it, fingers are rejected (palm rejection)
  { const [p0, p1] = await P([0.5, 0.2], [0.7, 0.25]); await pen(A, 'mousePressed', p0); await pen(A, 'mouseMoved', { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }); await pen(A, 'mouseMoved', p1); await pen(A, 'mouseReleased', p1); await wait(300);
    check((await n(A, true)) === 3, 'the pencil draws a line'); const [q0, q1] = await P([0.5, 0.6], [0.7, 0.62]); await touch(A, 'touchStart', [q0]); await touch(A, 'touchMove', [q1]); await touch(A, 'touchEnd', []); await wait(300);
    check((await n(A, true)) === 3, 'after the pencil has drawn, a finger (a palm) draws nothing'); }
  // 5. a palm that began a line loses to the pencil (fresh page: no pencil seen yet)
  { const C = await mk('Катя', 'at-2', { touch: true }), D = await mk('Дима', 'at-2'); await wait(1000); await C.click('#bMore'); await C.click('#mBoard'); await until(async () => (await AN(D, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(C, (a) => a?.surfaces.size)) === 1); await AN(C, (a) => a.setDrawing(true)); await wait(300);
    const Q = async (...xy) => Promise.all(xy.map(([x, y]) => pos(C, x, y))); const [palm, palm2, tip, tip2] = await Q([0.2, 0.7], [0.22, 0.72], [0.6, 0.3], [0.7, 0.32]);
    await touch(C, 'touchStart', [palm]); await touch(C, 'touchMove', [palm2]); await wait(150); await pen(C, 'mousePressed', tip); await pen(C, 'mouseMoved', tip2); await pen(C, 'mouseReleased', tip2); await touch(C, 'touchEnd', []); await wait(500);
    check((await n(C, true)) === 1 && (await until(async () => (await n(D)) === 1)), 'a palm that began a line is dropped when the pencil arrives: only the pencil\'s line is kept (' + (await n(C, true)) + '/' + (await n(D)) + ')'); check(JSON.stringify(await idle(C)) === '{"cur":false,"down":false}', 'nothing stuck'); }
  // 6. after everything a fresh finger line still works (no stuck state)
  { const E = await mk('Эля', 'at-3', { touch: true }), F = await mk('Федя', 'at-3'); await wait(1000); await E.click('#bMore'); await E.click('#mBoard'); await until(async () => (await AN(F, (a) => a?.sess?.kind)) === 'board'); await until(async () => (await AN(E, (a) => a?.surfaces.size)) === 1); await AN(E, (a) => a.setDrawing(true)); await wait(300);
    const q = async (x, y) => pos(E, x, y); const [a0, a1, a2] = [await q(0.1, 0.3), await q(0.2, 0.3), await q(0.4, 0.5)];
    await touch(E, 'touchStart', [a0]); await touch(E, 'touchMove', [a1]); await touch(E, 'touchStart', [a1, a2]); await touch(E, 'touchEnd', []); await wait(300); await touch(E, 'touchStart', [a0]); await touch(E, 'touchMove', [a1]); await touch(E, 'touchEnd', []); await wait(400);
    check((await n(E, true)) === 1, 'after a two-finger touch the next one-finger line draws as usual'); }

  // ---------- first tap on "Рисовать" of a phone viewer, the UI having gone quiet ----------
  { const T = await mk('Учитель', 'at-4', { share: true }), S = await mk('Ученик', 'at-4', { touch: true, idle: true, viewport: { width: 390, height: 844 } }); await wait(1200);
    await T.click('#bShare'); await until(async () => !!(await S.$('.tile.share .an-fab')), 9000); await wait(5200); // the controls leave after 3.5 s of stillness
    const quiet = await S.evaluate(() => document.querySelector('#call').classList.contains('idle')); const hint = await S.locator('.toast', { hasText: 'Можно рисовать на экране' }).count();
    const bx = await S.evaluate(() => { const r = document.querySelector('.tile.share .an-fab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await S.touchscreen.tap(bx.x, bx.y); await wait(500);
    check(quiet, 'the phone\'s UI had gone quiet (idle) before the tap'); check(await AN(S, (a) => a.drawing), 'the FIRST tap on "Рисовать" opens drawing (it is not swallowed by the idle-wake tap)');
    check(hint === 1, 'a one-time hint "Можно рисовать на экране" was shown when the share began'); check(await S.evaluate(() => localStorage.getItem('gc-anhint') === '1'), '…and is remembered: it does not come again in this browser');
    await T.click('#stopShare').catch(() => {}); }
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'ANNOT-TOUCH OK' : 'ANNOT-TOUCH FAILED'); process.exit(ok ? 0 : 1);
