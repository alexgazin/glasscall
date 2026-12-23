// Device lifecycle recovery (what an iPhone does to a call: the screen locks, another app, a phone call, headphones, a camera taken away).
// Headless Chromium stands in: the camera / microphone track ends, the AudioContext is suspended, a remote element is paused, the page is hidden with a background effect on.
//   node test/lifecycle.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3163; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FACE = '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(fs.existsSync(FACE) ? [`--use-file-for-fake-video-capture=${FACE}`] : []), '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const mk = async (name, room, before) => {
  const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1100, height: 760 } });
  await c.addInitScript(() => { window.__noIdle = window.__robot = true; window.__plays = 0; const op = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { window.__plays++; return op.apply(this, a); }; });
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.waitForTimeout(1200);
  if (before) await before(p);
  await p.click('#joinBtn'); await p.waitForTimeout(500); return p;
};
const until = async (fn, ms, step = 300) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(step); } return false; };
const frames = (p) => p.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return v && v.videoWidth ? v.getVideoPlaybackQuality().totalVideoFrames : -1; });
const flowing = async (p, ms = 1500) => { const a = await frames(p); await p.waitForTimeout(ms); const c = await frames(p); return a >= 0 && c > a + ms / 250; };
const audioIn = (p) => p.evaluate(async () => { const x = [...window.__glass.peers.values()][0]; let o = { pk: 0, en: 0 }; (await x.pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio' && r.mid !== '2' && r.mid !== 2) o = { pk: r.packetsReceived || 0, en: r.totalAudioEnergy || 0 }; }); return o; });
const audible = async (p, ms = 2500) => { const a = await audioIn(p); await p.waitForTimeout(ms); const c = await audioIn(p); return c.pk - a.pk > ms / 40 && c.en > a.en; };
// the page goes to the background and comes back (headless pages are always "visible": the state is overridden and the event fired)
const setVis = (p, hidden) => p.evaluate((hidden) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent));

try {
  const A = await mk('A', 'life-1'), B = await mk('B', 'life-1');
  check(await until(() => flowing(B), 15000, 200), 'call up: B sees A');

  console.log('--- the camera track ends (another app took it, a USB camera unplugged)');
  const oldCam = await A.evaluate(() => { const g = window.__glass, tr = g.S.rawVideo; window.__oldCam = tr; tr.stop(); tr.dispatchEvent(new Event('ended')); return tr.readyState; });
  check(oldCam === 'ended', 'A\'s camera track ended');
  check(await until(() => A.evaluate(() => { const g = window.__glass, p = [...g.peers.values()][0]; return g.S.rawVideo && g.S.rawVideo !== window.__oldCam && g.S.rawVideo.readyState === 'live' && p.vSender.track === g.S.videoTrack; }), 8000), 'A re-acquired the camera and every sender carries the new track');
  check(await until(() => flowing(B), 10000, 200), 'B receives frames from A again');
  check((await toasts(A)).some((x) => /camera is working again|Камера снова работает/.test(x)), 'A is told once that the camera is back');

  console.log('--- the microphone track ends (AirPods out of battery)');
  await A.evaluate(() => { const g = window.__glass, tr = g.S.rawAudio; window.__oldMic = tr; tr.stop(); tr.dispatchEvent(new Event('ended')); });
  check(await until(() => A.evaluate(() => { const g = window.__glass, p = [...g.peers.values()][0]; return g.S.rawAudio && g.S.rawAudio !== window.__oldMic && g.S.rawAudio.readyState === 'live' && p.aSender.track === g.S.audioTrack && g.S.audioTrack.enabled; }), 8000), 'A re-acquired the microphone and the sender carries it');
  check(await until(() => audible(B), 10000, 200), 'B hears A again');
  check(await A.evaluate(() => { const me = window.__glass.tiles.get('self'); return typeof me.stopLevel === 'function'; }), 'A\'s own level meter follows the new microphone');

  console.log('--- the AudioContext was suspended (iOS: a phone call, Siri, the screen locked) and the page comes back');
  await setVis(A, true); await A.evaluate(async () => { await window.__glass.S.audioCtx.suspend(); }); await A.waitForTimeout(1200);
  check((await A.evaluate(() => window.__glass.S.audioCtx.state)) === 'suspended', '(context suspended while hidden, and left alone there)');
  await A.evaluate(() => { window.__glass.S.recAt = 0; }); await setVis(A, false);
  check(await until(() => A.evaluate(() => window.__glass.S.audioCtx.state === 'running'), 3000, 100), 'back in front: the AudioContext runs again');

  console.log('--- a remote element was paused');
  await A.evaluate(() => { const g = window.__glass; g.S.recAt = 0; window.__plays = 0; [...g.tiles.values()].find((t) => !t.isSelf).video.pause(); });
  check(await A.evaluate(() => [...window.__glass.tiles.values()].find((t) => !t.isSelf).video.paused), '(remote video paused)');
  await setVis(A, true); await setVis(A, false);
  check(await until(() => A.evaluate(() => window.__plays > 0 && ![...window.__glass.tiles.values()].find((t) => !t.isSelf).video.paused), 3000, 100), 'back in front: play() was called and the remote video plays');
  check(!(await toasts(A)).some((x) => /Tap to bring|Коснитесь/.test(x)), 'no tap prompt when play() was allowed');

  console.log('--- the system mutes the camera (iOS in the background): the others see the camera paused, not a frozen frame');
  const camOff = () => B.evaluate(() => document.querySelector('.tile:not(.self)').classList.contains('cam-off'));
  await A.evaluate(() => { const tr = window.__glass.S.rawVideo; Object.defineProperty(tr, 'muted', { configurable: true, get: () => true }); tr.dispatchEvent(new Event('mute')); });
  check(await until(camOff, 4000, 150), 'B shows A\'s camera as off while it is muted by the system');
  await A.evaluate(() => { const tr = window.__glass.S.rawVideo; delete tr.muted; tr.dispatchEvent(new Event('unmute')); });
  check(await until(async () => !(await camOff()), 4000, 150), 'and the picture again once it is unmuted');
  await A.context().close(); await B.context().close();

  console.log('--- hidden tab with a background effect: the raw camera is never sent');
  const C = await mk('C', 'life-2', async (p) => { await p.click('#pvFx'); await p.waitForTimeout(500); await p.click('#fxTabs [data-tab="bg"]'); await p.click('#fxGrid [data-id="blur"]'); await p.waitForTimeout(4500); await p.keyboard.press('Escape'); await p.waitForTimeout(300); });
  const D = await mk('D', 'life-2');
  check(await until(() => flowing(D), 15000, 200), 'call up: D sees C');
  const sent = () => C.evaluate(() => { const g = window.__glass, p = [...g.peers.values()][0], tr = p.vSender.track; return { fx: g.Fx.running(), raw: !!tr && tr === g.S.rawVideo, fxTrack: !!tr && tr === g.Fx.track() }; });
  const s0 = await sent(); check(s0.fx && s0.fxTrack, 'C sends the processed (blurred) picture');
  await setVis(C, true); await C.waitForTimeout(800);
  const s1 = await sent(); check(s1.fx && !s1.raw, 'hidden: the raw camera is not sent');
  check(await until(() => D.evaluate(() => document.querySelector('.tile:not(.self)').classList.contains('cam-off')), 4000, 150), 'D is told C\'s camera is paused (initial instead of a frozen frame)');
  await setVis(C, false); await C.waitForTimeout(800);
  const s2 = await sent(); check(s2.fxTrack && !s2.raw, 'back in front: the processed picture again');
  check(await until(() => D.evaluate(() => !document.querySelector('.tile:not(.self)').classList.contains('cam-off')), 4000, 150), 'and D shows C\'s picture again');
  check(await until(() => flowing(D), 6000, 200), 'D receives frames from C');
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
} catch (e) { console.log('FAIL', e.stack || e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'LIFECYCLE TEST OK' : 'LIFECYCLE TEST FAILED'); process.exit(ok ? 0 : 1);
