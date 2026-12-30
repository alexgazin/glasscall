// Glass — the mini window (Chrome and Edge on a computer): a small window that stays above every other program, with the faces of the others, a small one of yourself, the microphone, the camera, the way back to the call and "leave". Loaded when the row "Картинка в картинке" of More is pressed.
// The window belongs to the page of the call (Document Picture-in-Picture): it is filled from here, its pictures are second views of the same tracks (nothing is taken out of the call), and it goes with the call. The page opens it, only ever from that press: see togglePip in app.js.
import { letterMed } from '/art.js?v=1';
export const STR = {
  ru: { mwT: 'Glass, звонок', mwBack: 'Вернуться к~звонку', mwAlone: 'Пока здесь только~вы', mwMore: 'и~ещё {n}', mwFaces: 'Участники', mwOpen: 'Маленькое окно открыто поверх других программ.', mwKeys: 'Управление звонком', mwSpeaks: 'говорит' },
  en: { mwT: 'Glass, call', mwBack: 'Back to the call', mwAlone: 'Only you here so far', mwMore: '{n} more', mwFaces: 'People', mwOpen: 'The small window stays above other programs.', mwKeys: 'Call controls', mwSpeaks: 'speaking' },
};
const MAX = 9;
export function createMini(x) { // x: what the page lends, see togglePip in app.js
  const { t, esc, svg } = x; let w = null, d = null, tick = 0; const cells = new Map();
  function open(win) {
    close(); w = win; d = win.document; d.documentElement.lang = x.lang(); d.title = t('mwT').replace(/\u00a0/g, ' '); d.documentElement.className = 'mw'; for (const href of [x.css(), new URL('/miniwin.css?v=1', location.href).href]) { const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = href; d.head.appendChild(l); } // (the same tokens and fonts as the call; a colour or a font changed there is changed here)
    d.body.appendChild(d.importNode(document.querySelector('svg.sprite'), true)); d.body.insertAdjacentHTML('beforeend', `<main class="mw-main"><h1 class="sr-only"></h1><div class="mw-faces" role="group"></div><div class="mw-self"></div><p class="mw-alone" hidden></p></main><footer><div class="mw-bar" role="toolbar"><button type="button" class="key" data-m="mic"></button><button type="button" class="key" data-m="cam"></button><button type="button" class="key" data-m="back"></button><button type="button" class="key key-leave mw-leave" data-m="leave"></button></div></footer>`);
    d.addEventListener('click', (e) => { const a = e.target.closest?.('[data-m]')?.dataset.m; if (a) act(a); }); d.addEventListener('keydown', keys); w.addEventListener('pagehide', gone, { once: true }); w.addEventListener('resize', fit); sync(); tick = w.setInterval(sync, 500);
  }
  let sky = null; function dress() { // the colours of the hour are written into the page of the call by hour.js, and the hour goes on: without this the window stood in the sky of nine in the evening, and its microphone and camera never lit up
    const H = window.Hour, o = H?.of(H.mine()); if (!o || (o === sky && d.documentElement.dataset.sky)) return; sky = o; H.put(d.documentElement, o);
  }
  function keys(e) { // the same letters as in the call
    if (e.ctrlKey || e.metaKey || e.altKey) return; const a = { KeyM: 'mic', KeyV: 'cam' }[e.code] || (e.code === 'KeyL' && e.shiftKey ? 'leave' : e.code === 'Escape' ? 'back' : ''); if (a) { e.preventDefault(); if (!e.repeat) act(a); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const l = [...d.querySelectorAll('.mw-bar button')], i = l.indexOf(d.activeElement); if (i >= 0) { e.preventDefault(); l[(i + (e.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length].focus(); } }
  }
  function act(a) { if (a === 'back') { try { window.focus(); } catch { /* the browser decides */ } close(); return; } if (a === 'leave') { x.leave(); return; } x.press(a); w?.setTimeout(sync, 60); }
  function gone() { if (!w) return; try { w.clearInterval(tick); } catch { /* it is closed already */ } for (const c of cells.values()) c.v.srcObject = null; cells.clear(); w = d = null; x.closed(); }
  function close() { const o = w; if (!o) return; gone(); try { o.close(); } catch { /* it is closed already */ } }
  function cell(p, host) { // one person: the picture, or the letter when the camera is off
    let c = cells.get(p.id); if (!c) { const el = d.createElement('div'); el.className = 'mw-p' + (p.self ? ' is-self' : ''); el.innerHTML = `<video muted autoplay playsinline disablepictureinpicture tabindex="-1" aria-hidden="true"></video><div class="mw-off">${letterMed()}</div><i class="mw-ring"></i><span class="mw-n"><span class="mw-m">${svg('mic-off', 'ic-s')}</span><b></b></span>`; c = { el, v: el.querySelector('video'), tr: null }; c.v.muted = true; cells.set(p.id, c); }
    if (c.el.parentNode !== host) host.appendChild(c.el); if (c.tr !== (p.track || null)) { c.tr = p.track || null; c.v.srcObject = c.tr ? new MediaStream([c.tr]) : null; c.v.play?.().catch(() => {}); }
    const cl = c.el.classList; cl.toggle('off', !!p.off || !c.tr); cl.toggle('mic-off', !!p.muted); cl.toggle('speaking', !!p.speaking && !p.muted); c.v.classList.toggle('mirror', !!p.mirror); const n = c.el.querySelector('b'), o = c.el.querySelector('.monogram > span'); if (n.textContent !== p.name) n.textContent = p.name; if (o.textContent !== p.initial) o.textContent = p.initial; return c;
  }
  function key(m, ic, label, on) { const b = d.querySelector(`[data-m="${m}"]`), k = ic + label + on; if (b._k === k) return; b._k = k; b.innerHTML = svg(ic); b.setAttribute('aria-label', label); b.title = label; if (on !== undefined) { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on); } }
  function sync() { // twice a second and after every press: who is here, who speaks, what is on
    if (!w) return; if (w.closed) return gone(); dress(); const s = x.state(), faces = d.querySelector('.mw-faces'), list = s.people.length > MAX ? s.people.slice(0, MAX - 1) : s.people, keep = new Set(list.map((p) => p.id)); if (s.me) keep.add(s.me.id); for (const [id, c] of cells) if (!keep.has(id)) { c.v.srcObject = null; c.el.remove(); cells.delete(id); }
    for (const p of list) cell(p, faces); if (s.me) cell(s.me, d.querySelector('.mw-self')); let more = faces.querySelector('.mw-more'); if (s.people.length > MAX) { if (!more) { more = d.createElement('div'); more.className = 'mw-p mw-more'; } more.textContent = t('mwMore', { n: s.people.length - list.length }); faces.appendChild(more); } else more?.remove();
    faces.setAttribute('aria-label', t('mwFaces')); d.querySelector('h1').textContent = t('mwT'); d.querySelector('.mw-bar').setAttribute('aria-label', t('mwKeys')); const al = d.querySelector('.mw-alone'); al.hidden = s.people.length > 0; al.textContent = t('mwAlone'); d.documentElement.lang = x.lang();
    key('mic', s.mic ? 'mic' : 'mic-off', t(s.mic ? 'tipMicOff' : 'tipMicOn'), s.mic); key('cam', s.cam ? 'cam' : 'cam-off', t(s.cam ? 'tipCamOff' : 'tipCamOn'), s.cam); key('back', 'expand', t('mwBack')); key('leave', 'hangup', t('leave')); fit();
  }
  function fit() { // as many columns as make the faces largest
    if (!d) return; const f = d.querySelector('.mw-faces'), n = f.children.length, W = f.clientWidth, H = f.clientHeight; if (!n || !W || !H) return; let b = 1, ba = 0; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), tw = W / c, th = H / r, a = Math.min(tw, th * 1.5) * Math.min(th, tw * 1.2); if (a > ba) { ba = a; b = c; } } f.style.gridTemplateColumns = `repeat(${b},minmax(0,1fr))`; f.style.gridTemplateRows = `repeat(${Math.ceil(n / b)},minmax(0,1fr))`;
  }
  return { open, close, sync, isOpen: () => !!w, win: () => w };
}
