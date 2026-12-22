// The service worker of Glass does two things and nothing else: it shows a call that arrives while Glass is closed, and it shows "no internet" when a page of the site cannot be opened.
// It keeps NO copy of the site (no Cache Storage at all): every page and script comes from the network exactly as without it. SW=0 on the server replaces this file with one that removes itself.
const RU = (self.navigator.language || 'ru').toLowerCase().startsWith('ru');
const W = {
  ru: { ring: (n) => `${n} звонит`, ringB: 'Нажмите, чтобы ответить', missed: (n) => `Пропущенный звонок: ${n}`, missedB: (t) => `В ${t}. Нажмите, чтобы перезвонить`, answered: 'Вы ответили на другом устройстве', declined: 'Звонок отклонён', yes: 'Ответить', no: 'Отклонить', back: 'Перезвонить', some: 'Glass', someB: 'Откройте, чтобы посмотреть' },
  en: { ring: (n) => `${n} is calling`, ringB: 'Tap to answer', missed: (n) => `Missed call: ${n}`, missedB: (t) => `At ${t}. Tap to call back`, answered: 'You answered on another device', declined: 'Call declined', yes: 'Answer', no: 'Decline', back: 'Call back', some: 'Glass', someB: 'Open to have a look' },
};

self.addEventListener('install', (e) => {
  self.skipWaiting();
  try { e.addRoutes?.({ condition: { not: { requestMode: 'navigate' } }, source: 'network' })?.catch?.(() => {}); } catch { /* an older browser: the handler below lets everything through anyway */ } // scripts, pictures, films, the API: the browser does not even wake this file
});
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([self.clients.claim(), self.registration.navigationPreload?.enable().catch(() => {})]))); // the page is asked for while the worker is still waking up: no delay on a cold start

self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.mode !== 'navigate' || r.method !== 'GET' || r.destination !== 'document') return; // not a page being opened (a film in its frame, a download, a script): not ours
  const u = new URL(r.url); if (u.origin !== location.origin || !(u.pathname === '/' || u.pathname === '/add' || u.pathname.startsWith('/r/'))) return;
  e.respondWith((async () => { try { return (await e.preloadResponse) || (await fetch(r)); } catch { return offline(); } })());
});
function offline() {
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0c0906"><title>Glass</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:#0c0906;color:#f1ebde;font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom))}h1{font:400 32px/1.15 Georgia,"Times New Roman",serif;margin:0 0 12px}p{margin:0 auto 28px;color:#cac3b9;max-width:32ch}button{min-height:56px;padding:0 32px;border:0;border-radius:999px;background:#f1ebde;color:#0c0906;font-family:inherit;font-size:17px;font-weight:600;cursor:pointer}button:focus-visible{outline:3px solid #e4c78a;outline-offset:3px}</style>
<main><h1 id="h">Нет интернета</h1><p id="p">Glass откроется, как только связь вернётся. Проверьте Wi‑Fi или мобильную сеть.</p><button id="b" type="button">Попробовать снова</button></main>
<script>var l;try{l=localStorage.getItem('gc-lang')}catch(e){}if(l?l!=='ru':!/^ru/i.test(navigator.language||'ru')){document.documentElement.lang='en';h.textContent='No internet';p.textContent='Glass opens as soon as the connection is back. Check Wi-Fi or mobile data.';b.textContent='Try again'}
var go=function(){location.reload()};b.onclick=go;addEventListener('online',go);</script></html>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" } });
}

// ---- a tiny store shared with the page (public/calls.js): the language, the missed calls of this device, rings that are over
const db = () => new Promise((ok, no) => { const q = indexedDB.open('glass-calls', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function kv(fn, mode = 'readwrite') { const d = await db(); try { return await new Promise((ok, no) => { const tx = d.transaction('kv', mode), out = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(out?.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); } }

self.addEventListener('push', (e) => e.waitUntil((async () => {
  let m = null; try { m = e.data.json(); } catch { /* not ours */ }
  const lang = await kv((s) => s.get('lang'), 'readonly').catch(() => null), w = W[lang === 'en' || lang === 'ru' ? lang : RU ? 'ru' : 'en'], base = { icon: '/icon-192.png?v=2', badge: '/badge-96.png', lang: w === W.ru ? 'ru' : 'en' };
  if (!m || !/^[0-9a-f]{32}$/.test(m.i || '')) return self.registration.showNotification(w.some, { ...base, body: w.someB, tag: 'glass' }); // (every push must show something: iPhone takes the right away otherwise)
  const n = `${String(m.n || 'Glass').slice(0, 40)}`, who = `${m.e ? m.e + ' ' : ''}${n}`, tag = 'call-' + m.f, data = { k: m.k, i: m.i, f: m.f };
  let k = m.k; if (k === 'ring' && (await kv((s) => s.get('over'), 'readonly').catch(() => null)) === m.i) k = 'missed'; // the news that it is over came first
  if (k === 'ring') await self.registration.showNotification(w.ring(who), { ...base, body: w.ringB, tag, data, renotify: !m.q, silent: !!m.q, requireInteraction: !m.q, ...(m.q ? {} : { vibrate: [400, 200, 400, 1200, 400, 200, 400] }), actions: [{ action: 'yes', title: w.yes }, { action: 'no', title: w.no }] });
  else if (k === 'missed') {
    let count = 0; try { await kv((s) => s.put(m.i, 'over')); const list = (await kv((s) => s.get('missed'), 'readonly')) || []; if (!list.some((x) => x.i === m.i)) list.push({ i: m.i, f: m.f, n, e: m.e, at: m.at }); await kv((s) => s.put(list.slice(-50), 'missed')); count = list.filter((x) => !x.seen).length; } catch {}
    try { await self.navigator.setAppBadge?.(count || 1); } catch {}
    let at = ''; try { at = new Date(m.at).toLocaleTimeString(w === W.ru ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); } catch {}
    await self.registration.showNotification(w.missed(who), { ...base, body: w.missedB(at), tag, data: { ...data, k: 'missed' }, silent: true, actions: [{ action: 'back', title: w.back }] });
  } else { await kv((s) => s.put(m.i, 'over')).catch(() => {}); await self.registration.showNotification(who, { ...base, body: k === 'answered' ? w.answered : w.declined, tag, data: { ...data, k: 'over' }, silent: true }); }
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ glass: 'push', k, i: m.i });
})()));

self.addEventListener('notificationclick', (e) => {
  const d = e.notification.data || {}; e.notification.close();
  if (e.action === 'no') return e.waitUntil(fetch('/api/calls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 'no', i: d.i }) }).catch(() => {}));
  const hash = d.k === 'ring' ? '#ring=' + d.i : d.k === 'missed' ? `#back=${d.f}.${d.i}` : '';
  e.waitUntil((async () => { // a window of Glass that is open comes forward; otherwise one is opened
    const all = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => !/\/film\.html/.test(c.url)), c = all.find((x) => x.focused) || all.find((x) => x.visibilityState === 'visible') || all[0];
    if (c) { c.postMessage({ glass: 'open', hash }); try { await c.focus(); return; } catch { /* the browser did not allow it: open a window */ } }
    await self.clients.openWindow('/' + hash);
  })());
});
self.addEventListener('pushsubscriptionchange', (e) => e.waitUntil((async () => { // the browser renewed the push address: the old one proves who we are
  const old = e.oldSubscription, sub = e.newSubscription || (old && await self.registration.pushManager.subscribe(old.options)); if (!old || !sub) return; // (otherwise the page puts it right when it is opened)
  await fetch('/api/calls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 'resub', old: old.endpoint, sub: sub.toJSON() }) });
})().catch(() => {})));
