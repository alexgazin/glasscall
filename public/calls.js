// "Позвонить другу": the people of this device on the home page, pairing by a one-time code, the incoming call, the words of the waiting screen while we are calling.
// Loaded only when somebody is already on the list, when an invitation is opened, or on a tap. The server's half is server-calls.js, the notification is public/sw.js.
import { hold, drop, lively } from './motion.js?v=1';
import { browserKind } from '/home.js?v=1';

import { dative } from './names.js?v=1';
import { ART, MED, med, medName, medFile, ringed, scene, scene2, cover, photos, setPhoto } from './art.js?v=1';
export const STR = {
  ru: {
    pHubT: 'Люди и~комнаты', pHubAdd: 'Добавить человека', pHubAddP: 'Потом звоните друг другу одним касанием', pHubCode: 'Ввести код приглашения', pHubCodeP: 'Если вам прислали приглашение', pHubRoomP: 'Ссылка, которая работает всегда',
    pAddT: 'Добавить человека', pAddP: 'Отправьте приглашение. Когда его примут, вы~увидите друг друга на~главной странице.', pName: 'Ваше имя, как~его увидят', pIcon: 'Ваш значок', pMake: 'Создать приглашение', pHaveCode: 'У~меня есть код', pNoName: 'Напишите своё имя.',
    pPriv: 'Glass хранит только ваше имя, значок, список ваших людей и~адрес для~уведомлений. Кто~кому и~когда звонил, нигде не~записывается. Всё это можно удалить одной кнопкой.',
    pCodeT: 'Приглашение готово', pCodeP: 'Для~одного человека, действует три дня. Когда его примут, имя появится на~главной странице.', pSend: 'Отправить приглашение', pCopy: 'Скопировать ссылку', pCopied: 'Скопировано', pShareText: 'Добавьте меня в~Glass, чтобы созваниваться одним касанием. Код: {code}', pCodeL: 'Код приглашения {code}',
    pMineAsk: 'Чтобы звонки приходили и~вам, разрешите уведомления на~этом устройстве.', pOn: 'Получать звонки', pOnDone: 'Звонки будут приходить на~это устройство.',
    pEnterT: 'Код приглашения', pEnterL: 'Код или~ссылка', pEnterP: 'Восемь букв и~цифр из~приглашения. Можно вставить всю ссылку.', pEnterGo: 'Дальше', pPaste: 'Вставить', pBadCode: 'Такого приглашения нет: оно уже использовано или~устарело. Попросите прислать новое.', pShortCode: 'В~коде восемь букв и~цифр. Проверьте, всё~ли на~месте.', pOwn: 'Это ваше приглашение. Отправьте его тому, с~кем хотите созваниваться.', pMany: 'Слишком много попыток. Подождите десять минут.',
    pAccT: '{who} приглашает~вас', pAccP: 'Вы будете звонить друг другу одним касанием, без~ссылок.', pAccDevT: 'Ещё одно устройство', pAccDevP: 'Здесь появятся те~же люди, и~звонки будут приходить на~оба устройства.', pAccDevGo: 'Добавить это устройство', pNoPush: 'Продолжить без~уведомлений',
    pIosP: 'На~iPhone звонки приходят только в~приложение Glass с~экрана «Домой». Перенесите приглашение туда:', pIos1: 'Если Glass ещё нет на~экране «Домой», добавьте его.', pIosHow: 'Показать, как', pIos2: 'Откройте Glass с~экрана «Домой», нажмите внизу «Люди и~комнаты» или~плюс, затем «Ввести код приглашения».', pIos3: 'Введите этот код:', pCopyCode: 'Скопировать код',
    pOld: 'Уведомления о~звонках работают на~iPhone с~iOS 16.4 и~новее. Обновить: Настройки › Основные › Обновление~ПО. Пока звонок будет виден, только когда Glass открыт.', pInapp: 'Эта страница открыта внутри другого приложения: уведомления здесь не~работают. Откройте ссылку в~Chrome или~в~другом браузере.', pNone: 'Этот браузер не~умеет показывать уведомления. Звонок будет виден, только когда Glass открыт.',
    pDenied: 'Уведомления запрещены, поэтому звонок будет виден, только когда Glass открыт.', pDenIos: 'Разрешить: Настройки телефона › Уведомления › Glass.', pDenAnd: 'Разрешить: значок слева от~адреса › Разрешения › Уведомления.', pDenPc: 'Разрешить: значок слева от~адреса сайта › Уведомления.', pSubFail: 'Браузер не~смог включить уведомления. Проверьте интернет и~попробуйте ещё раз.',
    pAdded: '{name} теперь в~вашем списке.', pCall: 'Позвонить', pCallTo: 'Позвонить: {name}', pMore: 'Действия: {name}', pMissed: 'Пропущенный {at}', pDrop: 'Убрать из~списка', pBlock: 'Заблокировать', pBlockP: 'Больше не~сможет звонить и~снова добавиться к~вам', pMe: 'Мои данные и~уведомления', pGone: '{name}: убрано из~списка у~вас обоих.', pBlocked: '{name}: заблокировано.', pUndo: 'Вернуть',
    pMeT: 'Мои данные', pSave: 'Сохранить', pSaved: 'Сохранено', pPush: 'Получать звонки', pPushP: 'Уведомление на~этом устройстве, даже~когда Glass закрыт', pDevs: 'Мои устройства', pDevAdd: 'Добавить моё устройство', pDevAddP: 'Те~же люди на~телефоне и~на~компьютере', pDevHere: 'это устройство', pDevDrop: 'Отключить', pDevT: 'Моё второе устройство', pDevP: 'Откройте Glass на~втором устройстве, выберите «Ввести код приглашения» и~введите этот код. Он действует один час.', pBlocks: 'Заблокированные', pUnblock: 'Разблокировать', dv_iphone: 'iPhone', dv_ipad: 'iPad', dv_android: 'Телефон Android', dv_pc: 'Компьютер', pOnV: 'звонки приходят', pOffV: 'без~уведомлений',
    pWipe: 'Удалить всё обо~мне', pWipeT: 'Удалить всё?', pWipeP: 'Имя, список людей и~адреса уведомлений будут удалены с~сервера и~со~всех ваших устройств. Вернуть их нельзя.', pWipeY: 'Удалить', pWipeN: 'Не~удалять', pWiped: 'Всё удалено.', pUnknown: 'Список людей на~сервере не~найден. Добавьте друг друга ещё раз.',
    pNoStore: 'Браузер не~даёт сохранять данные (частный режим?), поэтому людей добавить нельзя.', pNet: 'Нет связи с~сервером. Проверьте интернет и~попробуйте ещё раз.', pFull: 'Сейчас больше никого нельзя добавить.', pFriends: 'В~списке уже 30~человек. Уберите кого‑нибудь, чтобы добавить нового.', pDevsMax: 'У~вас уже шесть устройств. Отключите одно из~них.', pBlockedYou: 'Вы заблокировали этого человека. Сначала разблокируйте в~«Мои данные и~уведомления».',
    rCalling: 'Звоним {dat}…', rCallingX: 'Звоним: {name}…', rCallingP: 'Разговор начнётся, как~только вам ответят.', rComing: '{name} отвечает…', rComingP: 'Ещё несколько секунд.', rNo: '{name} не~отвечает', rNoP: 'Можно подождать здесь или~отправить ссылку на~этот звонок.', rDecl: '{name} сейчас не~может ответить', rDeclP: 'Позвоните позже или~отправьте ссылку на~этот звонок.', rAgain: 'Позвонить ещё раз', rMany: 'Слишком много звонков подряд. Подождите несколько минут.', rNotMine: 'Вас больше нет в~списке друг у~друга.', rFail: 'Не~удалось позвонить. Проверьте интернет.',
    rKind: 'Видеозвонок', pPhoto: 'Поставить своё фото', pPhotoNew: 'Другое фото', pPhotoP: 'Его видите только вы, на~этом устройстве', pPhotoDel: 'Убрать фото', rIn: 'звонит вам', rWaits: 'ждёт вас в~звонке', rYes: 'Ответить', rNot: 'Отклонить', rLater: 'Не~сейчас', rQuiet: '{who} звонит вам', rEnded: 'Звонок уже закончился', rBack: 'Перезвонить', rWas: 'Пропущенный звонок', rClose: 'Закрыть',
  },
  en: {
    pHubT: 'People and rooms', pHubAdd: 'Add a person', pHubAddP: 'Then call each other with one tap', pHubCode: 'Enter an invitation code', pHubCodeP: 'If somebody has invited you', pHubRoomP: 'A link that always works',
    pAddT: 'Add a person', pAddP: 'Send an invitation. Once it is accepted you see each other on the home page.', pName: 'Your name, as they will see it', pIcon: 'Your icon', pMake: 'Create the invitation', pHaveCode: 'I have a code', pNoName: 'Write your name.',
    pPriv: 'Glass keeps only your name, icon, the list of your people and the address for notifications. Who called whom and when is not recorded anywhere. One button deletes all of it.',
    pCodeT: 'The invitation is ready', pCodeP: 'For one person, valid for three days. Once it is accepted, the name appears on the home page.', pSend: 'Send the invitation', pCopy: 'Copy the link', pCopied: 'Copied', pShareText: 'Add me in Glass so we can call each other with one tap. Code: {code}', pCodeL: 'Invitation code {code}',
    pMineAsk: 'To receive calls yourself, allow notifications on this device.', pOn: 'Receive calls', pOnDone: 'Calls will arrive on this device.',
    pEnterT: 'Invitation code', pEnterL: 'Code or link', pEnterP: 'Eight letters and digits from the invitation. You can paste the whole link.', pEnterGo: 'Next', pPaste: 'Paste', pBadCode: 'There is no such invitation: it was used already or has expired. Ask for a new one.', pShortCode: 'The code has eight letters and digits. Check that none is missing.', pOwn: 'This is your own invitation. Send it to the person you want to call.', pMany: 'Too many attempts. Wait ten minutes.',
    pAccT: '{who} invites you', pAccP: 'You will call each other with one tap, without links.', pAccDevT: 'One more device', pAccDevP: 'The same people appear here, and calls arrive on both devices.', pAccDevGo: 'Add this device', pNoPush: 'Continue without notifications',
    pIosP: 'On iPhone calls arrive only in the Glass app on the Home Screen. Take the invitation there:', pIos1: 'If Glass is not on your Home Screen yet, add it.', pIosHow: 'Show me how', pIos2: 'Open Glass from the Home Screen, tap “People and rooms” at the bottom or the plus, then “Enter an invitation code”.', pIos3: 'Enter this code:', pCopyCode: 'Copy the code',
    pOld: 'Call notifications need iOS 16.4 or newer. To update: Settings › General › Software Update. Until then a call shows only while Glass is open.', pInapp: 'This page is open inside another app: notifications do not work here. Open the link in Chrome or another browser.', pNone: 'This browser cannot show notifications. A call shows only while Glass is open.',
    pDenied: 'Notifications are blocked, so a call shows only while Glass is open.', pDenIos: 'To allow: phone Settings › Notifications › Glass.', pDenAnd: 'To allow: the icon left of the address › Permissions › Notifications.', pDenPc: 'To allow: the icon left of the site’s address › Notifications.', pSubFail: 'The browser could not switch notifications on. Check the internet and try again.',
    pAdded: '{name} is now on your list.', pCall: 'Call', pCallTo: 'Call {name}', pMore: 'Actions: {name}', pMissed: 'Missed at {at}', pDrop: 'Remove from the list', pBlock: 'Block', pBlockP: 'Cannot call you or be added again', pMe: 'My data and notifications', pGone: '{name} is removed from both lists.', pBlocked: '{name} is blocked.', pUndo: 'Undo',
    pMeT: 'My data', pSave: 'Save', pSaved: 'Saved', pPush: 'Receive calls', pPushP: 'A notification on this device, even when Glass is closed', pDevs: 'My devices', pDevAdd: 'Add my other device', pDevAddP: 'The same people on the phone and the computer', pDevHere: 'this device', pDevDrop: 'Disconnect', pDevT: 'My second device', pDevP: 'Open Glass on the second device, choose “Enter an invitation code” and enter this code. It is valid for one hour.', pBlocks: 'Blocked', pUnblock: 'Unblock', dv_iphone: 'iPhone', dv_ipad: 'iPad', dv_android: 'Android phone', dv_pc: 'Computer', pOnV: 'calls arrive', pOffV: 'no notifications',
    pWipe: 'Delete everything about me', pWipeT: 'Delete everything?', pWipeP: 'Your name, the list of people and the notification addresses will be deleted from the server and from all your devices. This cannot be undone.', pWipeY: 'Delete', pWipeN: 'Keep', pWiped: 'Everything is deleted.', pUnknown: 'Your list of people was not found on the server. Add each other again.',
    pNoStore: 'The browser does not let the page keep data (a private window?), so nobody can be added.', pNet: 'No connection to the server. Check the internet and try again.', pFull: 'Nobody else can be added right now.', pFriends: 'There are 30 people on the list already. Remove somebody to add a new person.', pDevsMax: 'You have six devices already. Disconnect one of them.', pBlockedYou: 'You have blocked this person. Unblock them first in “My data and notifications”.',
    rCalling: 'Calling {dat}…', rCallingX: 'Calling {name}…', rCallingP: 'The call starts as soon as they answer.', rComing: '{name} is answering…', rComingP: 'A few more seconds.', rNo: '{name} is not answering', rNoP: 'You can wait here or send the link to this call.', rDecl: '{name} cannot answer now', rDeclP: 'Call later or send the link to this call.', rAgain: 'Call again', rMany: 'Too many calls in a row. Wait a few minutes.', rNotMine: 'You are no longer on each other’s lists.', rFail: 'The call did not go out. Check the internet.',
    rKind: 'Video call', pPhoto: 'Use a photo of your own', pPhotoNew: 'Another photo', pPhotoP: 'Only you see it, on this device', pPhotoDel: 'Remove the photo', rIn: 'is calling you', rWaits: 'is waiting for you in the call', rYes: 'Answer', rNot: 'Decline', rLater: 'Not now', rQuiet: '{who} is calling you', rEnded: 'The call has already ended', rBack: 'Call back', rWas: 'Missed call', rClose: 'Close',
  },
};

const EMOJI = MED.people, B32 = 'abcdefghijklmnopqrstuvwxyz234567';
const LOOK = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' }; // the same letters typed on a Russian keyboard
export function readCode(s) { // a code, a link or a whole pasted message -> eight characters, or '' when there is none
  s = String(s || ''); const link = /\/add#([A-Za-z0-9-]{8,9})/.exec(s); if (link) s = link[1]; const up = s.toUpperCase().replace(/[А-Я]/g, (c) => LOOK[c] || c), m = /(?:^|[^A-Z0-9])([A-HJ-NP-Z2-9]{4})[\s-]?([A-HJ-NP-Z2-9]{4})(?![A-Z0-9])/.exec(up); return m ? m[1] + m[2] : '';
}
export { dative };

const db = () => new Promise((ok, no) => { const q = indexedDB.open('glass-calls', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function kv(fn, mode = 'readwrite') { const d = await db(); try { return await new Promise((ok, no) => { const tx = d.transaction('kv', mode), out = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(out?.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); } }

export async function createCalls(x) { // x: what the page lends (see callsLoad in app.js)
  const { $, $$, t, esc, svg, toast, live, S, peers } = x, store = localStorage;
  await new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/calls.css'; l.onload = l.onerror = ok; document.head.append(l); });
  const sheet = document.createElement('aside'); sheet.className = 'panel'; sheet.id = 'peopleSheet'; sheet.hidden = true; sheet.setAttribute('aria-labelledby', 'peopleT');
  sheet.innerHTML = `<div class="grab only-sheet" aria-hidden="true"><i></i></div><header class="panel-head"><h2 class="panel-title" id="peopleT"></h2><button class="ib ib-quiet" type="button" data-close>${svg('x')}</button></header><div class="panel-body" id="peopleBody"></div>`; $('#layer').append(sheet);
  const dlg = document.createElement('dialog'); dlg.className = 'ringing'; dlg.id = 'ringing'; dlg.setAttribute('aria-labelledby', 'ringN'); document.body.append(dlg);
  const body = $('#peopleBody'), title = $('#peopleT'), row = $('#peopleRow');
  const get = (k) => { try { return store.getItem(k); } catch { return null; } }, set = (k, v) => { try { if (v == null) store.removeItem(k); else store.setItem(k, v); return true; } catch { return false; } };
  let key = get('gc-callkey') || '', st = null, mode = null, cur = {}, missed = []; try { st = JSON.parse(get('gc-people') || 'null'); } catch {}
  const lang = () => document.documentElement.lang; const saveLang = () => kv((s) => s.put(lang(), 'lang')).catch(() => {}); saveLang();
  const who = (p) => p.n, photoOf = (p) => photos()['p:' + (p.i || p.f)] || '', face = (p, px = 40) => med(p.e, px, { photo: photoOf(p) }), // a person is a name and a drawn medallion (or your own photo of them); `e` stays an emoji on the wire and in the storage
    friend = (i) => st?.f.find((p) => p.i === i);
  const dev = () => (/iPhone|iPod/.test(navigator.userAgent) ? 'iphone' : x.ios ? 'ipad' : /Android/.test(navigator.userAgent) ? 'android' : 'pc');

  // ---- the server
  async function api(a, data = {}) {
    let r, j; try { r = await fetch('/api/calls', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', ...(key ? { 'x-call-key': key } : {}) }, body: JSON.stringify({ a, ...data }) }); j = await r.json(); } catch { return { e: 'net' }; }
    if (r.status === 401 && st && !['invite', 'accept', 'peek'].includes(a)) { forget(); if (a !== 'wipe') toast({ icon: 'alert', text: t('pUnknown'), dwell: 8000 }); } if (j.st?.me) keep(j.st); else if (j.me) keep(j); return j;
  }
  const newKey = () => { if (!key) { key = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join(''); if (!set('gc-callkey', key)) { key = ''; return false; } try { navigator.storage?.persist?.().catch?.(() => {}); } catch {} } return true; };
  function keep(s) { st = s; set('gc-people', JSON.stringify({ me: s.me, f: s.f, sub: s.sub, d: s.d, b: s.b })); render(); if (!line) connect(); if (mode === 'me' && x.isOpen() && !body.contains(document.activeElement)) draw(); }
  async function forget() { key = ''; st = null; set('gc-callkey', null); set('gc-people', null); set('gc-push', null); missed = []; for (const k of Object.keys(photos())) if (k.startsWith('p:')) setPhoto(k); try { line?.close(); } catch {} line = null; clearTimeout(lineT); kv((s) => s.clear()).then(saveLang, () => {}); navigator.clearAppBadge?.().catch(() => {}); render(); try { const r = await navigator.serviceWorker?.getRegistration(); (await r?.pushManager?.getSubscription())?.unsubscribe(); for (const n of await r?.getNotifications?.() || []) n.close(); } catch {} }
  const ERR = { net: 'pNet', code: 'pBadCode', own: 'pOwn', many: 'pMany', full: 'pFull', friends: 'pFriends', devs: 'pDevsMax', blocked: 'pBlockedYou', name: 'pNoName' }, say = (e) => t(ERR[e] || 'pNet');

  // ---- notifications of this device
  function can() { if (x.ios && !x.installed) return 'ios-tab'; if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return x.ios ? 'ios-old' : browserKind().startsWith('inapp') ? 'inapp' : 'none'; return Notification.permission === 'denied' ? 'denied' : 'ok'; }
  const why = (c) => (c === 'ios-old' ? t('pOld') : c === 'inapp' ? t('pInapp') : c === 'none' ? t('pNone') : c === 'denied' ? t('pDenied') + ' ' + t(x.ios ? 'pDenIos' : dev() === 'android' ? 'pDenAnd' : 'pDenPc') : c === 'fail' ? t('pSubFail') : '');
  const allow = async () => { const c = can(); if (c !== 'ok') return c; try { const p = await Notification.requestPermission(); return p === 'granted' ? 'ok' : 'denied'; } catch { return 'none'; } }; // (called first thing after the tap: iPhone asks only then)
  async function subscribe() {
    try {
      const reg = await x.worker(); await navigator.serviceWorker.ready; const want = Uint8Array.from(atob(x.vapid.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); let sub = await reg.pushManager.getSubscription();
      if (sub) { const had = new Uint8Array(sub.options?.applicationServerKey || want); if (had.length !== want.length || had.some((b, i) => b !== want[i])) { await sub.unsubscribe(); sub = null; } } // the server has other keys now
      sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }); const r = await api('sub', { sub: sub.toJSON() }); if (r.e) return 'fail'; set('gc-push', '1'); saveLang(); return 'ok';
    } catch (e) { console.warn('push', e); return 'fail'; }
  }
  async function pushOff() { set('gc-push', null); await api('sub', { sub: null }); try { (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe(); } catch {} }
  const pushOn = () => !!st?.sub && 'Notification' in window && Notification.permission === 'granted';
  async function syncPush() { // the browser may have dropped or renewed the address, the person may have taken the permission back
    if (!st || !('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) return; if (Notification.permission === 'granted' && get('gc-push') === '1') {
      const sub = await navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).catch(() => null), h = sub ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('') : ''; const had = new Uint8Array(sub?.options?.applicationServerKey || 0), same = !had.length || btoa(String.fromCharCode(...had)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === x.vapid; if (!sub || h !== st.sub || !same) await subscribe();
    } else if (st.sub && Notification.permission === 'denied') { set('gc-push', null); await api('sub', { sub: null }); }
  }

  // ---- the row on the home page
  const hhmm = (at) => new Date(at).toLocaleTimeString(lang() === 'ru' ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  function render() {
    x.homeSync(); const f = st?.f || []; if (!f.length) { row.innerHTML = ''; return; }
    row.innerHTML = f.map((p) => { const m = missed.filter((y) => y.f === p.i).pop(); return `<li class="room-card${m ? ' is-missed' : ''}"><button class="room-go" type="button" data-person="${p.i}" aria-label="${esc(t('pCallTo', { name: p.n }) + (m ? '. ' + t('pMissed', { at: hhmm(m.at) }) : ''))}">${face(p)}<span class="room-n">${esc(p.n)}${m ? `<small>${esc(t('pMissed', { at: hhmm(m.at) }))}</small>` : ''}</span></button><button class="ib ib-quiet room-more" type="button" data-personmore="${p.i}" aria-haspopup="dialog" aria-label="${esc(t('pMore', { name: p.n }))}">${svg('dots-v')}</button></li>`; }).join('') +
      `<li class="room-card room-plus"><button class="room-go" type="button" data-personnew aria-label="${esc(t('pHubAdd'))}">${svg('plus', 'ic-m')}</button></li>`;
  }
  row.onclick = (e) => { const g = e.target.closest('[data-person]'), m = e.target.closest('[data-personmore]'), k = e.detail === 0; if (g) dial(friend(g.dataset.person)); else if (m) show('person', { p: friend(m.dataset.personmore) }, m, k); else if (e.target.closest('[data-personnew]')) show('hub', {}, e.target.closest('button'), k); };
  const mirror = () => kv((s) => s.put(photos(), 'photos')).catch(() => {}); // the notification of a call shows the same photo: the service worker reads it here (public/sw.js)
  async function loadMissed() { try { missed = ((await kv((s) => s.get('missed'), 'readonly')) || []).filter((m) => Date.now() - m.at < 7 * 864e5); } catch { missed = []; } render(); seen(); }
  function seen() { if (document.hidden || $('#home').hidden) return; navigator.clearAppBadge?.().catch(() => {}); if (missed.some((m) => !m.seen)) { for (const m of missed) m.seen = 1; kv((s) => s.put(missed, 'missed')).catch(() => {}); } }
  async function addMissed(m) { try { const l = (await kv((s) => s.get('missed'), 'readonly')) || []; if (!l.some((y) => y.i === m.i)) { l.push({ i: m.i, f: m.f, n: m.n, e: m.e, at: m.at }); await kv((s) => s.put(l.slice(-50), 'missed')); if (document.hidden || $('#home').hidden) navigator.setAppBadge?.(l.filter((y) => !y.seen).length).catch(() => {}); } } catch {} loadMissed(); }
  function clearMissed(f) { closeNote(f); if (!missed.some((m) => m.f === f)) return; missed = missed.filter((m) => m.f !== f); kv((s) => s.put(missed, 'missed')).catch(() => {}); render(); }
  async function closeNote(f) { try { const r = await navigator.serviceWorker?.getRegistration(); for (const n of await r?.getNotifications?.({ tag: 'call-' + f }) || []) n.close(); } catch {} }

  // ---- the sheet
  function show(m, c, trigger, byKey) { mode = m; cur = c || {}; draw(); $('[data-close]', sheet).setAttribute('aria-label', t('close')); if (!x.isOpen()) x.open(trigger, byKey); }
  const btn = (a, l, cls = 'primary') => `<button class="btn ${cls} lg wide" type="button" data-pa="${a}">${esc(t(l))}</button>`, note = (s, cls = 'room-note') => `<p class="${cls}">${esc(s)}</p>`;
  const item = (a, icon, l, p, cls = '') => `<button class="row${cls}" type="button" data-pa="${a}">${svg(icon, 'ic-m')}<span class="row-l">${p ? `<b>${esc(t(l))}</b><small>${esc(t(p))}</small>` : esc(t(l))}</span></button>`;
  const art = (n) => (n.startsWith('c/') ? cover(n.slice(2), 'sheet-art') : scene('s/' + n, 'sheet-art')), bigFace = (p) => `<div class="p-face" style="--w:min(13.5rem,46vh)">${ringed(p.e, photoOf(p))}</div>`;
  const warnBox = (s, sand) => `${sand ? `<div class="sheet-art">${scene2('sand')}</div>` : ''}<p class="p-warn" role="alert">${svg('alert', 'ic-m')}<span>${esc(s)}</span></p>`;
  const picker = (all, e) => all.map((y) => `<button type="button" data-ico="${y}" aria-pressed="${medFile(y) === medFile(e)}" aria-label="${esc(medName(y))}">${med(y, 48, { lazy: true })}</button>`).join('');
  function idForm() { const n = st?.me?.n || S.name || '', e = cur.emo || st?.me?.e || EMOJI[0]; return `<div class="field"><label for="pNameIn">${esc(t('pName'))}</label><input class="input" id="pNameIn" maxlength="30" autocomplete="nickname" autocapitalize="words" enterkeyhint="done" aria-describedby="pHelp" value="${esc(cur.nm ?? n)}"><p class="help" id="pHelp" role="status"></p></div><div class="field"><span class="flabel" id="pIconL">${esc(t('pIcon'))}</span><div class="emo-pick" role="group" aria-labelledby="pIconL">${picker(EMOJI, e)}</div></div>`; }
  function id() { const inp = $('#pNameIn'), n = inp.value.replace(/\s+/g, ' ').trim(); if (!n) { help('pNoName'); inp.focus(); return null; } cur.nm = n; cur.emo = $('[data-ico][aria-pressed="true"]', body)?.dataset.ico || EMOJI[0]; if (!S.name) x.setName(n); return { n, e: cur.emo, t: dev() }; }
  function help(k) { const h = $('#pHelp'); if (!h) return; h.textContent = k ? t(k) : ''; h.classList.toggle('err', !!k); h.closest('.field').classList.toggle('invalid', !!k); }
  const fmt = (c) => c.slice(0, 4) + '-' + c.slice(4), codeBox = (c) => `<p class="p-code" translate="no" aria-label="${esc(t('pCodeL', { code: [...c].join(' ') }))}"><span>${c.slice(0, 4)}</span><i aria-hidden="true">-</i><span>${c.slice(4)}</span></p>`;
  function draw() {
    body.scrollTop = 0; const c = can(), V = {
      hub: () => ['pHubT', art('calling') + `<div class="rows room-acts">${item('add', 'user', 'pHubAdd', 'pHubAddP')}${item('enter', 'ticket', 'pHubCode', 'pHubCodeP')}${x.hasRooms() ? '' : item('room', 'house', 'roomPerm', 'pHubRoomP')}${st ? item('me', 'sliders', 'pMe') : ''}</div>`],
      add: () => ['pAddT', art('c/invite') + note(t('pAddP')) + (st ? '' : idForm()) + '<div class="p-out"></div>' + btn('make', 'pMake') + `<button class="textbtn a2-hide" type="button" data-pa="enter">${esc(t('pHaveCode'))}</button>` + note(t('pPriv'), 'help')],
      code: () => ['pCodeT', art('c/invite') + codeBox(cur.c) + note(t('pCodeP')) + btn('send', x.touch() && navigator.share ? 'pSend' : 'pCopy') + (pushOn() ? '' : `<div class="p-self">${c === 'ok' ? note(t('pMineAsk')) + btn('push', 'pOn', 'ghost') : c === 'ios-tab' ? '' : warnBox(why(c))}</div>`)],
      devcode: () => ['pDevT', codeBox(cur.c) + note(t('pDevP')) + btn('copycode', 'pCopyCode')],
      enter: () => ['pEnterT', `<form class="room-form" novalidate><div class="field"><label for="pCodeIn">${esc(t('pEnterL'))}</label><div class="p-line"><input class="input" id="pCodeIn" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="ABCD-2345" aria-describedby="pHelp">${navigator.clipboard?.readText ? `<button class="btn ghost" type="button" data-pa="paste">${esc(t('pPaste'))}</button>` : ''}</div><p class="help" id="pHelp" role="status"></p></div>${note(t('pEnterP'))}<button class="btn primary lg wide" type="submit">${esc(t('pEnterGo'))}</button></form>`],
      accept: () => { const T = cur.k === 'd' ? t('pAccDevT') : t('pAccT', { who: who(cur) }); if (c === 'ios-tab') return [T, note(t('pIosP')) + `<ol class="p-steps"><li><span>${esc(t('pIos1'))} <button class="textbtn p-in" type="button" data-pa="a2hs">${esc(t('pIosHow'))}</button></span></li><li><span>${esc(t('pIos2'))}</span></li><li><span>${esc(t('pIos3'))}</span></li></ol>` + codeBox(cur.c) + btn('copycode', 'pCopyCode'), 1];
        return [T, (cur.k === 'd' ? art('c/invite') : bigFace(cur)) + note(t(cur.k === 'd' ? 'pAccDevP' : 'pAccP')) + (st || cur.k === 'd' ? '' : idForm()) + '<div class="p-out">' + (c === 'ok' ? '' : warnBox(why(c))) + '</div>' + (c === 'ok' && !pushOn() ? btn('accept', 'pOn') : pushOn() ? btn('accept', cur.k === 'd' ? 'pAccDevGo' : 'pHubAdd') : '') + (c === 'ok' && pushOn() ? '' : `<button class="${c === 'ok' ? 'textbtn a2-hide' : 'btn primary lg wide'}" type="button" data-pa="acceptno">${esc(t('pNoPush'))}</button>`) + note(t('pPriv'), 'help'), 1]; },
      bad: () => ['pEnterT', warnBox(cur.msg, cur.msg === t('pBadCode') || cur.msg === t('pMany')) + btn('enter', 'pHubCode', 'ghost')],
      person: () => { cur.p = friend(cur.p?.i); if (!cur.p) return null; const m = missed.filter((y) => y.f === cur.p.i).pop(); return [who(cur.p), bigFace(cur.p) + (m ? note(t('pMissed', { at: hhmm(m.at) })) : '') + btn('call', 'pCall') + `<div class="rows room-acts">${item('photo', 'image', photoOf(cur.p) ? 'pPhotoNew' : 'pPhoto', 'pPhotoP')}${photoOf(cur.p) ? item('photodel', 'x', 'pPhotoDel') : ''}${item('me', 'sliders', 'pMe')}${item('drop', 'trash', 'pDrop')}${item('block', 'none', 'pBlock', 'pBlockP', ' danger')}</div>`, 1]; },
      me: () => { if (!st) return null; return ['pMeT', `<form class="room-form" novalidate>${idForm()}<button class="btn ghost wide" type="submit">${esc(t('pSave'))}</button></form><div class="p-out">${c === 'ok' || c === 'ios-tab' ? '' : warnBox(why(c))}</div><div class="rows"><button class="row row-switch" type="button" role="switch" aria-checked="${pushOn()}" data-pa="toggle"${c === 'ok' ? '' : ' disabled'}><span class="row-l"><b>${esc(t('pPush'))}</b><small>${esc(t('pPushP'))}</small></span><span class="switch" aria-hidden="true"></span></button></div>` +
        `<h3 class="sec-h">${esc(t('pDevs'))}</h3><div class="rows">${(st.d || []).map((d) => `<div class="row"><span class="row-l"><b>${esc(t('dv_' + d.t))}</b><small>${esc((d.me ? t('pDevHere') + ', ' : '') + t(d.on ? 'pOnV' : 'pOffV'))}</small></span>${d.me ? '' : `<button class="btn ghost sm" type="button" data-pa="dev" data-i="${d.i}">${esc(t('pDevDrop'))}</button>`}</div>`).join('')}${item('devnew', 'plus', 'pDevAdd', 'pDevAddP')}</div>` +
        (st.b?.length ? `<h3 class="sec-h">${esc(t('pBlocks'))}</h3><div class="rows">${st.b.map((p) => `<div class="row">${face(p, 32)}<span class="row-l">${esc(who(p))}</span><button class="btn ghost sm" type="button" data-pa="unblock" data-i="${p.i}">${esc(t('pUnblock'))}</button></div>`).join('')}</div>` : '') + note(t('pPriv'), 'help') + `<div class="rows room-acts">${item('wipe', 'trash', 'pWipe', '', ' danger')}</div>`]; },
    }, v = V[mode]?.(); if (!v) { if (x.isOpen()) x.close(); return; } title.textContent = v[2] ? v[0] : t(v[0]); body.innerHTML = v[1];
    const f = $('form', body); if (f) f.onsubmit = (e) => { e.preventDefault(); if (mode === 'enter') enter(); else saveMe(); }; const inp = $('#pNameIn') || $('#pCodeIn'); if (inp) inp.oninput = () => help(''); if (mode === 'enter' && !x.touch()) setTimeout(() => $('#pCodeIn')?.focus({ preventScroll: true }), 80);
  }
  const out = (s) => { const o = $('.p-out', body); if (o) { o.innerHTML = warnBox(s); o.scrollIntoView({ block: 'nearest' }); } };
  async function copy(s) { try { await navigator.clipboard.writeText(s); toast({ icon: 'check', text: t('pCopied'), dwell: 2600 }); } catch { toast({ kind: 'err', icon: 'alert', text: s, sticky: true, actions: [{ label: t('gotIt') }] }); } }
  let busyBtn = null; body.onclick = async (ev) => {
    const ico = ev.target.closest('[data-ico]'); if (ico) { cur.emo = ico.dataset.ico; $$('[data-ico]', body).forEach((y) => y.setAttribute('aria-pressed', String(y === ico))); return; }
    const b = ev.target.closest('[data-pa]'); if (!b || busyBtn) return; busyBtn = b; b.classList.add('busy'); try { await press(b.dataset.pa, b); } finally { b.classList.remove('busy'); busyBtn = null; }
  };
  async function press(a, b) {
    if (a === 'add' || a === 'enter' || a === 'me') { if (a === 'enter' && location.pathname === '/add') history.replaceState({}, '', '/'); mode = a; draw(); }
    else if (a === 'room') { x.close(true); x.newRoom(); }
    else if (a === 'make' || a === 'devnew') { let d = {}; if (!st) { d = id(); if (!d) return; } if (!newKey()) return out(t('pNoStore')); const r = await api('invite', { ...d, t: dev(), k: a === 'make' ? 'f' : 'd' }); if (r.e) return out(say(r.e)); mode = a === 'make' ? 'code' : 'devcode'; cur = { c: r.c }; draw(); }
    else if (a === 'send') { const url = `${location.origin}/add#${fmt(cur.c)}`; if (x.touch() && navigator.share) { try { await navigator.share({ title: 'Glass', text: t('pShareText', { code: fmt(cur.c) }).replace(/\u00a0/g, ' '), url }); return; } catch (e) { if (e?.name === 'AbortError') return; } } await copy(url); }
    else if (a === 'photo') { const p = cur.p, m = await import('./photopick.js?v=1').catch(() => null); if (!m) return out(t('pNet')); const r = await m.pickPhoto({ t, svg, host: body, title }); if (r && !setPhoto('p:' + p.i, r)) toast({ kind: 'err', icon: 'alert', text: t('pNoStore'), dwell: 5000 }); mirror(); render(); if (mode === 'person') { cur = { p }; draw(); } }
    else if (a === 'photodel') { setPhoto('p:' + cur.p.i); mirror(); render(); draw(); }
    else if (a === 'copycode') await copy(fmt(cur.c));
    else if (a === 'a2hs') { x.close(true); x.a2hs(); }
    else if (a === 'paste') { try { const s = await navigator.clipboard.readText(); $('#pCodeIn').value = readCode(s) ? fmt(readCode(s)) : s.slice(0, 200); help(''); } catch { $('#pCodeIn').focus(); } }
    else if (a === 'push' || a === 'toggle') { if (a === 'toggle' && pushOn()) { await pushOff(); return draw(); } let r = await allow(); if (r === 'ok') r = await subscribe(); if (!$('.p-self', body) && mode !== 'me') return; if (r === 'ok') { if (mode === 'me') draw(); else $('.p-self', body).innerHTML = note(t('pOnDone')); } else if (mode === 'me') { draw(); out(why(r)); } else $('.p-self', body).innerHTML = warnBox(why(r)); }
    else if (a === 'accept' || a === 'acceptno') accept(a === 'accept');
    else if (a === 'call') { const p = cur.p; x.close(true); dial(p); }
    else if (a === 'drop' || a === 'block') { const p = cur.p, r = await api(a, { i: p.i }); if (!r.e && a === 'block') { setPhoto('p:' + p.i); mirror(); } if (r.e) return toast({ kind: 'err', icon: 'alert', text: say(r.e) }); clearMissed(p.i); x.close(); toast({ icon: a === 'drop' ? 'trash' : 'none', text: t(a === 'drop' ? 'pGone' : 'pBlocked', { name: p.n }), dwell: 10000, actions: a === 'drop' ? [{ label: t('pUndo'), primary: true, run: () => api('undo') }] : [] }); }
    else if (a === 'dev') { await api('dev', { i: b.dataset.i }); draw(); } else if (a === 'unblock') { await api('unblock', { i: b.dataset.i }); draw(); }
    else if (a === 'wipe') x.ask('pWipeT', 'pWipeP', 'pWipeY', 'pWipeN', async () => { const r = await api('wipe'); if (r.e && r.e !== 'who') return toast({ kind: 'err', icon: 'alert', text: say(r.e) }); if (st) await forget(); x.close(); toast({ icon: 'check', text: t('pWiped'), dwell: 5000 }); });
  }
  async function saveMe() { const d = id(); if (!d) return; const r = await api('set', d); if (r.e) return out(say(r.e)); x.setName(d.n); document.activeElement?.blur?.(); toast({ icon: 'check', text: t('pSaved'), dwell: 2200 }); }
  async function enter() { const c = readCode($('#pCodeIn').value); if (!c) return help('pShortCode'); const b = $('[type=submit]', body); b.classList.add('busy'); const ok = await invitation(c); b.classList.remove('busy'); if (ok !== true) { help(ERR[ok] || 'pNet'); } }
  async function invitation(c, open) { // an invitation was opened (by the link: open = true) or typed in
    const r = await api('peek', { c }); if (r.e) { if (!open) return r.e; show('bad', { msg: say(r.e) }); return r.e; } if (r.own) { if (!open) return 'own'; show('bad', { msg: t('pOwn') }); return 'own'; } const d = { c, ...r.who, k: r.k }; show('accept', d); return true;
  }
  async function accept(withPush) {
    let d = {}; if (!st && cur.k !== 'd') { d = id(); if (!d) return; } const c = cur.c, k = cur.k; if (withPush && !pushOn()) { const p = await allow(); if (p !== 'ok') { draw(); return; } } if (!newKey()) return out(t('pNoStore'));
    const r = await api('accept', { c, ...d, t: dev() }); if (r.e) return out(say(r.e)); if (location.pathname === '/add') history.replaceState({}, '', '/'); if (k === 'd') { line?.close(); if (!S.name) x.setName(st.me.n); } x.close();
    toast({ icon: 'check', text: k === 'd' ? t('pSaved') : t('pAdded', { name: r.f.n }), dwell: 5000 }); if (withPush) { const p = await subscribe(); if (p !== 'ok') toast({ kind: 'err', icon: 'alert', text: why(p), dwell: 9000 }); } render();
  }

  // ---- the line: while a page is open, a call shows at once and the caller hears what became of it
  let line = null, lineT = 0, lineN = 0, heard = 0;
  function connect() {
    clearTimeout(lineT); if (!key || !st) return; const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); line = ws; heard = Date.now();
    ws.onopen = () => ws.send(JSON.stringify({ type: 'line', key, vis: !document.hidden, busy: S.live }));
    ws.onmessage = (e) => { heard = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'line-ok') lineN = 0; else if (m.type === 'line-no') api('me'); else if (m.type === 'line-people') { if (m.add && !S.live) toast({ icon: 'check', text: t('pAdded', { name: m.add.n }), dwell: 6000 }); api('me').then(() => { if (m.add && x.isOpen() && mode === 'code') x.close(); }); } else if (m.type === 'ring') ringing(m); else if (m.type === 'ring-end') ringEnd(m); else if (m.type === 'ring-out') ringOut(m); };
    ws.onclose = () => { if (line !== ws) return; line = null; if (key && st) lineT = setTimeout(connect, Math.min(60000, 1500 * 2 ** lineN++) * (0.7 + Math.random() * 0.6)); };
  }
  const tell = (m) => { if (line?.readyState === 1) line.send(JSON.stringify(m)); }, status = () => tell({ type: 'line-st', vis: !document.hidden, busy: S.live });
  setInterval(() => { if (line?.readyState !== 1) return; if (Date.now() - heard > 60000) { try { line.close(); } catch {} const w = line; line = null; w.onclose = null; connect(); } else tell({ type: 'ping' }); }, 20000);
  document.addEventListener('visibilitychange', () => { status(); if (document.hidden) return hush(); if (st) { if (line?.readyState !== 1 || Date.now() - heard > 25000) { const w = line; line = null; if (w) { w.onclose = null; try { w.close(); } catch {} } lineN = 0; connect(); } loadMissed(); if (now && now.mode === 'in') { got(now); closeNote(now.f); melody(); } } });

  // ---- a call comes in
  let now = null, quiet = null; const over = new Set(), got = (m) => tell({ type: 'line-got', i: m.i, vis: !document.hidden, busy: S.live });
  function ringing(m) {
    if (over.has(m.i) || now?.i === m.i || quiet?.i === m.i) return; got(m); if (S.ringTap === m.i && !S.live) return; /* its notification was tapped: look() shows it, with one key */ if (S.live || m.q || !$('#lobby').hidden) return hint(m); // somebody who is in a call (or getting ready for one) is only told, quietly
    screen({ ...m, mode: 'in' }); if (!document.hidden) closeNote(m.f);
  }
  function hint(m) { if (quiet) x.dismiss(quiet.item); const a = [{ label: t('rNot'), run: () => { over.add(m.i); quiet = null; api('no', { i: m.i }); } }]; if (!S.live) a.push({ label: t('rYes'), primary: true, run: () => { quiet = null; answer(m); } }); quiet = { i: m.i, item: toast({ pic: face(m, 32), text: t('rQuiet', { who: who(m) }), sticky: true, actions: a }) }; }
  function screen(m) { // the whole screen: who it is, and two keys (one when the notification was tapped)
    now = m; const inn = m.mode === 'in' || m.mode === 'tap', sub = m.mode === 'back' ? t('rWas') + (m.at ? ', ' + hhmm(m.at) : '') : m.mode === 'over' ? t('rEnded') : t(m.wait ? 'rWaits' : 'rIn');
    const gone = m.mode === 'back' ? 'missed' : m.mode === 'over' ? 'ended' : '', key = (a, icon, l, cls) => `<button class="btn ring-key ${cls}" type="button" data-r="${a}"><i class="ring-o" aria-hidden="true">${svg(icon)}</i><span>${esc(t(l))}</span></button>`;
    dlg.innerHTML = `<div class="ring-in${m.mode === 'in' ? ' is-live' : ''}${gone ? ' is-gone' : ''}"><div class="ring-sky" aria-hidden="true"><i></i><i></i></div><p class="ring-top"><span>${esc(t('rKind'))}</span></p><div class="ring-face">${gone ? scene('s/' + gone, '', innerWidth >= 700) + face(m, 76) : ringed(m.e, photoOf(m))}</div>` +
      `<div class="ring-who" tabindex="-1"><h1 class="statement" id="ringN">${esc(m.n)}</h1><p class="lede">${esc(sub)}</p></div><div class="ring-keys">` + (m.mode === 'in' ? key('no', 'hangup', 'rNot', 'ring-no') + key('yes', 'cam', 'rYes', 'ring-yes') : (inn ? key('yes', 'cam', 'rYes', 'ring-yes') : key('back', 'cam', 'rBack', 'ring-yes')) + `<button class="textbtn" type="button" data-r="${inn ? 'no' : 'close'}">${esc(t(inn ? 'rLater' : 'rClose'))}</button>`) + '</div></div>';
    if (!dlg.open) dlg.showModal(); $('.ring-who', dlg).focus({ preventScroll: true }); live(`${m.n} ${sub}`); clearTimeout(m.t); if (m.mode === 'in') { melody(); m.t = setTimeout(() => ringEnd({ ...m, why: 'missed' }), 60000); }
  }
  function shut() { hush(); clearTimeout(now?.t); now = null; if (dlg.open) dlg.close(); seen(); }
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (now && now.mode !== 'in') shut(); }); // (Esc never declines a call by accident)
  dlg.addEventListener('close', () => { if (now) shut(); }); // (a browser may close it by itself: the call is then simply missed)
  dlg.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b || !now) return; const m = now, a = b.dataset.r; if (a === 'yes') { if (b.classList.contains('busy')) return; b.classList.add('busy'); hush(); answer(m, b); } else if (a === 'no') { over.add(m.i); api('no', { i: m.i }); closeNote(m.f); shut(); } else if (a === 'back') { shut(); const p = friend(m.f); if (p) dial(p); } else { clearMissed(m.f); shut(); } };
  async function answer(m, b) {
    over.add(m.i); hold($('.wreath', dlg), true); /* (it stands under this window and is seen when the window goes) */ const r = await api('answer', { i: m.i }); if (r.e || r.st !== 'go') drop(); if (r.e) { b?.classList.remove('busy'); over.delete(m.i); return toast({ kind: 'err', icon: 'alert', text: say(r.e), dwell: 6000 }); } closeNote(m.f);
    if (r.st !== 'go') { if (friend(m.f)) screen({ ...m, mode: 'over' }); else { shut(); toast({ icon: 'alert', text: t('rEnded'), dwell: 5000 }); } return; } clearMissed(m.f); shut(); if (!$('#lobby').hidden) $('#lobbyLeave').click(); if (!S.name) x.setName(st?.me?.n || t('guest')); x.label(r.room, r.f); x.join(r.room);
  }
  function ringEnd(m) { over.add(m.i); if (quiet?.i === m.i) { x.dismiss(quiet.item); quiet = null; } if (now?.i === m.i && (now.mode === 'in' || now.mode === 'tap')) { if (m.why === 'missed' && now.mode === 'tap') { over.delete(m.i); return; } shut(); } if (m.why === 'missed') addMissed(m); }
  // the melody: four soft notes up and down, again every three seconds. The Sounds switch in Settings turns it off; a page nobody has touched yet may not make a sound (a rule of browsers).
  let mel = 0, melG = null; function melody() {
    if (mel || !now || now.mode !== 'in' || document.hidden || !S.sounds) return; const play = () => { if (!S.sounds) return hush(); try { const ctx = x.audio(); if (!melG) { melG = ctx.createGain(); melG.connect(ctx.destination); } S.ringN = (S.ringN || 0) + 1; if (ctx.state === 'running') [[659.25, 0], [783.99, 0.22], [987.77, 0.44], [783.99, 0.78], [987.77, 1.0], [1174.66, 1.22]].forEach(([f, d]) => { const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + 0.03 + d; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.13, a + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a + 0.9); o.connect(g); g.connect(melG); o.start(a); o.stop(a + 1); }); } catch {} try { navigator.vibrate?.([350, 180, 350]); } catch {} }; play(); mel = setInterval(play, 3000);
  }
  function hush() { clearInterval(mel); mel = 0; try { melG?.disconnect(); } catch {} melG = null; try { navigator.vibrate?.(0); } catch {} }

  // ---- we are calling
  let outg = null; const outs = new Map(); // { p, room, st: dial | ring | coming | no | declined | in | off, c }
  function dial(p) { if (!p || S.live) return; const room = 'call-' + [...crypto.getRandomValues(new Uint8Array(24))].map((b) => B32[b & 31]).join(''); if (!S.name && st?.me?.n) x.setName(st.me.n); outg = { p, room, st: 'dial', lab: { ...p, dial: true } }; x.label(room, outg.lab); clearMissed(p.i); x.join(room); }
  async function ring() {
    const o = outg; o.st = 'ring'; paint(); const r = await api('ring', { to: o.p.i, room: o.room, seat: S.token }); if (outg !== o || o.st === 'in') return;
    if (r.cross) { x.leave(true); outg = null; return answer({ i: r.cross, f: o.p.i, n: o.p.n, e: o.p.e }); }
    if (r.e) { o.st = 'no'; paint(); toast({ kind: 'err', icon: 'alert', text: t(r.e === 'many' ? 'rMany' : r.e === 'gone' ? 'rNotMine' : 'rFail'), dwell: 7000 }); if (r.e === 'gone') { o.st = 'off'; paint(); api('me'); } return; }
    o.c = r.c; clearTimeout(o.t); o.t = setTimeout(() => { if (outg === o && o.st === 'ring') { o.st = 'no'; paint(); } }, (r.ms || 40000) + 4000); if (outs.has(r.c)) ringOut({ c: r.c, why: outs.get(r.c) });
  }
  function ringOut(m) { const o = outg; if (!o || o.c !== m.c) { outs.set(m.c, m.why); if (outs.size > 20) outs.delete(outs.keys().next().value); return; } if (o.st !== 'ring') return; clearTimeout(o.t); o.st = m.why === 'answered' ? 'coming' : m.why === 'declined' ? 'declined' : 'no'; paint(); if (o.st === 'coming') o.t = setTimeout(() => { if (outg === o && o.st === 'coming') { o.st = 'no'; paint(); } }, 30000); else live(t(o.st === 'no' ? 'rNo' : 'rDecl', { name: o.p.n })); }
  function drawWait(o) { // the picture over those words: the friend in the laurel ring while we call; nobody answers: the cat asleep on the telephone. The pictures of the whole screen are taken from the same few files
    const box = $('#waitArt'), k = !o ? 'waiting' : o.st === 'no' ? 'noanswer' : 'ring' + o.p.i + o.st.replace(/dial|coming/, 'ring') + photoOf(o.p).length; if (box.dataset.k === k || !S.live) return; box.dataset.k = k;
    box.innerHTML = !o ? scene('s/waiting', '', innerWidth >= 700 && innerHeight > 480) : o.st === 'no' ? scene('s/noanswer', '', innerWidth >= 700 && innerHeight > 480) + (lively() ? `<span class="twin-box twin-cat">${scene('s/noanswer', 'twin', innerWidth >= 700 && innerHeight > 480)}</span>` : '') : `<div class="wait-ring">${ringed(o.p.e, photoOf(o.p))}</div>`;
    if (o && o.st === 'ring' && !drawWait.cat) drawWait.cat = setTimeout(() => { if (outg !== o || o.st !== 'ring') return void (drawWait.cat = 0); const d = document.createElement('div'); d.innerHTML = scene('s/noanswer', '', innerWidth >= 700 && innerHeight > 480); drawWait.keep = d; }, 5000); // (nobody has answered for a while: the cat is fetched now, so it is there when it is its turn)
  }
  function paint() { // the words of the waiting screen; the ordinary ones come back when the friend has been here
    const w = $('#waiting'), h = $('h2', w), l = $('.lede', w), lr = $('.linkrow', w); let ag = $('#waitAgain'); const o = outg && S.live && S.room === outg.room && !['in', 'off'].includes(outg.st) ? outg : null; w.classList.toggle('calling', !!o); w.classList.toggle('is-live', !!o && ['dial', 'ring', 'coming'].includes(o.st)); drawWait(o);
    if (!o) { h.textContent = t('aloneTitle'); l.textContent = t(S.simple ? 'simpleAlone' : 'aloneLede'); lr.hidden = false; ag?.remove(); return; }
    const n = o.p.n, d = lang() === 'ru' ? dative(n) : n, on = o.st === 'dial' || o.st === 'ring'; h.textContent = on ? (d ? t('rCalling', { dat: d }) : t('rCallingX', { name: n })) : t({ coming: 'rComing', declined: 'rDecl' }[o.st] || 'rNo', { name: n }); l.textContent = t(on ? 'rCallingP' : { coming: 'rComingP', declined: 'rDeclP' }[o.st] || 'rNoP'); lr.hidden = on || o.st === 'coming';
    if (o.st === 'no' || o.st === 'declined') { if (!ag) { ag = document.createElement('button'); ag.className = 'btn primary'; ag.type = 'button'; ag.id = 'waitAgain'; ag.onclick = () => outg && ring(); lr.before(ag); } ag.textContent = t('rAgain'); } else ag?.remove();
  }
  addEventListener('gc-call', () => { // the page entered or left a call, or somebody came in
    status(); if (!S.live) { if (outg) { clearTimeout(outg.t); outg = null; paint(); } seen(); return; } if (!outg || !S.entered) return; if (S.room !== outg.room) { clearTimeout(outg.t); outg = null; return paint(); }
    if (peers.size) { clearTimeout(outg.t); outg.st = 'in'; outg.lab.dial = false; paint(); } else if (outg.st === 'dial') ring();
  });

  // ---- opened by a notification (or by an invitation)
  async function route(hash, typed) {
    let m; if ((m = /^#ring=([0-9a-f]{32})$/.exec(hash))) { S.ringTap = m[1]; return look(m[1]); } if ((m = /^#back=([0-9a-f]{20})\.([0-9a-f]{32})$/.exec(hash))) return look(m[2], m[1]);
    if (typed || location.pathname === '/add') { const c = readCode(' ' + decodeURIComponent(hash.replace(/^#/, ''))); if (c) await invitation(c, true); else show('bad', { msg: t('pBadCode') }); }
  }
  async function look(i, f) {
    if (now?.i === i && now.mode === 'in') return; const r = await api('look', { i }); if (r.e || r.st === 'over') S.ringTap = null; if (r.e) { if (r.e !== 'who') toast({ kind: 'err', icon: 'alert', text: say(r.e), dwell: 6000 }); return; } const p = r.f || friend(f) || friend(missed.find((y) => y.i === i)?.f);
    if (r.st !== 'over' && p) { over.delete(i); const c = { i, f: p.i, n: p.n, e: p.e, at: r.at, wait: r.st === 'wait' }; if (S.live) { if (quiet?.i !== i) hint(c); return; } if (r.st === 'ring') got(c); if (now?.i !== i) screen({ ...c, mode: 'tap' }); return; }
    if (S.live) return; if (p) screen({ i, f: p.i, n: p.n, e: p.e, at: missed.find((y) => y.i === i)?.at, mode: 'back' }); else toast({ icon: 'alert', text: t('rEnded'), dwell: 5000 });
  }
  navigator.serviceWorker?.addEventListener('message', (e) => { const m = e.data; if (m?.glass === 'open') { if (m.hash) route(m.hash); } else if (m?.glass === 'push') { if (m.k === 'ring' && !document.hidden && line?.readyState !== 1) look(m.i); else if (m.k !== 'ring') { over.add(m.i); if (now?.i === m.i && now.mode === 'in') shut(); loadMissed(); } } });
  addEventListener('storage', (e) => { if (e.key === 'gc-people' || e.key === 'gc-callkey' || e.key === 'gc-photos') { key = get('gc-callkey') || ''; try { st = JSON.parse(get('gc-people') || 'null'); } catch {} render(); if (key && !line) connect(); } });
  mirror(); if (key) { connect(); await loadMissed(); api('me').then(syncPush); } render();
  return { show: (m, tr, k) => show(m, {}, tr, k), route, words() { saveLang(); render(); paint(); if (x.isOpen()) draw(); if (now) screen(now); }, invitation: (c) => invitation(c, true), dial, get state() { return { st, outg, now, quiet, line: line?.readyState, missed }; } }; // (state: for the tests)
}
