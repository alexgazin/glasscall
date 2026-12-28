// A share that does not start, or starts and brings nothing: the page says so instead of being silent, and the log knows it.
// The browser's answers are made up here (a refusal like Safari's, a Mac that does not allow it, a cancel in Chrome, a track without a single picture).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3195, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const until = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await wait(100); } return false; };
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/', CHROME = MAC + '537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', SAFARI = MAC + '605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';
const mk = async (name, room, ua) => {
  const c = await b.newContext({ locale: 'en-US', viewport: { width: 1200, height: 760 }, userAgent: ua, permissions: ['camera', 'microphone'] });
  await c.addInitScript(() => {
    window.__noIdle = window.__robot = true; window.__asked = 0; window.__answer = 'cancel';
    navigator.mediaDevices.getDisplayMedia = async () => {
      window.__asked++; const a = window.__answer; await new Promise((r) => setTimeout(r, window.__think || 300));
      if (a === 'cancel') throw new DOMException('Permission denied', 'NotAllowedError'); if (a === 'system') throw new DOMException('Permission denied by system', 'NotAllowedError'); if (a === 'busy') throw new DOMException('Could not start video source', 'NotReadableError');
      const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 900; const g = cv.getContext('2d'); let n = 0; const s = cv.captureStream(a === 'empty' ? 0 : 10); if (a !== 'empty') { const d = () => { g.fillStyle = `hsl(${n++ * 9},60%,60%)`; g.fillRect(0, 0, 1600, 900); }; d(); setInterval(d, 100); } return s;
    };
  });
  const p = await c.newPage(); p.on('pageerror', (e) => check(false, `${name}: ${e.message}`)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await wait(300); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p;
};
const says = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | ')), rows = (p) => p.evaluate(() => (window.__glass.S.linkLog?.rows || []).filter((x) => /screen/.test(x)).join('\n')), on = (p) => p.evaluate(() => window.__glass.S.sharing), answer = (p, a) => p.evaluate((x) => { window.__answer = x; }, a), press = (p) => p.evaluate(() => document.querySelector('#bShare').click());
try {
  const A = await mk('Alex', 'no-1', CHROME), B = await mk('Mira', 'no-1', CHROME), S = await mk('Sava', 'no-2', SAFARI); await wait(4000);
  await press(A); await wait(900); check(!/not shared/.test(await says(A)), 'Chrome, the person cancels: not a word'); check(/refused, NotAllowedError/.test(await rows(A)), 'but the log knows it');
  await answer(A, 'system'); await press(A); check(await until(async () => /Screen Recording/.test(await says(A)), 3000), 'a Mac that does not allow it: where to switch it on');
  await answer(A, 'busy'); await press(A); check(await until(async () => /was not shared/.test(await says(A)), 3000), 'the screen cannot be opened: said');
  await answer(S, 'cancel'); await press(S); check(await until(async () => /Answer Safari/.test(await says(S)), 280), 'Safari: what to do is said while it asks'); check(await until(async () => { const x = await says(S); return /did not share the screen. If it asked you nothing/.test(x) && !/Answer Safari/.test(x); }, 3000), 'refused at once: where Safari keeps its answer');
  await S.evaluate(() => { window.__think = 1600; }); await S.locator('.toast', { hasText: 'did not share' }).locator('button').first().click(); await wait(1200); check(/Answer Safari/.test(await says(S)) && !/did not share/.test(await says(S)), 'the words stay as long as the choice is open'); check(await until(async () => /was not shared/.test(await says(S)), 3000), 'Safari forgets the choice: neutral words'); await S.evaluate(() => { window.__think = 0; }); await answer(S, 'ok'); await S.locator('.toast', { hasText: 'was not shared' }).locator('button').first().click(); check(await until(async () => (await on(S)) && !/was not shared|Answer Safari/.test(await says(S)), 4000), 'and the key in them opens the choice again, then the words go');
  await answer(A, 'empty'); await press(A); check(await until(async () => /gives no picture/.test(await says(A)), 9000), 'a yes without a single picture: said after some seconds'); check(/no picture/.test(await rows(A)), 'and in the log');
  await answer(A, 'ok'); await A.locator('.toast', { hasText: 'gives no picture' }).locator('button').first().click(); check(await until(() => B.evaluate(() => document.querySelector('.tile.screen video')?.videoWidth > 0), 9000), 'another choice: now the other one sees the screen');
  check(await until(async () => /a screen arrives here/.test(await rows(B)), 4000), 'the log of the viewer has its first picture'); check(await until(async () => /screen out \d+ \d+/.test(await rows(A)), 9000) && await until(async () => /screen in \d+ \d+/.test(await rows(B)), 9000), 'both logs have the numbers of the screen'); console.log(await rows(A)); console.log(await rows(B));
  await press(A); check(await until(async () => !(await on(A)), 3000), 'the key ends it'); await wait(1200); await press(A); await until(() => on(A), 3000); await press(A); await wait(400); check(await on(A), 'an impatient second press right after the choice does not end it'); await wait(1700); await press(A); check(await until(async () => !(await on(A)), 3000), 'a later one does');
} catch (e) { check(false, e.message); }
await b.close(); srv.kill(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
