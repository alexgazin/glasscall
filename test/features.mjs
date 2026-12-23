// Feature test: denoise pipeline, chat, reactions, hand, pin/speaker view, recording, password + allow-list + lock, screen-share audio track plumbing.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3114; const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const errs = [];
const mk = async (name, room, pass = '') => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); if (pass) { await p.click('.adv summary'); await p.fill('#lobbyPass', pass); } return p; };
const join = async (p) => { await p.click('#joinBtn'); await p.waitForTimeout(500); };
try {
  const A = await mk('Alex', 'feat-1'), B = await mk('Masha', 'feat-1'), C = await mk('Dima', 'feat-1');
  await A.waitForTimeout(2500);
  check(await A.evaluate(() => !window.__glass.S.audioPipe), 'plain browser audio by default (neural denoise is opt-in)');
  await A.evaluate(async () => { window.__glass.S.denoise = true; });
  for (const p of [A, B, C]) await join(p); await A.waitForTimeout(5000);
  check((await A.$$('.tile:not(.self)')).length === 2, 'group of 3 connected');
  // chat
  await A.click('#bChat'); await B.click('#bChat'); await A.fill('#chatInput', 'привет <b>всем</b>'); await A.press('#chatInput', 'Enter'); await B.waitForTimeout(600);
  check((await B.innerText('#chatLog')).includes('привет <b>всем</b>'), 'chat delivered, HTML escaped');
  check((await C.innerText('#chatBadge')) === '1' && await C.isVisible('#chatBadge'), 'unread badge on closed chat');
  // reactions & hand
  await A.click('#bReact'); await A.click('#reactPop [data-e="🔥"]'); await B.waitForTimeout(500);
  check((await B.$$('.float-emoji')).length >= 1, 'reaction floats on other screen');
  if (!(await A.isVisible('#reactPop'))) await A.click('#bReact'); await A.click('#handBtn'); await B.waitForTimeout(500);
  check((await B.$$('.tile.hand')).length === 1, 'raised hand highlighted for others');
  await B.click('#chatClose'); if (await A.isVisible('#chat')) await A.click('#chatClose'); /* opening the reactions closed A's chat panel */
  await A.click('#bMore'); await A.click('#mFx'); check(await A.isVisible('#fxWrap'), 'effects button works inside the call'); await A.click('#fxTabs [data-tab="mask"]'); await A.click('#fxGrid [data-id="crown"]'); let mk2 = false; for (let i = 0; i < 40 && !mk2; i++) { await A.waitForTimeout(500); mk2 = await A.evaluate(() => window.__glass.Fx.cfg.mask === 'crown' && window.__glass.Fx.running()); } check(mk2, 'mask can be picked in the call'); await A.click('#fxClose');
  // pin + speaker view
  await B.click('.tile:not(.self)'); await B.waitForTimeout(300);
  check((await B.$$('.tile.pinned')).length === 1, 'tile pin works');
  await B.click('.tile.pinned'); await B.click('#bMore'); await B.click('#mView'); await B.waitForTimeout(600);
  check((await B.evaluate(() => window.__glass.S.view)) === 'speaker', 'speaker view toggled');
  await B.screenshot({ path: 'shots/call-speaker.png' });
  // recording
  await A.click('#bMore'); await A.click('#mRec'); await A.waitForTimeout(500);
  check((await B.$$('.tile .badges')).some(Boolean) && (await B.evaluate(() => !!document.querySelector('.badges .state[data-s="rec"]'))), 'others see recording badge');
  const dl = A.waitForEvent('download', { timeout: 15000 }); await A.waitForTimeout(2500); await A.click('#bMore'); await A.click('#mRec'); const d = await dl; const sz = (await (await import('node:fs/promises')).stat(await d.path())).size;
  check(sz > 20000, `recording file saved (${d.suggestedFilename()}, ${Math.round(sz / 1024)} KB)`);
  // screen share (+ audio sender plumbing)
  check(await A.evaluate(() => [...window.__glass.peers.values()].every((p) => p.pc.getTransceivers().length === 4 && p.dual)), '4 transceivers per peer between two pages of protocol 5 (mic, cam, share-audio, share-picture)');
  // password / allow-list / lock
  const H = await mk('Host', 'locked-1'); await join(H); await H.waitForTimeout(800);
  await H.click('#bMore'); await H.click('#mProtect'); await H.fill('#protPass', 's3cret'); await H.fill('#protNames', 'Guest1, Guest2'); await H.click('#protSave'); await H.waitForTimeout(500);
  const G0 = await mk('Guest1', 'locked-1'); await G0.click('#joinBtn'); await G0.waitForTimeout(800);
  check(await G0.isVisible('#passWrap'), 'password prompt shown');
  await G0.fill('#passInput', 'wrong'); await G0.press('#passInput', 'Enter'); await G0.waitForTimeout(500);
  check(await G0.isVisible('#passErr'), 'wrong password rejected');
  await G0.fill('#passInput', 's3cret'); await G0.press('#passInput', 'Enter'); await G0.waitForTimeout(1500);
  check(!(await G0.isVisible('#passWrap')) && (await G0.$$('.tile')).length === 2, 'correct password lets guest in');
  const G1 = await mk('Stranger', 'locked-1', 's3cret'); await G1.click('#joinBtn'); await G1.waitForTimeout(1200);
  check(await G1.isVisible('#home'), 'name not on allow-list is denied');
  await H.click('#bMore'); await H.click('#mProtect'); await H.click('#protLock'); await H.click('#protSave'); await H.waitForTimeout(400);
  const G2 = await mk('Guest2', 'locked-1', 's3cret'); await G2.click('#joinBtn'); await G2.waitForTimeout(1200);
  check(await G2.isVisible('#home'), 'locked room denies newcomers');
} catch (e) { console.error(e); ok = false; }
console.log('page errors:', errs); await b.close(); srv.kill(); console.log(ok ? 'FEATURES OK' : 'FEATURES FAILED'); process.exit(ok ? 0 : 1);
