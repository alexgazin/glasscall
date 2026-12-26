// A phone that cannot keep up: fewer frames for a while, then a smaller picture, then back. The numbers of the encoder are made up (getStats is wrapped), the call is real.
// Also: nothing is drawn behind the video, a chip and not the processor packs the picture, and nobody sends a big picture to a window that is not looked at.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'), PORT = +process.env.PORT || 3470, U = `http://localhost:${PORT}`, only = (process.env.T || '').split(',').filter(Boolean);
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await wait(150); } return false; };
const PH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', LIN = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, MINIFY: '0', TOMB_FILE: '' }, stdio: 'ignore' }); await until(() => fetch(U + '/healthz').then((r) => r.ok));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=fps=30'] }), errs = [];
const wrap = () => { // F: what the encoder and the camera are said to do. F.by = [size, frames below it]
  window.__noIdle = true; window.__heat = { hold: 6000, judge: 8000, up: 8000, rx: 8000 }; localStorage.setItem('gc-amb-sw', '1');
  { const P = WebGLRenderingContext.prototype, d = P.drawArrays; window.__draws = 0; P.drawArrays = function (...a) { if (this.canvas.isConnected) window.__draws++; return d.apply(this, a); }; }
  const o = RTCPeerConnection.prototype.getStats; RTCPeerConnection.prototype.getStats = async function (...a) {
    const rep = await o.apply(this, a), F = window.__F, R = window.__R; if (!F && !R) return rep; const m = new Map(); let vm; rep.forEach((r) => { if (r.type === 'media-source' && r.kind === 'video') vm = r.id; });
    rep.forEach((r, k) => {
      const x = { ...r }; if (F && r.type === 'media-source' && r.kind === 'video') { x.framesPerSecond = F.src; x.width = 1920; x.height = 1080; }
      if (F && r.type === 'outbound-rtp' && r.kind === 'video' && r.mediaSourceId === vm) { const id = [...window.__glass.peers.keys()][0], h = window.__glass.net(id)?.rung || 1080; x.framesPerSecond = F.at ? F.at.find(([lines]) => h >= lines)[1] : F.by && h < F.by[0] ? F.by[1] : F.fps; x.qualityLimitationReason = F.why; x.targetBitrate = 3900000; }
      if (F && r.type === 'candidate-pair' && r.nominated) x.availableOutgoingBitrate = 9e6;
      if (R && r.type === 'inbound-rtp' && r.kind === 'video') { const t = (performance.now() - R.t0) / 1000; x.framesReceived = Math.round(1000 + t * 30); x.framesDecoded = Math.round(1000 + t * R.dec); x.packetsLost = 0; } m.set(k, x);
    }); return m;
  };
};
const mk = async (room, n, ua, phone) => { const c = await b.newContext({ viewport: phone ? { width: 390, height: 780 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? 3 : 2, isMobile: !!phone, hasTouch: !!phone, userAgent: ua, locale: 'ru-RU', permissions: ['camera', 'microphone'], serviceWorkers: 'block' }); await c.addInitScript(wrap); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(n + ' ' + e.message + ' ' + String(e.stack).split('\n')[1])); await p.goto(`${U}/r/${room}`); await p.fill('#lobbyName', n); await wait(700); await p.click('#joinBtn'); return p; };
const T = {};
const st = (p) => p.evaluate(() => { const [id, q] = [...window.__glass.peers][0], e = q.vSender.getParameters().encodings[0]; return { h: Math.round(window.__glass.net(id)?.rung || 0), sc: +(e.scaleResolutionDownBy || 0).toFixed(2), codec: q.codec, st: q.net?.ht?.st, hint: q.hint?.h }; }), size = async (p) => (await st(p)).sc;
const pairUp = async (room, a, d) => { const A = await mk(room, ...a), D = await mk(room, ...d); check(await until(() => A.evaluate(() => window.__glass.peers.size === 1 && [...window.__glass.peers.values()][0].net), 20000), room + ': the call is up'); await wait(9000); await until(() => A.evaluate(async () => { const q = [...window.__glass.peers.values()][0]; for (let i = 0; i < 14; i++) { if (q.hint?.lv || q.net.h !== Infinity) return false; await new Promise((r) => setTimeout(r, 250)); } return true; }), 40000); return [A, D]; }; // (eight pages start at once here, so the viewers stutter at first and say so: wait until they have been content for 3.5 s)
 // (the first 8 s of a call give no verdicts)
T.hot = async () => { // hot at 1080p only
  const [A, D] = await pairUp('heat-one-11', ['Phone', PH, true], ['Linux', LIN, false]);
  check(/H26[45]/.test((await st(A)).codec), 'a phone packs with its chip even for a Linux computer: ' + (await st(A)).codec); check(await size(A) === 1, 'the full picture at first');
  const n0 = await A.evaluate(() => window.__draws); await wait(1500); const n1 = await A.evaluate(() => window.__draws); check(n1 === n0 && await A.evaluate(() => document.querySelector('#ambient').hidden), `nothing is drawn behind the video (${n1 - n0})`);
  await A.evaluate(() => { window.__F = { fps: 22, src: 30, why: 'none', by: [1000, 30] }; }); check(await until(async () => (await size(A)) === 1.2, 16000), '22 of 30 frames: one step smaller, 900 lines ' + JSON.stringify(await st(A))); await wait(6000); check(await size(A) === 1.2, 'smooth there: it stays');
  await A.evaluate(() => { window.__F = { fps: 30, src: 30, why: 'none' }; }); check(await until(async () => (await size(A)) === 1, 60000), 'cool again: back to the full picture ' + JSON.stringify(await st(A))); await A.context().close(); await D.context().close();
};
T.dim = async () => { // a dark room: the camera itself gives fewer frames
  const [A, D] = await pairUp('heat-two-22', ['Phone', PH, true], ['Mac', MAC, false]); await A.evaluate(() => { window.__F = { fps: 20, src: 20, why: 'none' }; });
  check(await until(async () => (await size(A)) > 1.4, 20000), 'few frames: a smaller picture is tried ' + JSON.stringify(await A.evaluate(() => { const n = [...window.__glass.peers.values()][0].net; return { ...n.ht, loss: n.loss, est: n.est, down: Math.round(performance.now() - n.downAt), rate: window.__glass.S.videoTrack.getSettings().frameRate }; }))); check(await until(async () => (await size(A)) === 1, 20000), 'it brings nothing: the full picture comes back ' + JSON.stringify(await st(A))); await wait(9000); check(await size(A) === 1, 'and is left alone');
  await A.evaluate(() => { window.__F = { fps: 22, src: 30, why: 'bandwidth' }; }); // the viewer: a window nobody looks at
  await D.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.__hid, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => (window.__hid ? 'hidden' : 'visible'), configurable: true }); window.__hid = true; }); check(await until(async () => (await size(A)) === 3, 16000), 'the other side does not look: 360 lines are enough ' + JSON.stringify(await st(A)));
  await D.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); }); check(await until(async () => (await size(A)) === 1, 2500), 'it looks again: the full picture at once ' + JSON.stringify(await st(A))); await A.context().close(); await D.context().close();
};
T.hotter = async () => { // it goes on heating up: every size brings fewer frames than are wanted, the smaller ones less badly
  const [A, D] = await pairUp('heat-more-44', ['Phone', PH, true], ['Mac', MAC, false]); await A.evaluate(() => { window.__F = { src: 30, why: 'none', at: [[1000, 21], [850, 22], [700, 23.5], [500, 29], [0, 30]] }; });
  const seen = []; await until(async () => { const x = (await st(A)).h; if (seen.at(-1) !== x) seen.push(x); return x === 540; }, 60000); check(seen.at(-1) === 540 && !seen.slice(1).includes(1080), 'hotter and hotter: down step by step, never back to the full picture in between: ' + seen.join(', ')); await wait(6000); check((await st(A)).h === 540, 'and it stays where it is smooth');
  await A.context().close(); await D.context().close();
};
T.pc = async () => { // a computer with an overloaded processor; and one that cannot decode what comes
  const [A, D] = await pairUp('heat-pcs-33', ['Mac', MAC, false], ['Laptop', MAC, false]); await A.evaluate(() => { window.__F = { fps: 14, src: 14, why: 'cpu' }; }); check(await until(async () => (await size(A)) === 1.5, 14000), 'a computer: 14 of 30 frames and "cpu": 720 lines ' + JSON.stringify(await st(A)));
  await A.evaluate(() => { window.__F = { fps: 30, src: 30, why: 'none' }; const n = [...window.__glass.peers.values()][0].net; n.cpuH = n.h = Infinity; }); await until(async () => (await size(A)) === 1, 5000);
  await D.evaluate(() => { window.__R = { t0: performance.now(), dec: 20 }; }); const small = await until(async () => (await st(A)).hint <= 720 && (await size(A)) >= 1.5, 16000); check(small, 'a device that shows 20 of 30 frames asks for 720 lines ' + JSON.stringify(await st(A)));
  await D.evaluate(() => { window.__R.dec = 30; }); check(await until(async () => (await size(A)) === 1, 20000), 'and for the full picture later ' + JSON.stringify(await st(A))); await A.context().close(); await D.context().close();
};
await Promise.all(Object.keys(T).filter((k) => !only.length || only.includes(k)).map((k) => T[k]().catch((e) => check(false, k + ' ' + e.message.slice(0, 300)))));
check(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close(); srv.kill(); console.log(bad ? 'HEAT FAILED' : 'heat: all good'); process.exit(bad ? 1 : 0);
