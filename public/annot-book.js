// Glass — the notebook's own controls (only while a board is open; a plain call and a share never load this): the page keys, the list of pages, "Open a PDF or pictures" on an empty board, what is said while a page is on its way.
// With one page nothing of it is on the screen except the quiet "Open a PDF or pictures" on an EMPTY board, and the rows in the lesson menu.
export const STR = {
  ru: {
    pgBar: 'Страницы доски', pgPrev: 'Предыдущая страница', pgNext: 'Следующая страница', pgNew: 'Новая страница', pgOf: '{n} / {m}', pgOfAria: 'Страница {n} из {m}. Показать все страницы', pgAll: 'Все страницы', pgFile: 'Открыть PDF или картинки',
    pgT: 'Страницы', pgItem: 'Страница {n}', pgItemCur: 'Страница {n}, сейчас у всех', pgDel: 'Удалить страницу {n}', pgHere: 'у всех', pgDeleted: 'Страница удалена', pgUndo: 'Вернуть', pgLookNote: 'Можно посмотреть любую страницу: у остальных ничего не изменится.', pgLeadNote: 'Нажмите на страницу, и её увидят все.',
    pgAway: 'Вы на~странице {n}, все на~странице {m}', pgBack: 'Вернуться ко всем', pgNow: 'Страница {n} из {m}', pgLoad: 'Страница загружается: {p}%', pgLoad0: 'Страница загружается…', pgErr: 'Не~удалось загрузить страницу', pgRetry: 'Повторить',
    pgNoNet: 'Нет связи с~сервером. Попробуйте через несколько секунд.', pgBusy: 'Слишком быстро. Подождите секунду.', pgFull: 'В~тетради уже 30~страниц, это предел. Удалите ненужную.', pgSize: 'Страниц с~картинками стало слишком много. Удалите ненужные.', pgBad: 'Эту картинку нельзя добавить.', pgLate: 'Страницу уже нельзя вернуть.', pgInkFull: 'Тетрадь заполнена: сотрите лишнее или удалите ненужные страницы.',
    pgCloseT: 'Закрыть доску?', pgCloseP: 'Все страницы и~пометки на~них пропадут у~всех.', pgCloseY: 'Закрыть', pgCloseN: 'Оставить', pgSave: 'Сохранить все страницы (PDF)', pgPerm: 'Все могут рисовать',
    imT: 'Добавить страницы', imOpen: 'Открываем файл…', imPick: 'Выберите страницы', imCount: 'В~файле {n}~стр. Можно добавить ещё {m}.', imRange: 'Номера страниц, если помните', imRangePh: '3, 12-15', imAdd: 'Добавить: {n}', imNone: 'Ничего не~выбрано', imCancel: 'Отмена', imOther: 'Выбрать другой файл', imAllOn: 'Выбрать все', imAllOff: 'Снять выбор', imPage: 'Страница {n} файла',
    imPassT: 'Файл защищён паролем', imPassP: 'Введите пароль от~файла. Он останется на~этом устройстве.', imPassBad: 'Пароль не~подошёл. Попробуйте ещё раз.', imPassL: 'Пароль от файла', imPassGo: 'Открыть',
    imBroken: 'Файл не~открылся: он повреждён или это не~PDF.', imBig: 'Файл больше 100~МБ. Сохраните из~него нужные страницы и~откройте их.', imKind: 'Можно открыть PDF или картинки (JPG, PNG, HEIC).', imNoEngine: 'Не~удалось загрузить просмотр PDF. Проверьте интернет и~попробуйте ещё раз.', imPicBad: 'Картинка «{name}» не~открылась.',
    imWork: 'Готовим страницы: {i} из~{n}', imDone: 'Страниц добавлено: {n}', imStop: 'Остановить', imStopped: 'Остановлено. Страниц добавлено: {n}', imFail: 'Страница {n} не~получилась', imLeader: 'Страницы добавляет ведущий.',
    svWork: 'Сохраняем: страница {i} из~{n}', svReady: 'PDF готов', svSave: 'Сохранить', svFail: 'Не~удалось сохранить. Попробуйте ещё раз.', svMiss: 'Без картинок: страницы {n}. Они ещё не~загрузились.',
  },
  en: {
    pgBar: 'Board pages', pgPrev: 'Previous page', pgNext: 'Next page', pgNew: 'New page', pgOf: '{n} / {m}', pgOfAria: 'Page {n} of {m}. Show all pages', pgAll: 'All pages', pgFile: 'Open a PDF or pictures',
    pgT: 'Pages', pgItem: 'Page {n}', pgItemCur: 'Page {n}, everybody is here', pgDel: 'Delete page {n}', pgHere: 'everybody', pgDeleted: 'Page deleted', pgUndo: 'Undo', pgLookNote: 'You can look at any page: nothing changes for the others.', pgLeadNote: 'Tap a page and everybody sees it.',
    pgAway: 'You are on page {n}, everybody is on page {m}', pgBack: 'Back to everybody', pgNow: 'Page {n} of {m}', pgLoad: 'Loading the page: {p}%', pgLoad0: 'Loading the page…', pgErr: 'The page could not be loaded', pgRetry: 'Try again',
    pgNoNet: 'No connection to the server. Try again in a few seconds.', pgBusy: 'Too fast. Wait a second.', pgFull: 'The notebook has 30 pages, that is the limit. Delete one you do not need.', pgSize: 'Too many pages with pictures. Delete some you do not need.', pgBad: 'This picture cannot be added.', pgLate: 'The page cannot be brought back any more.', pgInkFull: 'The notebook is full: erase something or delete pages you do not need.',
    pgCloseT: 'Close the whiteboard?', pgCloseP: 'All pages and everything drawn on them will be gone for everybody.', pgCloseY: 'Close', pgCloseN: 'Keep it', pgSave: 'Save all pages (PDF)', pgPerm: 'Everyone can draw',
    imT: 'Add pages', imOpen: 'Opening the file…', imPick: 'Choose pages', imCount: '{n} pages in the file. You can add {m} more.', imRange: 'Page numbers, if you know them', imRangePh: '3, 12-15', imAdd: 'Add: {n}', imNone: 'Nothing chosen', imCancel: 'Cancel', imOther: 'Choose another file', imAllOn: 'Select all', imAllOff: 'Clear', imPage: 'Page {n} of the file',
    imPassT: 'The file has a password', imPassP: 'Enter the password of the file. It stays on this device.', imPassBad: 'That password did not work. Try again.', imPassL: 'Password of the file', imPassGo: 'Open',
    imBroken: 'The file did not open: it is damaged or not a PDF.', imBig: 'The file is larger than 100 MB. Save the pages you need from it and open those.', imKind: 'You can open a PDF or pictures (JPG, PNG, HEIC).', imNoEngine: 'The PDF viewer could not be loaded. Check the connection and try again.', imPicBad: 'The picture “{name}” did not open.',
    imWork: 'Preparing pages: {i} of {n}', imDone: 'Pages added: {n}', imStop: 'Stop', imStopped: 'Stopped. Pages added: {n}', imFail: 'Page {n} did not work out', imLeader: 'The host adds pages.',
    svWork: 'Saving: page {i} of {n}', svReady: 'The PDF is ready', svSave: 'Save', svFail: 'Could not save. Please try again.', svMiss: 'Without pictures: pages {n}. They have not loaded yet.',
  },
};
const I = { l: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', r: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>', p: '<path d="M12 5v14M5 12h14"/>', all: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>', f: '<path d="M13.5 3.5H7A1.5 1.5 0 005.5 5v14A1.5 1.5 0 007 20.5h10a1.5 1.5 0 001.5-1.5V8.5z"/><path d="M13.5 3.5v5h5M9 13.5h6M9 16.5h4"/>', d: '<path d="M5 7h14M10 7V5h4v2M7 7l.9 12h8.2L17 7"/>' };
const ic = (n, c = 'ic-m') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

export function createBook(E) { // E: { A, $, t, esc, svg, toast, live, openOverlay, closeOverlay, isOpen, file(), saveAll(), ask, desk(), presenter() }
  const { A, $, t, esc } = E; let seen = 0;
  const on = () => A.sess?.kind === 'board' && !E.presenter(), many = () => on() && A.order.length > 1;
  // ---------- the page keys: a part of the lesson panel, never on the page ----------
  function bar() {
    const g = $('#grid'), host = $('#deskRail') || $('.bd-head'); let b = $('#bookBar'); g.toggleAttribute('data-book', many()); if (!many() || !host) { b?.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'bookBar'; b.className = 'bk-bar'; b.setAttribute('role', 'group'); b.innerHTML = `<button type="button" class="bk-k" data-b="p"></button><button type="button" class="bk-n tnum" data-b="a" aria-haspopup="dialog" aria-expanded="false"></button><button type="button" class="bk-k" data-b="n"></button>`; b.firstChild.innerHTML = ic('l');
      b.onclick = (e) => { const k = e.target.closest('button[data-b]'); if (!k || k.getAttribute('aria-disabled') === 'true') return; const a = k.dataset.b; if (a === 'a') return E.openOverlay('pages', k, e.detail === 0); if (a === 'p') A.step(-1); else if (k.dataset.add) A.newPage(); else A.step(1); }; }
    if (b.parentElement !== host) { const after = $('#boardClose', host); if (after && after.parentElement === host) after.after(b); else host.appendChild(b); }
    const n = A.pageNo(), m = A.order.length, [p, a, x] = b.children, add = n === m && A.canTurn(), sig = [n, m, add, A.away(), document.documentElement.lang].join(); if (b.dataset.s === sig) return; b.dataset.s = sig; b.setAttribute('aria-label', t('pgBar')); b.classList.toggle('is-away', A.away());
    p.setAttribute('aria-label', t('pgPrev')); p.dataset.tip = 'pgPrev'; p.setAttribute('aria-disabled', String(n <= 1)); a.textContent = t('pgOf', { n, m }); a.setAttribute('aria-label', t('pgOfAria', { n, m }));
    x.innerHTML = ic(add ? 'p' : 'r'); x.dataset.add = add ? '1' : ''; const l = add ? 'pgNew' : 'pgNext'; x.setAttribute('aria-label', t(l)); x.dataset.tip = l; x.setAttribute('aria-disabled', String(!add && n === m)); // (after the last page comes a new one)
    if (seen && seen !== A.pg) E.live(t('pgNow', { n, m })); seen = A.pg;
  }
  // ---------- on the plate: open a file (an empty board), a page on its way, "you are looking at another page" ----------
  function plate() {
    const c = $('#boardCard'), sh = $('#boardSheet'); if (!c || !sh) return; const p = A.page(), h = $('#bdHint'), empty = A.order.length === 1 && !p?.bg && !A.strokes.size && !A.objs.size && !A.edit;
    if (h) h.hidden = !empty;
    let s = $('#bookStart'); const want = empty && A.canTurn() && !A.down; if (!want) s?.remove(); else { if (!s) { s = document.createElement('button'); s.type = 'button'; s.id = 'bookStart'; s.className = 'bk-start'; s.onclick = () => E.file(); c.appendChild(s); } if (s.dataset.l !== document.documentElement.lang) { s.dataset.l = document.documentElement.lang; s.innerHTML = ic('f') + `<span>${esc(t('pgFile'))}</span>`; } }
    const st = A.P.state(p); let w = $('#bookWait'); if (!st || st.st === 'ok') w?.remove(); else {
      if (!w || w.parentElement !== sh) { w?.remove(); w = document.createElement('div'); w.id = 'bookWait'; w.className = 'bk-wait'; w.innerHTML = '<p role="status"></p><i class="bk-pr"><i></i></i><button type="button" class="btn sm primary" hidden></button>'; w.querySelector('button').onclick = () => A.P.retry(); sh.appendChild(w); }
      const err = st.st === 'err', pc = Math.min(100, Math.round((100 * st.got) / st.n)), [l, i, b] = w.children, tx = err ? t('pgErr') : st.got ? t('pgLoad', { p: pc }) : t('pgLoad0'); if (l.textContent !== tx) l.textContent = tx; i.hidden = err; i.firstChild.style.width = pc + '%'; b.hidden = !err; b.textContent = t('pgRetry'); w.classList.toggle('is-err', err); }
    let lk = $('#bookLook'); if (!A.away()) lk?.remove(); else { if (!lk) { lk = document.createElement('div'); lk.id = 'bookLook'; lk.className = 'bk-look'; lk.innerHTML = '<span role="status"></span><button type="button" class="btn sm primary"></button>'; lk.querySelector('button').onclick = () => A.follow(); } const home = E.desk() === 'side' ? $('#bookBar') : c; if (home && (home === c ? lk.parentElement !== c : lk.previousElementSibling !== home)) { if (home === c) c.appendChild(lk); else home.after(lk); } lk.classList.toggle('in-rail', home !== c); // (a laptop: in the panel under the page keys, the dock lies over the foot of the page; elsewhere over the foot of the page)
      lk.firstChild.textContent = t('pgAway', { n: A.pageNo(), m: A.pageNo(A.lead) }); lk.lastChild.textContent = t('pgBack'); }
  }
  // ---------- the list of pages ----------
  function panel() {
    let el = $('#pagesPop'); if (!el) { el = document.createElement('div'); el.id = 'pagesPop'; el.className = 'pop sheetable bk-pop'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'pagesT');
      el.innerHTML = `<div class="grab only-sheet" aria-hidden="true"><i></i></div><p class="pop-title" id="pagesT"></p><div class="bk-list" id="pagesList" role="list"></div><p class="bk-note" id="pagesNote"></p><div class="bk-foot" id="pagesFoot"><button class="row" type="button" data-f="new"></button><button class="row" type="button" data-f="file"></button></div>`; document.body.appendChild(el);
      el.addEventListener('click', (e) => { const d = e.target.closest('button[data-del]'), p = e.target.closest('button[data-pg]'), f = e.target.closest('button[data-f]'); if (d) A.delPage(+d.dataset.del); else if (p) { E.closeOverlay(); A.turn(+p.dataset.pg); } else if (f) { E.closeOverlay(true); if (f.dataset.f === 'new') A.newPage(); else E.file(); } }); }
    return el;
  }
  function list() {
    const el = panel(), L = $('#pagesList', el), lead = A.canTurn(), foc = document.activeElement?.closest?.('#pagesList .bk-it')?.dataset.id; $('#pagesT', el).textContent = t('pgT'); $('#pagesNote', el).textContent = t(lead ? 'pgLeadNote' : 'pgLookNote'); $('#pagesFoot', el).hidden = !lead;
    $('[data-f="new"]', el).innerHTML = ic('p') + `<span class="row-l">${esc(t('pgNew'))}</span>`; $('[data-f="file"]', el).innerHTML = ic('f') + `<span class="row-l">${esc(t('pgFile'))}</span>`;
    const ids = A.order.map((p) => String(p.id)); for (const x of [...L.children]) if (!ids.includes(x.dataset.id)) x.remove();
    A.order.forEach((p, i) => {
      let it = [...L.children].find((x) => x.dataset.id === String(p.id)); if (!it) { it = document.createElement('div'); it.className = 'bk-it'; it.dataset.id = p.id; it.setAttribute('role', 'listitem'); it.innerHTML = `<button type="button" class="bk-pg" data-pg="${p.id}"><canvas aria-hidden="true"></canvas><span class="bk-no tnum"></span></button><button type="button" class="bk-del" data-del="${p.id}">${ic('d', 'ic-s')}</button>`; }
      if (L.children[i] !== it) L.insertBefore(it, L.children[i] || null); const [b, d] = it.children, cur = p.id === A.lead; b.classList.toggle('is-on', p.id === A.pg); b.classList.toggle('is-lead', cur); if (p.id === A.pg) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', t(cur ? 'pgItemCur' : 'pgItem', { n: i + 1 })); $('.bk-no', b).textContent = i + 1 + (cur && A.away() ? ' · ' + t('pgHere') : ''); d.hidden = !lead || A.order.length < 2; d.setAttribute('aria-label', t('pgDel', { n: i + 1 }));
    });
    if (foc && !document.activeElement?.closest?.('#pagesList')) L.querySelector('button')?.focus({ preventScroll: true }); draw(++drawN);
  }
  let drawN = 0; const tmp = document.createElement('canvas');
  async function draw(n) { // small pictures: the page and the ink on it, one after another, only while the list is open
    for (const p of [...A.order]) { const th = p.bg ? await A.P.thumb(p) : null; if (n !== drawN || !E.isOpen('pages')) return; const cv = $(`#pagesList .bk-it[data-id="${p.id}"] canvas`); if (!cv || !A.pgs.has(p.id)) continue; const ar = p.bg ? p.bg.w / p.bg.ht : (A.sess?.bar || 160) / 100, W = ar >= 1 ? 640 : Math.round(640 * ar), H = Math.round(W / ar);
      tmp.width = W; tmp.height = H; const x = tmp.getContext('2d'); x.fillStyle = p.bg ? '#fff' : '#f1ebde'; x.fillRect(0, 0, W, H); if (th) x.drawImage(th, 0, 0, W, H); A.inPage(p.id, () => A.renderInk(x, { x: 0, y: 0, w: W, h: H }, true));
      cv.width = Math.round(W * 0.42); cv.height = Math.round(H * 0.42); const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(tmp, 0, 0, cv.width, cv.height); if (p.bg && !th) { c.fillStyle = 'rgba(20,16,13,.45)'; c.font = '600 22px sans-serif'; c.textAlign = 'center'; c.fillText('…', cv.width / 2, cv.height / 2); } }
  }
  // ---------- rows of the lesson menu ----------
  function menu() {
    const m = $('#deskMenu .menu-group'); if (!m) return; const lead = on() && A.canTurn(); let g = $('#dmBook'); if (!on() || (!lead && !many())) { g?.remove(); return; }
    if (!g) { g = document.createElement('div'); g.id = 'dmBook'; g.className = 'bk-rows'; g.setAttribute('role', 'group'); m.prepend(g); g.addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (!b) return; const a = b.dataset.m; if (a === 'perm') { A.setAllow(!A.sess.allow); setTimeout(menu, 150); return; } E.closeOverlay(true); if (a === 'new') A.newPage(); else if (a === 'file') E.file(); else if (a === 'all') E.openOverlay('pages', $('#deskChip')); else E.saveAll(); }); }
    const row = (a, i, k, x = '') => `<button class="row" role="${x ? 'menuitemcheckbox' : 'menuitem'}" type="button" data-m="${a}"${x}>${i}<span class="row-l">${esc(t(k))}</span>${x ? '<span class="switch" aria-hidden="true"></span>' : ''}</button>`, small = E.desk() === 'stack' || E.desk() === 'strip';
    g.setAttribute('aria-label', t('pgT')); g.innerHTML = (lead ? row('file', ic('f'), 'pgFile') + row('new', ic('p'), 'pgNew') : '') + (many() ? row('all', ic('all'), 'pgAll') + row('save', E.svg('save', 'ic-m'), 'pgSave') : '') + (small && many() && A.isMod() ? row('perm', E.svg('users', 'ic-m'), 'pgPerm', ` aria-checked="${!!A.sess.allow}"`) : '') + '<i class="dm-sep" aria-hidden="true"></i>';
  }
  const WHY = { net: 'pgNoNet', busy: 'pgBusy', full: 'pgFull', size: 'pgSize', bad: 'pgBad', late: 'pgLate', gone: 'pgNoNet' };
  return {
    sync() { if (!on()) { for (const id of ['#bookBar', '#bookStart', '#bookWait', '#bookLook', '#dmBook']) $(id)?.remove(); $('#grid').removeAttribute('data-book'); if (E.isOpen('pages')) E.closeOverlay(true); seen = 0; return; } bar(); plate(); if (E.isOpen('pages')) list(); },
    menu, opened: () => { panel(); list(); }, prepare: () => { panel(); list(); }, // (filled before it opens: its height decides where it stands)
    fail: (why) => E.toast({ kind: 'err', icon: 'alert', text: t(WHY[why] || 'pgNoNet'), dwell: 4500 }),
    deleted: () => E.toast({ icon: 'reset', text: t('pgDeleted'), dwell: 9000, actions: [{ label: t('pgUndo'), primary: true, run: () => A.undelPage() }] }),
    askClose: () => { if (A.order.length < 2 && !A.page()?.bg) return A.closeBoard(); E.ask('pgCloseT', 'pgCloseP', 'pgCloseY', 'pgCloseN', () => A.closeBoard()); },
  };
}
