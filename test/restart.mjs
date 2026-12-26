// Our server starts again in the middle of a direct call (a release does that). The voice and the picture never went through it: they must go on over the very same connection.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'), PORT = +process.env.PORT || 3490, U = `http://localhost:${PORT}`;
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return Date.now() - t0 + 1; } catch {} await wait(100); } return 0; };
const start = async () => { const s = spawn('node', ['server.js'], { env: { ...process.env, PORT, MINIFY: '0', TOMB_FILE: '' }, stdio: 'ignore' }); await until(() => fetch(U + '/healthz').then((r) => r.ok)); return s; };
let srv = await start(); const b = await chromium.launch({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=fps=30'] }), errs = [];
const mk = async (name, room = 'restart-one-1') => { const c = await b.newContext({ viewport: { width: 1100, height: 700 }, permissions: ['camera', 'microphone'] }); await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`${U}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); return p; };
const up = (p, n = 1) => until(() => p.evaluate((n) => { const q = [...window.__glass.peers.values()]; return q.length === n && q.every((x) => x.pc?.connectionState === 'connected'); }, n), 25000);
const look = (p) => p.evaluate(() => { window.__pc ||= [...window.__glass.peers.values()].map((x) => x.pc); window.__fr = 0; window.__gap = 0; const v = [...window.__glass.tiles.entries()].find(([k]) => window.__glass.peers.has(k))[1].video; let last = performance.now(); const f = () => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; window.__fr++; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); });
const same = (p) => p.evaluate(() => { const q = [...window.__glass.peers.values()]; return { n: q.length, same: q.every((x) => window.__pc.includes(x.pc)), up: q.every((x) => x.pc?.connectionState === 'connected'), gap: Math.round(window.__gap), fr: window.__fr, ws: window.__glass.S.ws?.readyState }; });
const halt = () => new Promise((r) => { srv.once('exit', r); srv.kill('SIGKILL'); });
try {
  const A = await mk('Anna'), D = await mk('Dima'); check(await up(A) && await up(D), 'the call is up'); await wait(3000); await look(A); await look(D);
  await halt(); await wait(1500); srv = await start(); check(await until(() => Promise.all([A, D].map((p) => p.evaluate(() => window.__glass.S.ws?.readyState === 1 && document.body))).then((r) => r.every(Boolean)), 15000), 'both have a socket again');
  await wait(9000); for (const [p, n] of [[A, 'Anna'], [D, 'Dima']]) { const r = await same(p); check(r.n === 1 && r.same && r.up, `${n}: the same connection as before ${JSON.stringify(r)}`); check(r.gap < 700, `${n}: the picture never stood (longest pause ${r.gap} ms)`); }
  // Anna's socket drops once more right after the restart: the fifteen seconds of waiting for Dima must not run out and close a healthy call
  await halt(); srv = await start(); await until(() => A.evaluate(() => window.__glass.S.ws?.readyState === 1), 15000); await A.evaluate(() => window.__glass.S.ws.close()); await wait(17000);
  for (const [p, n] of [[A, 'Anna'], [D, 'Dima']]) { const r = await p.evaluate(() => { const q = [...window.__glass.peers.values()]; return { n: q.length, up: q.every((x) => x.pc?.connectionState === 'connected') }; }); check(r.n === 1 && r.up, `${n}: still in the call 17 s after a second drop ${JSON.stringify(r)}`); }
  const C = await mk('Vera'); check(await up(C, 2) && await up(A, 2) && await up(D, 2), 'a third person can come in after it'); 
  // One of two leaves while the server is away: nobody waits for them for ever
  await halt(); await D.close(); srv = await start(); check(await until(() => A.evaluate(() => window.__glass.peers.size === 1), 25000), 'who left while the server was away does not stay on the screen'); check(await up(A) && await up(C), 'the others go on');
  // A page that was loaded again meanwhile is a new page: a new connection
  await halt(); await C.goto('about:blank'); srv = await start(); await C.goto(`${U}/r/restart-one-1`); if (await until(() => C.isVisible('#joinBtn'), 6000)) await C.click('#joinBtn'); check(await up(A) && await up(C), 'a page loaded again meanwhile: connected anew');
  check(!errs.length, 'no script errors ' + errs.join(' | '));
} catch (e) { check(false, e.stack); }
await b.close(); srv.kill(); console.log(bad ? `FAILED: ${bad}` : 'RESTART OK'); process.exit(bad ? 1 : 0);
