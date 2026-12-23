// Screenshots of the presenter's face next to the shared screen (phone 390x844@2, landscape 844x390@2, desktop 1440x900): viewer and presenter, 1:1 and three people. Not part of the test run.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/dualshare-shots/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = +process.env.PORT || 3203; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(fs.existsSync(FACE) ? [`--use-file-for-fake-video-capture=${FACE}`] : []), '--no-sandbox'] });
const VP = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const mk = async (kind, name, room) => { const ctx = await b.newContext({ locale: process.env.LANG_EN ? 'en-US' : 'ru-RU', ...VP[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.ctx = ctx; p.on('pageerror', (e) => console.log('PAGEERR', name, e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
try {
  for (const kind of ['desktop', 'phone', 'land']) {
    const T = await mk('desktop', 'Маша', 'shots-' + kind), V = await mk(kind, 'Петя', 'shots-' + kind); await wait(2500);
    await T.click('#bShare'); await V.waitForSelector('.tile.screen', { timeout: 10000 }); await wait(3000);
    await shot(V, `${kind}-viewer-1to1`); if (kind === 'desktop') await shot(T, 'desktop-presenter-1to1');
    const C = await mk(kind === 'phone' ? 'phone' : 'desktop', 'Катя', 'shots-' + kind); await wait(4500);
    await shot(V, `${kind}-viewer-3`); if (kind === 'desktop') await shot(T, 'desktop-presenter-3');
    await V.click('.tile.screen .an-fab').catch(() => {}); await wait(600); await shot(V, `${kind}-viewer-3-drawing-toolbar`);
    for (const p of [T, V, C]) await p.ctx.close();
  }
} finally { await b.close(); srv.kill(); }
