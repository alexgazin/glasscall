// A whole-screen share (Glass is on the screen that is shared): no live copy, a map of the marks and a list of marks with a small crop of the frame each; "Glass на другом мониторе" brings the live picture back.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3191; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const mk = async (name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; window.__surface = 'monitor'; localStorage.setItem('gc-shh', '9'); }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const pos = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const bb = sf.box.getBoundingClientRect(); return { x: bb.left + sf.rect.x + nx * sf.rect.w, y: bb.top + sf.rect.y + ny * sf.rect.h }; }, [nx, ny]);
const stroke = async (p, a, c) => { await AN(p, (x) => { if (!x.drawing) x.setDrawing(true); }); const P0 = await pos(p, ...a), P1 = await pos(p, ...c); await p.mouse.move(P0.x, P0.y); await p.mouse.down(); await p.mouse.move(P1.x, P1.y, { steps: 8 }); await p.mouse.up(); await wait(250); };
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('#marksList .mkr')].map((r) => ({ who: r.querySelector('.mkr-who').textContent, pos: r.querySelector('.mkr-pos').textContent, img: !!r.querySelector('img')?.src.startsWith('data:image/jpeg'), w: Math.round(r.getBoundingClientRect().width), h: Math.round(r.getBoundingClientRect().height) })));
try {
  const T = await mk('Анна', 'mm-1'), S = await mk('Ben', 'mm-1'), K = await mk('Катя', 'mm-1'); await wait(1500);
  check(await T.evaluate(() => !document.querySelector('#marksLog') && document.querySelector('#monBtn') !== null), 'a plain call has no marks log (the Settings have the "Glass на другом мониторе" switch and its note)');
  await T.click('#bShare'); await until(async () => (await AN(T, (a) => a?.surfaces.size)) === 1); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1); await until(async () => (await AN(K, (a) => a?.surfaces.size)) === 1); await wait(1500);
  const m0 = await T.evaluate(() => ({ map: document.querySelector('#pv').classList.contains('is-map'), src: !!document.querySelector('#pvStage video').srcObject, vis: getComputedStyle(document.querySelector('#pvStage video')).display, log: !document.querySelector('#marksLog').hidden, none: !document.querySelector('#marksNone').hidden, w: Math.round(document.querySelector('#pv').getBoundingClientRect().width) }));
  check(m0.map && !m0.src && m0.vis === 'none' && m0.log && m0.none && m0.w >= 400, `a whole screen: the map (${m0.w} px) has no live copy, the list is there and says it is empty`);
  // a student circles a word at the top left; another underlines at the bottom right
  await stroke(S, [0.1, 0.25], [0.3, 0.42]); check(await until(async () => (await rows(T)).length === 1), 'a mark appears in the list');
  { const r = (await rows(T))[0]; check(r.who === 'Ben' && r.img && r.h >= 64 && r.w >= 200, `…with the name, a crop of the frame (JPEG) and a position (${r.who}, "${r.pos}")`); check(/вверху/.test(r.pos) && /слева/.test(r.pos), 'the position is in words: top left'); }
  await wait(500); await stroke(K, [0.65, 0.8], [0.9, 0.82]); check(await until(async () => (await rows(T)).length === 2), 'another hand: a second mark'); { const r = await rows(T); check(r[0].who === 'Катя' && /внизу/.test(r[0].pos) && /справа/.test(r[0].pos), `the newest is first (${r[0].who}: "${r[0].pos}")`); }
  await stroke(K, [0.65, 0.7], [0.9, 0.7]); await wait(300); check((await rows(T)).length === 2, 'a second stroke by the same hand within a few seconds is the same mark');
  // the map shows the lines (pixel sample on the map canvas)
  check(await T.evaluate(() => { const cv = document.querySelector('#pvStage .an-cv'), x = cv.getContext('2d'); const d = x.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > 300; }), 'the map carries the students\' lines');
  // a row flashes the mark on the map
  await T.click('#marksList .mkr >> nth=1'); await wait(150); check(await AN(T, (a) => a.flashes.length > 0), 'a click on a row flashes that mark on the map'); await wait(1600); check(await AN(T, (a) => a.flashes.length === 0), '…and the frame goes away again');
  // keyboard: rows are buttons in the tab order
  check(await T.evaluate(() => [...document.querySelectorAll('#marksList .mkr')].every((r) => r.tagName === 'BUTTON' && !!r.getAttribute('aria-label'))), 'the rows are labelled buttons');
  // the students never get the list
  check(await S.evaluate(() => !document.querySelector('#marksLog') || document.querySelector('#marksLog').hidden), 'a student has no marks list');
  // clear all empties the list
  await AN(T, (a) => a.setDrawing(true)); await T.click('#deskDraw [data-act="clear"]'); await wait(200); await T.click('#deskDraw [data-act="clear"]'); check(await until(async () => (await rows(T)).length === 0), 'clearing everything empties the list');
  await AN(T, (a) => a.setDrawing(false));
  // "Glass на другом мониторе": the live picture
  await T.click('#deskChip'); check(await T.evaluate(() => !document.querySelector('#dmMon').hidden), 'the menu has "Glass на другом мониторе" while sharing'); await T.click('#dmMon'); await wait(900);
  const m1 = await T.evaluate(() => ({ map: document.querySelector('#pv').classList.contains('is-map'), src: !!document.querySelector('#pvStage video').srcObject, log: document.querySelector('#marksLog').hidden, w: Math.round(document.querySelector('#pv').getBoundingClientRect().width), on: localStorage.getItem('glass.mon2') }));
  check(!m1.map && m1.src && m1.log && m1.w > 700 && m1.on === '1', `on: the picture is live again and big (${m1.w} px), the list is gone, the choice is remembered`);
  await T.click('#bMore'); await T.click('#mSettings'); await wait(700); check(await T.evaluate(() => document.querySelector('#monBtn').getAttribute('aria-checked') === 'true' && /другом мониторе/.test(document.querySelector('#monBtn').textContent) && /живую|вживую/.test(document.querySelector('#monBtn small').textContent)), 'the Settings show the switch, on, with its note'); await T.keyboard.press('Escape'); await wait(400);
  await T.evaluate(() => localStorage.setItem('glass.mon2', '0'));
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
