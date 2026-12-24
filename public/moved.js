// The site has a new address (server: SITE_URL, OLD_HOST). What a browser stores belongs to one address, so somebody who opens the old one would find an empty list of people on the new one.
// Every page of the old address (the home page, the link of a call, an invitation) therefore hands everything it has stored to the same page of the new one: the text lies on our server for a minute under a random number and is given out once.
// Only the app on the Home Screen stays where it is (it cannot change its address): both addresses lead to the same server.
const SKIP = /^gc-(kept|a2hs|from|pgout|amb|pushid|sent)$/, PERSON = ['gc-callkey', 'gc-people', 'gc-push', 'gc-synced', 'gc-callnames']; // (a2hs: the app of the new address is offered anew)
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const json = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };

export function stored() { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(gc-|glass\.)/.test(k) && !SKIP.test(k)) o[k] = localStorage.getItem(k); } } catch {} return o; }

const kept = async () => { // (Safari empties what a page has stored after a week without a visit; the keys lie in a cookie of the server's too, see KEEP in app.js)
  const r = await fetch('/api/keep', { cache: 'no-store', signal: AbortSignal.timeout?.(2500) }).then((x) => (x.ok ? x.text() : '')).catch(() => ''); let o = null; try { o = r && JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch {} if (!o) return {};
  const rooms = Array.isArray(o.r) ? o.r.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && typeof x[2] === 'string').map(([c, k, n, e, at]) => ({ c, k, n, e, at })) : []; return { ...(o.n ? { 'gc-name': String(o.n) } : {}), ...(o.k ? { 'gc-callkey': String(o.k) } : {}), ...(rooms.length ? { 'gc-rooms': JSON.stringify(rooms) } : {}) };
};

// the old address, before the page starts: true = it is on its way to the new one
export async function go(site) {
  let o = stored(), n = ''; if (!o['gc-callkey'] && !o['gc-rooms'] && !o['gc-name']) o = { ...o, ...await kept() };
  if (get('gc-sent')) { delete o['gc-photos']; delete o['gc-facev']; } // (they are heavy, and there already)
  if (o['gc-callkey'] || o['gc-rooms'] || o['gc-name']) {
    const send = (x) => fetch('/api/moved', { method: 'POST', headers: { 'x-moved': '1' }, body: JSON.stringify(x), signal: AbortSignal.timeout?.(6000) }).catch(() => null);
    let r = await send(o); if (r?.status === 413) { delete o['gc-photos']; delete o['gc-facev']; r = await send(o); } // (too many photos: those that people chose for themselves come from the server again)
    if (!r?.ok) return false; n = (await r.text().catch(() => '')).trim(); if (!/^[\w-]{22}$/.test(n)) return false; /* (nothing is lost: the old address goes on working and asks again next time) */ put('gc-sent', '1');
  }
  const m = document.createElement('meta'); m.name = 'referrer'; m.content = 'origin'; document.head.append(m); // the new address takes the things only from the old one: a link made by a stranger must not put their list of people here
  location.replace(site + location.pathname + location.search + (n ? '#from=' + n + location.hash.replace('#', '&') : location.hash)); return true; // (what stood after # comes along: the code of an invitation)
}

// the new address: puts away what has come. Whatever is here already wins; resolves to true when the page may start as usual, false when it goes back to the old address
export async function take(n, old, hash) {
  history.replaceState({}, '', location.pathname + location.search + hash); const seen = get('gc-from');
  const back = () => { if (seen) return true; location.replace(old + location.pathname + (location.search ? location.search + '&' : '?') + 'stay=1' + hash); return false; }; if (document.referrer !== old + '/') return back();
  const r = await fetch('/api/moved', { headers: { 'x-moved': n }, cache: 'no-store', signal: AbortSignal.timeout?.(8000) }).catch(() => null), o = r?.ok ? await r.json().catch(() => null) : null; if (!o || typeof o !== 'object') return back();
  const mine = get('gc-callkey'), theirs = /^[0-9a-f]{64}$/.test(o['gc-callkey'] || '') ? o['gc-callkey'] : '', note = theirs.slice(0, 12), known = !theirs || (seen || '').includes(note); if (seen && known) return true;
  if (!put('gc-from', seen || String(Date.now()))) return back(); // (seen: the things are here already, only the people of the old address are new: they were added there after the move, or could not be joined the last time)
  if (!seen) {
    const list = (k) => { const a = json(get(k), []), b = json(o[k], []); if (Array.isArray(a) && Array.isArray(b) && b.length) put(k, JSON.stringify([...a, ...b.filter((x) => x && !a.some((y) => y?.c === x.c))])); };
    list('gc-rooms'); { const a = json(get('gc-photos'), {}), b = json(o['gc-photos'], {}); if (b && typeof b === 'object' && Object.keys(b).length) put('gc-photos', JSON.stringify({ ...b, ...a })); }
    for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && /^(gc-|glass\.)/.test(k) && !SKIP.test(k) && !['gc-rooms', 'gc-photos', ...PERSON].includes(k) && !get(k)) put(k, v);
  }
  let done = !known; if (theirs && mine !== theirs) {
    const api = (key, x) => fetch('/api/calls', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-call-key': key }, body: JSON.stringify(x), signal: AbortSignal.timeout?.(8000) }).then((y) => y.json()).catch(() => ({ e: 'net' }));
    let had = json(o['gc-people'], {})?.f?.length; if (mine && had === undefined) { const w = await api(theirs, { a: 'me' }); had = w.f?.length; if (w.f) o['gc-people'] = JSON.stringify(w); else if (w.e === 'net') done = false; } // (Safari had emptied the old address: only the key was left)
    if (mine && had) { // people were added on both addresses: the person of the old one takes the friends of this one over, and this browser goes on with that key (one device, one notification)
      const c = (await api(theirs, { a: 'invite', k: 'd' })).c, j = c && (await api(mine, { a: 'accept', c, mv: 1 })).st, d = j?.d.find((y) => y.me); done = !!d; if (done) { put('gc-callkey', theirs); /* (first: another open tab must not find its key gone and empty the list) */ const z = await api(theirs, { a: 'dev', i: d.i }), s = z.me ? z : j; o['gc-people'] = JSON.stringify({ me: s.me, f: s.f, sub: s.sub, d: s.d, b: s.b }); if (get('gc-push') === '1') o['gc-push'] = '1'; }
    }
    if (done && (!mine || o['gc-people'] && json(o['gc-people'], {})?.f?.length)) { for (const k of PERSON) if (typeof o[k] === 'string') put(k, o[k]); if (o['gc-name']) put('gc-name', o['gc-name']); }
  }
  if (done) put('gc-from', get('gc-from') + ' ' + note); location.reload(); return false;
}
