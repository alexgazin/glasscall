// "Смотрим вместе" ('wt' messages): one video for a call, the same second at everybody. The server knows only WHICH video (a YouTube id or an https address, checked by public/film-link.js), whether it runs and from where; it never fetches it, never logs it,
// and the pictures and the sound go from the site of the video straight to each page. In memory with the room (room.wt); a call without a film costs nothing.
// Everybody is asked first: a page loads nothing from the other site before its own person has said yes (ans = 'ok').
//
// to a page:   st = the state (pos is the second of the film at the server's time `at`), c = the server's clock, off = no film (why), no = refused (why)
// from a page: open yes no end | play pause seek (pos) | buf (its player has run dry / runs again) | bad (it cannot play this) | fin (the last second) | c
import { okFilm, hostOf, POS_MAX } from './public/film-link.js';
const HOLD_MS = Number(process.env.FILM_HOLD_MS) || 12000, SKIP_MS = 60000, BAD = ['net', 'embed', 'gone', 'play'];

export function createWatch({ send, take, V, game }) { // V: the protocol level of a page that knows this; game: { on(room), end(room, pid) -> was it theirs to end }
  const on = !/^(0|off|false|no)$/i.test(String(process.env.FILM ?? '1').trim());
  const knows = (p) => p && p.v >= V, seats = (room) => [...room.peers].filter(([, p]) => knows(p)).sort((a, b) => a[1].n - b[1].n), lesson = (room) => !!room.an || [...room.peers.values()].some((p) => p.state?.sharing);
  const tell = (room, pid, m) => send(room.peers.get(pid)?.ws, m), sec = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= POS_MAX ? Math.round(v * 1000) / 1000 : null);
  const posOf = (w) => Math.min(POS_MAX, w.on && !w.hold.size ? w.pos + (Date.now() - w.at) / 1000 : w.pos), stamp = (w, pos = posOf(w)) => { w.pos = pos; w.at = Date.now(); };
  const inside = (room, id) => { const a = room.wt.ans.get(id); return a === 'ok' || a === 'bad'; }, watchers = (room) => [...room.peers.keys()].filter((id) => inside(room, id));
  const mayEnd = (room, pid) => { const w = room.wt, p = room.peers.get(w.by); return w.by === pid || room.host === pid || !p || !!p.soft || !inside(room, w.by); };
  function view(room, pid) {
    const w = room.wt, of = (v) => seats(room).filter(([id, p]) => !p.soft && (w.ans.get(id) || 'ask') === v).map(([id]) => id);
    return { type: 'wt', a: 'st', q: w.q, k: w.k, v: w.v, by: room.peers.has(w.by) ? w.by : null, n: w.n, on: w.on, pos: Math.round(posOf(w) * 1000) / 1000, at: Date.now(), ans: w.ans.get(pid) || 'ask', in: of('ok'), ask: of('ask'), bad: of('bad'), hold: [...w.hold], ...(w.fin ? { fin: 1 } : {}), ...(w.who ? { who: w.who, what: w.what } : {}), ...(mayEnd(room, pid) ? { me: 1 } : {}) };
  }
  const show = (room) => { room.wt.n++; for (const [id, p] of seats(room)) if (!p.gone) send(p.ws, view(room, id)); };
  function end(room, why, by) { const w = room.wt; if (!w) return; clearTimeout(w.t); room.wt = null; for (const [, p] of seats(room)) if (!p.gone) send(p.ws, { type: 'wt', a: 'off', why, ...(by ? { by } : {}) }); }
  function release(room, pid) { const w = room.wt; if (!w.hold.has(pid)) return false; if (w.hold.size === 1) { w.hold.clear(); w.at = Date.now(); clearTimeout(w.t); } else w.hold.delete(pid); return true; } // the last one waited for: the film goes on from where it stood
  function skipAll(room) { const w = room.wt; if (!w.hold.size) return; for (const id of w.hold) w.skip.set(id, Date.now() + SKIP_MS); w.hold.clear(); w.at = Date.now(); clearTimeout(w.t); } // nobody waits any longer: whoever is still loading catches up later, and is not waited for again for a minute
  function open(room, pid, m) {
    const no = (why) => tell(room, pid, { type: 'wt', a: 'no', why }), me = room.peers.get(pid), w = room.wt; if (!on) return no('off'); if (!knows(me)) return; if (!okFilm(m.k, m.v)) return no('link'); if (lesson(room)) return no('lesson');
    if (w && !mayEnd(room, pid) && !(w.fin && inside(room, pid))) return no('busy'); if (!w && seats(room).filter(([, p]) => !p.soft).length < 2) return no([...room.peers.values()].some((p) => !p.gone && !knows(p)) ? 'old' : 'few'); if (!take(room, 'wtopen', 6, 30000)) return no('fast');
    if (game?.on(room)) { if (m.over !== true) return no('game'); if (!game.end(room, pid)) return no('busy'); } // a game is never replaced silently, and only by whoever may end it
    const same = w && w.k === m.k && (m.k === 'yt' || hostOf(w.v) === hostOf(m.v)), ans = new Map(same ? [...w.ans].map(([id, a]) => [id, a === 'bad' ? 'ok' : a]) : []); ans.set(pid, 'ok'); if (w) clearTimeout(w.t); // the next video of the same site: whoever has said yes to that site is not asked again
    const s = sec(m.s) ?? 0; room.wt = { q: (room.wtq = (room.wtq || 0) + 1), k: m.k, v: m.v, by: pid, n: 0, on: false, pos: s, at: Date.now(), fin: false, who: null, what: '', ans, hold: new Set(), skip: new Map(), t: null }; show(room);
  }
  function left(room, pid) { release(room, pid); if (!watchers(room).length) return end(room, 'few', pid); show(room); }
  function film(room, pid, m) {
    if (m.a === 'c') { if (knows(room.peers.get(pid))) tell(room, pid, { type: 'wt', a: 'c', c: typeof m.c === 'number' ? m.c : 0, s: Date.now() }); return; }
    if (m.a === 'open') return open(room, pid, m); const w = room.wt, me = room.peers.get(pid); if (!w || !knows(me) || m.q !== w.q) return; // (a press meant for the film before this one does nothing)
    if (m.a === 'end') { if (mayEnd(room, pid)) end(room, 'end', pid); return; }
    if (m.a === 'yes') { if (w.ans.get(pid) !== 'ok') { w.ans.set(pid, 'ok'); show(room); } return; }
    if (m.a === 'no') { if (w.ans.get(pid) === 'no') return; const was = inside(room, pid); w.ans.set(pid, 'no'); return was ? left(room, pid) : show(room); }
    if (!inside(room, pid)) return;
    if (m.a === 'bad') { if (w.ans.get(pid) === 'ok' && BAD.includes(m.why)) { w.ans.set(pid, 'bad'); release(room, pid); show(room); } return; }
    if (m.a === 'play' || m.a === 'pause' || m.a === 'seek') { // anybody who watches holds the remote; it is said who pressed
      const p = sec(m.pos); if ((m.a === 'seek' && p === null) || !take(me, 'wtc', 12, 6000)) return tell(room, pid, view(room, pid));
      if (m.a === 'play') { if (w.on && !w.hold.size) return tell(room, pid, view(room, pid)); skipAll(room); stamp(w, w.fin ? 0 : undefined); w.on = true; w.fin = false; }
      else if (m.a === 'pause') { if (!w.on) return tell(room, pid, view(room, pid)); const now = posOf(w); stamp(w, p !== null && Math.abs(p - now) < 5 ? p : now); w.on = false; w.hold.clear(); clearTimeout(w.t); } // (the picture stops where the person who pressed saw it)
      else { stamp(w, p); w.fin = false; } w.who = pid; w.what = m.a; return show(room);
    }
    if (m.a === 'buf') { // somebody's player has run dry: the others wait for a moment, not for ever
      if (!m.on) { if (release(room, pid)) show(room); return; } if (!w.on || w.hold.has(pid) || w.skip.get(pid) > Date.now() || watchers(room).length < 2) return;
      if (!take(me, 'wtb', 3, 60000)) { w.skip.set(pid, Date.now() + SKIP_MS); return; } stamp(w); w.hold.add(pid); if (w.hold.size === 1) { w.t = setTimeout(() => { if (room.wt === w) { skipAll(room); show(room); } }, HOLD_MS); w.t.unref?.(); } return show(room);
    }
    if (m.a === 'fin') { const p = sec(m.pos); if (!w.on || p === null || Math.abs(p - posOf(w)) > 15) return; stamp(w, p); w.on = false; w.fin = true; w.hold.clear(); clearTimeout(w.t); w.who = null; show(room); }
  }
  return {
    on, film, endFor(room, pid) { if (!room.wt) return true; if (!mayEnd(room, pid)) return false; end(room, 'game', pid); return true; },
    lessonStarts: (room) => end(room, 'lesson'),
    sync(room, ws, pid, resumed) { if (!knows(room.peers.get(pid))) return; if (!room.wt) { if (resumed) send(ws, { type: 'wt', a: 'off', snap: 1 }); return; } if (!resumed) { room.wt.ans.delete(pid); release(room, pid); } show(room); }, // somebody new (or a page that was reloaded) is asked; a reconnect goes on
    soft(room, pid) { if (room.wt) { release(room, pid); show(room); } },
    gone(room, pid) { const w = room.wt; if (!w) return; const was = inside(room, pid); release(room, pid); w.ans.delete(pid); w.skip.delete(pid); if (w.who === pid) w.who = null; if (was && !watchers(room).length) return end(room, 'few', pid); show(room); },
    drop(room) { clearTimeout(room.wt?.t); room.wt = null; },
  };
}
