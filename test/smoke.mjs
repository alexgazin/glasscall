// End-to-end smoke test: 3 browsers join one room with fake camera/mic and must connect P2P.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PORT = +process.env.PORT || 3111;
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 800));
const base = `http://localhost:${PORT}`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const fail = (m) => { ok = false; console.error('FAIL:', m); };
try {
  const mk = async (name, mobile) => {
    const ctx = await browser.newContext(mobile
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera', 'microphone'] }
      : { viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] });
    await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; });
    const page = await ctx.newPage(); page.on('pageerror', (e) => fail('pageerror ' + e.message));
    await page.goto(`${base}/r/test-room-1`); await page.fill('#lobbyName', name);
    return page;
  };
  const a = await mk('Alex'), b = await mk('Masha', true), c = await mk('Dima');
  await a.screenshot({ path: 'shots/lobby.png' });
  for (const p of [a, b, c]) { await p.click('#joinBtn'); await new Promise((r) => setTimeout(r, 600)); }
  await new Promise((r) => setTimeout(r, 7000));
  for (const [n, p] of [['a', a], ['b', b], ['c', c]]) {
    const info = await p.evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].map((v) => ({ w: v.videoWidth, h: v.videoHeight, t: v.currentTime })));
    console.log(n, JSON.stringify(info));
    if (info.length !== 2 || info.some((i) => !i.w || i.t <= 0)) fail(`${n} did not receive 2 live videos`);
  }
  await a.click('#bMore'); await a.click('#mStats'); await new Promise((r) => setTimeout(r, 2500)); await a.click('#stats .st-more > summary'); // (the numbers are under "Подробно")
  const st = await a.innerText('#stats'); console.log(st.slice(0, 600)); if (!/Your camera sends|Ваша камера даёт/.test(st)) fail('stats panel lacks camera line');
  await a.screenshot({ path: 'shots/call-desktop.png' }); await b.screenshot({ path: 'shots/call-mobile.png' });
  await c.dblclick('#bLeave'); await new Promise((r) => setTimeout(r, 1500));
  if ((await a.$$('.tile:not(.self)')).length !== 1) fail('peer-left not handled');
  await a.screenshot({ path: 'shots/call-1on1.png' });
} finally { await browser.close(); srv.kill(); }
console.log(ok ? 'SMOKE OK' : 'SMOKE FAILED'); process.exit(ok ? 0 : 1);
