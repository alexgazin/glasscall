// Round-2 package 1 (server): SFU proxy bound to the caller's own session, board opening rights, admit / muteall by the creator only, per-socket spam buckets, per-address picture cap.
import { spawn } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
const PORT = Number(process.env.PORT) || 3341; let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = []; const start = async (port, env = {}, quiet = true) => { const out = []; const sv = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); sv.out = out; sv.stdout.on('data', (d) => out.push(String(d))); sv.stderr.on('data', (d) => out.push(String(d))); servers.push(sv); for (let i = 0; i < 200 && sv.exitCode === null; i++) { if (await fetch(`http://localhost:${port}/healthz`).then((r) => r.ok, () => false)) break; await wait(50); } return sv; };
let xi = 0; const conn = (port, xff) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${port}/ws`, { headers: { 'x-forwarded-for': xff || `10.9.${(xi >> 8) & 255}.${xi++ & 255}` } }); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const last = (w, t) => [...w.msgs].reverse().find((m) => m.type === t); const all = (w, t) => w.msgs.filter((m) => m.type === t);
const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(40); } return false; };
const join = async (port, room, id, extra = {}, xff) => { const w = await conn(port, xff); J(w, { type: 'join', room, id, name: id, v: 5, ...extra }); await until(() => w.msgs.some((m) => ['joined', 'denied', 'need-pass', 'full', 'waiting'].includes(m.type)), 3000); return w; };
const denied = (w) => last(w, 'denied')?.reason;
const rawGet = (port, u, ae) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: u, headers: { 'accept-encoding': ae } }, (r) => { let n = 0; r.on('data', (d) => (n += d.length)); r.on('end', () => res({ e: r.headers['content-encoding'] || '', n })); }).on('error', rej)); // raw bytes on the wire (fetch would decode them)
const BT = (n) => 'browser-id-' + String(n).padStart(8, '0');

const FPORT = PORT + 10; let ok2 = true;
// a stand-in for the SFU's REST API: new sessions get a random id, everything else answers 200 {}
const fakeLog = []; const fake = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; fakeLog.push(req.method + ' ' + req.url); res.writeHead(200, { 'content-type': 'application/json' }); res.end(/sessions\/new$/.test(req.url) ? JSON.stringify({ sessionId: [...Array(32)].map(() => '0123456789abcdef'[Math.random() * 16 | 0]).join('') }) : '{}'); }).listen(FPORT, '127.0.0.1');
const api = (port, tok, method, p, body) => fetch(`http://localhost:${port}/api/sfu${p}`, { method, headers: { 'x-peer': tok, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
try {
  const P = PORT;
  await start(P, { SFU_AT: '2', CF_SFU_APP_ID: 'app1', CF_SFU_APP_SECRET: 'secret1', CF_SFU_API: `http://127.0.0.1:${FPORT}/v1`, BOARD_COOL_MS: '2500', IMG_IP_MAX: String(1024 * 1024), GRACE_MS: 12000 });
  // ---------- P1-1: /api/sfu is bound to the caller's own session
  {
    const A = await join(P, 'sfu-1', 'A'), B = await join(P, 'sfu-1', 'B'); await until(() => last(A, 'sfu-mode') || last(A, 'joined')?.sfu || last(B, 'joined')?.sfu);
    const tA = last(A, 'joined').token, tB = last(B, 'joined').token;
    const sA = (await (await api(P, tA, 'POST', '/sessions/new')).json()).sessionId, sB = (await (await api(P, tB, 'POST', '/sessions/new')).json()).sessionId;
    check(!!sA && !!sB && sA !== sB, 'each member can make a session of their own');
    J(A, { type: 'sfu-publish', sessionId: sA }); await until(() => last(B, 'sfu-peer'));
    check(last(B, 'sfu-peer')?.sessionId === sA, 'a published own session is announced to the room');
    // B tries to announce A's session as its own, and to act on it
    A.msgs.length = 0; J(B, { type: 'sfu-publish', sessionId: sA }); await wait(250); check(!last(A, 'sfu-peer'), 'a session that is not yours cannot be announced as yours');
    for (const [m, p] of [['PUT', '/tracks/close'], ['PUT', '/renegotiate'], ['PUT', '/tracks/update'], ['POST', '/tracks/new']]) { const n0 = fakeLog.length; const r = await api(P, tB, m, `/sessions/${sA}${p}`, { tracks: [] }); check(r.status === 403 && fakeLog.length === n0, `${m} ${p} on somebody else's session: 403 and nothing reaches the SFU`); }
    { const n0 = fakeLog.length; const r = await api(P, tA, 'PUT', `/sessions/${sA}/tracks/close`, { tracks: [] }); check(r.status === 200 && fakeLog.length === n0 + 1, 'the owner can act on their own session'); }
    { const r = await api(P, tB, 'POST', `/sessions/${sB}/tracks/new`, { tracks: [{ location: 'remote', sessionId: sA, trackName: 'cam' }] }); check(r.status === 200, 'a pull of a session the room has published works'); }
    { const n0 = fakeLog.length; const r = await api(P, tB, 'POST', `/sessions/${sB}/tracks/new`, { tracks: [{ location: 'remote', sessionId: 'f'.repeat(32), trackName: 'cam' }] }); check(r.status === 403 && fakeLog.length === n0, 'a pull of a session nobody in this room published is refused'); }
    { const r = await api(P, 'x'.repeat(40), 'POST', '/sessions/new'); check(r.status === 403, 'an unknown token has no access'); }
    const o = await join(P, 'sfu-2', 'O'), o2 = await join(P, 'sfu-2', 'O2'); const tO = last(o, 'joined').token; { const r = await api(P, tO, 'PUT', `/sessions/${sA}/tracks/close`, { tracks: [] }); check(r.status === 403, "a member of another room cannot touch it either"); }
  }
  // ---------- P1-2: the board
  {
    const A = await join(P, 'bd-1', 'A'), B = await join(P, 'bd-1', 'B'), C = await join(P, 'bd-1', 'C');
    check(last(B, 'room-info')?.boardOpen === false, 'room-info says: others may not open a board (default)');
    J(B, { type: 'an', a: 'open', ar: 160 }); await wait(250);
    check(last(B, 'mod-denied')?.what === 'board' && !all(A, 'an').some((m) => m.a === 'sess') && !all(C, 'an').some((m) => m.a === 'sess'), 'a guest cannot open a board by default (refused, nobody sees a session)');
    J(B, { type: 'an', a: 'oa', on: true }); await wait(150); check(last(B, 'mod-denied') && last(B, 'room-info')?.boardOpen === false, 'a guest cannot switch the permission on');
    J(A, { type: 'an', a: 'open', ar: 160 }); await until(() => last(C, 'an')?.a === 'sess'); const sA = last(C, 'an');
    check(sA.kind === 'board' && sA.owner === 'A', 'the host opens a board');
    J(A, { type: 'an', s: sA.s, a: 'close' }); await until(() => last(C, 'an')?.a === 'off');
    J(A, { type: 'an', a: 'oa', on: true }); await until(() => last(B, 'room-info')?.boardOpen === true); check(last(B, 'room-info')?.boardOpen === true && last(C, 'room-info')?.boardOpen === true, 'the host (creator) can allow others to open a board; everybody is told');
    // cooldown: the host just closed a board
    J(B, { type: 'an', a: 'open', ar: 160 }); await wait(250); check(last(B, 'mod-denied')?.what === 'board', 'right after the host closed a board nobody else can open one');
    await wait(2700); B.msgs.length = 0; C.msgs.length = 0; J(B, { type: 'an', a: 'open', ar: 160 }); await until(() => last(C, 'an')?.a === 'sess'); const sB = last(C, 'an');
    check(sB?.kind === 'board' && sB.owner === 'B', 'after the pause, a guest may open a board once the host allowed it');
    // the opener only draws: no mute, timer, poll, clear-all, permission switch
    C.msgs.length = 0; A.msgs.length = 0; J(B, { type: 'an', s: sB.s, a: 'mu', who: 'C', on: true }); J(B, { type: 'an', s: sB.s, a: 'tm', d: 60 }); J(B, { type: 'an', s: sB.s, a: 'pl', o: 3 }); J(B, { type: 'an', s: sB.s, a: 'perm', allow: false }); await wait(300);
    check(!all(C, 'an').some((m) => ['sess', 'tm', 'pl'].includes(m.a)), 'the opener of a board cannot mute drawing, start a timer or a poll, or switch drawing off');
    J(B, { type: 'an', s: sB.s, a: 'b', id: 'b1', t: 'p', c: '#ff0000', w: 30, p: [100, 100] }); await until(() => all(C, 'an').some((m) => m.a === 'b')); check(all(C, 'an').some((m) => m.a === 'b'), 'but draws');
    J(A, { type: 'an', s: sB.s, a: 'tm', d: 60 }); await until(() => last(C, 'an')?.a === 'tm'); check(last(C, 'an')?.a === 'tm', 'the host still runs the timer');
    J(B, { type: 'an', s: sB.s, a: 'close' }); await until(() => last(C, 'an')?.a === 'off'); check(last(C, 'an')?.a === 'off', 'the opener may close their own board');
    // cooldown applies only after the HOST closed one; the host can always open
    const sess = () => all(C, 'an').filter((m) => m.a === 'sess').pop(); C.msgs.length = 0; J(A, { type: 'an', a: 'open', ar: 160 }); await until(() => sess()); const s1 = sess()?.s; J(A, { type: 'an', s: s1, a: 'close' }); await wait(200); J(A, { type: 'an', a: 'open', ar: 160 }); await wait(250); check(sess()?.s > s1 && sess().owner === 'A', 'the host may reopen at once'); check(all(C, 'an').some((m) => m.a === 'tm' && m.rem > 0), 'and the timer that is running goes on there');
  }
  // ---------- P2-1: admit / muteall / knocks
  {
    const A = await join(P, 'ad-1', 'A', { bt: BT(11) }), B = await join(P, 'ad-1', 'B', { bt: BT(12) }); const tA = last(A, 'joined').token;
    J(A, { type: 'protect', approve: true }); await until(() => last(B, 'room-info')?.approve);
    const K1 = await join(P, 'ad-1', 'K1'); check(!!last(K1, 'waiting') && !!last(A, 'knock'), 'with the waiting room on, the creator sees the knock');
    check(!last(B, 'knock'), 'a guest never sees knocks while the creator is here');
    J(B, { type: 'admit', id: 'K1', ok: true }); await wait(250); check(!last(K1, 'joined'), 'a guest cannot admit');
    A.terminate(); check(await until(() => last(B, 'host')?.id === 'B', 14000), 'after ~8 s the host role moves to the guest (stand-in)');
    const K2 = await join(P, 'ad-1', 'K2'); await wait(300); check(!!last(K2, 'waiting') && !last(B, 'knock'), 'a stand-in host is not told of new knocks');
    J(B, { type: 'admit', id: 'K1', ok: true }); J(B, { type: 'admit', id: 'K2', ok: true }); await wait(300);
    check(last(B, 'mod-denied')?.what === 'admit' && !last(K1, 'joined') && !last(K2, 'joined'), 'a stand-in host cannot admit anybody');
    J(B, { type: 'mod', a: 'muteall' }); await wait(200); check(last(B, 'mod-denied')?.what === 'muteall', 'a stand-in host cannot mute everybody');
    const A2 = await join(P, 'ad-1', 'A', { token: tA, bt: BT(11), resume: false }); await until(() => all(A2, 'knock').length >= 2);
    check(all(A2, 'knock').map((m) => m.id).sort().join() === 'K1,K2', 'the knocks that waited are shown when the creator is back');
    J(A2, { type: 'admit', id: 'K1', ok: true }); await until(() => last(K1, 'joined')); check(!!last(K1, 'joined'), 'the creator admits');
    J(A2, { type: 'mod', a: 'muteall' }); await until(() => last(B, 'mod')?.all === 1); check(last(B, 'mod')?.all === 1, 'and the creator can mute everybody');
  }
  // ---------- P2-8: spam from one socket
  {
    const A = await join(P, 'sp-1', 'A'), B = await join(P, 'sp-1', 'B'), C = await join(P, 'sp-1', 'C');
    for (let i = 0; i < 40; i++) J(A, { type: 'snap', target: 'B' }); await wait(500); const snaps = all(B, 'snap').length; check(snaps >= 1 && snaps <= 5, `40 snapshot alerts in a burst: ${snaps} arrive (<= 5)`);
    for (let i = 0; i < 80; i++) J(A, { type: 'react', emoji: '👍' }); await wait(500); const rx = all(B, 'react').length; check(rx >= 5 && rx <= 14, `80 reactions in a burst: ${rx} arrive (<= 14)`);
    const m0 = all(B, 'meta').length; for (let i = 0; i < 100; i++) J(A, { type: 'meta', state: { mic: i % 2 === 0 } }); await wait(500); const mt = all(B, 'meta').length - m0; check(mt >= 10 && mt <= 40, `100 meta updates in a burst: ${mt} arrive (<= 40)`);
    J(C, { type: 'react', emoji: '🎉' }); J(C, { type: 'meta', state: { mic: true } }); await wait(250); check(all(B, 'react').some((m) => m.from === 'C') && all(B, 'meta').some((m) => m.from === 'C'), "somebody else's own bucket is untouched (and normal use gets through)");
  }
  // ---------- P2-8: one address cannot hold more than its share of pictures
  {
    const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
    const png = (pad) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), u32(13), Buffer.from('IHDR'), u32(800), u32(600), Buffer.from([8, 2, 0, 0, 0]), Buffer.alloc(4), Buffer.alloc(pad, 7)]);
    const ip = '203.0.113.77', rooms = ['im-1', 'im-2', 'im-3', 'im-4']; const ws = [];
    for (const r of rooms) { const w = await join(P, r, 'S', {}, ip); ws.push(w); const b = png(380 * 1024); J(w, { type: 'chat', img: { d: b.toString('base64'), n: b.length, w: 800, h: 600 } }); await wait(250); }
    const peek = await join(P, 'im-1', 'Z', {}, '198.51.100.5'); const h1 = last(peek, 'chat-history')?.msgs?.find((m) => m.img);
    check(h1 && h1.img.gone === 1, 'the first picture of an address that holds more than its share is dropped from the server (oldest first)');
    const peek4 = await join(P, 'im-4', 'Z', {}, '198.51.100.5'); const h4 = last(peek4, 'chat-history')?.msgs?.find((m) => m.img); check(h4 && h4.img.d && !h4.img.gone, 'the newest is kept');
    const other = await join(P, 'im-5', 'S', {}, '198.51.100.6'); const o = png(300 * 1024); J(other, { type: 'chat', img: { d: o.toString('base64'), n: o.length, w: 800, h: 600 } }); await wait(250); const pk = await join(P, 'im-5', 'Q', {}, '198.51.100.5'); check(!!last(pk, 'chat-history')?.msgs?.find((m) => m.img?.d), 'another address is not affected');
  }
} catch (e) { console.error(e); ok = false; }
for (const s of servers) s.kill(); fake.close();
console.log(ok ? 'FINAL2-C1 SERVER OK' : 'FINAL2-C1 SERVER FAILED'); process.exit(ok ? 0 : 1);
