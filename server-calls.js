// "Позвонить другу": people who know each other are paired by a one-time code, one calls, the other gets a notification.
// What is kept (one small file, CALLS_FILE; the photos people chose for themselves beside it, in CALLS_FILE.faces): a name and an emoji per person, the hash of each device's secret key with its push address, who is paired with whom, who blocked whom, open invitations (hashes).
// What is never kept or logged: who called whom, when, whether anybody answered, who is online. A ring lives in memory until its room is empty.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { createPush, subOk } from './server-push.js';

const HOUR = 3600e3, INV_TTL = 72 * HOUR, RING_MS = Math.max(1000, Number(process.env.RING_MS) || 40000), RING_KEEP = 2 * HOUR, ACK_MS = Number(process.env.RING_ACK_MS) || 1500;
const MAX = { people: 2000, friends: 30, devs: 6, invites: 30, blocks: 100, bytes: 6 * 1024 * 1024 };
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex'), rid = (n = 10) => crypto.randomBytes(n).toString('hex');
const pk = (a, b) => (a < b ? a + ' ' + b : b + ' ' + a);
const ID = /^[0-9a-f]{20}$/, KEY = /^[0-9a-f]{64}$/, HASH = KEY, PH = /^[0-9a-f]{16}$/, ROOM = /^call-[a-z2-7]{24}$/, CODE = new RegExp(`^[${ALPHA}]{8}$`);

export function createCalls(o) { // o: { rateOk, cleanNick (a name, at most so long), imgDims (the real size of a picture), send, seatIn(token) -> room id | null, seat(token) -> { here, alone } | null, present(room) -> is anybody still there, env }
  const env = o.env, FILE = String(env.CALLS_FILE || ''), off = { on: false, key: '', line() {}, unline() {}, joined() {}, left() {}, flush() {}, api: null };
  const asked = [env.CALLS_FILE, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].filter(Boolean).length; if (!asked || env.CALLS === '0' || env.SW === '0') return off;
  const no = (why) => { console.warn('WARNING: calls with a notification are off: ' + why); return off; };
  if (asked < 4) return no('CALLS_FILE, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT are needed, all four.');
  // (tests only: a push service on this very machine; never on the real host)
  const testOrigin = /^http:\/\/127\.0\.0\.1:\d+$/.test(env.CALLS_TEST_PUSH || '') && !env.RAILWAY_ENVIRONMENT && !env.RAILWAY_ENVIRONMENT_NAME ? env.CALLS_TEST_PUSH : '';
  let push; try { push = createPush({ publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT, testOrigin }); } catch (e) { return no(e.message + '.'); }

  // ---- the file
  const people = new Map(), pairs = new Set(), blocks = new Set(), invites = new Map(), byKey = new Map(); // byKey: hash of a device's key -> [person id, device]
  const name = (v) => o.cleanNick(v, 30), emoji = (v) => { const s = String(v ?? ''); return s.length <= 16 && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(s) ? s : '🙂'; };
  const kind = (v) => (['iphone', 'ipad', 'android', 'pc'].includes(v) ? v : 'pc');
  function take(j) { // a file is believed only piece by piece
    if (!j || typeof j !== 'object' || j.v !== 1 || !j.people || typeof j.people !== 'object' || !Array.isArray(j.pairs)) throw new Error('not the calls file');
    for (const [id, p] of Object.entries(j.people)) { if (!ID.test(id) || !p || typeof p.n !== 'string' || !Array.isArray(p.d)) continue; const d = []; for (const x of p.d.slice(0, MAX.devs)) if (x && ID.test(x.i) && HASH.test(x.h)) d.push({ i: x.i, h: x.h, t: kind(x.t), s: x.s ? subOk(x.s, testOrigin) : null }); if (d.length) people.set(id, { n: name(p.n) || '?', e: emoji(p.e), at: Number(p.at) || 0, d, ...(PH.test(p.ph) ? { ph: p.ph } : p.lost ? { lost: 1 } : {}) }); }
    for (const [set, list] of [[pairs, j.pairs], [blocks, j.blocks || []]]) for (const s of list) { const [a, b] = String(s).split(' '); if (a !== b && people.has(a) && people.has(b)) set.add(set === pairs ? pk(a, b) : a + ' ' + b); }
    for (const [h, v] of Object.entries(j.inv || {})) if (HASH.test(h) && v && people.has(v.p) && v.u > Date.now()) invites.set(h, { p: v.p, k: v.k === 'd' ? 'd' : 'f', u: v.u });
  }
  const read = (f) => { const st = fs.statSync(f); if (st.size > 4 * MAX.bytes) throw new Error('too big'); take(JSON.parse(fs.readFileSync(f, 'utf8'))); };
  try {
    fs.accessSync(path.dirname(FILE), fs.constants.W_OK); const probe = `${FILE}.probe`; fs.writeFileSync(probe, 'ok', { mode: 0o600 }); fs.unlinkSync(probe);
    let have = fs.existsSync(FILE); if (have) { try { read(FILE); } catch (e) {
      if (e.code) return no(`the file cannot be read (${e.code}).`); // a disk that does not answer is not an empty file: nothing is overwritten
      console.warn('WARNING: the calls file is damaged; the previous copy is used. The damaged one is kept as .bad'); fs.renameSync(FILE, FILE + '.bad'); have = false; for (const m of [people, pairs, blocks, invites]) m.clear(); } }
    if (!have && fs.existsSync(FILE + '.bak')) { try { read(FILE + '.bak'); } catch { console.warn('WARNING: the previous copy of the calls file is not readable either: starting with an empty list'); for (const m of [people, pairs, blocks, invites]) m.clear(); } }
  } catch (e) { return no(`no place to write CALLS_FILE (${e.code || e.message}): is the volume mounted?`); }
  for (const [id, p] of people) { for (const d of p.d) byKey.set(d.h, [id, d]); if (p.ph && !fs.existsSync(path.join(FILE + '.faces', id))) { delete p.ph; p.lost = 1; } }
  let dirty = false, timer = null, warned = false, size = 0, wipe = false; // (wipe: something was removed on purpose and the previous copy may still know it)
  const put = (f, s) => { const fd = fs.openSync(f + '.tmp', 'w', 0o600); try { fs.writeSync(fd, s); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(f + '.tmp', f); };
  function flush(forget) { // forget: something was removed on purpose, so the previous copy must not remember it either
    clearTimeout(timer); timer = null; if (forget === true) wipe = true; if (!dirty && !wipe) return; dirty = false;
    const s = JSON.stringify({ v: 1, people: Object.fromEntries(people), pairs: [...pairs], blocks: [...blocks], inv: Object.fromEntries(invites) }); size = Buffer.byteLength(s);
    try { if (wipe) { put(FILE + '.bak', s); fs.rmSync(FILE + '.bad', { force: true }); } else if (fs.existsSync(FILE)) { fs.copyFileSync(FILE, FILE + '.bak.tmp'); fs.chmodSync(FILE + '.bak.tmp', 0o600); fs.renameSync(FILE + '.bak.tmp', FILE + '.bak'); } put(FILE, s); warned = wipe = false; }
    catch (e) { dirty = true; timer = setTimeout(flush, 30000); timer.unref?.(); if (!warned) console.warn('WARNING: the calls file cannot be written:', e.code || e.message); warned = true; }
  }
  const save = (forget) => { dirty = true; if (forget) flush(true); else if (!timer) { timer = setTimeout(flush, 250); timer.unref?.(); } };

  // ---- a person's own photo: a small picture their friends (and whoever holds their open invitation) see instead of the icon
  const FACES = FILE + '.faces', faceFile = (id) => path.join(FACES, id), dropFace = (id) => { if (ID.test(id)) try { fs.unlinkSync(faceFile(id)); } catch {} }, face = (id) => { const p = people.get(id); if (!p?.ph) return ''; try { return fs.readFileSync(faceFile(id), 'utf8'); } catch (e) { if (e.code === 'ENOENT') lost(id); return ''; } };
  const lost = (id) => { const p = people.get(id); if (!p?.ph) return; delete p.ph; p.lost = 1; save(); }; // the file of a photo is not there: friends see the icon, and the page of its owner sends the photo again (state: me.lost)
  const faceOk = (d) => { const m = typeof d === 'string' && d.length <= 90000 && /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(d); if (!m) return false; const b = Buffer.from(m[2], 'base64'), s = o.imgDims(b, 'image/' + m[1]); if (!s || !(s[0] > 0 && s[1] > 0 && s[0] <= 1024 && s[1] <= 1024)) return false; /* (a tiny file may be a gigantic picture: everybody's page would have to unpack it) */ return m[1] === 'jpeg' ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'; };

  // ---- people
  const friends = (id) => { const out = []; for (const s of pairs) { const [a, b] = s.split(' '); if (a === id) out.push(b); else if (b === id) out.push(a); } return out; };
  const card = (id) => { const p = people.get(id); return { i: id, n: p.n, e: p.e, ...(p.ph ? { ph: p.ph } : {}) }; };
  const state = (id, dev) => ({ me: { ...card(id), ...(people.get(id).lost ? { lost: 1 } : {}) }, f: friends(id).map(card), d: people.get(id).d.map((d) => ({ i: d.i, t: d.t, me: d === dev, on: !!d.s })), b: [...blocks].filter((s) => s.startsWith(id + ' ')).map((s) => card(s.split(' ')[1])), sub: dev.s ? sha(dev.s.e).slice(0, 16) : '' });
  const drop = (set, re) => { for (const s of set) if (re(s)) set.delete(s); }, has = (id) => (s) => s.split(' ').includes(id);
  const here = (id) => { const p = people.get(id); if (p) p.at = Date.now(); }; // from now on the three days without anybody count
  function forgetPerson(id) { const p = people.get(id); if (!p) return; if (p.ph) dropFace(id); for (const f of friends(id)) { told(f); here(f); } for (const d of p.d) byKey.delete(d.h); drop(pairs, has(id)); drop(blocks, has(id)); for (const [h, v] of invites) if (v.p === id) invites.delete(h); for (const r of rings.values()) if (r.from === id || r.to === id) end(r, 'over'); people.delete(id); }
  function forgetDev(id, d) { const p = people.get(id); p.d = p.d.filter((x) => x !== d); byKey.delete(d.h); for (const ws of lines.get(id) || []) if (ws.ln.dev === d) { o.send(ws, { type: 'line-no', why: 'dev' }); unline(ws); } if (!p.d.length) forgetPerson(id); }
  const unsub = (e, except) => { for (const p of people.values()) for (const d of p.d) if (d.s?.e === e && d !== except) d.s = null; }; // one push address belongs to one device
  setInterval(() => { // open invitations run out; somebody who has nobody and waits for nobody is forgotten
    const now = Date.now(); let ch = false; for (const k of undo.keys()) if (!undoOf(k).length) undo.delete(k); for (const [h, v] of used) if (v.u <= now) used.delete(h); for (const [h, v] of invites) if (v.u <= now) { invites.delete(h); ch = true; }
    const paired = new Set(); for (const s of pairs) for (const x of s.split(' ')) paired.add(x); for (const v of invites.values()) paired.add(v.p); for (const s of blocks) paired.add(s.split(' ')[0]);
    for (const [id, p] of people) if (!paired.has(id) && now - p.at > INV_TTL && !lines.get(id)?.size) { forgetPerson(id); ch = true; } if (ch) save(true);
    for (const r of rings.values()) if (now - r.at > RING_KEEP) kill(r);
  }, 10 * 60e3).unref();

  // ---- lines: a page that is open tells the server so (over the ordinary WebSocket): a call shows at once. Whether somebody has a line is never told to anybody.
  const lines = new Map();
  const told = (id) => { for (const ws of lines.get(id) || []) o.send(ws, { type: 'line-people' }); };
  const cast = (id, m, only) => { for (const ws of lines.get(id) || []) if (!only || only(ws)) o.send(ws, m); };
  const busy = (id) => [...(lines.get(id) || [])].some((ws) => ws.ln.busy);
  function unline(ws) { const l = ws.ln; if (!l) return; ws.ln = null; const s = lines.get(l.id); s?.delete(ws); if (!s?.size) lines.delete(l.id); }
  function line(ws, m) {
    if (m.type === 'line') { unline(ws); const w = KEY.test(m.key) ? byKey.get(sha(m.key)) : null; if (!w) return o.send(ws, { type: 'line-no' }); const s = lines.get(w[0]) || new Set(); if (s.size >= 24) return; lines.set(w[0], s.add(ws)); ws.ln = { id: w[0], dev: w[1], vis: m.vis === true, busy: m.busy === true }; o.send(ws, { type: 'line-ok' });
      for (const r of rings.values()) if (r.to === w[0] && r.st === 'ring') o.send(ws, ringMsg(r)); return; }
    if (!ws.ln) return; if (m.type === 'line-st') { ws.ln.vis = m.vis === true; ws.ln.busy = m.busy === true; }
    else if (m.type === 'line-got') { const r = rings.get(String(m.i)); if (r && r.to === ws.ln.id) { r.seen ||= new Set(); if (m.vis === true || m.busy === true) r.seen.add(ws.ln.dev); } }
  }

  // ---- rings (memory only)
  const rings = new Map(); // secret id (told to the called person only) -> { i, c (what the caller holds), from, to, room, st: ring | wait | done, at }
  const ringMsg = (r) => ({ type: 'ring', i: r.i, f: r.from, n: people.get(r.from).n, e: people.get(r.from).e, at: r.at, q: r.q ? 1 : 0 });
  function pushTo(r, data, ttl, pick) { // to every device of the called person that `pick` lets through
    const p = people.get(r.to), from = people.get(r.from); if (!p || !from) return; const topic = r.i.slice(0, 32);
    for (const d of p.d) if (d.s && pick(d)) { const s = d.s; r.pushed.add(d); push.send(s, { ...data, i: r.i, f: r.from, n: from.n, e: from.e, at: r.at }, { ttl, topic }).then((x) => { if (x === 'gone' && d.s === s) { d.s = null; save(true); } }); }
  }
  const showing = (r, d) => !!r.seen?.has(d) && [...(lines.get(r.to) || [])].some((ws) => ws.ln.dev === d && (ws.ln.vis || ws.ln.busy)); // that device shows the call by itself: no notification on top of it (and none ever in the middle of a lesson)
  function start(r) {
    r.q = busy(r.to); rings.set(r.i, r); cast(r.to, ringMsg(r)); const left = () => (r.at + RING_MS - Date.now()) / 1000, go = () => r.st === 'ring' && pushTo(r, { k: 'ring', ...(r.q ? { q: 1 } : {}) }, left(), (d) => !showing(r, d)); // a device with an open line has a moment to say that it shows the call; the others are called at once
    const lined = new Set([...(lines.get(r.to) || [])].map((ws) => ws.ln.dev)); pushTo(r, { k: 'ring', ...(r.q ? { q: 1 } : {}) }, left(), (d) => !lined.has(d));
    r.t = [setTimeout(() => r.st === 'ring' && pushTo(r, { k: 'ring', ...(r.q ? { q: 1 } : {}) }, left(), (d) => lined.has(d) && !showing(r, d)), Math.min(ACK_MS, RING_MS / 4)), ...(r.q ? [] : [setTimeout(go, RING_MS * 0.48)]), setTimeout(() => miss(r, 'wait'), RING_MS)]; for (const t of r.t) t.unref?.();
  }
  const stop = (r) => { for (const t of r.t || []) clearTimeout(t); };
  function miss(r, st) { if (r.st !== 'ring') return; stop(r); r.st = st; cast(r.to, { type: 'ring-end', i: r.i, why: 'missed', f: r.from, n: people.get(r.from)?.n, e: people.get(r.from)?.e, at: r.at }); cast(r.from, { type: 'ring-out', c: r.c, why: 'noanswer' }); pushTo(r, { k: 'missed' }, 24 * 3600, (d) => r.pushed.has(d) || !showing(r, d)); } // (the notification turns into "missed call"; the push service keeps it for a phone that is switched off, this server forgets it)
  function end(r, why, dev) { // answered | declined | over (nobody waits in the room any more)
    if (r.st === 'done') { if (why === 'over' && r.by) cast(r.to, { type: 'ring-end', i: r.i, why }); return; } /* (they answered, but the reply was lost on the way: the window or the notice still stands there) */ const was = r.st; if (why === 'over') { if (was === 'ring') miss(r, 'done'); r.st = 'done'; return cast(r.to, { type: 'ring-end', i: r.i, why: 'over' }); }
    stop(r); r.st = 'done'; if (why === 'answered') Object.assign(r, { by: dev, byAt: Date.now() }); cast(r.to, { type: 'ring-end', i: r.i, why, f: r.from }); cast(r.from, { type: 'ring-out', c: r.c, why }); if (was === 'ring') pushTo(r, { k: why }, 60, (d) => d !== dev && r.pushed.has(d) && !showing(r, d));
  }
  const kill = (r) => { if (r.st === 'ring') miss(r, 'done'); stop(r); r.st = 'done'; rings.delete(r.i); };
  const joined = (room) => { for (const r of rings.values()) if (r.room === room && r.st === 'ring') { stop(r); r.st = 'wait'; r.byAt = Date.now(); cast(r.to, { type: 'ring-end', i: r.i, why: 'answered' }); cast(r.from, { type: 'ring-out', c: r.c, why: 'answered' }); pushTo(r, { k: 'answered', b: 1 }, 60, (d) => r.pushed.has(d) && !showing(r, d)); } }; // somebody came in by the plain link (perhaps the one who is called, perhaps not): the ringing stops, whoever was called can still come in
  const left = (room) => { for (const r of [...rings.values()]) if (r.room === room) { end(r, 'over'); kill(r); } }; // the caller has hung up

  // ---- the API: POST /api/calls { a: action, … }, the device's secret key in the header x-call-key
  const used = new Map(); // hash of an accepted invitation -> { by, other, k, u }: the answer may be lost on the way (a phone wakes up, the network changes), so the same person may accept it again
  const undo = new Map(); // person -> [{ other, u }]: a removal (or a block) can be taken back for ten minutes, each by its own key
  function makeRoom() { // the table is full: those who have nobody yet, only an invitation nobody has opened, go first, the oldest of them
    const paired = new Set(); for (const s of pairs) for (const x of s.split(' ')) paired.add(x); for (const [id, p] of [...people].sort((a, b) => a[1].at - b[1].at)) if (!paired.has(id) && !lines.get(id)?.size && Date.now() - p.at > HOUR) { forgetPerson(id); save(true); return; }
  }
  const undoOf = (id) => (undo.get(id) || []).filter((e) => e.u > Date.now()).slice(-10);
  const mkCode = () => [...crypto.randomBytes(8)].map((b) => ALPHA[b & 31]).join('');
  function act(m, key, ip) {
    const bad = (e, code = 400) => [code, { e }], many = () => bad('many', 429), rate = (k, w, n, min) => o.rateOk(k, 'cl-' + w, n, Math.min(min * 60e3, 600000)); // (the counters of server.js are swept after 10 minutes)
    if (!rate(ip, 'any', 240, 1)) return many(); const a = String(m.a || '');
    // two things need no key: declining from the notification itself (the ring id is a secret only the called person has), and a browser that has renewed its push address (it proves itself with the old one)
    if (a === 'no') { const r = rings.get(String(m.i)); if (r && r.st !== 'done') end(r, 'declined', typeof m.e === 'string' ? people.get(r.to)?.d.find((d) => d.s?.e === m.e) : undefined); return [200, { ok: 1 }]; } // (e: the push address of the phone that declined: it needs no news about it)
    if (a === 'resub') { const s = subOk(m.sub, testOrigin); if (!s || typeof m.old !== 'string' || !m.old || !rate(ip, 'resub', 20, 10)) return bad('sub'); for (const p of people.values()) for (const d of p.d) if (d.s?.e === m.old) { unsub(s.e, d); d.s = s; save(); } return [200, { ok: 1 }]; }
    if (!KEY.test(key) && a !== 'peek') return bad('who', 401); const h = sha(key); let [id, dev] = byKey.get(h) || []; // (somebody who opens their first invitation has no key yet)
    const inv = (c) => { // a wrong code is counted per address; ten in ten minutes, then nothing is looked up any more
      if (!CODE.test(String(c))) return null; const h = sha('inv:' + c), v = invites.get(h); if (v && v.u > Date.now()) return v; if (!used.has(h) && o.rateOk(ip + h.slice(0, 16), 'cl-same', 1, 600000)) o.rateOk(ip, 'cl-code', 10, 600000); return null; }; // (the same code again, or one that somebody has used already, is no guess: a link for one person opened by a whole class)
    const guessing = () => o.rateOk.count(ip, 'cl-code') >= 10, paired = (x) => ID.test(x) && pairs.has(pk(id, x));
    const make = () => { // the first time a device needs to be somebody
      if (id) { const p = people.get(id); if (m.n !== undefined) { p.n = name(m.n) || p.n; p.e = emoji(m.e); } return true; }
      if (people.size >= MAX.people) makeRoom(); if (people.size >= MAX.people || size > MAX.bytes) return false; if (!rate(ip, 'new', 30, 10)) return null; const n = name(m.n); if (!n) return false;
      id = rid(); dev = { i: rid(), h, t: kind(m.t), s: null }; people.set(id, { n, e: emoji(m.e), at: Date.now(), d: [dev] }); byKey.set(h, [id, dev]); return true; };
    if (a === 'peek') { if (guessing()) return many(); const v = inv(m.c); if (!v) { const w = id && CODE.test(String(m.c)) && used.get(sha('inv:' + m.c)); if (w && w.by === id && w.k !== 'd' && paired(w.other)) return [200, { have: w.other }]; } /* (the message with the link is tapped again to find the friend) */ return v ? [200, { who: { n: people.get(v.p).n, e: people.get(v.p).e, ...(v.k !== 'd' && face(v.p) ? { d: face(v.p) } : {}) }, k: v.k, own: v.p === id ? 1 : 0 }] : bad('code', 404); }
    if (a === 'invite') {
      if (!name(m.n) && !id) return bad('name'); if (!rate(ip, 'inv', 30, 10) || id && !rate(id, 'inv', 10, 10)) return many(); { const ok = make(); if (!ok) return ok === null ? many() : bad('full', 503); } if (m.k !== 'd' && friends(id).length >= MAX.friends) return bad('friends');
      const mine = [...invites].filter(([, v]) => v.p === id); while (mine.length >= MAX.invites) invites.delete(mine.shift()[0]); const c = mkCode(), u = Date.now() + (m.k === 'd' ? HOUR : INV_TTL); invites.set(sha('inv:' + c), { p: id, k: m.k === 'd' ? 'd' : 'f', u }); save(); return [200, { c, u, st: state(id, dev) }];
    }
    if (a === 'accept') {
      if (guessing()) return many(); const was = id && CODE.test(String(m.c)) && used.get(sha('inv:' + m.c)); if (was && was.by === id && (was.k === 'd' || paired(was.other))) return [200, { ...(was.k === 'd' ? {} : { f: card(was.other) }), st: state(id, dev) }];
      const v = inv(m.c); if (!v) return bad('code', 404); if (v.p === id) return bad('own'); const hash = sha('inv:' + m.c), other = v.p;
      if (v.k === 'd') { // one more device of the same person; whoever this device knew comes along
        const p = people.get(other); if (p.d.length >= MAX.devs + (m.mv ? 1 : 0)) return bad('devs'); const old = id, cut = []; if (old) { const op = people.get(old), last = op.d.length === 1, fr = friends(old); op.d = op.d.filter((x) => x !== dev); if (last || m.mv /* (public/moved.js: this browser had a list on each address of the site) */) for (const f of fr) if (f !== other && !blocks.has(f + ' ' + other) && !blocks.has(other + ' ' + f) && friends(other).length < MAX.friends) { pairs.add(pk(f, other)); } if (last) { for (const s of [...blocks]) if (s.startsWith(old + ' ') && s !== old + ' ' + other) { blocks.add(other + s.slice(20)); if (pairs.delete(pk(other, s.slice(21)))) cut.push(s.slice(21)); } /* (blocked on one of the two devices = blocked) */ if (op.ph && !p.ph) { const d = face(old); if (d) try { put(faceFile(other), d); p.ph = op.ph; } catch {} } forgetPerson(old); } } for (const ws of lines.get(old) || []) if (ws.ln.dev === dev) unline(ws);
        dev = { i: rid(), h, t: kind(m.t), s: dev?.s || null }; p.d.push(dev); byKey.set(h, [other, dev]); id = other; invites.delete(hash); used.set(hash, { by: id, other, k: 'd', u: Date.now() + HOUR }); save(true); told(id); for (const f of [...friends(id), ...cut]) told(f); return [200, { st: state(id, dev) }];
      }
      if (id && blocks.has(id + ' ' + other)) return bad('blocked'); if (id && blocks.has(other + ' ' + id)) return bad('code', 404); if (!name(m.n) && !id) return bad('name');
      if (id && friends(id).length >= MAX.friends) return bad('friends'); if (friends(other).length >= MAX.friends) return bad('theirs'); { const ok = make(); if (!ok) return ok === null ? many() : bad('full', 503); }
      pairs.add(pk(id, other)); invites.delete(hash); used.set(hash, { by: id, other, k: 'f', u: Date.now() + INV_TTL }); save(); cast(other, { type: 'line-people', add: card(id), c: String(m.c).slice(0, 4) }); return [200, { f: card(other), st: state(id, dev) }];
    }
    if (!id) return bad('who', 401); const them = String(m.i || '');
    if (a === 'me') { if (Date.now() - people.get(id).at > 12 * HOUR && !friends(id).length) { here(id); save(); } return [200, state(id, dev)]; } // (at: the last time somebody without friends was here, or lost the last one; see the clean-up)
    if (a === 'set') { if (!rate(id, 'set', 20, 10)) return many(); if (!name(m.n)) return bad('name'); make(); save(); told(id); for (const f of friends(id)) told(f); return [200, state(id, dev)]; } // (told(id): the other devices of the same person take the name over)
    if (a === 'face') { const w = them === id || paired(them) ? them : ''; return [200, w && face(w) ? { d: face(w), ph: people.get(w).ph } : {}]; }
    if (a === 'photo') {
      if (!rate(id, 'photo', 12, 10)) return many(); const p = people.get(id); if (m.d === null) { dropFace(id); delete p.ph; delete p.lost; } else {
        if (!faceOk(m.d)) return bad('photo'); if (!p.ph && [...people.values()].filter((y) => y.ph).length >= 1000) return bad('full', 503);
        try { fs.mkdirSync(FACES, { recursive: true, mode: 0o700 }); put(faceFile(id), m.d); } catch { return bad('full', 503); } p.ph = sha(m.d).slice(0, 16); delete p.lost; }
      save(true); told(id); for (const f of friends(id)) told(f); return [200, state(id, dev)];
    }
    if (a === 'sub') { if (!rate(id, 'sub', 30, 10)) return many(); if (m.sub === null) { dev.s = null; save(true); return [200, state(id, dev)]; } const s = subOk(m.sub, testOrigin); if (!s) return bad('sub'); unsub(s.e, dev); dev.s = s; save(); return [200, state(id, dev)]; }
    if (a === 'drop' || a === 'block') { if (!paired(them)) return [200, state(id, dev)]; if (a === 'block') { let n = 0; for (const s of blocks) if (s.startsWith(id + ' ')) n++; if (n >= MAX.blocks) return bad('full'); blocks.add(id + ' ' + them); } undo.set(id, [...undoOf(id).filter((e) => e.other !== them), { other: them, bl: a === 'block', u: Date.now() + 600000 }]); pairs.delete(pk(id, them)); here(id); here(them); for (const r of [...rings.values()]) if (pk(r.from, r.to) === pk(id, them)) end(r, r.to === id ? 'declined' : 'over'); save(true); told(them); told(id); return [200, state(id, dev)]; }
    if (a === 'undo') { const l = undoOf(id), u = them ? l.find((e) => e.other === them) : l[l.length - 1]; undo.set(id, l.filter((e) => e !== u)); if (u?.bl && blocks.delete(id + ' ' + u.other)) save(true); if (u && people.has(u.other) && !blocks.has(u.other + ' ' + id) && !blocks.has(id + ' ' + u.other)) { pairs.add(pk(id, u.other)); save(); told(u.other); } return [200, state(id, dev)]; }
    if (a === 'unblock') { if (blocks.delete(id + ' ' + them)) save(true); return [200, state(id, dev)]; }
    if (a === 'dev') { const d = people.get(id).d.find((x) => x.i === them); if (d && d !== dev) { forgetDev(id, d); save(true); } return [200, state(id, dev)]; }
    if (a === 'wipe') { forgetPerson(id); for (const ws of [...(lines.get(id) || [])]) { o.send(ws, { type: 'line-no', why: 'wipe' }); unline(ws); } undo.delete(id); save(true); return [200, { ok: 1 }]; }
    if (a === 'ring') {
      const to = String(m.to || ''), room = String(m.room || ''), seat = String(m.seat || ''); if (!paired(to)) return bad('gone', 403); if (!ROOM.test(room) || o.seatIn(seat) !== room) return bad('room'); // the caller must really be waiting in that room
      for (const r of [...rings.values()]) if (r.from === to && r.to === id) { // they are calling each other at the same moment, or the caller still waits after a "no": meet in the room that was first
        const s = o.seat(r.seat); if (s?.here && (r.st === 'done' ? s.alone && !r.byAt : !(s.alone && r.byAt))) { /* (after a talk whoever is still sitting there is called like anybody else) */ if (r.st === 'done') r.st = 'wait'; return [200, { cross: r.i }]; } if (r.st !== 'done') { stop(r); r.st = 'done'; cast(r.to, { type: 'ring-end', i: r.i, why: 'over' }); if (!r.byAt) pushTo(r, { k: 'missed' }, 24 * 3600, (d) => d !== dev && r.pushed.has(d)); /* (byAt: they came in by the plain link and talked) */ } } // (their page is gone and only the empty seat is left: they are called)
      for (const r of [...rings.values()]) if (r.from === id && r.st === 'ring') { if (r.to === to && r.room === room) { r.seat = seat; return [200, { c: r.c }]; } end(r, 'over'); }
      if (!rate(id + ':' + to, 'pair', 5, 10) || !rate(id, 'ring', 15, 10) || !rate(dev.i, 'dring', 10, 10) || !rate(ip, 'ring', 40, 10)) return many();
      for (const r of [...rings.values()]) if (r.from === id && r.to === to) { if (r.st === 'done') cast(to, { type: 'ring-end', i: r.i, why: 'over' }); /* (they had answered and never got in: a window that still stands there makes place) */ rings.delete(r.i); } const r = { i: rid(16), c: rid(8), from: id, to, room, seat, st: 'ring', at: Date.now(), pushed: new Set(), q: false }; start(r); return [200, { c: r.c, ms: RING_MS }]; // the answer is the same whether the friend is there or not
    }
    if (a === 'look' || a === 'answer') {
      const r = rings.get(String(m.i)); if (!r || r.to !== id) return [200, { st: 'over' }]; const why = r.st === 'done' && r.byAt ? { why: 'answered' } : {}; if (a === 'answer' && r.st === 'done' && r.by === dev && Date.now() - r.byAt < 60000 && o.present(r.room)) return [200, { st: 'go', room: r.room, f: card(r.from) }]; /* (the first answer got lost on the way) */ if (r.st === 'done' || !o.present(r.room)) return [200, { st: 'over', ...why, f: paired(r.from) ? card(r.from) : undefined }];
      if (a === 'look') return [200, { st: r.st, f: card(r.from), at: r.at, q: r.q ? 1 : 0 }]; const room = r.room; end(r, 'answered', dev); return [200, { st: 'go', room, f: card(r.from) }]; // the room is told only to the one who answers
    }
    return bad('what');
  }
  async function api(req, res, headers, ip) {
    const out = (code, obj) => { res.writeHead(code, { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
    if (req.method !== 'POST') return out(405, { e: 'post' }); if (req.headers.origin) { let h = ''; try { h = new URL(req.headers.origin).host; } catch {} if (h !== req.headers.host) return out(403, { e: 'origin' }); }
    const top = byKey.has(sha(String(req.headers['x-call-key'] || ''))) ? 100000 : 4096; /* (a photo comes only from somebody the server knows) */ const parts = []; let len = 0; for await (const c of req) { len += c.length; if (len > top) return out(413, { e: 'big' }); parts.push(c); } let m; try { m = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return out(400, { e: 'json' }); } if (!m || typeof m !== 'object' || Array.isArray(m)) return out(400, { e: 'json' });
    out(...act(m, String(req.headers['x-call-key'] || ''), ip));
  }
  return { on: true, key: push.publicKey, api, line, unline, joined, left, flush: () => flush() };
}
