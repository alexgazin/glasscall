// Browser resilience: WS blip keeps media connections, tab reload rejoins, and the CSP does not break effects / noise suppression.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'); const PORT = +process.env.PORT || 3151;
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const csp = [];
const mk = async (n) => { const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1200, height: 800 } }); await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); const p = await c.newPage(); p.on('console', (m) => { if (/Content Security Policy|violat/i.test(m.text()) && !/odml\.pa\.googleapis/.test(m.text())) /* (after a minute the face library would like to send its own log to its maker: it is stopped by the policy, as it should be) */ csp.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => csp.push('PAGEERR ' + e.message)); await p.goto(`http://localhost:${PORT}/r/resil`); await p.fill('#lobbyName', n); await p.waitForTimeout(1200); await p.click('#joinBtn'); await p.waitForTimeout(500); return p; };
const flow = (p) => p.evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].map((v) => [v.videoWidth > 0, +v.currentTime.toFixed(1)]));
try {
  const A = await mk('A'), B = await mk('B'); await A.waitForTimeout(6000);
  await A.evaluate(() => { for (const p of window.__glass.peers.values()) p.pc.__tag = 'orig'; const t = document.querySelector('.tile:not(.self)'); t.__tag = 'orig'; });
  const f0 = await flow(A); check(f0.length === 1 && f0[0][0], 'call is up');
  // WS blip: kill only the signalling socket
  await A.evaluate(() => window.__glass.S.ws.close()); await A.waitForTimeout(4500);
  const kept = await A.evaluate(() => [...window.__glass.peers.values()].every((p) => p.pc.__tag === 'orig') && document.querySelector('.tile:not(.self)')?.__tag === 'orig');
  const f1 = await flow(A); await A.waitForTimeout(1500); const f2 = await flow(A);
  check(kept, 'WS blip kept the same RTCPeerConnection and tile (no rebuild)'); check(f2[0][1] > f1[0][1], 'video kept playing through the blip');
  check((await B.$$('.tile:not(.self)')).length === 1, 'the other side never saw the friend leave');
  // reload of one tab: rejoin and media flows again
  await B.reload(); await B.fill('#lobbyName', 'B'); await B.waitForTimeout(1200); await B.click('#joinBtn'); await B.waitForTimeout(7000);
  const fa = await flow(A), fb = await flow(B); check(fa.length === 1 && fa[0][0] && fb.length === 1 && fb[0][0], 'after a tab reload both sides see video again');
  // CSP vs effects + noise suppression
  await A.click('#bMore'); await A.click('#mFx'); await A.click('#fxTabs [data-tab="face"]'); await A.click('#fxGrid [data-id="dad"]'); await A.waitForTimeout(6000);
  check(await A.evaluate(() => window.__glass.Fx.status === 'ready' && window.__glass.Fx.running()), 'face effects load and run under the CSP'); await A.click('#fxClose');
  await A.click('#bMore'); await A.click('#mSettings'); await A.click('#denoiseBtn'); await A.waitForFunction(() => !!window.__glass.S.audioPipe, null, { timeout: 20000 }).catch(() => {});
  check(await A.evaluate(() => !!window.__glass.S.audioPipe), 'RNNoise noise suppression loads under the CSP'); await A.click('#sheetClose');
  check(csp.length === 0, 'no CSP violations / page errors' + (csp.length ? ': ' + csp.slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'RESILIENCE OK' : 'RESILIENCE FAILED'); process.exit(ok ? 0 : 1);
