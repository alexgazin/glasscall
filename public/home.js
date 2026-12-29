// The home page's extras, loaded only there and only when used: "Мои комнаты" (permanent rooms kept on this device) and the help for adding Glass to the Home Screen.
// Never loaded by a guest who opens a call link, never in a call.

import { MED, med, medName, medFile, photos, setPhoto, chooseFile, loadPick } from './art.js?v=1';

export const STR = {
  ru: {
    roomNewT: 'Новая комната', roomEditT: 'Изменить комнату', roomName: 'Название', roomNamePh: 'Например, Семья', roomIcon: 'Значок', roomPhoto: 'Своё фото', roomNewP: 'Ссылка этой комнаты не~меняется: отправьте её один раз, и~она~будет работать всегда. Название видите только~вы.',
    roomMake: 'Создать комнату', roomSave: 'Сохранить', roomNoName: 'Назовите комнату, чтобы её узнавать.', roomMore: 'Действия с~комнатой {name}', roomGo: 'Войти в~комнату {name}',
    roomEnter: 'Войти', roomShare: 'Отправить ссылку', roomSimple: 'Ссылка с~крупными кнопками', roomSimpleP: 'Для тех, кому важна простота: только микрофон, камера и~выход', roomEdit: 'Название и~значок', roomDrop: 'Убрать комнату',
    roomGone: 'Комната «{name}» убрана.', roomBack: 'Вернуть', roomFull: 'Здесь уже {n} комнаты. Уберите ненужную, чтобы создать новую.', roomNoStore: 'Браузер не~даёт сохранять данные (частный режим?). Комната не~сохранена.', roomCopied: 'Ссылка скопирована',
    a2hsT: 'Glass на экране телефона', a2hsP: 'Открывается одним касанием и~на~весь экран, как~обычное приложение.', a2hsHide: 'Больше не~предлагать', a2hsDo: 'Установить', a2hsApart: 'Имя и~комнаты приложение хранит отдельно от~браузера: заведите их уже~в~нём.',
    iosS1: 'Нажмите «Поделиться». Если такой кнопки нет, она внутри «•••» рядом с~адресом.', iosS2: 'Пролистайте список вниз и~выберите «На~экран „Домой“».', iosS3: 'Нажмите «Добавить» вверху. Переключатель «Открыть как веб‑приложение» оставьте включённым.',
    iosC1: 'Нажмите «Поделиться» рядом с~адресом, вверху справа.', iosC2: 'Листайте список далеко вниз до~«На~экран „Домой“». Нет в~списке? В~самом низу нажмите «Изменить действия» и~добавьте этот пункт.', iosC3: 'Нажмите «Добавить» вверху.',
    andG1: 'Откройте меню браузера: три точки рядом с~адресом.', andG2: 'Выберите «Установить приложение» или «Добавить на~главный экран».', andG3: 'Подтвердите. Значок Glass появится среди приложений.',
    inApp1: 'Эта страница открыта внутри другого приложения, отсюда установить нельзя.', inApp2i: 'Нажмите «•••» или значок компаса и~выберите «Открыть в~Safari» (или в~браузере).', inApp2a: 'Нажмите на~три точки и~выберите «Открыть в~браузере».', inApp3: 'В~браузере снова откройте эту подсказку: она внизу главной страницы.', inAppCopy: 'Скопировать адрес',
  },
  en: {
    roomNewT: 'New room', roomEditT: 'Edit the room', roomName: 'Name', roomNamePh: 'For example, Family', roomIcon: 'Icon', roomPhoto: 'Your photo', roomNewP: 'The link of this room never changes: send it once and it keeps working. Only you see the name.',
    roomMake: 'Create the room', roomSave: 'Save', roomNoName: 'Give the room a name you will recognise.', roomMore: 'Actions for the room {name}', roomGo: 'Join the room {name}',
    roomEnter: 'Join', roomShare: 'Send the link', roomSimple: 'Link with large buttons', roomSimpleP: 'For anyone who likes it simple: only microphone, camera and leave', roomEdit: 'Name and icon', roomDrop: 'Remove the room',
    roomGone: 'The room “{name}” is removed.', roomBack: 'Undo', roomFull: 'There are {n} rooms here already. Remove one to create another.', roomNoStore: 'The browser does not let the page keep data (a private window?). The room is not saved.', roomCopied: 'Link copied',
    a2hsT: 'Glass on your phone’s screen', a2hsP: 'Opens with one tap and fills the screen, like any other app.', a2hsHide: 'Do not suggest again', a2hsDo: 'Install', a2hsApart: 'The app keeps your name and rooms apart from the browser: set them up inside it.',
    iosS1: 'Tap Share. If you do not see it, it is inside “•••” next to the address.', iosS2: 'Scroll the list down and choose “Add to Home Screen”.', iosS3: 'Tap “Add” at the top. Leave “Open as Web App” switched on.',
    iosC1: 'Tap Share next to the address, top right.', iosC2: 'Scroll far down to “Add to Home Screen”. Not in the list? At the very end tap “Edit Actions” and add it.', iosC3: 'Tap “Add” at the top.',
    andG1: 'Open the browser menu: the three dots next to the address.', andG2: 'Choose “Install app” or “Add to Home screen”.', andG3: 'Confirm. The Glass icon appears among your apps.',
    inApp1: 'This page is open inside another app; it cannot be installed from here.', inApp2i: 'Tap “•••” or the compass and choose “Open in Safari” (or in the browser).', inApp2a: 'Tap the three dots and choose “Open in browser”.', inApp3: 'In the browser open this help again: it is at the bottom of the home page.', inAppCopy: 'Copy the address',
  },
};

const MAX = 24, EMOJI = MED.rooms;
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
// The code of a permanent room is a promise about a secret key: the first 80 bits of SHA-256('glass-room:' + key). The key stays on this device and is shown only to the server, on joining, so the creator's right needs no memory anywhere else.
export async function newOwnRoom(words) {
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('glass-room:' + key))); let bits = 0, acc = 0, tag = '';
  for (let i = 0; i < 10; i++) { acc = (acc << 8) | h[i]; bits += 8; while (bits >= 5) { bits -= 5; tag += B32[(acc >> bits) & 31]; } acc &= (1 << bits) - 1; }
  return { c: `${words()}-r${tag}`, k: key };
}

// which browser is this: 'ios-safari' | 'ios-chrome' | 'android' | 'inapp-ios' | 'inapp-android'
export function browserKind(ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
  const known = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|Telegram|WhatsApp|Viber|VKAndroidApp|VKClient|OKApp|Twitter/i.test(ua);
  if (ios) return known || !/Safari\//.test(ua) ? 'inapp-ios' : /CriOS|EdgiOS|FxiOS|YaBrowser|OPT\//.test(ua) ? 'ios-chrome' : 'ios-safari'; // (a page inside a messenger has no "Safari/" in its name)
  return known || /; wv\)/.test(ua) ? 'inapp-android' : 'android';
}

// small drawings of the steps, in the hand of the icons: fine gold lines, the one thing to press in solid champagne, a small sun where Glass itself is
const pic = (body) => `<svg class="step-pic" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`, PHONE = '<rect x="14" y="3" width="36" height="58" rx="8"/><rect class="th" x="16.800" y="5.800" width="30.400" height="52.400" rx="5.600"/>', CARD = '<rect x="7" y="5" width="50" height="54" rx="9"/><rect class="th" x="9.800" y="7.800" width="44.400" height="48.400" rx="6.600"/>';
const sun = (x, y, r) => `<circle class="lit" cx="${x}" cy="${y}" r="${r}"/><path class="ray" d="${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, p = (d) => `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`; return `M${p(r + 1.6)}L${p(r + (i % 2 ? 3.2 : 4.6))}`; }).join('')}"/>`, row = (y) => `<rect class="lit" x="12" y="${y}" width="40" height="15" rx="5"/><path class="ink" d="M17 ${y + 7.5}h17M41 ${y + 4}h7v7h-7zM44.500 ${y + 5.7}v3.600M42.700 ${y + 7.5}h3.600"/>`;
const PIC = {
  shareLow: pic(`${PHONE}${sun(32, 21, 5)}<path class="th" d="M22 33h20M25 37h14"/><circle class="lit" cx="32" cy="48.500" r="8"/><path class="ink" d="M32 51v-7.500M29.200 46l2.800-2.800 2.800 2.800M28.500 48v4.500h7V48"/>`),
  shareTop: pic(`${PHONE}<rect class="th" x="19.500" y="9.500" width="14" height="6.500" rx="3.200"/><circle class="lit" cx="41.500" cy="13" r="7"/><path class="ink" d="M41.500 15.500V9M39.200 11l2.300-2.300 2.300 2.300M38.500 13v3.500h6V13"/>${sun(31, 33, 5)}<path class="th" d="M22 46h20M25 50h14"/>`),
  list: pic(`${CARD}<path class="th" d="M15 15h24M15 24h18"/>${row(31)}<path class="th" d="M15 53h14"/>`),
  listDeep: pic(`${CARD}<path class="th" d="M15 13h20M15 20h15M15 27h18"/><path d="M47 11v18M43.800 26l3.200 3.200 3.200-3.200"/>${row(37)}`),
  add: pic(`${CARD}<rect class="lit" x="33" y="11.500" width="18" height="10" rx="5"/><path class="ink" d="m38.500 16.500 2.300 2.300 4.500-4.600"/><rect x="13" y="28" width="19" height="19" rx="5.500"/>${sun(22.5, 37.5, 3.6)}<path class="th" d="M37 34h13M37 41h9"/>`),
  dots: pic(`${PHONE}<rect class="th" x="19.500" y="9.500" width="15" height="6.500" rx="3.200"/><circle class="lit" cx="42" cy="13" r="7"/><path class="ink dot" d="M42 9.500v.01M42 13v.01M42 16.500v.01"/>${sun(31, 33, 5)}<path class="th" d="M22 46h20M25 50h14"/>`),
  home: pic(`${PHONE}<path class="th" d="M21 13h7v7h-7zM36 13h7v7h-7zM21 28h7v7h-7z"/><rect x="32.500" y="24.500" width="14" height="14" rx="4"/>${sun(39.5, 31.5, 2.6)}<path class="th" d="M24 52h16"/>`),
  out: pic(`<rect x="6" y="13" width="38" height="44" rx="8"/><rect class="th" x="8.800" y="15.800" width="32.400" height="38.400" rx="5.600"/>${sun(24, 37, 5)}<circle class="lit" cx="47" cy="16" r="11"/><path class="ink" d="M42.500 20.500l9-9M45 11.500h6.500V18"/>`),
};
for (const k in PIC) PIC[k] = PIC[k].replace(/(\.\d)00/g, '$1');
const STEPS = {
  'ios-safari': [['shareLow', 'iosS1'], ['list', 'iosS2'], ['add', 'iosS3']], 'ios-chrome': [['shareTop', 'iosC1'], ['listDeep', 'iosC2'], ['add', 'iosC3']],
  android: [['dots', 'andG1'], ['list', 'andG2'], ['home', 'andG3']], 'inapp-ios': [['out', 'inApp2i'], ['home', 'inApp3']], 'inapp-android': [['dots', 'inApp2a'], ['home', 'inApp3']],
};

export function createHome(x) { // x: what the page lends (see homeLoad in app.js)
  const { $, $$, t, esc, svg, toast, live } = x, row = $('#roomsRow'), body = $('#homeSheetBody'), title = $('#homeSheetT'); let mode = null, cur = null, pic = ''; // pic: the photo chosen in the open form
  const list = () => x.rooms(), save = (a) => { try { localStorage.setItem('gc-rooms', JSON.stringify(a)); return localStorage.getItem('gc-rooms') === JSON.stringify(a); } catch { return false; } };
  const face = (r, px = 40) => med(r.e, px, { or: 'house', photo: photos()['r:' + r.c] }); // (`e` stays an emoji in the storage: older tabs understand it)
  function render() {
    const a = list(); x.homeRooms(a.length); x.keepFocus(row, () => { row.innerHTML = a.map((r) => `<li class="room-card"><button class="room-go" type="button" data-room="${esc(r.c)}" aria-label="${esc(t('roomGo', { name: r.n }))}">${face(r)}<span class="room-n">${esc(r.n)}</span></button><button class="ib ib-quiet room-more" type="button" data-roommore="${esc(r.c)}" aria-haspopup="dialog" aria-label="${esc(t('roomMore', { name: r.n }))}">${svg('dots-v')}</button></li>`).join('') +
      `<li class="room-card room-plus"><button class="room-go" type="button" data-roomnew aria-label="${esc(t('roomNewT'))}">${svg('plus', 'ic-m')}<span class="room-n">${esc(t('roomNewT'))}</span></button></li>`; });
    if (mode && x.isOpen()) { if (mode === 'edit' && $('#roomNameIn')) edit(true); else draw(); } // (a form that is being filled in keeps what was typed)
  }
  const byCode = (c) => list().find((r) => r.c === c);
  function show(m, r, trigger, byKey) { mode = m; cur = r || null; draw(); x.open(trigger, byKey); }
  function draw() { const had = body.contains(document.activeElement); body.scrollTop = 0; body.onclick = null; if (had) x.refocus(); if (mode === 'edit') edit(); else if (mode === 'menu') { cur = byCode(cur?.c); if (cur) menu(); } else if (mode === 'a2hs') help(); }
  function edit(keep) {
    if (keep === undefined) pic = photos()['r:' + cur?.c] || ''; const typed = keep ? $('#roomNameIn').value : null;
    title.textContent = t(cur ? 'roomEditT' : 'roomNewT'); const e = cur?.e || EMOJI[list().length % EMOJI.length];
    body.innerHTML = `<form class="room-form" novalidate><div class="field"><label for="roomNameIn">${esc(t('roomName'))}</label><input class="input" id="roomNameIn" maxlength="30" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-describedby="roomHelp" placeholder="${esc(t('roomNamePh'))}"><p class="help" id="roomHelp" role="status"></p></div>` +
      `<div class="field"><span class="flabel" id="roomIconL">${esc(t('roomIcon'))}</span><div class="emo-pick" role="group" aria-labelledby="roomIconL">${EMOJI.map((y) => `<button type="button" data-ico="${y}" aria-pressed="${!pic && medFile(y) === medFile(e)}" aria-label="${esc(medName(y))}">${med(y, 48, { lazy: true })}</button>`).join('')}<button type="button" data-ico="photo" class="pick-photo" aria-pressed="${!!pic}" aria-label="${esc(t('roomPhoto'))}">${pic ? med('', 48, { photo: pic }) : `<span class="med med-add" style="--m:3rem">${svg('image')}</span>`}</button></div></div>` +
      (cur ? '' : `<p class="room-note">${esc(t('roomNewP'))}</p>${x.week() ? `<p class="help">${esc(x.week())}</p>` : ''}`) + `<button class="btn primary lg wide" type="submit">${esc(t(cur ? 'roomSave' : 'roomMake'))}</button></form>`;
    const inp = $('#roomNameIn'); inp.value = typed ?? (cur?.n || ''); if (!x.touch()) setTimeout(() => inp.focus({ preventScroll: true }), 80);
    inp.oninput = () => { inp.closest('.field').classList.remove('invalid'); $('#roomHelp').textContent = ''; $('#roomHelp').classList.remove('err'); };
    $('.emo-pick', body).onclick = (ev) => { const b = ev.target.closest('[data-ico]'); if (b?.dataset.ico === 'photo') return photo(); if (b) $$('[data-ico]', body).forEach((y) => y.setAttribute('aria-pressed', String(y === b))); };
    $('form', body).onsubmit = async (ev) => {
      ev.preventDefault(); const n = inp.value.replace(/\s+/g, ' ').trim(), on = $('[data-ico][aria-pressed="true"]', body)?.dataset.ico || '', own = on === 'photo', ico = own ? cur?.e || EMOJI[0] : on; const bad = (k, v) => { inp.closest('.field').classList.add('invalid'); $('#roomHelp').classList.add('err'); $('#roomHelp').textContent = t(k, v); };
      if (!n) { bad('roomNoName'); inp.focus(); return; }
      if (cur) { const a = list(), r = a.find((y) => y.c === cur.c); if (r) { r.n = n; r.e = ico; if (!save(a) || !setPhoto('r:' + r.c, own ? pic : '')) return bad('roomNoStore'); } x.close(); render(); return; }
      if (list().length >= MAX) return bad('roomFull', { n: MAX });
      let key; try { key = await newOwnRoom(x.words); } catch { return bad('roomNoStore'); }
      const r = { ...key, n, e: ico, at: Date.now() }; if (!save([...list(), r])) { save(list().filter((y) => y.c !== r.c)); return bad('roomNoStore'); } if (own) setPhoto('r:' + r.c, pic);
      try { navigator.storage?.persist?.().catch?.(() => {}); } catch {} // ask the browser not to clear these when space runs low
      cur = r; mode = 'menu'; render(); row.scrollLeft = row.scrollWidth; live(n); // the room is there: next comes its link
    };
  }
  async function photo() { const file = chooseFile(), m = await loadPick(); if (!m) return void x.noLoad(); const u = await m.pickPhoto({ host: body, title, file }); if (u && mode === 'edit') { pic = u; edit(true); } }
  function menu() {
    const r = cur, link = x.link(r.c); title.textContent = r.n;
    const it = (a, icon, l, p, cls) => `<button class="row${cls || ''}" type="button" data-ra="${a}">${svg(icon, 'ic-m')}<span class="row-l">${p ? `<b>${esc(t(l))}</b><small>${esc(t(p))}</small>` : esc(t(l))}</span></button>`;
    body.innerHTML = `<div class="p-face">${face(r, 112)}</div><p class="room-url" translate="no">${esc(link.replace(/^https?:\/\//, ''))}</p><button class="btn primary lg wide" type="button" data-ra="go">${esc(t('roomEnter'))}</button><div class="rows room-acts">${it('share', 'export', 'roomShare')}${it('simple', 'user', 'roomSimple', 'roomSimpleP')}${it('edit', 'pen', 'roomEdit')}${it('drop', 'trash', 'roomDrop', '', ' danger')}</div>`;
    body.onclick = (ev) => {
      const b = ev.target.closest('[data-ra]'); if (!b || mode !== 'menu') return; const a = b.dataset.ra;
      if (a === 'go') { x.close(true); x.join(r.c); }
      else if (a === 'share' || a === 'simple') send(link + (a === 'simple' ? '?simple=1' : ''));
      else if (a === 'edit') { mode = 'edit'; draw(); }
      else drop(r);
    };
  }
  async function send(url) {
    if (x.touch() && navigator.share) { try { await navigator.share({ url, title: 'Glass' }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast({ icon: 'check', text: t('roomCopied'), dwell: 2600 }); } catch { toast({ kind: 'err', icon: 'alert', text: t('copyFail'), sticky: true, actions: [{ label: t('gotIt') }] }); }
  }
  function drop(r) {
    const a = list(), i = a.findIndex((y) => y.c === r.c); if (i < 0) return; const was = a.splice(i, 1)[0], shot = photos()['r:' + r.c]; save(a); setPhoto('r:' + r.c); x.close(); mode = null; render();
    toast({ icon: 'trash', text: t('roomGone', { name: r.n }), dwell: 10000, actions: [{ label: t('roomBack'), primary: true, run: () => { const b = list(); if (!b.some((y) => y.c === was.c)) { b.splice(Math.min(i, b.length), 0, was); save(b); if (shot) setPhoto('r:' + was.c, shot); } render(); } }] });
  }
  function help() {
    const k = browserKind(), app = k.startsWith('inapp'), bip = !app && x.bip(); title.textContent = t('a2hsT');
    body.innerHTML = `<div class="a2-lamp" aria-hidden="true"><img src="/icon-192.png?v=3" width="72" height="72" alt=""></div><p class="room-note">${esc(t(app ? 'inApp1' : 'a2hsP'))}</p>` + (bip ? `<button class="btn primary lg wide" type="button" data-a2="do">${esc(t('a2hsDo'))}</button>` : `<ol class="steps">${STEPS[k].map(([p, s]) => `<li>${PIC[p]}<span>${esc(t(s))}</span></li>`).join('')}</ol>`) +
      (app ? `<button class="btn primary lg wide" type="button" data-a2="copy">${esc(t('inAppCopy'))}</button>` : `<p class="help">${esc(t('a2hsApart'))}</p>`) + `<button class="textbtn a2-hide" type="button" data-a2="hide">${esc(t('a2hsHide'))}</button>`;
    body.onclick = async (ev) => {
      const a = ev.target.closest('[data-a2]')?.dataset.a2; if (!a || mode !== 'a2hs') return;
      if (a === 'hide') { x.a2hsOff(); x.close(); } else if (a === 'copy') send(x.origin + '/' + x.tail());
      else { const e = x.bip(); x.bipUsed(); x.close(); try { e.prompt(); const r = await e.userChoice; if (r?.outcome === 'accepted') x.a2hsOff(); } catch {} }
    };
  }
  row.onclick = (e) => {
    const g = e.target.closest('[data-room]'), m = e.target.closest('[data-roommore]'), k = e.detail === 0;
    if (g) x.join(g.dataset.room); else if (m) { const r = byCode(m.dataset.roommore); if (r) show('menu', r, m, k); } else if (e.target.closest('[data-roomnew]')) show('edit', null, e.target.closest('button'), k);
  };
  addEventListener('storage', (e) => { if (e.key === 'gc-rooms' || e.key === 'gc-photos') render(); }); // another tab changed the list
  return { render, newRoom: (tr, k) => show('edit', null, tr, k), help: (tr, k) => show('a2hs', null, tr, k) };
}
