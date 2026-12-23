// What the teacher is told while starting a share (window or tab, not the whole screen; the whiteboard one tap away), the tab title that flashes when a student marks while she is looking elsewhere.
// None of it exists in a plain call.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3192; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim()));
const hasToast = async (p, re) => (await toasts(p)).some((t) => re.test(t));
const clearToasts = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
try {
  const T = await mk('Анна', 'th-1'), S = await mk('Ben', 'th-1'); await wait(1500);
  // a plain call shows nothing of it
  check(!(await hasToast(T, /окно или вкладку/)) && (await T.evaluate(() => document.querySelector('#dmBoard').hidden && document.querySelector('#dmNew').hidden && !document.querySelector('#pageChip'))), 'a plain call: no hint, no board-instead row, no page chip');
  await T.click('#bShare'); check(await until(() => hasToast(T, /окно или вкладку/), 3000), 'starting a share says: pick a window or a tab, not the whole screen'); check(await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].some((b) => b.textContent === 'Доска')), 'and the whiteboard is one tap away in the same toast');
  await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1); await wait(600);
  // the whiteboard instead: the share stops, the board opens
  await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((b) => b.textContent === 'Доска')?.click());
  check(await until(async () => (await AN(T, (a) => a?.sess?.kind)) === 'board' && !(await T.evaluate(() => window.__glass.S.sharing))), 'the "Доска" action stops the share and opens the whiteboard'); check(await until(async () => (await AN(S, (a) => a?.sess?.kind)) === 'board'), 'the student has the board');
  await T.click('#boardClose'); if (await T.isVisible('#ask')) await T.click('#askYes'); /* (something is drawn on it: the page asks first) */ await wait(800);
  // the desk menu has "Доска вместо показа" while sharing; with marks it asks first
  await clearToasts(T); await T.click('#bShare'); await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1); await wait(800);
  await AN(T, (a) => a.setDrawing(true)); { const a = await pos(T, 0.1, 0.3), c = await pos(T, 0.3, 0.4); await T.mouse.move(a.x, a.y); await T.mouse.down(); await T.mouse.move(c.x, c.y, { steps: 6 }); await T.mouse.up(); } await wait(300);
  await T.click('#deskChip'); check(await T.evaluate(() => !document.querySelector('#dmBoard').hidden), 'the share menu has "Доска вместо показа"'); await clearToasts(T); await T.click('#dmBoard'); await wait(500);
  check(await hasToast(T, /пропадут/) && (await T.evaluate(() => window.__glass.S.sharing)), 'with marks on the page it asks first (and the share goes on)'); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((b) => b.textContent === 'Остановить')?.click());
  check(await until(async () => (await AN(T, (a) => a?.sess?.kind)) === 'board'), 'after "Остановить" the board is open'); await T.click('#boardClose'); if (await T.isVisible('#ask')) await T.click('#askYes'); /* (something is drawn on it: the page asks first) */ await wait(800);
  // the whole screen
  await T.evaluate(() => { window.__surface = 'monitor'; localStorage.setItem('gc-shh', '9'); }); await clearToasts(T); await T.click('#bShare');
  check(await until(() => hasToast(T, /весь экран/), 4000), 'sharing the whole screen: a note that a window or a tab is better'); check(!(await hasToast(T, /окно или вкладку, а не/)), 'the start hint is not repeated after the fourth time');
  await T.evaluate(() => { window.__surface = 'browser'; }); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((b) => b.textContent === 'Другое окно')?.click()); await wait(1200);
  check(await T.evaluate(() => window.__glass.S.screenTrack.getSettings().displaySurface === 'browser'), '"Другое окно" starts the choice again');
  // the title flashes when a student marks while she looks elsewhere
  await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1); await until(() => S.evaluate(() => document.querySelector('.tile.lead video')?.videoWidth > 0)); await wait(800);
  const title0 = await T.title(); check(!/рисует/.test(title0), 'the title is plain while she looks at Glass');
  await T.evaluate(() => { document.hasFocus = () => false; window.__away = true; }); await AN(S, (a) => a.setDrawing(true));
  { const a = await pos(S, 0.5, 0.6), c = await pos(S, 0.8, 0.6); await S.mouse.move(a.x, a.y); await S.mouse.down(); await S.mouse.move(c.x, c.y, { steps: 6 }); await S.mouse.up(); }
  check(await until(async () => /Ben рисует/.test(await T.title()), 4000), `the tab title says who is drawing (${await T.title()})`);
  await T.evaluate(() => { document.hasFocus = () => true; window.dispatchEvent(new Event('focus')); }); check(await until(async () => (await T.title()) === title0, 3000), 'and it goes back when she returns');
  { const a = await pos(S, 0.5, 0.7), c = await pos(S, 0.8, 0.7); await S.mouse.move(a.x, a.y); await S.mouse.down(); await S.mouse.move(c.x, c.y, { steps: 6 }); await S.mouse.up(); } await wait(1500); check((await T.title()) === title0, 'while she looks at Glass the title does not flash');
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
