// Wave 2 on the server only (raw sockets): text and sticker objects (validation, size, count, rate, rights), per-person moderation (mute one, remove one person's marks),
// the timer and the poll (who may start, who answers, who sees counts), snapshots for late joiners, "clear" and its take-back with objects, the admin counters, and that none of it exists without a session.
import { spawn } from 'node:child_process'; import WebSocket from 'ws';
const PORT = +process.env.PORT || 3295, TOK = 'test-admin-token-0123456789abcdef'; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, ADMIN_TOKEN: TOK }, stdio: 'ignore' }); await wait(900);
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
let xff = 0; const conn = (room, id, name = id) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': `10.9.${(++xff >> 8) & 255}.${xff & 255}` } }); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 5 })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const bye = (w) => { J(w, { type: 'bye' }); w.close(); }; const an = (w, a) => w.msgs.filter((m) => m.type === 'an' && (!a || m.a === a));
const admin = async () => (await fetch(`http://localhost:${PORT}/admin/annot`, { headers: { authorization: 'Bearer ' + TOK } })).json();
const T = (id, extra) => ({ a: 'ob', id, k: 't', x: 3000, y: 4000, w: 2400, r: 0, c: '#e5484d', t: 'Привет', fs: 400, ...extra }), K = (id, extra) => ({ a: 'ob', id, k: 's', x: 5000, y: 5000, w: 700, r: 0, c: '#f5a524', st: 's', ...extra });
try {
  const room = 'tx-srv'; const P = await conn(room, 'pr', 'Teacher'), V = await conn(room, 'v1', 'Katya'), V2 = await conn(room, 'v2', 'Misha'), V3 = await conn(room, 'v3', 'Olya');
  J(P, { type: 'meta', name: 'Teacher', state: { sharing: true } }); await wait(400); const S = an(V, 'sess').pop().s; const ab = (w, o) => J(w, { type: 'an', s: S, ...o });
  // ---- text objects
  ab(V, T('t1')); await wait(150);
  let m = an(P, 'ob').find((x) => x.id === 't1'); check(m && m.from === 'v1' && m.t === 'Привет' && m.k === 't' && m.fs === 400 && m.w === 2400 && m.r === 0, 'a text is relayed with its author (the seat that sent it), Cyrillic intact');
  check(an(V, 'ob').length === 0, 'and not echoed to the sender');
  ab(V, T('t2', { from: 'pr', who: 'pr' })); await wait(120); m = an(P, 'ob').find((x) => x.id === 't2'); check(m && m.from === 'v1' && !m.by, 'a forged author or "who" of a student is ignored');
  ab(V, T('t3', { t: 'x'.repeat(300) })); await wait(120); m = an(P, 'ob').find((x) => x.id === 't3'); check(m && [...m.t].length === 200, 'a text is cut at 200 characters (' + (m && m.t.length) + ')');
  ab(V, T('t4', { t: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10' })); await wait(120); m = an(P, 'ob').find((x) => x.id === 't4'); check(m && m.t.split('\n').length === 8, 'and at 8 lines');
  ab(V, T('t5', { t: 'A\u202eB\u200bC\u0007D' })); await wait(120); m = an(P, 'ob').find((x) => x.id === 't5'); check(m && m.t === 'ABCD', 'direction marks, zero-width and control characters are dropped');
  ab(V, T('t6', { t: '😀'.repeat(150) })); await wait(120); m = an(P, 'ob').find((x) => x.id === 't6'); check(m && [...m.t].length === 150 && !/\ufffd/.test(m.t), 'emoji count as one character and are never cut in half');
  const before = an(P, 'ob').length;
  const bad = [T('b1', { c: 'red' }), T('b2', { x: 20000 }), T('b3', { w: 5 }), T('b4', { r: 400 }), T('b5', { fs: 5 }), T('b6', { t: '   ' }), T('b7', { k: 'z' }), T('b8', { x: 1.5 }), T('b 9'), K('b10', { st: 'q' }), K('b11', { w: 99999 })];
  for (const o of bad) ab(V, o); await wait(250); check(an(P, 'ob').length === before && an(V, 'orej').length >= 9, `malformed objects are refused (${bad.length}) and the sender is told (${an(V, 'orej').length})`);
  // ---- a change of one's own, a stranger's attempt
  ab(V, T('t1', { x: 3500, t: 'Привет, мир' })); await wait(120); m = an(P, 'ob').filter((x) => x.id === 't1').pop(); check(m && m.x === 3500 && m.t === 'Привет, мир', 'the author moves and edits it');
  ab(V2, T('t1', { x: 100 })); await wait(120); check(an(P, 'ob').some((x) => x.from === 'v2' && x.id === 't1' && x.x === 100) && !an(V, 'ob').some((x) => x.from === 'v1'), 'another student with the same id has an object of their own: the first one is never touched');
  ab(V2, T('t1', { x: 1000, who: 'v1' })); await wait(120); check(!an(V, 'ob').some((x) => x.x === 1000 && x.from === 'v1'), 'a student cannot change a text of somebody else (who is for moderators only)');
  ab(V2, { a: 'od', id: 't1', who: 'v1' }); await wait(120); check(!an(P, 'od').some((x) => x.from === 'v1' && x.id === 't1'), 'nor delete it');
  ab(P, T('t1', { x: 4444, who: 'v1', t: 'Исправлено' })); await wait(120); m = an(V, 'ob').find((x) => x.x === 4444); check(m && m.from === 'v1' && m.by === 'pr' && m.t === 'Исправлено', 'the presenter may change any, and the author is told');
  ab(P, { a: 'od', id: 't3', who: 'v1' }); await wait(120); check(an(V, 'od').some((x) => x.id === 't3' && x.from === 'v1' && x.by === 'pr') && an(V2, 'od').some((x) => x.id === 't3'), 'the presenter deletes any; everybody is told');
  ab(V, { a: 'od', id: 't4' }); await wait(120); check(an(P, 'od').some((x) => x.id === 't4' && x.from === 'v1'), 'an author deletes their own');
  // ---- stickers
  for (const [i, s] of ['s', 'c', 'k'].entries()) ab(V2, K('k' + i, { st: s, c: s === 's' ? '#f5a524' : s === 'c' ? '#1fa98a' : '#e5484d' })); await wait(200);
  check(['s', 'c', 'k'].every((s) => an(P, 'ob').some((x) => x.k === 's' && x.st === s && x.from === 'v2')), 'stickers (star, tick, cross) are relayed');
  // ---- snapshot for a late joiner (objects, timer, poll)
  ab(P, { a: 'tm', d: 120 }); ab(P, { a: 'pl', o: 3 }); await wait(200); ab(V, { a: 'pv', v: 1 }); await wait(150);
  const L = await conn(room, 'v9', 'Late'); const snap = an(L); const objs = snap.filter((x) => x.a === 'obulk').flatMap((x) => x.objs); bye(L);
  check(snap.some((x) => x.a === 'sess' && x.snap) && objs.some((o) => o.id === 't1' && o.from === 'v1' && o.t === 'Исправлено') && objs.filter((o) => o.k === 's').length === 3 && !objs.some((o) => o.id === 't3'), 'a late joiner gets the live objects in the snapshot, not the deleted ones');
  check(snap.some((x) => x.a === 'tm' && x.rem > 100 && x.rem <= 120) && snap.some((x) => x.a === 'pl' && x.o === 3) && snap.at(-1).a === 'snapEnd' && !snap.some((x) => x.a === 'pc'), 'and the running timer and poll, but not the counts');
  // ---- per-author count and per-room count
  const Q = await conn(room, 'q1', 'Flood'); for (let i = 0; i < 34; i++) { ab(Q, T('f' + i, { x: 100 + i * 10 })); await wait(45); } await wait(300);
  const Z = await conn(room, 'z1', 'Z'); const zs = an(Z, 'obulk').flatMap((x) => x.objs).filter((o) => o.from === 'q1'); bye(Z); check(zs.length === 30 && zs.some((o) => o.id === 'f0') && !zs.some((o) => o.id === 'f30'), `one person keeps at most 30 objects over a screen; the next ones are refused, nothing old is thrown away (${zs.length})`);
  check(an(Q, 'orej').some((x) => x.id === 'f33') && an(Q, 'warn').some((x) => x.k === 'objs') && !an(P, 'od').some((x) => x.ev && x.from === 'q1'), 'their author is told that there is no more room'); bye(Q);
  // ---- rate limit
  const Rt = await conn(room, 'r1', 'Burst'); const st0 = (await admin()).stats; for (let i = 0; i < 240; i++) ab(Rt, T('r' + (i % 5), { x: 100 + i })); await wait(400); const st1 = (await admin()).stats; bye(Rt);
  check(st1.objLimited - st0.objLimited >= 80, `a burst of 240 object messages is limited (${st1.objLimited - st0.objLimited} dropped)`);
  // ---- moderation: mute one person
  ab(P, { a: 'mu', who: 'v2', on: true }); await wait(200); check(an(V3, 'sess').pop().mu?.includes('v2') && an(V2, 'sess').pop().mu?.includes('v2'), 'the presenter turns drawing off for ONE person: everybody is told');
  const nb = an(P, 'b').length, no = an(P, 'ob').length; ab(V2, { a: 'b', id: 'mm1', t: 'p', c: '#3b8cff', w: 38, p: [10, 10] }); ab(V2, T('mt1')); ab(V2, T('mt2')); await wait(250);
  check(an(P, 'b').length === nb && an(P, 'ob').length === no + 1 && an(V2, 'rej').some((x) => x.id === 'mm1') && !an(V2, 'orej').some((x) => x.id === 'mt1') && an(V2, 'orej').some((x) => x.id === 'mt2'), 'the muted person cannot draw a line or place a text (only the one text that was being written in that moment); they are told');
  ab(V3, { a: 'b', id: 'mm2', t: 'p', c: '#3b8cff', w: 38, p: [10, 10] }); await wait(150); check(an(P, 'b').some((x) => x.id === 'mm2'), 'everybody else still can');
  ab(V, { a: 'mu', who: 'v3', on: true }); await wait(120); check(!an(V3, 'sess').pop().mu?.includes('v3'), 'a student cannot mute anybody');
  ab(P, { a: 'mu', who: 'pr', on: true }); await wait(120); check(!an(V3, 'sess').pop().mu?.includes('pr'), 'the presenter cannot be muted');
  ab(P, { a: 'mu', who: 'v2', on: false }); await wait(150); ab(V2, T('mt2')); await wait(150); check(!an(V3, 'sess').pop().mu?.length && an(P, 'ob').some((x) => x.id === 'mt2'), 'switched on again: they can draw again');
  // ---- moderation: remove all marks of one person
  ab(V2, { a: 'b', id: 'ln1', t: 'p', c: '#3b8cff', w: 38, p: [100, 100] }); ab(V2, { a: 'p', id: 'ln1', p: [5, 5] }); ab(V2, { a: 'e', id: 'ln1' }); await wait(200);
  ab(V, { a: 'rm', who: 'v2' }); await wait(150); check(!an(P, 'rm').length, 'a student cannot remove somebody\'s marks');
  ab(P, { a: 'rm', who: 'v2' }); await wait(200); const Y = await conn(room, 'y1', 'Y'); const ys = an(Y); bye(Y);
  check(an(V3, 'rm').some((x) => x.who === 'v2' && x.from === 'pr') && !ys.filter((x) => x.a === 'obulk').flatMap((x) => x.objs).some((o) => o.from === 'v2') && !ys.filter((x) => x.a === 'bulk').flatMap((x) => x.strokes).some((o) => o.from === 'v2') && ys.filter((x) => x.a === 'obulk').flatMap((x) => x.objs).some((o) => o.from === 'v1'), 'the presenter removes every mark (lines, texts, stickers) of one person; the others stay');
  ab(P, { a: 'rs' }); await wait(250); check(an(V3, 'obulk').flatMap((x) => x.objs).some((o) => o.from === 'v2') && an(V3, 'bulk').flatMap((x) => x.strokes).some((o) => o.from === 'v2'), 'and takes it back');
  // ---- clear (own, all) takes objects too
  ab(V, { a: 'cl' }); await wait(150); const Y2 = await conn(room, 'y2', 'Y2'); bye(Y2); check(!an(Y2, 'obulk').flatMap((x) => x.objs).some((o) => o.from === 'v1') && an(Y2, 'obulk').flatMap((x) => x.objs).some((o) => o.from === 'v2'), '"clear mine" takes my texts too, not the others\'');
  ab(P, { a: 'cl', all: true }); await wait(150); const Y3 = await conn(room, 'y3', 'Y3'); bye(Y3); check(an(Y3, 'obulk').length === 0, '"clear all" takes every object');
  ab(P, { a: 'rs' }); await wait(200); check(an(V3, 'obulk').flatMap((x) => x.objs).length > 10, 'and the take-back brings the objects back');
  // ---- timer
  const tmBefore = an(V3, 'tm').length; ab(V, { a: 'tm', d: 60 }); await wait(150); check(an(V3, 'tm').length === tmBefore, 'a student cannot start a timer');
  ab(P, { a: 'tm', d: 3 }); await wait(150); ab(P, { a: 'tm', d: 99999 }); await wait(100); ab(P, { a: 'tm', d: 90 }); await wait(150);
  const tms = an(V3, 'tm'); check(!tms.some((x) => x.d === 3 || x.d === 99999) && tms.at(-1).d === 90 && tms.at(-1).rem === 90, 'a timer is 5 s to an hour, set by the presenter, sent to everybody with the seconds left');
  ab(P, { a: 'tm', d: 0 }); await wait(120); check(an(V3, 'tm').at(-1).d === 0 && an(V2, 'tm').at(-1).rem === 0, 'and stopped');
  // ---- poll
  ab(P, { a: 'pl', o: 3 }); await wait(150); check(an(V3, 'pl').at(-1).o === 3 && an(P, 'pc').at(-1)?.c.join() === '0,0,0', 'the presenter starts a poll (А Б В); the counts go to the presenter');
  ab(V, { a: 'pv', v: 0 }); ab(V2, { a: 'pv', v: 2 }); ab(V3, { a: 'pv', v: 2 }); ab(V3, { a: 'pv', v: 1 }); ab(V2, { a: 'pv', v: 7 }); await wait(250);
  check(an(P, 'pc').at(-1).c.join() === '1,1,1' && an(P, 'pc').at(-1).n === 3, 'one answer each (the last one counts; a wrong letter is ignored): ' + an(P, 'pc').at(-1).c.join());
  check(an(V3, 'pm').at(-1).v === 1 && !an(V3, 'pc').length && !an(V2, 'pc').length, 'a student is told only their own answer, never the counts');
  ab(P, { a: 'pv', v: 0 }); await wait(120); check(an(P, 'pc').at(-1).n === 3, 'the presenter does not vote');
  const Lt = await conn(room, 'v10', 'Late2'); check(an(Lt).some((x) => x.a === 'pl' && x.o === 3), 'a late joiner is shown the open poll'); bye(Lt);
  ab(P, { a: 'pl', o: 0 }); await wait(150); const fin = an(P, 'pl').at(-1); check(fin.o === 0 && fin.c.join() === '1,1,1' && an(V3, 'pl').at(-1).o === 0 && !an(V3, 'pl').at(-1).c, 'closed: the presenter gets the final counts, the others only the end');
  // ---- counters
  const a = await admin(); check(a.stats && a.stats.texts > 5 && a.stats.stickers >= 3 && a.stats.mutes >= 1 && a.stats.removes >= 1 && a.stats.timers >= 1 && a.stats.polls >= 1 && a.stats.votes >= 3 && a.stats.objRejected >= 9 && a.now.objects > 0, 'the admin GET shows the counters: ' + JSON.stringify(a.stats));
  check(!/Привет|Исправлено/.test(JSON.stringify(a)), 'and only numbers: no text of anybody');
  // ---- an old client (no objects) simply ignores the messages; no session -> nothing
  const R2 = await conn('tx-none', 'n1', 'N'); J(R2, { type: 'an', s: 1, a: 'ob', ...T('zz') }); J(R2, { type: 'an', s: 1, a: 'tm', d: 60 }); J(R2, { type: 'an', s: 1, a: 'mu', who: 'x', on: true }); await wait(200); check(an(R2).filter((x) => x.a !== 'off').length === 0, 'without a drawing session none of it does anything');
  // ---- board: owner is the one who opened it, may moderate
  const B1 = await conn('tx-board', 'b1', 'Opener'), B2 = await conn('tx-board', 'b2', 'Guest'); J(B1, { type: 'an', a: 'open', ar: 160 }); await wait(250); const SB = an(B2, 'sess').pop().s; J(B2, { type: 'an', s: SB, ...T('g1') }); J(B1, { type: 'an', s: SB, a: 'pl', o: 2 }); J(B1, { type: 'an', s: SB, a: 'tm', d: 30 }); await wait(250);
  check(an(B1, 'ob').some((x) => x.id === 'g1') && an(B2, 'pl').at(-1)?.o === 2 && an(B2, 'tm').at(-1)?.d === 30, 'a board has them too (the one who opened it leads)');
  J(B1, { type: 'an', s: SB, a: 'close' }); await wait(200); const B3 = await conn('tx-board', 'b3', 'Next'); check(an(B3, 'sess').length === 0, 'closing a board takes its objects, timer and poll with it');
} catch (e) { console.log('ERR', e); ok = false; } finally { srv.kill(); }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
