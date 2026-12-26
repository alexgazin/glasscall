// "Обновить" on the note that the page did not load completely (see #noapp in index.html): what stands after "#" in the address stays (an invitation, a call that moves here); a plain link to this page would drop it
document.querySelector('#noapp a')?.addEventListener('click', (e) => { e.preventDefault(); location.reload(); });
// Somebody with people of their own, or a page opened to answer a call: what the page asks for next is fetched together with it (the addresses match the imports in app.js and calls.js).
try {
  if (localStorage.getItem('gc-people') || /[#&](ring|back)=/.test(location.hash)) for (const f of ['calls.js', 'names.js', 'home.js', 'calls.css']) {
    const l = document.createElement('link'), css = f.endsWith('.css'); l.rel = css ? 'preload' : 'modulepreload'; if (css) l.as = 'style'; l.href = '/' + f + '?v=1'; document.head.append(l);
  }
} catch {}
