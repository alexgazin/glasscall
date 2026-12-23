// A new page: when the shared picture changes (another window, another shape) with ink on it, the presenter is asked: "Новая страница": clear or keep. Never a silent clear. Students are not asked.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3193; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const stroke = async (p, a, c) => { await AN(p, (x) => { if (!x.drawing) x.setDrawing(true); }); const P0 = await pos(p, ...a), P1 = await pos(p, ...c); await p.mouse.move(P0.x, P0.y); await p.mouse.down(); await p.mouse.move(P1.x, P1.y, { steps: 8 }); await p.mouse.up(); await wait(200); };
const n = (p) => AN(p, (a) => a.count());
const chip = (p) => p.evaluate(() => { const c = document.querySelector('#pageChip'); return !!c && !c.hidden && c.getBoundingClientRect().width > 0; });
const other = async (p, w, h) => { await p.evaluate(([w, h]) => { window.__shareW = w; window.__shareH = h; }, [w, h]); await p.click('#deskChip'); await p.click('#dmOther'); await wait(300); };
try {
  const T = await mk('Анна', 'pc-1'), S = await mk('Ben', 'pc-1'); await wait(1500);
  await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1); await until(() => S.evaluate(() => document.querySelector('.tile.lead video')?.videoWidth > 0)); await wait(800);
  await stroke(T, [0.1, 0.3], [0.3, 0.4]); await AN(S, (a) => a.setDrawing(true)); await stroke(S, [0.5, 0.6], [0.8, 0.6]); check(await until(async () => (await n(T)) === 2 && (await n(S)) === 2), 'two strokes, seen by both');
  check(!(await chip(T)), 'no question while the page is the same');
  // a different shape: ask
  await other(T, 1000, 1300); check(await until(() => chip(T), 6000), 'the shared picture changed shape (1280x720 -> 1000x1300): the presenter is asked "Новая страница"');
  check(await T.evaluate(() => document.querySelector('#pageChip .dk-pg-t').textContent === 'Новая страница' && [...document.querySelectorAll('#pageChip button')].map((x) => x.textContent).join('|') === 'Стереть пометки|Оставить'), 'with two answers: clear the marks / keep');
  check((await n(T)) === 2 && (await n(S)) === 2, 'and nothing was cleared meanwhile (the ink waits for the answer)'); check(!(await chip(S)), 'the student is not asked');
  await T.click('#pageChip [data-a="keep"]'); await wait(300); check(!(await chip(T)) && (await n(T)) === 2 && (await n(S)) === 2, '"Оставить": the chip goes, the ink stays for everybody');
  await wait(1500); check(!(await chip(T)), 'and it does not come back for the same shape');
  // again, now clear
  await wait(4300); await other(T, 1600, 900); check(await until(() => chip(T), 6000), 'another change: asked again'); await T.click('#pageChip [data-a="clear"]'); check(await until(async () => (await n(T)) === 0 && (await n(S)) === 0), '"Стереть пометки" clears for everybody');
  check(await until(() => T.evaluate(() => /Стёрто|стёрт/i.test(document.querySelector('.toast')?.textContent || '') || !!document.querySelector('.toast .btn.primary')), 3000), 'and the usual "Вернуть" toast is there'); await T.evaluate(() => [...document.querySelectorAll('.toast .btn.primary')].find((x) => /Вернуть/.test(x.textContent))?.click());
  check(await until(async () => (await n(T)) === 2 && (await n(S)) === 2, 5000), '"Вернуть" brings both strokes back');
  // the same shape but another window: also asked
  await wait(4300); await other(T, 1600, 900); check(await until(() => chip(T), 6000), 'another window of the same shape with ink on it: asked too'); await T.click('#pageChip [data-a="keep"]');
  // no ink: no question
  await wait(4300); await AN(T, (a) => a.clear(true)); await wait(400); await other(T, 900, 1200); await wait(2500); check(!(await chip(T)), 'without ink there is nothing to ask');
  // the menu row
  await stroke(T, [0.1, 0.3], [0.3, 0.4]); await T.click('#deskChip'); check(await T.evaluate(() => !document.querySelector('#dmNew').hidden), 'the desk menu has "Новая страница" while there is ink'); await T.click('#dmNew'); check(await until(async () => (await n(T)) === 0 && (await n(S)) === 0), 'it clears (with the same "Вернуть")');
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
