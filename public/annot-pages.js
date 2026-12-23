// Glass — the board as a notebook: pages, whose ink belongs to which page, and the backgrounds (a page of a PDF, a picture). Part of the drawing engine (loaded together with annot.js, lazily, never at page load).
// How the pages work: every page has its own strokes, objects and undo list. The engine always works on ONE page, the one on the screen (A.strokes, A.objs, A.mine, A.redoSt are that page's); a message about another page is handled "inside" that page (inPage) and the screen is not touched.
// Who sees what: everybody is on the leader's page (the host, or who opened the board, turns it for all). Anybody else may LOOK at another page: reading only, and the next turn of the leader takes them along. A share is a notebook of one page and none of this shows.
// Backgrounds: the server tells the SHA-256, size and dimensions of the picture; the bytes come from the other pages of the call: a data connection of its own to somebody who has them (the leader first, then anybody), in mesh and SFU rooms alike;
// when that connection cannot be made, in small pieces relayed by the server (which keeps nothing). Whatever arrives is checked (length, SHA-256, the header of the file, the decoded size) before it is shown. The page on the screen comes first, then its neighbours, then the rest without hurry.
const CH = 16384, HI = 1 << 19, LO = 1 << 17, RC = 18000, CONNECT_MS = 8000, STALL_MS = 9000, STORE_MAX = 60 << 20, CACHE = 'glass-pages', CACHE_MS = 12 * 3600e3; let forgetT = 0;
const HEX = /^[0-9a-f]{64}$/, TYPES = ['image/jpeg', 'image/png', 'image/webp'];
import { turn } from './motion.js?v=1';
export const BG = { max: 1.5 * 1024 * 1024, side: 4096, px: 16e6, pages: 30 };
const validBg = (b) => (b && typeof b === 'object' && HEX.test(b.h) && Number.isInteger(b.n) && b.n >= 64 && b.n <= BG.max && TYPES.includes(b.m) && [b.w, b.ht].every((x) => Number.isInteger(x) && x >= 16 && x <= BG.side) && b.w * b.ht <= BG.px ? { h: b.h, n: b.n, w: b.w, ht: b.ht, m: b.m } : null);
export function headerOf(u) { // what the BYTES say they are: { m, w, h } or null (a picture is never handed to the decoder before this)
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), s = (a, b) => String.fromCharCode(...u.subarray(a, b));
  try {
    if (u[0] === 0x89 && s(1, 4) === 'PNG' && s(12, 16) === 'IHDR') return { m: 'image/png', w: dv.getUint32(16), h: dv.getUint32(20) };
    if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') {
      const k = s(12, 16); if (k === 'VP8 ') return { m: 'image/webp', w: dv.getUint16(26, true) & 0x3fff, h: dv.getUint16(28, true) & 0x3fff };
      if (k === 'VP8L') return { m: 'image/webp', w: 1 + (u[21] | ((u[22] & 0x3f) << 8)), h: 1 + ((u[22] >> 6) | (u[23] << 2) | ((u[24] & 0x0f) << 10)) };
      if (k === 'VP8X') return { m: 'image/webp', w: 1 + (u[24] | (u[25] << 8) | (u[26] << 16)), h: 1 + (u[27] | (u[28] << 8) | (u[29] << 16)) }; return null;
    }
    if (u[0] === 0xff && u[1] === 0xd8) for (let i = 2; i + 9 < u.length;) {
      if (u[i] !== 0xff) { i++; continue; } const k = u[i + 1]; if (k === 0xff) { i++; continue; } if (k === 0xd8 || k === 1 || (k >= 0xd0 && k <= 0xd7)) { i += 2; continue; }
      if (k >= 0xc0 && k <= 0xcf && k !== 0xc4 && k !== 0xc8 && k !== 0xcc) return { m: 'image/jpeg', w: dv.getUint16(i + 7), h: dv.getUint16(i + 5) }; if (k === 0xd9 || k === 0xda) return null; i += 2 + dv.getUint16(i + 2);
    }
  } catch { /* cut short */ } return null;
}
export const sha = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function installPages(A, X) {
  const { env, me, emit, dirty, rid } = X;
  const mk = (id) => ({ id, bg: null, strokes: new Map(), objs: new Map(), mine: [], redoSt: [] });
  A.pgs = new Map(); A.order = []; A.pg = 0; A.lead = 0; A.look = 0; A.off = false; A.turning = null; const P = (A.P = {}); const waits = new Map();
  const load = (p) => { A.pg = p.id; A.strokes = p.strokes; A.objs = p.objs; A.mine = p.mine; A.redoSt = p.redoSt; }, save = () => { const p = A.pgs.get(A.pg); if (p) { p.mine = A.mine; p.redoSt = A.redoSt; } };
  const isBook = () => A.sess?.kind === 'board';
  A.page = () => A.pgs.get(A.pg) || null; A.pageNo = (id) => A.order.findIndex((p) => p.id === (id ?? A.pg)) + 1;
  A.canTurn = () => isBook() && (A.isHost() || A.isOwner());
  A.away = () => isBook() && !!A.look && A.look !== A.lead && !A.canTurn(); // looking at another page than everybody: reading only
  A.inPage = (id, fn) => { // work on a page that is not on the screen; whatever is in the hand (a stroke, a selection) belongs to the visible page and stays out of it
    if (id === A.pg) return fn(); const p = A.pgs.get(id); if (!p) return undefined; const back = A.pgs.get(A.pg), c = A.cur, off = A.off; save(); load(p); A.cur = null; A.off = true;
    try { return fn(); } finally { save(); load(back); A.cur = c; A.off = off; }
  };
  A.eachPage = (fn) => { for (const p of [...A.pgs.values()]) A.inPage(p.id, () => fn(p)); };
  P.reset = () => { A.pgs.clear(); const p = mk(0); A.pgs.set(0, p); A.order = [p]; A.lead = 0; A.look = 0; A.turning = null; load(p); for (const w of waits.values()) w.done({ ok: false, why: 'off' }); waits.clear(); }; // (why 'off': the board has gone in the middle of it)
  A.show = (id, quick) => { // put a page on the screen: what is in the hand is finished on the page it belongs to
    const p = A.pgs.get(id); if (!p || id === A.pg) return false; const from = A.pageNo();
    if (A.cur) A.finishStroke(); if (A.edit) A.O.closeEdit(false); if (A.og) A.O.cancelDrag(); A.sel = ''; A.fly = '';
    const d = Math.sign(A.pageNo(id) - from); if (!quick && d && isBook()) for (const sf of A.surfaces) if (sf.paper) turn(sf.cv, sf.rect, d); // the old sheet lifts off, the new one lies under it already
    save(); load(p); A.lasers.clear(); A.flags.clear(); A.flashes = []; A.resetView(); setAr(); pump();
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (!quick && d && !still) for (const sf of A.surfaces) if (!sf.paper) sf.cv.animate?.([{ transform: `translateX(${d * 26}px)`, opacity: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' });
    A.refresh(); env.pageShown?.(); return true;
  };
  const setAr = () => { const p = A.page(); if (A.sess && isBook()) A.sess.ar = p?.bg ? Math.max(30, Math.min(400, (100 * p.bg.w) / p.bg.ht)) : A.sess.bar || 160; };
  P.sync = (m) => { // the list of pages as the server has it
    if (m.kind !== 'board') return; clearTimeout(forgetT); try { localStorage.removeItem('gc-pgout'); } catch {} const list = (Array.isArray(m.pages) && m.pages.length ? m.pages : [[1]]).slice(0, 60), order = [], ids = new Set(), had = new Set(A.pgs.keys()); A.sess.bar = m.bar || m.ar || 160;
    for (const e of list) { const id = e?.[0]; if (!Number.isInteger(id) || id < 1 || ids.has(id)) continue; ids.add(id); const p = A.pgs.get(id) || mk(id); p.bg = validBg(e[1]); A.pgs.set(id, p); order.push(p); }
    if (!order.length) return; A.order = order; const lead = ids.has(m.cur) ? m.cur : order[0].id;
    if (A.turnLost && ids.has(A.turnLost)) { A.lead = A.turnLost; A.turning = { id: A.lead, till: performance.now() + 5000 }; A.turnLost = 0; } /* (a turn that was lost with the socket: it goes again in a moment, the page stays where the leader has turned it) */
    else if (A.turning && !m.fix && !m.snap && performance.now() < A.turning.till && lead !== A.turning.id && ids.has(A.turning.id)) { /* an answer to a turn before the last one: the last one is on its way */ } else { A.turning = null; if (A.lead !== lead) A.look = 0; A.lead = lead; }
    if (A.look && !ids.has(A.look)) A.look = 0; const want = A.look || A.lead;
    if (!ids.has(A.pg)) { if (A.cur) A.dropStroke(); if (A.edit) A.O.closeEdit(true, true); A.sel = ''; const first = A.pg === 0; load(A.pgs.get(want)); if (!first) env.pageShown?.(); } else if (want !== A.pg) A.show(want);
    for (const id of [...A.pgs.keys()]) if (!ids.has(id)) A.pgs.delete(id);
    setAr(); if (m.r && waits.has(m.r)) { const w = waits.get(m.r); waits.delete(m.r); w.done(m.no ? { ok: false, why: m.no } : { ok: true, id: order.map((p) => p.id).find((id) => !had.has(id)) || A.lead }); }
    if (!had.has(1) || had.has(0)) cachePurge(); if (m.snap) P.again(); else pump(); env.book?.();
  };

  // ---------- what the leader does ----------
  const op = (m) => new Promise((done) => { const r = rid().slice(0, 12), t = setTimeout(() => { waits.delete(r); done({ ok: false, why: 'net' }); }, 9000); waits.set(r, { done: (x) => { clearTimeout(t); done(x); } }); if (!emit({ ...m, r })) { waits.delete(r); clearTimeout(t); done({ ok: false, why: 'net' }); } });
  A.turn = (id) => { // the leader: everybody goes along; anybody else: a look
    if (!isBook() || !A.pgs.has(id)) return false; if (!A.canTurn()) { A.look = id === A.lead ? 0 : id; if (!A.show(id)) env.book?.(); return true; }
    if (id === A.lead && id === A.pg) return true; if (emit({ a: 'pt', id }) === false) { env.pageFail?.('net'); return false; } A.lead = id; A.look = 0; A.turning = { id, till: performance.now() + 3000 }; if (!A.show(id)) env.book?.(); return true;
  };
  A.step = (d) => { const p = A.order[A.pageNo() - 1 + d]; return !!p && A.turn(p.id); };
  A.follow = () => { A.look = 0; A.show(A.lead); env.book?.(); };
  let adding = null, addedAt = -1e3; A.newPage = async () => { if (!A.canTurn()) return { ok: false }; if (adding || performance.now() - addedAt < 450) return adding || { ok: false }; /* (a double click makes one page) */ adding = op({ a: 'pa', at: A.pg }); const r = await adding; adding = null; addedAt = performance.now(); if (!r.ok) env.pageFail?.(r.why); return r; };
  A.delPage = async (id) => { if (!A.canTurn()) return { ok: false }; const r = await op({ a: 'pd', id }); if (r.ok) env.pageDeleted?.(id); else env.pageFail?.(r.why); return r; };
  A.undelPage = async (id) => { const r = await op({ a: 'pu', ...(id ? { id } : {}) }); if (!r.ok) env.pageFail?.(r.why); return r; };
  A.addBg = async (pic, o = {}) => { // pic = { blob, w, h, m }: a page with this picture. o = { at, fill, go, again: the answer to the first try was lost }
    const buf = await pic.blob.arrayBuffer(), h = await sha(buf), bg = validBg({ h, n: buf.byteLength, w: pic.w, ht: pic.h, m: pic.m }); if (!bg) return { ok: false, why: 'bad' };
    if (o.again) { const i = A.order.findIndex((p) => p.id === o.at), had = [A.order[i], A.order[i + 1]].find((p) => p?.bg?.h === h && !(o.not || []).includes(p.id)); if (had) return { ok: true, id: had.id }; } // (the server had taken it)
    const e = ent(bg); e.blob = pic.blob; e.st = 'ok'; e.own = true; cachePut(h, pic.blob); const r = await op({ a: 'pa', at: o.at ?? A.pg, bg, ...(o.fill ? { fill: true } : {}), ...(o.go === false ? { go: false } : {}) }); if (!r.ok) trim(); return r;
  };

  // ---------- the store of backgrounds ----------
  const store = new Map(); // sha -> { h, n, w, ht, m, st: 'wait' | 'load' | 'ok' | 'err', blob, got, img, dec, thumb, tries, next }
  const ent = (bg) => { let e = store.get(bg.h); if (!e) store.set(bg.h, (e = { ...bg, st: 'wait', blob: null, got: 0, img: null, dec: null, thumb: null, tries: 0, next: 0 })); return e; };
  const used = () => new Set(A.order.map((p) => p.bg?.h).filter(Boolean));
  function trim() { let sum = 0; for (const e of store.values()) sum += e.blob?.size || 0; const u = used(); for (const [h, e] of store) { if (sum <= STORE_MAX) break; if (u.has(h)) continue; sum -= e.blob?.size || 0; drop(e); store.delete(h); } }
  const drop = (e) => { if (e.url) URL.revokeObjectURL(e.url); e.url = ''; e.img = null; e.dec = null; };
  P.entry = (p) => (p?.bg ? ent(p.bg) : null);
  P.state = (p) => { const e = P.entry(p); return e ? { st: e.st === 'ok' && !e.img && p.id === A.pg ? 'load' : e.st, got: e.got, n: e.n } : null; };
  P.blob = (h) => store.get(h)?.blob || null;
  function decode(e) { // the browser's own decoder, in an <img>: a picture cannot run anything
    if (e.img) return Promise.resolve(e.img); if (!e.blob) return Promise.resolve(null);
    return (e.dec ||= (async () => { const im = new Image(); e.url = URL.createObjectURL(e.blob); im.decoding = 'async'; im.src = e.url; await im.decode(); if (im.naturalWidth !== e.w || im.naturalHeight !== e.ht) throw new Error('size'); e.img = im; if (!e.thumb) thumb(e, im); dirty(); env.book?.(); return im; })()
      .catch(() => { drop(e); if (e.blob && !e.own) e.blob = null; e.st = 'err'; env.book?.(); return null; }));
  }
  function thumb(e, im) { const W = 260, c = document.createElement('canvas'); c.width = W; c.height = Math.max(1, Math.round((W * e.ht) / e.w)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); e.thumb = c; }
  P.thumb = async (p) => { const e = P.entry(p); if (!e) return null; if (!e.thumb && e.blob) { const near = keep(p); await decode(e); if (!near && !keep(p)) drop(e); } return e.thumb; }; // (a small picture for the list of pages; the full one is let go again)
  const keep = (p) => { const i = A.pageNo(p.id), v = A.pageNo(), l = A.pageNo(A.lead); return Math.abs(i - v) <= 1 || i === l; };
  P.img = (p = A.page()) => { const e = P.entry(p); if (!e || !e.blob) return null; if (!e.img) decode(e); return e.img; };
  P.ready = async (p, W = {}) => { // (saving all pages: wait for the picture as long as something arrives. W.dead: nobody has it, the next ones are hardly waited for)
    const e = P.entry(p); if (!e) return true; const sum = () => { let n = 0; for (const x of store.values()) n += x.blob ? x.n : x.got; return n; }, t0 = performance.now(); let last = sum(), at = t0;
    while (!e.blob && A.pgs.has(p.id)) { const n = sum(), now = performance.now(); if (n > last) { at = now; W.dead = false; } last = n; if (now - at > (W.dead ? 1200 : 12000) || now - t0 > 60000) { W.dead = true; return false; } await sleep(250); } return !!e.blob && !!(await decode(e));
  };
  P.letGo = () => { for (const p of A.order) if (p.bg && !keep(p)) { const e = store.get(p.bg.h); if (e?.img) drop(e); } };

  // ---------- fetching: one at a time, the page on the screen first ----------
  let job = null, timer = 0;
  function nextWanted() { const v = A.pageNo() - 1, l = A.pageNo(A.lead) - 1, n = A.order.length, idx = [v, l]; for (let d = 1; d < n; d++) idx.push(v + d, v - d); const now = performance.now(); for (const i of idx) { const p = A.order[i]; if (!p?.bg) continue; const e = ent(p.bg); if (!e.blob && e.next <= now) return { e, urgent: i === v || i === l }; } return null; }
  function pump() {
    clearTimeout(timer); if (!isBook()) return; for (const p of A.order) if (p.bg && keep(p)) { const e = ent(p.bg); if (e.blob && !e.img) decode(e); } P.letGo();
    const w = nextWanted(); if (job) { const v = P.entry(A.page()); if (v && !v.blob && job.e !== v) { job.dead = true; job.stop?.(); } return; } // (another page is on the screen now: its picture goes first)
    if (!w) { const bg = A.order.filter((p) => p.bg); if (bg.length && bg.every((p) => ent(p.bg).blob)) env.allHere?.(bg[0].bg.h); let soon = Infinity; for (const p of A.order) { const e = p.bg && ent(p.bg); if (e && !e.blob) soon = Math.min(soon, e.next); } if (soon < Infinity) timer = setTimeout(pump, Math.max(200, soon - performance.now())); return; }
    run(w);
  }
  P.again = (id) => { if (id) bad.delete(id); for (const e of store.values()) if (!e.blob) { e.tries = 0; e.next = 0; if (e.st === 'err') e.st = 'wait'; } pump(); }; // somebody has come (back): whoever could not give a picture before may have it now
  P.pump = pump; P.retry = () => { const e = P.entry(A.page()); if (!e) return; e.tries = 0; e.next = 0; e.st = 'wait'; bad.clear(); pump(); env.book?.(); };
  async function run({ e, urgent }) {
    const J = (job = { e, dead: false, stop: null }), t0 = performance.now(); e.st = 'load'; e.got = 0; env.book?.();
    let blob = await cacheGet(e.h), hit = !!blob; if (blob) e.own = true; else if (!J.dead) blob = await fetchBg(e, J);
    if (blob) { e.blob = blob; e.st = 'ok'; e.tries = 0; } else if (J.dead) e.st = 'wait'; else { e.tries++; e.st = 'err'; e.next = performance.now() + Math.min(60000, 3000 * 2 ** e.tries); }
    if (!urgent && blob && !hit && !J.dead) await new Promise((r) => { const tm = setTimeout(r, Math.min(4000, (performance.now() - t0) * 1.5)); J.stop = () => { clearTimeout(tm); r(); }; }); // (pages nobody is looking at leave the line to the voices and the faces)
    if (job === J) job = null; env.book?.(); trim(); pump();
  }
  const got = (e, n) => { e.got = Math.min(e.n, n); const now = performance.now(); if (now - (e.pt || 0) > 120) { e.pt = now; env.book?.(); } };
  async function check(e, u) { if (u.length !== e.n) return null; const h = headerOf(u); if (!h || h.m !== e.m || h.w !== e.w || h.h !== e.ht) return null; if ((await sha(u)) !== e.h) return null; return new Blob([u], { type: e.m }); }
  function sources() { const all = env.pagePeers(), first = [A.sess?.owner, env.hostId?.()], a = all.filter((x) => first.includes(x)).sort((x, y) => first.indexOf(x) - first.indexOf(y)), b = all.filter((x) => !first.includes(x)); for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; } return a.concat(b); }
  async function fetchBg(e, J) {
    for (const who of sources()) {
      if (J.dead) return null; let u = null; if (who !== '~' && !env.relayOnly?.() && !(bad.get(who) > performance.now())) u = await viaLink(who, e, J); if (J.dead) return null; if (u === 'no') continue;
      if (!u) u = await viaRelay(who, e, J); if (!u || u === 'no' || J.dead) continue; const b = await check(e, u); if (b) return b; // (somebody who answers with something else is not believed: the next one is asked)
    } return null;
  }

  // ---------- way 1: a data connection of its own ----------
  const outL = new Map(), inL = new Map(), bad = new Map(); // links this page asked for (peer -> link), links others asked for, peers no connection could be made to (peer -> until when)
  const sig = (to, x) => env.signal(to, { pgs: x });
  const closeL = (m, L) => { if (m.get(L.peer) === L) m.delete(L.peer); L.shut = true; clearTimeout(L.idle); L.want?.res?.(null); L.opened?.(false); try { L.dc?.close(); } catch {} try { L.pc?.close(); } catch {} };
  const touch = (m, L) => { clearTimeout(L.idle); L.idle = setTimeout(() => closeL(m, L), 90000); };
  async function linkTo(peer) {
    const old = outL.get(peer); if (old) return old.ready; const L = { peer, k: rid(), pend: [], want: null }; outL.set(peer, L);
    L.ready = new Promise((r) => { L.opened = (ok) => { L.opened = null; clearTimeout(L.ct); r(ok ? L : null); if (!ok) { bad.set(peer, performance.now() + 60000); if (!L.shut) closeL(outL, L); } }; }); L.ct = setTimeout(() => L.opened?.(false), CONNECT_MS);
    try {
      await env.freshIce(); const pc = (L.pc = env.newPc()), dc = (L.dc = pc.createDataChannel('pg', { ordered: true })); dc.binaryType = 'arraybuffer';
      dc.onopen = () => { touch(outL, L); L.opened?.(true); }; dc.onclose = () => closeL(outL, L); pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') closeL(outL, L); };
      dc.onmessage = (ev) => onData(L, ev.data); pc.onicecandidate = (e) => { if (e.candidate) sig(peer, { t: 'ice', d: 'in', k: L.k, c: e.candidate.toJSON() }); };
      await pc.setLocalDescription(await pc.createOffer()); sig(peer, { t: 'offer', k: L.k, sdp: pc.localDescription.sdp });
    } catch { L.opened?.(false); }
    return L.ready;
  }
  function onData(L, d) { // what a link we asked for brings
    const w = L.want; if (!w) return; if (typeof d === 'string') { let c; try { c = JSON.parse(d); } catch { return; } if (c.h !== w.e.h) return; if (c.k === 'no') w.res('no'); else if (c.k === 'hdr') { if (c.n !== w.e.n) return w.res(null); w.u = new Uint8Array(w.e.n); w.at = 0; } else if (c.k === 'end') w.res(w.u && w.at === w.e.n ? w.u : null); return; }
    if (!w.u || !(d instanceof ArrayBuffer)) return; if (w.at + d.byteLength > w.e.n) return w.res(null); w.u.set(new Uint8Array(d), w.at); w.at += d.byteLength; w.last = performance.now(); got(w.e, w.at);
  }
  async function viaLink(peer, e, J) {
    const L = await linkTo(peer); if (!L || L.shut || J.dead) return null; touch(outL, L);
    return new Promise((r) => { const w = (L.want = { e, last: performance.now() }), iv = setInterval(() => { if (performance.now() - w.last > STALL_MS) { bad.set(peer, performance.now() + 60000); closeL(outL, L); } }, 1000); w.res = (x) => { clearInterval(iv); if (L.want === w) L.want = null; J.stop = null; r(x); }; J.stop = () => { try { L.dc.send(JSON.stringify({ k: 'stop', h: e.h })); } catch {} w.res(null); }; try { L.dc.send(JSON.stringify({ k: 'get', h: e.h })); } catch { w.res(null); } });
  }
  async function serve(L, h) { // the other side asks for a picture: only one that belongs to the notebook on the screen
    const b = used().has(h) ? P.blob(h) : null, dc = L.dc, tk = (L.tk = {}); if (!b) return dc.send(JSON.stringify({ k: 'no', h }));
    try { const u = new Uint8Array(await b.arrayBuffer()); if (L.tk !== tk) return; dc.send(JSON.stringify({ k: 'hdr', h, n: u.length })); dc.bufferedAmountLowThreshold = LO; P.sentN = (P.sentN || 0) + 1;
      for (let i = 0; i < u.length; i += CH) { while (dc.bufferedAmount > HI && L.tk === tk && dc.readyState === 'open') await new Promise((r) => { const t = setTimeout(r, 1000); dc.onbufferedamountlow = () => { clearTimeout(t); r(); }; }); if (L.tk !== tk || dc.readyState !== 'open') return; dc.send(u.subarray(i, i + CH)); }
      dc.send(JSON.stringify({ k: 'end', h })); } catch { closeL(inL, L); }
  }
  const cand = (c) => (c && typeof c === 'object' && typeof c.candidate === 'string' && c.candidate.length <= 600 ? { candidate: c.candidate, sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid.slice(0, 20) : null, sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null } : null);
  P.onSignal = async (from, x) => { // `from` is what the server says
    if (!x || typeof x !== 'object' || typeof x.k !== 'string' || !isBook() || !env.pagePeers().includes(from)) return;
    try {
      if (x.t === 'offer') { if (typeof x.sdp !== 'string' || x.sdp.length > 30000) return; const was = inL.get(from); if (was) closeL(inL, was); if (inL.size >= 24) return; const L = { peer: from, k: x.k.slice(0, 20), pend: [] }; inL.set(from, L); touch(inL, L); await env.freshIce(); if (L.shut) return;
        const pc = (L.pc = env.newPc()); pc.ondatachannel = (ev) => { if (L.dc || ev.channel.label !== 'pg') return; const dc = (L.dc = ev.channel); dc.binaryType = 'arraybuffer'; dc.onclose = () => closeL(inL, L); dc.onmessage = (m) => { let c; try { c = JSON.parse(m.data); } catch { return; } touch(inL, L); if (c.k === 'get' && HEX.test(c.h)) serve(L, c.h).catch?.(() => {}); else if (c.k === 'stop') L.tk = null; }; };
        pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') closeL(inL, L); }; pc.onicecandidate = (e) => { if (e.candidate) sig(from, { t: 'ice', d: 'out', k: L.k, c: e.candidate.toJSON() }); };
        await pc.setRemoteDescription({ type: 'offer', sdp: x.sdp }); for (const c of L.pend.splice(0)) await pc.addIceCandidate(c).catch(() => {}); await pc.setLocalDescription(await pc.createAnswer()); sig(from, { t: 'answer', k: L.k, sdp: pc.localDescription.sdp }); return; }
      const L = x.t === 'answer' ? outL.get(from) : x.t === 'ice' ? (x.d === 'in' ? inL : outL).get(from) : null; if (!L || L.k !== x.k) return;
      if (x.t === 'answer') { if (!L.pc || L.pc.remoteDescription || typeof x.sdp !== 'string' || x.sdp.length > 30000) return; await L.pc.setRemoteDescription({ type: 'answer', sdp: x.sdp }); for (const c of L.pend.splice(0)) await L.pc.addIceCandidate(c).catch(() => {}); }
      else { const c = cand(x.c); if (!c) return; if (!L.pc?.remoteDescription) { if (L.pend.length < 60) L.pend.push(c); } else await L.pc.addIceCandidate(c).catch(() => {}); }
    } catch (e) { console.warn('pages link', e.message); }
  };

  // ---------- way 2: pieces through the server ----------
  function answers(blobOf, send) { // gives out pieces of a picture to whoever asks
    const asks = Object.create(null), f = async (from, x) => { const now = Date.now(), k = (asks[from] ||= { n: 60, t: now }); k.n = Math.min(60, k.n + (now - k.t) / 150); k.t = now; if (k.n < 1) return; k.n--; /* (one person cannot keep this page busy with questions) */ const b = blobOf(x.h); if (!b) return void send(from, { t: 'rn', h: x.h }); for (let i = x.i; i < x.i + Math.min(8, x.c) && i * RC < b.size; i++) { const u = new Uint8Array(await b.slice(i * RC, (i + 1) * RC).arrayBuffer()); let s = ''; for (let k = 0; k < u.length; k += 8192) s += String.fromCharCode(...u.subarray(k, k + 8192)); send(from, { t: 'rc', h: x.h, i, d: btoa(s) }); } };
    f.reset = () => { for (const k of Object.keys(asks)) delete asks[k]; }; return f;
  }
  const answer = answers((h) => (used().has(h) ? P.blob(h) : null), env.relay); let rly = null; // { peer, e, parts, need: Set, wake, no }
  P.giver = (send) => { const own = new Map(); for (const h of used()) { const b = P.blob(h); if (b) own.set(h, b); } if (!own.size) return null; const f = answers((h) => own.get(h), send); return (from, x) => { if (x?.t === 'rq' && HEX.test(x.h) && Number.isInteger(x.i) && Number.isInteger(x.c)) f(from, x).catch(() => {}); }; }; // (the call goes on from another device: what this page holds outlives its lesson for a while, see onMoved)
  async function viaRelay(peer, e, J) {
    const N = Math.ceil(e.n / RC), u = new Uint8Array(e.n), need = new Set(Array.from({ length: N }, (_, i) => i)), R = (rly = { peer, e, u, need, wake: null, no: false }); let miss = 0; P.relayN = (P.relayN || 0) + 1; J.stop = () => R.wake?.();
    while (need.size && !J.dead && !R.no) {
      const i = need.values().next().value; let c = 1; while (c < 8 && need.has(i + c)) c++; const before = need.size; if (!env.relay(peer, { t: 'rq', h: e.h, i, c })) { miss++; await sleep(800); if (miss > 5) break; continue; }
      const goal = before - c; await new Promise((r) => { let last = need.size; const iv = setInterval(() => { if (need.size === last) r(); last = need.size; }, 2000); R.wake = () => { if (need.size <= goal || J.dead || R.no) { r(); } }; J.iv = iv; }); clearInterval(J.iv); R.wake = null;
      if (need.size === before) { if (++miss > 2) break; } else miss = 0;
    }
    if (rly === R) rly = null; J.stop = null; return R.no ? 'no' : need.size || J.dead ? null : u;
  }
  P.onRelay = async (from, x) => {
    if (!x || !isBook() || !HEX.test(x.h)) return;
    if (x.t === 'rq') return answer(from, x);
    const R = rly; if (!R || R.peer !== from || R.e.h !== x.h) return; if (x.t === 'rn') { R.no = true; return R.wake?.(); }
    if (x.t !== 'rc' || !R.need.has(x.i)) return; let s; try { s = atob(x.d); } catch { return; } if (s.length !== Math.min(RC, R.e.n - x.i * RC)) return; for (let k = 0; k < s.length; k++) R.u[x.i * RC + k] = s.charCodeAt(k); R.need.delete(x.i); got(R.e, R.e.n - R.need.size * RC); R.wake?.();
  };

  // ---------- a reload of the page that opened the file: its own pictures wait in this browser for a few hours (nobody else's browser keeps them, the server has none) ----------
  const cs = () => (typeof caches === 'undefined' ? Promise.reject(new Error('none')) : caches.open(CACHE)), cu = (h) => '/_page/' + h;
  const cachePut = (h, blob) => cs().then((c) => c.put(cu(h), new Response(blob, { headers: { 'x-at': String(Date.now()), 'content-type': blob.type } }))).catch(() => {});
  async function cacheGet(h) { try { if (typeof caches === 'undefined' || !(await caches.has(CACHE))) return null; const r = await (await cs()).match(cu(h)); if (!r) return null; const e = store.get(h), u = new Uint8Array(await r.arrayBuffer()); return e ? await check(e, u) : null; } catch { return null; } }
  let purged = false; async function cachePurge() { if (purged) return; purged = true; try { if (!(await caches.has(CACHE))) return; const c = await cs(); for (const q of await c.keys()) { const r = await c.match(q); if (!(Date.now() - Number(r?.headers.get('x-at')) < CACHE_MS)) await c.delete(q); } } catch {} }
  P.forget = () => { clearTimeout(forgetT); try { localStorage.setItem('gc-pgout', Date.now()); } catch {} forgetT = setTimeout(() => { try { localStorage.removeItem('gc-pgout'); } catch {} try { caches.delete(CACHE).catch(() => {}); } catch {} }, 15 * 60e3); }; // (not at once: the notebook waits on the server for ten minutes, and nobody else may have its pictures. A page that is closed before that leaves the note for the next visit, see app.js)

  P.stop = (all) => { answer.reset(); clearTimeout(timer); if (job) { job.dead = true; job.stop?.(); } for (const L of [...outL.values()]) closeL(outL, L); for (const L of [...inL.values()]) closeL(inL, L); if (all) { for (const e of store.values()) drop(e); store.clear(); bad.clear(); } };
  P.peerGone = (id) => { for (const m of [outL, inL]) { const L = m.get(id); if (L) closeL(m, L); } bad.delete(id); };
  A.pageKey = (e) => { if (!isBook() || A.order.length < 2 || (e.key !== 'PageDown' && e.key !== 'PageUp')) return false; A.step(e.key === 'PageDown' ? 1 : -1); return true; };
  P.reset();
}
