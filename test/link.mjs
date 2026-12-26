// The line of a call: it becomes narrow and wide again, and the network changes under a live call. The numbers of the browser are made up (getStats is wrapped), the call is real.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'), PORT = +process.env.PORT || 3480, U = `http://localhost:${PORT}`;
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return Date.now() - t0 || 1; } catch {} await wait(100); } return 0; };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, MINIFY: '0', TOMB_FILE: '' }, stdio: 'ignore' }); await until(() => fetch(U + '/healthz').then((r) => r.ok));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=fps=30'] }), errs = [];
const wrap = () => { // __L: what the line is said to carry; __quiet: from now on nothing arrives any more
  window.__noIdle = window.__robot = true; const g = RTCPeerConnection.prototype.getStats, y = RTCRtpReceiver.prototype.getSynchronizationSources; let kept = 0;
  RTCRtpReceiver.prototype.getSynchronizationSources = function () { return window.__quiet ? [{ timestamp: 1, source: 1 }] : y.call(this); };
  RTCPeerConnection.prototype.getStats = async function (...a) { const rep = await g.apply(this, a), L = window.__L; if (!L && !window.__quiet) return rep; const m = new Map(); rep.forEach((r, k) => { const x = { ...r };
    if (L && r.type === 'candidate-pair') { x.availableOutgoingBitrate = L.avail * 1000; x.currentRoundTripTime = L.rtt / 1000; } if (L && r.type === 'remote-inbound-rtp') { x.roundTripTime = L.rtt / 1000; x.fractionLost = 0; } if (L && r.type === 'outbound-rtp' && r.kind === 'video') { x.targetBitrate = L.target * 1000; x.qualityLimitationReason = 'none'; }
    if (window.__quiet && 'bytesReceived' in x) x.bytesReceived = 1; if (window.__quiet && 'packetsReceived' in x) x.packetsReceived = 1; m.set(k, x); }); return m; };
};
const mk = async (room, name) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, userAgent: UA, permissions: ['camera', 'microphone'] }); await c.addInitScript(wrap); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(`${U}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); return p; };
const size = (p) => p.evaluate(() => [...window.__glass.peers.values()][0].vSender.getParameters().encodings[0].scaleResolutionDownBy || 1), top = (p) => p.evaluate(() => Math.round([...window.__glass.peers.values()][0].vSender.getParameters().encodings[0].maxBitrate / 1000));
const up = (p) => until(() => p.evaluate(() => [...window.__glass.peers.values()][0]?.pc.connectionState === 'connected'), 25000);
try {
  const A = await mk('link-one-11', 'Anna'), D = await mk('link-one-11', 'Dima'); check(await up(A) && await up(D), 'the call is up'); await wait(10000);
  await A.evaluate(() => { window.__L = { avail: 3500, target: 1500, rtt: 40 }; }); await until(async () => (await size(A)) === 1, 20000); await wait(2500); check(await size(A) === 1, 'the full picture on a good line');
  await A.evaluate(() => { window.__L = { avail: 330, target: 40, rtt: 400 }; }); let ms = await until(async () => (await size(A)) > 1.3, 8000); check(ms && ms < 3500, `the line is suddenly narrow and a queue stands in front of it: a smaller picture after ${ms} ms`);
  await A.evaluate(() => { window.__L = { avail: 330, target: 200, rtt: 60 }; }); await wait(1500); const low = await top(A); ms = await until(async () => (await top(A)) > low * 1.4, 20000); check(ms, `a clean line is asked whether it carries more: the ceiling goes up from ${low} kbit/s`);
  const hi = await top(A); check(await until(async () => (await top(A)) < hi * 0.8, 5000), 'it does not: the ceiling comes down again'); check(await size(A) > 1.3, 'and the picture stays small');
  await A.evaluate(() => { window.__L = { avail: 4000, target: 200, rtt: 40 }; }); ms = await until(async () => (await size(A)) === 1, 15000); check(ms && ms < 8000, `now it does: straight back to the full picture (${ms} ms)`);
  await A.evaluate(() => { window.__L = null; });
  // Dima's voice is torn at Anna's: she sees it in words on his tile whatever the size of the picture, his page hears of it, and his picture gives way
  await wait(3000); const t0 = await top(D); await A.evaluate(() => { const q = [...window.__glass.peers.values()][0]; window.__tear = setInterval(() => { q.gaps = 30; }, 200); });
  ms = await until(() => A.evaluate(() => { const c = document.querySelector('.tile:not(.self) .state[data-s="torn"]'); return c && c.textContent.trim().length > 5 && c.querySelector('.lbl').offsetWidth > 20 && !document.querySelector('.tile:not(.self) .state[data-s="weak"]'); }), 8000); check(ms, `the voice is torn: said in words on that tile (${ms} ms) ` + (await A.evaluate(() => document.querySelector('.tile:not(.self) .state[data-s="torn"]')?.textContent)));
  ms = await until(async () => (await top(D)) < t0 * 0.75, 12000); check(ms, `... and the picture of the one who speaks gives way (${t0} -> ${await top(D)} kbit/s after ${ms} ms)`);
  await A.evaluate(() => { clearInterval(window.__tear); [...window.__glass.peers.values()][0].gaps = 0; }); check(await until(() => A.evaluate(() => !document.querySelector('.state[data-s="torn"]')), 6000), 'whole again: the words are gone');
  for (const [who, name] of [[A, 'the first'], [D, 'the second']]) { // Wi-Fi to mobile: nothing arrives any more, and the socket is dead without knowing it
    await wait(6000); const uf = await who.evaluate(() => { const g = window.__glass, q = [...g.peers.values()][0], ws = (window.__ws = g.S.ws); ws.send = () => {}; ws.onmessage = null; window.__quiet = true; const o = q.pc.localDescription.sdp; return /a=ice-ufrag:(\S+)/.exec(o)[1]; });
    ms = await until(() => who.evaluate(() => window.__glass.S.ws !== window.__ws && window.__glass.S.ws?.readyState === 1), 9000); check(ms && ms < 3500, `${name} page notices the silence and has a new socket after ${ms} ms`);
    await who.evaluate(() => { window.__quiet = false; }); ms = await until(() => who.evaluate((u) => { const q = [...window.__glass.peers.values()][0]; return !new RegExp('a=ice-ufrag:' + u.replace(/[+/]/g, '\\$&')).test(q.pc.localDescription.sdp) && q.pc.signalingState === 'stable'; }, uf), 9000); check(ms && ms < 3500, `... and a new way for the call ${ms} ms later`);
  }
  check(await up(A) && await up(D), 'the call is still up'); check(!errs.length, 'no script errors ' + errs.join(' | '));
} catch (e) { check(false, e.stack); }
await b.close(); srv.kill(); console.log(bad ? `FAILED: ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
