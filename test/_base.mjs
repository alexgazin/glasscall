import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3291; const OUT = '/tmp/claude-0/s/107279260170/scratchpad/design/wave1-shots/base-'; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
const mk = async (name, room, vp, phone) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: vp, permissions: ['camera', 'microphone'], ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); await ctx.addInitScript(() => { window.__noIdle = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
try {
  const T = await mk('Анна', 'b1', { width: 1440, height: 900 }), P = await mk('Катя', 'b1', { width: 390, height: 844 }, true), L = await mk('Лиза', 'b1', { width: 844, height: 390 }, true); await wait(1200);
  await T.click('#bShare'); await P.waitForSelector('.tile.share .an-fab', { timeout: 9000 }); await wait(1500);
  for (const [p, n] of [[P, 'phone'], [L, 'land']]) { await p.screenshot({ path: OUT + n + '-idle.png' }); await p.click('.tile.share .an-fab'); await wait(500); await p.screenshot({ path: OUT + n + '-draw.png' });
    console.log(n, await p.evaluate(() => { const r = document.querySelector('.tile.share .tile-media video').getBoundingClientRect(); const v = document.querySelector('.tile.share video'); return { vid: [r.width, r.height], vw: innerWidth, vh: innerHeight }; })); }
} catch (e) { console.log(e); } finally { await b.close(); srv.kill(); process.exit(0); }
