// Server side of the first fix wave: guest cannot own moderation (B8), one knock per socket (B9), room protection survives an empty room / a restart (B10),
// per-address caps, idle rooms, image ceiling (B11), size after parse, password throttle on failures only, peer id, NUL path, friendly 404 (B12), other-tab denial (B25).
import { spawn } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs'; import WebSocket from 'ws';
const PORT = +process.env.PORT || 3171; const TF = path.join(os.tmpdir(), 'glass-tomb-' + process.pid + '.json'); try { fs.unlinkSync(TF); } catch {}
const start = (env = {}) => new Promise((res) => { const s = spawn('node', ['server.js'], { env: { ...process.env, PORT, GRACE_MS: 12000, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }); s.stdout.on('data', (d) => { if (/listening/.test(String(d))) res(s); }); });
const stop = (s) => new Promise((r) => { s.on('exit', r); s.kill('SIGTERM'); });
let srv = await start({ TOMB_FILE: TF });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const till = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(25)) if (f()) return true; return false; };
let ipn = 10; const nextIp = () => '10.77.' + (ipn >> 8) + '.' + (ipn++ & 255);
const conn = (ip = nextIp()) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': ip } }); w.msgs = []; w.ip = ip; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const last = (w, t) => [...w.msgs].reverse().find((m) => m.type === t); const all = (w, t) => w.msgs.filter((m) => m.type === t);
const join = async (room, id, name, extra = {}, ip, ms = 150) => { const w = await conn(ip); J(w, { type: 'join', room, id, name, v: 5, rx: 1, ...extra }); await wait(ms); return w; };
const an = (w, a) => w.msgs.filter((m) => m.type === 'an' && m.a === a);
try {
  // ---- B8: a guest that merely claims to share draws, but moderates nothing
  { const H = await join('b8', 'h1', 'Teacher'), G = await join('b8', 'g1', 'Guest'), G2 = await join('b8', 'g2', 'Other');
    J(G, { type: 'meta', name: 'Guest', state: { sharing: true } }); await wait(300); const s0 = an(H, 'sess').pop(); check(s0 && s0.owner === 'g1', 'B8 setup: the claim is relayed as a session (nobody can verify a screen from here)');
    const S = s0.s, as = (w, o) => J(w, { type: 'an', s: S, ...o });
    as(G, { a: 'tm', d: 60 }); as(G, { a: 'pl', o: 3 }); as(G, { a: 'perm', allow: false }); as(G, { a: 'cl', all: true }); as(G, { a: 'close' }); as(G, { a: 'mu', who: 'g2', on: true }); await wait(250);
    check(an(H, 'tm').length === 0 && an(H, 'pl').length === 0 && an(G2, 'tm').length === 0, 'B8: a self-declared sharer cannot start a timer or a poll');
    check(an(G2, 'sess').pop()?.allow === true && !(an(G2, 'sess').pop()?.mu || []).length && !an(G2, 'cl').some((m) => m.all), 'B8: nor switch drawing off, mute, or clear everything');
    as(H, { a: 'tm', d: 60 }); as(H, { a: 'perm', allow: false }); await wait(250); check(an(G2, 'tm').length === 1 && an(G2, 'sess').pop().allow === false, 'B8: the host still moderates');
    as(H, { a: 'perm', allow: true });
    J(H, { type: 'an', a: 'open', ar: 160 }); await wait(100); // a board opened explicitly by its opener keeps its owner as moderator
    for (const w of [H, G, G2]) w.close(); }

  // ---- B9: waiting room
  { const H = await join('b9', 'h1', 'Teacher'); J(H, { type: 'protect', approve: true }); await wait(200);
    const X = await conn('10.88.0.1'); await wait(50); for (let i = 0; i < 10; i++) J(X, { type: 'join', room: 'b9', id: 'ghost' + i, name: 'Ghost' + i, v: 5 }); await wait(400);
    check(all(H, 'knock').length === 1, 'B9: one knock per socket (' + all(H, 'knock').length + ')'); X.close(); await wait(300);
    check(all(H, 'knock-cancel').length === 1, 'B9: the knock is withdrawn when the socket closes');
    const real = await join('b9', 'real', 'Real', {}, '10.88.0.2'); check(!!last(real, 'waiting') && all(H, 'knock').length === 2, 'B9: a real guest still knocks');
    const many = []; for (let i = 0; i < 17; i++) many.push(await join('b9', 'n' + i, 'N' + i, {}, '10.88.0.3', 60)); await wait(150);
    check(many.filter((w) => last(w, 'waiting')).length === 15 && many.filter((w) => last(w, 'denied')?.reason === 'too-many').length === 2, 'B9: one address (a class behind one router) may have 15 knocks waiting in a room');
    J(H, { type: 'admit', id: 'real', ok: true }); await wait(200); check(!!last(real, 'joined'), 'B9: and the host can admit');
    for (const w of [H, real, ...many]) w.close(); }

  // ---- B10: protection outlives an empty room, the creator comes back
  { const H = await join('b10', 'h1', 'Teacher'); const tok = last(H, 'joined').token; J(H, { type: 'protect', pass: 'secret12', locked: false, approve: true, allowed: ['teacher', 'anna'] }); await wait(250);
    const S1 = await join('b10', 's1', 'Anna', { pass: 'secret12' }, '10.89.0.1'); await till(() => last(S1, 'waiting')); /* (the password takes its time on a busy machine) */ J(H, { type: 'admit', id: 's1', ok: true }); await till(() => last(S1, 'joined')); check(!!last(S1, 'joined'), 'B10 setup: a student with the password is admitted');
    J(H, { type: 'bye' }); await wait(200); J(S1, { type: 'bye' }); await wait(300); H.close(); S1.close();
    const Z = await join('b10', 'z1', 'Anna', {}, '10.89.0.2'); check(last(Z, 'need-pass'), 'B10: an empty room comes back with its password');
    J(Z, { type: 'join', room: 'b10', id: 'z1', name: 'Anna', pass: 'secret12', v: 5 }); await wait(250); check(!!last(Z, 'waiting') || last(Z, 'denied')?.reason === 'locked', 'B10: and with its waiting room (nobody there to answer: refused, not let in)'); Z.close();
    const C = await join('b10', 'h1', 'Teacher', { token: tok }, '10.89.0.3'); check(!!last(C, 'joined') && last(C, 'joined').host === 'h1', 'B10: the creator (token) is exempt from password, list and waiting room, and is host');
    check(last(C, 'room-info')?.hasPass === true && last(C, 'room-info')?.approve === true, 'B10: the protection is still on after the creator returned');
    const ctok = last(C, 'joined').token; const Y = await join('b10', 'y1', 'Intruder', {}, '10.89.0.4'); check(!!last(Y, 'need-pass') || last(Y, 'denied'), 'B10: a stranger still meets the password'); Y.close();
    J(C, { type: 'bye' }); C.close(); await wait(200);
    for (const w of [C]) w.close(); }
  { const H = await join('b10c', 'h1', 'Teacher'); const tok = last(H, 'joined').token; J(H, { type: 'protect', pass: 'secret12' }); await wait(200); J(H, { type: 'bye' }); await wait(200);
    // the one who gets in first (right password) holds the host role only until the creator is back, and cannot change the protection meanwhile
    const T1 = await join('b10c', 'a1', 'Anna', { pass: 'secret12' }, '10.89.0.5'); const W = await join('b10c', 'a2', 'Bob', { pass: 'secret12' }, '10.89.0.6'); check(!!last(T1, 'joined') && last(T1, 'joined').host === 'a1', 'B10: setup: a stand-in host');
    J(T1, { type: 'protect', pass: 'hijack', locked: true }); await wait(200); check(last(W, 'room-info')?.locked !== true, 'B10: a stand-in host of a tombstoned room cannot lock it');
    const C2 = await join('b10c', 'h1', 'Teacher', { token: tok }, '10.89.0.7'); check(!!last(C2, 'joined') && last(C2, 'joined').host === 'h1' && last(T1, 'host')?.id === 'h1', 'B10: the creator takes the host role back');
    for (const w of [T1, W, C2]) w.close(); }
  // ---- B10: a guest promoted after the host dropped cannot lock the creator out
  { const T = await join('b10b', 'h1', 'Teacher'); const tok = last(T, 'joined').token; const S = await join('b10b', 's1', 'Student', {}, '10.89.1.1'); T.terminate(); await wait(9500);
    check(last(S, 'host')?.id === 's1', 'B10b setup: the student became host after 8 s'); J(S, { type: 'protect', pass: 'student-secret', approve: true, locked: true, allowed: ['student'] }); await wait(250);
    const T2 = await join('b10b', 'h1', 'Teacher', { token: tok }, '10.89.0.1'); check(!!last(T2, 'joined') && last(T2, 'joined').host === 'h1', 'B10b: the creator gets in despite password, lock, list and waiting room, and is host again');
    J(T2, { type: 'protect', pass: null, locked: false, approve: false, allowed: [] }); await wait(250); check(last(S, 'room-info')?.hasPass === false && last(S, 'room-info')?.locked === false, 'B10b: and can reset the protection');
    T2.close(); S.close(); }
  // ---- B10: a restart (TOMB_FILE) keeps the protection and the creator
  { const H = await join('b10r', 'h1', 'Teacher'); const tok = last(H, 'joined').token; J(H, { type: 'protect', pass: 'persist-1', locked: true }); await wait(300);
    await stop(srv); check(fs.existsSync(TF) && !/persist-1/.test(fs.readFileSync(TF, 'utf8')) && !fs.readFileSync(TF, 'utf8').includes(tok), 'B10: the file holds hashes only (no password, no token)');
    srv = await start({ TOMB_FILE: TF });
    const Y = await join('b10r', 'y1', 'Stranger', {}, '10.90.0.1'); check(last(Y, 'denied')?.reason === 'locked', 'B10: after a restart a stranger meets the lock');
    const C = await join('b10r', 'h1', 'Teacher', { token: tok }, '10.90.0.2'); check(!!last(C, 'joined') && last(C, 'joined').host === 'h1' && last(C, 'room-info')?.locked === true, 'B10: the creator walks in after the restart, protection intact');
    Y.close(); C.close(); }
  // ---- B11: per-address caps, idle rooms, image ceiling
  { srv && await stop(srv); srv = await start({ ROOM_IDLE_MS: 6000, ROOM_SWEEP_MS: 400, IMG_GLOBAL_MAX: 3000, MAX_PEERS: 40 }); const ip = '10.91.0.9'; const ws = []; for (let i = 0; i < 27; i++) ws.push(await join('cap' + i, 'p' + i, 'P', {}, ip, 50));
    check(ws.slice(0, 25).every((w) => last(w, 'joined')) && last(ws[25], 'denied')?.reason === 'too-many', 'B11: one address can open 25 rooms, not more');
    const other = await join('cap-other', 'q', 'Q', {}, '10.91.0.10'); check(!!last(other, 'joined'), 'B11: other addresses are not affected');
    await wait(6500); check(!(await join('cap-other2', 'z', 'Z', {}, ip)).msgs.some((m) => m.type === 'denied'), 'B11: idle rooms expire (the address has room again)');
    const socks = []; let closed = 0; for (let i = 0; i < 84; i++) { const w = await conn('10.91.0.11'); w.on('close', () => closed++); socks.push(w); } await wait(300); check(closed >= 3, 'B11: one address cannot hold unlimited sockets (' + closed + ' refused of 84)');
    for (const w of [...ws, other, ...socks]) try { w.terminate(); } catch {}
    const IMG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 100, 0, 100, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), Buffer.alloc(1200, 1)]).toString('base64'); const A = await join('img1', 'a', 'A', {}, '10.91.1.1'), B = await join('img2', 'b', 'B', {}, '10.91.1.2');
    const sendImg = (w) => J(w, { type: 'chat', img: { d: IMG, n: Buffer.from(IMG, 'base64').length, w: 100, h: 100 } });
    sendImg(A); sendImg(A); await wait(250); sendImg(B); await wait(250); check(all(A, 'chat').length === 2 && all(B, 'denied-img').length === 1, 'B11: pictures of all rooms together stay under a ceiling'); A.close(); B.close(); }
  // ---- B12
  { const A = await join('b12', 'a', 'A', {}, '10.92.0.1'); const B = await join('b12', 'b', 'B', {}, '10.92.0.2'); B.msgs.length = 0;
    const big = '{"type":"chat","pad":"' + 'x'.repeat(200000) + '","type":"signal","to":"b","data":{"description":{"sdp":"x"}}}'; let code = 0; A.on('close', (c) => (code = c)); A.send(big); await wait(400);
    check(code === 1009 && !all(B, 'signal').length, 'B12: a big frame with a repeated "type" key is refused (' + code + ')');
    const bad = await join('b12', 'a b<x>', 'Bad', {}, '10.92.0.3'); check(!last(bad, 'joined') && !last(B, 'peer-joined'), 'B12: a peer id with odd characters never gets a seat'); const ok1 = await join('b12', 'ok-id_1', 'Ok', {}, '10.92.0.4'); check(!!last(ok1, 'joined'), 'B12: an ordinary id does');
    const H = await join('b12p', 'h', 'H', {}, '10.92.1.1'); J(H, { type: 'protect', pass: 'class-pass' }); await wait(200); const ipC = '10.92.1.2'; let good = 0; const ss = [];
    for (let i = 0; i < 14; i++) { const w = await join('b12p', 'st' + i, 'S' + i, { pass: 'class-pass' }, ipC); if (last(w, 'joined')) good++; ss.push(w); }
    check(good === 14, 'B12: a classroom behind one address enters with the right password as often as it likes (' + good + ' of 14)');
    let bads = 0, tm = 0; for (let i = 0; i < 12; i++) { const w = await join('b12p', 'bad' + i, 'B' + i, { pass: 'wrong' + i }, '10.92.1.3'); if (last(w, 'need-pass')) bads++; if (last(w, 'denied')?.reason === 'too-many') tm++; w.close(); }
    check(bads === 10 && tm === 2, 'B12: only WRONG passwords are counted: 10 allowed, then too-many (' + bads + '/' + tm + ')');
    const r0 = await fetch(`http://localhost:${PORT}/%00`); const r1 = await fetch(`http://localhost:${PORT}/nope.js`), t1 = await r1.text();
    check(r0.status === 404 && r1.status === 404 && /text\/html/.test(r1.headers.get('content-type')) && /не найдена|нет/.test(t1) && t1.length < 2000, 'B12: NUL path and unknown file give a small Russian 404 page, not a 500');
    for (const w of [A, B, bad, ok1, H, ...ss]) try { w.terminate(); } catch {} }
  // ---- B25: a second tab takes the seat: the first is told why
  { const A = await join('b25', 'same', 'Tab', {}, '10.93.0.1'); const tok = last(A, 'joined').token; const A2 = await join('b25', 'same', 'Tab', { token: tok }, '10.93.0.1'); check(!!last(A2, 'joined'), 'B25 setup: the second tab got the seat'); J(A2, { type: 'meta', name: 'Tab', state: {} }); await wait(80); // (what every page says as soon as it is in: until then its own older key still counts, the answer may have been lost on the way)
    const A3 = await join('b25', 'same', 'Tab', { token: tok, resume: true }, '10.93.0.1'); check(last(A3, 'denied')?.reason === 'other-tab', 'B25: the first tab hears "other-tab", not a vague refusal');
    const E = await join('b25', 'same', 'Evil', {}, '10.93.0.2'); check(last(E, 'denied')?.reason === 'taken', 'B25: a stranger with that id still gets plain "taken"'); for (const w of [A, A2, A3, E]) w.close(); }
} catch (e) { console.log('FAIL exception', e); ok = false; }
srv.kill(); try { fs.unlinkSync(TF); } catch {}
console.log(ok ? '\nALL OK' : '\nFAILED'); process.exit(ok ? 0 : 1);
