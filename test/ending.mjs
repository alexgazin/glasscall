// The red key: the screen of the end comes at once and whole, the slow closing after it. The microphone is silent at once; camera, microphone and connections are really given back; coming back into the call works.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3190, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const until = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(100); } return false; };
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const mk = async (name, phone) => {
  const c = await b.newContext({ ...(phone ? { viewport: { width: 430, height: 850 }, isMobile: true, hasTouch: true, userAgent: UA } : { viewport: { width: 1200, height: 800 } }), permissions: ['camera', 'microphone'] });
  await c.addInitScript(() => {
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__tr = []; window.__pcs = [];
    navigator.mediaDevices.getUserMedia = async (o) => { const s = await g(o); window.__tr.push(...s.getTracks()); return s; };
    const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } close() { window.__closeAt ||= performance.now(); super.close(); } };
  });
  const p = await c.newPage(); p.on('pageerror', (e) => check(false, `${name}: ${e.message}`));
  await p.goto(`http://localhost:${PORT}/r/ending-1`); await p.fill('#lobbyName', name); await wait(400); await p.click('#joinBtn'); return p;
};
const seen = (p) => until(() => p.evaluate(() => [...document.querySelectorAll('.tile:not(.self) video')].some((v) => v.videoWidth && v.currentTime > 0)), 15000);
const press = (p) => p.evaluate(() => new Promise((done) => { // what is there in the same moment, and what a frame later
  window.__closeAt = 0; const t0 = performance.now(), mics = window.__tr.filter((t) => t.kind === 'audio' && t.readyState === 'live'); document.querySelector('#bLeave').click();
  const first = { view: document.body.dataset.view, there: document.querySelector('#endedArt').classList.contains('there'), quiet: mics.every((t) => !t.enabled), closed: !!window.__closeAt, moving: document.querySelector('#ended').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getKeyframes().some((k) => k.transform || k.clipPath)).length, amb: document.body.dataset.ambient };
  requestAnimationFrame(() => { first.closedInFrame = !!window.__closeAt; setTimeout(() => done({ ...first, closeAfter: Math.round(window.__closeAt - t0) }), 1200); });
}));
const given = (p) => until(() => p.evaluate(() => window.__tr.every((t) => t.readyState === 'ended') && window.__pcs.every((x) => x.signalingState === 'closed')), 3000);
try {
  const A = await mk('Alex'), P = await mk('Mira', true); check((await seen(A)) && (await seen(P)), 'two people see each other');
  check(await until(() => P.evaluate(() => { const i = [...document.querySelectorAll('#endedArt img')]; return i.length === 2 && i.every((x) => x.complete && x.naturalWidth); }), 20000), 'the picture of the end is fetched during the call');
  for (const [who, p] of [['phone', P], ['computer', A]]) {
    const r = await press(p); console.log(who, JSON.stringify(r));
    check(r.view === 'ended' && r.there, `${who}: the end stands there with its picture in the moment of the press`); check(r.quiet, `${who}: the microphone is silent at once`);
    check(!r.closed && !r.closedInFrame && r.closeAfter > 0, `${who}: the connection is closed after the new screen (${r.closeAfter} ms)`); check(r.moving === 0, `${who}: nothing in it moves (${r.moving})`); if (p === P) check(r.amb === 'off', 'phone: no light is started');
    check(await given(p), `${who}: camera, microphone and connections are given back`);
    if (p === P) { check(await until(() => A.evaluate(() => window.__glass.peers.size === 0), 4000), 'the other one learns it at once'); await P.click('#rejoin'); await until(() => P.isVisible('#joinBtn'), 3000); if (await P.isVisible('#joinBtn')) await P.click('#joinBtn'); check((await seen(P)) && (await seen(A)), 'back in the call: both see each other'); check(await P.evaluate(() => window.__tr.some((t) => t.kind === 'audio' && t.readyState === 'live' && t.enabled)), 'and the microphone is on again'); }
  }
} catch (e) { check(false, e.message); }
await b.close(); srv.kill(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
