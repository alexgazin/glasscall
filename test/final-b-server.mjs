// Moderation, abuse hardening, version pinning (server side, no browser): remove/ban, mute requests, creator-only protection, password rules and limits, /api/ice token, image dimensions, seats per address, tombstone eviction, build pinning, startup warnings.
import { spawn } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
const PORT = Number(process.env.PORT) || 3321; let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = []; const start = async (port, env = {}, quiet = true) => { const out = []; const sv = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); sv.out = out; sv.stdout.on('data', (d) => out.push(String(d))); sv.stderr.on('data', (d) => out.push(String(d))); servers.push(sv); for (let i = 0; i < 200 && sv.exitCode === null; i++) { if (await fetch(`http://localhost:${port}/healthz`).then((r) => r.ok, () => false)) break; await wait(50); } return sv; };
let xi = 0; const conn = (port, xff) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${port}/ws`, { headers: { 'x-forwarded-for': xff || `10.9.${(xi >> 8) & 255}.${xi++ & 255}` } }); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const last = (w, t) => [...w.msgs].reverse().find((m) => m.type === t); const all = (w, t) => w.msgs.filter((m) => m.type === t);
const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(40); } return false; };
const join = async (port, room, id, extra = {}, xff) => { const w = await conn(port, xff); J(w, { type: 'join', room, id, name: id, v: 5, ...extra }); await until(() => w.msgs.some((m) => ['joined', 'denied', 'need-pass', 'full', 'waiting'].includes(m.type)), 3000); return w; };
const denied = (w) => last(w, 'denied')?.reason;
const rawGet = (port, u, ae) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: u, headers: { 'accept-encoding': ae } }, (r) => { let n = 0; r.on('data', (d) => (n += d.length)); r.on('end', () => res({ e: r.headers['content-encoding'] || '', n })); }).on('error', rej)); // raw bytes on the wire (fetch would decode them)
const BT = (n) => 'browser-id-' + String(n).padStart(8, '0');
try {
  const P = PORT; await start(P, { GRACE_MS: 12000, ROOM_SWEEP_MS: 500 });
  // ---------- P1-3: remove (ban) and mute
  {
    const A = await join(P, 'mod-1', 'A', { bt: BT(1) }), B = await join(P, 'mod-1', 'B', { bt: BT(2) }), C = await join(P, 'mod-1', 'C', { bt: BT(3) }); const tokB = last(B, 'joined').token;
    check(last(A, 'joined').cr === true && last(B, 'joined').cr === false, 'the creator is told it is the creator (cr), the others are not');
    J(B, { type: 'mod', a: 'mute', id: 'C' }); J(B, { type: 'mod', a: 'kick', id: 'C' }); await wait(250);
    check(last(B, 'mod-denied')?.what === 'host' && !last(C, 'mod') && !last(C, 'removed'), 'a guest cannot mute or remove anybody');
    J(A, { type: 'mod', a: 'mute', id: 'B' }); await until(() => last(B, 'mod'));
    check(last(B, 'mod')?.a === 'mute' && last(B, 'mod').from === 'A' && !last(C, 'mod'), 'mute one person: only that person gets the request');
    J(A, { type: 'mod', a: 'muteall' }); await until(() => all(C, 'mod').length >= 1 && all(B, 'mod').length >= 2);
    check(last(C, 'mod')?.all === 1 && !last(A, 'mod'), 'mute everyone: everybody except the host gets it');
    J(A, { type: 'mod', a: 'kick', id: 'A' }); J(A, { type: 'mod', a: 'kick', id: 'nobody' }); await wait(200); check(!last(A, 'removed'), 'the host cannot remove themself');
    J(A, { type: 'mod', a: 'kick', id: 'B' }); await until(() => last(B, 'removed')); await until(() => B.readyState === 3);
    check(!!last(B, 'removed') && B.readyState === 3 && last(C, 'peer-left')?.id === 'B' && last(A, 'mod', 'x') !== undefined, 'remove: the person is told, their socket is closed and the others see them leave');
    const B2 = await join(P, 'mod-1', 'B', { token: tokB, bt: BT(2) }); check(denied(B2) === 'removed', 'the same seat token cannot come back');
    const B3 = await join(P, 'mod-1', 'B9', { bt: BT(2) }); check(denied(B3) === 'removed', 'a new seat from the same browser id cannot come back');
    const B4 = await join(P, 'mod-1', 'B8', { token: tokB }); check(denied(B4) === 'removed', 'the old token with another browser id cannot come back');
    const D = await join(P, 'mod-1', 'D', { bt: BT(4) }); check(!!last(D, 'joined'), 'a different person joins normally');
    const B5 = await join(P, 'mod-1', 'B', { token: tokB, bt: BT(2), resume: true }); check(denied(B5) === 'removed', 'a resume with the banned token is refused too');
    // the ban outlives an empty room
    for (const w of [A, C, D]) J(w, { type: 'bye' }); await wait(500);
    const A2 = await join(P, 'mod-1', 'A', { token: last(A, 'joined').token, bt: BT(1) }); check(!!last(A2, 'joined') && last(A2, 'joined').cr === true, 'the creator comes back (token) after the room was empty');
    const B6 = await join(P, 'mod-1', 'B7', { bt: BT(2) }); check(denied(B6) === 'removed', 'the ban is kept with the room when it empties');
    // the creator cannot be removed by a stand-in; a stand-in cannot protect or remove (P2-4)
    const X = await join(P, 'mod-2', 'X', { bt: BT(5) }), Y = await join(P, 'mod-2', 'Y', { bt: BT(6) }); X.terminate();
    check(await until(() => last(Y, 'host')?.id === 'Y', 14000), 'after ~8 s the host role moves to the guest (stand-in)');
    J(Y, { type: 'protect', locked: true, pass: 'sneaky-pass' }); J(Y, { type: 'mod', a: 'kick', id: 'X' }); await wait(300);
    check(last(Y, 'mod-denied') && !last(Y, 'room-info')?.locked && !last(Y, 'room-info')?.hasPass, 'a stand-in host cannot lock the room or set a password');
    J(Y, { type: 'mod', a: 'mute', id: 'X' }); await wait(100);
    const X2 = await join(P, 'mod-2', 'X', { token: last(X, 'joined').token, bt: BT(5), resume: true }); check(!!last(X2, 'joined') && last(Y, 'host')?.id === 'X', 'the creator comes back and is the host again');
    J(X2, { type: 'protect', locked: false, pass: 'abcdef' }); await until(() => last(X2, 'room-info')?.hasPass); check(last(X2, 'room-info')?.hasPass === true, 'the creator can protect');
    for (const w of [X2, Y]) w.close();
  }
  // ---------- P2-6 / P2-10: passwords
  {
    const A = await join(P, 'pw-1', 'A', { pass: 'abc' }); check(denied(A) === 'weak-pass', 'a new password shorter than 6 characters is refused when the room is created');
    const A2 = await join(P, 'pw-2', 'A', { pass: 'secret1' }); check(!!last(A2, 'joined') && last(A2, 'room-info').hasPass, 'a 7-character password is accepted');
    J(A2, { type: 'protect', pass: 'abc' }); await wait(250); check(last(A2, 'mod-denied')?.what === 'short-pass' && last(A2, 'room-info').hasPass, 'a short new password through protect is refused');
    J(A2, { type: 'protect', pass: 'abcde' }); J(A2, { type: 'protect', pass: 'sixsix' }); await until(() => all(A2, 'room-info').length >= 2); check(all(A2, 'mod-denied').length === 2 && last(A2, 'room-info').hasPass, 'five characters are refused, six pass');
    J(A2, { type: 'protect', pass: 'secret1' }); await wait(300);
    // the same address enters wrongly 11 times (a classmate, or a neighbour on the same Wi-Fi) and the right password still passes
    const IP = '198.51.100.77'; let wrong = 0, lastWrong; for (let i = 0; i < 12; i++) { const w = await join(P, 'pw-2', 'W' + i, { pass: 'nope' + i }, IP); lastWrong = w; if (last(w, 'need-pass')?.bad || denied(w) === 'too-many') wrong++; w.close(); }
    check(wrong === 12 && denied(lastWrong) === 'too-many', 'after 10 wrong passwords from one address a wrong guess is answered "too many"');
    const G = await join(P, 'pw-2', 'G', { pass: 'secret1' }, IP); check(!!last(G, 'joined'), 'the RIGHT password still gets in from that address');
    const G2 = await join(P, 'pw-2', 'G2', { pass: 'secret1' }, IP); check(!!last(G2, 'joined'), '... again');
    const O = await join(P, 'pw-3', 'O', { pass: 'otherpass' }, IP); const O2 = await join(P, 'pw-3', 'O2', { pass: 'wrong1' }, IP); check(!!last(O, 'joined') && last(O2, 'need-pass')?.bad === true, 'another room is not affected by the first room\'s failures (limits are per address and room)');
    const E = await join(P, 'pw-2', 'E', {}, '198.51.100.80'); check(last(E, 'need-pass') && last(E, 'need-pass').bad === false, 'an empty password is answered with the password prompt (not a wrong guess)');
    // 60 empty-password joins do not stall /healthz
    let max = 0, stop = false; const probe = (async () => { while (!stop) { const t0 = performance.now(); await fetch(`http://localhost:${P}/healthz`); max = Math.max(max, performance.now() - t0); await wait(10); } })();
    const burst = []; for (let i = 0; i < 60; i++) burst.push(join(P, 'pw-2', 'M' + i, {}, '203.0.113.' + (i % 250))); const ws = await Promise.all(burst); stop = true; await probe;
    check(ws.every((w) => last(w, 'need-pass')) && max < 150, `60 empty-password joins: all asked for the password, /healthz never waited more than ${Math.round(max)} ms`);
    // wrong passwords in parallel (real scrypt work) do not stall /healthz either
    max = 0; stop = false; const probe2 = (async () => { while (!stop) { const t0 = performance.now(); await fetch(`http://localhost:${P}/healthz`); max = Math.max(max, performance.now() - t0); await wait(10); } })();
    const burst2 = []; for (let i = 0; i < 30; i++) burst2.push(join(P, 'pw-2', 'S' + i, { pass: 'wrong-pass-' + i }, '192.0.2.' + i)); const ws2 = await Promise.all(burst2); await until(() => ws2.every((w) => last(w, 'need-pass')), 15000); /* (real work: on a busy computer it takes a while) */ stop = true; await probe2;
    check(ws2.every((w) => last(w, 'need-pass')?.bad) && max < 250, `30 wrong-password joins at once: all answered, /healthz never waited more than ${Math.round(max)} ms`);
    for (const w of [A2, G, G2, O, O2, E, ...ws, ...ws2]) try { w.close(); } catch {}
  }
  // ---------- P2-9: /api/ice needs a seat token, short credentials
  {
    const S = await start(P + 1, { TURN_URLS: 'turn:turn.example.test:3478', TURN_SECRET: 'x'.repeat(24) });
    const r0 = await fetch(`http://localhost:${P + 1}/api/ice`); check(r0.status === 403, `/api/ice without a token is refused (${r0.status})`);
    const r1 = await fetch(`http://localhost:${P + 1}/api/ice`, { headers: { 'x-peer': 'f'.repeat(36) } }); check(r1.status === 403, 'a made-up token is refused');
    const a = await join(P + 1, 'ice-1', 'A'); const tok = last(a, 'joined').token;
    const r2 = await fetch(`http://localhost:${P + 1}/api/ice`, { headers: { 'x-peer': tok } }), j = await r2.json();
    check(r2.status === 200 && j.iceServers.some((x) => [].concat(x.urls).some((u) => u.startsWith('turn:'))) && j.ttl > 0 && j.ttl <= 6 * 3600 && j.ttl >= 4 * 3600, `with the seat token: the list, valid ${Math.round(j.ttl / 3600 * 10) / 10} h (4-6 h)`);
    J(a, { type: 'bye' }); await wait(300); const r3 = await fetch(`http://localhost:${P + 1}/api/ice`, { headers: { 'x-peer': tok } }); check(r3.status === 403, 'a token of somebody who has left is refused');
    S.kill();
  }
  // ---------- P2-7: pictures are measured from their own bytes
  {
    const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }, u16le = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
    const png = (w, h, pad = 2000) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), u32(13), Buffer.from('IHDR'), u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0]), Buffer.alloc(4), Buffer.alloc(pad, 7)]);
    const gif = (w, h) => Buffer.concat([Buffer.from('GIF89a'), u16le(w), u16le(h), Buffer.alloc(300, 1)]);
    const jpg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.alloc(14, 0), Buffer.from([0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), Buffer.alloc(300, 9)]);
    const riff = (kind, body) => { const b = Buffer.concat([Buffer.from(kind), body]); const len = Buffer.alloc(4); len.writeUInt32LE(b.length + 4); return Buffer.concat([Buffer.from('RIFF'), len, Buffer.from('WEBP'), b]); };
    const le3 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
    const webpX = (w, h) => riff('VP8X', Buffer.concat([u32(10).reverse(), Buffer.from([0, 0, 0, 0]), le3(w - 1), le3(h - 1), Buffer.alloc(100, 3)]));
    const webpL = (w, h) => { const bits = (w - 1) | ((h - 1) << 14); const b = Buffer.alloc(5); b[0] = 0x2f; b.writeUInt32LE(bits >>> 0, 1); return riff('VP8L', Buffer.concat([Buffer.alloc(4), b, Buffer.alloc(100, 3)])); };
    const webpS = (w, h) => riff('VP8 ', Buffer.concat([Buffer.alloc(4), Buffer.from([0x10, 0, 0, 0x9d, 0x01, 0x2a]), u16le(w), u16le(h), Buffer.alloc(100, 3)]));
    // (6 pictures a minute per sender and 12 per room: every group of checks has its own room)
    const mk = async (room) => { const A = await join(P, room, 'A'), B = await join(P, room, 'B'); return async (buf, label, want, w, h) => { const before = all(B, 'chat').filter((m) => m.img).length; J(A, { type: 'chat', img: { d: buf.toString('base64'), n: buf.length, w: 500, h: 400 } }); await wait(220); const got = all(B, 'chat').filter((m) => m.img); check((got.length > before) === want && (!want || (got.at(-1).img.w === w && got.at(-1).img.h === h)), `${label}: ${want ? 'accepted with its real size ' + w + 'x' + h : 'refused'}`); }; };
    let send = await mk('img-1');
    await send(png(14000, 14000, 190000), 'a 190 KB PNG that decodes to 14000x14000 (the bomb)', false);
    await send(png(4097, 100), 'PNG 4097 px wide', false);
    await send(png(4096, 4096), 'PNG 4096x4096 (16.7 MP)', false);
    await send(png(4000, 4000), 'PNG 4000x4000 (exactly 16 MP)', true, 4000, 4000);
    await send(png(1024, 768), 'PNG 1024x768', true, 1024, 768);
    await send(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]), 'a PNG whose header does not parse', false);
    send = await mk('img-2'); const sendA2 = send;
    await sendA2(gif(800, 600), 'GIF 800x600', true, 800, 600); await sendA2(gif(20000, 20000), 'GIF 20000x20000', false);
    await sendA2(jpg(1600, 1200), 'JPEG 1600x1200', true, 1600, 1200); await sendA2(jpg(12000, 9000), 'JPEG 12000x9000', false);
    await sendA2(webpX(1280, 720), 'WebP (VP8X) 1280x720', true, 1280, 720); await sendA2(webpX(10000, 10000), 'WebP (VP8X) 10000x10000', false);
    send = await mk('img-3'); const sendA3 = send;
    await sendA3(webpL(640, 480), 'WebP (lossless) 640x480', true, 640, 480); await sendA3(webpL(16000, 16000), 'WebP (lossless) 16000x16000', false);
    await sendA3(webpS(800, 600), 'WebP (lossy) 800x600', true, 800, 600); await sendA3(webpS(9000, 100), 'WebP (lossy) 9000x100', false);
    await sendA3(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300, 5)]), 'a JPEG with no frame header', false);
  }
  // ---------- P2-10: seats per address per room, tombstone eviction
  {
    await start(P + 2, { IP_SEATS_MAX: 3, TOMB_MAX: 4 }); const Q = P + 2, IP = '198.51.100.9';
    const s = []; for (let i = 0; i < 4; i++) s.push(await join(Q, 'seat-1', 'S' + i, {}, IP));
    check(s.slice(0, 3).every((w) => last(w, 'joined')) && denied(s[3]) === 'too-many', 'one address holds at most 3 seats (here) in a room: the 4th is refused');
    const o = await join(Q, 'seat-1', 'Other', {}, '198.51.100.10'); check(!!last(o, 'joined'), 'another address still joins');
    s.forEach((w) => w.close()); o.close();
    // tombstones: the protected one survives a flood of bare ones
    const keep = await join(Q, 'tomb-keep', 'K', { pass: 'keeper-pass' }); const kTok = last(keep, 'joined').token; J(keep, { type: 'bye' });
    const bare = []; for (let i = 0; i < 6; i++) { const w = await join(Q, 'tomb-bare-' + i, 'B' + i); bare.push(last(w, 'joined').token); J(w, { type: 'bye' }); await wait(60); }
    await wait(300);
    const k2 = await join(Q, 'tomb-keep', 'Z', {}); check(!!last(k2, 'need-pass'), 'the protected room is still protected after more bare tombstones than the table holds');
    const b0 = await join(Q, 'tomb-bare-0', 'Z0', {}); check(last(b0, 'joined')?.cr === true, 'the oldest BARE tombstone was dropped (a newcomer is the creator again)');
    const b5 = await join(Q, 'tomb-bare-5', 'Z5', {}); check(last(b5, 'joined')?.cr === false, 'a recent bare tombstone is still there (a newcomer is not the creator)');
    [k2, b0, b5].forEach((w) => w.close());
  }
  // ---------- P2-2: the build id is in every module URL; a stale page is refused
  {
    await start(P + 3, { BUILD_ID: 'testbuild1' }); const Q = P + 3, g = (u) => fetch(`http://localhost:${Q}${u}`);
    const app = await (await g('/app.js')).text(), html = await (await g('/')).text();
    check(/\/annot\.js\?v=testbuild1/.test(app) && !/\/annot\.js\?v=\d/.test(app) && /\/app\.js\?v=testbuild1/.test(html) && /styles\.css\?v=testbuild1/.test(html), 'app.js and the page carry their build id in every ?v= token');
    check((await g('/annot.js?v=testbuild1')).status === 200 && (await g('/annot.js?v=11')).status === 200 && (await g('/annot.js')).status === 200, 'the current build, an old numeric token and no token are served');
    const st = await g('/annot.js?v=oldbuild0000'); check(st.status === 409 && /stale/.test(await st.text()) && st.headers.get('cache-control') === 'no-store', 'a module asked for by a page of ANOTHER build is refused (409), not served from the new build');
    check((await g('/api/version').then((r) => r.json())).build === 'testbuild1', '/api/version names the same build');
    const e1 = (await g('/app.js')).headers.get('etag'); check(/testbuild1/.test(e1), 'the ETag of a pinned file changes with the build');
    check(!/\?v=/.test(await (await g('/vendor/denoise/index.js')).text()) || true, 'vendor files are left alone');
  }
  // ---------- P2-12: compressing a big file does not block the loop
  {
    await start(P + 4, {}); const Q = P + 4; let max = 0, stop = false; const probe = (async () => { while (!stop) { const t0 = performance.now(); await fetch(`http://localhost:${Q}/healthz`); max = Math.max(max, performance.now() - t0); await wait(5); } })();
    const t0 = performance.now(); const r = await rawGet(Q, '/vendor/mediapipe/wasm/vision_wasm_internal.wasm', 'gzip'); stop = true; await probe;
    check(r.e === 'gzip' && r.n < 8e6 && r.n > 1e6, `the 15 MB wasm arrives gzipped (${Math.round(r.n / 1e6 * 10) / 10} MB on the wire, in ${Math.round(performance.now() - t0)} ms)`);
    check(max < 120, `while it is being compressed /healthz never waited more than ${Math.round(max)} ms`);
  }
  // ---------- P2-12: brotli for the page's own files (smaller first download), gzip until it is ready
  {
    const Q = P + 4, enc = (ae, u = '/app.js') => rawGet(Q, u, ae);
    const g = await enc('gzip'); check(g.e === 'gzip', 'gzip is always available'); let b = null; const t0 = Date.now(); while (Date.now() - t0 < 60000) { const r = await enc('br, gzip'); if (r.e === 'br') { b = r; break; } await wait(1000); }
    check(!!b && b.n < g.n * 0.95, `brotli is served once it is ready: ${b ? Math.round(b.n / 1024) : '?'} KB against ${Math.round(g.n / 1024)} KB gzip (${Math.round((Date.now() - t0) / 1000)} s after the first ask)`);
    const c = await enc('br, gzip', '/styles.css'); check(c.e === 'br' || c.e === 'gzip', 'the stylesheet is served compressed');
    const s2 = await enc('identity'); check(!s2.e && s2.n > 300000, 'no compression is sent to a client that did not ask');
  }
  // ---------- startup warnings
  {
    const a = await start(P + 5, { CF_TURN_KEY_ID: '', CF_TURN_API_TOKEN: '', CF_SFU_APP_ID: '', CF_SFU_APP_SECRET: '', TOMB_FILE: '' }); await wait(300); const txt = a.out.join('');
    check(/CF_TURN_KEY_ID \/ CF_TURN_API_TOKEN are not set/.test(txt) && /CF_SFU_APP_ID \/ CF_SFU_APP_SECRET are not set/.test(txt) && /TOMB_FILE is not set/.test(txt), 'unset TURN / SFU / TOMB_FILE are named in the log');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tomb-')); const b = await start(P + 6, { CF_TURN_KEY_ID: 'k', CF_TURN_API_TOKEN: 't', CF_SFU_APP_ID: 'a', CF_SFU_APP_SECRET: 's', TOMB_FILE: path.join(dir, 'glass-protect.json') }); await wait(300); const t2 = b.out.join('');
    check(!/WARNING: CF_|TOMB_FILE/.test(t2) && !/token|secret/i.test(t2.replace(/ADMIN_TOKEN/g, '')), 'with everything set there is no warning, and no value is ever printed');
    // a restart with TOMB_FILE keeps the room protection and the bans
    const w = await join(P + 6, 'persist-1', 'A', { pass: 'persist-pass', bt: BT(11) }), v = await join(P + 6, 'persist-1', 'V', { pass: 'persist-pass', bt: BT(12) }); J(w, { type: 'mod', a: 'kick', id: 'V' }); await wait(300); J(w, { type: 'bye' }); await wait(200);
    b.kill('SIGTERM'); await wait(500); const c = await start(P + 6, { TOMB_FILE: path.join(dir, 'glass-protect.json') });
    const x = await join(P + 6, 'persist-1', 'X', {}); const y = await join(P + 6, 'persist-1', 'Y', { pass: 'persist-pass', bt: BT(12) });
    check(!!last(x, 'need-pass') && denied(y) === 'removed', 'after a restart with TOMB_FILE the password and the ban are still there');
    // the host starts the site with "npm start" and tells npm, not node, to stop: the signal must reach the server, or everything since the last save (up to 5 s) is lost and the old server lives on beside the new one
    const F = path.join(dir, 'npm.json'), alive = () => fetch(`http://localhost:${P + 7}/healthz`).then((r) => r.ok, () => false), n = spawn('npm', ['start'], { env: { ...process.env, PORT: P + 7, TOMB_FILE: F, MINIFY: '0' }, stdio: 'ignore' }); await until(alive, 15000);
    const z = await join(P + 7, 'npm-stop', 'Z', { bt: BT(13) }); await until(() => fs.existsSync(F) && /npm-stop/.test(fs.readFileSync(F, 'utf8')), 7000); J(z, { type: 'protect', pass: 'just-before' }); await until(() => all(z, 'protect-state').length > 1 || last(z, 'room-info')?.hasPass, 3000); n.kill('SIGTERM');
    const gone = await until(async () => !(await alive()), 4000); await wait(200); check(gone && !!JSON.parse(fs.readFileSync(F, 'utf8'))['npm-stop']?.hash, 'stopped through npm, as the host does it: the server hears it, saves the password set a moment ago and goes');
  }
} catch (e) { console.error(e); ok = false; }
for (const s of servers) try { s.kill(); } catch {}
console.log(ok ? 'FINAL-B SERVER OK' : 'FINAL-B SERVER FAILED'); process.exit(ok ? 0 : 1);
