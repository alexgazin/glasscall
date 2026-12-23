// Server hardening tests (no browser): crash resistance, id hijack, state sanitising, headers, origin check, rejoin grace.
import { spawn } from 'node:child_process'; import net from 'node:net'; import WebSocket from 'ws';
const PORT = +process.env.PORT || 3150; const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, GRACE_MS: 12000 /* really 30 s; shortened to keep the test quick */ }, stdio: 'inherit' }); await new Promise((r) => setTimeout(r, 800));
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const conn = (origin) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, origin ? { origin } : {}); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); w.on('unexpected-response', (_, r) => rej(new Error('http ' + r.statusCode))); });
const J = (w, o) => w.send(JSON.stringify(o)); const last = (w, t) => [...w.msgs].reverse().find((m) => m.type === t);
try {
  // 1. malformed frames must not kill the server
  const a = await conn(); a.send('null'); a.send('5'); a.send('[]'); a.send('{"type":5}'); J(a, { type: 'join', room: 'sec-1', id: 'A', name: 'Alice', token: 'x' }); await wait(200);
  const tokA = last(a, 'joined')?.token; check(!!tokA && tokA.length >= 32, 'join works after garbage frames, server issued a secret token');
  J(a, { type: 'protect', allowed: 5 }); J(a, { type: 'protect', allowed: {} }); J(a, { type: 'signal', to: 'zz', data: 'str' }); J(a, { type: 'meta', state: 'x' }); await wait(200);
  check((await fetch(`http://localhost:${PORT}/healthz`)).ok, 'server survived protect/signal/meta with wrong types');
  // 2. raw bad request line (new URL('//') used to throw)
  await new Promise((res) => { const s = net.connect(PORT, 'localhost', () => s.write('GET // HTTP/1.1\r\nHost: x\r\n\r\n')); s.on('data', () => {}); s.on('close', res); setTimeout(() => { s.destroy(); res(); }, 600); });
  check((await fetch(`http://localhost:${PORT}/healthz`)).ok, 'server survived "GET //"');
  // 3. id hijack: same peer id without the token is refused; the victim keeps its seat
  const b = await conn(); J(b, { type: 'join', room: 'sec-1', id: 'B', name: 'Bob' }); await wait(200);
  const evil = await conn(); J(evil, { type: 'join', room: 'sec-1', id: 'B', name: 'Mallory' }); await wait(200);
  check(last(evil, 'denied')?.reason === 'taken', 'joining with an existing peer id and no token is denied');
  check(b.readyState === WebSocket.OPEN && !last(a, 'peer-left'), 'the victim was not kicked');
  // 4. state sanitising: HTML/odd types never reach other peers
  J(b, { type: 'meta', state: { mic: true, cam: 'yes', camRes: ['<img src=x onerror=alert(1)>', 500], out: [1920, 1080, '<b>'], extra: 'z' } }); await wait(200);
  const st = last(a, 'meta')?.state; check(st && st.mic === true && !('cam' in st) && !('camRes' in st) && !('out' in st) && !('extra' in st), 'peer state is whitelisted (' + JSON.stringify(st) + ')');
  J(b, { type: 'meta', state: { camRes: [1280, 720, 30], out: [1280, 720, 'cpu'] } }); await wait(200);
  check(JSON.stringify(last(a, 'meta').state) === '{"camRes":[1280,720,30],"out":[1280,720,"cpu"]}', 'valid numeric state passes through');
  // 5. resume within the grace period: nobody notices
  const tokB = last(b, 'joined').token; a.msgs.length = 0; b.terminate(); await wait(1500);
  check(!last(a, 'peer-left'), 'a dropped socket does not announce peer-left immediately');
  const b2 = await conn(); J(b2, { type: 'join', room: 'sec-1', id: 'B', name: 'Bob', token: tokB, resume: true }); await wait(300);
  check(last(b2, 'joined')?.resumed === true && !last(a, 'peer-left') && !last(a, 'peer-joined'), 'resume takes the seat back silently');
  // 6. explicit bye removes at once; a lost socket is removed after the grace period
  a.msgs.length = 0; J(b2, { type: 'bye' }); await wait(300); check(!!last(a, 'peer-left'), 'bye announces peer-left immediately');
  const c = await conn(); J(c, { type: 'join', room: 'sec-1', id: 'C', name: 'Cy' }); await wait(200); a.msgs.length = 0; c.terminate(); await wait(9500);
  check(!last(a, 'peer-left') && last(a, 'peer-away')?.id === 'C', 'a lost socket keeps its seat (the others are told it is away) while the grace period runs'); await wait(3500);
  check(!!last(a, 'peer-left'), 'and is removed when the grace period is over');
  // 7. origin check + headers + SFU proxy auth
  let blocked = false; try { await conn('https://evil.example'); } catch { blocked = true; } check(blocked, 'cross-site WebSocket is refused');
  const r = await fetch(`http://localhost:${PORT}/`); check(/default-src 'self'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('x-frame-options') === 'DENY', 'CSP and X-Frame-Options are set');
  const p = await fetch(`http://localhost:${PORT}/api/sfu/sessions/new`, { method: 'POST', headers: { 'x-peer': tokA } }); check(p.status === 503 || p.status === 403, `SFU proxy refuses without SFU room/token (${p.status})`);
  const e1 = await fetch(`http://localhost:${PORT}/`, { headers: { 'if-none-match': r.headers.get('etag') } }); check(e1.status === 304, 'ETag revalidation returns 304');
  check((await fetch(`http://localhost:${PORT}/..%2f..%2fserver.js`)).status !== 200, 'path traversal attempt is not served');
  // 8. the client address behind the proxy (X-Forwarded-For): the RIGHT-most entry is the one the proxy wrote; whatever the client sent sits to its left and cannot pick its own limit bucket
  const spawnSrv = async (port, env) => { const sv = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, ...env }, stdio: 'ignore' }); for (let i = 0; i < 200 && sv.exitCode === null; i++) { if (await fetch(`http://localhost:${port}/healthz`).then((r) => r.ok, () => false)) break; await wait(50); } return sv; };
  const ice = async (port, xff) => (await fetch(`http://localhost:${port}/api/ice`, { headers: xff ? { 'x-forwarded-for': xff } : {} })).status;
  const burst = async (port, mk) => { const codes = []; for (let i = 0; i < 36; i++) codes.push(await ice(port, mk(i))); return codes.filter((c) => c === 429).length; };
  const s1 = await spawnSrv(PORT + 1, { ADMIN_TOKEN: 'a-long-enough-admin-token-1234' }); const s0 = await spawnSrv(PORT + 2, { TRUST_PROXY_HOPS: '0' });
  check((await burst(PORT + 1, (i) => `10.${i}.0.1, 203.0.113.9`)) >= 5, 'one trusted hop: a client that varies the LEFT part of X-Forwarded-For still hits the same limit (the right-most entry is its bucket)');
  check((await burst(PORT + 1, (i) => `198.51.100.${i + 20}`)) === 0, 'one trusted hop: distinct right-most addresses (what the proxy would write for distinct clients) have distinct buckets');
  check((await burst(PORT + 2, (i) => `198.51.100.${i + 20}`)) >= 5, 'TRUST_PROXY_HOPS=0: the header is ignored altogether, the socket address is the bucket');
  const me = await (await fetch(`http://localhost:${PORT + 1}/admin/annot`, { headers: { authorization: 'Bearer a-long-enough-admin-token-1234', 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } })).json(); check(me.you?.ip === '5.6.7.8' && me.you?.hops === 1, 'the admin echo shows which address the server takes as yours (' + me.you?.ip + ')');
  s1.kill(); s0.kill();
} catch (e) { console.error(e); ok = false; }
srv.kill(); console.log(ok ? 'SECURITY OK' : 'SECURITY FAILED'); process.exit(ok ? 0 : 1);
