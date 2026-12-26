// What a family does together in an ordinary call: the group photo ('gp' messages) and three small games ('gm' messages). Everything is in memory with the room (room.ph, room.gm), nothing is written or logged, a room without them costs nothing.
// Neither touches the lesson tools: while a share or a board is on neither can start, and a share or a board that starts ends a game. Any seat may start a game (that is the point of them), so nothing here gives rights over the board or the room.
//
// gm, to a page:  st = the whole state as THIS person may see it (the only place the secret word can leave by is view(), and only for the person who draws it, or once the round is over), ds = the drawing so far, db dp du dc = the drawing as it grows, gs = somebody's guess, no = refused (why), off = no game (why).
// gm, from a page: open leave join end | croc: show pass word hit give next, gs, db dp du dc, dr = the whole sheet again | ttt: sit up mv next | word: l next
// gp, to a page:  ask = who calls everybody together, who is in, who is not, the time left; go = NOW, with who is in; f = a piece of somebody's still picture (passed on, never kept); e = that person has no picture (camera off); x = that person does not want to be in it after all; off = called off (why).
// gp, from a page: start stop no yes ok f e
import { WORDS } from './server-words.js';
const DRAW_MS = Number(process.env.GAME_DRAW_MS) || 120000, READY_MS = Number(process.env.GAME_READY_MS) || 45000, TURN_MS = Number(process.env.GAME_TURN_MS) || 60000;
const ASK_MS = Number(process.env.PHOTO_MS) || 10000, COUNT_MS = 3400, TAKE_MS = 20000, PIECE = 24000, PIECES = 40; // (a still: up to 40 pieces of 18 KB)
const INK = 400, INK_PTS = 40000, LINE_PTS = 3000, COLORS = 6, W = 10000, H = 8000, LAMPS = 7;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const END = new Set(['', 'а', 'у', 'ы', 'и', 'е', 'о', 'я', 'ю', 'ь', 'й', 'ом', 'ем', 'ой', 'ей', 'ою', 'ею', 'ью', 'ам', 'ям', 'ах', 'ях', 'ов', 'ев', 'ий', 'ии', 'ия', 'ию', 'ие', 'ые', 'ая', 'ую', 'ое', 'ый', 'ых', 'их', 'ым', 'им', 'ья', 'го', 'му', 'м', 'х', 'ми', 'ки', 's', 'es']); // what may follow the stem of a noun: "кота" is the cat, "котёл" is not
const KNOWN = new Set(Object.values(WORDS).flatMap((l) => Object.values(l).flat().map(([w]) => norm(w)))); // (a word of the list never counts as another one: "банк" is not "банка")
const FOND = new Set(['к', 'ка', 'ку', 'ке', 'ик', 'ок', 'ек']); // a long stem may also be said the way children do: "машинка", "самолётик", "лошадка"
const many = (x, w) => /^[a-z]+$/.test(w) && ((/[^aeiou]y$/.test(w) && x === w.slice(0, -1) + 'ies') || (x.length > 2 && (x + 's' === w || x + 'es' === w))); // "cherries" for the cherry, "grape" for the grapes
export function saysWord(text, word) { // is the word in there? The word itself, or a form of it with another ending ("кота", "собаку", "cats")
  const w = norm(word), stem = w.replace(/[аяоеыийьуюь]$/, '').length >= 3 ? w.replace(/[аяоеыийьуюь]$/, '') : w, more = stem.length >= 5 ? 2 : 1;
  return norm(text).split(' ').some((x) => x === w || (!KNOWN.has(x) && (many(x, w) || (x.startsWith(stem) && x.length <= stem.length + more && (END.has(x.slice(stem.length)) || (more > 1 && FOND.has(x.slice(stem.length))))))));
}

export function createPlay({ send, take, cleanLine, V, film }) { // V: the protocol level of a page that knows all this. An older page is never counted in, never asked, never waited for
  const on = !/^(0|off|false|no)$/i.test(String(process.env.GAMES ?? '1').trim());
  const knows = (p) => p && p.v >= V, seats = (room) => [...room.peers].filter(([, p]) => knows(p)).sort((a, b) => a[1].n - b[1].n);
  const lesson = (room) => !!room.an || [...room.peers.values()].some((p) => p.state?.sharing), older = (room) => [...room.peers.values()].some((p) => !p.gone && !knows(p)); // (somebody whose line is down for a moment does not have an old page)
  const tell = (room, pid, m) => send(room.peers.get(pid)?.ws, m);

  // ---------------- games ----------------
  const inGame = (room) => seats(room).map(([id]) => id).filter((id) => !room.gm.out.has(id)), here = (room, id) => { const p = room.peers.get(id); return !!p && !p.soft && !room.gm?.out.has(id); };
  const cast = (room, m, except) => { const g = room.gm; for (const [id, p] of seats(room)) if (id !== except && !p.gone && !g?.out.has(id)) send(p.ws, m); };
  const mayEnd = (room, pid) => { const g = room.gm; return g.by === pid || room.host === pid || !here(room, g.by); };
  const clock = (g, ms, fn) => { clearTimeout(g.t); g.end = ms ? Date.now() + ms : 0; g.ms = ms || 0; if (ms) { g.t = setTimeout(fn, ms); g.t.unref?.(); } };
  const rem = (g) => (g.end ? Math.max(0, g.end - Date.now()) : 0);
  function view(room, pid) { // the state as one person may see it
    const g = room.gm, o = { type: 'gm', a: 'st', q: g.q, k: g.k, ph: g.ph, by: room.peers.has(g.by) ? g.by : null, pl: inGame(room).filter((id) => here(room, id)), ...(g.out.has(pid) ? { out: 1 } : {}), ...(mayEnd(room, pid) ? { me: 1 } : {}), ...(rem(g) ? { rem: rem(g), ms: g.ms } : {}) };
    if (g.k !== 'ttt') Object.assign(o, { lg: g.lg, lv: g.lv });
    if (g.k === 'croc') { Object.assign(o, { dr: g.dr, sc: [...g.sc], rn: g.rn }); if (g.ph === 'over') Object.assign(o, { word: g.word, win: g.win }); else if (g.ph === 'draw' && pid === g.dr) Object.assign(o, { word: g.word, left: g.swaps }); }
    if (g.k === 'word') Object.assign(o, { th: g.th, mask: mask(g), tr: g.tried.join(''), lamps: g.lamps, turn: g.turn, rn: g.rn, last: g.last, ...(g.late ? { late: g.late } : {}), ...(g.ph === 'over' ? { word: g.word, win: g.win } : {}) });
    if (g.k === 'ttt') Object.assign(o, { b: g.b, x: g.x, o: g.o, turn: g.turn, line: g.line, win: g.win, ws: g.ws, free: ['x', 'o'].filter((s) => !here(room, g[s])).join('') });
    return o;
  }
  const show = (room) => { for (const [id, p] of seats(room)) if (!p.gone) send(p.ws, view(room, id)); };
  const mask = (g) => (g.ph === 'over' ? g.word : [...g.word].map((c) => (g.tried.includes(norm(c)) ? c : '_')).join(''));
  function newWord(g) { const all = WORDS[g.lg][g.lv]; let from = all.filter(([w]) => !g.used.has(w) && (g.k !== 'word' || (w.length >= 4 && w.length <= 11))); if (!from.length) { g.used.clear(); from = all.filter(([w]) => g.k !== 'word' || (w.length >= 4 && w.length <= 11)); } const [w, th] = pick(from); g.used.add(w); g.word = w; g.th = th; }
  const nextOf = (room, id) => { const g = room.gm, l = seats(room).filter(([k]) => k !== id && here(room, k)), n = room.peers.get(id)?.n ?? g.ns.get(id) ?? 0; for (const [k, p] of l) g.ns.set(k, p.n); return (l.find(([, p]) => p.n > n) || l[0])?.[0] || (here(room, id) ? id : null); }; // (in the order of the seats, also when the one before has just left)
  // "Крокодил": ready (the person has not seen the word yet) -> draw -> over -> the next person
  function crocReady(room, id) { const g = room.gm; if (!id) { clock(g, 0); g.ph = 'ready'; return show(room); } g.dr = id; g.ph = 'ready'; g.word = ''; g.win = null; g.ink = []; g.pts = 0; clock(g, ++g.idle > inGame(room).length || inGame(room).filter((k) => here(room, k)).length < 2 ? 0 : READY_MS, () => { if (room.gm === g) crocReady(room, nextOf(room, g.dr)); }); show(room); } // (nobody answers at all: the game waits instead of going round for ever)
  function crocOver(room, win) { const g = room.gm; clock(g, 0); g.ph = 'over'; g.win = win; g.idle = 0; if (win) { const add = (id) => g.sc.set(id, (g.sc.get(id) || 0) + 1); if (win !== 'all') add(win); add(g.dr); } show(room); }
  // "Угадай слово": everybody opens the letters of one word in turn; a miss puts out one of seven lamps
  function wordNew(room) { const g = room.gm; newWord(g); g.ph = 'play'; g.tried = []; g.lamps = LAMPS; g.win = null; g.last = g.late = null; g.rn++; g.idle = 0; wordTurn(room, here(room, g.turn) ? g.turn : nextOf(room, g.turn)); }
  function wordTurn(room, id) { const g = room.gm; g.turn = id; const many = inGame(room).filter((k) => here(room, k)).length > 1; clock(g, many && id && g.idle <= inGame(room).length ? TURN_MS : 0, () => { if (room.gm === g) { g.idle++; const n = nextOf(room, g.turn); g.late = n && n !== g.turn ? g.turn : null; /* (whose time has run out: the pages say so, a turn that moves on without a word looked like a fault) */ wordTurn(room, n); } }); show(room); }
  // "Крестики-нолики"
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const tttNew = (g) => { g.b = '.........'; g.line = null; g.win = null; g.ph = 'play'; };

  function open(room, pid, m) {
    const no = (why) => tell(room, pid, { type: 'gm', a: 'no', why });
    if (!on) return no('off'); if (!['croc', 'ttt', 'word'].includes(m.k)) return; if (lesson(room)) return no('lesson'); if (room.gm && !mayEnd(room, pid)) return no('busy'); if (room.wt && m.over !== true) return no('film');
    const live = seats(room).filter(([, p]) => !p.soft); if (live.length < 2) return no(older(room) ? 'old' : 'few'); if (!take(room, 'gmopen', 8, 30000)) return no('fast'); if (room.wt && !film?.endFor(room, pid)) return no('film'); // (a film is never replaced silently, and only by whoever may end it)
    if (room.gm) clearTimeout(room.gm.t);
    const g = room.gm = { k: m.k, q: (room.gmq = (room.gmq || 0) + 1), by: pid, out: new Set(), ns: new Map(live.map(([id, p]) => [id, p.n])), lg: m.lg === 'en' ? 'en' : 'ru', lv: 'emh'.includes(m.lv) && String(m.lv).length === 1 ? m.lv : 'e', used: (room.gmUsed ||= new Set()), ph: 'play', t: null, end: 0, ms: 0, idle: 0, rn: 0 };
    if (g.k === 'croc') { Object.assign(g, { sc: new Map(), ink: [], pts: 0, rn: 1 }); return crocReady(room, pid); }
    if (g.k === 'word') { g.turn = pid; return wordNew(room); }
    tttNew(g); Object.assign(g, { x: pid, o: live.length === 2 ? live.find(([id]) => id !== pid)[0] : null, turn: 'x', first: 'x', ws: [0, 0, 0] }); show(room);
  }
  function end(room, why, by) { const g = room.gm; if (!g) return; clearTimeout(g.t); const l = seats(room); room.gm = null; for (const [, p] of l) if (!p.gone) send(p.ws, { type: 'gm', a: 'off', why, ...(by ? { by } : {}) }); }
  function lost(room, pid) { // somebody has been gone for a while, or has left the game: whatever waited for them goes on
    const g = room.gm; if (!g) return;
    if (g.k === 'croc' && g.dr === pid && g.ph !== 'over') { g.idle = 0; return crocReady(room, nextOf(room, pid)); }
    if (g.k === 'word' && (pid === g.late || pid === g.turn)) g.late = null; // (the turn moves because somebody has gone, not because of a clock)
    if (g.k === 'word' && g.turn === pid && g.ph === 'play') return wordTurn(room, nextOf(room, pid));
    show(room); // (noughts and crosses: the place is free, anybody may take it; view() says which)
  }
  const pt = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x <= W && y >= 0 && y <= H;
  function ink(room, pid, m) { // only the person who draws, only while they draw
    const g = room.gm; if (g.k !== 'croc' || g.ph !== 'draw' || g.dr !== pid) return; const full = () => { if (take(g, 'full', 1, 10000)) tell(room, pid, { type: 'gm', a: 'no', why: 'ink' }); };
    if (m.a === 'db') { if (!Number.isInteger(m.c) || m.c < 0 || m.c >= COLORS || !Array.isArray(m.p) || m.p.length !== 2 || !pt(...m.p)) return; if (g.ink.length >= INK || g.pts >= INK_PTS) return full(); g.ink.push({ c: m.c, p: [...m.p] }); g.pts++; return cast(room, { type: 'gm', a: 'db', c: m.c, p: m.p }, pid); }
    if (m.a === 'dp') { const s = g.ink.at(-1); if (!s || !Array.isArray(m.p) || m.p.length < 2 || m.p.length > 200 || m.p.length % 2) return; for (let i = 0; i < m.p.length; i += 2) if (!pt(m.p[i], m.p[i + 1])) return; if (s.p.length / 2 + m.p.length / 2 > LINE_PTS || g.pts >= INK_PTS) return full(); s.p.push(...m.p); g.pts += m.p.length / 2; return cast(room, { type: 'gm', a: 'dp', p: m.p }, pid); }
    if (m.a === 'du') { const s = g.ink.pop(); if (s) { g.pts -= s.p.length / 2; cast(room, { type: 'gm', a: 'du' }, pid); } return; }
    if (m.a === 'dr') { // the whole sheet as the drawer has it: their connection was gone for a while and what they drew meanwhile never came. In parts (s = the first, e = the last); a line marked [c, points, 1] goes on with the one before
      if (!Array.isArray(m.l) || m.l.length > INK || !take(g, 'dr', 60, 20000)) return; if (m.s) { g.ink = []; g.pts = 0; }
      for (const x of m.l) { if (!Array.isArray(x) || !Number.isInteger(x[0]) || x[0] < 0 || x[0] >= COLORS || !Array.isArray(x[1]) || x[1].length < 2 || x[1].length % 2) return; const p = x[1], n = p.length / 2; for (let i = 0; i < p.length; i += 2) if (!pt(p[i], p[i + 1])) return; if (g.pts + n > INK_PTS) break; const was = x[2] === 1 ? g.ink.at(-1) : null; if (was) { if (was.p.length / 2 + n > LINE_PTS) continue; for (const v of p) was.p.push(v); } else { if (g.ink.length >= INK || n > LINE_PTS) continue; g.ink.push({ c: x[0], p: [...p] }); } g.pts += n; }
      if (m.e) for (const [id, p] of seats(room)) if (id !== pid && !p.gone && !g.out.has(id)) { if (g.ink.length) inkAll(room, p.ws); else send(p.ws, { type: 'gm', a: 'dc' }); } return;
    }
    if (g.ink.length) { g.ink = []; g.pts = 0; cast(room, { type: 'gm', a: 'dc' }, pid); }
  }
  function inkAll(room, ws) { const g = room.gm; if (g?.k !== 'croc') return; let l = [], n = 0; const out = (e) => { send(ws, { type: 'gm', a: 'ds', l, ...(e ? { e: 1 } : {}) }); l = []; n = 0; }; for (const s of g.ink) { l.push([s.c, s.p]); n += s.p.length; if (n > 4000) out(); } out(true); }
  function game(room, pid, m) {
    if (m.a === 'open') return open(room, pid, m); const g = room.gm; if (!g || !knows(room.peers.get(pid)) || (m.q !== undefined && m.q !== g.q)) return; // (a press meant for the game before this one does nothing)
    if (m.a === 'end') { if (mayEnd(room, pid)) end(room, 'end', pid); return; }
    if (m.a === 'join') { if (g.out.delete(pid)) { show(room); inkAll(room, room.peers.get(pid).ws); } return; }
    if (g.out.has(pid)) return;
    if (m.a === 'leave') { g.out.add(pid); if (inGame(room).length < 2) return end(room, 'few', pid); return lost(room, pid); }
    if (['db', 'dp', 'du', 'dc', 'dr'].includes(m.a)) return ink(room, pid, m);
    if (g.k === 'croc') {
      const mine = g.dr === pid;
      if (m.a === 'show' && mine && g.ph === 'ready') { newWord(g); g.ph = 'draw'; g.idle = 0; g.swaps = 3; g.ink = []; g.pts = 0; clock(g, DRAW_MS, () => { if (room.gm === g && g.ph === 'draw') crocOver(room, null); }); return show(room); }
      if (m.a === 'pass' && g.ph === 'ready' && (m.dr === undefined || m.dr === g.dr) && take(g, 'pass', 6, 6000)) { if (mine) g.idle = 0; return crocReady(room, nextOf(room, g.dr)); } // (anybody may pass the turn on: the one whose turn it is may have walked away)
      if (m.a === 'word' && mine && g.ph === 'draw' && g.swaps > 0) { g.swaps--; newWord(g); g.ink = []; g.pts = 0; cast(room, { type: 'gm', a: 'dc' }); return show(room); }
      if (m.a === 'hit' && mine && g.ph === 'draw') { const others = inGame(room).filter((id) => id !== pid); if (m.who !== 'all' && !others.includes(m.who)) return; return crocOver(room, m.who); }
      if (m.a === 'give' && mine && g.ph === 'draw') return crocOver(room, null);
      if (m.a === 'next' && g.ph === 'over') { g.rn++; return crocReady(room, nextOf(room, g.dr)); }
      if (m.a === 'gs' && !mine && g.ph === 'draw') { const t = [...cleanLine(m.t)].slice(0, 40).join('').trim(); if (!t || !take(room.peers.get(pid), 'gmgs', 8, 8000)) return; if (saysWord(t, g.word)) return crocOver(room, pid); return cast(room, { type: 'gm', a: 'gs', from: pid, t }); }
      return;
    }
    if (g.k === 'word') {
      if (m.a === 'next' && g.ph === 'over') { g.turn = nextOf(room, g.turn); return wordNew(room); }
      if (m.a !== 'l' || g.ph !== 'play' || g.turn !== pid) return; const c = norm(m.c); if (!(g.lg === 'ru' ? /^[а-я]$/ : /^[a-z]$/).test(c) || g.tried.includes(c)) return;
      g.tried.push(c); g.idle = 0; g.late = null; const hit = norm(g.word).includes(c); if (!hit) g.lamps--; g.last = [c, hit ? 1 : 0, pid]; const all = [...norm(g.word)].every((x) => g.tried.includes(x));
      if (all || g.lamps <= 0) { clock(g, 0); g.ph = 'over'; g.win = all; return show(room); } return wordTurn(room, nextOf(room, pid));
    }
    const side = g.x === pid ? 'x' : g.o === pid ? 'o' : '';
    if (m.a === 'sit') { // a free place (or one whose owner has dropped out); after a game: the place of the one who lost
      if (side) return; const s = m.s === 'x' || m.s === 'o' ? m.s : null, free = (k) => !here(room, g[k]), loser = g.ph === 'over' ? (g.win === 'x' ? 'o' : g.win === 'o' ? 'x' : 'o') : null; const at = s && (free(s) || s === loser) ? s : !s ? ['x', 'o'].find(free) || loser : null; if (!at) return;
      g[at] = pid; g.ws = [0, 0, 0]; if (g.ph === 'over') tttAgain(g); return show(room);
    }
    if (m.a === 'up') { if (!side) return; g[side] = null; g.ws = [0, 0, 0]; return show(room); }
    if (m.a === 'next' && g.ph === 'over' && (side || !here(room, g.x) || !here(room, g.o))) { tttAgain(g); return show(room); }
    if (m.a === 'mv' && g.ph === 'play' && side && side === g.turn && here(room, g.x) && here(room, g.o) && Number.isInteger(m.i) && m.i >= 0 && m.i < 9 && g.b[m.i] === '.') {
      g.b = g.b.slice(0, m.i) + side + g.b.slice(m.i + 1); g.turn = side === 'x' ? 'o' : 'x'; const line = LINES.find((l) => l.every((i) => g.b[i] === side));
      if (line) { g.line = line; g.win = side; g.ph = 'over'; g.ws[side === 'x' ? 0 : 1]++; } else if (!g.b.includes('.')) { g.win = 'd'; g.ph = 'over'; g.ws[2]++; } show(room);
    }
  }
  const tttAgain = (g) => { tttNew(g); g.first = g.first === 'x' ? 'o' : 'x'; g.turn = g.first; };
  // The chat is one of the ways to guess, and the one way the word could slip out: a message of the person who draws that says the word is held back (their page is told), somebody else's ends the round BEFORE it is passed on.
  function chat(room, pid, text) { const g = room.gm; if (g?.k !== 'croc' || g.ph !== 'draw' || !saysWord(text, g.word)) return true; if (pid === g.dr) { tell(room, pid, { type: 'gm', a: 'no', why: 'word' }); return false; } if (!g.out.has(pid) && knows(room.peers.get(pid))) crocOver(room, pid); else crocOver(room, 'all'); return true; }

  // ---------------- the group photo ----------------
  const askOut = (room) => { const h = room.ph; for (const id of h.ids) tell(room, id, { type: 'gp', a: 'ask', q: h.q, by: h.by, ids: h.ids.filter((k) => room.peers.has(k)), no: [...h.no], ok: [...h.ok], old: h.old, rem: Math.max(0, h.end - Date.now()), ms: ASK_MS }); };
  const photoEnd = (room, why) => { const h = room.ph; if (!h) return; clearTimeout(h.t); room.ph = null; if (why) for (const id of h.ids) tell(room, id, { type: 'gp', a: 'off', q: h.q, why }); };
  function shotIn(room, ms) { const h = room.ph; clearTimeout(h.t); h.end = Date.now() + ms; h.t = setTimeout(() => { if (room.ph === h) shoot(room); }, ms); h.t.unref?.(); }
  function shoot(room) { const h = room.ph, ids = h.ids.filter((id) => { const p = room.peers.get(id); return p && !p.away && !h.no.has(id); }); if (ids.length < 2) return photoEnd(room, 'none'); h.st = 'take'; h.at = Date.now(); h.in = ids; h.got = new Map(); for (const id of h.ids) tell(room, id, { type: 'gp', a: 'go', q: h.q, in: ids }); h.t = setTimeout(() => { if (room.ph === h) room.ph = null; }, TAKE_MS); h.t.unref?.(); }
  function photo(room, pid, m) {
    const h = room.ph;
    if (m.a === 'start') {
      const no = (why) => tell(room, pid, { type: 'gp', a: 'off', q: 0, why }); if (!on) return no('off'); if (h?.st === 'ask') return askOut(room); if (h && Date.now() - h.at < 8800) return no('busy'); if (lesson(room)) return no('lesson'); // (the pages wait nine seconds for a still that does not come: after that a new photo may be called)
      const l = seats(room).filter(([, p]) => !p.gone); if (l.length < 2 || !knows(room.peers.get(pid))) return no(older(room) ? 'old' : 'few'); if (!take(room, 'gp', 4, 60000)) return no('fast'); photoEnd(room);
      room.ph = { q: (room.gpq = (room.gpq || 0) + 1), by: pid, st: 'ask', ids: l.map(([id]) => id), old: [...room.peers].filter(([, p]) => !knows(p)).map(([id]) => id), no: new Set(), ok: new Set([pid]), t: null, end: 0 }; shotIn(room, ASK_MS); return askOut(room);
    }
    if (!h || m.q !== h.q || !h.ids.includes(pid)) return;
    if (h.st === 'ask') {
      if (m.a === 'stop' && h.by === pid) return photoEnd(room, 'stop');
      if (m.a !== 'no' && m.a !== 'yes' && m.a !== 'ok') return; if (!take(room.peers.get(pid), 'gpa', 10, 5000) && m.a !== 'no') return; // (a "no" is always heard)
      if (m.a === 'no') { h.no.add(pid); h.ok.delete(pid); } else { h.no.delete(pid); if (m.a === 'ok') h.ok.add(pid); }
      const live = h.ids.filter((id) => room.peers.has(id)), yes = live.filter((id) => !h.no.has(id)); if (yes.length < 2) return photoEnd(room, 'none');
      if (m.a !== 'yes' && yes.every((id) => h.ok.has(id)) && h.end - Date.now() > COUNT_MS + 300) shotIn(room, COUNT_MS); return askOut(room); // everybody is ready: 3-2-1 at once
    }
    if (!h.in.includes(pid)) return; const to = (o) => { for (const id of h.ids) if (id !== pid) { const p = room.peers.get(id); if (p && !p.gone && !(p.ws?.bufferedAmount > 4e6)) send(p.ws, o); } };
    const all = () => { if (h.in.every((id) => h.got.get(id) === -1)) photoEnd(room); }; // (everybody's still has been passed on: the next photo may be called)
    if (m.a === 'no') { h.in = h.in.filter((id) => id !== pid); h.got.delete(pid); if (h.in.length < 2) return photoEnd(room, 'none'); to({ type: 'gp', a: 'x', q: h.q, from: pid }); return all(); } // ("Без меня" was pressed while "now" was on its way: a no is a no)
    if (m.a === 'e') { if (h.got.has(pid)) return; h.got.set(pid, -1); to({ type: 'gp', a: 'e', q: h.q, from: pid }); return all(); }
    if (m.a === 'f') { const i = h.got.get(pid) ?? 0; if (i < 0 || m.i !== i || !Number.isInteger(m.n) || m.n < 1 || m.n > PIECES || i >= m.n || typeof m.d !== 'string' || !m.d || m.d.length > PIECE || !/^[A-Za-z0-9+/]+={0,2}$/.test(m.d)) return; h.got.set(pid, i + 1); to({ type: 'gp', a: 'f', q: h.q, from: pid, i, n: m.n, d: m.d }); if (i + 1 === m.n) { h.got.set(pid, -1); all(); } } // in order, each once: the pieces are passed on and forgotten
  }

  return {
    on, chat, game, photo,
    endFor(room, pid) { if (!room.gm) return true; if (!mayEnd(room, pid)) return false; end(room, 'film', pid); return true; }, // a film takes the place of the game
    lessonStarts: (room) => { end(room, 'lesson'); if (room.ph?.st === 'ask') photoEnd(room, 'lesson'); },
    sync(room, ws, pid, resumed) { if (!knows(room.peers.get(pid))) return; if (room.gm) { show(room); inkAll(room, ws); } else if (resumed) send(ws, { type: 'gm', a: 'off', snap: 1 }); const h = room.ph; if (h?.st === 'ask' && h.ids.includes(pid)) askOut(room); else if (h?.st === 'take' && h.in.includes(pid) && !h.got.has(pid)) send(ws, { type: 'gp', a: 'go', q: h.q, in: h.in }); else if (resumed) send(ws, { type: 'gp', a: 'off', q: 0, snap: 1 }); }, // a late joiner, a reconnect: the state as it is now
    soft: (room, pid) => lost(room, pid),
    gone(room, pid) { const g = room.gm, h = room.ph; if (h?.st === 'ask' && h.ids.includes(pid)) { h.no.delete(pid); h.ok.delete(pid); h.ids = h.ids.filter((k) => k !== pid); if (h.by === pid || h.ids.filter((k) => !h.no.has(k)).length < 2) photoEnd(room, 'none'); else askOut(room); } if (!g) return; g.out.delete(pid); if (!inGame(room).length) return end(room, 'few'); lost(room, pid); },
    drop(room) { clearTimeout(room.gm?.t); clearTimeout(room.ph?.t); room.gm = room.ph = null; },
  };
}
