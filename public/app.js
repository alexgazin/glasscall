// Glass client — peer-to-peer WebRTC mesh tuned for maximum quality.
import * as Fx from '/fx.js?v=1';
import * as Aud from '/audio.js?v=1';
import { Sfu, carried } from '/sfu.js?v=1';
import { createEngine, gain } from '/engine.js?v=1';
import { copyPlan, ownNeed, cleanWith, leastSeen, least } from '/engine.js?v=1';
import * as Mv from '/motion.js?v=1';
import { hero as drawnPair, med, photos, stk, stkName, stkSrc, hasStk, scene, scene2, cover, letterMed, drawLetter, ART, ART2 } from '/art.js?v=1';

// A browser can forbid its storage (cookies blocked: the very word localStorage throws) or have no room left (setItem throws). Things are then remembered until the page is closed, and every key goes on working.
for (const k of ['localStorage', 'sessionStorage']) try { window[k].getItem('gc-lang'); } catch { const m = new Map(); Object.defineProperty(window, k, { configurable: true, value: { getItem: (a) => m.get(a) ?? null, setItem: (a, v) => { m.set(a, String(v)); }, removeItem: (a) => { m.delete(a); } } }); }
const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const lostParts = {}, part = (u) => import(u + (lostParts[u] ? '&r=' + lostParts[u] : '')).catch((e) => { lostParts[u] = (lostParts[u] || 0) + 1; throw e; }); // a part of the page that is loaded later (some browsers remember a failed address for good: the next try asks under another one)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const UA = navigator.userAgent;
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_SAFARI = /AppleWebKit\//.test(UA) && !/Chrome\/|Chromium\/|Android/.test(UA); // (an app made of a page on a Mac has no "Safari/" in its name)
const IS_IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Three media conditions, nothing else: which keys the dock holds is decided by the pointer, never by the width
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const mTouch = matchMedia('(hover: none) and (pointer: coarse)');
const mNarrow = matchMedia('(max-width: 699.98px)'), mUpright = matchMedia('(max-width: 699.98px) and (orientation: portrait)');
const mShort = matchMedia('(max-height: 480px) and (min-width: 480px) and (orientation: landscape)');
const isTouch = () => mTouch.matches;
const sheetMode = () => (mShort.matches ? 'side' : mNarrow.matches ? 'bottom' : null); // how overlays are presented
const EASE_OUT = 'cubic-bezier(.23,1,.32,1)';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = (id, cls) => `<svg class="ic ${cls || ''}${id === 'spin' ? ' turns' : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
let liveBuf = [], liveT = 0;
const live = (text) => { // the one polite live region. Two messages at the same moment are read one after the other; while a question covers the page nothing outside of it is read, so the words are said inside
  if (!text) return; liveBuf.push(String(text)); if (liveT) return; const d = $('dialog[open]'); let l = d ? $('.sr-live', d) : $('#live'), ms = 30; if (!l) { l = document.createElement('div'); l.className = 'sr sr-live'; l.setAttribute('aria-live', 'polite'); d.append(l); ms = 120; }
  l.textContent = ''; liveT = setTimeout(() => { liveT = 0; l.textContent = liveBuf.join('. ').replace(/([.!?…])\. /g, '$1 '); liveBuf = []; }, ms);
};
document.documentElement.classList.add('js');
// Large text of the system or the browser. Every size here is in rem, so a browser's own setting already counts; an iPhone (Dynamic Type) and Chrome on Android tell theirs in ways of their own. Kept within what the screens can hold: a small phone up to 1.2x, a phone 1.35x, wider 1.5x.
function textSize() {
  const root = document.documentElement, was = root.style.getPropertyValue('--root'); root.style.removeProperty('--root'); const own = parseFloat(getComputedStyle(root).fontSize) / 16 || 1; let k = own; const e = document.createElement('i'); e.style.cssText = 'position:absolute;visibility:hidden;width:calc(100px*env(preferred-text-scale,1))'; root.append(e);
  try { k = Math.max(k, e.getBoundingClientRect().width / 100 || 1); if (IS_IOS && CSS.supports('font', '-apple-system-body')) { e.className = 'text-probe'; k = Math.max(k, parseFloat(getComputedStyle(e).fontSize) / 17 || 1); } } catch {} e.remove(); if (window.__textScale) k = window.__textScale; // (.text-probe is set in the font of the system: how large the person has chosen their letters; __textScale: for tests)
  const w = Math.min(screen.width, innerWidth), short = Math.min(innerHeight, w), max = w < 360 || mShort.matches ? 1.2 : short < 700 ? 1.35 : 1.5; k = Math.max(isTouch() ? 1 : 0.875, Math.min(max, k));
  const v = Math.abs(k - own) < 0.02 ? '' : (16 * k).toFixed(2) + 'px'; root.style[v ? 'setProperty' : 'removeProperty']('--root', v); root.classList.toggle('big-text', k > 1.08); root.style.setProperty('--tsi', (1 / k).toFixed(4)); return v !== was; // (--root: every rem is counted from it)
}
textSize(); addEventListener('resize', () => textSize()); addEventListener('pageshow', () => textSize()); document.addEventListener('visibilitychange', () => { if (!document.hidden && textSize() && !$('#call').hidden) layout(); });
const INSTALLED = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches; // opened from the Home Screen (iPhone calls it standalone or fullscreen, depending on the version)
if (INSTALLED) { document.documentElement.classList.add('installed');
  if (/iPhone|iPod/.test(navigator.userAgent)) { // the strip is measured against the screen itself. Once it was there the page stays as tall as the screen (`tall`): that is what makes WebKit give the strip back; `short` = it is missing now
    const R = document.documentElement, strip = () => { const up = innerHeight > innerWidth, g = up ? screen.height - innerHeight : 0, on = g >= 20 && g <= 90; if (on) { R.style.setProperty('--scr', screen.height + 'px'); R.classList.add('tall'); } R.classList.toggle('short', on); if (on) R.style.setProperty('--vgap', g + 'px'); else R.style.removeProperty('--vgap'); };
    strip(); addEventListener('resize', strip); addEventListener('pageshow', strip); setTimeout(strip, 1500); addEventListener('touchend', () => { if (scrollY && !document.activeElement?.matches?.('input, textarea')) scrollTo(0, 0); }, { passive: true }); }
  // the root is as tall as the real screen there (see --vgap in styles.css): it must never stay scrolled after the keyboard goes
  addEventListener('focusout', () => setTimeout(() => { if (scrollY && !document.activeElement?.matches?.('input, textarea')) scrollTo(0, 0); }, 120)); }

// ---------------- i18n ----------------
// «~» stands for a non-breaking space; {name} are placeholders. Verbs about other people are in the present tense, so nobody is given a gender.
const I18N = {
  ru: {
    title1: 'Звонки', title2: 'для своих.',
    homeLede: 'Ссылка, имя~— и~вы в~разговоре. Без~аккаунтов и~установки.',
    yourName: 'Ваше имя', namePh: 'Например, Саша', newCall: 'Создать звонок', haveCode: 'Войти по~коду',
    roomCode: 'Код комнаты', roomCodePh: 'Код из~приглашения', joinCode: 'Войти', back: 'Назад',
    langOther: 'English', toHomeAria: 'Glass, на главную',
    errName: 'Назовите себя: так вас увидят в~звонке.', errCode: 'Введите код комнаты или вставьте ссылку целиком.',
    noteBadLink: 'Такой комнаты нет. Проверьте ссылку или создайте новый звонок.',
    noteFull: 'В~комнате нет свободных мест. Попросите хозяина освободить место или создайте свой звонок.',
    waitStop: 'Не~ждать', knockAgain: 'Постучать ещё~раз', noteDeclined: 'Вас пока не~впустили.', noteDeclinedP: 'Напишите тому, кто вас позвал, или~постучите ещё~раз.', deniedNamesP: 'Попросите хозяина добавить вас или войдите под тем именем, которое он~знает.', noteLocked: 'Комната закрыта: хозяин пока никого не~впускает.',
    deniedNames: 'Вашего имени нет в~списке гостей этой комнаты.', deniedOther: 'Эта комната открыта в~другой вкладке этого браузера, и~она заняла ваше место. Закройте лишнюю вкладку или войдите заново.', passEmpty: 'Введите пароль комнаты.', protRestored: 'Защита комнаты сбросилась (например, после перезапуска сервера) и~включена снова.', protReset: 'Защита комнаты сбросилась. Включите её заново: «Ещё» › «Защита».', deniedMany: 'Слишком много попыток. Подождите минуту и~попробуйте снова.', deniedTaken: 'Не~удалось войти. Попробуйте ещё раз.',
    callKind: 'Видеозвонок', roomMine: 'Ваш звонок', roomAsked: 'Вас пригласили', titleHome: 'Glass — звонки для своих', titleEnded: 'Звонок окончен — Glass',
    leaveRoom: 'Выйти из~комнаты', and: 'и',
    mic: 'Микрофон', cam: 'Камера', speaker: 'Динамик', micAndCam: 'Микрофон и камера', micLevel: 'Уровень микрофона', default: 'По~умолчанию',
    devices: 'Звук и~камера', devDefault: 'По~умолчанию', effects: 'Эффекты', fxNone: 'Нет', fxOff: 'Без~эффекта',
    roomPass: 'Пароль комнаты', passOptPh: 'Необязательно', passOptHelp: 'Если задать пароль (не короче 6 символов), войти смогут только те, кто его знает.', passSet: 'Задан',
    join: 'Войти в~звонок', joinNoCam: 'Войти без~камеры',
    heard: 'Вас слышно', micSay: 'Скажите что‑нибудь', micTap: 'Коснитесь экрана', micClick: 'Щёлкните по~странице', micDead: 'Звука нет: откройте Glass заново', micWait: 'Включаем микрофон…', micNot: 'Нет~микрофона', micOffCap: 'Микрофон выключен', you: 'Вы',
    deniedTitle: 'Камера и~микрофон закрыты.',
    deniedHowChrome: 'Нажмите на~значок слева от~адреса сайта, разрешите камеру и~микрофон и~проверьте снова. Войти можно и~так: вы будете видеть и~слышать остальных.',
    deniedHowSafariMac: 'Safari › «Настройки для этого веб‑сайта» › разрешите камеру и~микрофон, затем проверьте снова. Войти можно и~так: вы будете видеть и~слышать остальных.',
    deniedHowIos: 'Нажмите на~значок слева от~адреса сайта › «Настройки веб‑сайта» › разрешите камеру и~микрофон. Войти можно и~так: вы будете видеть и~слышать остальных.',
    deniedHowIosOld: 'Нажмите «аА» в~адресной строке › «Настройки веб‑сайта» › разрешите камеру и~микрофон. Войти можно и~так: вы будете видеть и~слышать остальных.',
    deniedHowIosIn: 'Откройте «Настройки» телефона › этот браузер › разрешите «Камеру» и~«Микрофон», затем проверьте снова. Войти можно и~так: вы будете видеть и~слышать остальных.',
    deniedHowApp: 'Закройте Glass совсем и~откройте снова: телефон спросит ещё раз. Не~спросил? Настройки iPhone › Приложения › Safari › «Камера» и~«Микрофон». Войти можно и~так: вы будете видеть и~слышать остальных.',
    howIcon: 'Разрешить: значок слева от~адреса сайта.', howIos: 'Разрешить: значок слева от~адреса сайта › «Настройки веб‑сайта».', howIosIn: 'Разрешить: «Настройки» телефона › этот браузер › «Камера» и~«Микрофон».', howIosOld: 'Разрешить: «аА» в~адресной строке › «Настройки веб‑сайта».', howApp: 'Закройте Glass совсем и~откройте снова: телефон спросит ещё раз.', howMac: 'Разрешить: Safari › «Настройки для этого веб‑сайта».',
    camNo: 'Камера не~разрешена: вместо картинки будет ваша буква. {how}', camBusy: 'Камера занята другой программой: вместо картинки будет ваша буква. Закройте ту~программу и~нажмите на~камеру ещё раз.',
    micNo: 'Микрофон не~разрешён: вас не~слышно. {how}', micBusy: 'Микрофон занят другой программой: вас не~слышно. Закройте ту~программу и~нажмите на~микрофон ещё раз.', micNone: 'Микрофон не~найден: вас не~слышно.',
    retry: 'Проверить снова',
    noCamNote: 'Камера не~найдена. Вас будет слышно, вместо картинки~— ваша буква.',
    noMedia: 'Нет доступа к~камере и~микрофону. Войти можно и~так: вы будете видеть и~слышать остальных.',
    httpsOnly: 'Камере нужен защищённый адрес (https).', noRtc: 'Этот браузер не~умеет видеозвонки. Откройте ссылку в~Safari или~Chrome. Если на~iPhone включён режим блокировки, разрешите в~нём этот сайт.',
    roomLocked: 'Комната закрыта паролем. Его знает тот, кто вас позвал.',
    badPass: 'Пароль не~подошёл. Проверьте раскладку и~заглавные буквы.',
    callView: 'Звонок', waitingHost: 'Ждём, когда вас впустят…', waitNote: 'Хозяин комнаты видит ваш запрос. Как~только он ответит, вы войдёте.', waitEarly: 'Хозяина комнаты сейчас нет. Не~закрывайте страницу: когда он придёт, он увидит, что вы ждёте.', cancel: 'Отменить',
    dockAria: 'Управление звонком',
    tipMicOff: 'Выключить микрофон', tipMicOn: 'Включить микрофон', tipCamOff: 'Выключить камеру', tipCamOn: 'Включить камеру',
    flip: 'Сменить камеру', flipFront: 'Сменить камеру: сейчас фронтальная', flipBack: 'Сменить камеру: сейчас основная', flipNeedCam: 'Сменить камеру: сначала включите камеру',
    share: 'Показать экран', shareStop: 'Остановить показ', reactions: 'Реакции', chat: 'Чат', moreBtn: 'Ещё', leave: 'Выйти из~звонка',
    mvJoin: 'Продолжить здесь', mvNet: 'Нет связи с~сервером, код ещё не~проверен. Проверьте интернет и~попробуйте ещё раз.', mvHint: 'Звонок перейдёт на~это устройство, а~на~компьютере закончится. Остальные не~заметят.', mvHintBack: 'Звонок вернётся сюда, а~на~телефоне закончится.', mvOld: 'Этот код больше не~действует. Покажите на~компьютере новый или войдите как обычно.', mvTitle: 'Звонок теперь на~телефоне', mvTitleM: 'Звонок теперь на~другом устройстве', mvHintBackM: 'Звонок вернётся сюда, а~на~другом устройстве закончится.', mvLede: 'Продолжайте там. Микрофон и~камера здесь выключены.', mvPages: 'Страницы урока ещё передаются туда: пока не~закрывайте эту вкладку.', mvBack: 'Вернуть звонок сюда', mvGone: 'Тот звонок уже закончился. Можно войти как обычно.',
    invite: 'Пригласить', inviteTip: 'Скопировать ссылку на~звонок', copied: 'Скопировано', hideUi: 'Скрыть панели',
    timerAria: 'Длительность звонка', recOn: 'Запись', weak: 'Слабая связь',
    people_one: '{n} участник', people_few: '{n} участника', people_many: '{n} участников', people_other: '{n} участника',
    liveMicOn: 'Микрофон включён', liveMicOff: 'Микрофон выключен', liveCamOn: 'Камера включена', liveCamOff: 'Камера выключена',
    liveFront: 'Фронтальная камера', liveBack: 'Основная камера', liveHandUp: 'Вы подняли руку', liveHandDown: 'Вы опустили руку', liveHandOther: '{name} поднимает руку',
    liveJoined: '{name} входит в~звонок', liveLeft: '{name} выходит из~звонка', liveCopied: 'Ссылка скопирована', liveSharing: 'Вы показываете экран',
    aloneTitle: 'Пока здесь только~вы.', aloneLede: 'Отправьте ссылку~— разговор начнётся, как~только кто‑нибудь войдёт.',
    showQr: 'QR‑код', showQrA: 'Показать QR‑код', copyLink: 'Скопировать ссылку', shareLink: 'Отправить ссылку',
    tileSelfAria: 'Ваше окно. Нажмите, чтобы смотреть на~себя. Перетащите в~любой угол или двигайте стрелками.', tileBackAria: 'Вернуться к: {name}. Перетащите в~любой угол или двигайте стрелками.',
    viewingSelf: 'Ваша камера', selfBack: 'Назад', selfBackAria: 'Вернуться к обычному виду', liveSelfOn: 'Показана ваша камера', liveSelfOff: 'Обычный вид',
    zoomL: 'Увеличение камеры', zm_optical: 'Оптика', zm_digital: 'Цифровой', zm_soft: 'мягко', zoomHud: 'Приближение', zoomIn: 'Приблизить', zoomOut: 'Отдалить', zoomReset: 'Сбросить до 1×', zoomPan: 'Двигайте картинку, чтобы выбрать кадр. Двумя пальцами — приблизить.', zoomHw: 'Приближает сама камера (оптика): чёткость не теряется. Двумя пальцами — быстрее.', zoomNoCam: 'Включите камеру, чтобы приблизить.',
    tileMicOff: 'микрофон выключен', tileCamOff: 'камера выключена', tileActions: 'Действия: {name}',
    stPinned: 'Закреплено', stHand: 'Рука поднята', stShare: 'Показывает экран', stWeak: 'Слабая связь', stTorn: 'Голос прерывается', stRec: 'Записывает',
    reconnecting: 'Переподключение…', boardEmpty: 'Доска пока пустая. Рисуйте пальцем, пером или мышью', boardEmpty0: 'Доска пока пустая.', connWait: 'Подключаем…', connFailT: 'Не~получается соединиться', connFailS: 'Не~соединиться', connFail: 'Выключите VPN или переключитесь с~Wi-Fi на~мобильную сеть, и~наоборот.', backSoon: '{name} возвращается…', connRetry: 'Повторить', cands: 'Каналы', paused: 'Слабая связь~— видео на~паузе', pausedSub: 'Звук идёт', fxHeavy: 'Эффект слишком тяжёлый для этого устройства: картинка идёт рывками', fxHeavyOff: 'Выключить', shareSlow: 'Связь слабая: у других экран обновляется реже. Листайте помедленнее', vStalled: 'Видео остановилось', vNoDecode0: 'Видео не запускается', vNoDecode: 'Видео от {name} не запускается. Попробуйте ещё раз.',
    pin: 'Закрепить', unpin: 'Открепить', fit: 'Кадр целиком', fill: 'Во~весь экран', snap: 'Сделать снимок',
    scrWait: 'Экран пока не~дошёл, просим ещё раз…', scrStop: 'Экран замер, запускаем снова…', scrNone: '{name} пока не~видит ваш экран. Отправляем ещё раз.', scrSoon: 'Экран загружается…', scrSlow: 'Связь слабая: экран ещё загружается…', scrSlowP: 'Связь слабая: {name} получает ваш экран медленно. Подождите несколько секунд.', shNo: 'Показ экрана не~начался. Попробуйте ещё раз.', shNoSys: 'Компьютер не~разрешает браузеру показывать экран. Откройте «Системные настройки» › «Конфиденциальность и~безопасность» › «Запись экрана», включите браузер и~перезапустите его.', shNoPic: 'Браузер не~отдаёт картинку экрана. Выберите окно ещё раз.', shAgain: 'Выбрать окно', shFilm: 'Выберите вкладку с~фильмом и~проверьте внизу окна, что звук вкладки включён.', shFilmOk: 'Фильм идёт со~звуком. В~плеере поставьте громкость на~максимум, а~тише сделайте на~самом компьютере. Лучше в~наушниках.', shFilmMute: 'Звука нет: собеседник услышит фильм только через ваш микрофон. Выберите вкладку с~фильмом и~включите внизу звук вкладки.', shFilmTab: 'Выбрать вкладку', shFilmNo: 'Этот браузер показывает экран без звука. Чтобы фильм было слышно, откройте звонок в~Chrome на~компьютере.', shFilmYes: 'Показать без звука', shSaf: 'Ответьте на~вопрос Safari. Если потом Mac попросит выбрать, наведите мышь на~нужное окно или экран и~нажмите кнопку на~нём.', shSafNo: 'Safari не~дал показать экран. Если он ни~о~чём не~спросил, откройте «Safari» › «Настройки» › «Веб-сайты» › «Общий экран» и~выберите для этого сайта «Спрашивать».',
    fitHint: 'Двойное касание делает то~же самое.', sharesScreen: '{name} показывает экран',
    presentTitle: 'Вы показываете экран.',
    presentLede: '{who} {see} {what}. Здесь показ не~выводится, чтобы картинка не~повторялась сама в~себе.',
    presentLedeAlone: 'Пока вы здесь одни. Здесь показ не~выводится, чтобы картинка не~повторялась сама в~себе.',
    seeOne: 'видит', seeMany: 'видят', surfMonitor: 'весь ваш экран', surfWindow: 'ваше окно', surfTab: 'вашу вкладку',
    shareOther: 'Показать другое окно', shareTime: 'Идёт {t}', shareStopped: 'Показ остановлен',
    anDraw: 'Рисовать', anDrawTip: 'Рисовать на экране', anBar: 'Инструменты рисования', anTools: 'Инструмент', anPen: 'Перо', anHl: 'Маркер', anLaser: 'Указка: след исчезает', anEllipse: 'Овал: обвести', anRect: 'Прямоугольник', anArrow: 'Стрелка', anErase: 'Ластик: стирает ваши линии',
    anColor: 'Цвет', anColorN: 'Цвет {n}', anWidth: 'Толщина', anWidthN: 'Толщина {n}', anUndo: 'Отменить', anClear: 'Стереть мои линии', anClearAll: 'Стереть всё', anPerm: 'Все могут рисовать', anDone: 'Готово',
    anEraseAll: 'Ластик: стирает любые линии', anClearAsk: 'Стереть всё?', anClearAskMine: 'Стереть мои?', anClearLine: 'Стереть всё? Нажмите ещё раз.', anClearLineMine: 'Стереть ваши линии? Нажмите ещё раз.',
    anCleared: 'Ваши линии стёрты', anClearedAll: 'Всё стёрто', anRestore: 'Вернуть', anRestoreFail: 'Вернуть не получилось: прошло слишком много времени или нет связи.',
    anNoNet: 'Сейчас нет связи, поэтому ничего не изменилось. Попробуйте, когда она вернётся.', anObjFull: 'Надписей и наклеек уже очень много. Удалите лишние, чтобы добавить новую.', anQuota: 'У вас много линий: самые старые скоро начнут стираться.', anEvicted: 'Самые старые ваши линии стёрты: их стало слишком много.', anHint: 'Можно рисовать на экране', marksT: 'Пометки', marksNone: 'Пока ничего. Когда ученик отметит что-то на вашем экране, оно появится здесь.', marksMap: 'Карта пометок: куда ученики рисовали на вашем экране', pvHintMap: 'Вы показываете весь экран, и Glass виден на нём же, поэтому здесь не картинка, а карта: линии и список пометок.', mapPos: '{v}{h}', posT: 'вверху', posM: 'посередине', posB: 'внизу', posL: ' слева', posC: '', posR: ' справа', monT: 'Glass на другом мониторе', monHint: 'Если вы показываете весь экран, а Glass открыт на другом мониторе, включите: вы увидите свой показ вживую.', dmMon: 'Второй монитор', secShow: 'Показ экрана', shHint: 'Для чёткого текста выберите окно или вкладку, а не весь экран.', shBoard: 'Доска', shMon: 'Показан весь экран: на телефоне текст будет мельче. Лучше окно или вкладка.', shOther: 'Другое окно', dmBoard: 'Доска вместо показа', inkTitle: '{name} рисует', pageNew: 'Новая страница', pageClear: 'Стереть пометки', pageKeep: 'Оставить', pageAria: 'Показ сменился. Стереть пометки или оставить?', dmNew: 'Стереть все пометки', anHintTouch: 'Можно рисовать на экране. Двумя пальцами — увеличить.', anSee: 'Показать всем это место', anSeeDone: 'Показано', anSeeGot: '{name} показывает это место', anUndoOther: 'Это уже изменил другой участник.', anShape_line: 'Ровная линия', anShape_ellipse: 'Ровный овал', anShape_rect: 'Ровный прямоугольник', anShape_triangle: 'Ровный треугольник', pzRow: 'Поставить показ на паузу', pzChip: 'Пауза', pzT: 'Показ на паузе. Все видят последнюю картинку, а не ваше окно.', pzSee: 'Показ на паузе', pzGo: 'Продолжить показ', pzFail: 'Не получилось поставить на паузу: картинка ещё не готова. Попробуйте ещё раз.', pzOff: 'Показ продолжается', anZoomReset: 'Вернуть масштаб 1×', anMore: 'Ещё', anPermMe: 'Только я рисую', stopAsk: 'Пометки пропадут. Остановить?', stopYes: 'Остановить', stopNo: 'Отмена',
    anPermOn: 'Теперь рисовать могут все.', anPermOff: 'Теперь рисует только ведущий.', anOldHost: 'У ведущего старая версия страницы: ваши рисунки он не увидит.', anOldViewer: '{names}: старая версия страницы, рисунки не видны.',
    // the desk (the lesson screen): one narrow panel beside the picture
    deskAria: 'Показ', chatEarlier: 'Показать ранние сообщения', dmMotion: 'Плавное видео', motionOn: 'Режим «видео»: движение плавное, мелкий текст чуть мягче. Выключите, когда снова показываете текст.', motionOff: 'Режим «текст»: чёткие буквы.', deskLbl: 'Урок', deskMenuLbl: 'Меню урока', deskChipShare: 'Показ', deskChipBoard: 'Доска', deskChipWatch: 'Показ экрана', deskMenuT: 'Показ', deskInvite: 'Пригласить', dkTab: 'Показ: вкладка', dkWin: 'Показ: окно', dkMon: 'Показ: весь экран', dkWatch: '{name} показывает экран', dkBoard: 'Доска',
    dmHidePic: 'Скрыть картинку', dmShowPic: 'Показать картинку', dmSave: 'Сохранить как картинку', dmFull: 'Картинка на весь экран', dmFaces: 'Лица', fLarge: 'Крупно', fNorm: 'Обычно', fHide: 'Скрыть', foldPanel: 'Свернуть панель', unfoldPanel: 'Развернуть панель',
    deskNoDraw: 'Рисует только ведущий', deskPicOff: 'Картинка скрыта: рисунки собеседников вы здесь не увидите.',
    // wave 2: text, stickers, lesson helpers, moderation
    anText: 'Надпись: напечатать текст', anStickers: 'Наклейки', anStickStar: 'Звезда', anStickTick: 'Галочка', anStickCross: 'Крестик', anTextAria: 'Текст надписи', anTextPh: 'Напишите здесь', anTextEdit: 'Правка надписи', anTextDel: 'Удалить надпись',
    anObjBar: 'Выбранная надпись или наклейка', anObjEdit: 'Править текст', anObjSmaller: 'Меньше', anObjBigger: 'Больше', anObjRotL: 'Повернуть влево', anObjRotR: 'Повернуть вправо', anObjDel: 'Удалить', anObjClose: 'Снять выбор', anObjDeleted: 'Удалено',
    anSelText: 'Выбрана надпись: {t}', anSelStick: 'Выбрана наклейка: {n}', anCanvasAria: 'Пометки на странице: линий {n}, надписей {t}, наклеек {s}', anTextsAria: 'Надписи на странице',
    anTimer: 'Таймер', anTimerEx: 'У всех пойдёт обратный отсчёт', anPollEx: 'Вопрос задайте голосом', anPollOpt: '{n} варианта', anPollCap: 'Ответьте на вопрос учителя', anPollFold: 'Свернуть опрос', anPollUnfold: 'Открыть опрос', anPollFoldT: 'Опрос: ответить', anPollFoldA: 'Опрос: ваш ответ {l}', anTimerBtn: '{n} мин', anTimerStarted: 'Таймер запущен: {t}', anTimerStop: 'Остановить таймер', anTimerEnd: 'Время вышло', anTimerAria: 'Таймер, осталось {t}', anTimerStopX: 'Остановить таймер',
    anPoll: 'Опрос', anPollN: 'Быстрый опрос', anPollStartAria: 'Начать опрос', anPollN2: 'Опрос: 2 варианта', anPollN3: 'Опрос: 3 варианта', anPollN4: 'Опрос: 4 варианта', anPollAnswered: 'Ответили {n} из {m}', anPollHintLead: 'Задайте вопрос голосом: ученики ответят кнопками', anPollMineL: 'Ваш ответ:', anPollMine: 'Ваш ответ: {l}', anPollClosed: 'Опрос закрыт', anPollStartedLead: 'Опрос начался. Задайте вопрос голосом', anPollEnd: 'Закрыть опрос', anPollAria: 'Опрос: выберите ответ', anPollLetter: 'Ответ {l}', anPollResult: 'Итоги опроса', anPollClose: 'Закрыть опрос', anLessonAria: 'Урок',
    anMuteShort: 'Отключить', anUnmuteShort: 'Включить', anPeople: 'Кто рисует', anPeopleNone: 'Других участников нет', anMuteBtn: 'Отключить рисование: {name}', anUnmuteBtn: 'Включить рисование: {name}', anRemoveBtn: 'Стереть пометки: {name}', anMarksOf: 'Стёрты пометки: {name}', anMuted: 'Ведущий отключил вам рисование', anMutedShort: 'Рисование отключено', anMutedOn: 'Вам отключили рисование', anUnmutedOn: 'Вам снова можно рисовать', anOutbox: 'Нет связи: пометок в очереди {n}', anRemovedMine: 'Ведущий стёр ваши пометки', anMutedTag: 'не рисует',
    inkNote: '{name} рисует…', pvAria: 'Ваш показ экрана', anRedo: 'Вернуть', anWidthThin: 'тонкая', anWidthMid: 'средняя', anWidthThick: 'толстая',
    film: 'Смотрим вместе', fmOverT: 'Закончить просмотр?', fmOverP: 'Чтобы открыть доску, видео нужно закончить. Оно закроется у~всех.', fmOverS: 'Чтобы показать экран, видео нужно закончить. Оно закроется у~всех.', fmOverY: 'Закончить просмотр', fmOverN: 'Смотреть дальше', gmFilmP: 'Видео займёт место игры: она закончится у~всех.', pipNone: 'Сейчас показать некого: камеры выключены.',
    games: 'Игры', gmLost: 'Связь прерывалась, и~игра закончилась. Можно начать новую.', fmLost: 'Связь прерывалась, и~видео закрылось. Включите его ещё раз.', gpRow: 'Общее фото', gmOverT: 'Закончить игру?', gmOverP: 'Чтобы открыть доску, игру нужно закончить. Она закроется у~всех.', gmOverS: 'Чтобы показать экран, игру нужно закончить. Она закроется у~всех.', gmOverY: 'Закончить игру', gmOverN: 'Играть дальше', gmNoLoad: 'Не~загрузилось. Проверьте связь и~попробуйте ещё раз.',
    words: 'Слова', myWords: 'Мои слова', saveFail: 'Файл не~получилось сохранить', fileOpened: 'Файл открыт в~новой вкладке: сохраните его оттуда', fileDownloaded: 'Файл отправлен в~загрузки браузера',
    imgFail: 'Картинку сделать не получилось', imgDownloaded: 'Картинка отправлена в загрузки браузера', imgOpened: 'Картинка открыта в новой вкладке: нажмите на неё и удержите, чтобы сохранить', imgNoFrame: 'Пока нет кадра для картинки',
    faceZoomAria: 'Увеличение камеры',
    boardTitle: 'Доска', boardOpen: 'Доска', boardCloseRow: 'Закрыть доску', boardClose: 'Закрыть доску', boardBy: 'Открыта: {name}', boardOpened: 'Доска открыта: {name}', boardEnded: 'Доска закрыта', boardSub1: 'Рисуют все', boardSub0: 'Рисует только ведущий',
    pvTag: 'Так другие видят ваш экран', pvShow: 'Показать превью', pvHide: 'Скрыть превью', pvHintBig: 'Это ваш показ вживую. Всё, что рисуют другие, видно здесь; можно рисовать и самим.', pvHintSmall: 'Показан весь экран или окно с этой страницей: превью уменьшено, чтобы картинка не повторялась сама в себе.', pvHintOff: 'Превью скрыто: рисунки собеседников вы здесь не увидите.', pvNag: '{name} рисует на вашем показе.',
    statsAlone: 'В комнате пока только вы. Качество связи появится, когда кто-нибудь войдёт.',
    stats: 'Связь и~качество', statsGood: 'Хорошая', statsWeak: 'Слабая',
    rec: 'Запись звонка', view: 'Вид', viewGrid: 'Сетка', viewSpeaker: 'Докладчик', pip: 'Картинка в~картинке', caps: 'Субтитры',
    hand: 'Поднять руку', handDown: 'Опустить руку',
    chatEmptyT: 'Здесь пока тихо.', chatEmptyP: 'Сообщения видят все, кто в~звонке. Они исчезают, когда звонок заканчивается.',
    typeMsg: 'Сообщение', send: 'Отправить', close: 'Закрыть', newMsgs: 'Новые сообщения',
    msgFailed: 'Не~отправлено.', msgSending: 'Отправляется…', msgWait: 'Отправится, когда вернётся связь.', msgMany: 'Не~отправлено: за~минуту слишком много картинок и~файлов.', msgOld: 'Это сообщение уже нельзя изменить или удалить.', msgRetry: 'Повторить', openChat: 'Открыть чат',
    edited: 'изменено', msgDeleted: 'Сообщение удалено', msgMenu: 'Действия с~сообщением', actReply: 'Ответить', actCopy: 'Копировать', actEdit: 'Изменить', actDel: 'Удалить', actDelSure: 'Удалить у~всех?',
    rxMore: 'Другие реакции', quoteGo: 'К~исходному сообщению', replyTo: 'Ответ: {name}', editing: 'Редактирование', ctxCancel: 'Отменить', emoji: 'Эмодзи',
    typing1: '{a} печатает…', typingN: '{a} печатают…', typingMany: 'Несколько человек печатают…', mentionPick: 'Упомянуть', mentionToast: '{name} упоминает вас',
    unreadDiv: 'Непрочитанные сообщения', unrA: 'непрочитанных: {n}', chatLogA: 'Сообщения', liveRx: '{name}: {e}', liveShareEnd: '{name} больше не~показывает экран', liveHandLow: '{name} опускает руку', chatJoined: '{name} в~звонке', chatLeft: 'Участник {name} вышел', charsLeft: 'Осталось символов: {n}',
    fxEnh_frame: 'Лицо остаётся в~середине кадра, даже когда вы двигаетесь', fxEnh_light: 'Мягкий свет на~лице, если в~комнате темно',
    attach: 'Прикрепить', attPhoto: 'Фото', attFile: 'Файл', attAsFile: 'Как файл', attAsFileLong: 'Отправить как файл, без сжатия', attRemove: 'Убрать вложение', attImg: 'Изображение', attPrep: 'Готовлю фото…', attDrop: 'Отпустите, чтобы прикрепить',
    attBig: 'Файл больше 200~МБ: его нельзя отправить.', attEmpty: 'Файл пустой.', attGif: 'GIF уходит файлом, чтобы не потерять анимацию.', attImgFail: 'Фото не удалось сжать: оно уйдёт файлом.', attFlood: 'Слишком много вложений подряд.', attOne: 'Прикреплён первый файл: отправляйте по~одному.', attDir: 'Папку отправить нельзя: отправьте файлы по~одному или архивом.',
    imgFrom: 'Изображение от {name}', imgGone: 'изображение больше недоступно', imgOpen: 'Открыть изображение', imgWait: 'Изображение загружается', imgView: 'Просмотр изображения', actSave: 'Сохранить',
    fileAvail: 'Файл доступен, пока {name} в~звонке', fileAvailMe: 'Файл доступен, пока вы в~звонке и не закрыли вкладку', fileGone: 'Файл недоступен: {name} не~в~звонке', fileGoneMe: 'Файл больше недоступен', fileGet: 'Сохранить', fileAgain: 'Скачать ещё раз', fileCancel: 'Отмена', fileRetry: 'Повторить',
    fileConnecting: 'Подключение…', fileProg: '{done} из {total} · {pct}%', fileDone: 'Сохранено', fileFail: 'Не~удалось скачать', fileBusy: 'Отправитель занят, попробуйте через минуту.', fileCut: 'Файл пришёл не~полностью. Попробуйте ещё раз.',
    fileSavedNo: 'Сохранение отменено.', fileBig: 'На~этом устройстве можно скачать файл до~{max}. Откройте звонок на~компьютере.', fileWithdraw: 'Отозвать', fileWithdrawSure: 'Отозвать у~всех?', fileCard: 'Файл',
    dl_one: '{n} скачивает', dl_few: '{n} скачивают', dl_many: '{n} скачивают', dl_other: '{n} скачивают',
    fileGot: 'Файл получен', fileLeft: 'Файл «{name}» получен, но не~сохранён.', fileSave: 'Сохранить', fileSaveAgain: 'Сохранить ещё раз', fileOrig: 'Оригинал', fileGetOrig: 'Сохранить оригинал', fileSavedBy: 'Скачали: {n}', fileNoOne: 'Пока никто не скачал',
    fileGotShare: 'Нажмите «Сохранить»: откроется меню iPhone — «Сохранить в Файлы», «Сохранить изображение» или AirDrop.', fileGotAuto: 'Браузер мог сохранить файл в загрузки. Если его там нет, нажмите «Сохранить ещё раз».',
    fileInApp: 'Этот браузер внутри приложения не умеет сохранять файлы. Откройте звонок в Safari (меню с тремя точками, «Открыть в Safari») и скачайте файл там. Картинку можно удержать пальцем и выбрать «Сохранить».',
    verNew: 'Доступна новая версия', verHint: 'Вы вернётесь в эту комнату, переписка сохранится.', verHome: 'Обновление займёт пару секунд.', verNeed: 'Без неё доска, игры и~эффекты не~откроются. Вы~вернётесь в~эту комнату, переписка сохранится.', verGo: 'Обновить',
    modMute: 'Попросить выключить микрофон', modKick: 'Убрать из звонка…', modMuteAll: 'Заглушить всех', modMuteAsked: 'Просьба выключить микрофон отправлена: {name}', modMuteAllAsked: 'Всем отправлена просьба выключить микрофон',
    modMutedMe: 'Ведущий ({name}) выключил ваш микрофон. Включите его, когда будете говорить.', modMutedAll: 'Ведущий выключил микрофоны. Включите свой, когда будете говорить.',
    kickAsk: 'Убрать «{name}» из~звонка?', kickAskP: 'Вернуться из~того~же браузера человек не~сможет. Из~другого сможет, пока комната открыта для новых.', kickLock: 'Закрыть комнату', kickLocked: 'Комната закрыта: новые участники не~войдут. Открыть её можно в~«Ещё» › «Защита».', kickAwayP: 'Сейчас у~этого человека нет связи. Когда она появится, он сможет войти снова.', kickYes: 'Убрать', kickDone: '{name} убран из звонка', deniedRemoved: 'Ведущий убрал вас из этого звонка. В~эту комнату вернуться нельзя.', deniedWeak: 'Пароль слишком короткий: нужно не меньше 6 символов.',
    modNoProtect: 'Защиту комнаты меняет только тот, кто её создал.', modNoKick: 'Убирать из звонка может только тот, кто создал комнату.', passShort: 'Пароль: не меньше 6 символов.', passNone: 'У~этой комнаты сейчас нет пароля: войти может каждый, у~кого есть ссылка. Поставить пароль может тот, кто создал комнату.',
    notOwner: 'Вы не владелец комнаты.', newLink: 'Новая ссылка', newLinkCopied: 'Новая комната создана, ссылка скопирована. Отправьте её ученикам и войдите.', newLinkNo: 'Новая комната создана. Ссылка: {url}', hostNote: 'Ведущий здесь — {name}: он управляет доступом и может убирать участников. Чтобы вести урок самому, создайте новую ссылку.',
    szB: 'Б', szK: 'КБ', szM: 'МБ',
    searchOpen: 'Поиск по чату', searchClose: 'Закрыть поиск', searchPh: 'Найти в~чате', searchOf: '{i} из {n}', searchNone: 'Ничего нет', searchPrev: 'Предыдущее совпадение', searchNext: 'Следующее совпадение',
    settings: 'Настройки', devicesSec: 'Устройства', quality: 'Качество видео', qMax: 'Максимум', qBal: 'Баланс', qSave: 'Экономия',
    qHintUltra: '4K, если камера умеет, до~14~Мбит/с. Для одного‑двух собеседников и~быстрого интернета.',
    qHintMax: 'Лучшая картинка и~звук. Нужен хороший интернет.', qHintBal: 'Хорошая картинка, вдвое меньше трафика.', qHintSave: 'Для слабой связи и~мобильного интернета.',
    sharp: 'Максимальная чёткость', sharpHint: 'Резкость важнее плавности: для разговора лицом к~лицу.',
    sounds: 'Сигналы', soundsHint: 'Тихие сигналы: вход и выход участников, стук в~комнату, новое сообщение, поднятая рука.',
    shareOver: '{name} уже показывает экран. Ваш показ заменит его у всех. Показать свой экран?', shareOverB: 'Открыта доска ({name}). Ваш показ заменит её у всех. Показать свой экран?', shareOverYes: 'Показать свой', shareOverNo: 'Отмена', sessTaken: 'Теперь экран показывает {name}', sessTakenMe: 'Теперь все видят ваш экран', sessLost: 'Теперь показывает {name}, ваш показ остановлен', boardLost: 'Теперь показывает {name}. Доска вернётся после показа.',
    glow: 'Небо друга вокруг кадра', glowHint: 'Когда кадр показан целиком, вокруг него~— цвет неба за~окном друга.', thereAt: 'сейчас там~{t}',
    audioSec: 'Звук', denoise: 'Умное шумоподавление', denoiseHint: 'Убирает клавиатуру, вентилятор и~улицу. Для~музыки и~пения — «Студийный звук».',
    spatial: 'Пространственный звук', spatialHint: 'Голос слышен с~той стороны, где человек на~экране. Лучше в~наушниках.',
    studio: 'Студийный звук', studioHint: 'Без~обработки, стерео: для музыки и~хорошего микрофона. Только в~наушниках.',
    myPeople: 'Позвонить', peopleHub: 'Люди и~комнаты', personAdd: 'Добавить человека', myRooms: 'Мои комнаты', roomPerm: 'Постоянная комната', a2hsOpen: 'На~экран «Домой»', ncT: 'Связь', ncRun: 'Проверяем…', ncFail: 'Не~проверена',
    simpleT: 'Простой вид', simpleHint: 'В~звонке только три крупные кнопки со~словами: микрофон, камера, выход. Вернуться: «Обычный вид» вверху.', simpleOff: 'Обычный вид', simpleTitle: 'Звонок',
    simpleOffT: 'Вернуть обычный вид?', simpleOffP: 'Появятся все кнопки и~меню.', simpleOffY: 'Да, вернуть', simpleOffN: 'Оставить как есть', simpleLeaveT: 'Закончить разговор?', simpleLeaveY: 'Да, выйти', simpleLeaveN: 'Остаться',
    klMic: 'Слышно', klMicOff: 'Не~слышно', klCam: 'Видно', klCamOff: 'Не~видно', klFlip: 'Камера', klShare: 'Экран', klReact: 'Реакции', klChat: 'Чат', klMore: 'Ещё', klLeave: 'Выйти',   // (the words under the signs of the dock)
    kwMic: 'Микрофон', kwMicOff: 'Микрофон выключен', kwCam: 'Камера', kwCamOff: 'Камера выключена', kwLeave: 'Выйти', simpleAlone: 'Подождите немного: когда кто‑нибудь войдёт, он~появится здесь сам.',
    uiSec: 'Интерфейс', autoHide: 'Прятать панели',
    autoHideHintFine: 'Через несколько секунд без~движения мыши. Клавиша~H~— спрятать сразу.', autoHideHintTouch: 'Через несколько секунд. Коснитесь экрана, чтобы вернуть.',
    fxSeen: 'Так вас видят', fxRandom: 'Случайный', fxReset: 'Сбросить всё', fxRandomAria: 'Случайный эффект', fxResetAria: 'Сбросить все эффекты',
    fxKinds: 'Виды эффектов', fxCats: 'Категории', fxSearchL: 'Поиск эффектов', search: 'Поиск эффектов…',
    tabEnh: 'Улучшения', tabBg: 'Фон', tabFace: 'Лицо', tabMask: 'Реквизит', tabFilter: 'Фильтры', all: 'Все',
    fxFace: 'Покажите лицо в~кадре: маски и~эффекты лица следят за~ним.',
    fxLoading: 'Загружаем нейросети…', fxNoFace: 'Лицо не~найдено: сядьте ближе к~камере и~включите свет.', fxError: 'Не~удалось загрузить эффекты.', fxBgWait: 'Готовим фон. Пока вся картинка размыта.', fxBgFail: 'Фон не~загрузился. Картинка размыта целиком: комнату не~видно.', fxBgOff: 'Без фона', bgBad: 'Эту картинку браузер открыть не~может. Возьмите JPG или PNG.', fxNoCam: 'Включите камеру, чтобы увидеть эффект.', fxNoFilter: 'Не~поддерживается этим браузером', fxEmpty: 'Ничего не~найдено',
    dSlow: 'картинка идёт рывками.', manyWin: 'Звонок открыт в~нескольких окнах на~этом устройстве: они делят интернет и~процессор.', diagOkS: 'Всё в~порядке: картинка такая, какая нужна сейчас.',
    diagOk: 'Всё в~порядке: картинка идёт без~ограничений.',
    presentFaces: 'Камера остаётся включённой: собеседники видят и экран, и ваше лицо.', presentNoCam: 'Камера выключена. Включите её, чтобы собеседник видел и ваше лицо.', faceOld: '{names}: старая версия страницы, вместо лица видят только экран.',
    youSendScreen: 'Вы отправляете экран', theirScreen: 'Экран', shLevel: 'Экран на слабой связи', shLv1: 'меньше кадров', shLv2: 'ещё меньше кадров', shLv3: 'меньше кадров и размер', shLv4: 'минимум, чтобы текст читался',
    youSend: 'Вы отправляете', dCam: 'Ваша камера даёт', picture: 'Картинка', stream: 'Поток', codec: 'Кодек', eng: 'Движок', eng_enough: 'картинка чистая', eng_try: 'пробует добавить чёткости', eng_grow: 'ищет запас', eng_full: 'даёт максимум', eng_scene: 'лишние биты не~помогают', eng_line: 'линия сейчас не~даёт больше', eng_loss: 'бережёт от~потерь', eng_heat: 'бережёт устройство', eng_viewer: 'бережёт собеседника', eng_away: 'собеседник сейчас не~смотрит: шлём меньше', eng_tiny: 'у~собеседника небольшое окно: больше не~нужно', eng_theirs: 'устройство собеседника не~успевает: шлём меньше', eng_aways: 'сейчас никто не~смотрит: шлём меньше', eng_tinies: 'крупнее сейчас никому не~нужно', eng_screen: 'сначала экран: лицо шлём меньше', eng_chosen: 'так выбрано в~настройках качества', fitWin: 'по~размеру окна', fromYou: 'От~вас', delay: 'Задержка', loss: 'Потери', path: 'Путь',
    direct: 'Напрямую', relay: 'Через сервер', dBest: 'лучшая {n}', sideWay: 'Задержка через сервер', viaSfu: 'Через сервер группы', connecting: 'Подключаемся…', fr_one: '{n}~кадр/с', fr_few: '{n}~кадра/с', fr_many: '{n}~кадров/с', fr_other: '{n}~кадра/с', mbps: 'Мбит/с', ms: 'мс', swEnc: 'программный',
    dCpu: 'Процессор не~успевает кодировать: закройте тяжёлые вкладки и~приложения или выберите «Баланс».', dBw: 'Не~хватает канала: подключитесь по~кабелю или к~Wi‑Fi 5~ГГц, отключите VPN или выберите «Баланс».',
    dCamLow: 'Картинка мягкая: камера снимает в~{n}p. Можно выбрать другую камеру.', stGood: 'Связь хорошая', stBad: 'Связь слабая', stMore: 'Подробно', dCamMac: 'На Mac можно взять iPhone через «Камеру Continuity».', dFps: 'Камера снижает частоту кадров из‑за слабого света: добавьте свет спереди.',
    dRelay: 'Соединение идёт через сервер: это добавляет задержку и~режет качество. Попробуйте другую сеть.', dLoss: 'Теряются пакеты: проверьте Wi‑Fi, возможны помехи.',
    dPeerLow: 'присылает маленькую картинку (канал, процессор или камера на~той стороне).', dPeerCpu: 'процессор на~той стороне не~успевает кодировать. Пусть закроют тяжёлые вкладки или выберут «Баланс».',
    dPeerBw: 'на~той стороне не~хватает исходящего канала (Wi‑Fi, VPN?).', dPeerCam: 'камера на~той стороне отдаёт только', dPeerSends: 'присылает',
    dRes: 'Разрешение снижено под~нагрузку.', netWeak: 'Слабая связь: уменьшаем картинку, чтобы видео шло плавно.',
    dHeat: 'Телефон не~успевает (скорее всего нагрелся): картинка немного меньше, чтобы движение оставалось плавным. Вернётся сама.', dNet: 'Связь слабая: картинка временно уменьшена, чтобы видео не~зависало. Вернётся сама, когда канал восстановится.', linkLog: 'Скопировать журнал связи', linkLogNote: 'Цифры о~связи Glass сам передаёт на~свой сервер, чтобы находить сбои. Имён, названия комнаты, голоса, видео и~переписки в~них нет.', linkLogNone: 'Журнал пуст: в~этом браузере ещё не~было звонков. Откройте Glass там, где разговаривали', dVoice: 'голос прерывается, потеряно {n}~%.', dPeerNet: 'на~той стороне слабая связь, картинка временно уменьшена.',
    netPause: 'Очень слабая связь: видео на~паузе, звук остаётся. Вернётся само.', dCodec: 'Браузер не~принял наш порядок кодеков: работает его собственный выбор.',
    protect: 'Защита комнаты', protPassPh: 'Без~пароля', protPassHelp: 'Не короче 6 символов. Оставьте пустым, чтобы входить без~пароля.',
    protNames: 'Кого впускать', protNamesPh: 'Маша, Дима, Алекс', protNamesHelp: 'Имена через запятую. Пусто~— впускать всех.',
    approveRoom: 'Впускать вручную', approveHint: 'Новые гости ждут, пока вы их не~впустите.', hostBadge: 'Ведущий', presBack: '{name} переподключается…', reshareAsk: 'Вы показывали экран, пока страница не обновилась.', reshare: 'Показать снова', modGive: 'Передать ведущего…', giveAsk: 'Передать управление комнатой?', giveAskP: 'Ведущим станет {name}. Вы~останетесь в~звонке обычным участником.', giveYes: 'Передать', giveGot: 'Вам передали управление комнатой.', giveDone: 'Управление комнатой передано.', crThere: 'Вы~открыли эту комнату ещё в~одном окне или на~другом устройстве: управление сейчас там.', crHere: 'Управление комнатой снова здесь.', boardAll: 'Разрешить другим открывать доску', boardAllHint: 'Сейчас доску открываете только вы.', boardHostOnly: 'Доску открывает ведущий.', modNoAdmit: 'Впускать гостей может только тот, кто создал комнату.', modNoMuteAll: 'Заглушить всех может только тот, кто создал комнату.',
    lockRoom: 'Закрыть комнату', lockHint: 'Никто новый не~войдёт, пока вы её не~откроете.',
    protSave: 'Сохранить', protSaved: 'Защита сохранена',
    notifications: 'Уведомления', panelsAria: 'Меню и панели', wantsIn: 'хочет войти', admit: 'Впустить', deny: 'Отклонить',
    noCam: 'Камера недоступна: вас слышно, вместо картинки~— ваша буква.', camRetry: 'Повторить',
    snapFrame: 'В~рамке', snapSaved: 'Снимок сохранён.', snapReady: 'Снимок готов.', capIos: 'На~iPhone субтитры отнимают микрофон, поэтому они выключены.', weekIos: 'Браузер стирает данные сайта, если не~заходить на~него неделю. Чтобы люди и~комнаты не~пропали, добавьте Glass на~экран «Домой».', weekMac: 'Safari стирает данные сайта, если не~заходить на~него неделю. Чтобы люди и~комнаты не~пропали, добавьте Glass в~Dock: меню «Файл», «Добавить в~Dock».', snapTold: '{name} об~этом узнает.', snapTaken: '{name} делает снимок вашего видео.', snapNo: 'Видео ещё не~загрузилось.',
    recSaved: 'Запись сохранена в~«Загрузки».', recReady: 'Запись готова.', recSimple: 'Запись звонка идёт.', recStopIt: 'Остановить', flipNo: 'Другая камера сейчас занята или недоступна.', capOut: 'Субтитры выключены: распознавание речи сейчас недоступно.', recStarted: '{name} записывает звонок.',
    pipNo: 'Картинка в~картинке недоступна в~этом браузере.', capNo: 'Распознавание речи недоступно в~этом браузере или запрещено.',
    capHint: 'Субтитры включены. Речь распознаёт ваш браузер (Chrome отправляет звук в~Google).',
    copyFail: 'Не~удалось скопировать ссылку. Выделите адрес и~скопируйте вручную.', gotIt: 'Понятно', copyHere: 'Скопируйте адрес отсюда', linkShort: 'Ссылка', copyHereC: 'Скопируйте код отсюда',
    mutedTalk: 'Вы говорите, но микрофон выключен.', mutedTalkSp: 'Вы говорите, но микрофон выключен. Можно держать пробел, пока говорите.', holdOn: 'Говорите. Микрофон включён, пока держите пробел', darkRoom: 'Здесь темновато, вас плохо видно. Включить студийный свет?', darkYes: 'Включить', darkNo: 'Не нужно', saveChat: 'Сохранить чат', unmute: 'Включить',
    wsLost: 'Связь потеряна. Переподключаемся…', wsBack: 'Связь восстановлена.', backAgain: 'Нажмите «Назад» ещё раз, чтобы выйти из звонка.',
    tapRestore: 'Звук или видео остановились. Коснитесь, чтобы вернуть.', restore: 'Вернуть', camBack: 'Камера снова работает.', micBack: 'Микрофон снова работает.', camLost: 'Камера отключилась: её заняло другое приложение или она пропала.', micLost: 'Микрофон отключился: его заняло другое приложение или он пропал.',
    sfuOn: 'Большая комната: подключён общий сервер.', sfuOff: 'Снова напрямую между участниками.', sfuFail: 'Сервер для групп недоступен: переходим на~прямые соединения.', sfuAlone: 'Ваша сеть не~пропускает звук и~видео. Попробуйте мобильный интернет или другую сеть Wi‑Fi.',
    endedTitle: 'Звонок окончен.', endedMore: 'и~ещё~{n}', endedRoom: 'Комната открыта, пока в~ней кто‑то есть.', endedRoomOwn: 'Ваша комната остаётся открытой.',
    rejoin: 'Вернуться в~звонок', toHome: 'На~главную', guest: 'Гость',
  },
  en: {
    title1: 'Calls for', title2: 'your people.',
    homeLede: 'A link, a name, and you are talking. No accounts, nothing to install.',
    yourName: 'Your name', namePh: 'For example, Sasha', newCall: 'Start a call', haveCode: 'Join with a code',
    roomCode: 'Room code', roomCodePh: 'Code from the invitation', joinCode: 'Join', back: 'Back',
    langOther: 'Русский', toHomeAria: 'Glass, home',
    errName: 'Tell us your name: it is how the others will see you.', errCode: 'Enter the room code or paste the whole link.',
    noteBadLink: 'There is no such room. Check the link or start a new call.',
    noteFull: 'The room is full. Ask the host to free a place, or start a call of your own.',
    waitStop: 'Stop waiting', knockAgain: 'Knock again', noteDeclined: 'You haven’t been let in yet.', noteDeclinedP: 'Write to whoever invited you, or knock again.', deniedNamesP: 'Ask the host to add you, or join under the name they know.', noteLocked: 'The room is closed: the host is not letting anyone in for now.',
    deniedNames: 'Your name is not on the guest list of this room.', deniedOther: 'This room is open in another tab of this browser and that tab took your seat. Close the extra tab or join again.', passEmpty: 'Enter the room password.', protRestored: 'The room protection was reset (for example by a server restart) and is on again.', protReset: 'The room protection was reset. Turn it on again: More › Protection.', deniedMany: 'Too many attempts. Wait a minute and try again.', deniedTaken: 'Could not join. Please try again.',
    callKind: 'Video call', roomMine: 'Your call', roomAsked: 'You’re invited', titleHome: 'Glass — calls for your people', titleEnded: 'Call ended — Glass',
    leaveRoom: 'Leave the room', and: 'and',
    mic: 'Microphone', cam: 'Camera', speaker: 'Speaker', micAndCam: 'Microphone and camera', micLevel: 'Microphone level', default: 'Default',
    devices: 'Sound and camera', devDefault: 'Default', effects: 'Effects', fxNone: 'None', fxOff: 'No~effect',
    roomPass: 'Room password', passOptPh: 'Optional', passOptHelp: 'With a password (at least 6 characters), only people who know it can join.', passSet: 'Set',
    join: 'Join the call', joinNoCam: 'Join without a camera',
    heard: 'You can be heard', micSay: 'Say something', micTap: 'Tap the screen', micClick: 'Click the page', micDead: 'No sound: open Glass again', micWait: 'Starting the microphone…', micNot: 'No microphone', micOffCap: 'Microphone is off', you: 'You',
    deniedTitle: 'Camera and microphone are blocked.',
    deniedHowChrome: 'Click the icon to the left of the site address, allow the camera and microphone, then check again. You can also join as you are: you will see and hear the others.',
    deniedHowSafariMac: 'Safari › “Settings for This Website” › allow the camera and microphone, then check again. You can also join as you are: you will see and hear the others.',
    deniedHowIos: 'Tap the icon to the left of the site address › “Website Settings” › allow the camera and microphone. You can also join as you are: you will see and hear the others.',
    deniedHowIosOld: 'Tap “aA” in the address bar › “Website Settings” › allow the camera and microphone. You can also join as you are: you will see and hear the others.',
    deniedHowIosIn: 'Open the phone’s Settings › this browser › allow “Camera” and “Microphone”, then check again. You can also join as you are: you will see and hear the others.',
    deniedHowApp: 'Close Glass completely and open it again: the phone will ask once more. It did not? iPhone Settings › Apps › Safari › “Camera” and “Microphone”. You can also join as you are: you will see and hear the others.',
    howIcon: 'To allow it: the icon to the left of the site address.', howIos: 'To allow it: the icon to the left of the site address › “Website Settings”.', howIosIn: 'To allow it: the phone’s Settings › this browser › “Camera” and “Microphone”.', howIosOld: 'To allow it: “aA” in the address bar › “Website Settings”.', howApp: 'Close Glass completely and open it again: the phone will ask once more.', howMac: 'To allow it: Safari › “Settings for This Website”.',
    camNo: 'The camera is not allowed: your initial stands in for the picture. {how}', camBusy: 'Another program is using the camera: your initial stands in for the picture. Close that program and press the camera key again.',
    micNo: 'The microphone is not allowed: you cannot be heard. {how}', micBusy: 'Another program is using the microphone: you cannot be heard. Close that program and press the microphone key again.', micNone: 'No microphone found: you cannot be heard.',
    retry: 'Check again',
    noCamNote: 'No camera found. You will be heard; your initial stands in for the picture.',
    noMedia: 'No access to the camera and microphone. You can still join: you will see and hear the others.',
    httpsOnly: 'The camera needs a secure address (https).', noRtc: 'This browser cannot do video calls. Open the link in Safari or Chrome. If Lockdown Mode is on, allow this site in it.',
    roomLocked: 'This room has a password. The person who invited you knows it.',
    badPass: 'That password did not work. Check the keyboard layout and capitals.',
    callView: 'Call', waitingHost: 'Waiting to be let in…', waitNote: 'The host can see your request. You will be in as soon as they answer.', waitEarly: 'The host is not here yet. Keep this page open: when they come, they will see that you are waiting.', cancel: 'Cancel',
    dockAria: 'Call controls',
    tipMicOff: 'Turn microphone off', tipMicOn: 'Turn microphone on', tipCamOff: 'Turn camera off', tipCamOn: 'Turn camera on',
    flip: 'Switch camera', flipFront: 'Switch camera: front camera now', flipBack: 'Switch camera: back camera now', flipNeedCam: 'Switch camera: turn the camera on first',
    share: 'Share screen', shareStop: 'Stop sharing', reactions: 'Reactions', chat: 'Chat', moreBtn: 'More', leave: 'Leave the call',
    mvJoin: 'Continue here', mvNet: 'No connection to the server, the code is not checked yet. Check the internet and try again.', mvHint: 'The call moves to this device and ends on the computer. The others will not notice.', mvHintBack: 'The call comes back here and ends on the phone.', mvOld: 'This code no longer works. Show a new one on the computer, or join as usual.', mvTitle: 'The call is on your phone now', mvTitleM: 'The call is on your other device now', mvHintBackM: 'The call comes back here and ends on the other device.', mvLede: 'Go on there. The microphone and the camera here are off.', mvPages: 'The lesson pages are still on their way there: keep this tab open for now.', mvBack: 'Bring the call back here', mvGone: 'That call has already ended. You can join as usual.',
    invite: 'Invite', inviteTip: 'Copy the link to this call', copied: 'Copied', hideUi: 'Hide panels',
    timerAria: 'Call duration', recOn: 'Recording', weak: 'Weak connection',
    people_one: '{n} person', people_other: '{n} people',
    liveMicOn: 'Microphone on', liveMicOff: 'Microphone off', liveCamOn: 'Camera on', liveCamOff: 'Camera off',
    liveFront: 'Front camera', liveBack: 'Back camera', liveHandUp: 'You raised your hand', liveHandDown: 'You lowered your hand', liveHandOther: '{name} raises a hand',
    liveJoined: '{name} is joining the call', liveLeft: '{name} is leaving the call', liveCopied: 'Link copied', liveSharing: 'You are sharing your screen',
    aloneTitle: 'Only you here, for now.', aloneLede: 'Send the link: the call starts as soon as someone joins.',
    showQr: 'QR code', showQrA: 'Show the QR code', copyLink: 'Copy the link', shareLink: 'Send the link',
    tileSelfAria: 'Your window. Press to view yourself. Drag it to any corner or move it with the arrow keys.', tileBackAria: 'Back to {name}. Drag it to any corner or move it with the arrow keys.',
    viewingSelf: 'Your camera', selfBack: 'Back', selfBackAria: 'Back to the normal view', liveSelfOn: 'Showing your camera', liveSelfOff: 'Normal view',
    zoomL: 'Camera zoom', zm_optical: 'Optical', zm_digital: 'Digital', zm_soft: 'soft', zoomHud: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomReset: 'Reset to 1×', zoomPan: 'Drag the picture to choose the frame. Pinch to zoom.', zoomHw: 'The camera itself zooms (optical): nothing gets softer. Pinch to go faster.', zoomNoCam: 'Turn the camera on to zoom.',
    tileMicOff: 'microphone off', tileCamOff: 'camera off', tileActions: 'Actions: {name}',
    stPinned: 'Pinned', stHand: 'Hand raised', stShare: 'Sharing screen', stWeak: 'Weak connection', stTorn: 'Voice is breaking up', stRec: 'Recording',
    reconnecting: 'Reconnecting…', boardEmpty: 'The board is empty. Draw with a finger, a pen or the mouse', boardEmpty0: 'The board is empty.', connWait: 'Connecting…', connFailT: 'Cannot connect', connFailS: 'Cannot connect', connFail: 'Turn off the VPN, or switch from Wi-Fi to mobile data or back.', backSoon: '{name} is coming back…', connRetry: 'Retry', cands: 'Candidates', paused: 'Weak connection: video paused', pausedSub: 'Sound is on', fxHeavy: 'This effect is too heavy for the device: the picture jerks', fxHeavyOff: 'Turn it off', shareSlow: 'The connection is weak: the others see your screen refresh more slowly. Scroll slowly', vStalled: 'Video stopped', vNoDecode0: 'Video will not start', vNoDecode: 'The video from {name} will not start. Try again.',
    pin: 'Pin', unpin: 'Unpin', fit: 'Whole picture', fill: 'Fill the screen', snap: 'Take a snapshot',
    scrWait: 'The screen is not here yet, asking again…', scrStop: 'The screen has stopped, starting it again…', scrNone: '{name} cannot see your screen yet. Sending it again.', scrSoon: 'The screen is loading…', scrSlow: 'Weak connection: the screen is still loading…', scrSlowP: 'The connection is weak: {name} is getting your screen slowly. Wait a few seconds.', shNo: 'Your screen was not shared. Try again.', shNoSys: 'This computer does not let the browser show the screen. Open System Settings › Privacy & Security › Screen Recording, switch the browser on and restart it.', shNoPic: 'The browser gives no picture of the screen. Choose the window again.', shAgain: 'Choose a window', shFilm: 'Choose the tab with the film and check below that the sound of the tab is on.', shFilmOk: 'The film goes out with its sound. Set the player to full volume and turn it down on the computer itself. Headphones are better.', shFilmMute: 'There is no sound: the others hear the film only through your microphone. Choose the tab with the film and switch its sound on below.', shFilmTab: 'Choose the tab', shFilmNo: 'This browser shows the screen without sound. To hear the film, open the call in Chrome on a computer.', shFilmYes: 'Show without sound', shSaf: 'Answer Safari’s question. If the Mac then asks you to choose, point at the window or screen you want and press the button on it.', shSafNo: 'Safari did not share the screen. If it asked you nothing, open Safari › Settings › Websites › Screen Sharing and set this site to Ask.',
    fitHint: 'A double tap does the same.', sharesScreen: '{name} is sharing a screen',
    presentTitle: 'You are sharing your screen.',
    presentLede: '{who} {see} {what}. It is not shown here, so the picture does not repeat inside itself.',
    presentLedeAlone: 'You are alone for now. The share is not shown here, so the picture does not repeat inside itself.',
    seeOne: 'can see', seeMany: 'can see', surfMonitor: 'your whole screen', surfWindow: 'your window', surfTab: 'your tab',
    shareOther: 'Share another window', shareTime: 'Running {t}', shareStopped: 'Sharing stopped',
    anDraw: 'Draw', anDrawTip: 'Draw on the screen', anBar: 'Drawing tools', anTools: 'Tool', anPen: 'Pen', anHl: 'Highlighter', anLaser: 'Laser pointer: the trail fades', anEllipse: 'Circle: mark a word', anRect: 'Rectangle', anArrow: 'Arrow', anErase: 'Eraser: removes your own strokes',
    anColor: 'Colour', anColorN: 'Colour {n}', anWidth: 'Thickness', anWidthN: 'Thickness {n}', anUndo: 'Undo', anClear: 'Clear my strokes', anClearAll: 'Clear everything', anPerm: 'Everyone can draw', anDone: 'Done',
    anEraseAll: 'Eraser: removes any stroke', anClearAsk: 'Clear everything?', anClearAskMine: 'Clear mine?', anClearLine: 'Clear everything? Tap again.', anClearLineMine: 'Clear your strokes? Tap again.',
    anCleared: 'Your strokes are cleared', anClearedAll: 'Everything is cleared', anRestore: 'Undo', anRestoreFail: 'Could not bring them back: too much time has passed, or there is no connection.',
    anNoNet: 'There is no connection, so nothing has changed. Try again when it is back.', anObjFull: 'There are too many texts and stickers already. Delete some to add a new one.', anQuota: 'You have a lot of strokes: the oldest will start to disappear soon.', anEvicted: 'Your oldest strokes were removed: there were too many.', anHint: 'You can draw on the screen', marksT: 'Marks', marksNone: 'Nothing yet. When a student marks something on your screen it appears here.', marksMap: 'Map of marks: where students drew on your screen', pvHintMap: 'You share a whole screen with Glass on it, so this is not a picture but a map: the lines and a list of marks.', mapPos: '{v}{h}', posT: 'top', posM: 'middle', posB: 'bottom', posL: ' left', posC: '', posR: ' right', monT: 'Glass on another monitor', monHint: 'If you share a whole screen and Glass is open on another monitor, turn this on: you will see your share live.', dmMon: 'Second monitor', secShow: 'Screen sharing', shHint: 'For sharp text pick a window or a tab, not the whole screen.', shBoard: 'Whiteboard', shMon: 'The whole screen is shared: text will be smaller on a phone. A window or a tab is better.', shOther: 'Another window', dmBoard: 'Whiteboard instead of sharing', inkTitle: '{name} is drawing', pageNew: 'New page', pageClear: 'Clear marks', pageKeep: 'Keep', pageAria: 'The shared picture changed. Clear the marks or keep them?', dmNew: 'Clear all marks', anHintTouch: 'You can draw on the screen. Two fingers zoom.', anSee: 'Show this place to everybody', anSeeDone: 'Shown', anSeeGot: '{name} is showing this place', anUndoOther: 'Somebody else has changed it since.', anShape_line: 'Straight line', anShape_ellipse: 'Neat ellipse', anShape_rect: 'Neat rectangle', anShape_triangle: 'Neat triangle', pzRow: 'Pause the sharing', pzChip: 'Paused', pzT: 'Sharing is paused. Everybody sees the last picture, not your window.', pzSee: 'Sharing is paused', pzGo: 'Resume sharing', pzFail: 'Could not pause: the picture is not ready yet. Try again.', pzOff: 'Sharing goes on', anZoomReset: 'Back to 1×', anMore: 'More', anPermMe: 'Only I draw', stopAsk: 'The marks will be lost. Stop sharing?', stopYes: 'Stop', stopNo: 'Keep',
    anPermOn: 'Everyone can draw now.', anPermOff: 'Only the presenter draws now.', anOldHost: 'The presenter has an old version of the page: they will not see your drawings.', anOldViewer: '{names}: old version of the page, drawings are not shown.',
    // the desk (the lesson screen): one narrow panel beside the picture
    deskAria: 'Sharing', chatEarlier: 'Show earlier messages', dmMotion: 'Smooth video', motionOn: 'Video mode: motion stays smooth, small text is a little softer. Turn it off when you show text again.', motionOff: 'Text mode: sharp letters.', deskLbl: 'Lesson', deskMenuLbl: 'Lesson menu', deskChipShare: 'Sharing', deskChipBoard: 'Board', deskChipWatch: 'Screen share', deskMenuT: 'Sharing', deskInvite: 'Invite', dkTab: 'Sharing: a tab', dkWin: 'Sharing: a window', dkMon: 'Sharing: the screen', dkWatch: '{name} is sharing a screen', dkBoard: 'Board',
    dmHidePic: 'Hide picture', dmShowPic: 'Show picture', dmSave: 'Save as a picture', dmFull: 'Picture full screen', dmFaces: 'Faces', fLarge: 'Large', fNorm: 'Normal', fHide: 'Hide', foldPanel: 'Fold the panel', unfoldPanel: 'Unfold the panel',
    deskNoDraw: 'Only the presenter draws', deskPicOff: 'The picture is hidden: you will not see what others draw here.',
    // wave 2: text, stickers, lesson helpers, moderation
    anText: 'Text: type on the picture', anStickers: 'Stickers', anStickStar: 'Star', anStickTick: 'Tick', anStickCross: 'Cross', anTextAria: 'Text of the label', anTextPh: 'Type here', anTextEdit: 'Editing a label', anTextDel: 'Delete the label',
    anObjBar: 'Selected label or sticker', anObjEdit: 'Edit text', anObjSmaller: 'Smaller', anObjBigger: 'Bigger', anObjRotL: 'Turn left', anObjRotR: 'Turn right', anObjDel: 'Delete', anObjClose: 'Deselect', anObjDeleted: 'Deleted',
    anSelText: 'Label selected: {t}', anSelStick: 'Sticker selected: {n}', anCanvasAria: 'Marks on the page: {n} lines, {t} labels, {s} stickers', anTextsAria: 'Labels on the page',
    anTimer: 'Timer', anTimerEx: 'Everybody sees the countdown', anPollEx: 'Ask the question aloud', anPollOpt: '{n} options', anPollCap: 'Answer the teacher\'s question', anPollFold: 'Collapse the poll', anPollUnfold: 'Open the poll', anPollFoldT: 'Poll: answer', anPollFoldA: 'Poll: your answer {l}', anTimerBtn: '{n} min', anTimerStarted: 'Timer started: {t}', anTimerStop: 'Stop the timer', anTimerEnd: 'Time is up', anTimerAria: 'Timer, {t} left', anTimerStopX: 'Stop the timer',
    anPoll: 'Poll', anPollN: 'Quick poll', anPollStartAria: 'Start a poll', anPollN2: 'Poll: 2 options', anPollN3: 'Poll: 3 options', anPollN4: 'Poll: 4 options', anPollAnswered: 'Answered {n} of {m}', anPollHintLead: 'Ask your question aloud: students answer with the buttons', anPollMineL: 'Your answer:', anPollMine: 'Your answer: {l}', anPollClosed: 'Poll closed', anPollStartedLead: 'The poll has started. Ask your question aloud', anPollEnd: 'Close the poll', anPollAria: 'Poll: choose an answer', anPollLetter: 'Answer {l}', anPollResult: 'Poll results', anPollClose: 'Close the poll', anLessonAria: 'Lesson',
    anMuteShort: 'Switch off', anUnmuteShort: 'Switch on', anPeople: 'Who can draw', anPeopleNone: 'Nobody else is here', anMuteBtn: 'Switch drawing off: {name}', anUnmuteBtn: 'Switch drawing on: {name}', anRemoveBtn: 'Erase marks: {name}', anMarksOf: 'Marks by {name} erased', anMuted: 'The presenter switched your drawing off', anMutedShort: 'Drawing is off', anMutedOn: 'Your drawing was switched off', anUnmutedOn: 'You can draw again', anOutbox: 'No connection: {n} marks waiting', anRemovedMine: 'The presenter erased your marks', anMutedTag: 'cannot draw',
    inkNote: '{name} is drawing…', pvAria: 'Your screen share', anRedo: 'Redo', anWidthThin: 'thin', anWidthMid: 'medium', anWidthThick: 'thick',
    film: 'Watch together', fmOverT: 'End the video?', fmOverP: 'To open the board, the video has to end for everyone.', fmOverS: 'To share your screen, the video has to end for everyone.', fmOverY: 'End the video', fmOverN: 'Keep watching', gmFilmP: 'The video takes the place of the game: it ends for everybody.', pipNone: 'There is nobody to show now: the cameras are off.',
    games: 'Games', gmLost: 'The connection was gone and the game has ended. You can start a new one.', fmLost: 'The connection was gone and the video has closed. Put it on again.', gpRow: 'Group photo', gmOverT: 'End the game?', gmOverP: 'To open the board, the game has to end for everyone.', gmOverS: 'To share your screen, the game has to end for everyone.', gmOverY: 'End the game', gmOverN: 'Keep playing', gmNoLoad: 'It did not load. Check the connection and try again.',
    words: 'Words', myWords: 'My words', saveFail: 'Could not save the file', fileOpened: 'The file opened in a new tab: save it from there', fileDownloaded: 'The file went to your browser\'s downloads',
    imgFail: 'Could not make the picture', imgDownloaded: 'The picture went to your browser\'s downloads', imgOpened: 'The picture opened in a new tab: press and hold it to save', imgNoFrame: 'There is no frame to save yet',
    faceZoomAria: 'Camera zoom',
    boardTitle: 'Whiteboard', boardOpen: 'Whiteboard', boardCloseRow: 'Close the whiteboard', boardClose: 'Close the board', boardBy: 'Opened by {name}', boardOpened: 'Whiteboard opened by {name}', boardEnded: 'Whiteboard closed', boardSub1: 'Everyone draws', boardSub0: 'Only the host draws',
    pvTag: 'Your screen as others see it', pvShow: 'Show preview', pvHide: 'Hide preview', pvHintBig: 'This is your share, live. Whatever others draw shows here, and you can draw too.', pvHintSmall: 'You share a whole screen or a window with this page in it: the preview is kept small so the picture does not repeat itself.', pvHintOff: 'The preview is hidden: you will not see what others draw.', pvNag: '{name} is drawing on your share.',
    statsAlone: 'You are the only one here. Connection quality appears when somebody joins.',
    stats: 'Connection and quality', statsGood: 'Good', statsWeak: 'Weak',
    rec: 'Record the call', view: 'View', viewGrid: 'Grid', viewSpeaker: 'Speaker', pip: 'Picture in picture', caps: 'Captions',
    hand: 'Raise hand', handDown: 'Lower hand',
    chatEmptyT: 'Quiet here, so far.', chatEmptyP: 'Everyone in the call sees the messages. They disappear when the call ends.',
    typeMsg: 'Message', send: 'Send', close: 'Close', newMsgs: 'New messages',
    msgFailed: 'Not sent.', msgSending: 'Sending…', msgWait: 'Will be sent when the connection is back.', msgMany: 'Not sent: too many pictures and files in one minute.', msgOld: 'This message can no longer be changed or deleted.', msgRetry: 'Try again', openChat: 'Open chat',
    edited: 'edited', msgDeleted: 'Message deleted', msgMenu: 'Message actions', actReply: 'Reply', actCopy: 'Copy', actEdit: 'Edit', actDel: 'Delete', actDelSure: 'Delete for everyone?',
    rxMore: 'More reactions', quoteGo: 'Go to the original message', replyTo: 'Replying to {name}', editing: 'Editing', ctxCancel: 'Cancel', emoji: 'Emoji',
    typing1: '{a} is typing…', typingN: '{a} are typing…', typingMany: 'Several people are typing…', mentionPick: 'Mention someone', mentionToast: '{name} mentioned you',
    unreadDiv: 'Unread messages', unrA: 'unread: {n}', chatLogA: 'Messages', liveRx: '{name}: {e}', liveShareEnd: '{name} is no longer sharing the screen', liveHandLow: '{name} lowers a hand', chatJoined: '{name} joined', chatLeft: '{name} left', charsLeft: '{n} characters left',
    fxEnh_frame: 'Keeps your face in the middle, even when you move', fxEnh_light: 'A soft light on your face when the room is dark',
    attach: 'Attach', attPhoto: 'Photo', attFile: 'File', attAsFile: 'As a file', attAsFileLong: 'Send as a file, uncompressed', attRemove: 'Remove attachment', attImg: 'Image', attPrep: 'Preparing the photo…', attDrop: 'Drop to attach',
    attBig: 'The file is over 200~MB: it cannot be sent.', attEmpty: 'The file is empty.', attGif: 'A GIF goes as a file so the animation is kept.', attImgFail: 'Could not compress the photo: it will go as a file.', attFlood: 'Too many attachments in a row.', attOne: 'The first file is attached: send them one by one.', attDir: 'A folder cannot be sent: send the files one by one or as an archive.',
    imgFrom: 'Image from {name}', imgGone: 'the image is no longer available', imgOpen: 'Open image', imgWait: 'The image is loading', imgView: 'Image viewer', actSave: 'Save',
    fileAvail: 'Available while {name} is in the call', fileAvailMe: 'Available while you are in the call and keep this tab open', fileGone: 'Unavailable: {name} is not in the call', fileGoneMe: 'The file is no longer available', fileGet: 'Save', fileAgain: 'Download again', fileCancel: 'Cancel', fileRetry: 'Try again',
    fileConnecting: 'Connecting…', fileProg: '{done} of {total} · {pct}%', fileDone: 'Saved', fileFail: 'Download failed', fileBusy: 'The sender is busy, try again in a minute.', fileCut: 'The file arrived incomplete. Try again.',
    fileSavedNo: 'Saving cancelled.', fileBig: 'This device can download files up to {max}. Open the call on a computer.', fileWithdraw: 'Withdraw', fileWithdrawSure: 'Withdraw for everyone?', fileCard: 'File',
    dl_one: '{n} downloading', dl_other: '{n} downloading',
    fileGot: 'File received', fileLeft: 'The file “{name}” has arrived but is not saved.', fileSave: 'Save', fileSaveAgain: 'Save again', fileOrig: 'Original', fileGetOrig: 'Save the original', fileSavedBy: 'Downloaded by {n}', fileNoOne: 'Nobody has downloaded it yet',
    fileGotShare: 'Tap “Save”: the iPhone sheet opens — “Save to Files”, “Save Image” or AirDrop.', fileGotAuto: 'Your browser may have saved the file to Downloads. If it is not there, tap “Save again”.',
    fileInApp: 'This in-app browser cannot save files. Open the call in Safari (the three-dot menu, “Open in Safari”) and download the file there. For a picture, press and hold it and choose “Save”.',
    verNew: 'A new version is available', verHint: 'You will come back to this room; the chat is kept.', verHome: 'It takes a couple of seconds.', verNeed: 'Without it the board, the games and the effects do not open. You will come back to this room; the chat is kept.', verGo: 'Update',
    modMute: 'Ask to turn the microphone off', modKick: 'Remove from the call…', modMuteAll: 'Mute everyone', modMuteAsked: 'Asked {name} to turn the microphone off', modMuteAllAsked: 'Asked everyone to turn the microphone off',
    modMutedMe: 'The host ({name}) turned your microphone off. Turn it on when you speak.', modMutedAll: 'The host turned the microphones off. Turn yours on when you speak.',
    kickAsk: 'Remove “{name}” from the call?', kickAskP: 'They cannot come back from the same browser. From another one they can, as long as the room is open to newcomers.', kickLock: 'Lock the room', kickLocked: 'The room is locked: nobody new can join. Unlock it in More › Protection.', kickAwayP: 'They have no connection at the moment. When it is back, they can join again.', kickYes: 'Remove', kickDone: '{name} was removed from the call', deniedRemoved: 'The host removed you from this call. You cannot come back to this room.', deniedWeak: 'The password is too short: at least 6 characters.',
    modNoProtect: 'Only the person who created the room can change its protection.', modNoKick: 'Only the person who created the room can remove people.', passShort: 'Password: at least 6 characters.', passNone: 'This room has no password now: anybody with the link can come in. The person who created the room can set one.',
    notOwner: 'You do not own this room.', newLink: 'New link', newLinkCopied: 'New room created and its link copied. Send it to your students and join.', newLinkNo: 'New room created. Link: {url}', hostNote: 'The host here is {name}: they control access and can remove people. To lead the lesson yourself, create a new link.',
    szB: 'B', szK: 'KB', szM: 'MB',
    searchOpen: 'Search the chat', searchClose: 'Close search', searchPh: 'Search the chat', searchOf: '{i} of {n}', searchNone: 'Nothing found', searchPrev: 'Previous match', searchNext: 'Next match',
    settings: 'Settings', devicesSec: 'Devices', quality: 'Video quality', qMax: 'Maximum', qBal: 'Balanced', qSave: 'Saver',
    qHintUltra: '4K if the camera can, up to 14 Mbps. For one or two people on fast internet.',
    qHintMax: 'Best picture and sound. Needs a good connection.', qHintBal: 'A good picture with half the data.', qHintSave: 'For weak or mobile connections.',
    sharp: 'Maximum sharpness', sharpHint: 'Sharpness before smoothness: for talking face to face.',
    sounds: 'Alerts', soundsHint: 'Quiet cues: someone joins or leaves, knocks at the door, writes or raises a hand.',
    shareOver: '{name} is already presenting. Your share will replace it for everyone. Share your screen?', shareOverB: 'The board is open ({name}). Your share will replace it for everyone. Share your screen?', shareOverYes: 'Share mine', shareOverNo: 'Cancel', sessTaken: '{name} is now presenting', sessTakenMe: 'Everyone now sees your screen', sessLost: '{name} is now presenting, your share has stopped', boardLost: '{name} is now presenting. The board comes back after that.',
    glow: 'Your friend’s sky around the picture', glowHint: 'When the picture is shown whole, the colour of the sky at your friend’s window lies around it.', thereAt: 'it is~{t} there',
    audioSec: 'Sound', denoise: 'Smart noise reduction', denoiseHint: 'Removes keyboard, fan and street noise. For music and singing use Studio sound.',
    spatial: 'Spatial sound', spatialHint: 'A voice comes from the side where the person is on screen. Best with headphones.',
    studio: 'Studio sound', studioHint: 'Unprocessed stereo, for music and a good microphone. Headphones only.',
    myPeople: 'Call', peopleHub: 'People and rooms', personAdd: 'Add a person', myRooms: 'My rooms', roomPerm: 'A permanent room', a2hsOpen: 'Add to Home Screen', ncT: 'Connection', ncRun: 'Checking…', ncFail: 'Not checked',
    simpleT: 'Simple view', simpleHint: 'In a call only three large buttons with words: microphone, camera, leave. To go back: “Normal view” at the top.', simpleOff: 'Normal view', simpleTitle: 'Call',
    simpleOffT: 'Back to the normal view?', simpleOffP: 'All buttons and menus will appear.', simpleOffY: 'Yes, go back', simpleOffN: 'Keep it as it is', simpleLeaveT: 'End the conversation?', simpleLeaveY: 'Yes, leave', simpleLeaveN: 'Stay',
    klMic: 'Heard', klMicOff: 'Muted', klCam: 'Seen', klCamOff: 'Hidden', klFlip: 'Flip', klShare: 'Screen', klReact: 'React', klChat: 'Chat', klMore: 'More', klLeave: 'Leave',
    kwMic: 'Microphone', kwMicOff: 'Microphone is off', kwCam: 'Camera', kwCamOff: 'Camera is off', kwLeave: 'Leave', simpleAlone: 'Wait a little: when someone joins, they appear here by themselves.',
    uiSec: 'Interface', autoHide: 'Hide panels',
    autoHideHintFine: 'After a few seconds without mouse movement. The H key hides them at once.', autoHideHintTouch: 'After a few seconds. Tap the screen to bring them back.',
    fxSeen: 'How others see you', fxRandom: 'Random', fxReset: 'Reset all', fxRandomAria: 'Random effect', fxResetAria: 'Reset all effects',
    fxKinds: 'Kinds of effects', fxCats: 'Categories', fxSearchL: 'Search effects', search: 'Search effects…',
    tabEnh: 'Enhance', tabBg: 'Background', tabFace: 'Face', tabMask: 'Props', tabFilter: 'Filters', all: 'All',
    fxFace: 'Keep your face in the picture: masks and face effects follow it.',
    fxLoading: 'Loading the neural networks…', fxNoFace: 'No face found: move closer to the camera and add light.', fxError: 'Could not load the effects.', fxBgWait: 'Preparing the background. The whole picture is blurred for now.', fxBgFail: 'The background did not load. The whole picture is blurred: your room is not seen.', fxBgOff: 'No background', bgBad: 'The browser cannot open this picture. Use a JPG or a PNG.', fxNoCam: 'Turn the camera on to see the effect.', fxNoFilter: 'Not supported by this browser', fxEmpty: 'Nothing found',
    dSlow: 'the picture is jerky.', manyWin: 'The call is open in several windows on this device: they share the internet and the processor.', diagOkS: 'All good: the picture is as large as it needs to be now.',
    diagOk: 'All good: the picture runs without limits.',
    presentFaces: 'Your camera stays on: they see both your screen and your face.', presentNoCam: 'Your camera is off. Turn it on so they can see your face too.', faceOld: '{names}: old version of the page, they see only the screen instead of your face.',
    youSendScreen: 'You are sending the screen', theirScreen: 'Screen', shLevel: 'Screen on a weak link', shLv1: 'fewer frames', shLv2: 'even fewer frames', shLv3: 'fewer frames and smaller', shLv4: 'the least that keeps text readable',
    youSend: 'You are sending', dCam: 'Your camera sends', picture: 'Picture', stream: 'Stream', codec: 'Codec', eng: 'Engine', eng_enough: 'the picture is clean', eng_try: 'trying more detail', eng_grow: 'looking for room', eng_full: 'gives the most', eng_scene: 'more bits do not help', eng_line: 'as much as the network carries', eng_loss: 'holding back: lost packets', eng_heat: 'sparing the device', eng_viewer: 'sparing the other side', eng_away: 'they are not looking now: we send less', eng_tiny: 'their window is small: more is not needed', eng_theirs: 'their device cannot keep up: we send less', eng_aways: 'nobody is looking now: we send less', eng_tinies: 'nobody needs it bigger now', eng_screen: 'the screen comes first: your face is sent smaller', eng_chosen: 'as chosen in the quality settings', fitWin: 'fits the window', fromYou: 'From you', delay: 'Delay', loss: 'Loss', path: 'Route',
    direct: 'Direct', relay: 'Through a server', dBest: 'best {n}', sideWay: 'Delay through a server', viaSfu: 'Through the group server', connecting: 'Connecting…', fr_other: '{n}~fps', mbps: 'Mbps', ms: 'ms', swEnc: 'software',
    dCpu: 'The processor cannot keep up with encoding: close heavy tabs and apps or pick Balanced.', dBw: 'Not enough bandwidth: use a cable or 5 GHz Wi-Fi, turn VPN off, or pick Balanced.',
    dCamLow: 'The picture is soft: the camera films in {n}p. You can pick another camera.', stGood: 'The connection is good', stBad: 'The connection is weak', stMore: 'Details', dCamMac: 'On a Mac an iPhone works through Continuity Camera.', dFps: 'The camera lowers its frame rate in dim light: add light in front of you.',
    dRelay: 'The connection goes through a server: it adds delay and cuts quality. Try another network.', dLoss: 'Packets are being lost: check the Wi-Fi, there may be interference.',
    dPeerLow: 'sends a small picture (their link, processor or camera).', dPeerCpu: 'their processor cannot keep up encoding, the picture is cut down. Ask them to close heavy tabs or pick Balanced.',
    dPeerBw: 'their upload is too weak (Wi-Fi, VPN?).', dPeerCam: 'their camera only delivers', dPeerSends: 'is sending',
    dRes: 'The resolution was lowered under load.', netWeak: 'Weak connection: the picture is smaller so the video stays fluid.',
    dHeat: 'The phone cannot keep up (it is probably hot): the picture is a little smaller so that it stays smooth. It comes back by itself.', dNet: 'Weak connection: the picture is smaller for now so the video does not freeze. It comes back by itself when the link recovers.', linkLog: 'Copy the connection log', linkLogNote: 'Glass sends numbers about the connection to its own server to find faults. They hold no names, no room name, no voice, video or messages.', linkLogNone: 'The log is empty: there have been no calls in this browser. Open Glass where the call was', dVoice: 'the voice has gaps, {n}% is missing.', dPeerNet: 'their connection is weak, the picture is smaller for now.',
    netPause: 'Very weak connection: video is paused, sound stays on. It comes back by itself.', dCodec: 'The browser refused our codec order: its own choice is in use.',
    protect: 'Room protection', protPassPh: 'No password', protPassHelp: 'At least 6 characters. Leave empty to let people in without a password.',
    protNames: 'Who may come in', protNamesPh: 'Masha, Dima, Alex', protNamesHelp: 'Names separated by commas. Empty: everyone.',
    approveRoom: 'Admit by hand', approveHint: 'New guests wait until you let them in.', hostBadge: 'Host', presBack: '{name} is reconnecting…', reshareAsk: 'You were sharing your screen when the page reloaded.', reshare: 'Share again', modGive: 'Make host…', giveAsk: 'Hand the room over?', giveAskP: '{name} becomes the host. You stay in the call as an ordinary member.', giveYes: 'Hand over', giveGot: 'You now manage this room.', giveDone: 'The room has been handed over.', crThere: 'You opened this room in one more window or on another device: the controls are there now.', crHere: 'The room controls are back here.', boardAll: 'Let others open the whiteboard', boardAllHint: 'For now only you open the whiteboard.', boardHostOnly: 'Only the host opens the whiteboard.', modNoAdmit: 'Only the person who created the room can admit guests.', modNoMuteAll: 'Only the person who created the room can mute everybody.',
    lockRoom: 'Close the room', lockHint: 'Nobody new comes in until you open it.',
    protSave: 'Save', protSaved: 'Protection saved',
    notifications: 'Notifications', panelsAria: 'Menus and panels', wantsIn: 'wants to join', admit: 'Admit', deny: 'Decline',
    noCam: 'The camera is unavailable: you can be heard, your initial stands in for the picture.', camRetry: 'Try again',
    snapFrame: 'In a frame', snapSaved: 'Snapshot saved.', snapReady: 'The snapshot is ready.', capIos: 'On iPhone captions take the microphone away, so they are off.', weekIos: 'The browser erases a site’s data when you do not visit it for a week. To keep your people and rooms, add Glass to your Home Screen.', weekMac: 'Safari erases a site’s data when you do not visit it for a week. To keep your people and rooms, add Glass to the Dock: the “File” menu, “Add to Dock”.', snapTold: '{name} will be told.', snapTaken: '{name} is taking a snapshot of your video.', snapNo: 'The video has not loaded yet.',
    recSaved: 'Recording saved to Downloads.', recReady: 'The recording is ready.', recSimple: 'This call is being recorded.', recStopIt: 'Stop', flipNo: 'The other camera is busy or unavailable right now.', capOut: 'Captions are off: speech recognition is unavailable right now.', recStarted: '{name} is recording the call.',
    pipNo: 'Picture in picture is not available in this browser.', capNo: 'Speech recognition is unavailable in this browser or was blocked.',
    capHint: 'Captions are on. Your browser recognises your speech (Chrome sends the sound to Google).',
    copyFail: 'Could not copy the link. Select the address and copy it by hand.', gotIt: 'Got it', copyHere: 'Copy the address from here', linkShort: 'Link', copyHereC: 'Copy the code from here',
    mutedTalk: 'You are talking, but your microphone is off.', mutedTalkSp: 'You are talking, but your microphone is off. You can hold Space while you talk.', holdOn: 'Go on. The microphone is on while you hold Space', darkRoom: 'It is rather dark, you are hard to see. Turn on the studio light?', darkYes: 'Turn on', darkNo: 'No need', saveChat: 'Save the chat', unmute: 'Turn on',
    wsLost: 'Connection lost. Reconnecting…', wsBack: 'Connection is back.', backAgain: 'Press Back again to leave the call.',
    tapRestore: 'Sound or video stopped. Tap to bring it back.', restore: 'Restore', camBack: 'The camera is working again.', micBack: 'The microphone is working again.', camLost: 'The camera stopped: another app took it, or it was unplugged.', micLost: 'The microphone stopped: another app took it, or it was unplugged.',
    sfuOn: 'Big room: the group server is on.', sfuOff: 'Back to direct connections.', sfuFail: 'The group server is unreachable: switching to direct connections.', sfuAlone: 'Your network does not let sound and picture through. Try mobile data or another Wi‑Fi.',
    endedTitle: 'The call has ended.', endedMore: 'and~{n} more', endedRoom: 'The room stays open while someone is in it.', endedRoomOwn: 'Your room stays open.',
    rejoin: 'Return to the call', toHome: 'Home', guest: 'Guest',
  },
};
const nbsp = (d) => { for (const k of Object.keys(d)) d[k] = d[k].replace(/~/g, '\u00a0'); return d; };
for (const d of Object.values(I18N)) nbsp(d);
const addStrings = (str) => { for (const l of ['ru', 'en']) Object.assign(I18N[l], nbsp({ ...str[l] })); }; // a module that is loaded later brings its own words into the same table
let lang = localStorage.getItem('gc-lang') || ((navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en');
if (lang !== 'ru') lang = 'en';
const t = (k, vars) => { let s = I18N[lang][k] ?? I18N.ru[k] ?? k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(b); return s; };
const plural = (base, n) => { const d = I18N[lang]; let r = 'other'; try { r = new Intl.PluralRules(lang).select(n); } catch {} return (d[base + '_' + r] || d[base + '_other']).replace('{n}', n); };
const listNames = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + t('and') + '\u00a0' + a[a.length - 1]);
function applyI18n() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach((el) => { el.textContent = t(S.simple && el.dataset.i18n === 'aloneLede' ? 'simpleAlone' : el.dataset.i18n); });
  $$('[data-i18n-attr]').forEach((el) => el.dataset.i18nAttr.split(';').forEach((p) => { const [a, k] = p.split(':'); el.setAttribute(a, t(k)); }));
  for (const lb of [$('#lang'), $('#lobbyLang')]) if (lb) { lb.textContent = t('langOther'); lb.lang = lang === 'ru' ? 'en' : 'ru'; } if (S.unread) setUnread(S.unread);
}

// ---------------- helpers ----------------
const WORDS_A = ['amber', 'azure', 'coral', 'cedar', 'dawn', 'ember', 'frost', 'golden', 'indigo', 'jade', 'lunar', 'maple', 'misty', 'neon', 'opal', 'pearl', 'quartz', 'ruby', 'solar', 'velvet'];
const WORDS_B = ['fox', 'owl', 'wolf', 'lynx', 'otter', 'heron', 'panda', 'tiger', 'koala', 'falcon', 'orca', 'raven', 'bison', 'gecko', 'manta', 'puma'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const newRoomId = () => ownMade(`${rnd(WORDS_A)}-${rnd(WORDS_B)}-${Math.floor(10 + Math.random() * 90)}-${[...crypto.getRandomValues(new Uint8Array(4))].map((b) => (b % 36).toString(36)).join('')}`, true); // ~1.7M x more combinations than before
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
// the first letter as a person reads it: grapheme-safe («Я», an emoji-first name, no name at all)
const initial = (name) => { try { const it = new Intl.Segmenter(lang, { granularity: 'grapheme' }).segment((name || '').trim())[Symbol.iterator]().next(); return it.value ? it.value.segment.toUpperCase() : '·'; } catch { return ((name || '').trim()[0] || '·').toUpperCase(); } };
const initials = initial;
// The seat token (the creator's key to the room) lives in localStorage per room, so a closed tab or a restarted browser does not lose it; sessionStorage keeps the same-tab copy.
const TOK_KEY = 'gc-toks', TOK_TTL = 24 * 3600e3;
function tokGet(room) { try { const e = JSON.parse(localStorage.getItem(TOK_KEY) || '{}')[room]; return e && Date.now() - e[1] < TOK_TTL ? String(e[0]) : ''; } catch { return ''; } }
function tokSet(room, tok) { try { const o = JSON.parse(localStorage.getItem(TOK_KEY) || '{}'), now = Date.now(); o[room] = [tok, now]; for (const k of Object.keys(o)) if (!Array.isArray(o[k]) || now - o[k][1] > TOK_TTL) delete o[k]; const keys = Object.keys(o).sort((a, b) => o[b][1] - o[a][1]); for (const k of keys.slice(20)) delete o[k]; localStorage.setItem(TOK_KEY, JSON.stringify(o)); } catch {} }
const [MV_WAY, MV_SITE] = (document.querySelector('meta[name="glass-moved"]')?.content || '').split(' '), LINKS = MV_WAY === 'to' && MV_SITE ? MV_SITE : location.origin; // the site has a new address: MV_WAY says which of the two this is; links are given out for the new one (public/moved.js)
const enTail = () => (lang === 'en' ? '?en' : ''); // the link of somebody who uses Glass in English brings an English card in a messenger (CARD_EN in server.js); the page itself opens in the reader's own language
const roomLink = (room) => `${LINKS}/r/${room}${enTail()}`;
// "Мои комнаты": permanent rooms of this device: [{ c: code, k: the creator's key, n: name, e: emoji, at }] (made and edited in public/home.js; shown and used here)
function myRooms() { try { const a = JSON.parse(localStorage.getItem('gc-rooms') || '[]'); return Array.isArray(a) ? a.filter((r) => r && typeof r.c === 'string' && typeof r.n === 'string') : []; } catch { return []; } }
const CALL_ID = /^call-[a-z2-7]{24}$/, callNames = {}; // a call to a friend: its room is called by the friend's name. Kept on this device for a day, so a page that iOS has started again still knows whose call it is
try { for (const [c, f] of Object.entries(JSON.parse(localStorage.getItem('gc-callnames') || '{}'))) if (CALL_ID.test(c) && f && typeof f.n === 'string' && Date.now() - f.at < 864e5) callNames[c] = f; } catch {}
function nameCall(room, p) { callNames[room] = p; try { const o = {}; for (const [c, f] of Object.entries(callNames).slice(-5)) o[c] = { i: f.i, n: f.n, e: f.e, at: f.at || Date.now(), ...(f.dial ? { dial: true } : {}) }; localStorage.setItem('gc-callnames', JSON.stringify(o)); } catch {} }
const roomLabel = (code) => { if (callNames[code]) return callNames[code].n; const r = myRooms().find((x) => x.c === code); return r ? r.n : CALL_ID.test(code) ? t('callKind') : code || ''; }; // the name is only on this device: everybody else sees the code
function roomFace(code, px) { const f = callNames[code], r = f ? null : myRooms().find((x) => x.c === code); return f ? med(f.e, px, { photo: photos()['p:' + f.i] || photos()['u:' + f.i] }) : r ? med(r.e, px, { or: 'house', photo: photos()['r:' + code] }) : ''; } // the medallion beside that name
function paintRoom(el, px, text = roomLabel(S.room)) { const h = roomFace(S.room, px) + esc(text) + lang + JSON.stringify(photos()).length; if (el._h === h) return; el._h = h; el.innerHTML = roomFace(S.room, px); el.append(Object.assign(document.createElement('span'), { className: 'nm-t', textContent: text })); }
// A code this program has made up is not a name: nobody chose it and nobody says it aloud. Whoever has just made it reads "Ваш звонок", whoever opens the link "Вас пригласили", with the code small beneath; the plate in the call then carries the clock alone. A name chosen by a person, or by the owner of the device for a room of theirs, stays the headline.
const MADE = new RegExp(`^(?:${WORDS_A.join('|')})-(?:${WORDS_B.join('|')})-(?:\\d\\d-[a-z0-9]{4}|r[a-z2-7]{6,})$`), noName = (code) => MADE.test(code || '') && roomLabel(code) === code;
function ownMade(code, put) { try { const a = (sessionStorage.getItem('gc-made') || '').split(' ').filter(Boolean); if (!put) return a.includes(code); sessionStorage.setItem('gc-made', [...a.slice(-9), code].join(' ')); } catch {} return put ? code : false; }
const roomTitle = (code) => (noName(code) ? t('simpleTitle') : roomLabel(code));
function paintLobbyRoom() { const own = noName(S.room), c = $('#lobbyCode'), nm = roomLabel(S.room); $('#lobbyRoom').dataset.long = own || S.simple || /\s/.test(nm) ? '' : nm.length > 26 ? '3' : nm.length > 19 ? '2' : nm.length > 13 ? '1' : '0'; /* (a room's code is one word: its size steps down, it is never broken at a hyphen) */ paintRoom($('#lobbyRoom'), 52, S.simple && roomLabel(S.room) === S.room ? t('simpleTitle') : own ? t(ownMade(S.room) ? 'roomMine' : 'roomAsked') : roomLabel(S.room)); c.hidden = !own || S.simple; c.textContent = own ? S.room : ''; }
// A code, a link or a whole pasted message. People type codes the way they hear them: "amber fox 42 x1y2", with a long dash, with a Russian "о" in "fox". The first /r/<code> wins, then a code of ours in any spelling, then a word with dashes, then the plain words; what holds no code is an empty string (and the page says so) instead of a room nobody else is in.
const CODE_OWN = new RegExp(`(?:^|[^a-z0-9-])((?:${WORDS_A.join('|')})[\\s,.-]+(?:${WORDS_B.join('|')}))(?:[\\s,.-]+(\\d\\d)[\\s,.-]*([a-z0-9]{4})|[\\s,.-]+(r[a-z2-7]{6,}))?(?![\\s,.-]*\\d|-*[a-z0-9])`), LOOK = { а: 'a', в: 'b', с: 'c', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', т: 't', у: 'y', х: 'x' };
const cleanRoom = (s) => {
  s = String(s || '').trim().toLowerCase().replace(/\u00ad/g, '').replace(/[\u2010-\u2015\u2212_]/g, '-').replace(/[a-zа-яё0-9-]+/g, (w) => (/[a-z]/.test(w) && /[а-я]/.test(w) ? w.replace(/[авсекмнортух]/g, (c) => LOOK[c]) : w));
  const cut = (c) => c.slice(0, 48).replace(/^-+|-+$/g, ''), link = /(?:^|[/\s])r\/([a-z0-9-]*[a-z0-9])/.exec(s); if (link) return cut(link[1]);
  const own = CODE_OWN.exec(s); if (own) return [own[1].replace(/[\s,.-]+/g, '-'), own[2], own[3], own[4]].filter(Boolean).join('-');
  const words = s.split(/\s+/).filter((w) => !w.includes('://') && !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#]|$)/.test(w)).map((w) => w.replace(/^[^a-zа-яё0-9]+|[^a-zа-яё0-9]+$/g, '')).filter((w) => /^[a-z0-9-]+$/.test(w)); // (an address without a code is no code)
  if (words.length === 1 && words[0] === s.replace(/^[^a-zа-яё0-9]+|[^a-zа-яё0-9]+$/g, '')) return cut(words[0]);
  const dashed = words.filter((w) => /[a-z]/.test(w) && w.includes('-')); if (dashed.length) return cut(dashed.find((w) => /\d/.test(w)) || dashed[0]);
  const all = words.filter((w) => !w.includes('-')).join('-'); return /[a-z]/.test(all) && all.length > 2 ? cut(all) : '';
};
// the focus ring belongs to the keyboard: a finger or a mouse puts data-ptr on the page and takes the ring away, Tab, the arrows and the shortcuts bring it back (what is typed into a field does not count)
addEventListener('pointerdown', () => { document.documentElement.dataset.ptr = ''; }, true);
addEventListener('keydown', (e) => { if (/^(Shift|Control|Alt|Meta)$/.test(e.key) || (e.key.length === 1 && e.target.closest?.('input,textarea,[contenteditable]'))) return; delete document.documentElement.dataset.ptr; }, true);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HUES = ['amber', 'rose', 'moss', 'slate', 'teal'];
const hueOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; };
const together = () => S.talkMs + (S.talkAt ? Date.now() - S.talkAt : 0); // the clock of a call counts the time with somebody, so it says the same as the page of the end
const fmtTime = (s) => { s = Math.max(0, s); /* (the clock of the device was set back during the call) */ const mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${mm}:${ss}` : `${mm}:${ss}`; };
const num = (x, d = 1) => Number(x).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

// the missing face: its drawing goes into the page's own sprite once; the lobby takes it from there

const friendMed = (name) => { const f = callNames[S.room]; return f && peers.size < 2 && String(f.n).trim().toLowerCase() === String(name).trim().toLowerCase() ? med(f.e, 90, { photo: photos()['p:' + f.i] || photos()['u:' + f.i] }) : ''; }; // a call to one of "Мои люди": their own medallion or photo instead of the letter

// ---------------- toasts and requests: one pile, newest in front ----------------
// toast('text', ms) or toast({ icon, text | html, actions: [{ label, primary, run }], sticky, dwell, kind: 'err', knock })
const pile = [], toastBox = $('#toasts'); // (kept by itself: while a page is on the whole screen the notices live inside it, and go with it when it is taken away)
function toast(o, ms) {
  if (typeof o === 'string') o = { text: o, dwell: ms };
  const box = toastBox, el = document.createElement('div');
  el.className = 'toast pre' + (o.kind === 'err' ? ' t-err' : '') + (o.knock ? ' knock' : '');
  el.setAttribute('role', o.kind === 'err' || o.knock ? 'alert' : 'status');
  if (o.id != null) el.dataset.id = o.id;
  if (window.Hour && Number.isInteger(o.tz) && Math.abs(o.tz) <= 840) Hour.put(el, Hour.of(o.tz)); // (somebody writes: their notice stands in the sky of their hour)
  const acts = (o.actions || []).map((a, i) => `<button class="btn sm ${a.primary ? 'primary' : 'ghost'}" type="button" data-i="${i}">${esc(a.label)}</button>`).join('');
  el.innerHTML = (o.pic || (o.icon ? svg(o.icon, 'ic-m') : '')) + `<div class="t-body">${o.html ?? esc(o.text || '')}</div>` + (acts ? `<div class="t-acts">${acts}</div>` : '') + (o.sticky ? '' : `<i class="t-bar" style="--dwell:${o.dwell || 4500}ms"><b></b></i>`);
  const item = { el, o, left: o.dwell || 4500, t0: 0, timer: 0 };
  $$('.btn', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const a = o.actions[+b.dataset.i]; dismiss(item); a.run?.(); }));
  box.prepend(el); pile.unshift(item); toastFit(); // (measured with the new one in it: a long question beside the bar of a lesson rises over the foot of the picture)
  while (pile.length > 3) { const old = pile.slice().reverse().find((p) => p !== item && !kept(p) && !p.o.stay); if (!old) break; dismiss(old, true); }
  layoutPile(); void el.offsetWidth; el.classList.remove('pre');
  if (!o.sticky && !document.hidden && !box.classList.contains('fan')) arm(item);
  bindSwipe(item); return item;
}
const kept = (p) => !!(p.o.knock || p.o.file); // somebody at the door, a file that is not saved yet: never pushed out by newer notices, never thrown away by a stroke
function toastFit() { // the pile lives bottom-left and the dock may sit anywhere along the bottom (under a lesson picture it is not centred): what is left beside the dock decides the width; with no room the pile rises above the dock
  const box = toastBox, dk = $('#dock'); box.classList.remove('above'); box.style.removeProperty('--tw'); box.style.removeProperty('--tb');
  if (box.getBoundingClientRect().top < innerHeight / 2) return; // (a phone: the pile is at the top)
  if (!dk || dk.offsetWidth === 0) { if (document.body.dataset.view === 'home') { box.classList.add('above'); box.style.setProperty('--tb', 'max(12px, var(--safe-b))'); } return; } // (the home page: at the very edge, below the friends and the rooms, whose names it covered)
  const d = dk.getBoundingClientRect(), left = box.getBoundingClientRect().left, room = d.left - left - 14;
  if (deskMode === 'bottom' || deskMode === 'side') { // (a lesson: the free corner beside the call bar; a long message stands over the foot of the picture, never on the switches of the strip)
    if (room >= 150) box.style.setProperty('--tw', Math.min(420, Math.floor(room)) + 'px'); const h = pile[0]?.el.offsetHeight || 0, rl = $('#deskRail'); if (!open?.el.matches('.as-foot') && room >= 150 && h <= innerHeight - d.top + 4) return;
    const over = open?.el.matches('.as-foot') ? open.el.offsetTop : deskMode === 'bottom' && rl?.offsetParent ? rl.getBoundingClientRect().top : d.top; /* (over the sheet of the pages, not on its rows) */ box.style.setProperty('--tw', Math.min(420, innerWidth - 2 * left) + 'px'); box.classList.add('above'); box.style.setProperty('--tb', Math.ceil(innerHeight - over + 12) + 'px'); return;
  }
  const pl = $('.grid[data-layout="solo"] > .tile.main > .tile-foot > .name')?.getBoundingClientRect(), on = pl?.height && pl.bottom <= d.top + 2 ? pl.top : 0; // (the plate of the friend stands on the slab where there is no room beside it: the notice stands on the plate, never over the name)
  if (room >= 280 && !on) box.style.setProperty('--tw', Math.min(420, Math.floor(room)) + 'px'); else if (d.top > 0) { box.classList.add('above'); box.style.setProperty('--tw', Math.min(420, innerWidth - 2 * left) + 'px'); box.style.setProperty('--tb', Math.ceil(innerHeight - (on || d.top) + 8) + 'px'); }
}
function arm(item) { if (item.o.sticky) return; item.t0 = performance.now(); clearTimeout(item.timer); item.timer = setTimeout(() => dismiss(item), item.left); }
function hold(item) { if (item.o.sticky || !item.t0) return; clearTimeout(item.timer); item.left = Math.max(600, item.left - (performance.now() - item.t0)); item.t0 = 0; }
function dismiss(item, quick) {
  const i = pile.indexOf(item); if (i < 0) return; pile.splice(i, 1); clearTimeout(item.timer);
  item.el.classList.add('out'); setTimeout(() => { item.el.remove(); if (toastBox.classList.contains('fan') && !toastBox.matches(':hover') && !toastBox.contains(document.activeElement)) fan(false); }, quick ? 200 : 260); layoutPile();
}
function layoutPile() {
  let y = 0; const fh = pile.length ? pile[0].el.offsetHeight : 0;
  pile.forEach((it, i) => { const h = it.el.offsetHeight; const d = Math.min(i, 3); it.el.style.setProperty('--i', d); it.el.classList.toggle('behind', i > 0); it.el.style.setProperty('--peek', (fh - h + d * 9) + 'px'); it.el.style.setProperty('--y', y + 'px'); y += h + 8; });
  const box = toastBox; box.style.setProperty('--fan-h', (y + 8) + 'px');
  document.body.classList.toggle('has-toast', pile.length > 0);
}
let fanT = 0;
function fan(on) { clearTimeout(fanT); toastBox.classList.toggle('fan', on); pile.forEach((it) => (on ? hold(it) : arm(it))); if (on && isTouch()) fanT = setTimeout(() => fan(false), 7000); } // (a finger does not leave the pile like a mouse does: opened by a tap, it closes by itself)
(() => {
  const box = toastBox;
  box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') fan(true); });
  box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') fan(false); });
  box.addEventListener('focusin', () => fan(true)); box.addEventListener('focusout', () => fan(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.entered && S.startedAt) { const tm = $('#timer'); if (tm) tm.textContent = fmtTime(Math.floor(together() / 1000)); tickDesk(); } box.classList.toggle('hold', document.hidden); pile.forEach((it) => { if (document.hidden) hold(it); else if (!box.classList.contains('fan')) arm(it); }); });
})();
function bindSwipe(item) { // thrown sideways with velocity; a request to enter is never thrown away by accident
  let s = null; const el = item.el;
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; s = { id: e.pointerId, x0: e.clientX, dx: 0, trail: [{ t: e.timeStamp, x: e.clientX, y: 0 }] }; });
  el.addEventListener('pointermove', (e) => { if (!s || e.pointerId !== s.id) return; s.dx = e.clientX - s.x0; s.trail.push({ t: e.timeStamp, x: e.clientX, y: 0 }); if (Math.abs(s.dx) < 8) return; try { el.setPointerCapture(e.pointerId); } catch {} el.style.transition = 'none'; el.style.transform = `translateX(${s.dx}px)`; el.style.opacity = String(1 - Math.min(1, Math.abs(s.dx) / 220)); });
  const up = (e) => { if (!s || e.pointerId !== s.id) return; const v = (Mv.speed(s.trail, e.timeStamp)[0] / 1000) * Math.sign(s.dx), go = e.type === 'pointerup' && !kept(item) && (Math.abs(s.dx) > 90 || (v > 0.5 && Math.abs(s.dx) > 24)); if (go && !RM.matches) { const w = el.offsetWidth + 40, o = Mv.spring('snap', Math.min(30, (v * 1000) / w)); el.animate([{ transform: `translateX(${s.dx}px)`, opacity: el.style.opacity || 1 }, { transform: `translateX(${Math.sign(s.dx) * w}px)`, opacity: 0 }], { duration: Math.min(200, o.duration), easing: 'ease-out', fill: 'forwards' }); } el.style.transition = el.style.transform = el.style.opacity = ''; if (go) { dismiss(item, true); item.o.swiped?.(); } else if (isTouch() && Math.abs(s.dx) < 8 && pile.length > 1) fan(!toastBox.classList.contains('fan')); s = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
const knockPending = () => pile.some((p) => p.o.knock);
function dropKnock(id) { const it = pile.find((p) => p.o.knock && String(p.o.id) === String(id)); if (it) dismiss(it); }
function swapLabel(btn, ms) { btn.classList.add('is-swapped'); clearTimeout(btn._s); btn._s = setTimeout(() => btn.classList.remove('is-swapped'), ms || 2500); }

function show(view) {
  const was = document.body.dataset.view, lit = was && was !== view && view !== 'home' && view !== 'ended' ? Mv.mass($('#' + was)) : null; // (the lit key that leads on: its light opens into the next page)
  const at = document.activeElement, sec = $('#' + view), lost = at && at !== document.body && !!at.closest('.view') && !sec.contains(at);
  for (const v of ['home', 'lobby', 'call', 'ended']) $('#' + v).hidden = v !== view;
  if (lost) setTimeout(() => { if (document.body.dataset.view === view && (!document.activeElement || document.activeElement === document.body)) sec.focus({ preventScroll: true }); }, 60); // (the key that was pressed is gone with its page: the focus goes to the new page, whose name a screen reader says)
  if (document.body.dataset.view !== view && $('#ask').open) $('#ask').close(); // (a question belongs to the page that asked it: "Удалить всё?" lay over a call that had been answered meanwhile)
  document.body.dataset.view = view; document.body.classList.toggle('in-call', view === 'call'); if (pile.length) toastFit();
  if (view !== 'call') document.body.dataset.scene = '';
  Mv.pour(lit, $('#' + was), sec);
}
const bool = (v, d) => (v === null || v === undefined ? d : v === '1');

// ---------------- state ----------------
const S = {
  token: sessionStorage.getItem('gc-token') || '', id: sessionStorage.getItem('gc-id') || uid(), name: localStorage.getItem('gc-name') || '', room: null, pass: '',
  ice: [], iceAt: 0, iceTtl: 0, iceP: null, iceNext: 0, iceGate: null, maxPeers: 8, hostId: null, annotOn: true, roomInfo: {},
  rawAudio: null, audioTrack: null, audioPipe: null, rawVideo: null, videoTrack: null, screenTrack: null, shareAudio: null, sfu: null, sfuMode: false, sfuReady: null, sfuTimer: null, sfuUp: false, sharing: false, sharp: localStorage.getItem('gc-sharp') === '1',
  micOn: true, camOn: true, facing: 'user', hand: false, rec: null,
  devices: { mic: localStorage.getItem('gc-mic') || '', cam: localStorage.getItem('gc-cam') || '', spk: localStorage.getItem('gc-spk') || '' },
  spatial: !IS_IOS && localStorage.getItem('gc-spatial') === '1' && !!window.StereoPannerNode, /* (an iPhone takes only what an element plays out of its microphone again; what Web Audio plays goes past that filter, and everybody hears themselves) */ autoHide: localStorage.getItem('gc-autohide') !== '0', focusMode: false, quality: localStorage.getItem('gc-quality') || 'max', studio: localStorage.getItem('gc-studio') === '1', denoise: bool(localStorage.getItem('gc-denoise2'), false),
  view: 'grid', pin: null, activeId: null, unread: 0,
  ws: null, wsTries: 0, wsTimer: null, wsPingAt: 0, wsPong: false, seat: false, netChanged: false, leaving: false, startedAt: 0, audioCtx: null, wakeLock: null,
};
try { sessionStorage.setItem('gc-id', S.id); } catch {}
const peers = new Map();
S.glow = localStorage.getItem('gc-glow') !== '0'; S.sounds = localStorage.getItem('gc-sounds') !== '0'; S.met = new Set(); S.live = false; S.entered = false; // live: from "join" until leaving (the socket and timers run); entered: the call view is on screen

// ---------------- media capture ----------------
// ---------------- media capture ----------------
function videoConstraints() {
  const ultra = S.quality === 'ultra';
  const base = IS_MOBILE ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : ultra ? { width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const c = { ...base, frameRate: { ideal: 30, max: 30 } };
  if (S.devices.cam && !IS_MOBILE) c.deviceId = { exact: S.devices.cam }; else if (IS_MOBILE) { if (S.facing === 'environment' && S.rearId) c.deviceId = { exact: S.rearId }; else c.facingMode = S.facing; }
  return c;
}
// 'all' (Chrome 141 and later): everything this computer plays is taken out of the microphone, with the system's own means where it has them, and not only what came over the connection. A real laptop, 2026-12-31: with plain true the others heard themselves a second time.
// A browser without it reads any word here as true. A phone does it in the system anyway.
const NO_ALL = { is: IS_MOBILE, film: false }; // is: it gave no sound here. film: somebody shows a film without its sound, which the others can hear through the microphone only
const strongEcho = () => !NO_ALL.is && S.rawAudio?.getSettings?.().echoCancellation === 'all';
async function echoAnew(why) { /* the microphone is opened again with the filter that is right now */ if (!S.live || LR.mic.busy || micBusy || !S.rawAudio) return; LR.mic.busy = true; logRow(`another echo filter: ${why}`); try { await swapAudio(); } finally { LR.mic.busy = false; updateControls(); } if (S.live && !S.audioTrack) { Object.assign(LR.mic, { want: true, force: true }); reacquire('mic'); } }
function audioConstraints() {
  const c = S.studio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, sampleRate: 48000 }
    : { echoCancellation: NO_ALL.is || NO_ALL.film ? true : 'all', noiseSuppression: !S.denoise, autoGainControl: true, channelCount: 1, sampleRate: 48000 };
  if (S.devices.mic) c.deviceId = { exact: S.devices.mic };
  return c;
}
let pair = null; // an iPhone asks at every start, once for each request: both devices in one request is one question. What is not taken within a few seconds is let go again
function askPair(again) { // (again: it was refused before, so only the first request of a tap brings the question back; the sharper picture is asked for afterwards)
  const at = performance.now(), a = audioConstraints(), v = videoConstraints(), full = { ...v, width: { exact: 1920 }, height: { exact: 1080 } }, get = (x) => navigator.mediaDevices.getUserMedia({ audio: a, video: x });
  const p = pair = (again ? get(v) : get(full).catch((e) => { if (e.name === 'NotAllowedError') throw e; return get(v); })).then(async (s) => { const video = s.getVideoTracks()[0] || null; if (again) await video?.applyConstraints(full).catch(() => {}); return { audio: s.getAudioTracks()[0] || null, video }; }, (e) => ({ no: e.name === 'NotAllowedError' && performance.now() - at > 500 })); // (no: a person has answered. A refusal at once is an old one from the settings, perhaps of one device only: each is tried by itself)
  p.then((h) => setTimeout(() => { if (pair === p) pair = null; if (h) { h.audio?.stop(); h.video?.stop(); h.audio = h.video = null; } }, 4000));
}
const noDev = { audio: '', video: '' }; // why there is no microphone / camera: 'No' (refused) | 'Busy' (another program has it) | 'None' (there is none)
async function getTrack(kind) {
  if (pair) { const h = await Promise.race([pair, sleep(20000)]), tr = h?.[kind]; if (tr) { h[kind] = null; if (tr.readyState === 'live') { if (kind === 'video') tr.contentHint = sharpNow() ? 'detail' : 'motion'; noDev[kind] = ''; return tr; } } if (h?.no && kind === 'video') { h.no = false; S.mediaDenied = true; noDev.video = 'No'; return null; } } // (refused together: the microphone is asked for once more by itself, the camera only by its key)
  const vc = kind === 'video' ? videoConstraints() : null;
  const exact = vc && S.quality !== 'ultra' ? { ...vc, width: { exact: 1920 }, height: { exact: 1080 } } : null; // Safari/Android/webcams silently give 720p for 'ideal': insist on 1080p first, then fall back
  const best = kind === 'video' ? [...(exact ? [exact] : []), vc] : [audioConstraints()].flatMap((c) => (c.echoCancellation === 'all' ? [c, { ...c, echoCancellation: true }] : [c])), usual = best.filter((c) => c.deviceId).map(({ deviceId, ...c }) => (kind === 'video' && IS_MOBILE ? { ...c, facingMode: S.facing } : c)); // (usual: the chosen device is unplugged; the other one, just as good, not 640x480 or without the echo filter)
  const attempts = [...best, ...usual, ...(kind === 'video' ? [{ facingMode: S.facing }] : []), true]; let why = 'None';
  for (const c of attempts) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ [kind]: c }); const tr = s.getTracks()[0];
      if (kind === 'video') tr.contentHint = sharpNow() ? 'detail' : 'motion'; else if (c.echoCancellation === true && c !== best[0] && best[0].echoCancellation === 'all') NO_ALL.is = true; /* (this microphone does not open with the strong filter) */ noDev[kind] = ''; return tr;
    } catch (e) { if (e.name === 'NotAllowedError') { S.mediaDenied = true; noDev[kind] = 'No'; return null; } if (/NotReadable|TrackStart|Abort/.test(e.name)) why = 'Busy'; }
  }
  noDev[kind] = why; return null;
}
// audio: raw mic -> (RNNoise) -> outgoing track
let audGen = 0, vidGen = 0; // a start that was overtaken (a second click, a device switch, leaving) must not leave its track running
const micSet = () => { for (const tr of [S.audioTrack, S.rawAudio]) if (tr) tr.enabled = S.micOn; }; // both ends of the noise filter: whichever of the two is on the wire, "off" is off
async function startAudio() {
  stopAudio(); const my = ++audGen; const raw = await getTrack('audio'); if (my !== audGen) { raw?.stop(); return S.audioTrack; } S.rawAudio = raw; guardTrack(raw, 'mic'); if (!raw) { S.audioTrack = null; return null; }
  S.audioTrack = raw; micSet(); if (S.live && (S.denoise || EG.known) && !S.studio) sendAudio(raw); if (await pipeUp(raw, my)) return S.audioTrack; // (true: it was overtaken)
  S.rec?.addAudio(S.audioTrack); S.watchTrack?.stop(); S.watchTrack = raw.clone(); S.watchTrack.enabled = true; if (S.live) armMuteWatch(); return S.audioTrack;
}
// The echo guard (echo-worklet.js). On a computer the page listens whether its own microphone gives back what the others say; once it is sure, their voices are taken out before anything is sent, and this computer remembers it for the next call. (An iPhone and an Android phone do it in the system; a microphone that passes through Web Audio there is lost at every interruption)
// For now it ONLY LISTENS and writes to the log (EG.known stays null): the first way to look for an echo (by loudness) took noise and quick answers for one in a real call and pushed the voice down. The new one goes by the pattern of the pitches; before it may touch a voice it has to be seen right in real calls
const EG = { known: null, off: null, n: 0, quiet: 0 }; try { localStorage.removeItem('gc-echo'); } catch {}
const egTracks = () => [...tiles.values()].filter((x) => !x.isSelf).flatMap(soundsOf).filter((e) => S.spatial || !e.muted).flatMap((e) => e.srcObject?.getAudioTracks?.() || []).concat(S.shareAudio ? [S.shareAudio] : []).filter((x, i, a) => a.indexOf(x) === i);
function egTell(m) {
  EG.top = Math.max(EG.top || 0, m.best); if (!m.hit && !m.found && ++EG.quiet < 9) return; EG.quiet = 0; logRow(`echo ${m.sure ? 'FOUND' : m.hit ? 'perhaps' : 'none'}: pattern ${Math.round((m.hit || m.found ? m.best : EG.top) * 100)}% alike, ${m.lag} ms behind, ${m.loud} dB, they spoke ${Math.round(m.far * 100)}%`); EG.top = 0; // (none: one row in three minutes)
}
function egTick() { // once a second: who is heard here; and the listening itself, as long as the guard does not stand in the way of the voice
  if (IS_MOBILE || !window.AudioWorkletNode) return; const raw = S.rawAudio, want = S.live && peers.size && raw?.readyState === 'live' && !S.studio && !S.audioPipe?.echo && !/^Fake /.test(raw.label); /* (the test devices of a browser beep on both sides in the same moment) */
  if (EG.off && (!want || EG.raw !== raw)) { EG.off(); EG.off = null; EG.n++; }
  if (want && !EG.off) { const my = ++EG.n; EG.raw = raw; EG.off = () => {}; Aud.watch(raw, null, egTell).then((off) => { if (my === EG.n) EG.off = off; else off(); }, () => {}); }
  if (S.live) Aud.far(egTracks());
}
async function pipeUp(raw, my) { // the noise filter and the echo guard, whichever is wanted. true: another start of the microphone has overtaken this one
  const noise = S.denoise && !S.studio, echo = !S.studio && EG.known; if (!noise && !echo) return false;
  let pipe = null; try { pipe = await Aud.pipe(raw, { noise, echo, tell: egTell }); } catch (e) { console.warn('sound filter unavailable', e); if (noise && echo) try { pipe = await Aud.pipe(raw, { noise: false, echo, tell: egTell }); } catch {} }
  if (my !== audGen) { pipe?.stop(); return true; } // (switched off again while it was loading: the filter of a microphone that is closed gives silence)
  if (pipe) { const old = S.audioPipe; pipe.echo = !!echo; S.audioPipe = pipe; S.audioTrack = pipe.track; micSet(); if (S.live) { Aud.far(egTracks()); sendAudio(S.audioTrack); } if (old) setTimeout(() => old.stop(), 400); const c = Aud.context(); if (c) { c.onstatechange = () => pipeSync(c); pipeSync(c); } } // (entered the call meanwhile: the raw microphone is on the wire)
  return false;
}
function pipeSync(c) { // the filter's own context stopped (iOS: a call, Siri, the lock): its track is silent, so the microphone itself goes out until it runs again
  const pt = S.audioPipe?.track; if (!pt || !S.rawAudio || c.state === 'closed') return; const tr = c.state === 'running' ? pt : S.rawAudio; if (S.audioTrack === tr) return; S.audioTrack = tr; micSet(); if (S.live) sendAudio(tr);
}
function stopAudio() { audGen++; stopMuteWatch?.(); stopMuteWatch = null; S.watchTrack?.stop(); S.watchTrack = null; S.audioPipe?.stop(); S.audioPipe = null; { const a = S.rawAudio, b = S.audioTrack; if (a || b) shut(() => { a?.stop(); b?.stop(); }); } S.rawAudio = S.audioTrack = null; }
const swapTr = (snd, tr) => snd && Promise.race([snd.replaceTrack(tr).catch(() => {}), sleep(2500)]); // (WebKit never answers for a connection that closes in the same instant: the camera key would be busy for ever)
const oldLines = (k, tr) => { const m = S.moved; if (!m) return; for (const [, , p] of m.pcs) if (k === 'mic') swapTr(p?.aSender, tr); else if (!S.sharing || p?.dual) swapTr(p?.vSender, tr); if (k === 'mic' || !S.sharing || S.sfuDual) m.sfu?.replace(k, tr); }; // while the connections change, the old ones still carry the call: another microphone, or a background that hides the room, has to reach them too
const sendAudio = (tr) => (oldLines('mic', tr), S.sfuMode ? S.sfu?.replace('mic', tr) : Promise.all([...peers.values()].map((p) => swapTr(p.aSender, tr))));
// Protocol 5: the screen goes on a line of its own, so while someone presents the camera stays on air. That holds per connection (a mesh peer that has the 4th line) or for the whole room (SFU:
// everybody must know 'sharev'). For a peer that does not, the screen still REPLACES the camera on the one video line, exactly as before: it sees the share, never the face.
const isDual = (p) => (p.sfuMode ? !!p.state?.sv : p.attached ? !!p.dual : p.v >= 5); // does this person's screen come on its own line? (before the first offer is read: what its version promises)
const sfuDualOk = () => [...peers.values()].every((p) => p.v >= 5); // one published camera for everybody: one old page and the room gets the old way
const camTrackFor = (p) => (S.sharing && !(p ? p.dual : S.sfuDual) ? S.screenTrack : S.fxRaw && S.rawVideo ? S.rawVideo : S.videoTrack); // what rides the camera line to that connection (null p: the SFU)
const sendVideo = (tr) => (oldLines('cam', tr), S.sfuMode ? (S.sharing && !S.sfuDual ? null : S.sfu?.replace('cam', tr)) : Promise.all([...peers.values()].map((p) => (S.sharing && !p.dual ? null : swapTr(p.vSender, tr)))));
const putTrack = (snd, tr) => { if (snd && (snd.track || null) !== (tr || null)) snd.replaceTrack(tr || null).catch(() => {}); }; // (the same track again would only restart the sender: the camera must not blink when a share starts)
function routeVideo() { // the camera line and the screen line of every connection carry what they should (called when a share starts, ends, changes or when the set of peers changes)
  if (S.sfuMode) { S.sfuDual = sfuDualOk(); const sf = S.sfu; if (!sf?.senders?.cam) return; { const c = camTrackFor(null) || null; if ((sf.real.cam || null) !== c) sf.replace('cam', c); } { const v = (S.sharing && S.sfuDual && S.screenTrack) || null; if ((sf.real.sharev || null) !== v) { sf.replace('sharev', v); if (sf.real.sharel) sf.replace('sharel', v); } } applySfuQuality(); return; } // (the group server forgets a line that was silent for 30 s: sfu.js knows and brings it back)
  for (const p of peers.values()) { if (!p.pc) continue; putTrack(p.vSender, camTrackFor(p)); putTrack(p.shSender, S.sharing && p.dual ? S.screenTrack : null); }
}
const sendShare = (tr) => (S.sfuMode ? S.sfu?.replace('share', tr) : Promise.all([...peers.values()].map((p) => swapTr(p.sSender, tr))));
async function swapAudio() {
  await startAudio(); sendAudio(S.audioTrack); applyQuality(); updateControls(); if (S.live) broadcastState(); selfLevel();
}
const selfLevel = () => { const me = tiles.get('self'); if (me) { me.stopLevel?.(); me.stopLevel = S.audioTrack ? makeLevel(new MediaStream([S.audioTrack]), (l) => speakLevel(me, l, S.micOn), () => S.ownLevel) : null; } }; // your own ring follows the new microphone
// video: raw camera -> (effects) -> outgoing track
const maxProcW = () => Math.min(S.fxW || 1920, IS_MOBILE && !(S.zoom > 1.001 && !S.zoomHw) ? 1280 : 1920); // (the lens does its zoom by itself: nothing is cropped)
const sharpNow = () => S.sharp || S.zoom > 2; // a zoomed far scene is detailed and mostly still: detail first (resolution held, frame rate gives way), as with "sharpness first"
async function startVideo() {
  stopVideo(); const my = ++vidGen; let raw = await getTrack('video'); if (!raw) return null; if (my !== vidGen) { raw.stop(); return S.videoTrack; }
  if (IS_MOBILE && !IS_IOS && S.facing === 'environment' && !S.devices.cam && !S.rearChecked) { /* (an iPhone gives the right one by itself: trying the others ended with the ultra-wide lens) */ raw = (await rearPick(raw)) || raw; if (raw.readyState === 'ended') raw = await getTrack('video'); if (!raw) return null; }
  if (my !== vidGen) { raw.stop(); return S.videoTrack; } S.rawVideo = raw; guardTrack(raw, 'cam'); await zoomAdopt(raw); await refreshPipeline(); if (S.live) setTimeout(broadcastState, 300); return S.videoTrack;
}
function stopVideo() { vidGen++; S.myOut = null; Fx.stop(); { const v = S.rawVideo; if (v) shut(() => v.stop()); } S.rawVideo = S.videoTrack = null; S.camSys = false; clearTimeout(S.camSysT); clearTimeout(S.zoomT); zoomUI(); }
async function refreshPipeline() { // returns true when the outgoing track changed
  const raw = S.rawVideo; if (!raw) return false; const before = S.videoTrack;
  if (Fx.isActive()) { const tr = Fx.running() ? Fx.track() : await Fx.start(raw, { maxW: maxProcW() }); if (S.rawVideo !== raw || !tr) return false; S.videoTrack = tr; }
  else { if (Fx.running()) Fx.stop(); S.videoTrack = S.rawVideo; }
  if (S.videoTrack) S.videoTrack.contentHint = sharpNow() ? 'detail' : 'motion';
  return before !== S.videoTrack;
}
async function pipelineChanged() {
  const changed = await refreshPipeline(); if (!changed) return;
  if (!$('#lobby').hidden) attachPreview(); if (S.live) await setOutgoingVideo(S.videoTrack); refreshFxLive();
}

// ---------------- Camera zoom ----------------
// Two paths, chosen per camera when it is acquired (zoomAdopt):
//  1. optical / lens zoom: the track reports capabilities.zoom (rear cameras of iPhones and Androids, many webcams). The device's own range is used in full. applyConstraints({advanced:[{zoom}]})
//     first, the plain {zoom} form when the advanced one does not take (WebKit); what worked is remembered. width/height/frameRate are restated every time.
//  2. digital: a crop of the finished picture inside the effects canvas (fx.js zoomStep), on top of auto-frame and every effect, with a light sharpening while zoomed beyond 1.5x.
//     When the camera can do 4K the capture is switched to 3840x2160 while zoomed in (hysteresis), so the crop is real detail. Cap: 6x on a rear camera with 4K, else 3x. Beyond SOFT it is upscaled ("soft").
// At 1x with no effect the canvas pipeline is not running at all: the raw camera track is sent again (zoomPipeSync). The value lives for the call only; flipping the camera or leaving resets it.
Object.assign(S, { zoom: 1, zx: 0.5, zy: 0.5, zoomHw: null, zoomForm: null, can4k: false, cap4k: false, capAt: 0, rearId: null, rearChecked: false });
const zFmt = (z) => (Math.round(z * 10) / 10).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '×';
const digMax = () => (S.facing === 'environment' && S.can4k ? 6 : 3);
const zoomMax = () => (S.zoomHw ? S.zoomHw.max : digMax());
const softFrom = () => (S.zoomHw ? Infinity : S.cap4k || (S.can4k && S.facing === 'environment') ? 4 : 2); // where a digital crop stops being real detail
const zoomMode = () => (S.zoomHw ? 'optical' : S.zoom > softFrom() ? 'soft' : 'digital');
const zoomMarks = () => [1, 2, 3, 5, 10].filter((m) => m <= zoomMax() + 1e-6);
function hwZoomCaps(tr) { try { const z = tr?.getCapabilities?.().zoom; if (z && Number.isFinite(z.max) && z.max >= 1.2) return { min: Math.max(1, z.min || 1), max: Math.min(20, z.max) }; } catch {} return null; }
const zoomCons = (z) => (S.zoomForm === 'plain' ? { zoom: z } : { advanced: [{ zoom: z }] });
let zoomHwBusy = false, zoomHwWant = null, pipeQ = Promise.resolve();
async function hwZoomOnce(tr, z) { // true when the track took the value; tries the advanced form, then the plain one, and remembers which
  const v = videoConstraints(), base = { width: v.width, height: v.height, frameRate: v.frameRate };
  const took = () => { const g = tr.getSettings?.().zoom; return typeof g !== 'number' || Math.abs(g - z) <= Math.max(0.05, z * 0.06); }; // a browser may accept a constraint it ignores: look at the setting
  for (const form of S.zoomForm ? [S.zoomForm] : ['adv', 'plain']) {
    try { await tr.applyConstraints({ ...base, ...(form === 'plain' ? { zoom: z } : { advanced: [{ zoom: z }] }) }); if (took()) { S.zoomForm = form; return true; } } catch (e) { if (S.zoomForm) break; }
  }
  return false;
}
async function hwZoomPush() { // latest value wins, one applyConstraints at a time, at most ~20 a second
  if (zoomHwBusy) return; zoomHwBusy = true;
  try {
    while (zoomHwWant != null) {
      const z = zoomHwWant; zoomHwWant = null; const tr = S.rawVideo; if (!tr || !S.zoomHw) break;
      if (!(await hwZoomOnce(tr, z))) { console.warn('lens zoom not accepted, digital instead'); S.zoomHw = null; zoomRange(); Fx.setZoom(S.zoom, S.zx, S.zy); zoomPipeSync(); zoomUI(); break; }
      await sleep(50);
    }
  } finally { zoomHwBusy = false; }
}
function zoomRange() { S.zoom = Math.min(S.zoom, zoomMax()); }
async function zoomAdopt(raw) { // a camera was (re)acquired (first start, device change, lifecycle recovery): pick its path and re-apply what was chosen
  S.zoomHw = hwZoomCaps(raw); zoomHwWant = null; S.zoomForm = null; S.cap4k = false; S.capAt = 0;
  try { S.can4k = (raw.getCapabilities?.().width?.max || 0) >= 3840 && (raw.getCapabilities?.().height?.max || 0) >= 2160; } catch { S.can4k = false; }
  zoomRange();
  if (S.zoomHw) { Fx.setZoom(1, 0.5, 0.5, true); S.zx = S.zy = 0.5; if (S.zoom > 1.001) { zoomHwWant = S.zoom; await hwZoomPush(); } }
  else { Fx.setZoom(S.zoom, S.zx, S.zy, true); await zoomCapture(true); }
  zoomUI();
}
function zoomReset() { S.zoom = 1; S.zx = S.zy = 0.5; zoomHwWant = null; S.zoomHw = null; S.cap4k = false; Fx.setZoom(1, 0.5, 0.5, true); clearTimeout(S.zoomT); zoomUI(); }
async function zoomCapture(force) { // digital zoom on a 4K-capable camera: capture 4K while zoomed in, 1080p otherwise; thresholds apart so it never flaps, and not more often than every 2.5 s
  if (S.zoomHw || !S.can4k || !S.rawVideo) return;
  const want = S.cap4k ? S.zoom > 1.15 : S.zoom > 1.4; if (want === S.cap4k) return;
  if (!force && Date.now() - S.capAt < 2500) return;
  S.cap4k = want; S.capAt = Date.now(); await applyCameraRes(); zoomQuality();
}
function zoomQuality() { // detail first while zoomed (see sharpNow)
  const h = sharpNow() ? 'detail' : 'motion'; for (const tr of [S.rawVideo, S.videoTrack]) if (tr && tr.contentHint !== h) { tr.contentHint = h; S.zoomHint = true; }
  if (S.zoomHint) { S.zoomHint = false; if (S.live) applyQuality(); }
}
function zoomPipeSync() { // the canvas pipeline runs only while something needs it (a crop that is shown or gliding back, or an effect)
  clearTimeout(S.zoomT); if (!S.rawVideo) return;
  if (document.hidden && Fx.zoom.z <= 1.001) Fx.setZoom(1, 0.5, 0.5, true); // a hidden tab draws no frames: do not wait for the glide
  zoomCapture().catch(() => {});
  const want = Fx.isActive(), have = Fx.running();
  if (want !== have) { pipeQ = pipeQ.then(() => pipelineChanged()).catch(() => {}); S.zoomT = setTimeout(zoomPipeSync, 200); return; }
  if ((Fx.zoomActive() && Fx.zoom.z <= 1.001) || (!S.zoomHw && S.can4k && S.cap4k !== (S.zoom > (S.cap4k ? 1.15 : 1.4)))) S.zoomT = setTimeout(zoomPipeSync, 300); // gliding back to 1x, or a capture switch waiting for its hold time
}
let hudT = 0;
function zoomHud() { const me = tiles.get('self'), h = me && $('.zhud', me.el); if (!h) return; h.textContent = `${zFmt(S.zoom)} · ${t('zm_' + zoomMode())}`; h.classList.add('show'); clearTimeout(hudT); hudT = setTimeout(() => h.classList.remove('show'), 1100); }
function setCamZoom(z, x, y) {
  if (!S.rawVideo) return; const max = zoomMax(), before = S.zoom;
  z = Math.min(max, Math.max(1, Math.round((+z || 1) * 20) / 20)); if (z < 1.03) z = 1;
  S.zoom = z; if (z === 1) { x = y = 0.5; }
  if (S.zoomHw) { zoomHwWant = z; hwZoomPush(); }
  else { const c = Fx.setZoom(z, x ?? S.zx, y ?? S.zy); S.zx = c.cx; S.zy = c.cy; }
  zoomPipeSync(); zoomUI(); zoomQuality(); if (z !== before) zoomHud();
}
const zoomRoots = new Set();
function zoomBuild(root, vertical) {
  if (!root) return; zoomRoots.add(root); root.dataset.o = vertical ? 'v' : 'h';
  const bt = (cls, d, ic) => `<button class="zs-b ${cls}" type="button" data-zd="${d}">${svg(ic, 'ic-m')}</button>`;
  const track = `<div class="zs-track" role="slider" tabindex="0" aria-valuemin="1" aria-orientation="${vertical ? 'vertical' : 'horizontal'}"><div class="zs-rail"><i class="zs-softz"></i><i class="zs-fill"></i><span class="zs-marks" aria-hidden="true"></span><i class="zs-thumb"></i></div></div>`;
  const val = '<button class="zs-val tnum" type="button"></button>';
  root.innerHTML = vertical ? bt('zs-plus', 1, 'plus') + track + bt('zs-minus', -1, 'minus') + val : bt('zs-minus', -1, 'minus') + track + bt('zs-plus', 1, 'plus') + val;
  const tr = $('.zs-track', root), rail = $('.zs-rail', root);
  const at = (e) => { const r = rail.getBoundingClientRect(), f = vertical ? 1 - (e.clientY - r.top) / (r.height || 1) : (e.clientX - r.left) / (r.width || 1); return 1 + Math.min(1, Math.max(0, f)) * (zoomMax() - 1); };
  tr.addEventListener('pointerdown', (e) => { if (e.button || !S.rawVideo) return; try { tr.setPointerCapture(e.pointerId); } catch {} tr.dataset.drag = '1'; e.preventDefault(); tr.focus({ preventScroll: true }); setCamZoom(at(e)); });
  tr.addEventListener('pointermove', (e) => { if (tr.dataset.drag) setCamZoom(at(e)); });
  const up = () => { delete tr.dataset.drag; }; tr.addEventListener('pointerup', up); tr.addEventListener('pointercancel', up); tr.addEventListener('lostpointercapture', up);
  tr.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.5, PageDown: -0.5 }[e.key];
    if (d != null) setCamZoom(S.zoom + d); else if (e.key === 'Home') setCamZoom(1); else if (e.key === 'End') setCamZoom(zoomMax()); else return;
    e.preventDefault(); e.stopPropagation();
  });
  root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.zd) setCamZoom(S.zoom + 0.5 * +b.dataset.zd); else if (b.classList.contains('zs-val')) setCamZoom(1, 0.5, 0.5); });
}
function zoomUI() {
  const cam = !!S.rawVideo, z = S.zoom, hi = zoomMax(), p = hi > 1 ? (z - 1) / (hi - 1) : 0, txt = zFmt(z), mode = zoomMode(), sf = softFrom(), pc = (v) => (((v - 1) / (hi - 1)) * 100).toFixed(2) + '%';
  const marks = zoomMarks().map((m) => `<i class="zs-mark" style="--m:${pc(m)}"><b>${m}×</b></i>`).join('');
  for (const root of zoomRoots) {
    root.style.setProperty('--p', (p * 100).toFixed(2) + '%'); root.style.setProperty('--soft', sf < hi ? pc(sf) : '100%'); root.classList.toggle('off', !cam); root.setAttribute('aria-label', t('zoomL')); root.dataset.mode = mode;
    const tr = $('.zs-track', root); tr.setAttribute('aria-valuemax', String(hi)); tr.setAttribute('aria-valuenow', String(z)); tr.setAttribute('aria-valuetext', `${txt}, ${t('zm_' + mode)}`); tr.setAttribute('aria-label', t('zoomL')); tr.setAttribute('aria-disabled', String(!cam)); tr.tabIndex = cam ? 0 : -1;
    const mk = $('.zs-marks', root); if (mk.dataset.k !== marks) { mk.dataset.k = marks; mk.innerHTML = marks; }
    const pl = $('.zs-plus', root), mi = $('.zs-minus', root), vl = $('.zs-val', root);
    pl.setAttribute('aria-label', t('zoomIn')); mi.setAttribute('aria-label', t('zoomOut')); pl.disabled = !cam || z >= hi; mi.disabled = !cam || z <= 1;
    vl.textContent = txt; vl.setAttribute('aria-label', `${txt}, ${t('zoomReset')}`); vl.disabled = !cam;
  }
  const me = tiles.get('self'); if (me) { me.el.classList.toggle('zoomed', z > 1.001 && !S.zoomHw); const zm = $('.zmode', me.el); if (zm) { zm.hidden = !cam; zm.dataset.mode = mode; zm.dataset.rest = z > 1.001 ? '' : '1'; zm.textContent = z > 1.001 ? `${txt} · ${t('zm_' + mode)}` : txt; zm.setAttribute('aria-label', t('zoomL') + ', ' + txt); zm.setAttribute('aria-haspopup', 'dialog'); } }
  for (const zc of $$('.dk-zoom')) { zc.hidden = !cam; $('span', zc).textContent = txt; zc.dataset.rest = z > 1.001 ? '' : '1'; }
  $('#mZoom').hidden = !cam || !S.live; $('#mZoomV').textContent = z > 1.001 ? txt : '';
  $('#zoomPopNote').textContent = t(!cam ? 'zoomNoCam' : S.zoomHw ? 'zoomHw' : 'zoomPan');
  const pr = $('#zoomPresets'); if (pr) { const k = zoomMarks().join(','); if (pr.dataset.k !== k) { pr.dataset.k = k; pr.innerHTML = zoomMarks().map((m) => `<button class="chip chip-btn" type="button" data-z="${m}">${m}×</button>`).join(''); } $$('button', pr).forEach((b) => { b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.z - z) < 0.06)); b.disabled = !cam; }); }
}
$('#zoomPresets').addEventListener('click', (e) => { const b = e.target.closest('button[data-z]'); if (b) setCamZoom(+b.dataset.z, 0.5, 0.5); });
// the rear camera: a phone has several lenses; the virtual multi-lens device ("Back Triple Camera", "Back Dual Wide Camera") is the one whose zoom crosses lenses. Pick by capability, once per session.
async function rearPick(raw) {
  S.rearChecked = true;
  try {
    const cur = raw.getSettings?.().deviceId, devs = (await enumerate()).filter((d) => d.kind === 'videoinput' && d.deviceId);
    const zmax = (tr) => { try { return tr.getCapabilities?.().zoom?.max || 1; } catch { return 1; } };
    const cands = devs.filter((d) => d.deviceId !== cur && /back|rear|environment|задн|основн/i.test(d.label || ''));
    if (!cands.length) { S.rearId = cur || null; return raw; }
    let best = { id: cur, z: zmax(raw) }; raw.stop(); const probes = [];
    for (const d of cands.slice(0, 5)) { try { const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: d.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); const tr = s.getVideoTracks()[0]; const z = zmax(tr); tr.stop(); probes.push([d.label, z]); if (z > best.z + 0.5) best = { id: d.deviceId, z }; } catch {} }
    S.rearId = best.id || null; S.rearProbe = probes;
    return (await getTrack('video')) || (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => s.getVideoTracks()[0]).catch(() => null)) || (S.rearId = null, await getTrack('video'));
  } catch (e) { console.warn('rear pick', e); S.rearId = null; return raw.readyState === 'ended' ? await getTrack('video') : raw; }
}
function bindSelfZoom(tile) { // on the big self picture: drag moves the crop, two fingers pinch
  const el = tile.el, ptrs = new Map(); let pan = null, pinch = null, from = null;
  const big = () => el.classList.contains('selfview') && !!S.rawVideo;
  el.addEventListener('pointerdown', (e) => {
    if (!big() || e.button || e.target.closest('button, .zoomctl')) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId); } catch {}
    if (ptrs.size === 1) from = { x: e.clientX, y: e.clientY, far: false };
    if (ptrs.size === 2) { if (from) from.far = true; const [a, b] = [...ptrs.values()]; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: S.zoom }; pan = null; }
    else if (ptrs.size === 1) pan = { x: e.clientX, y: e.clientY, cx: S.zx, cy: S.zy };
  });
  el.addEventListener('pointermove', (e) => {
    const q = ptrs.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY; if (from && Math.hypot(q.x - from.x, q.y - from.y) > 6) from.far = true;
    if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; setCamZoom(pinch.z0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0)); }
    else if (pan && S.zoom > 1.001 && !S.zoomHw) {
      const r = $('.tile-media', el).getBoundingClientRect(), mir = tile.video.classList.contains('mirror');
      setCamZoom(S.zoom, pan.cx + ((mir ? 1 : -1) * (e.clientX - pan.x)) / (r.width * S.zoom), pan.cy - (e.clientY - pan.y) / (r.height * S.zoom));
    }
  });
  const end = (e) => { if (ptrs.size === 1 && from?.far && ptrs.has(e.pointerId)) { from = null; swallowTileClick = true; setTimeout(() => { swallowTileClick = false; }, 300); } /* (the picture was moved, not pressed: it stays pinned) */ ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) pan = null; else if (ptrs.size === 1) { const [q] = [...ptrs.values()]; pan = { x: q.x, y: q.y, cx: S.zx, cy: S.zy }; } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
zoomBuild($('#zoomPopZs'), false);
async function enumerate() { try { return await navigator.mediaDevices.enumerateDevices(); } catch { return []; } }
async function buildDeviceSelects(container, onChange) {
  const devs = await enumerate();
  const mk = (label, key, list) => {
    if (list.length < 2) return null; // nothing to choose from: do not clutter the UI
    const wrap = document.createElement('label'); wrap.className = 'row row-select';
    wrap.innerHTML = `<span class="row-k"></span><span class="select"><select></select>${svg('chev-down', 'ic-m')}</span>`;
    wrap.querySelector('.row-k').textContent = label;
    const sel = wrap.querySelector('select'); sel.setAttribute('aria-label', label);
    sel.innerHTML = `<option value="">${esc(t('default'))}</option>` + list.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `${label} ${i + 1}`)}</option>`).join('');
    sel.value = list.some((d) => d.deviceId === S.devices[key]) ? S.devices[key] : '';
    sel.onchange = () => { S.devices[key] = sel.value; put('gc-' + key, sel.value); onChange(key); };
    return wrap;
  };
  container.innerHTML = '';
  [mk(t('mic'), 'mic', devs.filter((d) => d.kind === 'audioinput')), IS_MOBILE ? null : mk(t('cam'), 'cam', devs.filter((d) => d.kind === 'videoinput')),
    'setSinkId' in HTMLMediaElement.prototype ? mk(t('speaker'), 'spk', devs.filter((d) => d.kind === 'audiooutput')) : null].filter(Boolean).forEach((p) => container.appendChild(p));
  return container.children.length;
}

// ---------------- audio level (speaking detection + lobby meter) ----------------
// ---------------- audio level (speaking detection + lobby meter) ----------------
// iPhone, a trial (off by default; open the site once with ?audio=lite to switch it on, ?audio=full to switch it off): while a page has an open audio context, WebKit runs the whole sound of the phone in portions of 128 samples
// instead of 1024, about 375 wake-ups a second instead of 47 (MediaSessionManagerCocoa.mm, updateSessionState). A plain call needs the context for the level rings only, so here the levels come from the connection and the
// context is closed when nothing has used it for 12 s. Only close() counts: a suspended context keeps the small portions.
const LITE = (() => { try { const q = new URLSearchParams(location.search).get('audio'); if (q === 'lite' || q === 'full') localStorage.setItem('gc-audio', q); return IS_IOS && localStorage.getItem('gc-audio') === 'lite'; } catch { return false; } })();
function restCtx() { // (not without a live microphone: a page that records may open a new context without a tap, another one may not)
  const c = S.audioCtx; if (!c || S.ctxUse > 0 || S.rec || S.audioTrack?.readyState !== 'live' || performance.now() - S.ctxAt < 12000 || [...tiles.values()].some((x) => x.spat)) return; S.audioCtx = null; c.close().catch(() => {});
}
function ensureAudioCtx() {
  S.ctxAt = performance.now(); if (S.audioCtx?.state === 'closed') S.audioCtx = null;
  if (!S.audioCtx) { S.audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); S.audioCtx.addEventListener?.('statechange', onCtxState); }
  if (S.audioCtx.state !== 'running' && S.audioCtx.state !== 'closed') S.audioCtx.resume?.()?.catch?.(() => {}); // 'suspended', or Safari's 'interrupted' (a phone call, Siri, the screen locked)
  return S.audioCtx;
}
function makeLevel(stream, cb, from) { // from = where the level can be read without a context (see LITE)
  if (LITE && from) { const iv = setInterval(() => cb(from() || 0), 200); return () => clearInterval(iv); }
  let src, an;
  try { const ctx = ensureAudioCtx(); an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6; src = ctx.createMediaStreamSource(stream); src.connect(an); } catch { return () => {}; } S.ctxUse = (S.ctxUse || 0) + 1;
  const buf = new Uint8Array(an.fftSize), fine = new Float32Array(an.fftSize); let alive = true;
  const tick = () => { if (!alive) return; if (an.context.state !== 'running') { cb(0, 'asleep'); setTimeout(tick, 120); return; } /* (it would show the last moment before it fell asleep for ever) */ an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } let still = ''; if (!sum) { an.getFloatTimeDomainData(fine); if (!fine.some(Boolean)) still = 'dead'; } cb(Math.sqrt(sum / buf.length), still); setTimeout(tick, 120); }; // (still: why there is not a trace of sound. A live microphone always has a little noise)
  tick(); return () => { if (alive) S.ctxUse--; alive = false; try { src.disconnect(); } catch {} };
}
// Speaking: on after 120 ms above the threshold, off after 400 ms below; the level in the chip moves in four steps, at most four times a second, and stands still when silent
function speakLevel(tile, l, allow = true) {
  tile.lv = l;
  const now = performance.now(), loud = allow && l > 0.03;
  if (loud) { tile.loudAt ||= now; tile.quietAt = 0; } else { tile.quietAt ||= now; tile.loudAt = 0; }
  if (!tile.speaking && loud && now - tile.loudAt >= 110) { tile.speaking = true; tile.el.classList.add('speaking'); }
  else if (tile.speaking && !loud && now - tile.quietAt >= 400) { tile.speaking = false; tile.el.classList.remove('speaking'); }
  if (allow && l > 0.04) tile.lastLoud = now;
  const q = !tile.speaking ? 0 : l < 0.05 ? 1 : l < 0.12 ? 2 : 3;
  if (q !== tile.lq && now - (tile.lqAt || 0) >= 240) { tile.lq = q; tile.lqAt = now; for (const x of tile.el.querySelectorAll('.lvl')) x.dataset.l = q; }
}

// ---------------- the light (screens without live video only) ----------------
// A GPU draws it for next to nothing; a software rasteriser (no GPU, a blocklisted driver) would burn the processor the call needs: then the baked still, like without WebGL
const skyNow = () => getComputedStyle(document.documentElement).getPropertyValue('--onyx-0').trim() || '#00304f';
let ambName = null; // the ground of a page is the hour outside (public/hour.js); what is said here is only which page it lies under, for the styles
function setAmbient(name) { const b = document.body; ambName = name || null; b.dataset.ambient = name ? 'on' : 'off'; b.dataset.amb = name || ''; }

// ---------------- Views: home ----------------
let homeNoteKey = null, homeErrKey = null, entered = false;
function homeNote(key) { // a refusal is said by the headline itself, beside the closed door, with one line of advice; anything smaller is a line of its own
  homeNoteKey = key || null; const n = $('#homeNote'), shut = SHUT.includes(key), l = $('#homeLede'), m = shut ? /^(.+?)[.:]\s+(.+)$/.exec(t(key)) : null, own = shut && (key + 'P' in I18N.ru); n.hidden = !key; n.classList.toggle('sr', shut); if (key) n.querySelector('span').textContent = t(key); $('#home').classList.toggle('is-shut', shut);
  for (const x of $$('#homeTitle > .ln')) x.hidden = shut; const h = $('#homeShut'); h.hidden = !shut; h.textContent = shut ? (m && !own ? m[1] + '.' : t(key)) : ''; l.hidden = !!key && !shut; l.textContent = shut ? (own ? t(key + 'P') : m ? m[2][0].toUpperCase() + m[2].slice(1) : '') : t('homeLede'); homeKeys();
}
function nameError(on, key = 'errName') {
  const code = key === 'errCode', inp = $(code ? '#joinCode' : '#homeName'), f = inp.closest('.field'), help = $(code ? '#codeHelp' : '#homeHelp'); if (code || !on) { const h = $('#codeHelp'); h.textContent = ''; h.classList.remove('err'); $('#joinCode').closest('.field').classList.remove('invalid'); $('#joinCode').removeAttribute('aria-invalid'); }
  homeErrKey = on ? key : null; f.classList.toggle('invalid', !!on); help.classList.toggle('err', !!on); help.textContent = on ? t(key) : '';
  if (on) { inp.setAttribute('aria-invalid', 'true'); if (key === 'errName') inp.focus(); } else inp.removeAttribute('aria-invalid');
}
function homeFace(which) {
  $('#homeFaces').dataset.face = which; $('.face-new').toggleAttribute('inert', which !== 'new'); $('#joinForm').toggleAttribute('inert', which !== 'code');
  if (which === 'code' && !isTouch()) setTimeout(() => $('#joinCode').focus(), 120);
}
const SHUT = ['noteDeclined', 'noteLocked', 'noteFull', 'noteBadLink', 'deniedNames', 'deniedMany', 'deniedRemoved']; // refusals that are said on the home page: the door is closed
function paintArt(el, k, html) { if (!el || el.dataset.k === k) return; el.dataset.k = k; el.innerHTML = html; } // one picture of a screen: asked for when that screen is shown, kept while it says the same
const hasNote = () => SHUT.includes(homeNoteKey);
function hero() { const shut = SHUT.includes(homeNoteKey), wait = homeNoteKey === 'noteFull' || homeNoteKey === 'deniedMany'; // full or too many tries: only wait, so an hourglass and not the closed door
  paintArt($('#hero'), wait ? 'sand' : shut ? 'shut' : 'win', wait ? scene2('sand', 'hero-shut', true) : shut ? scene('s/closed', 'hero-shut', true) : drawnPair()); homeSky(); }
// the other half of the first page is the sky of whoever is called: eight hours behind mine, because then one of the two always has day while the other has night. On a tall page only the picture is parted, the words and keys stand in my hour
function homeSky() {
  if (!window.Hour) return; const o = Hour.of(Hour.mine() - 480), wide = getComputedStyle($('.sky-b')).display !== 'none', set = (el, on) => { if (el) on ? Hour.put(el, o) : Hour.off(el); };
  set($('#hero .mama'), true); set($('#home .sky-b'), wide); /* (the keys belong to me: they have the colour of my own hour on every page, the friend's sky is behind the picture only) */ set($('#home .mast-r'), wide && $('#home').classList.contains('is-shut')); // (a phone on its side: the name and the language stand over my own column, in my sky)
}
addEventListener('resize', () => { if (!$('#home').hidden) homeSky(); }); addEventListener('hour', () => { if (!$('#home').hidden) homeSky(); }); // (the sky over my window has moved on, or the computer has woken up: hour.js says so)
let homeM = null, homeP = null, bip = null; // public/home.js: the rooms of this device, the Home Screen help. A guest who opens a call link never loads it.
const a2hsWanted = () => isTouch() && !INSTALLED && localStorage.getItem('gc-a2hs') !== '0';
addEventListener('beforeinstallprompt', (e) => { if (!isTouch()) return; e.preventDefault(); bip = e; }); addEventListener('appinstalled', () => { bip = null; a2hsOff(); });
function a2hsOff() { try { localStorage.setItem('gc-a2hs', '0'); } catch {} homeRooms(myRooms().length); }
function homeRooms(n) { // what the page shows is known before the module is here: nothing jumps when it arrives
  const f = CALLS ? myPeople() : 0, more = !!CALLS && !f; // one quiet line leads to both as long as there is nobody to call
  document.body.classList.toggle('has-rooms', n > 0 || f > 0); document.body.classList.toggle('has-both', n > 0 && f > 0); document.body.classList.toggle('few-rooms', n + f > 0 && n + f <= 3); $('#myRooms').hidden = !n; $('#myPeople').hidden = !f; $('#roomNew').hidden = n > 0 || more; $('#peopleNew').hidden = !more; $('#peopleNew').textContent = t(n ? 'personAdd' : 'peopleHub'); $('#a2hsOpen').hidden = !a2hsWanted(); const any = !n || more || a2hsWanted(); $('#homeWords').hidden = !hasWords(); $('#homeLinks').hidden = !any; document.body.classList.toggle('has-links', any); if (!$('#home').hidden) hero();
  if (ambName === 'home') setAmbient('home', true); keepSync();
}
function homeLoad() {
  return homeP ||= part('/home.js?v=1').then((m) => {
    addStrings(m.STR); homeM = m.createHome({ $, $$, t, esc, svg, toast, byHand, live, noLoad, refocus, keepFocus, touch: isTouch, rooms: myRooms, week: weekNote, homeRooms, origin: LINKS, tail: enTail, link: roomLink, words: () => `${rnd(WORDS_A)}-${rnd(WORDS_B)}`, join: quickJoin, open: (tr, k) => { if (open?.name !== 'home') openOverlay('home', tr, k); }, close: (now) => { if (open?.name === 'home') closeOverlay(now); }, isOpen: () => open?.name === 'home', a2hsOff, bip: () => bip, bipUsed: () => { bip = null; } });
    homeM.render(); return homeM;
  }).catch((e) => { console.warn('home', e); homeP = null; staleProbe('/home.js?v=1'); return null; });
}
// ---- people one can call (public/calls.js): loaded when there are some, by an invitation or by a tap. Without the server's keys (or with CALLS=0) there is no trace of it.
const metaOf = (n) => { const v = document.querySelector(`meta[name="${n}"]`)?.content || ''; return v.startsWith('__') ? '' : v; };
const CALLS = metaOf('glass-calls'), SW = metaOf('glass-sw'); let callsM = null, callsP = null;
const callKey = () => { try { return localStorage.getItem('gc-callkey'); } catch { return null; } };
function myPeople() { try { return JSON.parse(localStorage.getItem('gc-people') || 'null')?.f?.length || 0; } catch { return 0; } }
function callsLoad() {
  if (!CALLS) return Promise.resolve(null);
  return callsP ||= part('/calls.js?v=1').then(async (m) => {
    addStrings(m.STR); callsM = await m.createCalls({ $, $$, t, esc, svg, toast, byHand, dismiss, live, noLoad, refocus, keepFocus, S, peers, vapid: CALLS, origin: LINKS, tail: enTail, touch: isTouch, ios: IS_IOS, installed: INSTALLED, ask, audio: ensureAudioCtx, leave, join: quickJoin, worker: swOn, label: nameCall, callOf: (room) => callNames[room], tidy: () => closeOverlay(true, true), hasRooms: () => myRooms().length > 0, week: weekNote,
      homeSync: () => homeRooms(myRooms().length), setName: (n) => { if (!S.live) { S.name = n; S.noName = false; } try { localStorage.setItem('gc-name', n); } catch {} $('#homeName').value = n; nameError(false); }, newRoom: async () => (await homeLoad())?.newRoom($('#peopleNew')), a2hs: async () => (await homeLoad())?.help($('#a2hsOpen')),
      open: (tr, k) => { if (open?.name !== 'people') openOverlay('people', tr, k); }, close: (now) => { if (open?.name === 'people') closeOverlay(now); }, isOpen: () => open?.name === 'people' }); return callsM;
  }).catch((e) => { console.warn('calls', e); callsP = null; staleProbe('/calls.js?v=1'); callsAgain(); return null; });
}
let callsN = 0, callsT = 0; function callsAgain() { clearTimeout(callsT); if (!callsM && callKey()) callsT = setTimeout(callsLoad, Math.min(60000, 3000 * 2 ** callsN++)); } // (the list did not come: the home page would show "Позвонить" with nothing under it until it is opened anew)
addEventListener('online', () => { if (CALLS && !callsM && callKey()) { callsN = 0; callsLoad(); } });
// On a device with a list of people the name belongs to its owner: what somebody types in a lobby (a child's lesson on the mother's computer) counts for that room only, or all her friends would see it.
const ownName = () => { if (!CALLS || !myPeople()) return ''; try { return localStorage.getItem('gc-name') || JSON.parse(localStorage.getItem('gc-people')).me.n || ''; } catch { return ''; } };
function asName(room, n) { let o = {}; try { o = JSON.parse(localStorage.getItem('gc-as') || '{}') || {}; } catch {} if (n === undefined) return typeof o[room] === 'string' ? o[room] : null; delete o[room]; if (n !== null) o[room] = n; try { localStorage.setItem('gc-as', JSON.stringify(Object.fromEntries(Object.entries(o).slice(-20)))); } catch {} }
const codeLike = (s) => !/\/r\//.test(s) && (/^\s*[a-zа-я2-9]{4}[-\s\u2010-\u2015\u2212]*[a-zа-я2-9]{4}\s*$/i.test(s) || /(?:^|[^a-zа-я0-9-])[a-zа-я2-9]{4}\s?[-\u2010-\u2015\u2212]\s?[a-zа-я2-9]{4}(?![a-zа-я0-9]|\s?[-\u2010-\u2015\u2212])/i.test(s)); // could there be a code in it (which one, and whether, is asked in calls.js)
const inviteIn = (s) => (CALLS && (/\/add(?:\?en)?#[A-Za-z0-9-]{8}/.test(s) || /^\s*[A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4}\s*$/.test(s)) ? s : ''); // an invitation typed where a room's code belongs
$('#peopleNew').onclick = async (e) => (await callsLoad() || void noLoad())?.show(myRooms().length ? 'add' : 'hub', $('#peopleNew'), e.detail === 0);
// The service worker (public/sw.js): only for the Home Screen app and for people who can be called, long after the page is up. SW=0 on the server takes it away.
let swP = null; const swOn = () => (swP ||= navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch((e) => { swP = null; throw e; }));
if ('serviceWorker' in navigator) addEventListener('load', () => setTimeout(() => {
  if (SW === '0') navigator.serviceWorker.getRegistrations().then((a) => a.forEach((r) => r.unregister()), () => {}); else if (INSTALLED || (CALLS && callKey())) swOn().catch(() => {});
  if (CALLS && callKey()) callsLoad(); // (in a call too: somebody who calls meanwhile is mentioned quietly)
}, 3000));
$('#roomNew').onclick = async (e) => (await homeLoad() || void noLoad())?.newRoom($('#roomNew'), e.detail === 0);
$('#a2hsOpen').onclick = async (e) => (await homeLoad() || void noLoad())?.help($('#a2hsOpen'), e.detail === 0);
async function quickJoin(room) { // one tap on a room of yours: the lobby is only passed through while the camera starts; it stays when the camera or the microphone is refused
  if (!needName()) { live(t('errName')); return; } if (!Mv.from(1500)) { const f = callNames[room]; Mv.forget(); Mv.stood($(f ? `[data-person="${CSS.escape(String(f.i))}"] .med` : `[data-room="${CSS.escape(room)}"] .med`)); } ensureAudioCtx(); closeOverlay(true, true); history.pushState({}, '', roomPath(room)); S.quick = room; $('#joinBtn').classList.add('busy');
  await startLobby(room); if (S.quick !== room) return; /* (another one was tapped meanwhile) */ const go = S.room === room && !S.live && !$('#lobby').hidden && $('#preview').dataset.media !== 'denied' && !(S.micOn && !S.audioTrack && ['No', 'Busy'].includes(noDev.audio)); S.passed = go; if (!go) Mv.drop(true); S.quick = null; $('#joinBtn').classList.remove('busy'); if (go) $('#joinBtn').click(); else if (S.room === room && !S.live && !$('#lobby').hidden) ncStart();
}
function startHome(note) {
  homeRooms(myRooms().length); if (CALLS && myPeople()) callsLoad(); if (myRooms().length) homeLoad().then((h) => h?.render());
  { const own = ownName(); if (own && !S.live) { S.name = own; S.noName = false; } } show('home'); callsM?.seen(); $('#homeName').value = S.noName ? '' : S.name; homeFace('new'); nameError(false); homeNote(note); hero(); setAmbient('home'); document.title = t('titleHome');
  if (!entered && !RM.matches) { entered = true; const h = document.documentElement; h.classList.add('enter'); setTimeout(() => h.classList.remove('enter'), 1700); }
  entered = true;
}
function needName() { const n = $('#homeName').value.trim() || ($('#home').hidden ? ownName() || S.name : ''); /* ("Ответить" on the farewell page or in a lobby: the field of the home page was never filled in there) */ if (!n) { nameError(true); return null; } nameError(false); if (S.noName && $('#home').hidden) return n; S.name = n; S.noName = false; put('gc-name', n); return n; }
$('#newCall').onclick = () => { if (needName()) goRoom(S.knock || newRoomId()); };
$('#haveCode').onclick = () => { if (!S.knock) return homeFace('code'); homeNote(null); hero(); $('#home').focus({ preventScroll: true }); };
function homeKeys() { // not let in: the light is on the way back to that door, beside it the way to the page itself
  S.knock = homeNoteKey === 'noteDeclined' ? S.knockRoom || null : null; for (const [id, k] of [['#newCall', S.knock ? 'knockAgain' : 'newCall'], ['#haveCode', S.knock ? 'toHome' : 'haveCode']]) { const b = $(id); b.dataset.i18n = k; b.textContent = t(k); }
}
$('#codeBack').onclick = () => { nameError(false); homeFace('new'); $('#haveCode').focus(); };
let codeBusy = false;
$('#joinForm').onsubmit = async (e) => { e.preventDefault(); const raw = $('#joinCode').value; if (codeBusy) return; const isInv = async () => { const b = $('#joinForm .btn.primary'), tm = setTimeout(() => b?.classList.add('busy'), 300); codeBusy = true; try { return await (await callsLoad())?.typed(raw); } finally { codeBusy = false; clearTimeout(tm); b?.classList.remove('busy'); } }; if (CALLS && !inviteIn(raw) && codeLike(raw) && await isInv()) { $('#joinCode').value = ''; homeFace('new'); return; } /* (an invitation typed in small letters, on a Russian keyboard or pasted with its whole message looks like a room: asked first) */ if (inviteIn($('#joinCode').value)) { const s = $('#joinCode').value; $('#joinCode').value = ''; homeFace('new'); callsLoad().then((m) => m?.route('#' + s.replace(/^.*\/add#/, ''), true)); return; } const r = cleanRoom($('#joinCode').value); if (!r) { nameError(true, 'errCode'); $('#joinCode').focus(); return; } if (needName()) goRoom(r); };
$('#homeName').addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if ($('#homeFaces').dataset.face === 'code') $('#joinCode').focus(); else $('#newCall').click(); });
$('#joinCode').addEventListener('input', () => { if (homeErrKey === 'errCode') nameError(false); });
$('#homeName').addEventListener('change', () => { const n = $('#homeName').value.trim(); if (!n) return; S.name = n; S.noName = false; try { localStorage.setItem('gc-name', n); } catch {} callsM?.syncName(); }); // (the friends in "Позвонить" see the same name)
$('#homeName').addEventListener('input', () => { if ($('#homeName').closest('.field').classList.contains('invalid') && $('#homeName').value.trim()) nameError(false); });
function switchLang() { // from the home page, the lobby or the call's settings: everything on screen, including a stored error or note, is said again in the other language
  lang = lang === 'ru' ? 'en' : 'ru'; put('gc-lang', lang); applyI18n(); relabelStk(); AN?.repaintBars(); layout(); zoomUI(); homeNote(homeNoteKey); if (homeErrKey) $(homeErrKey === 'errCode' ? '#codeHelp' : '#homeHelp').textContent = t(homeErrKey); homeM?.render(); callsM?.words(); WD?.relang(); GM?.words(); FM?.words(); MW?.sync(); GP?.words(); ncDraw(); lobbyWords(); if (!$('#lobby').hidden && S.room) { paintLobbyRoom(); document.title = `${roomTitle(S.room)} — Glass`; } simpleSync();
  if (!$('#home').hidden) document.title = t('titleHome'); if (S.room && location.pathname === '/r/' + S.room && !location.hash) history.replaceState(history.state, '', roomPath(S.room)); const pe = $('#passErr'); if (pe.dataset.k && !pe.hidden) pe.textContent = t(pe.dataset.k);
}
$('#lang').onclick = switchLang; $('#lobbyLang').onclick = switchLang;
const roomPath = (room) => `/r/${room}${S.simpleLink ? '?simple=1' + (lang === 'en' ? '&en' : '') : enTail()}`; // (the address is copied from the browser's own line as well)
function goRoom(room) { history.pushState({}, '', roomPath(room)); startLobby(room); }

// ---------------- Views: lobby ----------------
let previewStop = null;
function lobbyFace(which) { // the column has three faces: the form, the room's password, waiting for the host
  $('#lobbySide').dataset.face = which; $('#formWrap').hidden = which !== 'form'; $('#passWrap').hidden = which !== 'pass'; $('#waitWrap').hidden = which !== 'wait';
  if (which !== 'form') { clearTimeout(S.busyT); $('#joinBtn').classList.remove('busy'); }
}
function syncJoinLabel() { const no = $('#preview').dataset.media === 'denied' && !S.move; $('#joinBtn').classList.toggle('primary', !no); $('#joinBtn').classList.toggle('ghost', no); $('#joinBtn .btn-label').textContent = t(S.move ? 'mvJoin' : $('#preview').dataset.media === 'denied' ? 'joinNoCam' : 'join'); }
function lobbyWords() { // what the lobby has said already, in the language of the moment
  if ($('#lobby').hidden) return; syncJoinLabel(); lobbySync(); if (S.move) $('#mvHint').textContent = t(mvWords()); $('#advV').textContent = t($('#lobbyPass').value ? 'passSet' : 'fxNone');
  const h = $('#lobbyHint'); if (!h.hidden && h.dataset.k) lobbyHint(h.dataset.k); if ($('#preview').dataset.media === 'denied') deniedHow(); rebuildLobbyDevices();
}
function syncFlip() { // the slot stays when the camera is off: Leave never moves
  const camOn = S.live ? !!S.videoTrack : S.camOn;
  for (const f of [$('#bFlip'), $('#pvFlip')]) { f.hidden = !IS_MOBILE; f.disabled = !camOn; f.setAttribute('aria-label', t(!camOn ? 'flipNeedCam' : S.facing === 'user' ? 'flipFront' : 'flipBack')); }
}
for (const [id, on, off, k] of [['#bMic', 'klMic', 'klMicOff', 'mic'], ['#bCam', 'klCam', 'klCamOff', 'cam'], ['#pvMic', 'klMic', 'klMicOff', 'mic'], ['#pvCam', 'klCam', 'klCamOff', 'cam']]) { // a key is called by the word that is seen on it, then by what it is
  const b = $(id), say = () => { const s = `${t(b.getAttribute('aria-pressed') === 'false' ? off : on)}, ${t(k).toLowerCase()}`; if (b.getAttribute('aria-label') !== s) b.setAttribute('aria-label', s); }; new MutationObserver(say).observe(b, { attributes: true, attributeFilter: ['aria-pressed', 'aria-label'] }); say();
}
function lobbySync() {
  const pv = $('#preview'), micOk = S.micOn && !!S.audioTrack, micSoon = S.micOn && opening.mic > 0;
  $('#pvMic').setAttribute('aria-pressed', String(micOk || micSoon)); $('#pvCam').setAttribute('aria-pressed', String(S.camOn && (!!S.videoTrack || opening.cam > 0))); // ("on" only when there is one, or it is just being opened)
  pv.classList.toggle('mic-off', !micOk && !micSoon); pv.classList.toggle('cam-off', !(S.camOn && S.videoTrack));
  $('#previewVideo').classList.toggle('mirror', S.facing === 'user');
  $('#meterCap').textContent = t(!S.micOn ? 'micOffCap' : micOk ? (S.heard && !S.micCap ? 'heard' : S.micCap || 'micSay') : micSoon ? 'micWait' : 'micNot');
  if (!micOk) meterShow(0);
  syncFlip(); fxValues(); ncDraw();
}
const meterTicks = (() => { const m = $('#pvMeter'); m.innerHTML = '<i></i>'.repeat(32); return $$('i', m); })();
let meterLvl = 0, meterN = -1;
function meterShow(target) { // levels ease, never jump
  meterLvl += (target - meterLvl) * 0.45; if (target === 0 && meterLvl < 0.02) meterLvl = 0;
  const n = Math.round(meterLvl * meterTicks.length); if (n === meterN) return; meterN = n;
  meterTicks.forEach((x, i) => x.classList.toggle('on', i < n)); $('#pvMeter').setAttribute('aria-valuenow', Math.round(meterLvl * 100));
}
const opening = { mic: 0, cam: 0 }; // being opened right now
async function openDev(kind) { opening[kind]++; lobbySync(); try { await (kind === 'mic' ? startAudio() : startVideo()); } finally { opening[kind]--; if (!$('#lobby').hidden) attachPreview(); if (S.live) devLate(kind); } } // (each shows as soon as it is there: a background effect may take seconds)
function devLate(kind) { // "Войти" was pressed before it was open (the question of the browser had been overlooked): on the wire with it
  if (kind === 'cam') { if (S.videoTrack) setOutgoingVideo(S.videoTrack).catch(() => {}); } else if (S.audioTrack) { sendAudio(S.audioTrack); applyQuality(); updateControls(); broadcastState(); selfLevel(); }
}
function mediaHint() { // what is missing and what to do about it
  const a = S.micOn && !S.audioTrack ? noDev.audio : '', v = S.camOn && !S.videoTrack ? noDev.video : ''; if (!navigator.mediaDevices?.getUserMedia) return lobbyHint(isSecureContext ? 'noRtc' : 'httpsOnly');
  lobbyHint($('#preview').dataset.media === 'denied' ? null : a && v ? 'noMedia' : a ? 'mic' + a : v === 'None' ? 'noCamNote' : v ? 'cam' + v : null);
}
let previewOf = null;
// An iPhone puts the sound of a page to sleep when the app is put away (and does not always wake it), or hands out a microphone that gives nothing but zeros. In a call recover() deals with that; here in the lobby the meter stood still and nobody said why.
const dead = { at: 0, n: 0, woke: 0 };
function lobbyMic(still) { // from the meter, eight times a second
  const now = performance.now(); let cap = ''; if (!still || !S.micOn || !S.audioTrack || document.hidden) dead.at = 0; else { dead.at ||= now; const ms = now - dead.at;
    if (still === 'asleep') { if (now - dead.woke > 1500) lobbyWake(); if (ms > 1200) cap = IS_MOBILE ? 'micTap' : 'micClick'; }
    else if (ms > 3000 && IS_IOS && !opening.mic) { if (dead.n < 2) { dead.n++; dead.at = 0; if (dead.n > 1) { const c = S.audioCtx; S.audioCtx = null; c?.close().catch(() => {}); } openDev('mic'); } else cap = 'micDead'; } }
  if (cap !== (S.micCap || '')) { S.micCap = cap; lobbySync(); }
}
function lobbyWake() { if ($('#lobby').hidden || S.live) return; dead.woke = performance.now(); wake(S.audioCtx); try { wake(Aud.context?.()); } catch {} const v = $('#previewVideo'); if (v.srcObject && v.paused) v.play().catch(() => {}); }
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, lobbyWake, { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { dead.n = dead.at = 0; lobbyWake(); } });
function attachPreview() {
  const pv = $('#previewVideo'); if ((pv.srcObject?.getVideoTracks()[0] || null) !== (S.videoTrack || null)) pv.srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null; if (previewStop && previewOf === S.rawAudio) return lobbySync(); previewStop?.(); previewStop = null; previewOf = S.rawAudio; // (the microphone itself: behind the noise filter silence is a row of zeros)
  if (S.audioTrack) previewStop = makeLevel(new MediaStream([S.rawAudio]), (l, still) => { lobbyMic(still); if (l > 0.03 && S.micOn && !S.heard) { S.heard = true; lobbySync(); } if (!document.hidden) meterShow(S.micOn ? Math.min(1, l * 7) : 0); });
  lobbySync();
}
// ---- the connection check: a few seconds, next to no traffic, in plain words; joining never waits for it (public/netcheck.js)
let nc = null; // { m, run, res, no }
function ncStop() { nc?.run?.cancel(); nc = null; $('#ncRow').setAttribute('aria-expanded', 'false'); $('#ncBody').hidden = true; }
async function ncStart() {
  if (S.simple || S.quick) return; const me = (nc = { m: nc?.m || null, run: null, res: null }); ncDraw();
  try { me.m ||= await part('/netcheck.js?v=1').then((m) => { addStrings(m.STR); return m; }); } catch { if (nc === me) { me.no = true; ncDraw(); } staleProbe('/netcheck.js?v=1'); return; }
  if (nc !== me || S.live || $('#lobby').hidden) return; me.run = me.m.check(STUN_ONLY); const res = await me.run.done; if (nc !== me) return; me.res = res; ncDraw();
}
function ncDraw() {
  const v = $('#ncV'), b = $('#ncBody'), sv = $('#lobbySetV'); if (!nc) return; queueMicrotask(() => { sv.textContent = v.dataset.k === 'warn' ? v.textContent : ''; sv.dataset.k = v.dataset.k || ''; }); if (!nc.res) { v.textContent = t(nc.no ? 'ncFail' : 'ncRun'); v.dataset.k = ''; b._h = ''; b.innerHTML = `<p class="help">${esc(t(nc.no ? 'gmNoLoad' : 'ncRun'))}</p>`; return; }
  const k = nc.m.verdict(nc.res), txt = t(k); if (v.textContent !== txt) v.textContent = txt; v.dataset.k = k === 'ncOk' ? '' : 'warn'; if (b.hidden) return;
  const html = `<ul class="nc-list">${nc.m.lines(nc.res, { cam: !!S.videoTrack, camOn: S.camOn, mic: !!S.audioTrack, micOn: S.micOn, heard: S.heard }).map(([ok, key, vars]) => `<li class="${ok ? '' : 'warn'}">${svg(ok ? 'check' : 'alert', 'ic-m')}<span>${esc(t(key, vars))}</span></li>`).join('')}</ul><p class="help">${esc(t('ncNote'))}</p><button class="btn ghost sm" type="button" id="ncAgain">${esc(t('ncAgain'))}</button>`;
  if (b._h !== html) { b._h = html; b.innerHTML = html; $('#ncAgain').onclick = () => { b._h = ''; const again = IS_IOS && !S.heard && S.micOn && S.audioTrack; S.heard = false; dead.n = dead.at = 0; if (again) openDev('mic'); lobbySync(); ncStart(); }; }
}
$('#adv').addEventListener('toggle', () => { const see = () => { if ($('#adv').open) $('#adv').scrollIntoView({ block: 'nearest' }); }; see(); setTimeout(() => { if (!document.activeElement?.matches('input') || $('#adv').contains(document.activeElement)) see(); }, 380); }); // (where it unrolls to its height, once more when it has it, unless another field has been taken up in the meantime)
$('#ncRow').onclick = () => { const b = $('#ncBody'); b.hidden = !b.hidden; b._h = ''; $('#ncRow').setAttribute('aria-expanded', String(!b.hidden)); if (!nc || nc.no) ncStart(); else ncDraw(); if (!b.hidden) b.scrollIntoView({ block: 'nearest' }); };
function deniedHow() { // the words, and a small drawing of the place to press: the sign to the left of the address
  const k = howKey(); $('#deniedHow').textContent = t({ howApp: 'deniedHowApp', howIos: 'deniedHowIos', howIosOld: 'deniedHowIosOld', howIosIn: 'deniedHowIosIn', howMac: 'deniedHowSafariMac' }[k] || 'deniedHowChrome');
  $('#deniedBar').innerHTML = k === 'howMac' || k === 'howApp' ? '' : `<svg viewBox="0 0 232 48" width="232" height="48" fill="none" stroke-linecap="round"><rect x="1" y="7" width="230" height="34" rx="8" fill="#fff3e0"/><circle cx="22" cy="24" r="21" fill="#ff8a2b"/>${k === 'howIos' ? '<rect x="13.500" y="15" width="17" height="11" rx="3" stroke="#1d2c7c" stroke-width="2.6"/><path d="M14 30.500h16M14 34.500h10" stroke="#1d2c7c" stroke-width="2.6"/>' : k === 'howIosOld' ? '<text x="22" y="30" text-anchor="middle" font-size="17" fill="#1d2c7c" font-family="system-ui,sans-serif"><tspan font-size="13">а</tspan>А</text>' : '<path d="M13 19.500h8M27 19.500h4M13 28.500h4M23 28.500h8" stroke="#1d2c7c" stroke-width="2.6"/><circle cx="24" cy="19.500" r="2.600" stroke="#1d2c7c" stroke-width="2.6"/><circle cx="20" cy="28.500" r="2.600" stroke="#1d2c7c" stroke-width="2.6"/>'}<path d="M56 24h64M130 24h22" stroke="#8d7550" stroke-width="3"/></svg>`;
}
// Every browser of an iPhone, and Safari on a Mac, empties what a page has stored after seven days without a visit: after the holidays a teacher was a stranger in her own room. The keys (rooms, list of people, name) therefore also lie in a cookie of the server's (/api/keep), which is not under that rule.
const KEEP = IS_SAFARI && !INSTALLED, kGet = (k) => { try { return localStorage.getItem(k); } catch { return ''; } }, b64u = (x) => btoa(String.fromCharCode(...new TextEncoder().encode(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); let keepT = 0, keepP = null;
function keepText() { const o = { n: kGet('gc-name') || '', k: kGet('gc-callkey') || '', r: myRooms().map((r) => [r.c, r.k, r.n, r.e, r.at]) }; if (!o.k && !o.r.length) return ''; let v = b64u(JSON.stringify(o)); while (v.length > 3800 && o.r.length) { o.r.shift(); v = b64u(JSON.stringify(o)); } return v; }
const kSum = (v) => { let h = 5381; for (let i = 0; i < v.length; i++) h = ((h * 33) ^ v.charCodeAt(i)) >>> 0; return v ? h.toString(36) : '0'; };
function keepSync() { // (called whenever the lists of the home page are drawn: only what has changed is sent, and once a month)
  if (!KEEP || kGet('gc-kept') === null) return; clearTimeout(keepT); keepT = setTimeout(async () => { const v = keepText(), [was, at] = (kGet('gc-kept') || '0').split(' '), now = kSum(v); if (was === now && (now === '0' || Date.now() - at < 30 * 864e5)) return; const r = await fetch('/api/keep', { method: 'POST', headers: { 'x-keep': '1' }, body: v }).catch(() => null); if (r?.ok) put('gc-kept', now + ' ' + Date.now()); }, 1500);
}
function keepBack() { // at the start: nothing is stored here at all, perhaps it was emptied
  if (!KEEP || kGet('gc-kept') !== null) return keepSync();
  keepP = (async () => {
    const r = await fetch('/api/keep', { cache: 'no-store' }).then((x) => (x.ok ? x.text() : null)).catch(() => null); if (r === null) return; put('gc-kept', kSum(r) + ' ' + Date.now()); let o; try { o = r ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))) : null; } catch {} if (!o) return keepSync();
    if (!myRooms().length && Array.isArray(o.r)) put('gc-rooms', JSON.stringify(o.r.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && typeof x[2] === 'string').map(([c, k, n, e, at]) => ({ c, k, n, e, at })))); if (/^[0-9a-f]{64}$/.test(o.k || '') && !callKey()) put('gc-callkey', o.k);
    const n = String(o.n || '').replace(/\s+/g, ' ').trim().slice(0, 30); if (n && !kGet('gc-name')) { put('gc-name', n); if (!S.live && (S.noName || !S.name)) { S.name = n; S.noName = false; for (const i of ['#homeName', '#lobbyName']) if (!$(i).value) $(i).value = n; $('#lobbyName').oninput(); } }
    for (const key of ['gc-rooms', 'gc-callkey']) dispatchEvent(new StorageEvent('storage', { key })); if (!$('#home').hidden && !S.live) startHome(); else if (!$('#lobby').hidden && S.room) { paintLobbyRoom(); document.title = `${roomTitle(S.room)} — Glass`; } if (CALLS && callKey()) { swOn().catch(() => {}); callsLoad(); } keepSync();
  })().finally(() => { keepP = null; });
}
const weekNote = () => (IS_SAFARI && !INSTALLED ? t(IS_IOS ? 'weekIos' : 'weekMac') : ''); // WebKit empties what a page has stored after seven days of use without a visit; an app on the Home Screen or in the Dock keeps it
const howKey = () => (IS_IOS ? (INSTALLED ? 'howApp' : /(Cri|Fxi|Edgi)OS\/|YaBrowser\//.test(UA) ? 'howIosIn' : +(/Version\/(\d+)/.exec(UA)?.[1] || 18) < 18 ? 'howIosOld' : 'howIos') : IS_SAFARI ? 'howMac' : 'howIcon'); // (since iOS 18 a small page stands at the left of the address, before it "аА")
function lobbyHint(key) { const h = $('#lobbyHint'); h.hidden = !key; h.dataset.k = key || ''; h.textContent = key ? t(key, { how: t(howKey()) }) : ''; }
const rebuildLobbyDevices = async () => {
  const on = (k) => { if (k !== 'spk') acquire(); };
  await buildDeviceSelects($('#lobbyDevices'), on); const n = await buildDeviceSelects($('#devicesRows'), on), row = $('#openDevices'), chosen = $$('#devicesRows select').filter((s) => s.value).map((s) => s.selectedOptions[0]?.textContent).filter(Boolean);
  row.hidden = !n; $('.row-v', row).textContent = chosen.join(', ') || t('devDefault');
};
async function acquire() {
  S.mediaDenied = false; { const again = !!(noDev.audio || noDev.video); if (IS_IOS && S.camOn && navigator.mediaDevices?.getUserMedia && (!again || navigator.userActivation?.isActive)) askPair(again); }
  await Promise.all([openDev('mic'), S.camOn ? openDev('cam') : null]);
  const denied = !S.audioTrack && !S.videoTrack && S.mediaDenied, pv = $('#preview');
  if (denied) { pv.dataset.media = 'denied'; deniedHow(); paintArt($('#deniedArt'), 'blocked', scene2('blocked')); } else pv.removeAttribute('data-media');
  mediaHint();
  syncJoinLabel(); await rebuildLobbyDevices(); if (!$('#lobby').hidden) setAmbient('lobby', true);
}
// "Продолжить на телефоне": this page was opened by a one-time code (or the computer takes its call back). The code says whose seat it is; nothing happens to the call before "Продолжить здесь" is pressed.
async function moveLobby(room, c, back) {
  let r = null, net = false;
  for (let i = 0; i < 3 && !r; i++) { if (i) await sleep(800 * i); net = false; try { const q = await fetch('/api/move', { method: 'POST', cache: 'no-store', body: c, signal: AbortSignal.timeout?.(6000) }); if (q.ok) r = await q.json(); else if (q.status < 500 && q.status !== 429) break; else net = true; } catch { net = true; } } // (a phone that changes from Wi-Fi to mobile data has no net for a moment: that says nothing about the code)
  if (!r && net) { if (!back) history.replaceState({}, '', `${location.pathname}#move=${c}`); toast({ icon: 'alert', text: t('mvNet'), sticky: true, actions: [{ label: t('camRetry'), primary: true, run: () => { if (S.live) return; if (!back) history.replaceState({}, '', location.pathname); moveLobby(room, c, back); } }] }); return startLobby(room); }
  if (!r || r.room !== room) { S.move = null; S.moveNote = back ? 'mvGone' : 'mvOld'; toast({ icon: 'alert', text: t(S.moveNote), dwell: 9000 }); return startLobby(room); }
  S.move = { c, back: !!back, room }; S.id = r.id; try { sessionStorage.setItem('gc-id', S.id); } catch {} S.moveName = r.name; return startLobby(room);
}
const mvWords = () => (!S.move.back ? 'mvHint' : IS_MOBILE ? 'mvHintBackM' : 'mvHintBack'); // (a phone that takes the call back must not say that it ends "on the phone")
function dropMove() { if (!S.move) return; S.move = null; S.id = uid(); try { sessionStorage.setItem('gc-id', S.id); } catch {} } // (the number in it is the seat of the other device: the next call of this page has its own)
async function startLobby(room) {
  if (!S.quick) S.passed = false; // (left from a one-tap call: the name typed here belongs to this room)
  if (S.move && S.move.room !== room) dropMove(); $('#lobby').classList.toggle('moving', !!S.move); $('#mvHint').hidden = !S.move; if (S.move) $('#mvHint').textContent = t(mvWords());
  S.room = room; S.lastRoom = room; S.heard = false; S.micCap = ''; dead.n = dead.at = 0; show('lobby'); $('#lobbyGrid').scrollTop = 0; $('#lobby').classList.remove('scrolled'); lobbyFace('form'); paintLobbyRoom(); Mv.carry($('#lobbyRoom .med')); document.title = `${roomTitle(room)} — Glass`; simpleSync(); ncStop();
  $('#lobbyDevices').hidden = true; $('#openDevices').setAttribute('aria-expanded', 'false'); $('#lobbyPass').value = ''; $('#advV').textContent = t('fxNone'); // (a password belongs to the room it was typed for: the next one said "Задан", or a friend was asked for it)
  { const as = S.move || S.quick ? null : asName(room), own = ownName(); if (own && !S.move) { S.name = as || own; S.noName = as === ''; } }
  const nameIn = $('#lobbyName'); nameIn.value = S.move ? S.moveName : S.noName ? '' : S.name; nameIn.readOnly = !!S.move; $('#previewAvatar').textContent = initial(nameIn.value || S.name);
  $('#preview').dataset.hue = hueOf(S.id); $('#previewOff').dataset.hue = hueOf(S.id);
  $('#lobby').classList.remove('set-open'); $('#lobbySet').setAttribute('aria-expanded', 'false'); $('#passInput').value = ''; $('#passField').classList.remove('invalid'); $('#passErr').textContent = ''; $('#passErr').classList.remove('err'); $('#passErr').hidden = true;
  syncJoinLabel(); lobbySync(); meterLvl = 0; meterShow(0);
  requestAnimationFrame(() => { if (!$('#lobby').hidden) setAmbient('lobby'); }); setTimeout(earlyWS, S.quick ? 0 : 300);
  await acquire(); if (S.room === room && !S.live && !$('#lobby').hidden) ncStart();
}
$('#lobbyGrid').addEventListener('scroll', () => $('#lobby').classList.toggle('scrolled', $('#lobbyGrid').scrollTop > 6), { passive: true });
$('#lobbyName').oninput = () => { $('#previewAvatar').textContent = initial($('#lobbyName').value || S.name); };
for (const id of ['#lobbyName', '#lobbyPass']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#joinBtn').click(); } });
$('#pvMic').onclick = async (e) => { kbdFlag(e, $('#pvMic')); S.micOn = !(S.micOn && (S.audioTrack || opening.mic)); micSet(); lobbySync(); if (S.micOn && !S.audioTrack && !opening.mic) await openDev('mic'); mediaHint(); live(t(S.micOn && S.audioTrack ? 'liveMicOn' : 'liveMicOff')); refreshTip(); }; // (a microphone that was refused or busy is asked for once more)
let pvCamBusy = false;
$('#pvCam').onclick = async (e) => { if (pvCamBusy) return; pvCamBusy = true; try { kbdFlag(e, $('#pvCam')); S.camOn = !(S.camOn && (S.videoTrack || opening.cam)); if (S.camOn) await openDev('cam'); else { stopVideo(); attachPreview(); } mediaHint(); live(t(S.camOn && S.videoTrack ? 'liveCamOn' : 'liveCamOff')); refreshTip(); } finally { pvCamBusy = false; } };
$('#pvFlip').onclick = async () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; turnFlip($('#pvFlip')); if (S.camOn) { await startVideo(); if (!$('#lobby').hidden) attachPreview(); if (S.live) devLate('cam'); } syncFlip(); };
$('#pvFx').onclick = (e) => openOverlay('fx', $('#pvFx'), e.detail === 0);
$('#openDevices').onclick = (e) => { if (sheetMode()) return openOverlay('devices', $('#openDevices'), e.detail === 0); const b = $('#lobbyDevices'); b.hidden = !b.hidden; $('#openDevices').setAttribute('aria-expanded', String(!b.hidden)); }; // (a phone gets a sheet, a wide window opens the choice right under the row)
$('#retryMedia').onclick = () => acquire();
$('#lobbyPass').oninput = () => { $('#advV').textContent = t($('#lobbyPass').value ? 'passSet' : 'fxNone'); };
function lobbyOff() { previewStop?.(); previewStop = null; stopVideo(); zoomReset(); stopAudio(); $('#previewVideo').srcObject = null; S.room = null; S.facing = 'user'; S.micOn = S.camOn = true; dropMove(); } // the lobby is left: the camera's light goes out (and what was switched off there does not follow into the next call, where no lobby may be shown)
$('#lobbyLeave').onclick = (e) => { e.preventDefault(); if (S.live) { if (!S.entered || !$('#lobby').hidden) leave(true); return; } /* a join that is still connecting (offline, slow, waiting for the host or a password) is cancelled */ lobbyOff(); history.pushState({}, '', '/'); Mv.screens(() => { if (!S.room && !S.live) startHome(); }); };
// A double tap is one tap. People who tap everything twice pressed whatever had just come up under the finger: "Удалить" in the question about all their data, "Создать звонок" after "Отклонить", "Войти" in a lobby.
// So a second tap at the same place counts only when the control that was tapped is still the one under the finger.
// A held finger opens the menu of a face. Some browsers send a click when it is lifted: it fell on the dark layer (the menu was gone at once) or on whatever row had come up under the finger. It belongs to nobody.
let holdUp = false; addEventListener('pointerdown', () => { holdUp = false; }, true); addEventListener('click', (e) => { if (!holdUp || !e.isTrusted || !(e.detail > 0)) return; holdUp = false; e.stopImmediatePropagation(); e.preventDefault(); }, true);
let tapT = -1e9, tapX = 0, tapY = 0, tapOn = null; const tapThing = (el) => { const c = el.closest?.('button,a,summary,label,input,select,textarea,[role="button"],[role="switch"],#scrim'); return (c?.matches('label') && c.control) || c || null; };
addEventListener('click', (e) => {
  if (!e.isTrusted || !(e.detail > 0) || window.__robot) return; /* (__robot: a test presses faster than any person) */ const c = tapThing(e.target), sig = c ? pressSig(c) || (c.getAttribute('aria-label') || c.textContent).trim().slice(0, 60) : '';
  if (tapOn && c !== tapOn.el && !(sig && sig === tapOn.sig) && e.timeStamp - tapT < 500 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 24) { e.stopImmediatePropagation(); e.preventDefault(); tapT = e.timeStamp; return; }
  tapT = e.timeStamp; tapX = e.clientX; tapY = e.clientY; tapOn = c && { el: c, sig };
}, true);
addEventListener('wheel', () => { tapOn = null; }, { passive: true, capture: true }); // (the page was moved under the mouse on purpose: the next press is a press)
$('#joinBtn').onclick = () => {
  if (S.live) return;
  const typed = $('#lobbyName').value.trim(), n = typed || t('guest'); S.name = n; S.noName = !typed; if (S.move) S.asMoved = true; else if (ownName()) { if (!S.passed) asName(S.room, typed === ownName() ? null : typed); } else if (typed) put('gc-name', typed); else localStorage.removeItem('gc-name'); S.pass = $('#lobbyPass').value.trim();
  const b = $('#joinBtn'); clearTimeout(S.busyT); S.busyT = setTimeout(() => b.classList.add('busy'), 200); // the indicator appears only if it takes a moment
  joinCall();
};
function turnFlip(btn) { const ico = btn.querySelector('.ic'); ico.style.rotate = (parseFloat(ico.style.rotate || 0) + 180) + 'deg'; }

// ---------------- Call: tiles & layout ----------------
const grid = () => $('#grid');
const tiles = new Map();
const screens = new Map(); // person id -> the tile that shows THEIR SCREEN when it comes on a line of its own (protocol 5). Not a person: never counted, pinned, spoken for or given a menu. The face keeps its tile in `tiles`.
// A remote 'sharing' flag is only what that page SAYS: it counts as a real share once a screen picture has actually arrived (its own line, or frames on the camera line of an older page). A forged flag changes nothing on our screen.
const noFace = () => [...peers.values()].filter((p) => (p.sfuMode ? !(p.v >= 5) : !isDual(p))).map((p) => p.name); // whose page cannot show our screen and our face at once (in a group isDual() speaks of THEIR screen)
const shReal = (p) => !!p?.state?.sharing && (isDual(p) ? p.shStream.getVideoTracks().some((x) => x.readyState === 'live') : (tiles.get(p.id)?.video?.videoWidth || 0) > 0);
const camOn = (p) => (isDual(p) ? (p.state.cm ?? p.state.cam) !== false : p.state.cam !== false && !shReal(p)); // does a live picture of that person's face come, as far as their state says
function makeScreenTile(p) {
  const el = document.createElement('div'); el.className = 'tile share screen'; el.dataset.id = p.id + '#screen'; el.setAttribute('role', 'group');
  el.innerHTML = `<div class="tile-media"><video class="media" playsinline autoplay muted></video></div><i class="ring"></i>` +
    `<div class="tile-foot"><span class="chip chip-sm name"><span class="shr">${svg('share', 'ic-s')}</span><span class="nm"></span></span><span class="badges"></span></div>`;
  const tile = { id: p.id + '#screen', owner: p.id, el, video: el.querySelector('video'), name: p.name, isSelf: false, isScreen: true };
  const sized = () => onVideoSize(tile); tile.video.addEventListener('loadedmetadata', sized); tile.video.addEventListener('resize', sized);
  screens.set(p.id, tile); screenName(tile); grid().appendChild(el);
  if (S.entered && !RM.matches) el.animate([{ opacity: 0, scale: '.985' }, { opacity: 1, scale: '1' }], Mv.spring('sheet'));
  return tile;
}
function screenName(tile) { tile.name = peers.get(tile.owner)?.name || tile.name; const l = t('sharesScreen', { name: tile.name }); for (const n of tile.el.querySelectorAll('.nm')) n.textContent = l; tile.el.setAttribute('aria-label', l); }
function removeScreen(id) { const sc = screens.get(id); if (!sc) return; screens.delete(id); try { sc.video.srcObject = null; } catch {} sc.el.remove(); layout(); }
function syncScreen(p, want) { // the screen tile of a person whose screen has its own line exists exactly while they present
  let sc = screens.get(p.id); if (!want) { if (sc) removeScreen(p.id); return; }
  if (!sc) sc = makeScreenTile(p); else if (sc.name !== p.name) screenName(sc);
  if (sc.video.srcObject !== p.shStream && (p.shStream.getVideoTracks().length || !sc.video.srcObject)) { sc.video.srcObject = p.shStream; playTile(sc); }
}
let AN = null, anP = null; const anQ = []; // the drawing engine (public/annot.js), loaded the first time a share or a board starts
const STATE = { pinned: { ico: 'pin-on', key: 'stPinned' }, hand: { ico: 'hand', key: 'stHand', accent: true }, share: { ico: 'share', key: 'stShare' }, weak: { ico: 'signal-low', key: 'stWeak' }, torn: { ico: 'signal-low', key: 'stTorn' }, rec: { ico: 'rec', key: 'stRec' } };
function setState(tl, key, on) { // the state chips beside the name: one recipe, one class each
  const el = tl.el || tl, have = el.querySelector(`.state[data-s="${key}"]`);
  if (key === 'pinned' || key === 'hand') el.classList.toggle(key, !!on);
  if (!!have === !!on) return;
  if (!on) { have.remove(); return; }
  const s = STATE[key], c = document.createElement('span'); if (key === 'weak' || key === 'torn') { c.setAttribute('role', 'img'); c.setAttribute('aria-label', t(s.key)); c.title = t(s.key); }
  c.className = 'chip chip-sm state' + (s.accent ? ' chip-accent' : '') + (S.entered && !RM.matches ? ' arrive' : ''); c.dataset.s = key;
  c.innerHTML = svg(s.ico, 'ic-s') + (key === 'weak' ? '' : `<span class="lbl">${esc(t(s.key))}</span>`); el.querySelector('.badges').appendChild(c);
}
const backChip = () => `<button class="chip chip-sm chip-btn selfback" type="button" data-tile="back" hidden aria-label="${esc(t('selfBackAria'))}">${svg('back', 'ic-s')}<span>${esc(t('selfBack'))}</span></button>`;
function uniqName(id, base) { // the later of two identical names shows as "Name (2)" (tiles, pens, chat): who is who stays clear
  const k = String(base || '').trim().toLowerCase(); if (!k) return base; const seat = (pid, n) => (pid === S.hostId ? -1 : n || 1e9), mine = seat(id, peers.get(id)?.n); let rank = 0; // the host keeps the plain name whoever came first: a guest with the same name is the one that becomes "Name (2)"
  for (const o of peers.values()) if (o.id !== id && (o.name || '').trim().toLowerCase() === k && seat(o.id, o.n) < mine) rank++;
  if ((S.name || '').trim().toLowerCase() === k && seat(S.id, S.seatN) < mine) rank++;
  return rank ? `${base} (${rank + 1})` : base;
}
function hostMark(tile) { // a small tick on the host's tile (only in a group of three or more: in a call of two it would say nothing). It is drawn from the server's host role, never from a name, so nobody can pass for the host by choosing their name.
  if (tile.isSelf || tile.isScreen) return; const nm = tile.el.querySelector('.name'); if (!nm) return; let m = nm.querySelector('.hm'); const on = tile.id === S.hostId && peers.size >= 2;
  if (!on) return void m?.remove(); if (!m) { m = document.createElement('span'); m.className = 'hm'; m.setAttribute('role', 'img'); m.innerHTML = svg('check', 'ic-s'); nm.insertBefore(m, nm.querySelector('.nm')); } m.setAttribute('aria-label', t('hostBadge')); m.title = t('hostBadge');
}
function refreshTileNames() { for (const tl of tiles.values()) if (!tl.isSelf && tl.name) setTileName(tl, tl.name); } // seats come and go: the "(2)" follows
function makeTile(id, name, isSelf) {
  if (!isSelf && S.entered && S.lastLay === 'alone' && callNames[S.room] && !Mv.holding()) Mv.hold($('#waitArt .wreath')); // (measured before anything on the screen moves)
  const el = document.createElement('div'); el.className = 'tile' + (isSelf ? ' self' : ''); el.dataset.id = id; el.setAttribute('role', 'group');
  el.innerHTML = `<div class="tile-media"><video class="media${isSelf && S.facing === 'user' ? ' mirror' : ''}" playsinline autoplay ${isSelf ? 'muted' : ''}></video></div>
    <div class="tile-off" data-hue="${hueOf(isSelf ? S.id : id)}">${letterMed()}</div>
    <div class="tile-veil v-re awaychip">${svg('spin')}<span class="vr-t">${esc(t('reconnecting'))}</span></div>
    <div class="tile-veil v-conn" role="status">${letterMed()}<div class="vc-art" aria-hidden="true"></div><b class="vc-h"></b><span class="vc-t"></span><button class="btn primary vc-retry" type="button" data-tip="connFail" hidden>${svg('reset', 'ic-s')}<span>${esc(t('connRetry'))}</span></button></div>
    <div class="tile-veil v-pause pausechip">${svg('pause')}<span class="vp-t">${esc(t('paused'))}</span><small>${esc(t('pausedSub'))}</small></div>
    <i class="ring"></i>
    <div class="tile-foot"><span class="chip chip-sm name"><span class="slot">${svg('mic-off', 'ic-s')}</span><span class="shr">${svg('share', 'ic-s')}</span><span class="nm"></span><span class="hr" hidden></span><span class="lvl" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="badges"></span>${isSelf ? backChip() + '<button class="chip chip-sm chip-btn zmode" type="button" data-zoomopen hidden></button>' : ''}<button class="tile-key" type="button" aria-haspopup="menu" aria-expanded="false">${svg('dots-v')}</button></div>${isSelf ? '<div class="zoomctl zs zs-v" role="group"></div><div class="zhud" aria-hidden="true"></div>' : ''}`;
  const tile = { id, el, video: el.querySelector('video'), name, isSelf, stopLevel: null, lastLoud: 0 };
  el.querySelector('.vc-retry').onclick = (e) => { e.stopPropagation(); const p = peers.get(id); if (p) retryPeer(p); };
  el.addEventListener('click', (e) => { // a tile in a group is itself the pin control
    if (swallowTileClick || popShut) { swallowTileClick = popShut = false; return; }
    if (e.target.closest('button') || el.classList.contains('pip') || el.classList.contains('share') || !canPin()) return; togglePin(id);
  });
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el && !el.classList.contains('pip') && canPin() && !el.classList.contains('share')) { e.preventDefault(); togglePin(id); } });
  { const v = tile.video, sized = () => { el.classList.toggle('seen', v.videoWidth > 0); onVideoSize(tile); }; v.addEventListener('loadedmetadata', sized); v.addEventListener('resize', sized); v.addEventListener('emptied', () => el.classList.remove('seen')); } // (.seen: a picture has come; a tile without one shows the letter, not a black square)
  bindPip(tile); if (isSelf) { zoomBuild($('.zoomctl', el), true); bindSelfZoom(tile); }
  tiles.set(id, tile); setTileName(tile, name);
  if (!isSelf && S.devices.spk && tile.video.setSinkId) tile.video.setSinkId(S.devices.spk).catch(() => {});
  const g = grid(), animate = S.entered && !RM.matches && g.dataset.layout === 'grid';
  if (animate) flip(flowEls(), () => { g.appendChild(el); layout(); }); else { g.appendChild(el); layout(); }
  if (animate && !isSelf) el.animate([{ opacity: 0, scale: '.97' }, { opacity: 1, scale: '1' }], Mv.spring('sheet'));
  return tile;
}
function setTileName(tile, name) {
  tile.name = name; const sharing = tile.el.classList.contains('share');
  const shown = tile.isSelf ? name : uniqName(tile.id, name), label = tile.isSelf ? t(tile.el.classList.contains('selfview') ? 'viewingSelf' : 'you') : sharing ? t('sharesScreen', { name: shown }) : shown;
  for (const n of tile.el.querySelectorAll('.nm')) n.textContent = label;
  for (const n of tile.el.querySelectorAll('.monogram > span:not(.med)')) n.textContent = initial(name); if (!tile.isSelf) { const h = friendMed(name); if (tile._fm !== h) { tile._fm = h; for (const n of tile.el.querySelectorAll('.monogram')) { n.querySelector('.med')?.remove(); n.classList.toggle('has-med', !!h); if (h) n.insertAdjacentHTML('beforeend', h); } } }
  tile.el.querySelector('.tile-key').setAttribute('aria-label', t('tileActions', { name: tile.isSelf ? t('you') : shown }));
  hostMark(tile); tileAria(tile); if (!tile.isSelf) S.met.add(name);
}
function tileAria(tile) {
  const el = tile.el; if (el.classList.contains('pip')) { el.setAttribute('aria-label', tile.isSelf ? t('tileSelfAria') : t('tileBackAria', { name: tile.name })); return; }
  el.setAttribute('aria-label', (tile.isSelf ? t('you') : tile.name) + (el.classList.contains('mic-off') ? ', ' + t('tileMicOff') : '') + (el.classList.contains('cam-off') ? ', ' + t('tileCamOff') : ''));
}
function removeTile(id) {
  const tl = tiles.get(id); if (!tl) return; unrouteSpatial(tl); dropVoice(tl); tl.stopLevel?.(); clearTimeout(tl.linkT); try { tl.video.srcObject = null; } catch {}
  tiles.delete(id); removeScreen(id); if (S.pin === id) S.pin = null; if (S.activeId === id) S.activeId = null; if (tileFor === tl && open?.name === 'tile') closeOverlay(true); // (the menu of somebody who has left)
  const el = tl.el, g = grid(); for (const r of zoomRoots) if (el.contains(r)) zoomRoots.delete(r);
  const bye = S.byeId === id; S.byeId = null; // only someone who really leaves fades out where they stood; a connection being rebuilt swaps its tile at once
  if (bye && S.entered && !S.leaving && !RM.matches && g.dataset.layout === 'grid' && el.isConnected && !el.classList.contains('pip')) {
    // the tile steps out of the flow at once and fades where it stood; the rest close the gap
    const r = el.getBoundingClientRect(), gr = g.getBoundingClientRect(), others = flowEls().filter((x) => x !== el);
    flip(others, () => { el.classList.add('leaving'); el.style.gridColumn = el.style.gridRow = ''; Object.assign(el.style, { left: r.left - gr.left + 'px', top: r.top - gr.top + 'px', width: r.width + 'px', height: r.height + 'px' }); layout(); });
    el.animate([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '.97' }], { duration: 200, easing: EASE_OUT, fill: 'forwards' }).onfinish = () => el.remove();
  } else { el.remove(); layout(); }
}
const flowEls = () => $$('.tile:not(.pip):not(.leaving), .present, .desk-plate', grid());
const pinBack = (id) => { if (id && !S.pin && tiles.has(id)) { S.pin = id; layout(); } }; // (their picture was built anew, for the group server or for a new page of theirs: the choice stays)
const canPin = () => { if (S.simple) return false; const g = grid().dataset.layout; return g === 'grid' || (g === 'lead' && !$('.tile.share', grid())); };
function togglePin(id) { const go = () => { S.pin = S.pin === id ? null : id; layout(); }; if (RM.matches) go(); else flip(flowEls(), go); }
/* FLIP: layout changes move things by transform only */
let flipT = 0; const flipDone = () => { cancelAnimationFrame(flipT); flipT = requestAnimationFrame(() => { if (!S.live) return; fitStage(); anLesson(); updatePan(); AN?.dirty?.(); }); }; // (what is placed by the picture's place on the screen is placed again when the picture has arrived)
function flip(els, mutate) { // (asked for again half-way, everything goes on from where it is on the screen)
  els = els.filter(Boolean); if (RM.matches || !S.entered) { mutate(); return; } els.forEach((e) => e.classList.remove('flipping'));
  const first = els.map((e) => e.getBoundingClientRect()); els.forEach((e) => Mv.stop(e, 'flip')); mutate();
  els.forEach((el, i) => {
    if (!el.isConnected) return; const f = first[i], l = el.getBoundingClientRect(); if (!f.width || !l.width) return;
    const dx = f.left - l.left, dy = f.top - l.top, sx = f.width / l.width, sy = f.height / l.height;
    if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
    if (sx > 1.25 && grid().dataset.layout === 'play') return void Mv.move(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }, 'flip'); // (a large picture that becomes a small one beside a card: it does not fly over the top line, it changes places)
    if (Math.abs(sx - 1) > 0.08 || Math.abs(sy - 1) > 0.08) el.classList.add('flipping');
    Mv.move(el, [{ transformOrigin: '0 0', translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}` }, { transformOrigin: '0 0', translate: '0 0', scale: '1 1' }], Mv.spring('sheet'), 'flip', () => { el.classList.remove('flipping'); flipDone(); });
  });
}
// the presenter's stage: never the shared screen itself, a composed card instead
function pvMode() { // the presenter's own preview of what is shared: 'big' | 'small' | 'off'. A browser tab cannot contain this page (selfBrowserSurface:'exclude'); a whole screen, or a window of the same shape as this one, may: small and fixed then.
  if (S.pvOff || !S.screenTrack) return 'off';
  const st = S.screenTrack.getSettings?.() || {}, surf = st.displaySurface;
  if (S.otherMon) return 'big'; // Glass on another monitor: the picture cannot contain this page, show it live
  return surf === 'monitor' || (surf === 'window' && st.width && st.height && Math.abs(st.width / st.height - outerWidth / outerHeight) < 0.04) ? 'small' : 'big'; // ('small' = the map of marks: no live copy of a screen that contains this page)
}
const anOld = () => [...peers.values()].filter((p) => !(p.v >= 4)).map((p) => p.name);
// the presenter's stage: a composed card; with a live preview of the shared surface under the drawing layer (never a big one where it could contain this page)
function presentCardLegacy() { // the old card (glass.desk=0), kept for one release
  let c = $('#presentCard');
  if (!S.sharing) { c?.remove(); return null; }
  if (!c) {
    c = document.createElement('div'); c.className = 'present lead'; c.id = 'presentCard';
    c.innerHTML = `<div class="pr-top"><div class="pr-copy"><h2 class="statement">${esc(t('presentTitle'))}</h2><p class="lede" id="presentLede"></p></div><div class="present-actions"><button class="btn primary lg" type="button" id="stopShare">${esc(t('shareStop'))}</button>` +
      `<button class="btn ghost lg" type="button" id="shareOther">${svg('window', 'ic-m')}${esc(t('shareOther'))}</button><button class="btn ghost lg" type="button" id="pvToggle"></button><span class="present-time">${t('shareTime', { t: '<b class="tnum" id="shareTimer">00:00</b>' })}</span></div></div>` +
      `<div class="pv" id="pv" hidden><div class="pv-stage" id="pvStage"><video muted playsinline></video></div><span class="chip chip-sm pv-tag" id="pvTag"></span></div><p class="pv-hint" id="pvHint" hidden></p>`;
    grid().prepend(c); c.querySelector('#stopShare').onclick = () => stopShareAsk(); c.querySelector('#shareOther').onclick = () => startShare();
    c.querySelector('#pvToggle').onclick = () => { S.pvOff = !S.pvOff; layout(); };
    if (!RM.matches) [c, ...$$('.tile', grid())].forEach((el, i) => el.animate([{ opacity: 0, scale: '.97' }, { opacity: 1, scale: '1' }], { ...Mv.spring('sheet'), delay: i ? 40 : 0, fill: 'backwards' }));
  }
  const others = [...tiles.values()].filter((x) => !x.isSelf).map((x) => x.name), surf = S.screenTrack?.getSettings?.().displaySurface;
  $('#presentLede').textContent = others.length ? t('presentLede', { who: listNames(others), see: t(others.length > 1 ? 'seeMany' : 'seeOne'), what: t(surf === 'monitor' ? 'surfMonitor' : surf === 'browser' ? 'surfTab' : 'surfWindow') }) : t('presentLedeAlone');
  const mode = pvMode(), pv = $('#pv'), vid = $('video', pv), tr = S.screenTrack;
  c.classList.toggle('has-pv', mode === 'big'); c.classList.toggle('has-pv-s', mode === 'small'); pv.hidden = mode === 'off'; pv.classList.toggle('compact', mode === 'small');
  if (mode !== 'off' && tr && vid.srcObject?.getVideoTracks?.()[0] !== tr) { vid.srcObject = new MediaStream([tr]); vid.play().catch(() => {}); }
  if (mode === 'off' && vid.srcObject) vid.srcObject = null;
  const tg = $('#pvToggle'); tg.textContent = t(mode === 'off' ? 'pvShow' : 'pvHide'); $('#pvTag').textContent = t('pvTag'); $('#pvTag').hidden = mode === 'small';
  const old = anOld(), nofaces = noFace(), hint = $('#pvHint'); hint.hidden = false;
  hint.textContent = t(mode === 'big' ? 'pvHintBig' : mode === 'small' ? 'pvHintSmall' : 'pvHintOff') + ' ' + t(S.videoTrack ? 'presentFaces' : 'presentNoCam') + (old.length ? ' ' + t('anOldViewer', { names: listNames(old) }) : '') + (nofaces.length ? ' ' + t('faceOld', { names: listNames(nofaces) }) : '');
  $('#presentLede').textContent += ' ' + t(S.videoTrack ? 'presentFaces' : 'presentNoCam');
  tickShare(); return c;
}
function tickShare() { const st = $('#shareTimer'); if (st && S.shareAt) st.textContent = fmtTime(Math.floor((Date.now() - S.shareAt) / 1000)); }

// ---------------- the desk: the lesson screen ----------------
// While somebody shares a screen (or a board is open) the picture is the stage and fills the left side; everything the presenter operates is ONE narrow panel (the rail) on the right: the Stop key, a status chip
// with a menu, the student's face (a real tile, nothing covers it), the drawing keys (a fixed slot: the picture never changes size when drawing starts), the "everyone can draw" switch. A plain call is not touched:
// none of this exists until a share or a board starts. glass.desk=0 (localStorage) or ?desk=0 brings the old card back for one release.
const DESK_ON = (() => { try { return localStorage.getItem('glass.desk') !== '0' && !/[?&]desk=0(&|$)/.test(location.search); } catch { return true; } })();
S.otherMon = localStorage.getItem('glass.mon2') === '1'; S.marks = [];
S.faces = localStorage.getItem('glass.faces') === 'L' ? 'L' : 'N'; S.fold = localStorage.getItem('glass.fold') === '1'; S.deskTight = false;
let deskMode = ''; // '' | 'side' (picture | panel) | 'bottom' (panel under the picture: tablets, tall windows) | 'stack' (narrow windows)
const dock$ = () => $('#dock');
function deskModeFor(g, lay, sharer) {
  if (!DESK_ON) return '';
  const gw = g.clientWidth, gh = g.clientHeight; if (!gw || !gh) return deskMode;
  if (S.sharing || lay === 'present') return gh < 480 && gw > gh && innerWidth >= 480 ? 'strip' : gw < 700 ? 'stack' : gw / gh < 1.45 ? 'bottom' : 'side'; // (a phone on its side, also a small one: the picture and a narrow strip. Not half of an upright phone's screen: the keys of the call stand at its foot, over the strip's tools)
  if (lay === 'lead' && sharer && gw >= 700 && gh >= 480) return gw / gh < 1.45 ? 'bottom' : 'side'; // a phone watching keeps the strip layout (its own design comes later)
  return '';
}
function deskRail() {
  let r = $('#deskRail'); if (r) return r;
  r = document.createElement('aside'); r.id = 'deskRail'; r.className = 'dk-rail';
  r.innerHTML = `<div class="dk-head"><button class="dk-chip" id="deskChip" type="button" aria-haspopup="menu" aria-expanded="false"><i class="dk-dot" aria-hidden="true"></i><span class="dk-lbl" id="deskLbl"></span><span class="dk-t tnum" id="deskTime">00:00</span><span class="dk-fl" id="deskFlags" aria-hidden="true"></span>${svg('chev-down', 'ic-s')}</button><button class="dk-key" id="deskInvite" type="button">${svg('invite', 'ic-m')}</button></div>` +
    `<button class="dk-stop" id="stopShare" type="button" aria-keyshortcuts="S">${svg('stop', 'ic-m')}<span></span></button>` +
    `<button class="dk-stop" id="boardClose" type="button" hidden>${svg('x', 'ic-m')}<span></span></button>` +
    `<div class="dk-faces" id="deskFaces"><button class="chip chip-sm chip-btn dk-zoom" type="button" data-zoomopen hidden>${svg('zoom', 'ic-s')}<span></span></button></div>` +
    `<div class="dk-card" id="deskCard"><div class="d-idle" id="deskIdle"><p class="dk-note" id="deskNote" hidden></p></div><div class="d-draw" id="deskDraw"></div></div>` +
    `<button class="dk-row" id="anPerm" type="button" role="switch" aria-checked="true" hidden>${svg('users', 'ic-m dk-ri')}<span class="dk-l"></span><span class="switch" aria-hidden="true"></span></button>` +
    `<div class="dk-vk" id="deskKeys"><button class="dk-key" id="deskSave" type="button" data-tip="dmSave">${svg('save', 'ic-m')}</button><button class="dk-key" id="deskFull" type="button" aria-keyshortcuts="F" data-tip="dmFull" data-key="F">${svg('expand', 'ic-m')}</button><button class="dk-key" id="deskFold" type="button" aria-keyshortcuts="B" data-key="B">${svg('rail', 'ic-m')}</button><button class="dk-key" id="deskMore" type="button" aria-haspopup="menu" aria-expanded="false">${svg('more', 'ic-m')}</button></div>`;
  grid().appendChild(r);
  $('#stopShare', r).onclick = () => stopShareAsk(); $('#boardClose', r).onclick = () => boardClose();
  $('#deskChip', r).onclick = (e) => openOverlay('desk', e.currentTarget, e.detail === 0); $('#deskMore', r).onclick = (e) => openOverlay('desk', e.currentTarget, e.detail === 0);
  $('#deskInvite', r).onclick = (e) => invite(e.currentTarget, e.detail === 0);
  $('#deskSave', r).onclick = () => savePage(); $('#deskFull', r).onclick = () => deskFull(); $('#deskFold', r).onclick = () => deskFold();
  r._mo = new MutationObserver(() => deskFlags()); for (const id of ['#recFlag', '#netFlag']) r._mo.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
  return r;
}
function deskFlags() { const f = $('#deskFlags'); if (!f) return; const rec = !$('#recFlag').hidden, weak = !$('#netFlag').hidden, sig = `${rec}${weak}`; if (f.dataset.s === sig) return; f.dataset.s = sig; f.innerHTML = (rec ? svg('rec', 'ic-s dk-rec') : '') + (weak ? svg('signal-low', 'ic-s') : ''); f.hidden = !rec && !weak; $('#deskChip')?.setAttribute('data-rec', rec ? '1' : ''); }
function deskSync() { // words and states of the panel (cheap: called by every layout)
  const r = $('#deskRail'); if (!r) return; r.setAttribute('aria-label', t('deskAria'));
  const presenter = S.sharing, board = AN?.sess?.kind === 'board' && !S.sharing, own = board && AN.canClose();
  const st = $('#stopShare', r), bc = $('#boardClose', r); st.hidden = !presenter; bc.hidden = !own;
  $('span', st).textContent = t('shareStop'); $('span', bc).textContent = t('boardClose'); st.setAttribute('aria-label', t('shareStop')); bc.setAttribute('aria-label', t('boardClose'));
  const chipL = presenter ? t('deskChipShare') : board ? t('deskChipBoard') : t('deskChipWatch'); const chip = $('#deskChip', r);
  chip.setAttribute('aria-label', `${t('deskMenuLbl')}: ${chipL}, ${$('#deskTime').textContent}`); $('#deskLbl', r).textContent = t(presenter && S.frozen ? 'pzChip' : 'deskLbl'); chip.classList.toggle('is-pz', presenter && !!S.frozen); chip.dataset.tip = 'deskMenuLbl';
  const inv = $('#deskInvite', r); inv.setAttribute('aria-label', t('deskInvite')); inv.dataset.tip = 'inviteTip';
  const hasVid = !!tiles.get('self')?.video; void hasVid;
  const fold = S.fold; const fk = $('#deskFold', r); fk.setAttribute('aria-label', t(fold ? 'unfoldPanel' : 'foldPanel')); fk.classList.toggle('on', fold); fk.dataset.tip = fold ? 'unfoldPanel' : 'foldPanel';
  const sv = $('#deskSave', r); sv.setAttribute('aria-label', t('dmSave')); sv.hidden = !(presenter || board); const fu = $('#deskFull', r); fu.setAttribute('aria-label', t('dmFull')); fu.hidden = presenter || board || !document.documentElement.requestFullscreen;
  $('#deskMore', r).setAttribute('aria-label', t('moreBtn'));
  const zc = $('.dk-zoom', r); zc.setAttribute('aria-label', t('faceZoomAria'));
  const note = $('#deskNote', r), canDraw = !!AN?.sess && AN.canDraw(), offPic = presenter && pvMode() === 'off';
  const ob = AN?.outbox?.().n || 0, muted = !!AN?.sess && AN.muted(); note.hidden = !(AN?.sess && ((!canDraw && !AN.away()) || offPic || ob)); note.textContent = ob ? t('anOutbox', { n: ob }) : offPic ? t('deskPicOff') : muted ? t('anMuted') : !canDraw ? t('deskNoDraw') : '';
  r.classList.toggle('is-viewer', !presenter && !own);
  tickDesk(); deskFlags(); pauseMarks();
}
function tickDesk() { const el = $('#deskTime'); if (!el) return; const v = S.sharing && S.shareAt ? fmtTime(Math.floor((Date.now() - S.shareAt) / 1000)) : $('#timer').textContent; if (el.textContent !== v) { el.textContent = v; el.parentElement.classList.toggle('is-long', v.length > 5 || lang === 'en'); } }
const faceOrder = (x) => (x.isSelf ? 2 : shReal(peers.get(x.id)) ? 0 : 1);
// A video that changes its place in the page: on an iPhone the element goes on "playing", the sound goes on, and the picture stands (seen after a board was closed); a floating window that was open shows a spinner for ever. So the window is closed first, and in the new place the video gets its stream anew.
const floats = (v) => (!!v && document.pictureInPictureElement === v) || v?.webkitPresentationMode === 'picture-in-picture';
function sinkFloat(v) { try { if (v.webkitPresentationMode === 'picture-in-picture') v.webkitSetPresentationMode('inline'); else if (document.pictureInPictureElement === v) document.exitPictureInPicture().catch(() => {}); } catch {} }
function revive(x) {
  const v = x.video, go = () => { clearTimeout(x.reviveT); x.reviveT = 0; v.removeEventListener('webkitpresentationmodechanged', go); const s = v.srcObject; if (!s || !x.el.isConnected) return; v.srcObject = null; v.srcObject = s; playTile(x); };
  if (x.reviveT) return; if (!floats(v)) return go(); sinkFloat(v); v.addEventListener('webkitpresentationmodechanged', go); x.reviveT = setTimeout(go, 1200);
}
function moveTile(x, put) { const v = x.video, f = floats(v); if (f) sinkFloat(v); put(); requestAnimationFrame(() => { if (!v.srcObject) return; if (IS_IOS) revive(x); else if (v.paused) playTile(x); }); }
// The watch over it, once a second for everybody's picture: frames are decoded and none has reached the screen for four seconds, whatever the reason: the stream is attached again (four times at most, ten seconds apart, until a frame is seen)
function picWatch(p, dec, now) {
  const x = tiles.get(p.id), v = x?.video, w = x && (x.pw ||= { at: now, dec, n: 0, last: -1e9 }); if (!v?.requestVideoFrameCallback) return;
  if (document.hidden || performance.now() - (S.visAt || 0) < 4000 || floats(v) || !v.srcObject || !v.offsetWidth || !camOn(p) || p.vp || p.away || dec < w.dec || dec - w.dec < 5 * Math.max(0, (now - w.at) / 1000 - 1)) { w.at = now; w.dec = dec; return; }
  if (w.on !== v.srcObject) { w.on = v.srcObject; w.id = 0; } if (!w.id) w.id = v.requestVideoFrameCallback(() => { w.ok = true; w.id = w.n = 0; w.at = performance.now(); w.dec = w.now ?? dec; }); w.now = dec;
  if (w.ok /* (a browser that never tells about a frame proves nothing) */ && now - w.at > 4000 && now - w.last > 10000 && w.n < 4) { w.n++; w.last = now; w.id = 0; logRow(`the picture stood on the screen (${v.paused ? 'stopped' : 'playing'}): attached again`); revive(x); }
}
function deskPlace(main) { // the faces move into the panel (the same elements: the video keeps playing); everything else of the call stays where it is
  const r = deskRail(), holder = $('#deskFaces', r); if (!holder) return;
  const faces = [...tiles.values()].filter((x) => x !== main).sort((a, b) => faceOrder(a) - faceOrder(b));
  const remotes = faces.filter((x) => !x.isSelf).length; const nf = faces.length - (remotes === 1 ? 1 : 0); holder.dataset.n = String(Math.min(5, nf)); holder.dataset.many = nf >= 8 ? '8' : nf >= 6 ? '6' : '';
  faces.forEach((x, i) => {
    x.el.classList.toggle('inset', x.isSelf && remotes === 1 && deskMode !== 'stack' && deskMode !== 'strip');
    if (holder.children[i] === x.el) return; const was = x.el.parentElement === holder;
    if (was) holder.insertBefore(x.el, holder.children[i] || null); else moveTile(x, () => holder.insertBefore(x.el, holder.children[i] || null));
  });
  for (const x of tiles.values()) if (x === main && x.el.parentElement !== grid()) moveTile(x, () => grid().appendChild(x.el));
}
function deskOff() { // a plain call again: the faces go back to the grid, the panel goes
  if (open?.name === 'desk') closeOverlay(true); const r = $('#deskRail'), g = grid(); if (!r) return;
  for (const x of tiles.values()) { x.el.classList.remove('inset'); if (x.el.parentElement !== g) moveTile(x, () => g.appendChild(x.el)); }
  for (const sc of screens.values()) { const tm = $('.tile-media', sc.el); if (tm) tm.removeAttribute('style'); }
  for (const x of tiles.values()) { const tm = $('.tile-media', x.el); if (tm?.style.width) tm.removeAttribute('style'); }
  r._mo?.disconnect(); r.remove(); $('#inkNote')?.remove(); deskRO?.disconnect(); deskRO = deskROel = null; S.deskTight = false; $('#call').style.removeProperty('--desk-cx');
  fullOff();
}
function deskPlateInfo() { // what is on the stage: { plate, box, ar, small }
  if (!deskMode) return null;
  if (S.sharing) {
    const plate = $('#presentCard'), box = $('#pv'); if (!plate || !box) return null; const v = $('video', box), st = S.screenTrack?.getSettings?.() || {};
    const ar = v?.videoWidth > 0 ? v.videoWidth / v.videoHeight : st.width && st.height ? st.width / st.height : 16 / 9; return { plate, box: box.hidden ? null : box, ar, small: pvMode() === 'small' };
  }
  if (AN?.sess?.kind === 'board') { const plate = $('#boardCard'), box = $('#boardSheet'); return plate && box ? { plate, box, ar: (AN.sess.ar || 160) / 100 } : null; }
  const lead = grid().querySelector(':scope > .tile.lead'); if (!lead) return null; const tl = [...screens.values(), ...tiles.values()].find((x) => x.el === lead), v = tl?.video, tm = $('.tile-media', lead);
  return { plate: lead, box: tm, ar: v?.videoWidth > 0 ? v.videoWidth / v.videoHeight : AN?.sess?.ar ? AN.sess.ar / 100 : 16 / 9 };
}
let deskRO = null, deskROel = null;
const railBasePx = () => { const vw = innerWidth; return S.faces === 'L' ? Math.max(224, Math.min(280, vw * 0.165)) : Math.max(160, Math.min(200, vw * 0.11)); };
function fitStage() { // the ONE rule for the picture: its own aspect, as large as the plate allows, centred; if the dock would sit on it, it moves UP (never down) until the dock has its own band; if it cannot, the dock fades when idle
  if (!deskMode) return; const d = deskPlateInfo(); if (ownFull && d?.plate !== ownFull) return fullOff(); if (!d) return; const g = grid(), call = $('#call');
  if (deskROel !== d.plate) { deskRO?.disconnect(); deskROel = d.plate; deskRO = new ResizeObserver(() => fitStage()); deskRO.observe(d.plate); }
  const note = $('#inkNote'); if (note && note.parentElement !== d.plate) d.plate.appendChild(note);
  const W = d.plate.clientWidth, H = d.plate.clientHeight; if (!W || !H) return;
  const chips = deskMode === 'stack' && !fullEl() && $('#lessonChips', d.plate), head = chips ? 52 : 0, foot = head && $('.an-bar.an-compact', d.plate) ? 60 : 0, Hf = H - head; // (an upright phone: the clock and the poll have a band of their own over the picture; the drawing keys one under it when there is room)
  let pw, ph; if (W / d.ar <= Hf) { pw = W; ph = Math.floor(W / d.ar); } else { ph = Hf; pw = Math.min(W, Math.floor(Hf * d.ar)); }
  if (d.small) { pw = Math.min(W - 28, 560, Math.floor((H * 0.56) * d.ar)); ph = Math.floor(pw / d.ar); } let top = d.small ? 14 : head + Math.round(Math.max(0, Hf - foot - ph) / 2), overlap = 0; // (the map: up to 560 px, the list of marks under it)
  const dk = dock$(), full = !!fullEl();
  if ((deskMode === 'side' || (deskMode === 'strip' && !S.simple && dk.offsetWidth > dk.offsetHeight)) && !d.small && !full) { // ('strip' with the dock at the foot: a low window of a computer)
    const bot = parseFloat(getComputedStyle(dk).bottom) || 16, dockTop = innerHeight - bot - (dk.offsetHeight || 48), plateTop = d.plate.getBoundingClientRect().top, limit = dockTop - plateTop - 4;
    top = Math.max(0, Math.min(top, Math.round(limit - ph))); overlap = Math.max(0, top + ph - limit);
    if (overlap > 0 && !S.sharing && AN?.sess?.kind === 'board' && limit > 120) { ph = Math.floor(limit); pw = Math.min(W, Math.floor(ph * d.ar)); top = 0; overlap = 0; } // (the whiteboard is ours to size: a short window gets a smaller sheet instead of keys over its last rows)
  }
  const ml = $('#marksLog'); if (ml) { if (d.small && d.box) { const l = Math.round((W - pw) / 2); Object.assign(ml.style, { left: l + 'px', width: pw + 'px', top: top + ph + 12 + 'px' }); } }
  if (d.box) { const need = $('#lessonChips', d.plate) && deskMode !== 'stack' ? (deskMode === 'strip' ? 232 : 176) : 0, l = need && (W - pw) / 2 < need && W - pw >= need ? W - pw : Math.round((W - pw) / 2), sig = `${l},${top},${pw},${ph}`; /* (the paper moves over, and the clock and the poll have the free side: they never lie on the exercise when there is room) */ if (d.box._sig !== sig) { d.box._sig = sig; Object.assign(d.box.style, { left: l + 'px', top: top + 'px', width: pw + 'px', height: ph + 'px' }); AN?.dirty?.();
    const mid = ph * 0.46 + Math.max(0, 420 - ph) * 0.2, art = Math.min(240, pw * 0.4, mid - 76); d.plate.style.setProperty('--bmid', Math.round(top + mid) + 'px'); d.plate.style.setProperty('--bpw', pw + 'px'); d.plate.style.setProperty('--bart', (art < 56 ? 0 : Math.round(art)) + 'px'); } } // (the words of an empty board and the drawing over them stay on the paper, however small it is)
  const tight = overlap > 16; if (S.deskTight !== tight) { S.deskTight = tight; wakeUI(); }
  g.dataset.tight = tight ? '1' : '';
  // a tall page leaves the sides empty: the faces take them
  let rt = ''; if (deskMode === 'side' && !S.fold && !d.small && d.ar < 0.9 && d.box) rt = Math.round(Math.max(railBasePx(), Math.min(340, g.clientWidth - 24 - pw - 16))) + 'px';
  if ((g.dataset.tall || '') !== (rt ? '1' : '')) g.dataset.tall = rt ? '1' : ''; if (rt) g.style.setProperty('--rail-tall', rt); else g.style.removeProperty('--rail-tall');
  if (deskMode === 'side') { const r = d.plate.getBoundingClientRect(); call.style.setProperty('--desk-cx', Math.round(r.left + r.width / 2) + 'px'); } else call.style.removeProperty('--desk-cx');
  if (pile.length) requestAnimationFrame(toastFit); // (the dock has moved under the picture: the toasts keep clear of it)
}
function deskFrame(g) { // data on the grid that the CSS reads
  g.dataset.desk = deskMode; const mode = S.sharing ? pvMode() : 'big';
  const fixed = deskMode === 'stack' || deskMode === 'strip'; // (a phone, a narrow window: one small strip under the picture, no folding and no face sizes)
  const fold = S.fold && deskMode === 'side'; // (a tablet held upright has its keys and faces under the page: nothing to fold there, and it opens again when it is turned back)
  g.dataset.rail = fixed ? '' : fold ? 'fold' : S.sharing && mode !== 'big' ? 'whole' : S.faces === 'L' ? 'large' : '';
  $('#call').dataset.desk = deskMode; g.dataset.faces = fixed ? 'N' : fold ? 'H' : S.faces; g.style.removeProperty('--plate-h');
}
function setFaces(v) { S.fold = v === 'H'; if (v !== 'H') { S.faces = v; put('glass.faces', v); } put('glass.fold', S.fold ? '1' : '0'); layout(); deskMenuSync(); live(t(S.fold ? 'foldPanel' : 'unfoldPanel')); }
function deskFold() { if (deskMode !== 'side') return; setFaces(S.fold ? S.faces : 'H'); }
function deskFull() {
  const d = deskPlateInfo(); if (!d || !d.plate.requestFullscreen) return; closeOverlay(true);
  if (fullEl()) fullOff(); else fullOn(d.plate);
}
// An iPad: Safari ends its own full screen at the first quick stroke downwards, in the middle of a line somebody draws. There the picture covers the window by a layer of this page.
let ownFull = null; const fullEl = () => document.fullscreenElement || ownFull;
function fullOn(p) {
  if (!IS_IOS) return void p.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); ownFull = p; p.classList.add('own-full'); document.documentElement.classList.add('is-full');
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ib own-x'; b.setAttribute('aria-label', t('close')); b.innerHTML = svg('x'); b.onclick = (e) => { e.stopPropagation(); fullOff(); }; p.append(b); fullChanged();
}
function fullOff() { if (!ownFull) { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); return; } const p = ownFull; ownFull = null; p.classList.remove('own-full'); $('.own-x', p)?.remove(); document.documentElement.classList.remove('is-full'); setTimeout(fullChanged); }
const fullChanged = () => { (document.fullscreenElement || document.body).appendChild(toastBox); fitStage(); layout(); };
document.addEventListener('fullscreenchange', fullChanged); // (a page on the whole screen hides everything outside of it: somebody who knocks, a message, a raised hand are seen inside)
function deskMenuSync() {
  const m = $('#deskMenu'); if (!m) return; const presenter = S.sharing, board = AN?.sess?.kind === 'board' && !S.sharing, owner = presenter || (board && AN.isMod());
  const surf = S.screenTrack?.getSettings?.().displaySurface, who = peers.get(AN?.sess?.owner)?.name || '';
  $('#deskMenuHead').textContent = presenter ? t(surf === 'monitor' ? 'dkMon' : surf === 'browser' ? 'dkTab' : 'dkWin') : board ? t('dkBoard') : t('dkWatch', { name: who });
  { const m = $('#dmMon'); m.hidden = !presenter; m.setAttribute('aria-checked', String(S.otherMon)); }
  $('#dmBoard').hidden = !(presenter && S.annotOn); { const mo = $('#dmMotion'); mo.hidden = !presenter; mo.setAttribute('aria-checked', String(!!S.shareMotion)); }
  $('#dmInvite').hidden = !!$('#deskInvite')?.offsetParent; // (a narrow phone keeps the row under the page for the faces: the invitation is here)
  $('#dmNew').hidden = !(AN?.sess?.kind === 'share' && AN.isMod() && AN.count() > 0);
  $('#dmStop').hidden = !presenter; $('#dmOther').hidden = !presenter; $('#dmPause').hidden = !presenter; $('#dmPauseL').textContent = t(S.frozen ? 'pzGo' : 'pzRow'); $('#dmPause use').setAttribute('href', S.frozen ? '#i-play' : '#i-pause'); $('#dmPic').hidden = !presenter; $('#dmSave').hidden = false; $('#dmFull').hidden = !document.documentElement.requestFullscreen; $('#dmSep1').hidden = !presenter;
  $('#dmPicL').textContent = t(pvMode() === 'off' ? 'dmShowPic' : 'dmHidePic'); $$('#dmFaces button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.f === (S.fold ? 'H' : S.faces))));
  $('#dmFoldL').textContent = t(S.fold ? 'unfoldPanel' : 'foldPanel'); void owner;
  const fixed = deskMode === 'stack' || deskMode === 'strip' || deskMode === 'bottom'; $('#dmFaces').hidden = fixed; $('#dmFold').hidden = fixed; // (on a phone the strip is what it is: no face sizes, no folding)
  lessonMenuSync();
}
function lessonMenuSync() { BK?.menu(); wordsMenu(); // the leader's helpers: a timer, a poll, who may draw. Only a moderator of a share or a board sees them, and only inside this menu (which exists only while one is on).
  const mod = !!AN?.sess && AN.isMod(); for (const id of ['#dmSep2', '#dmTimer', '#dmPeople']) $(id).hidden = !mod; $('#dmPoll').hidden = !mod || !!AN.pl; $('#dmPollEnd').hidden = !mod || !AN.pl; $$('#dmTimer button').forEach((b) => { const tx = t('anTimerBtn', { n: +b.dataset.s / 60 }); b.setAttribute('aria-label', tx); b.textContent = tx; }); $$('#dmPoll button').forEach((b) => { b.textContent = t('anPollOpt', { n: +b.dataset.n }); });
  const tm = mod ? AN.tm : null; $('#dmTimerStop').hidden = !(mod && tm && !tm.done); $$('#dmTimer button').forEach((b) => b.setAttribute('aria-checked', String(!!tm && !tm.done && +b.dataset.s === tm.d)));
  if (!mod) { $('#dmPeopleList').hidden = true; $('#dmPeople').setAttribute('aria-expanded', 'false'); return; }
  const list = $('#dmPeopleList'), open2 = $('#dmPeople').getAttribute('aria-expanded') === 'true'; list.hidden = !open2; if (open2) peopleRender();
}
function peopleRender() {
  const list = $('#dmPeopleList'), others = [...peers.values()].filter((p) => p.id !== S.id && !p.gone), sess = AN?.sess; if (!sess) return;
  const sig = others.map((p) => p.id + p.name + (sess.mu?.includes(p.id) ? 1 : 0)).join(',') + lang; if (list.dataset.s === sig) return; list.dataset.s = sig; list.textContent = '';
  if (!others.length) { const p = document.createElement('p'); p.className = 'dm-none'; p.textContent = t('anPeopleNone'); list.appendChild(p); return; }
  for (const p of others) {
    const name = dispName(p.id) || p.name || '?', muted = !!sess.mu?.includes(p.id), fixed = p.id === sess.owner || p.id === S.hostId, row = document.createElement('div'); row.className = 'dm-pr'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', name);
    const nm = document.createElement('span'); nm.className = 'dm-pn'; nm.textContent = name; row.appendChild(nm); if (muted) { const tg = document.createElement('i'); tg.className = 'dm-pt'; tg.textContent = t('anMutedTag'); row.appendChild(tg); }
    if (!fixed) { const b = document.createElement('button'); b.type = 'button'; b.className = 'dm-pb'; b.dataset.mu = p.id; b.dataset.on = muted ? '0' : '1'; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-label', t(muted ? 'anUnmuteBtn' : 'anMuteBtn', { name })); b.innerHTML = svg('pen', 'ic-s') + `<span>${t(muted ? 'anUnmuteShort' : 'anMuteShort')}</span>`; row.appendChild(b); }
    const r = document.createElement('button'); r.type = 'button'; r.className = 'dm-pb'; r.dataset.wipe = p.id; r.setAttribute('role', 'menuitem'); r.setAttribute('aria-label', t('anRemoveBtn', { name })); r.innerHTML = svg('trash', 'ic-s'); row.appendChild(r);
    list.appendChild(row);
  }
}
$('#dmTimer').addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (!b) return; closeOverlay(true); AN?.startTimer(+b.dataset.s); });
$('#dmTimerStop').onclick = () => { closeOverlay(true); AN?.stopTimer(); };
$('#dmPoll').addEventListener('click', (e) => { const b = e.target.closest('button[data-n]'); if (!b) return; closeOverlay(true); AN?.startPoll(+b.dataset.n); });
$('#dmPollEnd').onclick = () => { closeOverlay(true); AN?.endPoll(); };
$('#dmPeople').onclick = () => { const b = $('#dmPeople'), on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(on)); $('#dmPeopleList').dataset.s = ''; lessonMenuSync(); if (open?.name !== 'desk') return; if (open.kind === 'pop') placePop(open.el, open.trigger?.isConnected ? open.trigger : $('#bMore')); else moreEdges($('.menu-scroll', open.el)); }; // (the menu has grown)
$('#dmPeopleList').addEventListener('click', (e) => {
  const m = e.target.closest('button[data-mu]'), w = e.target.closest('button[data-wipe]'); if (!AN?.sess) return;
  if (m) AN.mute(m.dataset.mu, m.dataset.on === '1'); // (the row is painted again when the server has said so, see anSession)
  else if (w) { const id = w.dataset.wipe, name = dispName(id); AN.removeMarks(id); const u = AN.cu; toast({ icon: 'reset', text: t('anMarksOf', { name }), dwell: 9000, actions: [{ label: t('anRestore'), primary: true, run: () => { if (!AN?.restore(u)) toast({ kind: 'err', icon: 'alert', text: t('anRestoreFail'), dwell: 3500 }); } }] }); }
});
$('#dmStop').onclick = () => { closeOverlay(true); stopShareAsk(); };
$('#dmOther').onclick = () => { closeOverlay(true); startShare(); };
$('#dmPic').onclick = () => { closeOverlay(true); S.pvOff = !S.pvOff; layout(); };
$('#dmBoard').onclick = () => { closeOverlay(true); stopShareAsk(openBoard); };
function setShareMotion(on) { // 'Показываю видео': the frame rate holds and the picture gives way (a clip played in the shared window); off = sharp text, the default
  S.shareMotion = !!on; if (S.screenTrack && !S.frozen) S.screenTrack.contentHint = on ? 'motion' : 'detail'; for (const p of peers.values()) p.shn = null; applyQuality(); if (on && S.sharing && !S.shareAudio && !NO_SHARE_SOUND) filmMute(); else toast({ icon: 'share', text: t(on ? 'motionOn' : 'motionOff'), dwell: 3500 });
}
$('#dmMotion').onclick = () => { closeOverlay(true); setShareMotion(!S.shareMotion); };
$('#dmMon').onclick = () => { closeOverlay(true); setOtherMon(!S.otherMon); };
$('#dmInvite').onclick = (e) => { closeOverlay(true); invite($('#deskChip'), e.detail === 0); };
$('#dmNew').onclick = () => { closeOverlay(true); anPageDone(); AN?.pageClear(); };
$('#dmSave').onclick = () => savePage(); $('#dmFull').onclick = () => deskFull(); $('#dmFold').onclick = () => { closeOverlay(true); deskFold(); };
$('#dmFaces').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (b) { setFaces(b.dataset.f); } });
async function savePage() { // the shared page with everybody's ink as one PNG. Never says "saved" unless the browser took the file.
  closeOverlay(true); if (!AN) await anLoad(); if (!AN?.sess) return;
  const board = AN.sess.kind === 'board', lead = grid().querySelector(':scope > .tile.lead'), vt = lead ? [...screens.values(), ...tiles.values()].find((x) => x.el === lead) : null;
  const video = board ? null : S.sharing ? S.shareEl : vt?.video; if (!board && !(video?.videoWidth > 0)) { toast({ icon: 'alert', text: t('imgNoFrame'), dwell: 3500 }); return; }
  if (board && AN.page()?.bg && !AN.P.img() && !(await AN.P.ready(AN.page(), { dead: false })) && AN.sess) toast({ icon: 'alert', text: t('svMiss1'), dwell: 6000 }); if (!AN.sess) return;
  const blob = await AN.exportImage({ video, paper: board ? '#fff3e0' : null, ar: board ? (AN.sess.ar || 160) / 100 : 0 });
  if (!blob) { toast({ kind: 'err', icon: 'alert', text: t('imgFail'), dwell: 4000 }); return; }
  saveOut(blob, `glass-${board ? 'board' : 'page'}-${stampName()}.png`);
}
const stampName = () => { const d = new Date(), pad = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`; };
async function saveOut(blob, name) { // a finished file to the person: the share sheet on a phone, a download elsewhere
  S.lastImg = { name, size: blob.size, type: blob.type }; const img = blob.type.startsWith('image/'), W = { fail: img ? 'imgFail' : 'saveFail', open: img ? 'imgOpened' : 'fileOpened', done: img ? 'imgDownloaded' : 'fileDownloaded' }; // (lastImg: for tests)
  let file = null; try { file = new File([blob], name, { type: blob.type.split(';')[0] }); } catch {}
  if (file && (IS_MOBILE || isTouch()) && navigator.canShare?.({ files: [file] })) { // a phone: the share sheet is the way to the photo album
    let no = ''; try { await navigator.share({ files: [file], title: 'Glass' }); } catch (e) { no = e?.name || 'Error'; } if (!no) return;
    if (IS_IOS || no === 'AbortError') { if (no !== 'AbortError') toast({ kind: 'err', icon: 'alert', text: t(W.fail), dwell: 4000 }); return 'kept'; } // ('kept': nothing was taken, whoever shows the file keeps it on the screen; an Android phone whose sheet refuses the file downloads it)
  }
  const url = URL.createObjectURL(blob);
  if (IS_IOS) { const w = window.open(url, '_blank'); if (w) toast({ icon: 'share', text: t(W.open), dwell: 6000 }); else toast({ kind: 'err', icon: 'alert', text: t(W.fail), dwell: 4000 }); setTimeout(() => URL.revokeObjectURL(url), 120000); return; }
  const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast({ icon: 'download', text: t(W.done), dwell: 4000 });
}
function inkNote(from) { // "Ben is drawing…" over the picture (at most one announcement in five seconds)
  if (!deskMode) return; let el = $('#inkNote'); if (!el) { el = document.createElement('span'); el.id = 'inkNote'; el.className = 'chip dk-ink'; el.hidden = true; (deskPlateInfo()?.plate || grid()).appendChild(el); }
  const text = t('inkNote', { name: dispName(from) }), col = AN?.colOf?.(from) || '#d8403a'; if (el.dataset.t !== text) { el.dataset.t = text; el.innerHTML = '<i class="dk-ink-dot" aria-hidden="true"></i><span></span>'; $('span', el).textContent = text; } el.style.setProperty('--c', col); el.hidden = false; void el.offsetWidth; el.classList.add('on');
  clearTimeout(S.inkT); S.inkT = setTimeout(() => { el.classList.remove('on'); clearTimeout(S.inkH); S.inkH = setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, 300); }, 2200);
  const now = Date.now(); if (now - (S.inkLive || 0) > 5000) { S.inkLive = now; live(text); }
}
// the plate of a share: the picture only (the id of the old card stays: the drawing layer and the tests find it there)
function presentCard() {
  if (!DESK_ON) return presentCardLegacy();
  let c = $('#presentCard'); if (!S.sharing) { c?.remove(); return null; }
  if (!c) {
    c = document.createElement('div'); c.className = 'desk-plate lead'; c.id = 'presentCard';
    c.innerHTML = `<div class="pv" id="pv" role="group" hidden><div class="pv-stage" id="pvStage"><video muted playsinline></video></div></div><section class="dk-marks" id="marksLog" hidden><div class="dk-msg" id="pvHint" hidden></div><h3 class="sec-h dk-marks-h" id="marksT"></h3><p class="dk-marks-none" id="marksNone"></p><ol class="dk-marks-l" id="marksList"></ol></section>`;
    grid().prepend(c); const v = $('#pv video', c); for (const ev of ['loadedmetadata', 'resize']) v.addEventListener(ev, () => fitStage());
    if (!RM.matches) c.animate([{ opacity: 0, scale: '.985' }, { opacity: 1, scale: '1' }], { ...Mv.spring('sheet'), fill: 'backwards' });
  }
  const mode = pvMode(), pv = $('#pv'), vid = $('video', pv), tr = S.screenTrack;
  c.classList.toggle('has-pv', mode === 'big'); c.classList.toggle('has-pv-s', mode === 'small'); pv.hidden = mode === 'off'; pv.classList.toggle('compact', mode === 'small'); pv.setAttribute('aria-label', t('pvAria'));
  if (mode === 'big' && tr && vid.srcObject?.getVideoTracks?.()[0] !== tr) { vid.srcObject = new MediaStream([tr]); vid.play().catch(() => {}); }
  if (mode !== 'big' && vid.srcObject) vid.srcObject = null; // (a whole screen with Glass on it: no live copy, the map of marks instead)
  pv.classList.toggle('is-map', mode === 'small'); if (mode === 'small' && !$('.cnr', pv)) pv.insertAdjacentHTML('beforeend', '<i class="cnr tl"></i><i class="cnr tr"></i><i class="cnr bl"></i><i class="cnr br"></i>'); marksRender();
  const old = anOld(), nofaces = noFace(), hint = $('#pvHint', c);
  const parts = [mode === 'small' ? t('pvHintMap') : '', mode === 'off' ? t('pvHintOff') : '', old.length ? t('anOldViewer', { names: listNames(old) }) : '', nofaces.length ? t('faceOld', { names: listNames(nofaces) }) : '', !S.videoTrack ? t('presentNoCam') : ''].filter(Boolean);
  hint.textContent = parts.join(' '); hint.hidden = !parts.length; hint.classList.toggle('is-center', mode === 'off'); if (mode === 'small') { if (hint.parentElement === c) $('#marksLog').prepend(hint); } else if (hint.parentElement !== c) c.append(hint);
  return c;
}
setInterval(() => { if (document.hidden) return; const h = $('#bdHint'); if (!h) return; // (purely visual ticks stand still while the tab is hidden)
  const A = AN, empty = !!A && !A.strokes.size && !A.objs.size && A.order.length === 1 && !A.page()?.bg; if (BK && A?.sess?.kind === 'board') bookSync(); if (h.hidden === empty) h.hidden = !empty; h.textContent = t(S.simple || (A && !A.canDraw()) ? 'boardEmpty0' : 'boardEmpty'); }, 500); // an empty board says how to start; the line goes with the first mark
function boardCard() {
  if (!DESK_ON) return boardCardLegacy();
  let c = $('#boardCard'); const sess = AN?.sess, on = sess?.kind === 'board' && !S.sharing;
  if (!on) { c?.remove(); return null; }
  if (!c) {
    c = document.createElement('div'); c.className = 'desk-plate boardcard lead'; c.id = 'boardCard'; c.innerHTML = `<div class="bd-sheet" id="boardSheet"></div><p class="bd-hint" id="bdHint">${esc(t('boardEmpty'))}</p>`;
    grid().prepend(c); if (!RM.matches) c.animate([{ opacity: 0, scale: '.985' }, { opacity: 1, scale: '1' }], Mv.spring('sheet'));
  }
  return c;
}
function anPerm() { // the presenter's (or the board opener's) switch: "Everyone can draw"
  if (!deskMode) return anPermLegacy();
  const b = $('#deskRail #anPerm'); if (!b) return; const show = !!AN?.sess && AN.isMod();
  b.hidden = !show; if (!show) return; if (!b._bound) { b._bound = true; b.onclick = () => AN.setAllow(!AN.sess.allow); }
  $('.dk-l', b).textContent = t(AN.sess.allow ? 'anPerm' : 'anPermMe'); b.setAttribute('aria-label', t('anPerm')); b.setAttribute('aria-checked', String(!!AN.sess.allow)); // (the state in words for the one who holds the switch; the others read it on their note)
}
function anSurfaces() {
  if (!deskMode) return anSurfacesLegacy();
  if (!AN) return; const sess = AN.sess, want = new Set(), rail = $('#deskRail'); if (!rail) return;
  const at = deskPlateInfo()?.plate, pl = deskMode === 'stack' || deskMode === 'strip' || (at && at === fullEl()) ? at : null; // a phone, a page on the whole screen: the keys float over the picture (a pill, and one row of compact keys), the strip under it stays small
  const slot = pl ? { host: pl, fabHost: pl, compact: true } : { host: rail, barHost: $('#deskDraw', rail), fabHost: $('#deskIdle', rail) }, add = (box, o) => { want.add(box); AN.attach({ box, ...slot, ...o }); };
  if (sess?.kind === 'share') {
    if (S.sharing) { if (sess.owner === S.id && pvMode() !== 'off') { const st = $('#pvStage'); if (st) add(st, { video: $('video', st), kind: 'preview', arOf: () => deskPlateInfo()?.ar }); } }
    else { const tl = screens.get(sess.owner) || tiles.get(sess.owner); if (tl && !tl.isSelf && tl.el.classList.contains('share')) add($('.tile-media', tl.el), { video: tl.video, kind: 'share' }); }
  } else if (sess?.kind === 'board') { const sh = $('#boardSheet'); if (sh) add(sh, { paper: '#fff3e0', kind: 'board' }); }
  for (const sf of [...AN.surfaces]) if (!want.has(sf.box) || !sf.box.isConnected) AN.detach(sf);
  if (AN.drawing && !AN.surfaces.size) AN.setDrawing(false);
  AN.setNote(sess?.kind === 'share' && oldHost(sess.owner) ? t('anOldHost') : '');
}

// ---------------- Shared drawing: the engine is public/annot.js; this is how it meets the call ----------------
function dispName(id) { // the name over a pen: no two look alike (the later seat gets " (2)"), so nobody can pass for somebody else on the picture
  if (id === S.id) return t('you'); const p = peers.get(id), base = p?.name || tiles.get(id)?.name || ''; return base ? uniqName(id, base) : '';
}
function anCleared(info) { // a clear is never final at once: "Вернуть" brings the strokes back for everybody (the server keeps the last few clears for a minute; info.u = which one this is)
  const it = toast({ icon: 'reset', text: t(info.all ? 'anClearedAll' : 'anCleared'), dwell: 9000, actions: [{ label: t('anRestore'), primary: true, run: () => { if (!AN?.restore(info.u)) toast({ kind: 'err', icon: 'alert', text: t('anRestoreFail'), dwell: 3500 }); } }] }); S.clearToast = it;
}
function anPage() { // the shared picture changed shape (or the presenter picked another window) with ink on it: ask, never clear silently
  if (!AN?.sess || !AN.isMod()) return; let c = $('#pageChip'); const host = (deskMode && deskPlateInfo()?.plate) || $('.tile.share') || grid();
  if (!c) { c = document.createElement('div'); c.id = 'pageChip'; c.className = 'dk-page'; c.setAttribute('role', 'group'); c.innerHTML = '<span class="dk-pg-t"></span><button type="button" class="dk-pg-b" data-a="clear"></button><button type="button" class="dk-pg-b is-keep" data-a="keep"></button>';
    c.onclick = (e) => { const b = e.target.closest('button[data-a]'); if (!b) return; if (b.dataset.a === 'clear') AN.pageClear(); else AN.pageKeep(); anPageDone(); }; }
  if (c.parentElement !== host) host.appendChild(c);
  $('.dk-pg-t', c).textContent = t('pageNew'); $('[data-a="clear"]', c).textContent = t('pageClear'); $('[data-a="keep"]', c).textContent = t('pageKeep'); c.setAttribute('aria-label', t('pageAria')); c.hidden = false; live(t('pageAria'));
  clearTimeout(S.pageT); S.pageT = setTimeout(() => { AN?.pageKeep(); anPageDone(); }, 45000); // (nobody answered: the ink stays, which is never a loss)
}

// ---- lesson helpers: a countdown and a quick poll. They exist only on a share or a board (the drawing session carries them); a plain call never sees a trace of them.
function anChime() { // two soft notes, nothing sharp: the end of an exercise
  S.chimeN = (S.chimeN || 0) + 1; if (!S.sounds) return;
  try { const ctx = ensureAudioCtx(), t0 = ctx.currentTime + 0.02; [[0, 660], [0.24, 880]].forEach(([d, f]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(0.06, t0 + d + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.1); o.connect(g); g.connect(ctx.destination); o.start(t0 + d); o.stop(t0 + d + 1.2); }); } catch {}
}
// ---- small sounds (WebAudio, no files): someone joins / leaves, someone knocks, a message while the chat is closed, a raised hand. Quiet, never for your own actions,
// never while the room is being restored (the first roster, a resume, the chat history), at most one every 0.4 s (a knock always gets through). The Sounds switch in Settings turns all of them off, the timer chime too.
const SND = { last: 0, prio: 0, tones: { join: [[523.25, 0, 0.5], [783.99, 0.11, 0.55]], leave: [[783.99, 0, 0.5], [523.25, 0.11, 0.55]], hand: [[698.46, 0, 0.7]], chat: [[1318.5, 0, 0.16]], knock: [[880, 0, 0.7], [1174.7, 0.16, 0.8], [880, 0.5, 0.7], [1174.7, 0.66, 0.8]] }, pri: { chat: 0, hand: 1, join: 2, leave: 2, knock: 3 }, vol: { join: 0.045, leave: 0.04, hand: 0.04, chat: 0.025, knock: 0.085 } };
function snd(kind, force) {
  if (!S.sounds || !SND.tones[kind]) return false; const now = performance.now();
  if (!force && (!S.live || !S.entered || S.leaving || now < (S.quietUntil || 0))) return false; // (the call is not on screen, or the room is still being restored)
  if (!force && now - SND.last < 400 && SND.pri[kind] <= SND.prio) return false; SND.last = now; SND.prio = SND.pri[kind]; S.sndN = (S.sndN || 0) + 1;
  try { const ctx = ensureAudioCtx(), t0 = ctx.currentTime + 0.02, v = SND.vol[kind]; for (const [f, d, len] of SND.tones[kind]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = kind === 'knock' ? 'triangle' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(v, t0 + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + (kind === 'chat' ? 0.07 : len * 0.5)); o.connect(g); g.connect(ctx.destination); o.start(t0 + d); o.stop(t0 + d + len * 0.5 + 0.05); } } catch {}
  return true;
}
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const pollPool = () => [...peers.values()].filter((p) => !p.gone && p.id !== S.id && p.id !== S.hostId).length; // who can answer: everybody but the leader
function lessonPlace(box, plate) { // the chips take a free band above (else below) the picture; only when there is none do they lie on the picture, in its top corner
  const lab = $('.pz-lab', plate); box.style.setProperty('--lg', lab ? lab.offsetHeight + 12 + 'px' : '0px'); // (the quiet label of a paused share keeps its place: the chips stand under it)
  const d = deskPlateInfo(); const pic = d?.plate === plate ? d.box : null; if (!pic || pic.hidden) { box.style.removeProperty('--lt'); return; }
  const pr = plate.getBoundingClientRect(), br = pic.getBoundingClientRect(), side = br.left - pr.left - 12 - (deskMode === 'strip' && $('.an-bar.an-compact', plate) ? 56 : 0), col = !!br.width && side >= 156; box.classList.toggle('in-col', col); if (col) box.style.setProperty('--lw', Math.floor(side - 8) + 'px'); if (col) { box.style.removeProperty('--lt'); return; } // (a free margin beside the picture: they stand there one under the other)
  const h = box.offsetHeight, above = br.top - pr.top, below = pr.bottom - br.bottom;
  if (!h || !br.height) return;
  if (above >= h + 12) box.style.setProperty('--lt', Math.round(Math.max(6, (above - h) / 2)) + 'px');
  else if (below >= h + 56) box.style.setProperty('--lt', Math.round(br.bottom - pr.top + 8) + 'px'); // (56: the caption of the share sits at the very bottom of the plate)
  else box.style.removeProperty('--lt');
}
function anLesson() { // (an answered poll folds into one chip a second later: the task is in sight again; a press on it opens the letters)
  const A = AN; const plate = A?.sess ? (deskMode ? deskPlateInfo()?.plate : null) || $('.tile.share') || null : null; let box = $('#lessonChips');
  const tm = A?.tm, pl = A?.pl, lastAge = A?.plLast ? performance.now() - A.plLast.at : 1e9, lastFor = A?.plLast?.c ? 60000 : 4000, last = lastAge < lastFor ? A.plLast : null; clearTimeout(S.lastT); // (the counts wait a minute for the teacher, folded into a chip after five seconds; "closed" for the pupils goes by itself)
  const plOpen = S.plOpen === pl?.q && !!pl; if (!pl) { S.plFold = null; clearTimeout(S.plT); }
  if (last) S.lastT = setTimeout(anLesson, (lastAge < 5000 && last.c ? 5000 : lastFor) - lastAge + 60);
  if (!plate || !(tm || pl || last)) { if (box) box.remove(); if (S.chipBand) { S.chipBand = false; fitStage(); } const sn = (S.lessonSeen ||= { q: 0, n: -1, v: -2, tm: 0 }); if (!pl) sn.q = 0; if (!tm) sn.tm = 0; return; }
  if (!box) { box = document.createElement('div'); box.id = 'lessonChips'; box.className = 'dk-lesson'; box.setAttribute('role', 'group'); box.onclick = (e) => { const b = e.target.closest('button[data-l]'); if (!b) return; const k = b.dataset.l; if (k === 'tstop') AN.stopTimer(); else if (k === 'pend') AN.endPoll(); else if (k === 'pv') { AN.vote(+b.dataset.v); const q = AN.pl?.q; clearTimeout(S.plT); S.plT = setTimeout(() => { if (AN?.pl?.q === q && AN.pl.v >= 0) { const f = box.contains(document.activeElement); S.plFold = q; anLesson(); if (f) $('#lcPoll')?.focus({ preventScroll: true }); } }, 1100); } else if (k === 'pclose') { AN.plLast = null; anLesson(); } else if (k === 'lopen' || k === 'pin' || k === 'pout') { if (k === 'lopen') { AN.plLast.at = performance.now(); S.lastPg = AN.pg; } else S.plOpen = k === 'pin' ? AN.pl?.q : null; box.dataset.s = ''; anLesson(); $('.dk-lcx, .dk-pfold', box)?.focus({ preventScroll: true }); } else if (k === 'pfold' || k === 'punfold') { S.plFold = k === 'pfold' ? AN.pl?.q : null; box.dataset.s = ''; anLesson(); } }; }
  const rail = A.isMod() && deskMode === 'side' && !S.fold && !$('#words')?.dataset.open ? $('#deskRail') : null, rk = rail ? `${innerHeight}|${tiles.size}|${pl ? 1 : 0}${last ? 1 : 0}${tm ? 1 : 0}` : '', inRail = !!rail && S.railNo !== rk; // the leader reads the clock and the answers in the free part of the panel; where there is none they stand over the page as for everybody
  const home = inRail ? rail : plate; if (box.parentElement !== home) { if (inRail) rail.insertBefore(box, $('#deskKeys')); else plate.appendChild(box); } box.classList.toggle('in-rail', inRail); box.setAttribute('aria-label', t('anLessonAria'));
  if (last && S.lastQ !== last) { S.lastQ = last; S.lastPg = A.pg; } const lastFold = !!last?.c && !inRail && (lastAge > 4950 || S.lastPg !== A.pg);
  const leadFold = !inRail && !plOpen; // (the counts stand open only in the panel)
  const mod = A.isMod(), L = POLL_L[(pl || last)?.l] || POLL_L.ru, M = pollPool(), ans = (n) => t('anPollAnswered', { n, m: Math.max(M, n) });
  const sig = [tm ? 1 : 0, tm?.done ? 1 : 0, pl ? pl.q + ':' + (S.plFold === pl.q ? 'F' : '') + pl.v + ':' + (pl.c || []).join(',') + ':' + pl.n + ':' + pl.o : '', last ? 'L' + (lastFold ? 'F' : '') + (last.c || []).join(',') + ':' + last.n + ':' + last.v : '', mod ? 1 : 0, leadFold ? 1 : 0, M, lang].join('|');
  if (box.dataset.s !== sig) {
    box.dataset.s = sig; let h = ''; const seen = (S.lessonSeen ||= { q: 0, n: -1, v: -2, tm: 0 });
    const counts = (c, o) => Array.from({ length: o }, (_, i) => `<span class="dk-pc" style="--v:${Math.max(...(c || []), 1) ? ((c?.[i] ?? 0) / Math.max(...(c || []), 1)).toFixed(2) : 0}"><b>${L[i]}</b><i class="tnum">${c?.[i] ?? 0}</i></span>`).join('');
    if (tm) h += `<div class="dk-lc dk-tmr${tm.done ? ' is-done' : ''}" id="lcTimer" role="timer" aria-label="${t('anTimerAria', { t: '' })}"><svg class="lc-ring" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle class="on" cx="12" cy="12" r="9.5" pathLength="1"/></svg><b class="tnum" id="lcTime"></b>${mod ? `<button type="button" class="dk-lcx" data-l="tstop" aria-label="${t('anTimerStop')}" data-tip="anTimerStop">${svg('x', 'ic-s')}</button>` : ''}</div>`;
    if (pl) {
      if (mod && leadFold) h += `<button type="button" class="dk-lc dk-poll dk-pfold" id="lcPoll" data-l="pin" aria-expanded="false" aria-label="${t('anPoll')}. ${esc(ans(pl.n))}">${svg('poll', 'ic-s')}<span>${t('anPoll')}</span><b class="tnum">${pl.n}/${Math.max(M, pl.n)}</b></button>`; // (a phone: one line over the paper; the counts open on a press)
      else if (mod) {
        h += `<div class="dk-lc dk-poll is-lead" id="lcPoll" role="group" aria-label="${t('anPoll')}"><div class="dk-ph"><b class="dk-pt1">${t('anPoll')}</b><span class="dk-pn tnum">${esc(ans(pl.n))}</span>${!inRail ? `<button type="button" class="dk-lcx" data-l="pout" aria-label="${esc(t('anPollFold'))}">${svg('chev-down', 'ic-s')}</button>` : ''}<button type="button" class="dk-lcx" data-l="pend" aria-label="${t('anPollEnd')}" data-tip="anPollEnd">${svg('x', 'ic-s')}</button></div><div class="dk-pr">${counts(pl.c, pl.o)}</div>${pl.n ? '' : `<p class="dk-hint">${esc(t('anPollHintLead'))}</p>`}</div>`;
      } else {
        const fold = S.plFold === pl.q;
        h += fold ? `<button type="button" class="dk-lc dk-poll dk-pfold" id="lcPoll" data-l="punfold" aria-expanded="false" aria-label="${esc(t('anPollUnfold'))}">${svg('poll', 'ic-s')}<span>${esc(pl.v >= 0 ? t('anPollFoldA', { l: L[pl.v] }) : t('anPollFoldT'))}</span></button>`
          : `<div class="dk-lc dk-poll is-ans" id="lcPoll" role="group" aria-label="${t('anPollAria')}"><div class="dk-ph"><span class="dk-pl">${t(pl.v >= 0 ? 'anPollMineL' : 'anPollCap')}</span><button type="button" class="dk-lcx" data-l="pfold" aria-expanded="true" aria-label="${esc(t('anPollFold'))}" data-tip="anPollFold">${svg('chev-down', 'ic-s')}</button></div><div class="dk-pr dk-pa">` + Array.from({ length: pl.o }, (_, i) => `<button type="button" class="dk-pv" data-l="pv" data-v="${i}" aria-pressed="${pl.v === i}" aria-label="${t('anPollLetter', { l: L[i] })}">${L[i]}</button>`).join('') + '</div></div>';
      }
    } else if (last) {
      h += lastFold ? `<button type="button" class="dk-lc dk-poll dk-pfold is-last" data-l="lopen" aria-expanded="false">${svg('poll', 'ic-s')}<span>${t('anPollResult')}</span></button>` : last.c ? `<div class="dk-lc dk-poll is-lead is-last" role="group" aria-label="${t('anPollResult')}"><div class="dk-ph"><b class="dk-pt1">${t('anPollResult')}</b><span class="dk-pn tnum">${esc(ans(last.n))}</span><button type="button" class="dk-lcx" data-l="pclose" aria-label="${t('anPollClose')}">${svg('x', 'ic-s')}</button></div><div class="dk-pr">${counts(last.c, last.o)}</div></div>`
        : `<div class="dk-lc dk-poll is-last" role="group" aria-label="${t('anPollClosed')}"><span class="dk-pl">${t('anPollClosed')}</span>${last.v >= 0 ? `<span class="dk-pk">${esc(t('anPollMine', { l: L[last.v] }))}</span>` : ''}</div>`;
    }
    box.innerHTML = h;
    // for a screen reader: the poll and the timer start, the answers come in, the answer is taken
    if (pl) { if (seen.q !== pl.q) { seen.q = pl.q; seen.n = pl.n; seen.v = pl.v; live(t(mod ? 'anPollStartedLead' : 'anPollAria')); } else if (mod && pl.n !== seen.n) { seen.n = pl.n; live(ans(pl.n)); } else if (!mod && pl.v !== seen.v) { seen.v = pl.v; if (pl.v >= 0) live(t('anPollMine', { l: L[pl.v] })); } } else seen.q = 0;
    if (tm && !tm.done) { if (!seen.tm) { seen.tm = 1; live(t('anTimerStarted', { t: mmss(A.tmLeft()) })); } } else seen.tm = 0;
  }
  if (inRail && rail.scrollHeight > rail.clientHeight + 1) { S.railNo = rk; plate.appendChild(box); box.classList.remove('in-rail'); }
  if (!inRail && S.chipBand !== true) { S.chipBand = true; fitStage(); }
  if (!box.classList.contains('in-rail')) lessonPlace(box, plate);
  const el = $('#lcTime', box); if (el && tm) { const left = A.tmLeft(); const v = tm.done ? '0:00' : mmss(left); if (el.textContent !== v) el.textContent = v; $('#lcTimer', box).setAttribute('aria-label', t('anTimerAria', { t: mmss(left) })); $('#lcTimer', box).classList.toggle('is-low', !tm.done && left <= 10); $('#lcTimer', box).style.setProperty('--left', tm.done ? 0 : Math.min(1, left / tm.d).toFixed(3)); }
}
const POLL_L = { ru: ['А', 'Б', 'В', 'Г'], en: ['A', 'B', 'C', 'D'] }; // (in the language of the leader's page, so that everybody has the same letters)
function anRemoved(who, by) { if (who === S.id) toast({ icon: 'alert', text: t('anRemovedMine'), dwell: 4500 }); void by; }
function anObjNew(from, o) { // a text or a sticker arrived: the presenter's marks log and the "X is drawing" note treat it like a stroke; a reader of the screen hears the words
  anInk(from); const h = o.k === 't' ? o.w * 0.2 : o.w * 0.5; anMark(from, { id: o.id, t: o.k, c: o.c, p: [Math.max(0, o.x - o.w / 2), Math.max(0, o.y - h / 2), Math.min(10000, o.x + o.w / 2), Math.min(10000, o.y + h / 2)] });
  if (o.k === 't') live(`${dispName(from)}: ${o.t.replace(/\n/g, ' ').slice(0, 120)}`);
}
function anPageDone() { clearTimeout(S.pageT); const c = $('#pageChip'); if (c) c.hidden = true; }
// ---- the marks log: for a teacher who shares a whole screen (Glass is on it, or on another monitor) the picture is not there to show where students marked: a map of the lines, and a list of marks with a small crop of the frame
const posWords = (cx, cy) => t('mapPos', { v: t(cy < 0.34 ? 'posT' : cy > 0.66 ? 'posB' : 'posM'), h: t(cx < 0.34 ? 'posL' : cx > 0.66 ? 'posR' : 'posC') });
function markCrop(b) { // a 96x64 (x2) crop of the frame around a mark, with a ring on the mark itself. No recognition of any kind: it is a picture.
  const v = S.shareEl; if (!v?.videoWidth || !v.videoHeight) return null; const W = v.videoWidth, H = v.videoHeight, bx0 = b[0] / 10000 * W, by0 = b[1] / 10000 * H, bx1 = b[2] / 10000 * W, by1 = b[3] / 10000 * H;
  let rh = Math.max((by1 - by0) * 1.6, (bx1 - bx0) * 1.6 / 1.5, H * 0.12), rw = rh * 1.5; rw = Math.min(rw, W); rh = rw / 1.5; if (rh > H) { rh = H; rw = rh * 1.5; }
  const sx = Math.max(0, Math.min(W - rw, (bx0 + bx1) / 2 - rw / 2)), sy = Math.max(0, Math.min(H - rh, (by0 + by1) / 2 - rh / 2));
  const c = document.createElement('canvas'); c.width = 192; c.height = 128; const x = c.getContext('2d'); try { x.drawImage(v, sx, sy, rw, rh, 0, 0, 192, 128); } catch { return null; }
  x.strokeStyle = '#d8403a'; x.lineWidth = 3; x.strokeRect((bx0 - sx) / rw * 192 - 3, (by0 - sy) / rh * 128 - 3, (bx1 - bx0) / rw * 192 + 6, (by1 - by0) / rh * 128 + 6);
  try { return c.toDataURL('image/jpeg', 0.72); } catch { return null; }
}
function anMark(from, st) { // somebody's stroke ended on your share
  if (!S.sharing || !AN?.sess || AN.sess.owner !== S.id || st.t === 'l') return; const p = st.p; if (!p || p.length < 2) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  const now = Date.now(), last = S.marks[0]; let m;
  if (last && last.who === from && now - last.t < 4000) { m = last; m.b = [Math.min(m.b[0], x0), Math.min(m.b[1], y0), Math.max(m.b[2], x1), Math.max(m.b[3], y1)]; m.t = now; } // an underline after a circle by the same hand is one mark
  else { m = { id: st.id, who: from, c: st.c, b: [x0, y0, x1, y1], t: now, img: null }; S.marks.unshift(m); if (S.marks.length > 12) S.marks.pop(); }
  if (now - (S.cropAt || 0) > 500 && S.quality !== 'saver') { S.cropAt = now; m.img = markCrop(m.b); } // (at most two crops a second)
  marksRender(); if (m === S.marks[0] && !last?.seen) { /* the list shows itself */ }
}
function marksReset() { if (!S.marks.length) return; S.marks = []; marksRender(); }
function marksRender() {
  const box = $('#marksLog'); if (!box) return; const show = S.sharing && pvMode() === 'small'; box.hidden = !show; if (!show) return;
  $('#marksT').textContent = t('marksT'); const none = $('#marksNone'); none.textContent = t('marksNone'); none.hidden = S.marks.length > 0; box.setAttribute('aria-label', t('marksMap'));
  const ol = $('#marksList'), sig = S.marks.map((m) => m.id + m.t + (m.img ? 1 : 0)).join(',') + lang; if (ol.dataset.s === sig) return; ol.dataset.s = sig; ol.textContent = '';
  for (const m of S.marks) {
    const li = document.createElement('li'), b = document.createElement('button'), cx = (m.b[0] + m.b[2]) / 20000, cy = (m.b[1] + m.b[3]) / 20000, who = dispName(m.who), pw = posWords(cx, cy);
    b.type = 'button'; b.className = 'mkr'; b.style.setProperty('--c', m.c); b.setAttribute('aria-label', `${who}, ${pw}`);
    b.innerHTML = `<span class="mkr-img">${m.img ? '<img alt="" width="96" height="64">' : '<svg class="mkr-none" viewBox="0 0 40 20" aria-hidden="true"><path d="M4 13C9 3 14 4 17 10s8 6 19-4"/></svg>'}</span><span class="mkr-t"><b class="mkr-who"></b><span class="mkr-pos"></span></span><span class="mkr-g" aria-hidden="true"><i style="left:${(cx * 100).toFixed(0)}%;top:${(cy * 100).toFixed(0)}%"></i></span>`;
    if (m.img) $('img', b).src = m.img; $('.mkr-who', b).textContent = who; $('.mkr-pos', b).textContent = pw.trim();
    b.onclick = () => AN?.flash(m.b, m.c); li.appendChild(b); ol.appendChild(li);
  }
}
function anWarn(k) { if (k === 'late') return toast({ kind: 'err', icon: 'alert', text: t('anRestoreFail'), dwell: 4500 }); if (k === 'full') return toast({ kind: 'err', icon: 'alert', text: t('pgInkFull'), dwell: 6000 }); if (k === 'objs') return toast({ kind: 'err', icon: 'alert', text: t('anObjFull'), dwell: 6000 }); toast({ icon: 'alert', text: t('anQuota'), dwell: 6000 }); }
function anNoNet() { const now = performance.now(); if (now - (S.nnAt ?? -1e9) < 4000) return; S.nnAt = now; toast({ kind: 'err', icon: 'alert', text: t('anNoNet'), dwell: 4500 }); } // (a switch, a timer, a poll, a turn of the page: these are not kept for later)
function anEvicted() { const now = Date.now(); if (now - (S.evAt || 0) < 30000) return; S.evAt = now; toast({ icon: 'alert', text: t('anEvicted'), dwell: 5000 }); }
function annotCaps(on) { // the kill switch (server flag): off = no drawing, no board row, the engine is not even fetched; on again = the row is back
  if (S.annotOn === on) return; S.annotOn = on; if (!on) { AN?.setDrawing(false); AN?.onMsg({ type: 'an', a: 'off' }); } anRow(); if (!$('#call').hidden) layout();
}
function anLoad() {
  if (!S.annotOn) return Promise.resolve(null);
  return anP ||= part('/annot.js?v=12').then((m) => {
    AN = m.createAnnot({ others: () => peers.size, byOther: () => toast({ icon: 'alert', text: t('anUndoOther'), dwell: 3500 }), placeShown: (who) => { if (!pile.some((p) => p.o.place)) toast({ icon: 'eye', text: t('anSeeGot', { name: dispName(who) || '…' }), dwell: 3500, place: true }); }, send: (msg) => wsSend(msg), me: () => ({ id: S.id, n: S.seatN || 0, c: S.seatC }), noNet: anNoNet, nameOf: dispName, hostId: () => S.hostId, isHost: iLead, t, session: anSession, afterDone: () => layout(), remoteInk: anInk, pageChanged: anPage, markDone: anMark, wiped: marksReset, changed: () => { if (AN?.drawing || !AN?.sess) anHintDrop(); if (deskMode) deskSync(); if (AN?.sess?.kind === 'board') bookSync(); }, live: (x) => live(x), chime: anChime, lesson: anLesson, removed: anRemoved, objNew: anObjNew, cleared: anCleared, warn: anWarn, words: wordsMsg, evicted: anEvicted, signal: (to, data) => wsSend({ type: 'signal', to, data }), relay: (to, x) => wsSend({ type: 'pg', to, x }), newPc, freshIce, pagePeers: () => [...peers.values()].filter((p) => p.v >= 6 && !p.away && !p.gone).map((p) => p.id).concat(S.pgSrc ? ['~'] : []), allHere: (h) => { if (!S.pgSrc) return; S.pgSrc = false; wsSend({ type: 'pg', to: '~', x: { t: 'ok', h } }); }, /* ('~': the device this call was on before, see onMoved) */ relayOnly: () => !!window.__pgRelay, lang: () => lang, book: bookSync, pageShown: () => { layout(); bookSync(); }, pageDeleted: (id) => BK?.deleted(id), pageFail: (w) => BK?.fail(w), stroke: (on) => { if (AN?.sess?.kind === 'board') bookSync(); if (on && S.deskTight) { clearTimeout(idleTimer); setIdle(true); } } }); // (a pen that touches the picture sends the dock away when the picture fills the window)
    for (const q of anQ.splice(0)) AN.onMsg(q); layout(); return AN;
  }).catch((e) => { console.warn('annot', e); anP = null; staleProbe('/annot.js?v=12'); return null; }); // (the usual reason: this page is an older build and the server will not give it the new module)
}
// The drawing session of a share whose owner has not shown a screen yet waits here (see shReal): a page that only CLAIMS to share does not turn anybody's call into a lesson.
const anHold = [];
function anHeld(m) {
  if (m.a === 'sess') { if (anHold.length && anHold[0].s === m.s && !m.snap && !AN?.sess) { Object.assign(anHold[0], m); return true; } anHold.length = 0; if (m.kind === 'share' && m.owner !== S.id && !AN?.sess && !shReal(peers.get(m.owner))) { anHold.push(m); return true; } return false; }
  if (m.a === 'off') { anHold.length = 0; return false; }
  if (anHold.length) { if (anHold.push(m) > 3000) anHold.splice(1, 1); return true; } return false;
}
function anRelease() { if (!anHold.length || !shReal(peers.get(anHold[0].owner))) return; for (const m of anHold.splice(0)) onAn(m); }
function onAn(m) { if (!S.annotOn) return; if (anHeld(m)) return; if (AN) return AN.onMsg(m); if (m.a === 'sess' || anQ.length) { if (anQ.push(m) > 5000) anQ.shift(); anLoad(); } }
// ---- the words of a lesson and the cards (words.js, words.css): loaded with the first word, or when somebody opens them. Outside a lesson only their own copy ("Мои слова") is left, reached from the ended screen and the home page while there is something in it
let WD = null, wdP = null; const wdQ = [], hasWords = () => { try { const a = JSON.parse(localStorage.getItem('gc-words') || '[]'); return Array.isArray(a) && a.length > 0; } catch { return false; } };
function wordsMsg(m) { if (WD) return WD.onMsg(m); if (m.a === 'wl' && !m.l?.length && !wdQ.length) return; wdQ.push(m); wordsLoad(); } // (an empty list: nobody uses words here, nothing is loaded)
function wordsLoad() {
  if (WD) return Promise.resolve(WD); const css = () => new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/words.css?v=1'; l.onload = l.onerror = ok; document.head.appendChild(l); });
  return wdP ||= Promise.all([part('/words.js?v=1'), css()]).then(([m]) => { addStrings(m.STR); OVER.words = '#words';
    WD = m.createWords({ $, t, esc, svg, toast, dismiss, live, ask, touch: isTouch, sess: () => (S.live ? AN?.sess : null), lead: iLead, room: () => S.room || '', send: (o) => !!AN?.sess && wsSend({ type: 'an', s: AN.sess.s, ...o }), students: () => [...peers.values()].filter((p) => !p.gone && p.id !== S.id && p.id !== S.hostId && !p.state?.sm).map((p) => p.id), /* (the simple view has no cards: nobody waits for it) */ simple: () => !!S.simple, spoke: () => { S.spokeAt = Date.now(); },
      busy: () => !!open || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || ''), texts: () => [...(AN?.objs?.values() || [])].filter((o) => o.k === 't').map((o) => o.t), isOpen: () => open?.name === 'words', show: (tr, k) => { if (open?.name !== 'words') openOverlay('words', tr, k); }, changed: wordsLinks, menu: wordsMenu, file: (b, n) => { S.lastCsv = b; saveOut(b, n); } });
    for (const q of wdQ.splice(0)) WD.onMsg(q); wordsMenu(); return WD;
  }).catch((e) => { console.warn('words', e); wdP = null; staleProbe('/words.js?v=1'); return null; });
}
async function wordsOpen(tr, k) { const was = S.live, m = await wordsLoad(); if (was && !S.live) return; /* (it came after the call was over) */ if (m) m.open(false, tr, k); else noLoad(); }
// ---- the group photo (photo.js) and the games (games.js): each is loaded with its first message or by the row in More, never before; an ordinary call with neither carries only these lines
const cssLoad = (href) => new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = ok; document.head.appendChild(l); });
let GP = null, gpP = null, GM = null, gmP = null; const gpQ = [], gmQ = [];
const playName = (id) => (id === S.id ? S.name : dispName(id) || peers.get(id)?.name || '…'), lessonNow = () => !!AN?.sess || S.sharing || [...peers.values()].some((p) => p.state?.sharing), gameOn = () => !!GM?.on() && peers.size > 0;
Mv.quietWhen(() => !S.sounds);
const playTone = (f, d, len, v) => { if (!S.sounds) return; try { const ctx = ensureAudioCtx(), t0 = ctx.currentTime + 0.02 + d, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + len + 0.05); } catch {} };
function photoMsg(m) { if (GP) return GP.onMsg(m); if (m.a === 'off' && m.snap) return; m.t0 = performance.now(); gpQ.push(m); photoLoad(); }
function photoLoad() {
  return GP ? Promise.resolve(GP) : (gpP ||= Promise.all([part('/photo.js?v=1'), cssLoad('/photo.css?v=1')]).then(([m]) => { addStrings(m.STR);
    GP = m.createPhoto({ t, esc, svg, live, toast, send: (o) => wsSend({ type: 'gp', ...o }), me: () => S.id, tile: (id) => tiles.get(id === S.id ? 'self' : id), name: playName, initial, hue: (id) => getComputedStyle(document.documentElement).getPropertyValue('--p-' + hueOf(id)).trim() || '#c79a72', mirror: () => S.facing === 'user', tone: playTone, still: () => RM.matches, ios: IS_IOS, stamp: stampName, save: saveOut, backlog: () => S.ws?.bufferedAmount || 0, before: () => { closeOverlay(true, true); wakeUI(); } });
    for (const q of gpQ.splice(0)) GP.onMsg(playQ(q)); return GP; }).catch((e) => { console.warn('photo', e); gpP = null; gpQ.length = 0; staleProbe('/photo.js?v=1'); return null; }));
}
function gameMsg(m) { if (GM) return GM.onMsg(m); if (m.a === 'off') { gmQ.length = 0; return; } m.t0 = performance.now(); gmQ.push(m); gamesLoad(); }
const playQ = (q) => { if (q.rem) q.rem = Math.max(1, q.rem - (performance.now() - q.t0)); return q; }; // (a message that waited for its module: the time left has run on)
function gamesLoad() {
  return GM ? Promise.resolve(GM) : (gmP ||= Promise.all([part('/games.js?v=1'), cssLoad('/games.css?v=1')]).then(([m]) => { addStrings(m.STR); OVER.games = '#games';
    GM = m.createGames({ t, esc, svg, live, toast, send: (o) => { if (o.a !== 'open' || !filmOn()) return wsSend({ type: 'gm', ...o }); if (!FM.F.s?.me) toast({ icon: 'alert', text: t('gmNoFilm'), dwell: 4500 }); else ask('fmOverT', 'fmOverP', 'fmOverY', 'fmOverN', () => wsSend({ type: 'gm', ...o, over: true })); return true; }, me: () => S.id, name: playName, simple: () => !!S.simple, lang: () => lang, chime: () => playTone(784, 0, 0.6, 0.05), lesson: lessonNow, layout: () => { S.pin = null; if (RM.matches) layout(); else flip(flowEls(), layout); wakeUI(); }, opened: () => { if (open?.name === 'more') closeOverlay(); }, close: () => { if (open?.name === 'games') closeOverlay(); }, isOpen: () => open?.name === 'games', menu: playMenu });
    for (const q of gmQ.splice(0)) GM.onMsg(playQ(q)); return GM; }).catch((e) => { console.warn('games', e); gmP = null; gmQ.length = 0; staleProbe('/games.js?v=1'); return null; }));
}
// ---- "Смотрим вместе" (film.js): loaded by its row in More or when somebody in the call offers a film; nothing of the other site is loaded before this person has agreed
let FM = null, fmP = null; const fmQ = [], filmOn = () => !!FM?.any(), stageCard = () => (FM?.on() ? FM : GM?.on() ? GM : null); // (a film or a game: the server lets only one of them be there)
function filmMsg(m) { if (FM) return FM.onMsg(m); if (m.a === 'c') return; if (m.a === 'off') { fmQ.length = 0; return; } if (m.a === 'st' && fmQ.length) fmQ.length = 0; fmQ.push(m); filmLoad(); }
function filmLoad() {
  return FM ? Promise.resolve(FM) : (fmP ||= Promise.all([part('/film.js?v=1'), cssLoad('/film.css?v=1')]).then(([m]) => { addStrings(m.STR); OVER.film = '#film';
    FM = m.createFilm({ t, esc, svg, live, toast, send: (o) => wsSend({ type: 'wt', ...o }), me: () => S.id, name: playName, lang: () => lang, host: niceHost, ios: IS_IOS, simple: () => !!S.simple, studio: () => S.studio, sink: () => S.devices.spk, lesson: lessonNow, talking: () => { for (const x of tiles.values()) if (!x.isSelf && x.speaking) return true; return false; }, store: (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } },
      layout: () => { S.pin = null; if (RM.matches) layout(); else flip(flowEls(), layout); applyQuality(); wakeUI(); }, opened: () => { if (open?.name === 'more' || open?.name === 'games') closeOverlay(); }, close: () => { if (open?.name === 'film') closeOverlay(); }, isOpen: () => open?.name === 'film', tab: $('#bShare').hidden ? null : () => { closeOverlay(true); shareFilm(); }, panel: () => filmOpen(false), menu: playMenu, game: (run) => (!(gameOn() || GM?.G.s) ? run(false) : GM.G.s?.me ? ask('gmOverT', 'gmFilmP', 'gmOverY', 'gmOverN', () => run(true)) : toast({ icon: 'alert', text: t('gmNoBusy'), dwell: 4500 })) }); // (somebody else's game is theirs to end: no question that cannot be kept)
    for (const q of fmQ.splice(0)) FM.onMsg(q); return FM; }).catch((e) => { console.warn('film', e); fmP = null; fmQ.length = 0; staleProbe('/film.js?v=1'); return null; }));
}
async function filmOpen(byKey) { closeOverlay(true, true); const f = await filmLoad(); if (!S.live) return; if (!f) return noLoad(); f.prepare(); openOverlay('film', $('#bMore'), byKey); if (byKey || !isTouch()) setTimeout(() => $('#fmpIn')?.focus({ preventScroll: true }), 80); }
function playGone() { // back in a room that knows nothing of us (the server was started anew, or we were away for too long): a game, a film or a photo it no longer keeps would stand there for ever. What is still there comes again with the next message
  const was = GM?.on() ? 'gmLost' : filmOn() ? 'fmLost' : ''; gpQ.length = gmQ.length = fmQ.length = 0; for (const p of [GM, GP, FM]) p?.onMsg({ a: 'off', snap: 1 });
  if (was) setTimeout(() => { if (S.live && !GM?.on() && !filmOn()) toast({ icon: 'alert', text: t(was), dwell: 6000 }); }, 1500);
}
const filmFace = (p) => !!FM?.watching(p.id); // both of us watch: each is a small picture beside the film, and the film needs the line
function playMenu() { $('#mPip').hidden = !peers.size || !pipMode(); // two rows of More: "Игры" (there is somebody to play with, no lesson is on) and one row for pictures: the photo of everybody, or, alone and in a lesson, the picture of one tile as before (that one is always on the tile itself too)
  const l = lessonNow(), many = peers.size > 0 && S.playOn && !S.simple; $('#mGames').hidden = !many || l; $('#mFilm').hidden = !(peers.size > 0 && S.filmOk && !S.simple) || l; $('#mFilmV').textContent = FM?.kind() || ''; $('#mGamesV').textContent = GM?.G.s ? GM.kind() : ''; const g = many && !l; $('#mSnap').dataset.k = g ? 'all' : ''; $('#mSnap .row-l').textContent = t(g ? 'gpRow' : 'snap');
}
const gameAsk = (run, board) => (filmOn() ? ask('fmOverT', board ? 'fmOverP' : 'fmOverS', 'fmOverY', 'fmOverN', run) : gameOn() ? ask('gmOverT', board ? 'gmOverP' : 'gmOverS', 'gmOverY', 'gmOverN', run) : run()); // a share or a board never ends a game or a film silently
function wordsMenu() { // the row in the lesson menu: the leader always has it, a student once there are words. A phone that watches a share has no lesson menu: there it is a row of More, only while the lesson runs
  const on = !!AN?.sess && !S.simple, n = WD?.n() || 0, may = on && (iLead() || n > 0), v = n ? String(n) : ''; $('#dmWords').hidden = !may; $('#dmWordsV').textContent = v; $('#mWords').hidden = !may || !!deskMode; $('#mWordsV').textContent = v;
}
function wordsLinks() { const h = hasWords(); $('#endedWords').hidden = !h; $('#homeWords').hidden = !h; }
$('#mGames').onclick = async (e) => { const k = e.detail === 0; closeOverlay(true, true); const g = await gamesLoad(); if (!S.live) return; if (!g) return noLoad(); g.prepare(); openOverlay('games', $('#bMore'), k); };
$('#mFilm').onclick = (e) => filmOpen(e.detail === 0);
$('#dmWords').onclick = (e) => { const k = e.detail === 0; closeOverlay(true, true); wordsOpen($('#deskChip'), k); }; $('#mWords').onclick = (e) => { const k = e.detail === 0; closeOverlay(true, true); wordsOpen($('#bMore'), k); };
$('#endedWords').onclick = (e) => wordsOpen($('#endedWords'), e.detail === 0); $('#homeWords').onclick = (e) => wordsOpen($('#homeWords'), e.detail === 0);
// ---- the notebook: pages of the board and files opened on it (annot-book.js, annot-book.css with a board; annot-pdf.js and pdf.js only when a file has been chosen)
let BK = null, bkP = null; const pgBusy = { on: false };
function bookLoad() {
  if (BK || bkP) return; const css = new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/annot-book.css?v=1'; l.onload = l.onerror = ok; document.head.appendChild(l); });
  bkP = Promise.all([part('/annot-book.js?v=1'), css]).then(([m]) => { addStrings(m.STR); OVER.pages = '#pagesPop'; BK = m.createBook({ A: AN, $, t, esc, svg, toast, live, openOverlay: (n, tr, k) => { BK.prepare(); openOverlay(n, tr, k); }, closeOverlay, isOpen: (n) => open?.name === n, file: boardFile, saveAll: saveBook, ask, desk: () => deskMode, presenter: () => S.sharing, saving: () => !!S.bookSaving }); bookSync(); layout(); })
    .catch((e) => { console.warn('book', e); bkP = null; staleProbe('/annot-book.js?v=1'); });
}
let bookRaf = 0; function bookSync() { if (AN?.sess?.kind === 'board') bookLoad(); if (BK && !bookRaf) bookRaf = setTimeout(() => { bookRaf = 0; BK.sync(); }, 30); }
const boardClose = () => (BK ? BK.askClose() : AN?.closeBoard()); // (a notebook asks first: all its pages go)
function boardFile() { // the picker opens inside the tap; everything heavy is loaded when a file has been chosen
  if (pgBusy.on) return toast({ icon: 'file', text: t('imBusy'), dwell: 3000 }); const i = document.createElement('input'); i.type = 'file'; i.id = 'fBoard'; i.accept = 'application/pdf,.pdf,image/*'; i.multiple = true; i.hidden = true; document.body.appendChild(i); $$('#fBoard').forEach((x) => x !== i && x.remove());
  i.onchange = () => { const f = [...i.files]; i.remove(); if (f.length) openOnBoard(f); }; i.click();
}
function openOnBoard(files) { return part('/annot-pdf.js?v=1').then((m) => m.openFiles(files, { A: AN, t, esc, toast, live, dismiss, again: boardFile, apple: IS_IOS || /Mac/.test(navigator.platform || ''), fail: (w) => BK?.fail(w), set busy(v) { pgBusy.on = v; } })).catch((e) => { console.warn('pdf', e); noLoad('imNoEngine', 5000); staleProbe('/annot-pdf.js?v=1'); }); }
async function saveBook() { // all pages in one PDF. On a phone the share sheet needs a tap of its own, so the finished file waits for it
  if (!AN?.sess || S.bookSaving) return; S.bookSaving = true; let b = null; try { b = await (await part('/annot-pdf.js?v=1')).savePdf({ A: AN, t, toast, dismiss }); } catch (e) { console.warn('save', e); toast({ kind: 'err', icon: 'alert', text: t('saveFail'), dwell: 5000 }); } S.bookSaving = false; if (!b) return;
  const name = `glass-board-${stampName()}.pdf`; S.lastPdf = { name, size: b.size, blob: b }; if (IS_MOBILE || isTouch()) handOut('svReady', b, name); else saveOut(b, name);
}
const handOut = (k, b, name) => toast({ icon: 'save', text: t(k), sticky: true, keep: true, file: true, actions: [{ label: t('actSave'), primary: true, run: async () => { if ((await saveOut(b, name)) === 'kept') handOut(k, b, name); } }, { label: t('close') }] }); // (a share sheet that was closed without a choice: the file is still here)
function anSession(sess, was) {
  if (!sess) WD?.onMsg({ a: 'off' });
  if (!sess) { anHintDrop(); if (S.clearToast) { dismiss(S.clearToast); S.clearToast = null; } } // (with the board gone there is nothing left to bring back)
  const po = Date.now() - (S.prevOwnerAt || 0) < 20000 ? S.prevOwner : ''; if (sess) { S.prevOwner = sess.owner; S.prevOwnerAt = Date.now(); }
  if (sess && was && sess.s === was.s) { const m1 = !!sess.mu?.includes(S.id), m0 = !!was.mu?.includes(S.id); if (m1 !== m0) { const txt = t(m1 ? 'anMutedOn' : 'anUnmutedOn'); live(txt); toast({ icon: 'share', text: txt, dwell: 4000 }); } }
  if (sess && (!was || was.s !== sess.s)) {
    const own = sess.owner === S.id, who = peers.get(sess.owner)?.name || '';
    if (sess.kind === 'board') { if (own) AN.setDrawing(true); else toast({ icon: 'share', text: t('boardOpened', { name: who }), dwell: 3500 }); }
    else if (!own && oldHost(sess.owner)) toast({ icon: 'alert', text: t('anOldHost'), dwell: 5000 });
    const prev = was?.owner || po; // the lesson changed hands (the presenter stopped and a viewer's own share took over, or one started over another): everybody is told, never silently
    if (sess.kind === 'share' && prev && prev !== sess.owner) { if (was && prev === S.id && !own) tellLost(sess.owner, who, was.kind === 'board'); else { const msg = own ? t('sessTakenMe') : t('sessTaken', { name: who }); live(msg); toast({ icon: 'share', text: msg, dwell: 5000 }); } }
    else if (sess.kind === 'share') anHint(sess);
  } else if (sess && was && was.allow !== sess.allow) { const txt = t(sess.allow ? 'anPermOn' : 'anPermOff'); live(txt); if (!AN.isMod()) toast({ icon: 'share', text: txt, dwell: 3500 }); } // everybody hears the state of the room; the one who holds the switch sees it on the switch
  else if (!sess && was?.kind === 'board' && !(performance.now() - (AN.shutAt ?? -1e9) < 4000)) { live(t('boardEnded')); toast({ icon: 'share', text: t('boardEnded'), dwell: 3000 }); } // (whoever closed it knows)
  layout(); bookSync(); // (layout puts the drawing layers where they belong, see anSurfaces)
  if (sess && open?.name === 'desk') { const f = document.activeElement, mu = f?.dataset?.mu, m = f?.dataset?.m; lessonMenuSync(); if ((mu || m) && !f.isConnected) $(mu ? `#dmPeopleList [data-mu="${CSS.escape(mu)}"]` : `#dmBook [data-m="${m}"]`)?.focus({ preventScroll: true }); } // (the switches of the open menu say what is true now, however slow the line is)
}
function anHint(sess) { // once per browser: a share has started and drawing is allowed. Calm, one line, one key; never again.
  if (S.simple || (S.filmShare && S.sharing) || !AN?.canDraw() || localStorage.getItem('gc-anhint')) return; /* (a film: its own word about the sound stands there) */ try { localStorage.setItem('gc-anhint', '1'); } catch {}
  const show = () => { S.hintToast = toast({ icon: 'share', text: t(isTouch() ? 'anHintTouch' : 'anHint'), dwell: 7000, actions: [{ label: t('anDraw'), primary: true, run: () => { AN?.setDrawing(true); } }] }); };
  const later = (n = 0) => { if ((pile.includes(S.shHintT) || pile.includes(S.stopAsk)) && n < 25) return setTimeout(() => later(n + 1), 400); AN?.canDraw() && AN.sess?.s === sess.s && show(); }; // (the choose-a-window hint or the question whether to stop is on screen: this one waits until it is gone, it never lies over their keys)
  if ((S.hostNoteUntil || 0) > Date.now()) afterHostNote(() => later()); else later(); // (behind the host note, never on top of it)
}
function anHintDrop() { if (S.hintToast) { dismiss(S.hintToast, true); S.hintToast = null; } } // drawing has begun, or the picture is gone: the hint (and its Draw key) has nothing left to offer
function titleFlash(from) { // the presenter looks at her document, Glass is in another tab or window: the tab title says somebody is drawing (until she comes back)
  if (S.flashT) { S.flashName = dispName(from); return; } S.flashName = dispName(from); const base = document.title; let on = false, last = ''; const put = (x) => { last = document.title = x; };
  const stop = () => { clearInterval(S.flashT); S.flashT = 0; if (document.title === last) document.title = base; /* (the page may have a title of its own by now: the call is over) */ document.removeEventListener('visibilitychange', back); removeEventListener('focus', back); };
  const back = () => { if (!document.hidden && document.hasFocus()) stop(); };
  document.addEventListener('visibilitychange', back); addEventListener('focus', back); const t0 = Date.now();
  S.flashT = setInterval(() => { if (Date.now() - t0 > 180000 || !S.sharing || document.title !== last) return stop(); on = !on; put(on ? t('inkTitle', { name: S.flashName }) : base); }, 1000);
  put(t('inkTitle', { name: S.flashName })); on = true;
}
function anInk(from) { // someone draws on your share: a note over the picture; while the preview is hidden: say so once
  inkNote(from); if (S.sharing && (document.hidden || !document.hasFocus())) titleFlash(from);
  if (!S.sharing || pvMode() !== 'off' || S.pvNag) return; S.pvNag = true;
  toast({ icon: 'share', text: t('pvNag', { name: dispName(from) }), dwell: 6000, actions: [{ label: t('pvShow'), run: () => { S.pvOff = false; layout(); } }] });
}
function anSurfacesLegacy() { // which pictures carry the drawing layer right now: the share tile (viewer), the preview (presenter), the board
  if (!AN) return; const sess = AN.sess, want = new Set(), add = (box, o) => { want.add(box); AN.attach({ box, ...o }); };
  if (sess?.kind === 'share') {
    if (S.sharing) { if (sess.owner === S.id && pvMode() !== 'off') { const st = $('#pvStage'); if (st) add(st, { video: $('video', st), host: $('#presentCard'), fabHost: $('.present-actions'), kind: 'preview' }); } }
    else { const tl = screens.get(sess.owner) || tiles.get(sess.owner); if (tl && !tl.isSelf && tl.el.classList.contains('share')) add($('.tile-media', tl.el), { video: tl.video, host: tl.el, kind: 'share' }); }
  } else if (sess?.kind === 'board') { const sh = $('#boardSheet'); if (sh) add(sh, { host: $('#boardCard'), fabHost: $('.bd-head'), paper: '#fff3e0', kind: 'board' }); }
  for (const sf of [...AN.surfaces]) if (!want.has(sf.box) || !sf.box.isConnected) AN.detach(sf);
  if (AN.drawing && !AN.surfaces.size) AN.setDrawing(false);
  AN.setNote(sess?.kind === 'share' && oldHost(sess.owner) ? t('anOldHost') : '');
}
function anPermLegacy() { // the presenter's (or the board opener's) switch: "Everyone can draw"
  const host = AN?.sess && AN.isMod() ? (S.sharing ? $('.present-actions') : $('.bd-head')) : null; let b = $('#anPerm');
  if (b && b.parentElement !== host) { b.remove(); b = null; } if (!host) return;
  if (!b) { b = document.createElement('button'); b.id = 'anPerm'; b.type = 'button'; b.className = 'btn ghost an-perm'; b.setAttribute('role', 'switch'); b.innerHTML = '<span></span><span class="switch" aria-hidden="true"></span>'; b.onclick = () => AN.setAllow(!AN.sess.allow); host.insertBefore(b, host.querySelector('#pvToggle') || host.querySelector('#boardClose')); }
  b.firstChild.textContent = t(AN.sess.allow ? 'anPerm' : 'anPermMe'); b.setAttribute('aria-label', t('anPerm')); b.setAttribute('aria-checked', String(!!AN.sess.allow));
}
function boardCardLegacy() {
  let c = $('#boardCard'); const sess = AN?.sess, on = sess?.kind === 'board' && !S.sharing;
  if (!on) { c?.remove(); return null; }
  if (!c) {
    c = document.createElement('div'); c.className = 'present boardcard lead'; c.id = 'boardCard';
    c.innerHTML = `<div class="bd-head"><h2>${esc(t('boardTitle'))}</h2><span class="sub" id="boardSub"></span><button class="btn ghost" type="button" id="boardClose">${esc(t('boardClose'))}</button></div><div class="bd-sheet" id="boardSheet"></div><p class="bd-hint" id="bdHint">${esc(t('boardEmpty'))}</p>`;
    grid().prepend(c); c.querySelector('#boardClose').onclick = () => boardClose();
    if (!RM.matches) c.animate([{ opacity: 0, scale: '.97' }, { opacity: 1, scale: '1' }], Mv.spring('sheet'));
  }
  const own = AN.canClose(); $('#boardClose').hidden = !own; $('#boardClose').textContent = t('boardClose'); c.querySelector('h2').textContent = t('boardTitle');
  $('#boardSub').textContent = (own ? '' : t('boardBy', { name: peers.get(sess.owner)?.name || '' }) + ' · ') + t(sess.allow ? 'boardSub1' : 'boardSub0'); return c;
}
function anRow() { wordsMenu(); playMenu(); // the "Whiteboard" row of More: not while a screen is shared, and only its opener closes it
  const r = $('#mBoard'); if (!r) return; const sharing = S.sharing || [...peers.values()].some(shReal), b = AN?.sess?.kind === 'board', own = b && AN.canClose();
  const may = iLead() || S.roomInfo.boardOpen !== false; // the host opens a board; everybody else only when the host has allowed it
  r.hidden = !S.annotOn || sharing || (b && !own) || (!b && !may); $('.row-l', r).textContent = t(own ? 'boardCloseRow' : 'boardOpen');
}
function layout() {
  const g = grid(); if (!g) return;
  const all = [...tiles.values()]; const remotes = all.filter((x) => !x.isSelf); const self = tiles.get('self');
  const top = AN?.sess?.kind === 'share' ? AN.sess.owner : null, shown = remotes.filter((x) => shReal(peers.get(x.id))), sharer = shown.find((x) => x.id === top) || shown.sort((a, b) => (peers.get(b.id).shAt || 0) - (peers.get(a.id).shAt || 0))[0], scr = sharer && screens.get(sharer.id), shows = [...screens.values()]; // scr: their screen has a tile of its own, and that is the lead; the face stays in the strip
  let lay, main = null;
  if (S.sharing) lay = 'present';
  else if (sharer) { lay = 'lead'; main = scr || sharer; }
  else if (AN?.sess?.kind === 'board') lay = 'present'; // a whiteboard is the lead, the people stay in the strip // viewers get the share as the lead tile, whole, in 1:1 and in groups
  else if (FM?.on()) lay = 'play'; // a film goes on also while the others drop out for a moment (public/film.js)
  else if (!remotes.length) lay = 'alone';
  else if (GM?.on()) lay = 'play'; // a game: its card is the lead, everybody's picture beside it (public/games.js places both)
  else if (remotes.length === 1 && self) { lay = 'solo'; main = S.pin === 'self' ? self : remotes[0]; } // swapped: you are the big picture and the friend is the thumbnail
  else { main = tiles.get(S.pin) || (S.view === 'speaker' ? tiles.get(S.activeId) || remotes[0] : null); lay = main ? 'lead' : 'grid'; }
  if (S.pin && main?.id !== S.pin) S.pin = null;
  deskMode = deskModeFor(g, lay, sharer); presentCard(); boardCard(); if (deskMode) { deskFrame(g); deskPlace(main); } else { for (const a of ['data-desk', 'data-rail', 'data-tall', 'data-tight', 'data-faces']) g.removeAttribute(a); $('#call').removeAttribute('data-desk'); deskOff(); }
  const sv = S.pin === 'self' && !sharer && (lay === 'solo' || lay === 'lead'); // you are looking at yourself
  const every = [...all, ...shows]; // (screens take part in the layout like tiles, but are no people)
  for (const x of every) {
    const el = x.el, pip = lay === 'alone' ? x.isSelf : lay === 'solo' && x !== main, isMain = lay === 'solo' && x === main;
    el.setAttribute('role', pip ? 'button' : 'group');
    if (x.isSelf) { if (el.classList.contains('selfview') !== sv) { el.classList.toggle('selfview', sv); setTileName(x, x.name); } $$('.selfback', el).forEach((b) => { b.hidden = !sv; b.setAttribute('aria-label', t('selfBackAria')); b.querySelector('span').textContent = t('selfBack'); }); }
    if (!pip && el.classList.contains('pip')) { cancelAnimationFrame(pipState.raf); el.classList.remove('dragging'); el.style.transform = ''; delete g.dataset.pip; } // (also in the middle of a throw)
    el.classList.toggle('pip', pip); el.classList.toggle('lead', x === main && lay === 'lead'); el.style.gridColumn = el.style.gridRow = '';
    if (el.classList.contains('main') !== isMain) mainParts(x, isMain);
    el.tabIndex = pip || lay === 'grid' || (lay === 'lead' && !sharer) ? 0 : -1;
    setState(x, 'pinned', S.pin === x.id && lay === 'lead' && !sharer);
    applyFit(x);
    tileAria(x);
  }
  if (Mv.holding() && S.entered) requestAnimationFrame(() => { const m = mainTile(); if (S.lastLay === 'solo' && m && !m.isSelf) { if (m.opened) Mv.drop(true); else Mv.holdIn(m.el); } else if (S.lastLay !== 'alone' || !callNames[S.room]) Mv.drop(true); });
  if (!Mv.holding() && lay === 'solo' && S.lastLay === 'alone' && main && !main.isSelf && S.entered && !RM.matches) comeIn(main); // someone arrives: the picture settles in
  S.lastLay = lay; g.dataset.layout = lay; g.dataset.selfview = sv ? '1' : ''; zoomUI(); g.classList.toggle('has-share', !!sharer);
  document.body.dataset.scene = S.sharing ? 'sharing' : sharer ? 'watching' : lay === 'alone' ? 'alone' : lay === 'solo' ? 'call' : 'group';
  const cs = getComputedStyle(g); const w = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); const h = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), gap = parseFloat(cs.columnGap) || 8;
  g.classList.toggle('portrait', w < h); { const c = lay === 'play' ? stageCard() : null; if (c !== GM) GM?.off(); if (c !== FM) FM?.off(); }
  const flow = every.filter((x) => !x.el.classList.contains('pip') && !x.el.classList.contains('leaving')); const n = Math.max(1, flow.length);
  if (lay === 'grid') {
    const worth = seenIn(flow.map((x) => picShape(x) || (w < h ? 0.75 : 1.6))); let best = 1, bestA = 0;
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), a = worth((w - gap * (c - 1)) / c, (h - gap * (r - 1)) / r); if (a > bestA * 1.02) { bestA = a; best = c; } }
    const rowsN = Math.ceil(n / best); g.style.gridTemplateRows = `repeat(${rowsN},minmax(0,1fr))`;
    if (n % best === 0 || best === 1) g.style.gridTemplateColumns = `repeat(${best},minmax(0,1fr))`;
    else { // half-width columns let the last, shorter row sit centred instead of leaving a hole
      g.style.gridTemplateColumns = `repeat(${best * 2},minmax(0,1fr))`;
      flow.forEach((x, i) => { const row = Math.floor(i / best), inRow = row === rowsN - 1 ? n - row * best : best; x.el.style.gridRow = String(row + 1); x.el.style.gridColumn = `${1 + (best - inRow) + 2 * (i % best)} / span 2`; });
    }
  } else if (lay === 'play') { const shapes = flow.map((x) => picShape(x) || 1.2); stageCard().place({ g, w, h, tiles: flow.map((x) => x.el), worth: seenIn(shapes), tall: midShape(shapes) < 0.8 }); }
  else if (deskMode) { g.style.gridTemplateColumns = g.style.gridTemplateRows = '';
  } else if (lay === 'lead' || lay === 'present') { // the lead takes the left, the strip fills the height; in portrait the strip is a row under the lead
    const k = lay === 'present' ? flow.length : flow.length - 1;
    g.style.gridTemplateColumns = g.style.gridTemplateRows = ''; const up = w < h, two = k > 1 && (up ? (w - gap * (k - 1)) / k < 64 : !sharer && (h - gap * (k - 1)) / k < 80), row = up ? (two ? Math.ceil(k / 2) : Math.max(1, k)) : two ? 2 : 1, rows = Math.ceil(Math.max(1, k) / row);
    g.toggleAttribute('data-two', two); { const f = flow.filter((x) => lay === 'present' || x !== main).map((x) => picShape(x) || 1.2), low = midShape(f) < 0.8; g.toggleAttribute('data-talls', low && !sharer); g.toggleAttribute('data-slim', !low && !sharer && !!main && (picShape(main) || 9) < 0.8); } /* (upright pictures in the strip: higher windows. An upright lead leaves room: a wider strip) */ g.style.setProperty('--k', rows); g.style.setProperty('--kc', row);
    if (up || two) flow.filter((x) => lay === 'present' || x !== main).forEach((x, i) => { const at = Math.floor(i / row), last = at === rows - 1 ? k - at * row : row; x.el.style.gridColumn = `${(up ? 1 : 2) + (row - last) + 2 * (i % row)} / span 2`; if (!up) x.el.style.gridRow = String(at + 1); });
    if (!up) g.style.gridTemplateRows = two ? '' : `repeat(${rows},minmax(0,calc(var(--strip) * var(--strip-k)))) minmax(0,1fr)`;
  } else { g.style.gridTemplateColumns = g.style.gridTemplateRows = ''; }
  for (const x of all) fitIn(x); // (now the windows have their size)
  const sig = [lay, g.clientWidth, g.clientHeight, main?.id || '', ...flow.map((x) => x.id + picShape(x).toFixed(1))].join('|'); if (sig !== S.gridSig) { S.gridSig = sig; every.forEach((x) => { x.bigW = x.bigH = 0; }); } // (see wantedLayer)
  $('#waiting').hidden = remotes.length > 0 || S.sharing || lay === 'present' || lay === 'play'; if (S.entered && !$('#waiting').hidden && !$('#waiting').classList.contains('calling') && !callNames[S.room]?.dial) paintArt($('#waitArt'), 'waiting', scene('s/waiting', '', !mNarrow.matches && !mShort.matches)); requestAnimationFrame(updatePan);
  paintRoom($('#roomChip'), 22, noName(S.room) ? '' : roomLabel(S.room)); $('#roomChip').hidden = noName(S.room); $('#timer').hidden = !remotes.length && !S.met.size; /* (nobody has come yet: there is no time to count) */ $('#roomUrl').textContent = S.room ? `${LINKS}/r/${S.room}`.replace(/^https?:\/\//, '') : '';
  const total = all.length, cnt = $('#count'); cnt.hidden = total < 3;
  if (!cnt.hidden && cnt.dataset.n !== String(total) + lang) { cnt.dataset.n = String(total) + lang; cnt.innerHTML = svg('users', 'ic-s') + `<span class="n">${total}</span><span class="w">${esc(plural('people', total).replace(/^\d+\s*/, ''))}</span>`; cnt.setAttribute('aria-label', plural('people', total)); }
  $('#lockIco').hidden = !(S.roomInfo.locked || S.roomInfo.hasPass || S.roomInfo.restricted);
  $('#mView').hidden = total < 3 || !!sharer || S.sharing || lay === 'present' || lay === 'play'; $('#mViewT').textContent = t(lay === 'lead' ? 'viewSpeaker' : 'viewGrid');
  $('#mFit').hidden = lay !== 'solo'; if (main && lay === 'solo') $('#mFit').setAttribute('aria-checked', String(isWhole(main)));
  if (S.entered && !$('#call').hidden) setAmbient(lay === 'alone' && !S.sharing ? 'alone' : null);
  document.documentElement.style.setProperty('--dock-w', $('#dock').offsetWidth + 'px');
  muteAllRow(); layoutPip(true); glowSync(); anSurfaces(); anRow(); anPerm(); anLesson(); if (BK) bookSync(); const onStage = !!(AN?.sess || S.sharing || sharer); if (onStage && !S.stageUsed) { S.stageUsed = true; renderSwitches(); } document.body.classList.toggle('on-stage', onStage); if (pile.length) toastFit(); if (deskMode) { deskSync(); fitStage(); } // (on-stage: a lesson page, a board or a share is on, so a phone's chat sheet stays short)
}
addEventListener('resize', () => { clearTimeout(S.pgT); S.pgT = setTimeout(() => { const z = innerWidth + 'x' + innerHeight; if (S.entered && S.linkLog && S.pgSize !== z) logRow('page ' + z); S.pgSize = z; }, 1000); const mt = mainTile(); if (mt) onVideoSize(mt); layout(); placeInk(true); placeThumbs(true); clearTimeout(S.rzT); S.rzT = setTimeout(() => { const f = document.activeElement; panelRoom(); for (const p of peers.values()) if (p.connShown === 'fail') renderPeerState(p); /* (its drawing needs room) */ if (open && open.kind !== kindOf(open.el)) { if (!(isTouch() && open.kind === 'panel' && f?.matches('input, textarea') && open.el.contains(f))) closeOverlay(true); /* (a panel stays when the keyboard makes the window low; a sheet that has become a panel would lie under its own dark layer) */ } else if (open?.kind === 'pop') placePop(open.el, open.trigger?.isConnected && open.trigger.offsetWidth ? open.trigger : $('#bMore')); }, 120); }); // (a tablet that is turned: the menu goes to where its key is now)
addEventListener('orientationchange', () => setTimeout(layout, 200));
setInterval(() => { // active speaker (speaker view)
  if (document.hidden || S.view !== 'speaker' || S.pin) return; const now = performance.now(); let best = null;
  for (const tl of tiles.values()) if (!tl.isSelf && now - tl.lastLoud < 1200 && (!best || tl.lastLoud > best.lastLoud)) best = tl;
  const cur = tiles.get(S.activeId); if (best && best.id !== S.activeId && (!cur || now - cur.lastLoud > 2000)) { S.activeId = best.id; flip(flowEls(), layout); }
}, 500);

// ---- 1:1: the remote picture is the stage. Whole or filled; a plate on a phone; the afterglow in the bands
function mainParts(tl, on) {
  const el = tl.el; el.classList.toggle('main', on);
  el.querySelector('.glow')?.remove(); el.querySelector('.plate-cap')?.remove();
  if (!on) return;
  el.insertAdjacentHTML('afterbegin', '<div class="glow" aria-hidden="true"><i></i></div>');
  el.querySelector('.tile-media').insertAdjacentHTML('afterend', `<div class="plate-cap"><span class="who"><span class="slot">${svg('mic-off', 'ic-m')}</span><span class="nm"></span><span class="hr" hidden></span><span class="lvl" aria-hidden="true"><i></i><i></i><i></i></span></span>` +
    `<button class="chip chip-btn" type="button" data-tile="fill">${svg('fill', 'ic-s')}<span>${esc(t('fill'))}</span></button>${tl.isSelf ? backChip().replace(' hidden', '') : ''}<span class="hint">${esc(t('fitHint'))}</span></div>`);
  setTileName(tl, tl.name); skyOf(tl, peers.get(tl.id)?.state?.tz); if (hintSeen) el.querySelector('.plate-cap .hint').classList.add('gone'); onVideoSize(tl);
}
// ---- in a group and beside a game: a window is as large as the layout makes it, a picture as upright as the phone is held. How much of a picture may be cut off is one rule for every window, by the size of the window itself:
// the one who was chosen (or speaks) never loses more than a quarter; a face beside them half of the sides of a wide picture, less than half of the height of an upright one. What would lose more is shown whole, in the sky of its person.
const picShape = (tl) => { const v = tl?.video; return v?.videoWidth > 0 && v.videoHeight > 0 ? Math.max(0.5, Math.min(1.4, v.videoWidth / v.videoHeight)) : 0; }; // width : height. (Of a wide picture the outer sides are wall: it counts as 1.4)
const nameLine = (w, h) => (h >= 90 && (w <= 340 || h <= 300) ? 28 : 0); // the name stands under the picture and takes this height (styles.css: the rule for a small window, the same numbers)
const seenIn = (shapes) => (tw, wh) => { const th = wh - nameLine(tw, wh); return tw > 0 && th > 0 ? shapes.reduce((a, s) => a + tw * th * Math.min(tw / th / s, (s * th) / tw), 0) : 0; }; // how much picture all these faces show in windows of this size
const midShape = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] || 1.2;
function fitIn(tl) {
  const el = tl.el, v = tl.video, md = el.querySelector('.tile-media'), lead = el.classList.contains('lead'); tl.autoIn = false; tl.cut = el.classList.contains('main') && mUpright.matches && !!tl.auto && !tl.isSelf; /* (a wide picture on an upright phone fills it: only the middle of it is seen) */ if (el.classList.contains('main') || el.classList.contains('pip') || el.classList.contains('share')) { applyFit(tl); return; }
  if (!deskMode && !grid().classList.contains('has-share') && /^(grid|lead|play)$/.test(S.lastLay) && v?.videoWidth > 0 && v.videoHeight > 0 && md.clientWidth > 0 && md.clientHeight > 0) {
    const ar = v.videoWidth / v.videoHeight, sa = md.clientWidth / md.clientHeight, sides = sa < ar; tl.autoIn = Math.min(sa / ar, ar / sa) < (lead ? 0.75 : sides ? 0.5 : 0.55);
    tl.cut = !lead || sides; // (what it draws by itself is not the whole picture)
    el.style.setProperty('--pic', (tl.fit === true && !tl.fitMain ? ar : sides ? ar * (lead ? 0.75 : 0.55) : lead ? ar : ar / 0.75).toFixed(4)); // (the shape that is drawn: a quarter may go where it makes the face larger, in a small upright window nearly half of the wall beside it; an upright lead is whole)
  }
  applyFit(tl);
}
function autoFit(ar) { const r = grid().getBoundingClientRect(); if (!r.width || !r.height || !ar) return false; const sa = r.width / r.height; return Math.min(sa / ar, ar / sa) < 0.75; } // filling would crop more than a quarter → show it whole
function onVideoSize(tl) {
  const v = tl.video; if (!v.videoWidth || !v.videoHeight) return; const ar = v.videoWidth / v.videoHeight;
  tl.el.style.setProperty('--ar', `${v.videoWidth}/${v.videoHeight}`); tl.el.style.setProperty('--arn', ar.toFixed(4)); tl.auto = autoFit(ar); fitIn(tl); applyFit(tl); if (deskMode) fitStage(); else if (S.entered && !tl.isScreen && /^(grid|lead|play)$/.test(S.lastLay) && Math.abs(Math.log(ar / (tl.ar0 || 9))) > 0.2) { clearTimeout(S.shapeT); S.shapeT = setTimeout(() => S.live && flip(flowEls(), layout), 120); } tl.ar0 = ar; // (a phone was turned, or the first picture came: the windows take its shape)
  const pp = !tl.isSelf && !tl.isScreen ? peers.get(tl.id) : null; if (pp && !pp.seen) { pp.seen = true; if (pp.connShown === 'first') renderPeerState(pp); } if (pp?.state?.sharing && !isDual(pp) && !tl.el.classList.contains('share')) renderPeerState(pp); // an older page's screen rides its camera line: it counts once its first frame is here
}
function applyFit(tl) {
  const el = tl.el, isMain = el.classList.contains('main'), share = el.classList.contains('share');
  const fit = share || (tl.fit != null && tl.fitMain === isMain ? tl.fit : isMain ? !!tl.auto && !tl.isSelf : !!tl.autoIn); // a choice made for the 1:1 stage does not follow the picture into a grid
  el.classList.toggle('whole', share || asked(tl)); el.classList.toggle('tall', tl.video?.videoHeight > tl.video?.videoWidth); // (asked for whole: to the last edge. By itself a phone shows a wide picture as large as the page allows)
  if (isMain) $('#mFit').setAttribute('aria-checked', String(fit && !(tl.cut && !asked(tl))));
  if (el.classList.contains('contain') === fit) return;
  el.classList.toggle('contain', fit);
  if (isMain) { glowSync(); if (fit) fitHint(tl); }
}
function setFit(tl, fit) { tl.fit = fit; tl.fitMain = tl.el.classList.contains('main'); const md = tl.el.querySelector('.tile-media'); fitIn(tl); if (!RM.matches && md) md.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }); wakeUI(); }
const asked = (tl) => tl.fit === true && !!tl.fitMain === tl.el.classList.contains('main'), isWhole = (tl) => tl.el.classList.contains('contain') && !(tl.cut && !asked(tl)), byItself = (tl) => !tl.cut && (tl.el.classList.contains('main') ? !!tl.auto && !tl.isSelf : !!tl.autoIn);
const fitNext = (tl) => (!isWhole(tl) ? true : byItself(tl) ? false : null); // the switch "whole picture" of a window, and what a press asks for (off: what the page would do by itself, if that is not the whole picture either)
let hintSeen = false;
function fitHint(tl) { const h = tl.el.querySelector('.plate-cap .hint'); if (!h) return; if (hintSeen) { h.classList.add('gone'); return; } if (!mNarrow.matches) return; hintSeen = true; setTimeout(() => h.classList.add('gone'), 4200); } // said once, then it leaves; the control beside it stays
const mainTile = () => [...tiles.values()].find((x) => x.el.classList.contains('main'));
(() => { // fit ↔ fill: two taps or two clicks on the picture, one handler for every pointer
  let last = { t: 0, x: 0, y: 0 };
  grid().addEventListener('pointerup', (e) => {
    const m = e.target.closest('.tile.main'); if (S.simple || !m || e.target.closest('button') || e.button) return;
    if (e.timeStamp - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28 && m.classList.contains('selfview')) { if (S.rawVideo) setCamZoom(S.zoom > 1.05 ? 1 : 2, 0.5, 0.5); last.t = 0; } // yourself: a double tap is zoom 1x <-> 2x
    else if (e.timeStamp - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28) { const tl = mainTile(); if (tl) setFit(tl, fitNext(tl)); last.t = 0; }
    else last = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  });
})();
// around a picture shown whole lies the sky over the friend's window: flat colour, nothing is drawn and nothing is taken from the picture (styles.css: .glow)
function glowSync() { document.body.classList.toggle('no-glow', !S.glow); }
// everything of a friend stands in the hour of the friend: their clock comes with their state, the colours are worked out here. In another hour than mine the plate with the name says which
function skyOf(tl, tz) {
  if (!window.Hour || !tl?.el || !Number.isInteger(tz) || Math.abs(tz) > 840) return; Hour.put(tl.el, Hour.of(tz));
  const s = tz === Hour.mine() ? '' : t('thereAt', { t: Hour.clock(tz) }); for (const e of tl.el.querySelectorAll('.hr')) if (e.textContent !== s) { e.textContent = s; e.hidden = !s; }
}
setInterval(() => { if (!document.hidden) for (const [id, p] of peers) skyOf(tiles.get(id), p.state?.tz); }, 15e3); addEventListener('hour', () => { for (const [id, p] of peers) skyOf(tiles.get(id), p.state?.tz); });

// somebody comes in where I was alone: their clock is a moment behind their name, and without it nobody knows the colour. Meanwhile the empty half stays my sky
function comeIn(tl) {
  const t0 = performance.now(), hold = tl.el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 500 });
  (function look() {
    const tz = peers.get(tl.id)?.state?.tz, known = Number.isInteger(tz) && Math.abs(tz) <= 840; if (!known && performance.now() - t0 < 320) return void setTimeout(look, 30);
    hold.cancel(); if (!S.live || mainTile() !== tl || !window.Hour) return; skyOf(tl, tz); Mv.arrive(tl.name, (e) => Hour.put(e, Hour.of(known ? tz : Hour.mine())));
  })();
}

// ---- self view: 1:1 while held, thrown to the nearest corner with momentum
const pipState = { corner: 'br', x: 0, y: 0, raf: 0 };
const pipEl = () => $('.tile.pip', grid());
const swapPip = (pip, byKey) => { if (tiles.get('self')) selfView(pip.classList.contains('self'), !!byKey); }; // the thumbnail is yourself: look at yourself. It is your friend: go back.
// 1:1: you and your friend trade places (the big picture and the thumbnail). Groups: yourself is pinned (the same pin as any tile). Not while someone shares a screen.
function selfView(on, byKey) {
  const me = tiles.get('self'); if (!me || (S.pin === 'self') === on) return; const lay = grid().dataset.layout;
  if (on && !(lay === 'solo' || ((lay === 'grid' || lay === 'lead') && canPin()))) return;
  const go = () => { S.pin = on ? 'self' : null; layout(); };
  if (RM.matches) go(); else flip([...tiles.values()].map((x) => x.el), go);
  live(t(on ? 'liveSelfOn' : 'liveSelfOff')); wakeUI();
  if (byKey) requestAnimationFrame(() => { const f = (on ? pipEl() : me.el); if (f && f.tabIndex >= 0) f.focus({ preventScroll: true }); });
}
function pipSlots(pip) {
  const r = grid().getBoundingClientRect(), w = pip.offsetWidth, h = pip.offsetHeight, m = mNarrow.matches || mShort.matches ? 12 : 16;
  const tb = $('#topbar').getBoundingClientRect(), dk = $('#dock').getBoundingClientRect(), vertical = dk.height > dk.width, dkTop = dk.top - (parseFloat(getComputedStyle($('#dock')).translate.split(' ')[1]) || 0); // (where the dock stands: a resting one is 8 px lower)
  const mb = m + Math.max(0, r.bottom - innerHeight), top = Math.max(m, tb.bottom - r.top + 8), right = vertical ? r.right - dk.left + 10 : m;
  const lowL = !vertical && dk.left < r.left + m + w + 16 ? r.bottom - dkTop + 12 : mb, lowR = !vertical && dk.right > r.right - m - w - 16 ? r.bottom - dkTop + 12 : mb; // (mb: never in the strip under the reported window) clear the dock when it would sit under the window
  if ((mNarrow.matches || mShort.matches) && grid().dataset.layout === 'alone') { const y = [vertical ? 0 : r.width - w, Math.max(0, tb.bottom - r.top)]; return { tl: [m, top], tr: y, bl: [m, top], br: y }; } // (alone on a phone the foot of the page is the key that sends the link: one's own picture keeps to the top)
  const u = mb - m, foot = (low) => r.height - h - (low === mb ? u : low - 12); // (the lower corners: flush with the edge of the window and with the dock, in a corner of my own sky)
  return { tl: [m, top], tr: [r.width - w - right, top], bl: [0, foot(lowL)], br: [r.width - w - (vertical ? right - 10 : 0), foot(lowR)] };
}
function setPip(pip, x, y, s) { pipState.x = x; pipState.y = y; pip.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` + (s ? ` scale(${s})` : ''); }
function layoutPip(instant) {
  const pip = pipEl(); if (!pip) return; const s = pipSlots(pip)[pipState.corner]; grid().dataset.pip = pipState.corner;
  if (instant || RM.matches) { cancelAnimationFrame(pipState.raf); setPip(pip, s[0], s[1]); } else springPip(pip, s, 0, 0);
}
function springPip(pip, to, vx, vy) {
  cancelAnimationFrame(pipState.raf);
  const w = (2 * Math.PI) / 0.4, z = Math.hypot(vx, vy) > 700 ? 0.8 : 1; let x = pipState.x, y = pipState.y, last = performance.now(); // response 0.4 s; a little overshoot only after a real flick
  (function step(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    for (let i = 0; i < 2; i++) { const hh = dt / 2; vx += (-w * w * (x - to[0]) - 2 * z * w * vx) * hh; x += vx * hh; vy += (-w * w * (y - to[1]) - 2 * z * w * vy) * hh; y += vy * hh; }
    setPip(pip, x, y);
    if (Math.abs(x - to[0]) < 0.4 && Math.abs(y - to[1]) < 0.4 && Math.hypot(vx, vy) < 8) { setPip(pip, to[0], to[1]); return; }
    pipState.raf = requestAnimationFrame(step);
  })(last);
}
function bindPip(tile) {
  const pip = tile.el; let drag = null;
  pip.addEventListener('pointerdown', (e) => {
    if (e.button || !pip.classList.contains('pip')) return; cancelAnimationFrame(pipState.raf);
    drag = { id: e.pointerId, ox: e.clientX - pipState.x, oy: e.clientY - pipState.y, moved: false, trail: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] };
    try { pip.setPointerCapture(e.pointerId); } catch {}
  });
  pip.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return; if (!pip.classList.contains('pip')) { drag = null; swallowTileClick = true; setTimeout(() => { swallowTileClick = false; }, 1500); return; } // (it has become a picture of the grid under the finger)
    if (!drag.moved && Math.hypot(e.clientX - drag.trail[0].x, e.clientY - drag.trail[0].y) < 6) return; // a movement threshold
    if (!drag.moved) { drag.moved = true; pip.classList.add('dragging'); }
    drag.trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }); if (drag.trail.length > 12) drag.trail.shift();
    setPip(pip, e.clientX - drag.ox, e.clientY - drag.oy, 1.03);
  });
  let swapAt = 0, dragAt = 0;
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; pip.classList.remove('dragging'); if (!pip.classList.contains('pip')) return;
    if (!d.moved) { // a press without movement is a tap: swap the big picture and the thumbnail (but not the tap that only wakes the panels)
      if (e.type === 'pointerup' && !idleAtDown && !popShut) { swapAt = e.timeStamp; swapPip(pip); } return;
    }
    dragAt = e.timeStamp;
    const [vx, vy] = Mv.speed(d.trail, e.timeStamp);
    const k = 0.998 / (1 - 0.998) / 1000, px = pipState.x + vx * k, py = pipState.y + vy * k; // momentum projection, deceleration 0.998
    const slots = pipSlots(pip); let bestC = 'br', bd = Infinity;
    for (const c of Object.keys(slots)) { const dd = Math.hypot(slots[c][0] - px, slots[c][1] - py); if (dd < bd) { bd = dd; bestC = c; } }
    if (pipState.corner !== bestC) Mv.buzz(8); pipState.corner = bestC; grid().dataset.pip = bestC;
    if (RM.matches) setPip(pip, slots[bestC][0], slots[bestC][1]); else springPip(pip, slots[bestC], vx, vy);
  };
  pip.addEventListener('pointerup', end); pip.addEventListener('pointercancel', end);
  pip.addEventListener('click', (e) => { // a click that no pointer press produced (a screen reader's activation, a script); never the one after a drag
    if (!pip.classList.contains('pip') || e.target.closest('button') || Math.abs(e.timeStamp - swapAt) < 600 || Math.abs(e.timeStamp - dragAt) < 600) return; swapPip(pip, e.detail === 0);
  });
  pip.addEventListener('keydown', (e) => { // the drag has a keyboard twin
    if (!pip.classList.contains('pip') || e.target !== pip) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); swapPip(pip, true); return; }
    const c = pipState.corner, map = { ArrowLeft: c[0] + 'l', ArrowRight: c[0] + 'r', ArrowUp: 't' + c[1], ArrowDown: 'b' + c[1] };
    if (!map[e.key]) return; e.preventDefault(); pipState.corner = map[e.key]; layoutPip(false);
  });
}

// ---------------- overlays: popover (wide), sheet (narrow / short), side panel ----------------
let open = null;
const OVER = { desk: '#deskMenu', zoom: '#zoomPop', more: '#morePop', react: '#reactPop', tile: '#tilePop', chat: '#chat', settings: '#sheet', fx: '#fxWrap', stats: '#stats', protect: '#protectWrap', devices: '#devices', home: '#homeSheet', people: '#peopleSheet' };
const kindOf = (el) => (sheetMode() && (el.classList.contains('panel') || el.classList.contains('sheetable')) ? 'sheet' : el.classList.contains('panel') ? 'panel' : 'pop');
const byRail = (el) => deskMode && !S.fold && el.matches('#deskMenu,#pagesPop') && $('#deskRail')?.offsetParent ? (deskMode === 'side' ? 'as-col' : deskMode === 'bottom' ? 'as-foot' : '') : ''; // the lesson's menu and its pages: a computer has them in place of the whole side column, a tablet as a sheet over the strip of tools. Nothing of what is under them looks out
function placePop(el, trigger) {
  const side = byRail(el); el.classList.toggle('as-col', side === 'as-col'); el.classList.toggle('as-foot', side === 'as-foot'); el.style.bottom = el.id === 'morePop' ? el.style.bottom : '';
  if (side) { const r = $('#deskRail').getBoundingClientRect(); if (side === 'as-foot') { el.style.top = 'auto'; el.style.bottom = Math.round(innerHeight - r.bottom) + 'px'; el.style.setProperty('--foot', Math.ceil(r.height) + 'px'); } else el.style.setProperty('--foot', Math.ceil(innerWidth - r.left) + 'px'); return; }
  if (el.id === 'morePop' && innerWidth >= 1024 && innerHeight > 480) { const d = $('#dock').getBoundingClientRect(), me = $('.tile.pip')?.getBoundingClientRect(), foot = me && me.width && me.right > innerWidth - 420 && me.bottom > innerHeight / 2 ? me.top : innerWidth - 420 < d.right ? d.top : innerHeight; el.classList.add('as-col'); el.style.removeProperty('--foot'); el.style.bottom = Math.round(innerHeight - foot) + 'px'; return; } // (a computer: a column at the right edge, beside the face, not over it; my own small picture and the dock stay free)
  if (el.id === 'morePop') { const d = $('#dock').getBoundingClientRect(), w = el.offsetWidth, me = $('.tile.pip')?.getBoundingClientRect(), max = me && me.bottom > d.top - el.offsetHeight && me.left > d.right && me.left - w - 12 >= 0 ? me.left - w - 12 : innerWidth - w, x = Math.round(Math.max(0, Math.min(max, d.left + d.width / 2 - w / 2))); Object.assign(el.style, { left: x + 'px', top: 'auto', bottom: Math.round(innerHeight - d.top) + 'px' }); el.style.setProperty('--ox', '50%'); el.style.setProperty('--oy', '100%'); return; } // (this one stands on the dock and leaves my own small picture free when there is room; a row that comes or goes while it is open changes its upper edge only)
  const tr = trigger.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, gap = 12;
  const x = Math.round(Math.max(8, Math.min(innerWidth - w - 8, tr.left + tr.width / 2 - w / 2)));
  const above = tr.top - gap - h > 8, y = Math.max(8, Math.round(above ? tr.top - gap - h : Math.min(innerHeight - h - 8, tr.bottom + gap)));
  el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--ox', tr.left + tr.width / 2 - x + 'px'); el.style.setProperty('--oy', above ? '100%' : '0%');
}
const focusables = (el) => $$('button, a[href], input, textarea, select, [tabindex="0"]', el).filter((b) => !b.hidden && !b.disabled && b.offsetParent !== null);
const panelFlipSet = () => flowEls().concat([$('#roomWrap'), $('.top-actions')]);
function moreEdges(ms) { ms.classList.toggle('can-up', ms.scrollTop > 4); ms.classList.toggle('can-down', ms.scrollTop + ms.clientHeight < ms.scrollHeight - 4); }
const overJoin = (el) => { const r = document.body.dataset.view === 'lobby' && $('#joinBtn').offsetParent ? $('#joinBtn').getBoundingClientRect() : null; el.style.bottom = r && r.top > 384 && r.bottom <= innerHeight ? Math.round(innerHeight - r.top + 12) + 'px' : ''; }; // in the lobby a side panel ends above "Войти": the way in is never covered
const besidePanel = (name) => !(name === 'words' && matchMedia('(max-width:1365.98px) and (orientation:portrait)').matches); // (on an upright tablet the words lie over the lesson, every other panel stands beside the call)
function panelRoom() { if (open?.kind !== 'panel' || kindOf(open.el) !== 'panel' || $('#call').hidden) return; const on = besidePanel(open.name); if ($('#call').classList.contains('has-panel') !== on) { $('#call').classList.toggle('has-panel', on); layout(); } } // (the tablet was turned while a panel is open)
function openOverlay(name, trigger, byKey) {
  const el = $(OVER[name]); if (!el) return; fullOff(); // (a panel would open behind a page that fills the screen)
  if (open && open.el === el) { closeOverlay(); return; }
  if (open) closeOverlay(true, true);
  const kind = kindOf(el), inCall = document.body.dataset.view === 'call';
  onOpen(name); document.documentElement.classList.toggle('sheet-on', kind === 'sheet');
  clearTimeout(el._t); clearTimeout(el._v); el.hidden = false; el.style.transform = el.style.transitionDuration = el.style.transitionTimingFunction = ''; el.style.left = el.style.top = ''; if (name === 'more') el.style.bottom = '';
  el.classList.toggle('is-sheet', kind === 'sheet'); el.classList.toggle('no-anim', !!byKey && kind === 'pop'); // opened from the keyboard: no animation
  if (kind !== 'pop') el.classList.remove('as-col', 'as-foot');
  if (kind === 'pop') placePop(el, trigger || $('#bMore')); else if (kind === 'panel') overJoin(el);
  if (kind === 'panel' && inCall && besidePanel(name)) flip(panelFlipSet(), () => { $('#call').classList.add('has-panel'); layout(); });
  void el.offsetWidth; el.dataset.open = 'true';
  const dim = kind === 'sheet' || (kind === 'panel' && document.body.dataset.view === 'home'); // (on a computer the sheet of the home page stands beside it: the page steps back, so that one thing is lit)
  if (dim) { const sc = $('#scrim'); sc.hidden = false; sc.style.opacity = ''; void sc.offsetWidth; sc.dataset.open = 'true'; if (kind === 'sheet') $('#app').inert = true; else document.body.classList.add('under-sheet'); }
  if (trigger?.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'true');
  open = { el, name, trigger, kind, dim, byKey: !!byKey, at: location.pathname + location.search + location.hash };
  wakeUI(); hideTip(); if (pile.length && deskMode) toastFit();
  if (name === 'more' || name === 'desk') { const ms = $('.menu-scroll', el); ms.scrollTop = 0; moreEdges(ms); if (!ms._edges) { ms._edges = true; ms.addEventListener('scroll', () => moreEdges(ms), { passive: true }); } } // opens at the top: what people do together comes first; a soft edge at its foot shows when more waits below
  if (name === 'chat') { if (!$('#chatEmpty').hidden) paintArt($('#chatArt'), 'dove', scene2('dove')); chatOpened(); syncComposer(); if (!isTouch()) setTimeout(() => $('#chatInput').focus({ preventScroll: true }), 60); }
  else if (byKey || kind === 'sheet') { const f = focusables(el)[0]; if (f && (byKey || !isTouch())) f.focus({ preventScroll: true }); } // focus moves into what opened
  if (name === 'fx') { placeInk(true); refreshFxLive(); }
  if (name === 'settings') placeThumbs(true);
}
const refocus = () => setTimeout(() => { if (open && !isTouch() && (!document.activeElement || document.activeElement === document.body)) focusables(open.el)[0]?.focus({ preventScroll: true }); }, 120); // (the sheet drew itself anew and the key that was pressed is gone)
const keepFocus = (box, draw) => { const a = document.activeElement, sig = a?.matches('button') && box.contains(a) ? pressSig(a) : ''; draw(); if (sig && !box.contains(document.activeElement)) ($$('button', box).find((b) => pressSig(b) === sig) || $('button', box))?.focus({ preventScroll: true }); }; // (a list drawn anew keeps the focus on the same key)
function closeOverlay(instant, keepFocus) {
  if (!open) return; const o = open; open = null; document.documentElement.classList.remove('sheet-on');
  o.el.dataset.open = 'false'; // stops catching clicks at once
  const ms = instant ? 0 : o.kind === 'sheet' ? 250 : o.kind === 'panel' ? 190 : 130;
  clearTimeout(o.el._t); o.el._t = setTimeout(() => { o.el.hidden = true; o.el.removeAttribute('data-open'); o.el.style.transform = ''; }, ms);
  if (instant) { o.el.hidden = true; o.el.removeAttribute('data-open'); }
  if (o.dim) { const sc = $('#scrim'); sc.dataset.open = 'false'; sc.style.opacity = ''; $('#app').inert = false; document.body.classList.remove('under-sheet'); setTimeout(() => { if (!open?.dim) sc.hidden = true; }, instant ? 0 : 250); }
  if (o.kind === 'panel' && $('#call').classList.contains('has-panel')) flip(panelFlipSet(), () => { $('#call').classList.remove('has-panel'); layout(); });
  if (o.trigger?.hasAttribute('aria-expanded')) o.trigger.setAttribute('aria-expanded', 'false');
  const back = o.trigger && (o.trigger.isConnected ? o.trigger : pressSig(o.trigger) && $$('button').find((b) => b.offsetParent && pressSig(b) === pressSig(o.trigger))); if (!keepFocus && back && (o.byKey || o.el.contains(document.activeElement))) { tipBack = true; back.focus({ preventScroll: true }); tipBack = false; } // focus returns to what opened it (or to the same key, if its list was drawn anew)
  onClose(o.name); wakeUI(); if (pile.length && deskMode) toastFit();
}
const closePops = () => { if (open && open.kind === 'pop') closeOverlay(true); };
function reopen(name, byKey) { const tr = (open && open.trigger) || $('#bMore'); closeOverlay(true, true); openOverlay(name, name === 'chat' && !isTouch() ? $('#bChat') : tr, byKey); }
let popShut = false; // the press that closed a menu does nothing to the picture under it: the next one pins it, swaps it or hides the panels
document.addEventListener('pointerdown', (e) => { popShut = false; if (open && open.kind === 'pop' && !open.el.contains(e.target) && !(open.trigger && open.trigger.contains(e.target))) { popShut = !!e.target.closest?.('.tile') && !e.target.closest('button'); closeOverlay(); } });
$('#scrim').addEventListener('click', () => closeOverlay());
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-close]')) closeOverlay(); });
document.addEventListener('keydown', (e) => { // menus are operable from the keyboard: arrows move, Home / End jump, Esc returns to the key; Tab past the last row closes the menu and goes on from its key
  if (!open || !open.el.contains(document.activeElement)) return; if (open.kind === 'panel') return;
  if (e.key === 'Tab' && open.kind === 'pop' && !e.ctrlKey && !e.altKey && !e.metaKey) { const l = focusables(open.el); if (document.activeElement === l[e.shiftKey ? 0 : l.length - 1]) { open.byKey = true; closeOverlay(); } return; }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(e.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const it = focusables(open.el), i = it.indexOf(document.activeElement); if (!it.length) return; e.preventDefault(); const to = e.key.startsWith('Arrow') && lineStep(it, i, e.key); if (to) return to.focus();
  it[e.key === 'Home' ? 0 : e.key === 'End' ? it.length - 1 : (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : it.length - 1)) % it.length].focus();
});
function lineStep(it, i, key) { // a menu whose rows stand side by side: up and down go to the nearest one of the next line, left and right along the reading order
  if (i < 0 || !/Up|Down/.test(key)) return null; const down = key === 'ArrowDown', r = it.map((b) => b.getBoundingClientRect()), a = r[i], mid = (q) => q.left + q.width / 2, same = (q, z) => Math.abs(q.top + q.height / 2 - z.top - z.height / 2) < Math.min(q.height, z.height) / 2;
  if (!r.some((q, k) => k !== i && same(q, a))) { const n = r[i + (down ? 1 : -1)]; if (!n || !r.some((q) => q !== n && same(q, n))) return null; } // (a plain column goes on as before)
  const far = r.map((q, k) => ({ k, d: (down ? 1 : -1) * (q.top + q.height / 2 - a.top - a.height / 2) })).filter((q) => q.d > a.height / 2), l = far.length ? far : r.map((q, k) => ({ k, d: (down ? 1 : -1) * (q.top + q.height / 2) })).filter((q) => q.k !== i), best = Math.min(...l.map((q) => q.d)); // (past the last line: round to the first)
  return it[l.filter((q) => q.d < best + 12).sort((p, q) => Math.abs(r[p.k].left - a.left) - Math.abs(r[q.k].left - a.left))[0].k];
}
(() => { // sheets: 1:1 under the finger, rubber band against the open direction, released by distance or velocity
  let d = null;
  document.addEventListener('pointerdown', (e) => {
    if (!open || open.kind !== 'sheet') return; const grip = e.target.closest?.('.grab, .panel-head, .pop-title'); if (!grip || !open.el.contains(grip) || e.target.closest('button')) return;
    const side = sheetMode() === 'side';
    d = { id: e.pointerId, p0: side ? e.clientX : e.clientY, size: side ? open.el.offsetWidth : open.el.offsetHeight, side, trail: [{ t: e.timeStamp, x: side ? e.clientX : e.clientY, y: 0 }], el: open.el };
    { const m = new DOMMatrix(getComputedStyle(d.el).transform), at = side ? m.m41 : m.m42; if (at > 1) d.p0 -= at; d.dp = Math.max(0, at); if (at > 1) d.el.style.transform = `translate${side ? 'X' : 'Y'}(${at}px)`; } // (caught while it is still coming up: it stays under the finger)
    d.el.classList.add('dragging'); try { grip.setPointerCapture(e.pointerId); } catch {}
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return; const p = d.side ? e.clientX : e.clientY; let dp = p - d.p0;
    if (dp < 0) dp = ((dp * d.size * 0.55) / (d.size + 0.55 * Math.abs(dp))) * 0.35; // rubber band
    d.dp = dp; d.el.style.transform = (d.side ? 'translateX(' : 'translateY(') + dp.toFixed(1) + 'px)'; $('#scrim').style.opacity = String(Math.max(0, 1 - Math.max(0, dp) / d.size));
    d.trail.push({ t: e.timeStamp, x: p, y: 0 }); if (d.trail.length > 12) d.trail.shift();
  });
  const up = (e) => {
    if (!d || e.pointerId !== d.id) return; const v = Mv.speed(d.trail, e.timeStamp)[0] / 1000; // px per ms
    const el = d.el, dp = d.dp || 0, size = d.size; d = null; el.classList.remove('dragging');
    const out = e.type === 'pointerup' && (v > 0.11 || (dp > size * 0.4 && v > -0.11)), way = out ? size - dp : dp, sp = Mv.spring(out ? 'snap' : 'sheet', way > 4 ? Math.max(-12, Math.min(30, ((out ? v : -v) * 1000) / way)) : 0); // the spring starts with the speed of the finger
    if (!RM.matches) { const ms = out ? Math.min(240, sp.duration) : sp.duration; Object.assign(el.style, { transitionDuration: ms + 'ms', transitionTimingFunction: sp.easing }); clearTimeout(el._v); el._v = setTimeout(() => { el.style.transitionDuration = el.style.transitionTimingFunction = ''; }, ms + 30); }
    if (out) closeOverlay(); else $('#scrim').style.opacity = ''; el.style.transform = ''; // (from the finger on, the sheet goes its own way: down and out, or back up)
  };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
})();
function onOpen(name) {
  if (name === 'settings') openSheet();
  else if (name === 'fx') { $('#fxSearch').placeholder = t('search'); renderFx(); requestAnimationFrame(() => fxShow()); Fx.ensureModels(); refreshFxLive(); }
  else if (name === 'stats') { $('#statsBody').innerHTML = `<p class="verdict">${raySign(0)}<span>${esc(t('connecting'))}</span></p>`; setTimeout(pollStats, 0); }
  else if (name === 'protect') openProtect();
  else if (name === 'zoom') zoomUI();
  else if (name === 'desk') deskMenuSync();
  else if (name === 'devices') rebuildLobbyDevices();
  else if (name === 'pages') setTimeout(() => BK?.opened(), 0);
  else if (name === 'tile') { /* filled by openTileMenu */ }
}
function onClose(name) { if (name === 'chat') chatClosed(); if (name === 'invite') IV?.closed(); if (name === 'fx') $('#fxLive video').srcObject = null; if (name === 'tile') tileFor = null; }

// ---- one tile's own actions: a key on the tile (mouse, keyboard), a long press (touch)
let tileFor = null, swallowTileClick = false;
function openTileMenu(tl, trigger, byKey) {
  tileFor = tl; $('#tilePopName').textContent = tl.isSelf ? t('you') : tl.name;
  const pinRow = $('#tilePop [data-tile="pin"]'); pinRow.hidden = !canPin() || tl.el.classList.contains('share');
  $('#tPinL').textContent = t(S.pin === tl.id ? 'unpin' : 'pin'); $('#tPin').classList.toggle('is-on', S.pin === tl.id);
  $('#tilePop [data-tile="fit"]').setAttribute('aria-checked', String(isWhole(tl)));
  $('#tilePop [data-tile="fit"]').hidden = (tl.isSelf && !tl.el.classList.contains('selfview')) || tl.el.classList.contains('share');
  const mod = S.hostId === S.id && !tl.isSelf && !tl.isScreen && !!peers.get(tl.id); // only the host sees these, and only on somebody else's face
  for (const a of ['mute', 'kick']) $(`#tilePop [data-tile="${a}"]`).hidden = !mod; $('#tilePop [data-tile="give"]').hidden = !(mod && S.cr); $('#tilePop .mod-sep').hidden = !mod;
  openOverlay('tile', trigger || tl.el, byKey); tileTime(tl.isSelf ? null : peers.get(tl.id));
}
function tileAct(a, tl) {
  if (!tl) return;
  if (a === 'pin') togglePin(tl.id);
  if (a === 'back') selfView(false, false);
  if (a === 'fit' || a === 'fill') setFit(tl, a === 'fill' ? (tl.cut ? null : false) : fitNext(tl));
  if (a === 'snap') takeSnapshot(tl.id);
  if (a === 'mute') modMute(tl.id);
  if (a === 'kick') modKick(tl.id);
  if (a === 'give') modGive(tl.id);
}
(() => { // long press, by finger only
  let lp = null; const g = grid();
  g.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || open || e.target.closest?.('.an-cv.on')) return; /* drawing: a finger held still is a pen at rest */ const el = e.target.closest('.tile'); if (!el || el.classList.contains('pip') || el.classList.contains('selfview') || e.target.closest('button')) return; // (on your own big picture a held finger is a pan or a pinch)
    const tl = tiles.get(el.dataset.id); if (!tl) return;
    lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => { lp = null; holdUp = true; for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => { holdUp = false; }, 400), { capture: true, once: true }); Mv.buzz(8); openTileMenu(tl, $('#bMore')); }, 500) };
  });
  const cancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  g.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) cancel(); });
  g.addEventListener('pointerup', cancel); g.addEventListener('pointercancel', cancel);
  g.addEventListener('contextmenu', (e) => { if (isTouch()) e.preventDefault(); });
})();
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('button'); if (!b) return; const byKey = e.detail === 0;
  if (b.dataset.zoomopen !== undefined) { e.stopPropagation(); const was = open && open.name === 'zoom'; closeOverlay(true, true); if (!was) openOverlay('zoom', b, byKey); return; } // the zoom lives in a popover (the same as More > camera zoom); on the picture there is only this small chip
  if (b.classList.contains('tile-key')) { e.stopPropagation(); const tl = tiles.get(b.closest('.tile')?.dataset.id); if (tl) openTileMenu(tl, b, byKey); return; }
  if (b.dataset.tile) {
    const tl = b.closest('#tilePop') ? tileFor : tiles.get(b.closest('.tile')?.dataset.id); if (!tl) return;
    if (b.closest('#tilePop') && b.dataset.tile !== 'fit') closeOverlay(); else if (b.closest('#tilePop')) b.setAttribute('aria-checked', String(fitNext(tl) === true));
    tileAct(b.dataset.tile, tl); return;
  }
  if (b.dataset.e) { if (!S.live) return; wsSend({ type: 'react', emoji: b.dataset.e }); if (open && open.kind === 'sheet') closeOverlay(); return; }
  if (b.dataset.retry) { const m = b.closest('.msg'), o = m?._out; if (o) { m.remove(); outbox.delete(o.m.k); chatPost(o.m, o.thumb); } return; }
});

// ---- tooltips (fine pointers and keyboard only): the first waits, neighbours are instant
const tip = $('#tip'); let tipT = 0, tipWarm = 0, tipFor = null, tipBack = false; // (tipBack: a sheet that closes is giving the focus back; nobody has asked what the key is)
function tipText(el) { const k = el.dataset.tipOn ? (el.getAttribute('aria-pressed') === 'false' ? el.dataset.tipOff : el.dataset.tipOn) : el.dataset.tip; return k ? t(k) : ''; }
function showTip(el, instant) {
  const text = tipText(el), said = $('.kl', el); if (!text || said?.offsetParent && said.offsetWidth > 1 /* (its name is written on it already) */ || isTouch() || !el.isConnected || el.offsetParent === null) return;
  tipFor = el; tip.innerHTML = `<span>${esc(text)}</span>` + (el.dataset.key ? `<kbd class="kbd">${esc(el.dataset.key)}</kbd>` : '');
  tip.classList.toggle('no-key', !el.dataset.key); tip.hidden = false;
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, below = r.top < 70;
  tip.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))) + 'px'; tip.style.top = Math.round(below ? r.bottom + 10 : r.top - 40) + 'px';
  tip.style.transformOrigin = below ? '50% 0' : '50% 100%'; tip.classList.toggle('instant', !!instant); void tip.offsetWidth; tip.classList.add('on');
}
function hideTip() { clearTimeout(tipT); if (!tipFor) return; tipFor = null; tip.classList.remove('on'); tipWarm = performance.now(); clearTimeout(tip._h); tip._h = setTimeout(() => { if (!tipFor) tip.hidden = true; }, 200); } // out of the tree once it has faded
const refreshTip = () => { if (tipFor) showTip(tipFor, true); };
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return; const el = e.target.closest?.('[data-tip],[data-tip-on]'); if (!el || el === tipFor) return; clearTimeout(tipT);
  if (el.getAttribute('aria-expanded') === 'true') return;
  if (performance.now() - tipWarm < 400) showTip(el, true); else tipT = setTimeout(() => showTip(el, false), 550);
});
document.addEventListener('pointerout', (e) => { const el = e.target.closest?.('[data-tip],[data-tip-on]'); if (el && !el.contains(e.relatedTarget)) hideTip(); });
document.addEventListener('pointerdown', hideTip, true);
addEventListener('resize', () => hideTip()); /* (the key it stood over has moved) */ document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip],[data-tip-on]'); if (el && !tipBack && el.matches(':focus-visible')) showTip(el, true); });
document.addEventListener('focusout', hideTip);
(() => { // the dock answers as one object: a single highlight glides behind its keys (mouse only)
  const dock = $('#dock');
  dock.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return; const k = e.target.closest('.key'); if (!k) return;
    if (k.classList.contains('key-leave') || k.disabled) { dock.classList.remove('gliding'); return; }
    const x = k.getBoundingClientRect().left - dock.getBoundingClientRect().left;
    if (!dock.classList.contains('gliding')) { dock.classList.add('glide-jump'); dock.style.setProperty('--gx', x + 'px'); void dock.offsetWidth; dock.classList.remove('glide-jump'); }
    dock.style.setProperty('--gx', x + 'px'); dock.classList.add('gliding');
  });
  dock.addEventListener('pointerleave', () => dock.classList.remove('gliding'));
  let id = null; const at = (e) => { const d = dock.getBoundingClientRect(), g = $('.dock-glide', dock); if (d.width > d.height) g.style.transform = `translateX(${Math.max(0, Math.min(d.width - g.offsetWidth, e.clientX - d.left - g.offsetWidth / 2)).toFixed(1)}px)`; }, off = () => { if (id === null) return; id = null; dock.classList.remove('touching'); $('.dock-glide', dock).style.transform = ''; }; // by finger: the light lies under it while it is down
  dock.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || dock.offsetHeight > dock.offsetWidth || !e.target.closest('.key')) return; id = e.pointerId; at(e); dock.classList.add('touching'); }, { passive: true });
  dock.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); }, { passive: true }); addEventListener('pointerup', off, true); addEventListener('pointercancel', off, true);
})();
const kbdFlag = (e, btn) => btn.classList.toggle('kbd-off', !!e && e.detail === 0); // toggled from the keyboard: nothing animates

// ---------------- Signaling ----------------
const PROTO = 10; // 10 = both ends can go round over the relay ('round'). 9 = a direct connection goes on through a restart of our server ('kept'). 8 = one video for the call ('wt'). 7 = the group photo and the games of a call ('gp', 'gm': an older page is neither asked nor counted). 6 = the board is a notebook ('pages' in the drawing session, 'pg' pieces of a background; an older page is shown the leader's page only). 5 = the screen has a line of its own next to the camera (mesh: a 4th m-line, SFU: the 'sharev' track; state 'cm' and 'sv'), so the presenter's face stays on air. An older page gets the screen on the camera line, as before.
// 4 = also: shared drawing over a screen share or on a board ('an' messages) // 2 = this client follows connection generations ('g') and 'reset' in signals. A tab still running the first protocol sends no 'v' and is never asked to reset.
// 3 = it also sets up its own encoders from the description it receives (see tuneRemote) and understands 'renego' and 'hint' in signals.
const browserId = () => { try { let b = localStorage.getItem('gc-bt'); if (!/^[\w-]{16,64}$/.test(b || '')) { b = (crypto.randomUUID ? crypto.randomUUID() : uid()).replace(/[^\w-]/g, '').slice(0, 48).padEnd(16, '0'); localStorage.setItem('gc-bt', b); } return b; } catch { return ''; } }; // the browser's own random id: a ban from a room is tied to it (and to the seat token)
function sendJoin() { wsSend({ type: 'join', room: S.room, id: S.id, name: S.name, pass: S.pass, token: S.token, bt: browserId(), v: PROTO, rx: 1, px: 1, sr: 1, resume: S.seat, ...(S.move && !S.seat ? { move: S.move.c } : {}), own: myRooms().find((r) => r.c === S.room)?.k }); } // resume = this tab already sits in the room and its media connections live on, however the socket was lost
function dropWS() { const ws = S.ws; S.ws = null; if (!ws) return; if (S.echo?.n) { S.echo.a.push(performance.now() - S.echo.at); S.echo.n = 0; } if (S.echo) S.echo.mute = false; ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} }
// The relay credentials (TURN) are handed only to someone who sits in a room: the seat token from 'joined' is the key. The first 'joined' waits for them at most 1.5 s (the messages behind it queue), after that the call
// starts with STUN only and the connections that are still trying get the relay when it arrives (upgradeIce).
function iceAfterJoin(token) {
  S.token = token; S.move = null; if (S.iceAt && !iceStale()) return;
  const got = fetchIce(); const gate = (S.iceGate = Promise.race([got, sleep(1500)]).then(() => { if (S.iceGate === gate) S.iceGate = null; if (!S.ice.length) S.ice = STUN_ONLY; })); got.then((ok) => ok && !S.leaving && upgradeIce());
}
// The way to the server is opened while the lobby stands there, so that joining need not wait for it. A small question every 8 s shows that it is alive; one that has not answered lately (the phone slept, the network changed) is not used.
const mkWs = () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); let early = null;
function earlyDrop() { const w = early; early = null; if (!w) return; clearInterval(w.iv); w.ws.onopen = w.ws.onmessage = w.ws.onclose = null; try { w.ws.close(); } catch {} }
function earlyWS() {
  if (S.live || document.hidden || (early && early.ws.readyState < 2)) return; earlyDrop(); let ws; try { ws = mkWs(); } catch { return; } const w = (early = { ws, at: 0, ask: 0, t0: Date.now(), iv: 0 });
  const ask = () => { if (early !== w) return; if (document.hidden || w.ask || (Date.now() - w.t0 > 20000 && $('#lobby').hidden)) return earlyDrop(); w.ask = Date.now(); ws.send('{"type":"ping"}'); };
  ws.onopen = () => { w.at = Date.now(); w.iv = setInterval(ask, 8000); }; ws.onmessage = () => { w.at = Date.now(); w.ask = 0; }; ws.onclose = () => { if (early === w) earlyDrop(); };
}
function earlyTake() { const w = early; early = null; if (!w) return null; clearInterval(w.iv); const st = w.ws.readyState; if (!document.hidden && !w.ask && ((st === 0 && Date.now() - w.t0 < 3000) || (st === 1 && Date.now() - w.at < 10000))) return w.ws; early = w; earlyDrop(); return null; }
for (const ev of ['online', 'offline', 'pagehide']) addEventListener(ev, earlyDrop); document.addEventListener('visibilitychange', () => { if (document.hidden) earlyDrop(); else if (!$('#lobby').hidden) earlyWS(); });
function connectWS() {
  clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); if (S.leaving || !S.room || overslept(Date.now())) return; // leaving while a retry was pending must not bring us back into the room
  giveStop(); dropWS(); // never two sockets: the server gives the seat to the newer one, and they would evict each other for ever
  const ws = earlyTake() || mkWs(); S.ws = ws; S.probed = false; S.wsStart = Date.now(); S.wsPingAt = 0; S.wsIn = null; S.wsBusy = S.pingN = S.pongN = 0;
  ws.onopen = () => { if (S.ws !== ws) return; clearTimeout(S.wsOpenT); AN?.hold(); /* (from here on, not from the attempt: as long as there is no connection a timer or a poll is refused with a word, not kept for later) */ sendJoin(); wsPing(); };
  ws.onmessage = (e) => { if (S.ws !== ws) return; S.wsPingAt = 0; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'joined' && m.token) { if (m.ice?.list?.length && !S.iceP) { S.ice = S.noQuery ? plainUrls(m.ice.list) : m.ice.list; S.iceAt = Date.now(); S.iceTtl = m.ice.ttl || 0; if (m.ice.max) S.maxPeers = m.ice.max; } iceAfterJoin(m.token); } if (S.iceGate) S.iceGate.then(() => S.ws === ws && onWS(m)); else onWS(m); };
  ws.onclose = () => { if (S.ws === ws) wsRetry(); }; if (ws.readyState === 1) { ws.onopen(); const at = S.wsPingAt; setTimeout(() => { if (S.ws === ws && at && S.wsPingAt === at) wsRetry(true); }, 2500); } // (opened in the lobby: if nothing at all comes back, the network changed under it, and a new one is tried at once)
  S.wsOpenT = setTimeout(() => { if (S.ws === ws && ws.readyState === 0) wsRetry(); }, Math.min(4000 + 2000 * S.wsTries, 10000)); // on a dead network a connection attempt can hang for minutes; a slow link gets more time with every try
}
function wsRetry(now) { // most drops are blips and the server keeps our seat for 30 s: first retry almost at once, then back off to 5 s
  clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); dropWS(); if (S.leaving) return;
  if (S.wsTries++ === 0) S.wsLostT = setTimeout(() => { S.wsLost = true; toast({ icon: 'alert', text: t('wsLost'), dwell: 4000 }); }, 1500); // a blip that heals at once needs no message
  S.wsTimer = setTimeout(connectWS, now ? 0 : Math.min(250 * 2 ** Math.min(S.wsTries - 1, 6), 5000) * (0.7 + Math.random() * 0.6));
}
const wsSend = (m) => S.ws?.readyState === 1 && (S.ws.send(JSON.stringify(m)), true);
function wsPing() { if (!wsSend({ type: 'ping' })) return; S.pingN++; if (!S.wsPingAt) S.wsPingAt = Date.now(); } // wsPingAt = the oldest ping that nothing has come back for; wsBusy = until then a picture may still be on its way over a slow line, and the pings wait behind it
const slept = () => { if (S.sfuMode && S.sfuUp) restartSfu(); }; // a laptop that was shut for half a minute: the group server still answers, but has forgotten our voice and picture
const LONG_AWAY = 15 * 60000; // shut (or locked) for so long: the call went on or ended without this page, and in the same room there may be somebody else's lesson by now. It does not walk back in by itself with its camera on; one tap leads back
function overslept(now) { // true: nothing is to be connected now
  if (S.wakeT) return true; const gap = now - (S.beatAt || now); if (gap < LONG_AWAY || !S.entered || S.leaving) return false; S.beatAt = now; const n = S.pongN, up = S.ws?.readyState === 1;
  const out = () => { S.wakeT = 0; if (S.leaving || !S.live) return; if (up && S.pongN > n) { if (!S.ws || S.ws.readyState > 1) connectWS(); return; } if (S.talkAt) { S.talkMs += Math.max(0, now - gap - S.talkAt); S.talkAt = 0; } S.startedAt += gap; leave(false); };
  S.wakeT = setTimeout(out, up ? 1500 : 0); if (up) wsPing(); return true; // (an answer: the page was there all the time and only its clock was set)
}
function wsProbe(net, ms = 1500) { // the network (net) or the page just came back: find out now whether signalling still works, not when a timer gets round to it
  if (S.leaving || !S.live || !S.room) return; const ws = S.ws, now = Date.now(); if (overslept(now)) return; if (!net && now - (S.probeAt || 0) < 1000) return; S.probeAt = now;
  if (!ws || ws.readyState > 1 || (ws.readyState === 0 && (net || now - S.wsStart > 1500))) return connectWS(); // an attempt begun on the old network may hang: start over
  if (ws.readyState !== 1) return; { const gap = now - (S.beatAt || now); if (gap > 12000) { S.beatAt = now; if (gap > 25000) slept(); return wsRetry(true); } } // the page was frozen (phone locked, app in the background): that socket is almost certainly dead, do not spend time asking it
  S.probed = true; wsPing(); const at = S.wsPingAt;
  setTimeout(() => { if (S.ws === ws && S.wsPong && S.wsPingAt && S.wsPingAt === at && (net || Date.now() > S.wsBusy)) wsRetry(true); }, ms);
}
setInterval(() => { // heartbeat: browsers hide protocol pings, and a socket whose network is gone looks open for a long time. A ping unanswered for two rounds (8 s), or a page that was frozen -> replace the socket at once (the seat is resumed, the call stays up)
  if (S.leaving || !S.live || !S.room || overslept(Date.now())) return; const now = Date.now(), gap = now - (S.beatAt || now), froze = gap > 12000 && document.visibilityState === 'visible'; S.beatAt = now; if (froze && gap > 25000) slept();
  if (S.ws?.readyState === 1) { if (froze || ((S.wsPong || now - S.wsStart > 12000) && S.wsPingAt && now - S.wsPingAt > 7000 && now > S.wsBusy)) wsRetry(true); else { wsPing(); heal(); } }
  if (iceStale() && Date.now() > S.iceNext && !S.iceP) fetchIce().then((ok) => ok && !S.leaving && upgradeIce());
}, 4000);
// A newer build is out: friends keep old tabs open for days. The server names its build (a hash of the assets) in the page itself, in 'joined' and at /api/version; this page asks again on every (re)connect
// and every five minutes while it is on screen. It only says so, calmly and until it is dealt with: a reload in the middle of a call is the person's decision, never ours.
const ver = { seen: '', mine: (document.querySelector('meta[name="glass-build"]')?.content || '').replace(/^__BUILD__$/, ''), item: null, at: Date.now() };
function verSeen(b) {
  if (typeof b !== 'string' || !b) return; ver.seen = b; if (!ver.mine) { ver.mine = b; return; } // a page that does not know its own build takes the first one it hears as its own
  if (b === ver.mine) return; newVersionToast();
}
// need: something of the call cannot be opened by this old page (1: a part of it was refused, 2: a key was pressed for it). Then it is said in the simple view too
function newVersionToast(need = 0) { if (S.simple && S.live && !need) return; if (!S.live) need = 0; if (ver.item && pile.includes(ver.item)) { if (need < 2 && ver.need >= need) return; dismiss(ver.item, true); } ver.need = need; ver.item = toast({ icon: 'reset', html: `<b>${esc(t('verNew'))}.</b> ${esc(t(need ? 'verNeed' : S.live ? 'verHint' : 'verHome'))}`, sticky: true, keep: true, actions: [{ label: t('verGo'), primary: true, run: () => { chatKeep(); location.reload(); } }] }); }
let probing = null; const staleProbe = (url) => (probing = fetch(url, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.status === 409) { ver.old = true; newVersionToast(1); } else verCheck(); }, () => {})); // did that module fail because this page is an older build (409), or for some other reason (the network)?
addEventListener('gc-stale', (e) => staleProbe(e.detail || '/api/version')); // a module of another build was refused (the server answers 409 to a stale page): see public/fx.js and anLoad
const noLoad = async (k = 'gmNoLoad', dwell = 4000) => { await Promise.race([probing, sleep(1500)]); if (ver.old || (ver.seen && ver.seen !== ver.mine)) newVersionToast(2); else toast({ kind: 'err', icon: 'alert', text: t(k), dwell }); }; // a part of the page did not come: "check the connection" is no help when the page is simply too old for it
async function verCheck() { ver.at = Date.now(); try { const r = await fetch('/api/version', { cache: 'no-store' }); if (r.ok) verSeen((await r.json()).build); } catch {} }
setInterval(() => { if (!document.hidden) verCheck(); }, 5 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ver.at > 5 * 60e3) verCheck(); });
verCheck();
const livesOn = (p) => !!p.pc && pcUp(p.pc) && performance.now() - (p.rxAt || -1e9) < 1500; // something of them arrives right now
const seatOf = (p) => ({ state: p.state, n: p.n, v: p.v, away: p.away }); // what the server told us about a participant (kept when its connection is rebuilt)
function onWS(m) {
  if (m.type === 'echo') { const e = S.echo; if (e?.n === m.n) { const d = performance.now() - e.at; e.n = 0; e.mute = false; e.a.push(d); e.low = Math.min((e.low ?? 1e9) + 1, d); } return; }
  if (m.type === 'pong') { S.wsPong = true; S.pongN++; if (S.wsBusy && S.pongN > S.busyN) S.wsBusy = 0; if (outbox.size) outHeard(); if (S.netChanged || S.probed) { S.probed = false; heal(); } }
  else if (m.type === 'joined') {
    S.pgSrc = !!m.src; if (m.moved) { S.move = null; if (m.name) { S.name = m.name; const me = tiles.get('self'); if (me) setTileName(me, m.name); } }
    S.quietUntil = performance.now() + 700; E.off(m.eng === 0 || localStorage.getItem('gc-engine') === '0'); verSeen(m.build); S.hostId = m.host; S.hostW = !!m.hw; S.cr = !!m.cr; if (m.n) S.seatN = m.n; S.seatC = Number.isInteger(m.c) ? m.c : undefined; updateHost(); S.playOn = m.play === true; S.filmOk = m.film === true; annotCaps(m.annot !== false); if (m.token) { S.token = m.token; try { sessionStorage.setItem('gc-token', m.token); } catch {} if (S.room) tokSet(S.room, m.token); }
    { const kn = pile.filter((p) => p.o.knock); if (kn.length) { for (const p of kn) p.old = true; setTimeout(() => kn.forEach((p) => p.old && dismiss(p, true)), 1500); } } // (who gave up while this page had no connection: the server names those who still wait)
    if (!S.seat) chatTake(); S.chatBack = S.seat; S.wsIn = S.ws; outFlush(); setTimeout(picLoad, 0); // (chatBack: this page was in the room already, so what the history adds was said while it was away)
    if (S.seat) { if (m.resumed) GM?.back(); else playGone(); }
    S.passNew = !S.seat && !m.resumed && !!S.pass; S.protCheck = true; if (S.passNew && S.cr && m.host === S.id) S.prot = { locked: false, approve: false, allowed: [], ...S.prot, pass: S.pass }; // the creator's own password is part of the protection it may have to restore
    const kept = S.seat && !m.resumed && !m.moved && !m.sfu && !S.sfuMode ? [...peers.values()].filter((p) => p.v >= 9 && livesOn(p)) : []; // (the server started again and knows nobody any more; the direct connections never went through it)
    S.seat = true; S.newId = false; S.wsTries = 0; clearTimeout(S.wsLostT); if (S.wsLost) { S.wsLost = false; toast({ text: t('wsBack'), dwell: 2600 }); }
    // Catch up with what happened while the socket was away. A connection survives only if the server kept our seat AND the other side is still the same page in the same mode
    // (n = its seat number). Everything else is closed here and built again below, which is exactly what the other side does at its end.
    const ros = new Map(m.peers.map((r) => [r.id, r])), sfu = !!m.sfu, pin = S.pin;
    for (const p of kept) { p.keptAt = performance.now(); clearTimeout(p.waitT); p.waitT = ros.has(p.id) ? 0 : setTimeout(() => { p.waitT = 0; if (peers.get(p.id) === p) onWS({ type: 'peer-left', id: p.id }); }, 15000); }
    for (const [id, p] of [...peers]) { const r = ros.get(id); if (kept.includes(p)) continue; if (!r || !!p.pc === sfu || (r.n != null && p.n != null && r.n !== p.n) || !(m.resumed || (sfu && p.sfuMode))) closePeer(id); }
    for (const p of kept) if (ros.has(p.id)) sendSignal(p.id, { kept: 1 });
    if (sfu !== S.sfuMode) { S.sfuMode = sfu; if (!sfu) sfuDown(); } // the room changed mode during the gap
    for (const r of m.peers) {
      const p = sfu ? createSfuPeer(r.id, r.name, r.sfu || null) : createPeer(r.id, r.name, 0, r.v || 0); Object.assign(p, { n: r.n, v: r.v || 0, away: !!r.away }); if (p.waitT) { clearTimeout(p.waitT); p.waitT = 0; } if (r.state) p.state = r.state;
      if (r.name && r.name !== p.name) { p.name = r.name; const tl = tiles.get(r.id); tl && setTileName(tl, r.name); } renderPeerState(p);
    }
    if (sfu) { // big room: everyone talks through the SFU. Ours is started now if it is not there (also when a retry was waiting for the network), and replaced if it belongs to a seat we no longer hold
      if (!S.sfu) startSfu(); else if (S.sfu.peerId !== S.token) restartSfu(); else { if (S.sfuUp) wsSend({ type: 'sfu-publish', sessionId: S.sfu.sessionId }); for (const p of peers.values()) pullPeer(p); }
    }
    else heal(true);
    if (S.sharing && sfu) routeVideo(); // (who is in the room decides whether the screen may leave the camera line)
    pinBack(pin); refreshTileNames(); broadcastState(); enterCall();
  } else if (m.type === 'an') onAn(m);
  else if (m.type === 'caps') annotCaps(m.annot !== false);
  else if (m.type === 'peer-joined') {
    if (m.src) S.pgSrc = true;
    const pin = S.pin, old = peers.get(m.id); if (old?.waitT && m.n != null) { clearTimeout(old.waitT); old.waitT = 0; if (!m.np && livesOn(old)) { old.n = m.n; old.keptAt = performance.now(); sendSignal(m.id, { kept: 1 }); } else old.n = -1; /* (the new server counts the seats from one again: the same number says nothing) */ } if (old && m.n != null && old.n !== m.n) { if (m.mv) keepFace(m.id); closePeer(m.id, !!m.mv); } // the same person as a new page: the old connection leads nowhere (mv: they went on from another device, their place and their last picture stay until the new one arrives)
    const p = S.sfuMode ? createSfuPeer(m.id, m.name) : createPeer(m.id, m.name, 0, m.v || 0); p.n = m.n; p.v = m.v || 0; if (S.sfuMode) applySfuQuality(); /* (the ceilings depend on how many there are) */ if (pin === m.id) pinBack(pin); refreshTileNames(); if (!m.mv) live(t('liveJoined', { name: m.name })); if (!m.mv && (!old || old.n !== m.n)) { sysLine(t('chatJoined', { name: m.name })); snd('join'); } callNews(); xfPeerBack(m.id, !!(m.np || m.mv)); AN?.P.again(m.id); if (S.sharing && S.sfuMode) routeVideo(); broadcastState();
  }
  else if (m.type === 'peer-left') { const p = peers.get(m.id); if (p && !m.end) presenterGone(p, 15000); if (p) { live(t('liveLeft', { name: p.name })); sysLine(t('chatLeft', { name: p.name })); snd('leave'); } if (chatTyping.delete(m.id)) paintTyping(); S.byeId = m.id; closePeer(m.id); callNews(); refreshTileNames(); xfPeerGone(m.id); AN?.P.peerGone(m.id); if (S.sharing && S.sfuMode) { routeVideo(); broadcastState(); } }
  else if (m.type === 'peer-away' || m.type === 'peer-back') { // their socket is gone for the moment: the tile and its media stay, marked "reconnecting"
    const p = peers.get(m.id); if (!p) return; p.away = m.type === 'peer-away'; p.awayT = p.away ? Date.now() : 0; if (p.away) { presenterGone(p); setTimeout(() => { if (p.away && S.live) dispatchEvent(new Event('gc-call')); }, 4300); } else dispatchEvent(new Event('gc-call')); renderPeerState(p); if (!p.away && p.pc) heal(true, p); if (!p.away) AN?.P.again(m.id);
  }
  else if (m.type === 'move') IV?.onCode(m); else if (m.type === 'moved') onMoved(m);
  else if (m.type === 'gm') gameMsg(m); else if (m.type === 'wt') filmMsg(m); else if (m.type === 'gp') photoMsg(m);
  else if (m.type === 'pg') AN?.P.onRelay(String(m.from), m.x);
  else if (m.type === 'signal') { if (m.data && typeof m.data === 'object' && m.data.pgs) AN?.P.onSignal(String(m.from), m.data.pgs); else if (m.data && typeof m.data === 'object' && m.data.xf) onXf(String(m.from), m.data.xf); else onSignal(m.from, m.data); }
  else if (m.type === 'sfu-peer') { const p = peers.get(m.id); if (!p || !S.sfuMode) return; if (p.sfuInfo && p.sfuInfo.sessionId !== m.sessionId) { S.sfu?.dropOwner(m.id); p.got = new Set(); p.busy = new Set(); p.wait?.clear(); p.tries = 0; } p.sfuInfo = { sessionId: m.sessionId }; pullPeer(p); }
  else if (m.type === 'sfu-mode') { m.on ? enterSfu() : leaveSfu(); }
  else if (m.type === 'sfu-alone') { if (Date.now() - (S.aloneAt || 0) > 180000) { S.aloneAt = Date.now(); toast({ kind: 'err', icon: 'alert', text: t('sfuAlone'), dwell: 15000 }); } }
  else if (m.type === 'meta') {
    const p = peers.get(m.from); if (!p) return; if (m.name) { p.name = m.name; const tl = tiles.get(m.from); tl && setTileName(tl, m.name); refreshTileNames(); }
    if (m.state) { const prev = p.state; p.state = m.state; presenterBack(p); if (m.state.sharing && !prev.sharing) p.shAt = performance.now(); renderPeerState(p); if (p.sfuMode) { if (['mic', 'cam', 'cm', 'sharing', 'sv', 'sl', 'nm', 'ns'].some((k) => prev[k] !== p.state[k])) { p.wait?.clear(); p.tries = 0; } pullPeer(p); } if (m.state.hand && !prev.hand) { live(t('liveHandOther', { name: p.name })); snd('hand'); const tl = tiles.get(m.from); if (document.fullscreenElement) toast({ icon: 'hand', text: t('liveHandOther', { name: p.name }), dwell: 6000 }); else if (deskMode && tl?.el.closest('.dk-faces')) tl.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } if (prev.hand && !m.state.hand) live(t('liveHandLow', { name: p.name })); if (prev.sharing && !m.state.sharing) live(t('liveShareEnd', { name: p.name })); if (m.state.rec && !prev.rec) toast({ icon: 'rec', text: t('recStarted', { name: p.name }), dwell: 4000 }); }
  } else if (m.type === 'chat') { if (!m.k && String(m.from) === S.id) outOk([...outbox].find(([, o]) => o.m.type === 'chat' && o.ws === S.ws && !o.m.img === !m.img && !o.m.file === !m.file && (m.img || m.file || o.m.text === m.text))?.[0]); addChat(m); } // (an older server, after a step back, returns one's own message without its mark: known by its kind and text, or it would stand there as "not sent" too)
  else if (m.type === 'chat-rx') onChatRx(m); else if (m.type === 'chat-react') onChatReact(m);
  else if (m.type === 'chat-ok') outOk(m.k); else if (m.type === 'chat-no') outNo(m);
  else if (m.type === 'chat-edit') { if (m.from === S.id) outbox.delete('chat-edit' + m.id); onChatEdit(m); } else if (m.type === 'chat-del') { if (m.from === S.id) { outbox.delete('chat-edit' + m.id); outbox.delete('chat-del' + m.id); } onChatDel(m); } else if (m.type === 'chat-history') onChatHistory(m); else if (m.type === 'typing') onTyping(m);
  else if (m.type === 'react') { floatEmoji(m.from, m.emoji); const p = peers.get(m.from), now = Date.now(); if (p && now - (p.reactAt || 0) > 8000) { p.reactAt = now; live(t('liveRx', { name: p.name, e: m.emoji })); } } // (a shower of hearts is said once)
  else if (m.type === 'cr') { S.cr = !!m.on; if (!S.cr) dropKnocks(); else if (S.token) tokSet(S.room, S.token); updateHost(); toast({ icon: m.tab && !m.on ? 'alert' : 'check', text: t(m.tab ? (m.on ? 'crHere' : 'crThere') : m.on ? 'giveGot' : 'giveDone'), dwell: 6000 }); }
  else if (m.type === 'host') { S.hostId = m.id; S.hostW = !!m.w; updateHost(); if (m.id === S.id) protCheck(true); else if (!S.cr) dropKnocks(); }
  else if (m.type === 'room-info') { S.roomInfo = m; layout(); if (S.passNew) { S.passNew = false; if (S.cr && S.hostId === S.id) { S.protCheck = false; wsSend({ type: 'protect', pass: S.pass }); } else if (!m.hasPass) toast({ icon: 'alert', text: t('passNone'), dwell: 7000 }); } /* (the server takes the password of the first one who comes; into an own room with somebody in it already it was typed for nothing) */ protCheck(); }
  else if (m.type === 'protect-state') { S.protGot = true; if (!$('#protNames').dataset.dirty) $('#protNames').value = (m.allowed || []).join(', '); }
  else if (m.type === 'need-pass') askPass(m.bad);
  else if (m.type === 'mod') onMod(m);
  else if (m.type === 'mod-denied') toast({ icon: 'alert', text: t(m.what === 'short-pass' ? 'passShort' : m.what === 'kick' ? 'modNoKick' : m.what === 'board' ? 'boardHostOnly' : m.what === 'admit' ? 'modNoAdmit' : m.what === 'muteall' ? 'modNoMuteAll' : 'modNoProtect'), dwell: 5000 });
  else if (m.type === 'removed') { S.removed = true; leave(true, 'deniedRemoved'); }
  else if (m.type === 'waiting') { if (m.token) { S.token = m.token; try { sessionStorage.setItem('gc-token', m.token); } catch {} } paintArt($('#doorArt'), 'door', scene('s/door')); { const p = $('#waitWrap .face-lede'); p.dataset.i18n = m.early ? 'waitEarly' : 'waitNote'; p.textContent = t(p.dataset.i18n); } atDoor(); lobbyFace('wait'); } // (away for so long that the host has to let them in again: said, not "reconnecting")
  else if (m.type === 'knock') addKnock(m.id, m.name); else if (m.type === 'knock-cancel') dropKnock(m.id);
  else if (m.type === 'cap') showCaption(m.from, m.name, m.text, m.final);
  else if (m.type === 'snap') { const k = 'snap:' + m.from, now = Date.now(); if (!((S.rxT ||= {})[k] > now - 6000)) { S.rxT[k] = now; toast({ icon: 'snap', text: t('snapTaken', { name: m.name }), dwell: 4000 }); } } // (one notice per person per 6 s)
  else if (m.type === 'full') leave(true, 'noteFull');
  else if (m.type === 'denied' && m.reason === 'move') { const room = S.room; S.move = null; S.id = uid(); try { sessionStorage.setItem('gc-id', S.id); } catch {} leave(true); toast({ icon: 'alert', text: t('mvOld'), dwell: 9000 }); if (room) goRoom(room); } // (the code was used or has run out: the ordinary lobby)
  else if (m.type === 'denied' && m.reason === 'taken' && !S.newId) { S.newId = true; S.token = tokGet(S.room) || ''; S.seat = false; S.id = uid(); try { sessionStorage.removeItem('gc-token'); sessionStorage.setItem('gc-id', S.id); } catch {} sendJoin(); } // (this page still carries the number of a seat that is not its own, or the answer that gave it a new token was lost on the way: a new number, once)
  else if (m.type === 'denied') { if (m.reason === 'other-tab' || m.reason === 'taken') { S.token = ''; try { sessionStorage.removeItem('gc-token'); } catch {} } leave(true, { locked: 'noteLocked', 'not-allowed': 'deniedNames', 'too-many': 'deniedMany', removed: 'deniedRemoved', 'weak-pass': 'deniedWeak', taken: 'deniedTaken', 'other-tab': 'deniedOther', rejected: ((S.knockRoom = S.room), 'noteDeclined') }[m.reason] || 'noteLocked'); }
}
// ---------------- SFU mode (big rooms, Cloudflare Realtime SFU) ----------------
function createSfuPeer(id, name, info = null, from = null) {
  const have = peers.get(id); if (have) { if (info && have.sfuInfo && have.sfuInfo.sessionId !== info.sessionId) { S.sfu?.dropOwner(id); have.got = new Set(); have.busy = new Set(); have.wait?.clear(); have.tries = 0; } if (info) have.sfuInfo = info; return have; } // a new session of theirs (learnt after a socket gap): what we pulled from the old one is dead
  const peer = { id, name, sfuMode: true, sfuInfo: info, got: new Set(), busy: new Set(), wait: new Set(), tries: 0, state: { mic: true, cam: true }, stream: from?.stream || new MediaStream(), shStream: from?.shStream || new MediaStream(), held: !!from, stats: {} };
  peers.set(id, peer); const tile = tiles.get(id) || makeTile(id, name, false); if (tile.video.srcObject !== peer.stream) tile.video.srcObject = peer.stream; renderPeerState(peer); layout(); return peer;
}
// A new track takes the place of whatever of its kind the tile still holds. A stream that keeps an ended track next to a live one shows nothing new (Chrome), and the level meter and
// the spatial route would stay on the dead one: after every rebuilt connection the tile would be a frozen frame without a voice.
// iPhone: the voice of a person has a player of its own. When the app is put away or the phone is locked, iOS stops every player that shows a picture, and our voice used to come out of the video of the tile: it went on only while
// our own microphone was running (WebKit: MediaSessionManagerIOS.mm, resetRestrictions; HTMLMediaElement.cpp, shouldOverrideBackgroundPlaybackRestriction). A player without a picture is under no such rule, and it keeps the page awake.
// It is not in the page (a player that is moved about in it stops for a moment); the video of the tile is muted and only shows.
const OWN_VOICE = IS_IOS, voiceOf = (tile) => tile.voice || tile.video, soundsOf = (tile) => [tile.video, ...(tile.voice ? [tile.voice] : []), ...tile.el.querySelectorAll('audio')];
function ownVoice(tile, tr) { if (!OWN_VOICE || tile.isSelf) return; const a = (tile.voice ||= new Audio()); a.autoplay = true; a.srcObject = new MediaStream([tr]); a.muted = false; tile.video.muted = true; playTile({ video: a }); }
function dropVoice(tile) { const a = tile.voice; if (!a) return; tile.voice = null; a.pause(); a.srcObject = null; tile.video.muted = !!tile.isSelf; }
function takeTrack(peer, tile, tr) {
  for (const o of peer.stream.getTracks()) if (o.kind === tr.kind && o !== tr) peer.stream.removeTrack(o);
  peer.stream.addTrack(tr); tr.addEventListener('ended', () => { try { peer.stream.removeTrack(tr); } catch {} }, { once: true });
  if (tr.kind === 'audio') { unrouteSpatial(tile); ownVoice(tile, tr); routeSpatial(tile); S.rec?.addAudio(tr); tile.stopLevel?.(); tile.stopLevel = makeLevel(new MediaStream([tr]), (l) => speakLevel(tile, l), peer.aRecv && (() => peer.aRecv.getSynchronizationSources()[0]?.audioLevel)); }
  playTile(tile);
}
const spkSet = () => { const d = S.devices.spk || ''; for (const tl of tiles.values()) for (const el of soundsOf(tl)) if (!tl.isSelf && el.setSinkId) el.setSinkId(d).catch(() => {}); S.audioCtx?.setSinkId?.(d)?.catch?.(() => {}); FM?.sound?.(); }; // voices, the sound of a shared window, spatial sound, a film: all to the speaker that was chosen
function shareSound(tile, tr) { tile.el.querySelectorAll('audio').forEach((a) => a.remove()); const a = document.createElement('audio'); a.autoplay = true; a.srcObject = new MediaStream([tr]); if (S.devices.spk && a.setSinkId) a.setSinkId(S.devices.spk).catch(() => {}); tile.el.appendChild(a); a.play().catch(() => {}); S.rec?.addAudio(tr); } // screen-share sound plays next to the voice
function onSfuTrack(e, { owner, name }) {
  const peer = peers.get(owner), tile = tiles.get(owner); if (!peer || !tile) return;
  if (name === 'share') shareSound(tile, e.track); else if (name === 'sharel') { peer.lowTr = e.track; if (scrNow(peer) === 'sharel') takeSoon(peer, e.track, () => takeShare(peer, e.track)); } else if (name === 'sharev' && peer.low === 'try') peer.bigTr = e.track; /* (shown once its pictures come, see scrFit) */ else if (name === 'sharev') takeSoon(peer, e.track, () => takeShare(peer, e.track)); else takeSoon(peer, e.track, () => takeTrack(peer, tile, e.track));
}
function takeShare(peer, tr) { // the screen picture of a person whose screen has its own line (mesh: 4th m-line; SFU: 'sharev'): one stream per person, shown by its own tile
  for (const o of peer.shStream.getTracks()) if (o !== tr) peer.shStream.removeTrack(o);
  peer.shStream.addTrack(tr); tr.addEventListener('ended', () => { try { peer.shStream.removeTrack(tr); } catch {} if (peers.get(peer.id) === peer) renderPeerState(peer); }, { once: true });
  renderPeerState(peer); const sc = screens.get(peer.id); if (sc) playTile(sc); // (the picture is here: only now does the screen count as shown)
}
const wantedTracks = (peer) => ['mic', ...((peer.state.sv ? peer.state.cm : peer.state.cam) !== false && !(peer.thin && !(peer.state.sharing && !peer.state.sv)) ? ['cam'] : []), ...(peer.state.sharing ? ['share'] : []), ...(peer.state.sharing && peer.state.sv ? [...(peer.low === 'on' ? [] : ['sharev']), ...(peer.low && peer.state.sl ? ['sharel'] : [])] : [])]; // (an older sharer's camera line carries its screen: 'cam' stays wanted)
async function pullPeer(peer) { // pull whatever the peer is currently sending
  if (!S.sfu || !S.sfuReady || !peer.sfuInfo) return; const sfu = S.sfu, wait = (peer.wait ||= new Set());
  const todo = wantedTracks(peer).filter((n) => !peer.got.has(n) && !peer.busy.has(n) && !wait.has(n)); if (!todo.length) return; todo.forEach((n) => peer.busy.add(n));
  const sid = peer.sfuInfo.sessionId, busy = peer.busy; let res, err; try { await S.sfuReady; res = await sfu.pull(sid, peer.id, todo, wantedLayer(peer)); } catch (e) { err = e; res = { ok: [], failed: todo }; console.warn('pull', e.message); }
  if (S.sfu !== sfu || peers.get(peer.id) !== peer) return; // that session of ours is gone: what it pulled says nothing about the new one
  if (peer.sfuInfo?.sessionId !== sid) { todo.forEach((n) => busy.delete(n)); return pullPeer(peer); } // their session changed while we pulled: those tracks are dead, pull the new ones
  todo.forEach((n) => peer.busy.delete(n)); res.ok.forEach((n) => peer.got.add(n));
  if (err && !err.lost && err.status !== 429 && ++sfu.errs >= 3) return restartSfu(1); // the SFU keeps refusing this session (it may have dropped it): a new one, for us alone
  const again = res.failed.filter((n) => wantedTracks(peer).includes(n)); if (!again.length) { if (!wait.size) peer.tries = 0; return; }
  // Not there (yet): the SFU has a track only once its owner sends packets. Ask again, soon at first, then every 8 s for as long as the track is wanted. Someone who only listens
  // (no microphone, camera off) never has anything to pull: that says nothing about the SFU and must never take the whole room off it.
  again.forEach((n) => wait.add(n)); const none = [...wait].every((n) => (n === 'mic' && peer.state.nm) || (n === 'share' && peer.state.ns)); // (they say so themselves: no microphone, no sound of the window. Asked for again now and then only: a class of 16 with four listeners kept the server busy all lesson long)
  const k = (peer.tries = (peer.tries || 0) + 1); clearTimeout(peer.pullT); peer.pullT = setTimeout(() => { wait.clear(); pullPeer(peer); }, none ? 45000 : k < 10 ? 400 + k * 600 : 8000);
}
// ---- simulcast: each tile asks the SFU for the layer that fits it (f = the full picture, h = half, q = a quarter of its size)
// Which layer a tile of tw x th CSS px needs from a camera whose full picture is sw x sh (the picture covers the tile, so the tighter side decides). cur = the layer it has now:
// the borders move 10 % away from it, so a size next to a border does not flip back and forth.
function layerFor(tw, th, sw, sh, dpr, cur) {
  const s = Math.max((tw * dpr) / sw, (th * dpr) / sh), T = [0.31, 0.62]; let k = 'qhf'.indexOf(cur); if (k < 0) return s > T[1] ? 'f' : s > T[0] ? 'h' : 'q';
  while (k < 2 && s > T[k] * 1.1) k++; while (k > 0 && s < T[k - 1] * 0.9) k--; return 'qhf'[k];
}
const inPip = () => !!MW?.isOpen() || !!document.pictureInPictureElement || [...tiles.values()].some((x) => x.video.webkitPresentationMode === 'picture-in-picture');
function wantedLayer(peer) {
  const tl = tiles.get(peer.id); if (!tl) return 'h'; if (S.scrTight > performance.now() && !(peer.state.sharing && !peer.state.sv)) return 'q'; /* a shared screen does not fit beside the faces here: they give way first */ if (document.hidden && !S.rec && !inPip()) return 'q'; /* nobody is looking */ if (document.hidden && MW?.isOpen()) return 'h'; // (only the small window is seen)
  if (peer.state.sharing && !peer.state.sv) return 'f'; // a screen on the camera line is read, not watched: never a reduced copy (a screen with its own line has no layers; the face tile is sized like any other)
  // The tile is measured at its largest since the last real change of the layout: the panels hide and come back all the time and the tiles grow and shrink with them, which must not switch layers.
  const v = tl.video, box = v?.clientWidth > 0 && v.clientHeight > 0 ? v : tl.el /* (a picture that stands whole is smaller than its window) */, tw = (tl.bigW = Math.max(tl.bigW || 0, box.clientWidth)), th = (tl.bigH = Math.max(tl.bigH || 0, box.clientHeight)), cr = peer.state.camRes;
  const short = cr ? Math.max(180, Math.min(cr[0], cr[1])) : 1080, ar = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : cr && cr[0] && cr[1] ? cr[0] / cr[1] : 16 / 9; // their camera as they report it, its shape as it arrives (a phone held upright sends an upright picture)
  const sw = ar >= 1 ? short * ar : short, sh = ar >= 1 ? short : short / ar;
  const k = layerFor(tw, th, sw, sh, Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 2 : 2.5), S.sfu?.layer.get(peer.id)); // a 3x phone screen gains nothing visible from 1080p in a tile, but pays for decoding it
  return peer.rxCap && k === 'f' ? 'h' : k; // (rxCap: this device cannot keep up, see rxHeat)
}
function adaptLayers(now) { // now === true: without the wait (the page is in front again)
  if (!S.sfu || !S.sfuMode) return; const at = performance.now(), list = [];
  for (const p of peers.values()) {
    if (!p.sfuMode || !p.got?.has('cam')) continue; const want = wantedLayer(p), cur = S.sfu.layer.get(p.id) || 'h';
    if (want === cur) { p.layerWant = null; continue; }
    if (p.layerWant !== want) { p.layerWant = want; p.layerSince = at; } // up or down, a switch waits until the tile has wanted the same layer for a second: every switch costs the sender a key frame
    if (now === true || at - p.layerSince >= (document.hidden ? 5000 : 900)) { list.push({ id: p.id, want, ...weightOf(p, at) }); p.layerWant = null; } // (a glance at another tab is not worth two switches)
  }
  if (list.length) { S.sfu.setLayers(list.sort((a, b) => b.w - a.w || a.hush - b.hush)); for (const x of list) sendHint(peers.get(x.id), at); } // (all of them in one go, whoever counts most first)
}
setInterval(adaptLayers, 1000);
// The group server forgets a line that has carried nothing for half a minute, and then only a whole new session helps: every screen that was shown later than that cut everybody's voice for a second or two.
// So an idle line carries something tiny: a dark picture once a second, a silent sound. Nobody pulls it, it costs a few kbit/s upwards.
let standCv = null; function standIn(kind) {
  try {
    if (window.__noStand) return null;
    if (kind === 'share') { if (S.audioCtx?.state !== 'running') return null; if (S.standAu?.context !== S.audioCtx) { const c = S.audioCtx, g = c.createGain(), o = c.createConstantSource(); S.standAu = c.createMediaStreamDestination(); g.gain.value = 0; o.connect(g); g.connect(S.standAu); o.start(); } /* (a destination with nothing connected sends nothing at all) */ return S.standAu.stream.getAudioTracks()[0].clone(); }
    if (!standCv) { standCv = document.createElement('canvas'); standCv.width = 320; standCv.height = 180; const g = standCv.getContext('2d'); let k = 0; const paint = () => { g.fillStyle = (k ^= 1) ? '#000' : '#010101'; g.fillRect(0, 0, 320, 180); }; paint(); setInterval(() => S.sfu && paint(), 1000); standCv.st = standCv.captureStream(2); }
    return standCv.st.getVideoTracks()[0].clone();
  } catch { return null; }
}
// The last picture of a capture that the browser has stopped (the shared window is minimised, the camera was taken away), painted once a second so that its line stays alive (Sfu.keepLines). null: there is no picture of it.
function stillOf(kind) {
  const v = kind === 'cam' ? tiles.get('self')?.video : S.shareEl; if (window.__noStand || !v?.videoWidth || (S.frozen && kind !== 'cam') || (kind === 'cam' && document.visibilityState === 'hidden' && IS_IOS)) return null;
  try { const c = document.createElement('canvas'), o = document.createElement('canvas'); c.width = o.width = v.videoWidth; c.height = o.height = v.videoHeight; o.getContext('2d').drawImage(v, 0, 0); const g = c.getContext('2d', { alpha: false }), paint = () => g.drawImage(o, 0, 0); paint(); const tr = c.captureStream(5).getVideoTracks()[0], tm = setInterval(paint, 500), stop = tr.stop.bind(tr); tr.contentHint = kind === 'cam' ? '' : 'detail'; tr.stop = () => { clearInterval(tm); stop(); }; return tr; } catch { return null; }
}
function startSfu() {
  if (S.sfu) return; clearTimeout(S.sfuRetryT); S.sfuRetryT = null; S.sfuUp = false; S.sfuAt = performance.now(); S.sfuTry = (S.sfuTry || 0) + 1;
  const sfu = (S.sfu = new Sfu({ peerId: S.token, ice: S.ice, tune: (sdp) => tuneLocal(sdp, null), tuneAns: tuneAnswer, tuneIn: (sdp, begun) => tuneRemote(sdp, sfu.startK, false, false, begun), onTrack: onSfuTrack, stand: standIn, known: (S.bigOk ||= new Map()),
    onLost: (e) => { console.warn('sfu', e.message); if (S.sfu === sfu) restartSfu(0.5); }, onStale: () => { if (S.sfu === sfu) restartSfu(); }, onState: (st) => {
      if (S.sfu !== sfu) return; clearTimeout(sfu.dcT);
      if (st === 'connected' || st === 'completed') { clearTimeout(S.sfuTimer); if (!S.sfuUp) { S.sfuUp = true; S.sfuTry = 0; sfu.okT = setTimeout(() => { if (S.sfu === sfu) S.sfuBad = 0; }, 20000); applySfuQuality(); setTimeout(() => S.sfu === sfu && wsSend({ type: 'sfu-publish', sessionId: sfu.sessionId }), 700); } }
      else if (st === 'failed') { S.bigOk?.clear(); restartSfu(S.sfuUp ? 0 : 1.5); } // (perhaps another network: what the old one carried proves nothing)
      // The SFU knows no ICE restart and keeps a session that went silent for 30 s only: not waiting the 15-30 s until 'failed', a new session after 3 s
      else if (st === 'disconnected' && S.sfuUp) sfu.dcT = setTimeout(() => { if (S.sfu === sfu && !sfu.sound()) { S.bigOk?.clear(); restartSfu(); } }, 3000);
    } }));
  const k0 = groupOf(sfu, performance.now(), true).k0; sfu.startK = Math.round(k0 < START_K ? Math.max(150, k0 * 0.8) : START_K); // (one value for the whole life of the session)
  sfu.still = stillOf;
  S.sfuReady = (async () => { await freshIce(); sfu.ice = S.ice; await sfu.start(); S.sfuDual = sfuDualOk(); await sfu.publish({ audio: S.audioTrack, video: camTrackFor(null), shareAudio: S.shareAudio, screen: S.sharing && S.sfuDual ? S.screenTrack : null });
    S.sfuDual = sfuDualOk(); for (const [k, tr] of [['mic', S.audioTrack], ['cam', camTrackFor(null)], ['share', S.shareAudio], ['sharev', S.sharing && S.sfuDual ? S.screenTrack : null]]) if ((sfu.real[k] || null) !== (tr || null)) sfu.replace(k, tr || null); // camera or microphone switched while the publish was on its way
    if (S.fxHeld) sfu.mark('cam', false); applySfuQuality(); })();
  S.sfuReady.then(() => { for (const p of peers.values()) pullPeer(p); }).catch((e) => { console.warn('sfu start failed', e.message); if (S.sfu === sfu) restartSfu(e.status && e.status !== 429 && e.status !== 403 ? 1 : e.status ? 0 : 0.5); }); // 429 = the room's request budget (everyone reconnecting at once), not the SFU refusing us
  const late = () => { if (S.sfu !== sfu || S.sfuUp) return; const h = sfu.heldAt ? performance.now() - sfu.heldAt : 1e9; if (h < 12000) { S.sfuTimer = setTimeout(late, 12000 - h); return; } restartSfu(1.5); }; // (told to wait its turn a moment ago: that says nothing about the path)
  clearTimeout(S.sfuTimer); S.sfuTimer = setTimeout(late, window.__sfuTimeout || 15000); // no media path to the SFU
}
function sfuDown() { clearTimeout(S.sfuTimer); clearTimeout(S.sfuRetryT); S.sfuRetryT = null; clearTimeout(S.sfu?.okT); { const u = S.sfu; if (u) shut(() => u.close()); } S.sfu = null; S.sfuReady = null; S.sfuUp = false; }
// Our path to the SFU is broken, or cannot be trusted any more: a new session (the others drop what they pulled from the old one and pull the new one; tiles keep their last frame meanwhile).
// Local first. Offline or without signalling it just tries again (after 1, 2, 4, then every 8 s). The room is told to give the SFU up ('sfu-fail' moves everybody to direct connections)
// only when it keeps failing while the network and signalling are fine. w = how much this failure says about the SFU itself: 0 = nothing (it worked until now),
// 1 = it said no, 1.5 = a session was made but no media path came up in 15 s. Three points without 20 good seconds in between -> give up.
function restartSfu(w = 0) {
  if (!S.sfuMode || S.leaving) return; sfuDown(); for (const p of peers.values()) if (p.sfuMode) { p.got = new Set(); p.busy = new Set(); p.wait = new Set(); p.tries = 0; clearTimeout(p.pullT); }
  if (navigator.onLine !== false && S.ws?.readyState === 1) S.sfuBad = (S.sfuBad || 0) + w;
  if (S.sfuBad >= 3) { S.sfuBad = 0; S.sfuFailAt = Date.now(); wsSend({ type: 'sfu-fail' }); } // (the server decides: a class does not leave the group server because of one network that lets nothing through)
  const n = S.sfuTry || 0, d = Math.max(n ? Math.min(500 * 2 ** n, 8000) : 0, 2000 - (performance.now() - (S.sfuAt || 0)), 0); // (and never two sessions within 2 s)
  S.sfuRetryT = setTimeout(() => { S.sfuRetryT = null; startSfu(); }, window.__sfuFast ? Math.min(d, 300) : d);
}
async function sfuCheck() { if (S.netChanged) { S.bigOk?.clear(); groupForget(); } // the network changed or the page is back in front: is the SFU still there? Asked, not assumed: replacing a healthy session would cut this person off and make everyone pull again
  if (!S.sfuMode || S.leaving || !S.live) return; const sfu = S.sfu; if (!sfu) { if (S.sfuRetryT) startSfu(); return; } // a retry was waiting: now
  if (!S.sfuUp || sfu.checking) return; sfu.checking = true; const a = await sfu.rxBytes(); await sleep(1500); const b = await sfu.rxBytes(); sfu.checking = false;
  if (S.sfu === sfu && (!sfu.sound() || (a != null && b != null && b <= a))) restartSfu(); // nothing at all came in for 1.5 s (on a live link reports and keep-alives arrive several times a second)
}
// From direct connections to the group server and back. The old connections go on carrying voices and pictures until the new ones really bring something: before, everybody was silent for a second or two each time a fourth person came in.
function takeSoon(peer, tr, go) { // a new track takes the place of the old one with its first packet, not with its description
  if (!peer.held || !tr.muted) return go(); let done = false; const f = () => { if (done) return; done = true; if (peers.get(peer.id) === peer && tr.readyState !== 'ended') go(); }, late = () => { if (done) return; if (peer.held && S.moved && tr.muted && peers.get(peer.id) === peer) return void setTimeout(late, 500); f(); }; tr.addEventListener('unmute', f, { once: true }); setTimeout(late, 6000); // (as long as the old connection is kept, it is the one that is heard)
}
function oldGoes(p) { S.moved.pcs.push([p.id, p.pc, p]); const sh = p.shSender, sp = sh?.track && sh.getParameters?.(); if (sp?.encodings?.[0]) { sp.encodings[0].maxBitrate = Math.min(sp.encodings[0].maxBitrate || 1e9, 6e5); sh.setParameters(sp).catch(() => {}); } /* (a screen on its own line as well) */ const v = p.vSender, vp = v?.getParameters?.(); if (vp?.encodings?.[0]) { const e = vp.encodings[0], c = v.track?.getSettings?.() || {}, bps = Math.min(e.maxBitrate || 1e9, 6e5, Math.max(1.5e5, (p.lgOut?.est || 4000) * 150)); /* (150 of every 1000 bit/s that this line carries) */ if (v.track && v.track === S.screenTrack) e.maxBitrate = Math.min(e.maxBitrate || 1e9, 6e5); /* (letters keep their size) */ else Object.assign(e, { maxBitrate: Math.round(bps), scaleResolutionDownBy: Math.max(e.scaleResolutionDownBy || 1, Math.min(c.width || 1280, c.height || 720) / (bps < 4e5 ? 360 : 540)) }); v.setParameters(vp).catch(() => {}); } }
function moveOver(make) {
  const pin = S.pin, was = [...peers.values()]; for (const p of was) closePeer(p.id, 'live');
  for (const p of was) { const live = p.sfuMode ? (S.moved.sfu && (p.got?.size > 0 || p.held)) || (p.held && S.moved.pcs.some(([id]) => id === p.id)) : p.pc && (pcUp(p.pc) || oldUp(p)), np = make(p, live ? p : null), seat = seatOf(p); renderPeerState(Object.assign(np, seat)); if (!live) { try { p.pc?.close(); } catch {} } else if (p.pc) { if (pcUp(p.pc)) oldGoes(p); else try { p.pc.close(); } catch {} } } // (two connections share the line and the processor for these seconds: the old picture gives way, its voice is not touched. In full size the old ones kept the processors at 90 % while three new encoders started)
  pinBack(pin); applyQuality(); S.moved.at = S.moved.t0 = performance.now(); clearInterval(S.moved.iv); S.moved.iv = setInterval(moveDone, 500);
}
const oldUp = (p) => !!S.moved?.pcs.some(([id, pc]) => id === p.id && pcUp(pc));
function moveDone(all) { // the old connections are closed three seconds after everybody has arrived on the new ones (the others have to hear us there as well). Who has not arrived keeps the old one: twelve seconds between two people, a minute while the group server does not reach them
  const m = S.moved; if (!m) return; const now = performance.now(), came = (p) => (p.sfuMode ? p.got.has('mic') || p.state.nm : pcUp(p.pc)), keeps = [...peers.values()].some((p) => p.held && p.fresh && !came(p) && oldUp(p)) /* (begun anew, and the other page has not heard of it yet: its way to our server stands still. The old connection works, so it stays) */, here = !keeps && [...peers.values()].every((p) => !p.held || p.away || came(p)); if (!here || (S.sfuMode && !S.sfuUp)) m.ok = 0; else m.ok ||= now;
  if (S.sfuMode && !S.sfuUp && now - m.t0 < 60000) m.at = now; // (the twelve seconds begin when the group server is there)
  if (!(all === true || !S.live || now - m.at > (S.sfuMode || keeps ? 60000 : 12000) || (m.ok && now - m.ok > 3000))) {
    if (now - m.at > 12000 && (keeps || (S.sfuMode && S.sfuUp))) m.pcs = m.pcs.filter(([id, pc]) => { const p = peers.get(id); if (p?.held && !came(p)) return true; try { pc.close(); } catch {} if (p?.held) { p.held = false; renderPeerState(p); } return false; });
    return;
  }
  clearInterval(m.iv); S.moved = null; for (const [, pc] of m.pcs) try { pc.close(); } catch {} m.sfu?.close(); for (const p of peers.values()) if (p.held) { p.held = false; renderPeerState(p); }
}
function enterSfu() {
  if (S.sfuMode) return; const m0 = S.moved, stay = m0 && !m0.sfu ? m0.pcs.filter(([id, pc]) => { const p = peers.get(id); return p?.pc && !pcUp(p.pc) && pcUp(pc); }) : []; /* (a connection that has just begun anew and is not there yet: the one before it is still the one that is heard) */ if (m0) m0.pcs = m0.pcs.filter((x) => !stay.includes(x)); moveDone(true); S.sfuMode = true; S.moved = { pcs: stay }; moveOver((p, from) => createSfuPeer(p.id, p.name, null, from));
  S.sfuBad = S.sfuTry = 0; startSfu(); toast(t('sfuOn'), 3500); if (S.sharing) { S.sfuDual = sfuDualOk(); broadcastState(); } // (said at once that the screen has its own line there, or nobody asks for it)
}
function leaveSfu() {
  if (!S.sfuMode) return; const pcs = S.moved?.pcs || []; clearInterval(S.moved?.iv); S.sfuMode = false; const old = S.moved?.sfu || (S.sfuUp ? S.sfu : null); if (old) { if (S.sfu === old) S.sfu = null; old.onTrack = () => {}; } sfuDown(); S.moved = { pcs, sfu: old };
  moveOver((p, from) => createPeer(p.id, p.name, 0, p.v || 0, p.state, from)); broadcastState(); toast(t(Date.now() - (S.sfuFailAt || 0) < 8000 ? 'sfuFail' : 'sfuOff'), 3500);
}
const phoneK = () => (IS_MOBILE && S.sfuMode ? 1.5 : 1) * (S.sfuMode ? E.care.k(Math.min(S.rawVideo?.getSettings?.().width || 1920, S.rawVideo?.getSettings?.().height || 1080) / (IS_MOBILE ? 1.5 : 1), 1.3) /* (what this device carries, engine.js) */ : 1); // three layers at once are three encoders: on a phone they are 720, 360 and 180, as baseScale() has it for three people. (The bits a phone gets there would not fill 1080p anyway)
const camScaleNow = () => (S.sharing ? (S.sfuDual ? 2 : 1) /* (one old page in the room: the camera's line carries the screen, and its letters need every point) */ : phoneK() * (S.sfuMode && S.quality === 'saver' ? 2 : 1));
const bigScale = () => (S.sharing && !S.sfuDual) || S.grp?.sfu !== S.sfu ? 1 : S.grp?.fs || 1; // how much smaller the big copy of the camera is made (a screen on the camera's line: never)
// How many big pictures at once do the lines of those have to carry who ask for ours? They tell (hint: nb); an old page does not: then as many as there are people. More counts at once, fewer after twenty seconds.
function groupLoad() {
  const all = peers.size, now = performance.now(); let n = 0; for (const p of peers.values()) { const m = p.hint; if (p.away || (m?.r && m.r !== 'f')) continue; n = Math.max(n, m?.nb && now - m.at < 50000 ? m.nb : all); } n = Math.min(n || all, all);
  const L = (S.load ||= { n, at: now }); if (n >= L.n || now - L.at > 20000) { L.n = n; L.at = now; } return L.n + 1;
}
const LOW = [[8, 4.5e5], [4, 2.5e5], [2, 1.3e5]], lowPlan = (G) => { const pl = sharePlan(0, 1), [fps, bps] = LOW[G.lo?.lvl || 0]; return { fps, bps, scale: pl.scale * Math.max(1, Math.min(1.5, pl.short / 720)) }; }; // the smaller copy of a screen (see lowCare): fewer pictures before fewer lines
const screenPlan = (G) => { const pl = sharePlan(G.sh?.lvl || 0, 1); return { ...pl, bps: shareBits(pl, '', moreSh('sfu/s', G.sh)) * askK(G.sh) }; };
function applySfuQuality() {
  adaptLayers();
  if (!S.sfu) return; const n = groupLoad(); // (a first guess by the number of big pictures at once; from there on the engine measures)
  const tb = IS_MOBILE ? [2.4e6, 1.6e6, 1.1e6, 0.8e6] : [4e6, 2.6e6, 1.8e6, 1.2e6]; const base = n <= 3 ? tb[0] : n <= 6 ? tb[1] : n <= 10 ? tb[2] : tb[3];
  const q = { ultra: 1.2, max: 1, balanced: 0.6, saver: 0.35 }[S.quality] || 1;
  const dual = S.sharing && !!S.sfuDual; // the screen on its own track: the camera becomes a face (half size in every layer, <= ~600 kbit/s), the screen gets one layer tuned for text
  // A small camera has one copy or two, and everybody gets that one whole: more bits than it is clean with are seen by nobody, and on a weak line they are what keeps its picture away
  const cs = S.sharing ? {} : camTrackFor(null)?.getSettings?.() || {}, cl = Math.min(cs.width || 0, cs.height || 0), tiny = cl > 0 && cl <= 400 ? 2500 * Math.max(needFor(Math.max(cl, 270), 'video/H264') * Math.min(1, cl / 270), 80) * Math.min(1, Math.max(0.5, (cs.frameRate || 30) / 30)) : Infinity;
  const vb = dual ? Math.min(base * q, FACE_BPS) : Math.min(base * q * (S.sharing ? 1.3 : 1), tiny), G = S.grp?.sfu === S.sfu ? S.grp : {}, face = dual && (G.sh?.lvl || G.sh?.press) ? Math.min(vb, 2.5e5) : vb /* (a screen that is short of bits: the face gives way first) */, k = E.k('sfu'), half = !!G.half && !S.sharing, base1 = half ? Math.min(vb * 0.4, 1.2e6) : vb, cap = half ? 2.4e6 : Math.min(tiny * 2, Math.max(vb, IS_MOBILE || n > 3 ? 4e6 : n > 2 ? 6e6 : 8e6)), C = (!S.sharing && G.cp) || {}, fb = S.sharing ? face : Math.min(base1 * k, cap); S.sfuPlan = { k, f: fb, top: half ? vb / 1000 : fb / 1000, cap, half, n, h: Math.min(vb * 0.4, 1.2e6) / 1000, q: Math.min(vb * 0.15, 4.5e5) / 1000, only: half && C.h === false }; // (the big copy at most: 8 Mbit/s when it is the only one on every screen that asks for it, 4 when there are many: they receive them all)
  S.sfu.setEncoding({ videoBps: face, fBps: half ? face : fb, hBps: half ? fb : C.hB ? Math.min(Math.min(C.hB, C.hN ?? Infinity) * 1000, vb * 0.4) : 0, half, hOff: C.h === false, qBps: C.qB ? C.qB * 1000 : 0, pause: !!G.pz, fScale: bigScale() * (!S.sharing && G.hair?.h === bigScale() * camScaleNow() ? G.hair.k : 1) /* (a hair smaller, see groupLimp: until the size changes anyway) */, fps: Math.min(E.care.H.f, dual ? 24 : sharpNow() ? 24 : 30), camScale: camScaleNow(), audioBps: S.quality === 'saver' ? 40000 : (S.studio ? VOICE.studio : VOICE.plain)[G.v || 0], share: !!S.shareAudio, screen: dual ? screenPlan(G) : null, low: dual ? lowPlan(G) : null });
  if (S.camSaid !== camScaleNow() * bigScale()) { S.camSaid = camScaleNow() * bigScale(); if (S.sfuUp) broadcastState(); } // (the others choose a copy by the size we say)
}
// ---- waiting room (host side): a request in the pile; it stays until answered
const dropKnocks = () => { for (const p of pile.filter((x) => x.o.knock)) dismiss(p, true); };
function addKnock(id, name) {
  const have = pile.find((p) => p.o.knock && String(p.o.id) === String(id)); if (have) { have.old = false; return; }
  toast({ knock: true, sticky: true, id, pic: letterMed(initial(name)), html: `<b>${esc(name)}</b><span>${esc(t('wantsIn'))}</span>`,
    actions: [{ label: t('deny'), run: () => wsSend({ type: 'admit', id, ok: false }) }, { label: t('admit'), primary: true, run: () => wsSend({ type: 'admit', id, ok: true }) }] });
  wakeUI(); snd('knock');
}
// ---- snapshots (like FaceTime Live Photos: saved locally, the other person is told) ----
function takeSnapshot(id) {
  const tl = tiles.get(id); const v = tl?.video; if (!v || !v.videoWidth) return toast({ icon: 'snap', text: t('snapNo'), dwell: 3000 });
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); if (v.classList.contains('mirror')) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(v, 0, 0);
  const file = `glass-${tl.name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${stampName()}`, phone = IS_IOS; let shot = null; // (an iPhone: only the share sheet leads to the photos, and it opens for a tap of its own; Android downloads)
  c.toBlob((b) => { if (!b) return; shot = b; if (phone) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = file + '.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); }, 'image/png');
  if (!RM.matches) tl.el.querySelector('.tile-media').animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  const told = tl.isSelf ? '' : ' ' + t('snapTold', { name: tl.name }), save = async () => { if (!shot) await new Promise((r) => c.toBlob((b) => { shot = b; r(); }, 'image/png')); if (shot && (await saveOut(shot, file + '.png')) === 'kept') ready(''); };
  const ready = (more) => toast({ icon: 'snap', text: t(phone ? 'snapReady' : 'snapSaved') + more, ...(phone ? { sticky: true, stay: true } : { dwell: 7000 }), keep: true, actions: [...(phone ? [{ label: t('actSave'), primary: true, run: save }] : []), { label: t('snapFrame'), run: async () => { const m = await part('/photo.js?v=1').catch(() => null); if (!m) return; const day = new Date().toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, ''); m.mounted(c, day).toBlob((b) => { const n = `glass-${stampName()}.jpg`; if (b) phone ? handOut('snapReady', b, n) : saveOut(b, n); }, 'image/jpeg', 0.94); } }, ...(phone ? [{ label: t('close') }] : [])] }); ready(told); if (!tl.isSelf) wsSend({ type: 'snap', target: id }); // ("В рамке": the same picture in the mount of the group photo, for whoever wants it)
}
// ---- picture in picture ----
// Chrome and Edge on a computer: a small window above every program with everybody's face and the keys of the call (miniwin.js). Everywhere else one picture floats, as before: 'std' = the standard call, 'webkit' = the older Safari way (some iPhones know only that one). '' = nothing works here (Firefox has a button of its own on every video): the row is not shown.
let MW = null, mwP = null, mwBusy = false;
const pipMode = () => ('documentPictureInPicture' in window && !IS_MOBILE ? 'doc' : document.pictureInPictureEnabled && 'requestPictureInPicture' in HTMLVideoElement.prototype ? 'std' : tiles.get('self')?.video.webkitSupportsPresentationMode?.('picture-in-picture') ? 'webkit' : '');
const mwState = () => { const of = (tl, p) => ({ id: tl.id, name: p ? dispName(tl.id) || tl.name : t('you'), initial: initial(tl.name), hue: hueOf(p ? tl.id : S.id), track: tl.video.srcObject?.getVideoTracks?.()[0] || null, off: tl.el.classList.contains('cam-off'), muted: tl.el.classList.contains('mic-off'), speaking: !!tl.speaking, self: !p, mirror: !p && S.facing === 'user' });
  return { people: [...tiles.values()].filter((x) => !x.isSelf).map((x) => of(x, peers.get(x.id) || {})), me: tiles.get('self') ? of(tiles.get('self')) : null, mic: S.micOn && !!S.audioTrack, cam: !!S.videoTrack }; };
async function miniOpen() { // asked for at once, inside the press itself (the browser allows it only then); the contents come a moment later. Never called from a share
  if (mwBusy) return true; mwBusy = true; const n = peers.size; let w = null;
  try { w = await window.documentPictureInPicture.requestWindow({ width: n > 2 ? 440 : 340, height: n > 2 ? 360 : 300 }); } catch (e) { console.warn('mini window', e.name); mwBusy = false; return false; }
  w.document.documentElement.style.background = skyNow(); let shut = false; w.addEventListener('pagehide', () => { shut = true; });
  const m = await (MW ? Promise.resolve(MW) : (mwP ||= part('/miniwin.js?v=1').then((k) => { addStrings(k.STR); return (MW = k.createMini({ t, esc, svg, lang: () => lang, css: () => $('link[href*="styles.css"]').href, state: mwState, leave: () => leave(), press: (a) => $(a === 'mic' ? '#bMic' : '#bCam').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })), closed: () => { adaptLayers(); } })); }).catch((e) => { console.warn('mini window', e); mwP = null; staleProbe('/miniwin.js?v=1'); return null; })));
  mwBusy = false; if (shut) return true; if (!m || !S.live) { w.close(); if (!m) noLoad(); return true; } m.open(w); live(t('mwOpen')); return true;
}
async function togglePip() {
  if (MW?.isOpen()) return MW.close(); const mode = pipMode();
  try {
    if (document.pictureInPictureElement) return await document.exitPictureInPicture(); if (mode === 'doc' && (await miniOpen())) return;
    const seen = (x) => x?.video?.videoWidth && !x.el.classList.contains('cam-off'), pick = [...screens.values(), tiles.get(S.pin), tiles.get(S.activeId), ...[...tiles.values()].filter((x) => !x.isSelf)].find(seen), v = pick?.video; // (a shared screen first: that is what somebody who looks at another program wants to keep in sight)
    if (!mode) return toast(t('pipNo')); if (!v) return toast({ icon: 'cam-off', text: t('pipNone'), dwell: 3500 });
    if (mode === 'webkit' || !document.pictureInPictureEnabled) { if (!v.webkitSetPresentationMode) return toast(t('pipNo')); return v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture'); } await v.requestPictureInPicture();
  } catch { toast(t('pipNo')); }
}
// ---- live captions (each person opts in: your speech is recognised by your own browser and shared as text) ----
// ---- live captions (each person opts in: your speech is recognised by your own browser and shared as text) ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let recog = null, lastCapSend = 0, capAt = 0; const capEls = new Map();
function showCaption(id, name, text, final) {
  if (!S.caps) return; const box = $('#caps'); let e = capEls.get(id);
  if (!e) { const el = document.createElement('p'); const b = document.createElement('b'); const sp = document.createElement('span'); el.append(b, sp); box.appendChild(el); e = { el, sp, timer: null }; capEls.set(id, e); b.textContent = name; const z = peers.get(id)?.state?.tz; if (window.Hour && Number.isInteger(z) && Math.abs(z) <= 840) Hour.put(el, Hour.of(z)); }
  e.sp.textContent = text; e.el.classList.toggle('interim', !final); clearTimeout(e.timer); e.timer = setTimeout(() => { e.el.remove(); capEls.delete(id); }, final ? 4500 : 6000);
}
function startCaps() {
  if (!SR) { toast(t('capNo'), 4000); return false; }
  S.caps = true; recog = new SR(); recog.lang = lang === 'ru' ? 'ru-RU' : 'en-US'; recog.continuous = true; recog.interimResults = true;
  recog.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i], txt = r[0].transcript.trim(); if (!txt) continue; showCaption(S.id, t('you'), txt, r.isFinal); const now = performance.now(); if (S.micOn && (r.isFinal || now - lastCapSend > 450)) { lastCapSend = now; wsSend({ type: 'cap', text: txt, final: r.isFinal }); } } };
  recog.onerror = (e) => { if (['not-allowed', 'service-not-allowed'].includes(e.error)) { toast(t('capNo'), 4000); stopCaps(); updateControls(); } };
  let at = 0, bad = 0; const go = () => { if (!S.caps || !recog) return; at = performance.now(); capAt = Date.now(); try { recog.start(); } catch {} };
  recog.onend = () => { if (!S.caps) return; bad = performance.now() - at < 1500 ? bad + 1 : 0; if (bad < 6) return void setTimeout(go, bad * 400); toast({ kind: 'err', icon: 'alert', text: t('capOut'), dwell: 6000 }); stopCaps(); updateControls(); }; // (the service of the browser does not answer: not fifteen tries a second for the rest of the call, and in silence)
  go(); toast(t('capHint'), 5000); return true;
}
function stopCaps() { S.caps = false; try { recog && (recog.onend = null, recog.stop()); } catch {} recog = null; capEls.forEach((e) => e.el.remove()); capEls.clear(); }
function mutedToast() { toast({ icon: 'mic-off', text: t(IS_MOBILE || isTouch() ? 'mutedTalk' : 'mutedTalkSp'), dwell: 4500, actions: [{ label: t('unmute'), run: () => { if (!micShown()) $('#bMic').click(); } }] }); }
// ---- small things from public/quiet.js: loaded by the first of them, never by a plain call
let QT = null, qtP = null; const quiet = () => (qtP ||= part('/quiet.js?v=1').then((m) => { addStrings(m.STR); return (QT = m); }).catch((e) => { console.warn('quiet', e); qtP = null; staleProbe('/quiet.js?v=1'); return null; }));
function sasRow(p) { // the four words of this connection (small, under them, the same words in the other language: the two people may have different ones), for "Связь и качество"; worked out once per pair of fingerprints
  if (!QT) { quiet(); return ''; } const k = p.pc ? QT.pairKey(p.pc) : ''; if (!k) return ''; if (p.sas?.k !== k) { const o = (p.sas = { k, e: null }); QT.code(k).then((e) => { o.e = e; }, () => {}); } return p.sas.e ? fact('sasL', `<span class="sas">${p.sas.e.map((n) => esc(QT.signs()[lang][n])).join('<i> · </i>')}</span><small class="sas-2" lang="${lang === 'ru' ? 'en' : 'ru'}">${p.sas.e.map((n) => esc(QT.signs()[lang === 'ru' ? 'en' : 'ru'][n])).join(' · ')}</small>`) : '';
}
function tileTime(p) { // in the menu of a person's tile: what time it is there, when it is another time than here
  const el = $('#tileTime'), tz = p?.state?.tz; el.hidden = true; if (!Number.isInteger(tz) || tz === -new Date().getTimezoneOffset()) return; quiet().then((m) => { const s = m && tileFor?.id === p.id ? m.theirTime(dispName(p.id) || p.name, tz, t, lang) : ''; el.textContent = s; el.hidden = !s; });
}
function party(text) { if (RM.matches || document.hidden || S.simple || lessonNow() || filmOn() || gameOn() || !/рожд|birth|b-?day|днюх/i.test(text)) return; quiet().then((m) => { if (m?.isBirthday(text) && S.entered && !lessonNow()) m.confetti(['#e0b25a', '#f1dfb8', '#c86a3c', '#8f9a4e']); }); }
$('#endedChat').onclick = async () => { const m = await quiet(), s = m?.chatText(chatMsgs.values(), t, lang); if (!s) return toast({ icon: 'alert', text: t(m ? 'chNo' : 'saveFail'), dwell: 4000 }); saveOut(new Blob(['\ufeff' + s], { type: 'text/plain' }), `glass-chat-${stampName().slice(0, 13)}.txt`); };
// A dark room: a few looks at your own small picture in the first minutes, once per device an offer of the studio light. A covered lens (all black, no detail) is not a dark room; a camera that is off, an effect, a lesson or a call of others are left alone.
const darkEye = document.createElement('canvas'); darkEye.width = 24; darkEye.height = 16;
function darkLook() { // -> 1 dark, 0 light enough, null cannot tell
  const v = tiles.get('self')?.video; if (!S.videoTrack || Fx.isActive() || S.facing !== 'user' || !(v?.videoWidth > 0) || v.paused || camHeld()) return null;
  try { const g = darkEye.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, 24, 16); const d = g.getImageData(0, 0, 24, 16).data; let a = 0, q = 0, hi = 0; for (let i = 0; i < d.length; i += 4) { const y = 0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]; a += y; q += y * y; if (y > 110) hi++; } a /= 384; const sd = Math.sqrt(Math.max(0, q / 384 - a * a)); return a < 6 || sd < 2 ? null : a < 46 && hi < 40 ? 1 : 0; } catch { return null; }
}
function darkWatch() {
  clearTimeout(S.darkT); let seen = null; try { seen = localStorage.getItem('gc-dark'); } catch { return; } if (seen || S.simple) return; let n = 0, dark = 0, light = 0;
  const step = () => { if (!S.entered) return; if (!document.hidden && !lessonNow() && !open) { const r = darkLook(); if (r === 1) { dark++; light = 0; } else if (r === 0) { light++; dark = 0; } else dark = 0; }
    if (dark >= 3) { try { localStorage.setItem('gc-dark', '1'); } catch {} toast({ icon: 'blend', text: t('darkRoom'), dwell: 14000, actions: [{ label: t('darkYes'), primary: true, run: () => { if (!Fx.cfg.light) { Fx.cfg.light = true; applyFx(); } } }, { label: t('darkNo') }] }); return; }
    if (light >= 3 || ++n > 24) return; S.darkT = setTimeout(step, window.__darkMs || (n < 5 ? 4000 : 10000)); }; // (three light pictures in a row: enough for this call)
  S.darkT = setTimeout(step, window.__darkMs || 6000);
}
// Space held down: the microphone is on for as long as it is held (a computer, while muted). Never while typing or on a key that Space would press. Somebody who works with the mouse has no such key: the one clicked last, or the one the focus came back to when a window was closed, does not count, so muting by a click (or closing the chat) and then holding Space works.
let byMouse = false, holding = false, typedIn = null, typedAt = 0; const typedOn = () => !!typedIn && !typedIn.getClientRects().length && performance.now() - typedAt <= 1200; // (typedOn: a field that somebody types into has just gone away under their hands, see KEYS below)
addEventListener('pointerdown', () => { byMouse = true; }, true); addEventListener('keydown', (e) => { if (e.key === 'Tab' || (/^(Arrow|Home$|End$|Enter$)/.test(e.key) && !e.target.closest?.('input, textarea, select, [contenteditable]'))) byMouse = false; }, true);
function holdMay(e) {
  if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || IS_MOBILE || !S.entered || S.micOn || !S.audioTrack || micBusy || $('dialog[open]') || (open && open.kind !== 'panel' && !(open.kind === 'pop' && byMouse)) || AN?.edit) return false;
  const a = document.activeElement; if (!a || a === document.body || a === document.documentElement || a.id === 'call') return true; if (a.isContentEditable || a.matches('input:not([type="range"]), textarea, select, video, iframe')) return false; return byMouse || !a.closest('button, a, summary, [role], [tabindex]');
}
function holdSet(on) { if (holding === on) return; holding = on; $('#holdSign').hidden = !on; if (!on && !S.micOn) return; S.micOn = on; micSet(); // (also while the microphone is being opened again. Switched off by the key itself while it was held: nothing left to do)
  if (S.live) { broadcastState(); updateControls(); live(t(on ? 'liveMicOn' : 'liveMicOff')); } }
addEventListener('keydown', (e) => { if (holding && e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); return; } if (!typedOn() && holdMay(e)) { e.preventDefault(); e.stopImmediatePropagation(); holdSet(true); } }, true);
addEventListener('keyup', (e) => { if (e.code === 'Space' && holding) { e.preventDefault(); e.stopImmediatePropagation(); holdSet(false); } }, true);
addEventListener('blur', () => holdSet(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) holdSet(false); });
// ---- "you are muted" alert: watch the raw microphone while muted ----
let stopMuteWatch = null, loudScore = 0, lastMutedAlert = -1e9;
function onMuteLevel(l, still) { if (IS_IOS || mute0.at || (still === 'dead' && strongEcho())) callMic(still); // speech has pauses: a score that rises with loud frames and decays in quiet ones
  if (S.micOn) { loudScore = 0; return; } loudScore = l > 0.03 ? loudScore + 1 : Math.max(0, loudScore - 0.4); const now = performance.now();
  if (loudScore >= 4 && now - lastMutedAlert > 20000) { lastMutedAlert = now; loudScore = 0; mutedToast(); }
}
const mute0 = { at: 0, n: 0, last: -1e9 }; // an iPhone's microphone that is "on" and gives nothing but zeros: opened again by itself, twice in a call at most
function callMic(still) { const now = performance.now(); if (still !== 'dead' || !S.live || !S.micOn || document.hidden || LR.mic.busy || S.rawAudio?.muted) { mute0.at = 0; return; } mute0.at ||= now; if (!IS_IOS) { if (now - mute0.at > 8000) { mute0.at = 0; if (strongEcho()) { NO_ALL.is = true; echoAnew('the strong one gives no sound'); } } return; } if (now - mute0.at < 4000 || mute0.n >= 2 || now - mute0.last < 30000) return; mute0.n++; mute0.last = now; mute0.at = 0; Object.assign(LR.mic, { want: true, force: true }); reacquire('mic'); }
function armMuteWatch() { stopMuteWatch?.(); stopMuteWatch = null; if (!S.watchTrack || (LITE && S.micOn)) return; loudScore = 0; stopMuteWatch = makeLevel(new MediaStream([S.watchTrack]), onMuteLevel); }
// ---- spatial audio (like FaceTime): each voice is placed left/right where its tile is on screen; best with headphones ----
function routeSpatial(tile) {
  if (!S.spatial || tile.isSelf || tile.spat) return; const peer = peers.get(tile.id); const at = peer?.stream?.getAudioTracks?.(); if (!at?.length) return;
  try { const ctx = ensureAudioCtx(); const src = ctx.createMediaStreamSource(new MediaStream(at)); const pan = ctx.createStereoPanner(); src.connect(pan); pan.connect(ctx.destination); tile.spat = { src, pan }; voiceOf(tile).muted = true; if (S.devices.spk && ctx.setSinkId) ctx.setSinkId(S.devices.spk).catch(() => {}); updatePan(); } catch (e) { console.warn('spatial', e); }
}
function unrouteSpatial(tile) { if (!tile.spat) return; try { tile.spat.src.disconnect(); tile.spat.pan.disconnect(); } catch {} tile.spat = null; if (!tile.isSelf) voiceOf(tile).muted = false; }
function updatePan() {
  const g = grid(); if (!g || !S.spatial) return; const gr = g.getBoundingClientRect(); const remotes = [...tiles.values()].filter((x) => !x.isSelf);
  for (const tl of remotes) { if (!tl.spat) continue; const r = tl.el.getBoundingClientRect(); const p = remotes.length < 2 ? 0 : Math.max(-0.85, Math.min(0.85, ((r.left + r.width / 2 - gr.left) / gr.width) * 2 - 1)); tl.spat.pan.pan.setTargetAtTime(p, S.audioCtx.currentTime, 0.08); }
}
function applySpatial() { for (const tl of tiles.values()) S.spatial ? routeSpatial(tl) : unrouteSpatial(tl); updatePan(); }
const muteAllRow = () => { const r = $('#mMuteAll'); if (r) { const was = r.hidden, had = document.activeElement === r; r.hidden = S.hostId !== S.id || [...peers.values()].filter((p) => !p.gone).length < 2; if (was !== r.hidden && open?.name === 'more') { if (open.kind === 'pop') placePop(open.el); else moreEdges($('.menu-scroll', open.el)); if (had) focusables(open.el)[0]?.focus({ preventScroll: true }); } } }; // (to silence everybody makes sense from three people up: with two it is "ask to turn the microphone off" on the picture)
const oldHost = (id) => { const p = id === S.id ? null : peers.get(id); return !!p && !(p.v >= 4); }; // (whoever shows the screen has a page that knows no drawing. Somebody who has just left, or loads the page again, is no old version)
const iLead = () => S.hostId === S.id && !S.hostW; // (hostW: whoever has the role only stands in while the creator's connection is away for some seconds: they lead no lesson)
function updateHost() { $('#mProtect').hidden = S.hostId !== S.id || !S.cr; muteAllRow(); refreshTileNames(); if (AN?.sess) { AN.refresh(); layout(); } } // (the host moderates the drawing: the switch and the clear key follow the role)
const atDoor = () => { if ($('#call').hidden) return; if (open) closeOverlay(true, true); show('lobby'); }; // (from a call back to its door: what was open over it goes)
function askPass(bad) { // the room asks for its password: the lobby's second face (never a dialog over a live call)
  const was = !$('#lobby').hidden && $('#lobbySide').dataset.face === 'pass'; atDoor();
  lobbyFace('pass'); paintArt($('#keyArt'), 'key', scene2('key')); const f = $('#passField'), er = $('#passErr'), inp = $('#passInput');
  f.classList.toggle('invalid', !!bad); er.classList.toggle('err', !!bad); er.dataset.k = bad ? 'badPass' : ''; er.textContent = bad ? t('badPass') : ''; er.hidden = !bad;
  if (bad) { inp.setAttribute('aria-invalid', 'true'); inp.select(); } else { inp.removeAttribute('aria-invalid'); if (!was) inp.value = ''; } // (asked again after a break of the line: what is typed already stays)
  setTimeout(() => { inp.focus(); if (bad) er.scrollIntoView({ block: 'nearest' }); }, 50);
}
$('#passWrap').onsubmit = (e) => { e.preventDefault(); S.pass = $('#passInput').value.trim(); /* (a phone's keyboard adds a space after a word) */ if (!S.pass) { const f = $('#passField'), er = $('#passErr'); f.classList.add('invalid'); er.classList.add('err'); er.dataset.k = 'passEmpty'; er.textContent = t('passEmpty'); er.hidden = false; $('#passInput').setAttribute('aria-invalid', 'true'); $('#passInput').focus(); return; } sendJoin(); };
$('#passCancel').onclick = () => leave(true);
$('#waitCancel').onclick = () => leave(true);
function lobbySet(on) { // the four quiet rows of the lobby, on a small phone and on a phone on its side: one row, and a sheet with all of them
  const l = $('#lobby'), was = l.classList.contains('set-open'); if (was === on) return; l.classList.toggle('set-open', on); $('#lobbySet').setAttribute('aria-expanded', String(on)); if (on) $('#lobbySetX').focus({ preventScroll: true }); else $('#lobbySet').focus({ preventScroll: true });
}
$('#lobbySet').onclick = () => lobbySet(true); $('#lobbySetX').onclick = () => lobbySet(false);
addEventListener('pointerdown', (e) => { if ($('#lobby').classList.contains('set-open') && !open && !e.target.closest('#lobbyRows,.pop,.panel,.toasts')) { e.preventDefault(); e.stopPropagation(); lobbySet(false); const eat = (x) => { x.preventDefault(); x.stopImmediatePropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 600); } }, true); // (the touch that puts the sheet away does nothing else: under the dim lie "Выйти из комнаты" and the camera key)
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !open && $('#lobby').classList.contains('set-open')) { e.stopPropagation(); lobbySet(false); } }, true);
const camInfo = () => { const c = S.rawVideo ? S.rawVideo.getSettings() : null; const k = S.sfuMode ? camScaleNow() * bigScale() : phoneK(); return c?.height ? [Math.round(c.width / k), Math.round(c.height / k), Math.round(c.frameRate || 0)] : null; }; // (what the others can get)
const legacyShare = () => S.sharing && (S.sfuMode ? !S.sfuDual : [...peers.values()].some((p) => !p.dual)); // someone still gets the screen on the camera line
// cm = the camera is really on (what a page of protocol 5 reads); cam = what an older page reads: while the screen rides the camera line to it, "a picture is coming"
const myState = () => { const cm = !!S.videoTrack && !camHeld(); return { mic: S.micOn && !!S.audioTrack, nm: !S.audioTrack, ns: S.sharing && !S.shareAudio, cam: S.sharing && legacyShare() ? true : cm, cm, sv: S.sharing && S.sfuMode && !!S.sfuDual, sl: S.sharing && S.sfuMode && !!S.sfu?.real?.sharel && !S.grp?.lo?.end, sharing: S.sharing, pz: S.sharing && !!S.frozen, ov: S.sharing && !!S.shareOver, hand: S.hand, sm: S.simple, rec: !!S.rec, camRes: camInfo(), out: (cm && S.myOut) || null, tz: -new Date().getTimezoneOffset() }; }; // (tz: how far this clock is from UTC in minutes, so that a friend far away can see what time it is here; not the name of the zone)
function broadcastState() { wsSend({ type: 'meta', name: S.name, state: myState() }); renderSelfState(); }
function renderBadges(tl, st) { setState(tl, 'hand', !!st.hand); setState(tl, 'rec', !!st.rec); }
// "reconnecting…" shows after 300 ms and stays at least 500 ms; "video paused" shows at once (its verdict already took seconds)
function setLink(tl, want) {
  if (want === tl.linkWant) return; tl.linkWant = want; clearTimeout(tl.linkT);
  const cur = tl.el.dataset.link || '', now = performance.now();
  const apply = () => { if (want) { tl.el.dataset.link = want; tl.linkAt = performance.now(); if (want === 'noconn') Mv.drop(true); } else { delete tl.el.dataset.link; const off = tl.el.classList.contains('cam-off'); if (!tl.opened && (off || tl.video.videoWidth)) { tl.opened = true; if (Mv.holding() && !off && S.entered && tl === mainTile()) Mv.holdIn(tl.el); if (off || !Mv.openHeld($('.tile-media', tl.el))) Mv.drop(true); } } }; // (the first picture opens out of the medallion that has waited for it)
  if (want === cur) return;
  if (want === 'reconnecting' && !cur) tl.linkT = setTimeout(apply, 300);
  else if (cur === 'reconnecting' && now - (tl.linkAt || 0) < 500) tl.linkT = setTimeout(apply, 500 - (now - tl.linkAt));
  else apply();
}
function renderPeerState(p) {
  skyOf(tiles.get(p.id), p.state?.tz);
  const tl = tiles.get(p.id); if (!tl) return;
  const dual = isDual(p), sharing = shReal(p) || (!!p.state.sharing && dual && screens.has(p.id) && (performance.now() < (p.shKeep || 0) || (!!p.pc && !pcUp(p.pc)))) /* (a new connection to somebody who presents: the last picture stays until the new one comes) */, legacy = sharing && !dual, was = tl.el.classList.contains('share'), hadScreen = screens.has(p.id);
  // Own line for the screen: the face tile stays a face (camera state from 'cm'), the screen is a tile of its own. Old way: the one tile turns into the share.
  tl.el.classList.toggle('mic-off', p.state.mic === false); tl.el.classList.toggle('cam-off', !camOn(p) && !(legacy)); tl.el.classList.toggle('share', legacy); tl.el.classList.toggle('presenter', sharing && dual); renderBadges(tl, p.state);
  setState(tl, 'share', sharing && dual); syncScreen(p, sharing && dual);
  if (legacy !== was || hadScreen !== screens.has(p.id)) { setTileName(tl, tl.name); layout(); }
  const away = p.pc ? !pcUp(p.pc) && (!!p.away || pcLost(p.pc)) && !(lostLong(p) && !p.away && S.ws?.readyState === 1) : !!p.away; // "reconnecting…": the server lost that person's socket, or our media connection to them broke. The tile stays.
  tl.el.classList.toggle('away', away);
  // Their camera is on but no picture comes: they paused it for lack of bandwidth and told us so (vp), or frames simply stopped while the sound goes on. Say so on the frozen frame.
  const rh = p.rxh, paused = camOn(p) && ((!!p.vp && !rh?.flow) || (!!p.thin && p.sfuMode) || !!rh?.stalled || !!rh?.decStuck); p.vpShown = paused;
  tl.el.classList.toggle('vpaused', paused); if (paused) tl.el.querySelector('.vp-t').textContent = t(rh?.decStuck ? 'vNoDecode0' : p.vp || p.thin ? 'paused' : 'vStalled');
  if (p.sfuMode) { setState(tl, 'weak', !!rh?.mute || (tl.weakSeen && camOn(p))); if (paused) tl.el.querySelector('.v-pause small').hidden = !!rh?.mute; } // (in a group: their voice does not arrive; then "the sound goes on" would not be true either)
  if (p.pc && pcUp(p.pc)) p.everUp = true; if (p.state.pz || $('.pz-lab')) pauseMarks();
  anRelease(); overTaken();
  const cs = away ? '' : connStage(p); p.connShown = cs; const vc = tl.el.querySelector('.vc-t'); if (cs && vc) { const no = cs === 'fail', w = tl.el.clientWidth, h = tl.el.clientHeight, big = no && w >= 300 && h >= (!tl.el.classList.contains('main') ? 330 : w > h ? 540 : 400); /* (under a big picture lie one's own small one and the dock) */ vc.textContent = no ? t('connFail') : cs === 'first' ? '' : t('connWait'); tl.el.querySelector('.vc-h').innerHTML = no ? `<span class="l">${esc(t('connFailT'))}</span><span class="s" aria-hidden="true">${esc(t('connFailS'))}</span>` : ''; tl.el.querySelector('.vc-retry').hidden = !no; tl.el.querySelector('.v-conn').classList.toggle('has-art', big); if (big) paintArt(tl.el.querySelector('.vc-art'), 'cut', scene2('snapped', '', true)); }
  if (away) tl.el.querySelector('.vr-t').textContent = S.ws?.readyState === 1 ? t('backSoon', { name: dispName(p.id) || p.name }) : t('reconnecting');
  setLink(tl, away ? 'reconnecting' : cs ? (cs === 'fail' ? 'noconn' : cs === 'first' ? 'first' : 'connecting') : paused ? 'paused' : ''); tileAria(tl); updateControls();
}
// A first connection that never forms: the letter of the person in the medallion, its rays turning; ~8 s later (normal connects take 1-3 s) "Connecting…", after ~20 s the likely cause with a Retry. Never for someone who is simply alone (no peer, no tile),
// for a person whose socket is away, on the group server, while our own signalling is down, or in a background tab (timers are throttled there: the clock restarts when the tab comes back).
const CONN_WAIT = 8000, CONN_FAIL = 20000;
const lostLong = (p) => !!p.lostAt && performance.now() - p.lostAt > 40000; // it was up, their page is in the room, and for 40 seconds there has been no way between the two
function connStage(p) {
  if (!p.pc || p.sfuMode || p.held || p.gone || p.away || !S.live || document.hidden) return ''; if (S.ws?.readyState !== 1) return p.everUp || pcUp(p.pc) || tiles.get(p.id)?.video.videoWidth ? '' : 'first'; if (lostLong(p)) return 'fail';
  const age = performance.now() - (p.t0 || (p.t0 = performance.now())); if (p.everUp || pcUp(p.pc)) return !p.seen && camOn(p) && !shReal(p) && age < CONN_WAIT && !tiles.get(p.id)?.video.videoWidth ? 'first' : ''; // (connected, the first frame is on its way: the letter stands until it is here)
  return age >= CONN_FAIL ? 'fail' : age >= CONN_WAIT ? 'wait' : 'first';
}
setInterval(() => { for (const p of peers.values()) if (p.pc) { if (p.everUp && !pcUp(p.pc) && !p.away && S.live && S.ws?.readyState === 1 && !document.hidden) p.lostAt ||= performance.now(); else p.lostAt = 0; const cs = connStage(p) || ''; if (cs === 'fail' && !p.autoReset) { p.autoReset = 1; resetPeer(p); } if (cs !== (p.connShown || '')) renderPeerState(peers.get(p.id) || p); } }, 1000); // (the failure text and Retry at ~20 s; and one automatic fresh start of that connection)
document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const p of peers.values()) if (!p.everUp) { p.t0 = performance.now(); renderPeerState(p); } });
function retryPeer(p) { p.t0 = performance.now(); p.lostAt = 0; p.resetNext = 0; p.rsNext = 0; if (p.v >= 2) resetPeer(p); else { p.needRestart = true; iceRestart(p); } renderPeerState(peers.get(p.id) || p); }
function renderSelfState() { const me = tiles.get('self'); if (me) renderBadges(me, { hand: S.hand, rec: !!S.rec }); }
// ---------------- Peer connections (perfect negotiation) ----------------
// Hardware H.264 (VideoToolbox / NVENC / QuickSync / MediaCodec) keeps 1080p30 smooth with ~0% CPU; software VP9 makes the browser drop resolution under load.
const IS_LINUX_DESKTOP = /Linux/.test(UA) && !/Android/.test(UA);
// HEVC (H.265) is what FaceTime uses: ~30-40% better quality per bit. Browsers expose it only when the hardware encoder exists; otherwise negotiation falls back to H.264.
const codecOrder = () => (IS_LINUX_DESKTOP ? ['video/VP9', 'video/H264', 'video/VP8', 'video/AV1'] : ['video/H265', 'video/H264', 'video/VP9', 'video/VP8', 'video/AV1']);
function setCodecPrefs(tr, noHevc) { // the order is what we want to RECEIVE, so the list has to come from the receiver's capabilities (an entry outside them makes Chrome throw and every preference is lost)
  let list; try { list = (RTCRtpReceiver.getCapabilities?.('video') || RTCRtpSender.getCapabilities('video'))?.codecs; } catch {} if (!list?.length || !tr.setCodecPreferences) return;
  if (noHevc) list = list.filter((c) => c.mimeType !== 'video/H265'); // a person whose picture never decoded here: no HEVC for this pair
  const order = codecOrder(); const rank = (c) => { const i = order.indexOf(c.mimeType); if (i < 0) return 999; if (c.mimeType !== 'video/H264') return i * 10; const f = c.sdpFmtpLine || '', prof = (f.match(/profile-level-id=([0-9a-fA-F]{6})/) || [])[1] || '', pm = /packetization-mode=1/.test(f) ? 0 : 5, lvl = parseInt(prof.slice(4), 16) || 0; return i * 10 + pm + (prof.startsWith('64') ? 0 : prof.startsWith('4d') ? 1 : 2) + (1 - Math.min(lvl, 255) / 256) * 0.9; }; // High > Main > Baseline, then HIGHER LEVEL first (3.1 = 720p cap, 4.x/5.x = 1080p+)
  try { tr.setCodecPreferences([...list].sort((a, b) => rank(a) - rank(b))); }
  catch (e) { console.warn('codec prefs', e); S.codecErr = true; try { tr.setCodecPreferences(list); } catch {} } // refused: the browser's own order (all codecs stay) and a line in the stats panel
}
// Redundant audio (RED): every packet also carries the previous frame, so a single lost packet is not heard. We ask for it by putting it first in what we want to receive.
// Not from an older client: it would not lower its voice bitrate for it, and its voice would simply double in size. There Opus is put first outright:
// an answer without preferences repeats the order of the offer, and the offer we answer has RED moved to the front (for OUR encoder, see tuneRemote).
function micPrefs(peer) {
  if (peer.redAsked) return;
  try {
    const tr = peer.aTr, caps = RTCRtpReceiver.getCapabilities?.('audio')?.codecs; if (!tr?.setCodecPreferences || !caps) return; peer.redAsked = true;
    const is = (c, n) => String(c.mimeType).toLowerCase() === 'audio/' + n, red = caps.filter((c) => is(c, 'red')), opus = caps.filter((c) => is(c, 'opus'));
    if (red.length && opus.length) tr.setCodecPreferences([...(peer.v >= 3 ? [...red, ...opus] : [...opus, ...red]), ...caps.filter((c) => !is(c, 'red') && !is(c, 'opus'))]);
  } catch (e) { console.warn('audio prefs', e); }
}
// ---- SDP tuning. libwebrtc sets up OUR encoders from the description we RECEIVE (Opus mono/stereo and bitrate, redundant audio, where the video estimate starts) and our DECODER from the one
// we send (stereo=1 there means "I can play stereo"). So what we send is decided in the remote description, from our own settings; our own description only says that we can play stereo.
// What the line carried in the last ten minutes, when that was little: the next connection starts with it and not with a full picture that comes through as mush. A line that has become better is found out in seconds.
const lineSay = (k) => { if (!(performance.now() - (S.lineAt ?? -1e9) > 8000)) return; S.lineAt = performance.now(); try { if (k < START_K) localStorage.setItem('gc-line', JSON.stringify({ k: Math.round(k), at: Date.now() })); else localStorage.removeItem('gc-line'); } catch {} };
const lineWas = () => { if (S.netChanged) return 0; try { const x = JSON.parse(localStorage.getItem('gc-line') || 'null'), age = Date.now() - x?.at; return x?.k >= 60 && x.k < START_K && age >= 0 && age < 600000 ? x.k : 0; } catch { return 0; } };
const START_K = 1000; // kbit/s the video estimate starts from (the browser's own default is 300). ONE value for the whole life of a connection: a different one in a later description (ICE restart) starts bandwidth estimation over
function sdpEdit(sdp, mic, video, share) { // mic(section, opusPayloadType) for the first audio line (the microphone), share(the same) for the second one (the sound of what is shown), video(section) for the video lines
  let seen = 0;
  return sdp.split(/(?=^m=)/m).map((sec) => {
    if (/^m=audio/.test(sec) && seen < 2) { const f = seen++ ? share : mic, pt = (/^a=rtpmap:(\d+) opus\/48000/im.exec(sec) || [])[1]; return pt && f ? f(sec, pt) : sec; } // (the RED payload type is "red/48000": never matched here)
    return video && /^m=video/.test(sec) ? video(sec) : sec;
  }).join('');
}
function fmtpSet(sec, pt, set) { // set parameters of one payload type; a codec without an fmtp line (VP8) gets one
  const re = new RegExp(`^a=fmtp:${pt} ([^\\r\\n]*)`, 'm'), m = re.exec(sec), o = {};
  if (m) for (const kv of m[1].split(';')) { const i = kv.indexOf('='), k = (i < 0 ? kv : kv.slice(0, i)).trim(); if (k) o[k] = i < 0 ? null : kv.slice(i + 1).trim(); }
  Object.assign(o, set); const line = `a=fmtp:${pt} ${Object.entries(o).map(([k, v]) => (v == null ? k : `${k}=${v}`)).join(';')}`;
  return m ? sec.replace(re, () => line) : sec.replace(new RegExp(`^a=rtpmap:${pt} [^\\r\\n]*(\\r?\\n)`, 'm'), (x, nl) => x + line + nl);
}
function startBitrate(sec, k) { const pts = []; sec.replace(/^a=rtpmap:(\d+) ([^\/\r\n]+)/gm, (x, pt, name) => { if (!/^(rtx|red|ulpfec|flexfec)/i.test(name)) pts.push(pt); return x; }); for (const pt of pts) sec = fmtpSet(sec, pt, { 'x-google-start-bitrate': k }); return sec; }
// How far the browser looks for the end of the line. At the start of a call it sends a few bursts of a hundredth of a second, each twice as fast as the last one that arrived, and so it knows a line of 20 Mbit/s within one second. But where nobody names a limit it stops looking at 5 Mbit/s:
// every call began with an estimate of 5 to 6.5 (seen in all the logs of iPhones, and in Chromium), and from there it creeps up by 8 % a second. Half a minute until the picture was sharp, on lines that carried 20. Named in the description it looks up to there. No limit for the picture (it was 25000, and then the estimate stopped there and the picture below it). The bursts of the start go no further than before: never beyond twice the ceiling of the picture, and that one starts at FIRST (engine.js). ONE value for the whole life of a connection, on every video line
const LINE_K = 60000;
const lineMost = (sec, k) => (/^b=/m.test(sec) ? sec : sec.replace(/^c=[^\r\n]*(\r?\n)/m, (x, nl) => `${x}b=AS:${k}${nl}`));
// A film has a left and a right side: without this word on BOTH ends the browser mixes it to one, and what sounds on one side only arrives half as loud (6 dB, measured). Its bits are set where the line is switched on (applyPeerQuality).
const filmSound = (sec, pt) => fmtpSet(sec, pt, { stereo: 1, 'sprop-stereo': 1 });
function tuneRemote(sdp, startK, red, chip, begun, most) { // what OUR encoders do. Voice is MONO (a mono headset mic often has signal only in the left channel; sent as stereo the voice plays from the left speaker only): stereo is for Studio sound.
  const st = S.studio ? 1 : 0;
  return sdpEdit(sdp, (sec, pt) => {
    sec = fmtpSet(sec, pt, { stereo: st, useinbandfec: 1, maxaveragebitrate: st ? 192000 : 96000 });
    const rp = (/^a=rtpmap:(\d+) red\/48000/im.exec(sec) || [])[1]; if (!rp) return sec; // RED is used when it stands before Opus in the list we receive: that order is ours to choose here
    return sec.replace(/^(m=audio \S+ \S+) ([^\r\n]*)/, (x, head, pts) => `${head} ${[...(red ? [rp, pt] : [pt, rp]), ...pts.split(' ').filter((y) => y && y !== pt && y !== rp)].join(' ')}`);
  }, (sec) => { if (chip) sec = hwFirst(sec); if (most) sec = lineMost(sec, most); return startK && (!begun || begun.has((/^a=mid:(\S+)/m.exec(sec) || [])[1])) ? startBitrate(sec, startK) : sec; }, filmSound); // (begun: the lines that may say where the estimate starts, see Sfu.setRemote)
}
function hwFirst(sec) { // our encoder is the first codec in the list we receive. A phone has a chip for H.265 and H.264 only: those stand first, whatever the other side likes best (it named them all, so it can play them all)
  const m = /^(m=video \S+ \S+) ([^\r\n]*)/.exec(sec); if (!m) return sec; const hw = new Set(); sec.replace(/^a=rtpmap:(\d+) (H264|H265)\//gim, (x, pt) => { hw.add(pt); return x; }); const pts = m[2].split(' ');
  return hw.size ? sec.replace(m[0], () => `${m[1]} ${[...pts.filter((x) => hw.has(x)), ...pts.filter((x) => !hw.has(x))].join(' ')}`) : sec;
}
function tuneLocal(sdp, peer) { // peer = null: the publish offer to the SFU
  const st = S.studio ? 1 : 0; if (peer && peer.v >= 3) return sdpEdit(sdp, (sec, pt) => fmtpSet(sec, pt, { stereo: 1, 'sprop-stereo': st }), null, filmSound);
  // An older client (and the SFU) reads its encoder settings from this text. We never ask an older client for stereo: it would turn THEIR mono microphone into a stereo stream.
  return sdpEdit(sdp, (sec, pt) => fmtpSet(sec, pt, { minptime: 10, useinbandfec: 1, usedtx: 0, stereo: peer ? 0 : st, 'sprop-stereo': peer ? 0 : st, maxaveragebitrate: !peer && st ? 192000 : 96000, maxplaybackrate: 48000, cbr: 0 }), peer ? (sec) => startBitrate(sec, peer.startK) : null, filmSound);
}
const tuneAnswer = (sdp) => sdp.split(/(?=^m=)/m).map((sec) => { const pt = /^m=audio/.test(sec) && (/^a=rtpmap:(\d+) opus\/48000/im.exec(sec) || [])[1]; return pt ? fmtpSet(sec, pt, { stereo: 1 }) : sec; }).join(''); // a group: every line of the others may be played in stereo (a voice stays mono: that is how it is sent)
// ---- ICE servers (STUN / TURN). TURN credentials expire, and one failed request must not cost the relay for a whole call:
// fetched with a timeout and retries, renewed every 30 min, and handed to live connections before every ICE restart.
const STUN_ONLY = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const timeoutSignal = (ms) => { try { return AbortSignal.timeout(ms); } catch { try { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; } catch { return undefined; } } };
const plainUrls = (list) => list.map((x) => ({ ...x, urls: [].concat(x.urls).filter((u) => !String(u).includes('?')) })).filter((x) => x.urls.length);
const iceStale = () => Date.now() - S.iceAt > Math.min(30 * 60e3, (S.iceTtl || 1e9) * 500);
function fetchIce() { // one request at a time, three tries; resolves true when S.ice was renewed
  return (S.iceP ||= (async () => {
    for (let i = 0; i < 3; i++) {
      try {
        if (!S.token) return false; // relay credentials go only to someone who sits in a room: asked for after 'joined'
        const r = await fetch('/api/ice', { cache: 'no-store', headers: { 'x-peer': S.token }, signal: timeoutSignal(4000) }); const j = r.ok ? await r.json() : null;
        if (Array.isArray(j?.iceServers) && j.iceServers.length) { S.ice = S.noQuery ? plainUrls(j.iceServers) : j.iceServers; S.iceAt = Date.now(); S.iceTtl = j.ttl > 0 ? j.ttl : 0; if (j.maxPeers) S.maxPeers = j.maxPeers; return true; }
      } catch { /* next try */ }
      if (i < 2) await sleep(400 * 3 ** i);
    }
    S.iceNext = Date.now() + 20000; return false; // the heartbeat tries again later
  })().finally(() => { S.iceP = null; }));
}
const freshIce = () => (iceStale() && Date.now() > S.iceNext ? Promise.race([fetchIce(), sleep(1500)]) : Promise.resolve()); // never wait long: the list we have still works in most cases
function applyIce(pc) { // setConfiguration replaces everything, so start from what the connection has
  try { const c = pc.getConfiguration(); c.iceServers = S.ice; pc.setConfiguration(c); }
  catch (e) { try { pc.setConfiguration({ iceServers: S.ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 1 }); } catch { console.warn('ice servers not applied', e); } }
}
function upgradeIce() { for (const p of peers.values()) if (p.pc) { p.iceAt = S.iceAt; applyIce(p.pc); if (!pcUp(p.pc)) iceRestart(p); } if (S.sfu?.pc) applyIce(S.sfu.pc); } // a connection that is still trying gathers again, now with the relay
function newPc(relay) { // some WebKit builds throw SyntaxError on any TURN URL with "?transport=": better a call without that one relay path than no call at all
  const mk = () => new RTCPeerConnection({ iceServers: S.ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 1, ...(relay ? { iceTransportPolicy: 'relay' } : {}) }); // one bundled transport: one pre-gathered set of candidates is enough
  try { return mk(); } catch (e) { console.warn('ice servers refused', e); S.noQuery = true; S.ice = plainUrls(S.ice); try { return mk(); } catch { S.ice = STUN_ONLY; return mk(); } }
}
async function setLocal(peer, desc) { // SDP tuning is a nicety: if the browser refuses our edited text, use the description exactly as the browser wrote it rather than lose the pair
  const pc = peer.pc, raw = desc.sdp; let sdp = raw; try { sdp = tuneLocal(raw, peer); } catch (e) { console.warn('tune', e); }
  try { await pc.setLocalDescription({ type: desc.type, sdp }); } catch (e) { if (sdp === raw) throw e; console.warn('tuned SDP refused, using the plain one', e); await pc.setLocalDescription({ type: desc.type, sdp: raw }); }
}
async function setRemote(peer, desc) { // the same care for the description we receive: tuned first, exactly as it came if the browser refuses our edit
  const pc = peer.pc, raw = desc.sdp; let sdp = raw; try { sdp = tuneRemote(raw, peer.startK, !S.studio, IS_MOBILE, null, LINE_K); } catch (e) { console.warn('tune', e); }
  try { await pc.setRemoteDescription({ type: desc.type, sdp }); } catch (e) { if (sdp === raw) throw e; console.warn('tuned remote SDP refused, using it as it came', e); sdp = raw; await pc.setRemoteDescription({ type: desc.type, sdp }); }
  const mic = sdp.split(/(?=^m=)/m).find((x) => /^m=audio/.test(x)) || '', rp = (/^a=rtpmap:(\d+) red\/48000/im.exec(mic) || [])[1], was = !!peer.redSdp; peer.redSdp = !!rp && new RegExp(`^m=audio \\S+ \\S+ ${rp}\\b`).test(mic); // redundant audio comes first in what we applied: our voice goes out twice (see netPlan)
  if (was !== peer.redSdp) applyPeerQuality(peer); // ... so its bitrate follows at once (Studio on or off), also while no camera is on and the ladder is not looking
}
async function makeOffer(peer) { // the one place offers are made, one at a time (a second wish while one is under way is remembered in 'again')
  const pc = peer.pc; if (peer.makingOffer) { peer.again = true; return; }
  try { peer.makingOffer = true; micPrefs(peer); const offer = await pc.createOffer(); if (pc.signalingState !== 'stable') return; await setLocal(peer, offer); if (peers.get(peer.id) !== peer) return; peer.offerAt = performance.now(); sendSignal(peer.id, { description: pc.localDescription }); }
  catch (e) { console.warn('negotiation', e); } finally { peer.makingOffer = false; }
}
const offerAgain = (p) => { if (p.again && !p.makingOffer && p.pc?.signalingState === 'stable') { p.again = false; makeOffer(p); } };
// One more offer/answer round without an ICE restart, so that both sides read the descriptions again (Studio sound: the Opus mode of our encoder lives in the description we receive).
function renegotiate(p) {
  const pc = p.pc; if (!pc || pc.signalingState === 'closed') return;
  if (!(p.v >= 3)) return iceRestart(p); // an older client: an ICE restart is the only renegotiation it can be asked for
  if (p.polite) { p.needRenego = !sendSignal(p.id, { renego: 1 }); return; } // only the impolite side makes offers (see iceRestart); heal() asks again if the socket was down
  p.again = true; offerAgain(p);
}
const pcLost = (pc) => ['disconnected', 'failed'].includes(pc.iceConnectionState) || ['disconnected', 'failed'].includes(pc.connectionState);
function createPeer(id, name, gen = 0, v = 0, state = null, from = null, more = null) { // v = the protocol version the server told us for that person: it decides whether the 4th m-line (the screen) is offered at all
  if (peers.has(id)) return peers.get(id);
  const pc = newPc(more?.round);
  // gen: which incarnation of this pair's connection this is (see resetPeer). downAt: since when we have been waiting for it to connect (0 = it is up).
  const peer = { id, name, pc, gen, polite: S.id > id, makingOffer: false, ignoreOffer: false, pending: [], outbox: [], state: state || { mic: true, cam: true }, stream: from?.stream || new MediaStream(), shStream: from?.shStream || new MediaStream(), held: !!from, restartTimer: null, stats: {}, audioCount: 0, v, dual: false, downAt: performance.now(), t0: performance.now(), everUp: false, offerAt: 0, iceAt: S.iceAt, ...more };
  peers.set(id, peer); const ln = more?.fresh ? 0 : lineWas(); /* (fresh: the line has just come back from a bad moment. The little it carried then says nothing) */ if (ln && !peer.net) peer.net = freshNet(performance.now(), needFor(1080, '') * 0.7 < ln ? 1080 : needFor(720, '') * 0.7 < ln ? 720 : 540); peer.startK = Math.round(Math.min(START_K, ln ? Math.max(250, ln * 0.8) : 1e9, (capFor(peer) / 1000) * 0.75)); // never above what this preset may send at all (whatever codec gets negotiated)
  if (!ln && !peer.net && peers.size === 1 && !S.sharing && !filmFace(peer) && /^(max|ultra)$/.test(S.quality) && !netPlan(peer).low) E.begin(id); // (a call of two on a line that nobody knows as a narrow one, a device that nobody knows as a hot one: everything from the first packet on)
  const tile = tiles.get(id) || makeTile(id, name, false); if (tile.video.srcObject !== peer.stream) tile.video.srcObject = peer.stream;
  // Only one side (the impolite one) creates the m-lines and offers; the other attaches its senders to the transceivers the offer created.
  // Lines: 0 microphone, 1 camera, 2 screen sound, 3 screen picture (only between two pages of protocol 5; an older page is offered three and gets the screen on the camera line, as before).
  if (!peer.polite) attachSenders(peer, [pc.addTransceiver('audio', { direction: 'sendrecv' }), pc.addTransceiver('video', { direction: 'sendrecv' }), pc.addTransceiver('audio', { direction: 'sendrecv' }), ...(v >= 5 ? [pc.addTransceiver('video', { direction: 'sendrecv' })] : [])]);
  pc.ontrack = (e) => {
    if (e.track.kind === 'audio' && pc.getTransceivers().indexOf(e.transceiver) === 2) { // 2nd audio m-line = screen-share sound
      return takeSoon(peer, e.track, () => shareSound(tile, e.track));
    }
    if (e.track.kind === 'video' && pc.getTransceivers().indexOf(e.transceiver) === 3) { peer.shRecv = e.receiver; return takeSoon(peer, e.track, () => takeShare(peer, e.track)); } // the screen's own line
    if (e.track.kind === 'video') peer.vRecv = e.receiver; else peer.aRecv = e.receiver; takeSoon(peer, e.track, () => takeTrack(peer, tile, e.track));
  };
  pc.onicecandidate = (e) => e.candidate && sendSignal(id, { candidate: e.candidate });
  pc.onnegotiationneeded = () => makeOffer(peer);
  const link = () => { if (pcUp(pc)) { peer.downAt = 0; applyQuality(); } else if (!peer.downAt) peer.downAt = performance.now(); renderPeerState(peer); }; // iceConnectionState can stay 'new' on the answering side although media flows: both events count
  pc.oniceconnectionstatechange = () => {
    clearTimeout(peer.restartTimer); const st = pc.iceConnectionState;
    if (st === 'failed') iceRestart(peer);
    // 'disconnected' = a few connectivity checks were missed. If media has stopped as well, the path is gone: restart now. If it still arrives, wait a little (rxTick restarts sooner if it stops).
    else if (st === 'disconnected') { if (performance.now() - (peer.rxAt || 0) > 1500) iceRestart(peer); else peer.restartTimer = setTimeout(() => !pcUp(pc) && iceRestart(peer), 5000); }
    link();
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && ['connected', 'completed'].includes(pc.iceConnectionState)) resetPeer(peer); link(); }; // ICE is fine but DTLS broke: no ICE restart repairs that

  renderPeerState(peer); applyQuality(); layout(); return peer;
}
function attachSenders(peer, [at, vt, st, sv]) {
  if (peer.attached) return; peer.attached = true; peer.dual = sv?.receiver?.track?.kind === 'video'; for (const tr of [at, vt, st, ...(peer.dual ? [sv] : [])]) tr.direction = 'sendrecv';
  peer.aTr = at; peer.aSender = at.sender; peer.vSender = vt.sender; peer.sSender = st.sender; const nh = S.noHevc?.has(peer.id) || Date.now() - (+localStorage.getItem('gc-nohevc') || 0) < 2592e6; setCodecPrefs(vt, nh);
  if (peer.dual) { peer.shSender = sv.sender; peer.shTr = sv; setCodecPrefs(sv, nh); }
  if (S.audioTrack) at.sender.replaceTrack(S.audioTrack).catch(() => {});
  const vtr = camTrackFor(peer); if (vtr) vt.sender.replaceTrack(vtr).catch(() => {});
  if (peer.dual && S.sharing && S.screenTrack) sv.sender.replaceTrack(S.screenTrack).catch(() => {});
  if (S.shareAudio) st.sender.replaceTrack(S.shareAudio).catch(() => {});
  if (S.sharing) broadcastState(); // (the state we told this person's page came before we knew which way their screen goes)
  renderPeerState(peer); applyQuality();
}
function playTile(tile) { // refused without a tap (autoplay rules, or iOS after the app was in the background): one prompt; interrupted by a newer source: once more a moment later
  const v = tile.video; v.play().catch((e) => { if (e?.name === 'NotAllowedError') return needTap(); setTimeout(() => { if (v.srcObject && v.paused) v.play().catch((e2) => e2?.name === 'NotAllowedError' && needTap()); }, 300); });
}
function sendSignal(to, data) { // every signal names the generation of the connection it belongs to. While the socket is down only ICE candidates are kept (descriptions are re-sent from the connection itself, see heal)
  const p = peers.get(to); if (p?.pc) data.g = p.gen; if (wsSend({ type: 'signal', to, data })) return true;
  if (data.candidate && p?.outbox && p.outbox.push(data.candidate) > 40) p.outbox.shift(); return false;
}
function flushOutbox(p) { const q = p.outbox.splice(0); (function go() { if (peers.get(p.id) !== p) return; for (const c of q.splice(0, 20)) sendSignal(p.id, { candidate: c }); if (q.length) setTimeout(go, 200); })(); } // paced, the server meters signals
const sdpId = (sdp) => (/^o=.*$/m.exec(sdp || '') || [''])[0] + (/^a=ice-ufrag:.*$/m.exec(sdp || '') || [''])[0]; // names one createOffer(): a re-sent offer has the same session version and ICE credentials (its full text differs: candidates get added)
const startOver = new Map(); // person -> { n, t }: how often they may still say "I have started over". Every time costs this page a new connection, and a browser makes only a few hundred of them before the page has to be loaded again
function mayStartOver(id) { const now = performance.now(), b = startOver.get(id) || { n: 8, t: now }; b.n = Math.min(8, b.n + (now - b.t) / 10000); b.t = now; if (startOver.size > 60) startOver.delete(startOver.keys().next().value); startOver.set(id, b); if (b.n < 1) return false; b.n--; return true; }
async function onSignal(from, data) {
  let peer = peers.get(from); if (peer?.sfuMode && data?.scr) return onScr(peer, data.scr);
  if (peer?.sfuMode && data?.hint) return onHint(peer, data.hint); /* (in a group too: how big our picture is shown there, and whether it stutters) */ if (!peer || !peer.pc || !data) return;
  if (Number.isInteger(data.g) && data.g >= 0) {
    if (data.g < peer.gen) return; // from a connection that has been replaced
    if (data.g > peer.gen && (data.round === 0 || data.round === 1)) { if (mayStartOver(from)) { const np = roundMove(peer, data.round, data.g, !!data.fresh); if (np && !data.fresh) np.rd = { ...roundNew(), st: data.round ? 'theirs' : 'no', next: performance.now() + 600000 }; } return; }
    if (data.g > peer.gen) { if (!mayStartOver(from)) return; peer = rebuildPeer(peer, data.g); peer.resets = (peer.resets || 0) + 1; peer.resetNext = performance.now() + 15000 * 2 ** Math.min(peer.resets, 2); } // the other side started over: follow, then use the signal
  }
  const { description, candidate } = data, pc = peer.pc;
  if (data.restart) { // the polite side asks us to restart ICE. If we just did, for the same incident, the offer may have gone into the socket they have lost since: say it again (a repeat of an offer they have is harmless)
    if (!peer.polite) { if (pc.signalingState === 'have-local-offer') { peer.offerAt = performance.now(); sendSignal(from, { description: pc.localDescription }); } if (data.restart === 2) newNet(peer); /* (their network has changed) */ if (performance.now() - (peer.rsAt || -1e9) > (data.restart === 2 ? 1500 : 3000)) iceRestart(peer); }
    return;
  }
  if (data.renego) { if (!peer.polite) renegotiate(peer); return; } // ... or for a plain offer
  if (data.kick) { // nothing of our picture (2: of our screen) arrives there: the encoder is started again
    const sh = data.kick === 2, v = sh ? peer.shSender : peer.vSender, tr = v?.track || (sh && S.sharing && v && S.screenTrack) /* (the screen never got onto its line) */, k = sh ? 'kickSh' : 'kickAt'; if (!tr || performance.now() - (peer[k] ?? -1e9) < 20000) return; peer[k] = performance.now(); logRow(`#${[...peers.keys()].indexOf(peer.id) + 1} they ask for our ${sh ? 'screen' : 'picture'} again`);
    v.replaceTrack(null).then(() => new Promise((ok) => setTimeout(ok, 150))).then(() => (v.track || peers.get(from) !== peer ? null : v.replaceTrack((sh ? S.sharing && S.screenTrack : camTrackFor(peer)) || null))).catch(() => {}); return;
  }
  if (data.kept) { if (!(performance.now() - (peer.keptAt ?? -1e9) < 30000) && mayStartOver(from)) { const np = rebuildPeer(peer, peer.gen + 1); sendSignal(np.id, { reset: 1 }); } return; } // (they kept the old connection through a restart of the server, this page did not: a new one for both)
  if (data.way) { if (data.way === 1) { const say = (n, was) => { if (peers.get(from) !== peer || !(peer.state.mic || camOn(peer))) return; const ts = heardAt(peer); if (!ts) return; if (ts === was || (ts === peer.qTs && performance.now() - peer.qAt > 300)) sendSignal(from, { way: 2 }); else if (n) setTimeout(say, 200, n - 1, ts); }; say(3); } else if (data.way === 2) { peer.wayOk = performance.now(); quietTick(); } return; } // (nothing comes from you. Do you hear us? No answer: yes, so the way is not dead, you have only paused. See wayDead)
  if (data.scr) return onScr(peer, data.scr);
  if (data.hint) return onHint(peer, data.hint); if (data.side) return onSide(peer, data.side); if (data.round === 0 || data.round === 1) return onRound(peer, data.round);
  try {
    if (description) {
      if (description.type === 'answer' && (pc.signalingState !== 'have-local-offer' || (data.re && data.re !== sdpId(pc.localDescription?.sdp)))) return; // a second answer to an offer we sent twice ('re' names the offer it answers): it must never be taken for the answer to our next offer
      const sid = description.type === 'offer' ? sdpId(description.sdp) : '';
      if (sid && sid === peer.offerBusy) return; // the same offer again while we are still answering it
      if (sid && sid === peer.answered) { if (pc.signalingState === 'stable' && pc.localDescription?.type === 'answer') sendSignal(from, { description: pc.localDescription, re: sid }); return; } // our answer got lost: say it again, nothing to redo
      const collision = description.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
      peer.ignoreOffer = !peer.polite && collision; if (peer.ignoreOffer) return;
      if (sid) peer.offerBusy = sid;
      try {
        if (sid && peer.iceAt !== S.iceAt) { peer.iceAt = S.iceAt; applyIce(pc); } // an ICE restart makes us gather again as well: with the TURN credentials of today
        await setRemote(peer, description);
        if (!peer.attached && description.type === 'offer') { const trs = pc.getTransceivers(); if (trs.length >= 3) attachSenders(peer, trs); } // (4 lines in the offer = this pair carries the screen on its own line)
        for (const c of peer.pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (description.type === 'offer') { micPrefs(peer); await setLocal(peer, await pc.createAnswer()); sendSignal(from, { description: pc.localDescription, re: sid }); peer.answered = sid; }
      } finally { if (sid) peer.offerBusy = ''; }
      offerAgain(peer);
    } else if (candidate) {
      if (!pc.remoteDescription) peer.pending.push(candidate);
      else try { await pc.addIceCandidate(candidate); } catch (e) { if (!peer.ignoreOffer) console.warn('ice', e); }
    }
  } catch (e) { console.warn('signal', e); }
}
// ---- How long is the way through our relay? The browser keeps the direct way as soon as one works, also when it is the longer one: it compares kinds of ways, not their times. While the panel of the connection is open,
// a second, empty connection that may use only the relay carries a hundred small messages back and forth for five seconds, beside the call. The panel shows the result; nothing else is changed by it. An older page does not answer.
function sidePc(p) {
  const pc = new RTCPeerConnection({ iceServers: S.ice, iceTransportPolicy: 'relay' }), s = (p.side = { pc, wait: [], out: [], back: new Map() }); s.end = () => { clearTimeout(s.tm); clearInterval(s.iv); try { pc.close(); } catch {} if (p.side === s) p.side = null; }; s.tm = setTimeout(s.end, 12000);
  pc.onicecandidate = (e) => e.candidate && sendSignal(p.id, { side: { c: e.candidate } }); return s;
}
// Counted are only those that went out after the first answer had come (before that the other end was not listening yet) and at least a second before the end (the later ones may still be on their way). They go there and back, are never sent again, and pass the relay twice: 'lost' is not the loss of the call.
function sideSum(out, back, end) { const first = Math.min(...back.values()), a = out.filter((x) => +x >= first && +x < end - 1000), m = a.filter((x) => back.has(x)).map((x) => back.get(x) - x).sort((x, y) => x - y); return a.length >= 40 && m.length > 20 ? { ms: Math.round(m[m.length >> 1]), lost: 100 * (1 - m.length / a.length) } : null; } // (a page in the background sends one a second: that says nothing)
async function sideTest(p, fast) { // (fast: 250 messages and not 100, for a decision and not only for a look)
  const now = performance.now(); if (!(p.v >= 8) || p.side || document.hidden || now < (p.sideNext || 0) || !pcUp(p.pc) || !S.ice.some((x) => /turns?:/.test(String(x.urls)))) return; p.sideNext = now + 90000;
  try {
    const s = sidePc(p), ch = s.pc.createDataChannel('t', { ordered: false, maxRetransmits: 0 }); ch.onmessage = (e) => s.back.set(String(e.data), performance.now());
    ch.onopen = () => { s.iv = setInterval(() => { if (s.out.length < (fast ? 250 : 100)) { const m = String(performance.now()); try { ch.send(m); s.out.push(m); } catch {} } }, fast ? 20 : 50); clearTimeout(s.tm); s.tm = setTimeout(() => { const r = sideSum(s.out, s.back, performance.now()); if (r) p.sideRes = { ...r, at: performance.now() }; s.end(); }, 6500); };
    await s.pc.setLocalDescription(await s.pc.createOffer()); sendSignal(p.id, { side: { d: s.pc.localDescription } });
  } catch (e) { console.warn('side', e); p.side?.end(); }
}
async function onSide(p, m) {
  try {
    let s = p.side; if (m.d?.type === 'offer') {
      const now = performance.now(); if ((s && !p.polite) || now < (p.sideAsk || 0)) return; p.sideAsk = now + 20000; s?.end(); s = sidePc(p); s.pc.ondatachannel = (e) => { const ch = e.channel; clearTimeout(s.tm); s.tm = setTimeout(s.end, 9000); /* (their six and a half seconds begin now, however long the way here took: this end closed too early and the last ones counted as lost) */ ch.onmessage = (x) => { if (String(x.data).length < 40 && ch.readyState === 'open') ch.send(x.data); }; };
      await s.pc.setRemoteDescription(m.d); await s.pc.setLocalDescription(await s.pc.createAnswer()); sendSignal(p.id, { side: { d: s.pc.localDescription } });
    } else if (s && m.d) await s.pc.setRemoteDescription(m.d); else if (s && m.c) { if (s.pc.remoteDescription) await s.pc.addIceCandidate(m.c); else s.wait.push(m.c); }
    if (s && m.d) for (const c of s.wait.splice(0)) await s.pc.addIceCandidate(c);
  } catch (e) { console.warn('side', e); }
}
function closePeer(id, keepTile) { // keepTile 'live': it goes on being heard and seen through the old connection until the new one brings something (moveOver)
  const p = peers.get(id); if (!p) return; E.drop(id); E.drop(id + '/s'); shut(() => p.side?.end()); clearTimeout(p.restartTimer); clearTimeout(p.pullT); if (keepTile === 'live') { if (p.pc) for (const k of ['ontrack', 'onicecandidate', 'onnegotiationneeded', 'oniceconnectionstatechange', 'onconnectionstatechange']) p.pc[k] = null; peers.delete(id); return; }
  if (p.sfuMode) S.sfu?.dropOwner(id); shut(() => p.pc?.close()); peers.delete(id);
  if (!keepTile) removeTile(id); else { const tl = tiles.get(id); if (tl) { unrouteSpatial(tl); dropVoice(tl); tl.stopLevel?.(); tl.stopLevel = null; tl.el.querySelectorAll('audio').forEach((a) => a.remove()); } }
  applyQuality();
}

// ---------------- Keeping connections alive ----------------
const newNet = (p) => { if (p.round) roundSet(p, false); p.rd = null; p.rsN = 0; p.rsNext = Math.min(p.rsNext || 0, (p.rsAt || 0) + 1500); }; // the network itself has changed: what was tried on the old one says nothing about this one, so the pause that grew there (up to 20 s) does not hold
function iceRestart(p, net) { // the one door for ICE restarts: never into a dead socket (the offer would be lost), not too often (5, 10, then 20 s apart), and with today's TURN credentials
  const pc = p.pc, now = performance.now(); if (!pc || pc.signalingState === 'closed' || !pc.localDescription || peers.get(p.id) !== p /* (replaced a moment ago: a signal would carry the number of the new one) */) return;
  if (S.ws?.readyState !== 1 || S.probed || now < (p.rsNext || 0)) { p.needRestart = true; p.needAt = now; return; } // heal() does it as soon as it can (S.probed: the socket has been asked whether it still lives and has not answered yet)
  if (p.round && !pcUp(pc)) { roundSet(p, false); p.rd = { ...roundNew(), next: now + 600000 }; } /* (the relay has died: every way is allowed again) */ p.needRestart = false; p.rsN = Math.min((p.rsN || 0) + 1, 3); p.rsAt = now; p.rsNext = now + 2500 * 2 ** p.rsN; logRow(`#${[...peers.keys()].indexOf(p.id) + 1} the way is looked for again`); anewCut(p.bk, p.freshAt, now);
  // Only the impolite side makes offers; the polite side asks it to. If both offered at once the polite one would have to roll its own offer back,
  // and a rollback leaves its incoming video frozen for good in Chrome (reproduced in 158 with two bare RTCPeerConnections). A tab on the old protocol cannot be asked.
  if (p.polite && p.v >= 2) return sendSignal(p.id, { restart: net ? 2 : 1 });
  freshIce().then(() => { if (peers.get(p.id) !== p) return; p.iceAt = S.iceAt; applyIce(pc); try { pc.restartIce(); } catch (e) { console.warn('restartIce', e); } });
}
// Last resort (DTLS broke, or ICE restarts got nowhere): a brand-new connection. Only the impolite side creates the m-lines, so one side alone must never rebuild:
// the generation number travels in every signal, and whoever sees a higher one throws its connection away too. The tile stays.
function keepFace(id) { // the last picture of somebody whose device changes: shown until the first frame from the new one
  const v = tiles.get(id)?.video; if (!(v?.videoWidth > 0)) return; try { const k = Math.min(1, 960 / v.videoWidth), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); v.poster = c.toDataURL('image/jpeg', 0.8); const off = () => v.removeAttribute('poster'); v.addEventListener('loadeddata', off, { once: true }); setTimeout(off, 15000); } catch {}
}
function rebuildPeer(old, gen) { const { id, name, resets, resetNext, t0, everUp, autoReset, lostAt } = old, seat = seatOf(old), now = performance.now(), sh = old.state.sharing && screens.has(id) ? { shKeep: now + 20000 } : {}; if (old.net?.h < Infinity) sh.net = freshNet(now, old.net.h); if (old.shn?.lvl) sh.shn = { lvl: old.shn.lvl, bad: 0, good: 0, downAt: now, upAt: -1e9, t: now, t0: now, bytes: 0, kbps: 0, hold: 8 }; /* (a line that was weak a moment ago is not asked to carry everything again) */ closePeer(id, true); const p = Object.assign(createPeer(id, name, gen, old.v || 0, seat.state, null, sh), seat, { resets, resetNext, t0, everUp, autoReset, lostAt }); renderPeerState(p); if (sh.shKeep) setTimeout(() => peers.get(id) === p && renderPeerState(p), 20500); return p; }
function resetPeer(p) {
  const now = performance.now(); if (S.ws?.readyState !== 1 || now < (p.resetNext || 0)) return; if (!(p.v >= 2)) return iceRestart(p); // a tab on the old protocol would not follow
  const np = rebuildPeer(p, p.gen + 1); np.resets = (p.resets || 0) + 1; np.resetNext = now + 15000 * 2 ** Math.min(np.resets, 2); sendSignal(np.id, { reset: 1 });
}
// Runs every 4 s while signalling works, and at once when it comes back (force): whatever a connection still needs is done here.
function heal(force, only) {
  if (S.ws?.readyState !== 1) return; const now = performance.now(), net = !only && S.netChanged; if (!only) S.netChanged = false; if (S.sfuMode) return;
  for (const p of only ? [only] : [...peers.values()]) {
    const pc = p.pc; if (!pc || peers.get(p.id) !== p) continue; const up = pcUp(pc), pending = pc.signalingState === 'have-local-offer';
    if (!up && (force || !p.downAt)) p.downAt = now; // the clock for the last resort starts when both ends can talk again
    if (up && p.rsN && now - p.rsAt > 30000) p.rsN = 0;
    if (!up && p.fresh && !pc.remoteDescription && (force || now - p.t0 > 2500)) sendSignal(p.id, { round: p.round ? 1 : 0, fresh: 1 }); // (begun anew, and nothing comes: that word may be lost as well. Who has followed already has this generation and does nothing)
    // An unanswered offer: lost in a socket gap, written into a dead socket, or sent while the other side was away. Say it again (the receiver answers a repeat without redoing anything).
    if (pending && (force || now - p.offerAt > 3500)) { if (force && now - p.offerAt > 3000) p.needRestart = true; p.offerAt = now; sendSignal(p.id, { description: pc.localDescription }); } // an offer from before the gap may hold candidates of a network that is gone: gather again afterwards
    if (p.outbox.length) flushOutbox(p);
    if (p.needRenego) renegotiate(p); offerAgain(p);
    if (p.away) continue; // their socket is gone: restarts and resets must wait for 'peer-back' (which brings us here again)
    if (p.needRestart && up && !net && !force && p.rxAt > (p.needAt || 0) + 1000) p.needRestart = false; // (it has mended itself meanwhile)
    if (net) newNet(p); if (net || p.needRestart || (!up && !pending && (force || (pcLost(pc) && now - p.downAt > 7000)))) iceRestart(p, net); // (a first connection that is still being tried is left alone: restarting would throw its progress away)
    if (!up && now - p.downAt > 15000 && !(p.held && p.fresh && oldUp(p))) resetPeer(p);
    else if (!up && p.polite && p.gen && !pc.remoteDescription && now - p.downAt > 3500) sendSignal(p.id, { reset: 1 }); // we cannot offer ourselves: ask again in case the request to start over was lost
  }
}
// Media stopped arriving although nothing says the connection is down: ICE takes ~6 s to notice, and 'online' never fires on a Wi-Fi -> mobile handover.
// After 2 s of silence on a path that was busy, check signalling and restart ICE straight away.
// One engine for every call (engine.js). It remembers what this device proved, for 30 days: how much more bits helped, per codec and size; nothing about the line, a room or a person.
const E = createEngine({ now: () => performance.now(), off: localStorage.getItem('gc-engine') === '0', load: (k) => { const m = devMem()[k]; return m && Date.now() - m.at < 2592e6 ? m : null; }, save: (k, v) => { const m = devMem(); m[k] = { ...v, at: Date.now() }; put('gc-dev', JSON.stringify(m)); },
  wall: () => Date.now(), times: window.__heat, eye: { light: () => camLight(), cam: () => camGave(), press: () => pressNow() },
  say: (key, txt) => logRow(`engine ${key === 'device' ? 'device' : key.startsWith('sfu') ? 'group' : '#' + ([...peers.keys()].indexOf(key.split('/')[0]) + 1)}${{ s: ' screen', l: ' small screen' }[key.split('/')[1]] || ''} ${txt}`) });
function devMem() { try { const m = JSON.parse(localStorage.getItem('gc-dev') || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch { return {}; } }
// The log of the connection: a line of numbers every five seconds, kept on this device (this call and the ones before) and sent to our own server (logSend), copied by a button in the panel. No names, no addresses, no room.
const LOG_HEAD = 'time | sent: lines, frames/s, kbit/s, ceiling, estimate, limited by, sent again kbit/s | loss %, round trip ms | received: lines, frames/s, kbit/s, frozen s, voice made up % | asked for, heat/link state | best round trip, through a server | how coarse (QP), more bits, what holds the picture back | the picture waits, the voice waits, ms | to our own server and back: usual, worst, ms | our voice: what its encoder gets / the ceiling, kbit/s (r = every frame twice); theirs: lost %, missing % (silent holes too), waits ms | only while somebody shows a screen: screen out lines, frames/s, kbit/s of what it may have, QP, step of its ladder (0 = full); screen in lines, frames/s, kbit/s\nthey ask: how many lines the other side wants of us (away = nobody looks there); hidden: this page is not seen; windows: calls open in this browser at once, they share the line and the processor\ngroup: three copies sent (lines, frames/s, kbit/s / what the browser aims at, q = how coarse), loss % up (ours, on the way to the server), down (on the way to us), again = sent a second time, then for each person: copy asked for (! = without the judgement of the server), lines, frames/s, kbit/s, frozen s, voice made up %, < what they ask of us and how many lines they get';
// The voice in a line of the log. out: what its encoder gets / the ceiling, kbit/s, r = every frame twice. in: lost %, all that was missing % (a hole that was filled with silence too: 'made up' does not know those), how long it waits for the late ones, ms
function voiceSay(p, h) {
  const q = p.lgV, r = (x) => (Number.isFinite(x) ? Math.round(x) : '-'), c = (p.lgV = h ? { id: h.id, l: h.packetsLost || 0, n: h.packetsReceived || 0, c: h.concealedSamples || 0, s: h.totalSamplesReceived || 0, d: h.jitterBufferDelay || 0, e: h.jitterBufferEmittedCount || 0 } : null), d = c && q?.id === c.id ? Object.fromEntries(['l', 'n', 'c', 's', 'd', 'e'].map((k) => [k, c[k] - q[k]])) : {};
  return `voice ${r(p.vEnc ?? NaN)}/${r(p.vCap / 1000)}${p.red ? 'r' : ''} in ${r((d.l / (d.l + d.n)) * 100)} ${r((d.c / d.s) * 100)} ${r((d.d / d.e) * 1000)}`;
}
function logTick(p, iv, pair, now, heard) {
  const g = (p.lg ||= { n: 0 }); if (++g.n % 5) return; const n = p.net || {}, o = p.lgOut || {}, q = g.q, c = (g.q = { t: now, dec: iv?.framesDecoded || 0, by: iv?.bytesReceived || 0, fz: iv?.totalFreezesDuration || 0 }), dt = q ? (now - q.t) / 1000 : 0; if (!dt || dt > 30) return;
  const L = (S.linkLog ||= { at: new Date().toISOString().slice(0, 16), rows: [] }), r = (x) => (Number.isFinite(x) ? Math.round(x) : '-'), k = [...peers.keys()].indexOf(p.id), sec = Math.round((Date.now() - S.startedAt) / 1000);
  const sh = S.sharing && p.shn, sc = p.state.sharing && p.scr?.now; L.rows.push(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}${peers.size > 1 ? ' #' + (k + 1) : ''} | ${r(o.h)} ${r(o.fps)} ${r(o.kbps)} ${r(o.max)} ${r(o.est)} ${o.why || '-'} ${r(o.again)} | ${r((n.loss || 0) * 100)} ${r(p.rxh?.rtt)} | ${r(iv?.frameHeight && Math.min(iv.frameWidth, iv.frameHeight))} ${r((c.dec - q.dec) / dt)} ${r(((c.by - q.by) * 8) / dt / 1000)} ${(c.fz - q.fz).toFixed(1)} ${r(p.gaps)} | ${r(p.tx?.h)}${p.hint?.h ? ` they ask ${r(p.hint.h)}${p.hint.aw ? ' away' : ''}` : ''} ${n.ht?.st || ''}/${n.ls?.st || ''}${n.top ? ' below ' + r(n.top) : ''}${n.vk ? ' voice ' + r(n.vk) : ''}${n.lossH < Infinity ? ' loss' : ''}${document.hidden ? ' hidden' : ''}${kinSaid()}${Fx.running() ? ' effects' : ''}${pair && p.path ? ' ' + p.path + (p.pathFar || '') : ''} | ${r(n.low < 1e8 ? n.low : NaN)} ${r(p.sideRes?.ms)}${p.sideRes?.lost >= 1 ? ` (${r(p.sideRes.lost)}% lost)` : ''} | ${r(n.qp ?? NaN)} ${+E.k(p.id).toFixed(2)} ${E.why(p.id) || '-'} | ${r(p.rxh?.jb ?? NaN)} ${r(p.lip?.set ?? NaN)} | ${now - (S.echoAt ?? -1e9) > 4000 ? ((S.echoAt = now), echoSay()) : '- -'} | ${voiceSay(p, heard)}${sh ? ` | screen out ${r(Math.min(...(sh.res || [NaN])))} ${r(sh.fps ?? NaN)} ${r(sh.kbps)} of ${r(sh.est ?? NaN)} q${r(sh.qp ?? NaN)} step ${sh.lvl}` : ''}${sc ? ` | screen in ${sc.join(' ')}` : ''}`);
  logKeep(L);
}
// ---- Going round. A real call, 2026-12-30: two iPhones, 320 ms, one of them lost 7 % of everything it sent for sixteen minutes, whatever its rate was, and its picture stood at 360 lines for more than half of the call. The way through our relay had been measured in the same call: nothing lost, 26 ms longer. Nobody used it,
// because a browser keeps a direct way as long as it works at all. So: ten seconds of losses that are not our own rate (lossTick has had its turn) and the relay is measured beside the call; clearly cleaner and hardly longer: a second connection that may use only the relay, and the call moves over to it the way it moves to the group server and back (a new search on the old connection does not help: the browser stays with the old direct pair as long as that lives).
// Then the losses are counted again. Not better after all: back, and not asked again for ten minutes. A new network, or a relay that dies: everything is allowed again.
function roundSet(p, on, tell = true) {
  try { const c = p.pc.getConfiguration(); c.iceTransportPolicy = on ? 'relay' : 'all'; c.iceServers = S.ice; p.pc.setConfiguration(c); } catch (e) { console.warn('round', e); return false; }
  p.round = !!on; if (tell) sendSignal(p.id, { round: on ? 1 : 0 }); return true;
}
function onRound(p, on) { if (!p.pc || p.round === !!on) return; roundSet(p, on, false); p.rd = { ...roundNew(), next: performance.now() + 600000 }; }
// One person's connection is replaced while the old one goes on being heard and seen (as in moveOver). The other page follows because of the higher number of the connection
function roundMove(p, on, gen = 0, fresh = false) { // fresh: the same way, only begun anew (roamTick)
  if (S.sfuMode || peers.get(p.id) !== p || !p.pc || (!gen && (S.moved || S.ws?.readyState !== 1))) return null; const was = S.moved; if (was && !was.sfu && fresh) was.pcs = was.pcs.filter(([id, pc]) => { if (id !== p.id) return true; try { pc.close(); } catch {} return false; }); /* (a call of three: the other one may be on the way as well, and is still heard through the old connection) */ else moveDone(true); const pin = S.pin, seat = seatOf(p), live = pcUp(p.pc); closePeer(p.id, 'live');
  const np = createPeer(p.id, p.name, gen || p.gen + 1, p.v || 0, p.state, live ? p : null, { round: !!on, resets: p.resets, resetNext: p.resetNext, everUp: p.everUp, hint: fresh && p.hint ? { ...p.hint, vg: 0, lv: 0, q: false } : p.hint, sideRes: p.sideRes, sideNext: p.sideNext, ...(fresh ? { fresh: true, freshAt: performance.now(), bk: { gap: 20000, at: -1e9, ...p.bk, next: Math.max(p.bk?.next || 0, performance.now() + 20000), a: !p.bk?.on ? p.bk?.a || [] : p.bk.was && p.bk.gap <= 40000 /* (from the third in a row on it learns the line afresh: perhaps it is another one now) */ ? Array(10).fill([p.bk.was.est, p.bk.was.line, p.bk.was.late]) : [], on: 0, ok: 0, q: null }, ...(p.rd && p.rd.st !== 'ask' ? { rd: { ...p.rd, n: 0, t: 0 } } : {}) } : {}) }); renderPeerState(Object.assign(np, seat)); if (!gen) sendSignal(np.id, { round: on ? 1 : 0, ...(fresh ? { fresh: 1 } : {}) });
  if (live) { S.moved ||= { pcs: [] }; S.moved.ok = 0; oldGoes(p); S.moved.at = S.moved.t0 = performance.now(); clearInterval(S.moved.iv); S.moved.iv = setInterval(moveDone, 500); } else try { p.pc.close(); } catch {} pinBack(pin); applyQuality(); return np;
}
// ---- A line that is back. A real call, 2026-12-30: a phone walked from one Wi-Fi point of its house to the next. The line was bad for five and for twelve seconds, and right afterwards as good as before; but the picture needed 25 and 65 seconds to its full size, two minutes to its bits (on one side they never came back), and the voice was a second late for three quarters of a minute.
// Everything that is careful had learnt the wrong thing: the browser's estimate (it had fallen from 14 Mbit/s to 70 kbit/s and creeps up by 8 % a second), our own lids (losses, the voice, the edge of the line), the browser's store of sound (it empties slowly). A line that is really narrow stays narrow; this one is clean again, so nothing of all that holds.
// So: a bad moment (nothing arrives, words are missing, many losses, a long queue), then two clean seconds. Far less than before, or the voice still late: the connection begins anew beside the old one, which is heard and seen until the new one brings something (roundMove), and it finds the end of the line within a second as at the start of a call. Otherwise only our own lids go.
// The same without a bad moment that anybody noticed (slowTick): the estimate stands at a part of what this very call has carried for twenty seconds, the line is clean, and the picture has to be small for it. Three real cases: back from a small window (little was sent, so the estimate shrank: 25 s), a wave of losses (more than a minute), an estimate that had fallen asleep (Safari, 360 lines for four minutes at 118 ms without a lost packet).
// A line that has really become narrow gives the same answer once more: then it is asked again after two minutes, then four ...
// Not more often than every 20 s, and twice as long after every one that did not last a minute (somebody stands between two points, or sits in a bus).
const mid = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const unseen = () => document.hidden && !inPip();
// Told by a real call, 2026-12-31 (four people, two hours, 300 ms): begun anew eighteen times, mostly after a second's dip or because the camera of the phone had paused, with megabits left and the voice whole. Ten of the new connections were cut a few seconds later,
// on both sides at once (that network does not like fresh ways), and 40 to 99 % of the voice was missing for 10-25 seconds each time. A picture that needs half a minute to its full size is nothing against that. So only what is really bad is worth it: next to nothing left for a picture (POOR), or a voice
// that comes more than 0.7 s late; and where a fresh connection was cut, it is not tried again for four minutes (anewCut).
const POOR = 350, LATE = 700; // kbit/s, ms
const camGap = (now) => { if (S.rawVideo && (S.rawVideo.muted || camHeld() || S.rawVideo.readyState === 'ended')) S.camGapAt = now; return now - (S.camGapAt ?? -1e9) < 30000; }; // our own camera gave nothing a moment ago: little was sent, so the estimate says nothing about the line
const anewCut = (b, at, now) => { // a way that is suddenly gone 1.5 to 16 s after its start. (With packets missing before it, it is the line itself that is bad again: nothing is learned from that)
  if (now < (S.noAnew || 0) || !(now - at > 1500 && now - at < 16000) || (b?.lossy > at + 1000 && now - b.lossy < 9000)) return; S.noAnew = now + 240000; logRow(`the fresh connection was cut after ${Math.round((now - at) / 1000)} s: not again for four minutes`); };
const NARROW = 700; // kbit/s. Without a break (slowTick) a line that has never carried more than this, theirs or ours, is left alone: it was not good before either, and two connections side by side take the voice apart for ten seconds. After a real break it helps even there (measured with 0.6 Mbit/s: seen and heard again after 4-17 s and not 12-23)
const mayAnew = (p, b, now) => now >= (S.noAnew || 0) && p.v >= 10 && now >= b.next && pcUp(p.pc) && !p.away && !unseen() && !S.moved && S.ws?.readyState === 1 && !S.probed && !S.echo?.mute && !(S.echo?.n && now - S.echo.at > 700);
function anew(p, b, now, thin, why) { logRow(`#${[...peers.keys()].indexOf(p.id) + 1} ${why}: begins anew`); b.gap = now - b.at < b.gap + 60000 ? Math.min(b.gap * 2, 160000) : 20000; b.at = now; b.next = now + b.gap; b.try = { at: now, late: !thin }; roundMove(p, !!p.round, 0, true); }
function slowTick(p, b, est, late, clean, now) {
  if (b.a.length >= 20) b.best = Math.max(b.best || 0, mid(b.a.map((x) => x[0])) || 0);
  if (b.try && now - b.try.at > 15000) { if (b.try.late ? late > 500 : est != null && est < (b.best || 0) * 0.35) { b.wait = Math.min((b.wait || 60000) * 2, 960000); b.till = now + b.wait; } else b.wait = 0; b.try = null; } // (did it help?)
  const seen = p.hint?.h > 0 && !p.hint.aw && p.hint.h > 360, cam = p.vSender?.track && !p.net?.paused && !S.sharing; if (!seen) b.sm = (b.sm || 0) + 1; else if (b.sm) { if (b.sm >= 5) b.free = now; b.sm = 0; } // (they had us in a small window, or did not look at all)
  const thin = clean && seen && cam && est != null && est < (b.best || 0) * 0.35 && est < POOR && !camGap(now), slow = clean && late > LATE + (p.lip?.set || 0); b.thin = thin || slow ? (b.thin || 0) + 1 : 0; const theirs = mid(b.a.map((x) => x[3]));
  if (b.thin < (thin && now - (b.free ?? -1e9) < 15000 ? 3 : 12) || now < (b.till || 0) || (theirs != null && theirs < NARROW) || (cam && est != null && (b.best || est) < NARROW) || !mayAnew(p, b, now)) return; b.thin = 0; anew(p, b, now, thin, `${thin ? `${Math.round(est)} of ${Math.round(b.best)} on a clean line` : `the voice ${Math.round(late)} ms late on a clean line`}`);
}
function roamTick(p, rep, pair, heard, alive, now) {
  if (S.sfuMode || !p.pc) return; camGap(now); const b = (p.bk ||= { a: [], on: 0, ok: 0, gap: 20000, at: -1e9, next: 0 }), gone = b.t && now - b.t > 2600; b.t = now;
  let lost = 0, got = 0, ts = 0, out = 0, rtt = null; rep.forEach((r) => { if (r.type === 'inbound-rtp') { lost += r.packetsLost || 0; got += r.packetsReceived || 0; } else if (r.type === 'remote-inbound-rtp' && r.timestamp > ts && r.roundTripTime > 0) { ts = r.timestamp; rtt = r.roundTripTime * 1000; out = r.fractionLost || 0; } });
  const q = b.q || {}, h = heard?.id === q.id ? heard : null, d = { lost: lost - (q.lost ?? lost), got: got - (q.got ?? got), s: h ? h.totalSamplesReceived - q.s : 0, c: h ? h.concealedSamples - q.c : 0, w: h ? h.jitterBufferDelay - q.w : 0, n: h ? h.jitterBufferEmittedCount - q.n : 0 }; if (ts === q.ts) { rtt = null; out = 0; }
  b.q = { lost, got, ts, id: heard?.id, s: heard?.totalSamplesReceived || 0, c: heard?.concealedSamples || 0, w: heard?.jitterBufferDelay || 0, n: heard?.jitterBufferEmittedCount || 0 };
  const inL = d.got + d.lost > 20 ? Math.max(0, d.lost) / (d.got + d.lost) : 0, miss = d.s > 0 && p.state.mic !== false ? d.c / d.s : 0, late = d.n > 0 ? (d.w / d.n) * 1000 : null; if (rtt != null) b.low = Math.min((b.low ?? 1e9) + 1, rtt);
  const est = pair?.availableOutgoingBitrate > 0 ? pair.availableOutgoingBitrate / 1000 : null, line = p.vSender?.track && !S.sharing && !p.net?.paused ? lineFor(p) / 1000 : null, hit = gone || !alive || inL > 0.15 || miss > 0.15 || out > 0.15 || (rtt ?? 0) > b.low + 400;
  if (inL > 0.08 || out > 0.08) b.lossy = now; if (miss > 0.5 && inL < 0.15 && p.pc && !S.moved && b.miss) anewCut(b, p.freshAt, now); b.miss = miss > 0.5; // (two looks one after the other: most of the voice is missing, and not because packets were lost)
  if (hit) { if (!b.on) { const a = b.a.slice(0, -2); b.on = now; b.was = a.length >= 6 ? { est: mid(a.map((x) => x[0])), line: mid(a.map((x) => x[1])), late: mid(a.map((x) => x[2])) } : null; b.eased = false; } b.last = now; b.ok = 0; return; }
  const clean = inL < 0.03 && miss < 0.05 && out < 0.03 && (rtt ?? 0) < b.low + 80;
  if (!b.on) { b.a.push([est, line, late, camOn(p) && !p.vp && p.tx?.sh > 360 ? p.lineIn?.kb ?? null : null]); if (b.a.length > 20) b.a.shift(); return slowTick(p, b, est, late, clean, now); }
  b.ok = clean ? b.ok + 1 : 0; const w = b.was, slow = late != null && w?.late != null && late > Math.max(LATE, w.late + 350); if (!w || now - b.last > 60000 || (b.ok >= 12 && now >= b.next && !slow && !unseen())) { if (w && !(est >= w.est * 0.4)) b.a = []; b.on = b.ok = 0; return; } if (b.ok < 2) return; // (a short dip before the real break must not make us forget how good the line was; and what was only in the way - too soon after the last time, their page away for a moment, somebody else's change - is waited for)
  const thin = !!(camTrackFor(p) || S.sharing) && w.est > 600 && est != null && est < w.est * 0.4 /* (only the voice is sent: the estimate means nothing) */ && est < POOR && !camGap(now), secs = Math.max(1, Math.round((b.last - b.on) / 1000));
  if ((thin || slow) && mayAnew(p, b, now)) return anew(p, b, now, thin, `the line is back after ${secs} s: ${Math.round(w.est || 0)} before, ${Math.round(est || 0)} now, voice ${Math.round(late || 0)} ms`);
  if (!b.eased && line != null && w.line > 0 && line < w.line * 0.6) { b.eased = true; const n = p.net; if (n) { Object.assign(n, { h: Infinity, lossH: Infinity, lossN: 0, rateK: 0, top: 0, tm: null, vk: 0, vg: null, ls: null, loss: 0, bad: 0, soft: 0, good: 0, rxBad: 0 }); if (n.ask) n.ask = null; } E.back(p.id); logRow(`#${[...peers.keys()].indexOf(p.id) + 1} the line is back after ${secs} s: no lids`); applyPeerQuality(p); }
}
// The same in a group, for our own line to the group server (from groupTick, once a second). A new session is made beside the old one, which goes on being heard on both sides until the new one brings something (S.moved.sfu, as when a call leaves the group server), and it begins with what was known of this line before the bad moment.
function roamGroup(sfu, rep, G, pair, now) {
  camGap(now);
  const b = (S.gbk ||= { a: [], on: 0, ok: 0, gap: 20000, at: -1e9, next: 0 }), other = b.sfu !== sfu, gone = !other && b.t && now - b.t > 2600; b.t = now; b.sfu = sfu; if (other) { b.q = b.low = null; b.next = Math.max(b.next, now + 20000); /* (it has just begun and is still filling) */ } if (b.on) echoTick(); /* (does our own way to the server answer as well? In a group nobody else asks) */
  let lost = 0, got = 0, ts = 0, out = 0, rtt = null; const v = new Map(); rep.forEach((r) => { if (r.type === 'inbound-rtp') { lost += r.packetsLost || 0; got += r.packetsReceived || 0; if (r.kind === 'audio' && sfu.midMap.get(r.mid)?.name === 'mic') v.set(r.id, [r.jitterBufferDelay || 0, r.jitterBufferEmittedCount || 0]); } else if (r.type === 'remote-inbound-rtp' && r.timestamp > ts && r.roundTripTime > 0) { ts = r.timestamp; rtt = r.roundTripTime * 1000; out = r.fractionLost || 0; } });
  const by = pair?.bytesReceived || 0, q = b.q; b.q = { lost, got, ts, by, v }; if (!q) return; if (ts === q.ts) { rtt = null; out = 0; }
  const dG = Math.max(0, got - q.got), dL = Math.max(0, lost - q.lost), inL = dG + dL > 20 ? dL / (dG + dL) : 0, waits = [...v].map(([id, [w, n]]) => { const o = q.v.get(id); return o && n > o[1] ? ((w - o[0]) / (n - o[1])) * 1000 : null; }).filter((x) => x != null), late = waits.length > 1 ? Math.min(...waits) : null; /* (all of them late: that is our line. One of them: theirs, and their own page puts it right for everybody) */ if (rtt != null) b.low = Math.min((b.low ?? 1e9) + 1, rtt);
  const est = pair?.availableOutgoingBitrate > 0 ? pair.availableOutgoingBitrate / 1000 : null, hit = gone || by <= q.by || inL > 0.15 || out > 0.15 || (rtt ?? 0) > b.low + 400;
  if (inL > 0.08 || out > 0.08) b.lossy = now; if (gone || by <= q.by) { if (b.dead && !S.moved) anewCut(b, b.at, now); b.dead = true; } else b.dead = false;
  if (hit) { if (!b.on) { const a = b.a.slice(0, -2); b.on = now; b.was = a.length >= 6 ? { est: mid(a.map((x) => x[0])), late: mid(a.map((x) => x[1])), g: a.at(-1)[2], known: a.at(-1)[3] } : null; } b.last = now; b.ok = 0; return; }
  if (!b.on) { if (b.net) { b.net = false; b.a = []; } b.a.push([est, late, S.gWas, new Map([...(S.bigOk || [])].map(([k, x]) => [k, x instanceof Map ? new Map([...x].map(([n, y]) => [n, { ...y }])) : typeof x === 'object' ? { ...x } : x]))]); if (b.a.length > 20) b.a.shift(); return; }
  b.ok = inL < 0.03 && out < 0.03 && (rtt ?? 0) < b.low + 80 ? b.ok + 1 : 0; if (!b.was || now - b.last > 60000 || (b.ok >= 12 && now >= b.next + 3000)) { if (b.was && !(est >= b.was.est * 0.4)) b.a = []; b.on = b.ok = 0; b.net = false; return; } if (b.ok < 2) return;
  const w = b.was, thin = !!camTrackFor(null) && w.est > 600 && est != null && est < w.est * 0.4 && est < POOR && !camGap(now), slow = late != null && w.late != null && late > Math.max(LATE, w.late + 350); if (!(thin || slow) || now < (S.noAnew || 0) || now < b.next || S.sharing || unseen() || S.moved || S.sfu !== sfu || !S.sfuUp || !sfu.sound() || S.ws?.readyState !== 1 || S.probed || S.echo?.mute || (S.echo?.n && now - S.echo.at > 700)) return;
  logRow(`group: the line is back after ${Math.max(1, Math.round((b.last - b.on) / 1000))} s: ${Math.round(w.est || 0)} before, ${Math.round(est || 0)} now, voice ${Math.round(late || 0)} ms: a new session beside the old one`); b.gap = now - b.at < b.gap + 60000 ? Math.min(b.gap * 2, 160000) : 20000; b.at = now; b.next = now + b.gap; b.on = b.ok = 0; b.a = [];
  S.sfu = null; sfu.onTrack = () => {}; sfuDown(); S.moved = { pcs: [], sfu, at: now, t0: now, iv: setInterval(moveDone, 500) }; sfu.setEncoding({ videoBps: 1e6, half: true, hOff: true, qBps: 120000, fps: 20, camScale: camScaleNow(), audioBps: (S.studio ? VOICE.studio : VOICE.plain)[1], share: false, screen: null, low: null }); // (the old picture gives way, its voice is not touched)
  const same = !b.net; /* (perhaps another network: then nothing of before is taken along, see groupForget) */ groupForget(); b.net = false; S.gWas = same && w.g ? { ...w.g, at: now } : null; try { localStorage.removeItem('gc-line'); } catch {} S.bigOk = same ? w.known : new Map(); S.thin = null; E.back('sfu'); for (const p of peers.values()) { clearTimeout(p.pullT); Object.assign(p, { got: new Set(), busy: new Set(), wait: new Set(), tries: 0, held: p.got?.size > 0, thin: false, hTill: 0, hN: 0 }); } startSfu();
}
const roundNew = () => ({ st: 'no', n: 0, avg: 0, l0: 0, at: 0, t: 0, sum: 0, c: 0, next: 0, wait: 60000 });
const roundWorth = (r, lost, rtt) => r.lost <= Math.max(1, lost * 35) && r.ms <= rtt + 80; // (r: there and back over the relay, lost in per cent; lost: 0-1 on the way in use, one direction. A third of the losses at most, and no more than 80 ms longer: a talk feels more than that)
function roundTick(p, lost, rtt, now, wait) { // once a second for every direct connection. wait: a verdict on our own rate is still out
  if (!(p.v >= 10) || S.sfuMode || !pcUp(p.pc) || p.away) return; const d = (p.rd ||= roundNew()), dt = Math.min(now - (d.t || now), 3000) / 1000, say = (x) => logRow(`#${[...peers.keys()].indexOf(p.id) + 1} ${x}`), pc = (x) => (x * 100).toFixed(1) + ' %'; d.t = now; if (document.hidden) { d.at = now; return; }
  const stop = (why) => { say(why); const n = { ...roundNew(), next: now + 600000 }; if (p.round) { const np = roundMove(p, false); if (np) np.rd = n; } else p.rd = n; };
  d.avg += (lost - d.avg) * Math.min(1, dt / 10);
  if (d.st === 'no') {
    if (wait || p.path === 'relay' || !p.path) return; d.n = lost >= (rtt >= 120 ? 0.03 : 0.05) ? d.n + dt : Math.max(0, d.n - dt);
    if (d.n >= 10 && now >= d.next && !p.side) { d.n = 0; d.next = now + d.wait; d.wait = Math.min(d.wait * 2, 600000); d.l0 = Math.max(d.avg, 0.02); d.at = now; d.st = 'ask'; p.sideNext = 0; freshIce().then(() => peers.get(p.id) === p && sideTest(p, true)); }
  } else if (d.st === 'ask') {
    const r = p.sideRes?.at > d.at ? p.sideRes : null; if (!r) { if (now - d.at > 14000) d.st = 'no'; return; } d.l0 = Math.max(d.avg, d.l0 * 0.7); const go = roundWorth(r, d.l0, rtt);
    say(`directly ${pc(d.l0)} lost, ${Math.round(rtt)} ms; through a server ${r.lost.toFixed(1)} %, ${r.ms} ms: ${go ? 'going round' : 'stays direct'}`); d.st = 'no'; const np = go && roundMove(p, true); if (np) np.rd = { ...d, st: 'try', at: now, on: 0, sum: 0, c: 0 };
  } else if (d.st === 'try') {
    if (!d.on) { if (p.path === 'relay') d.on = now; else if (now - d.at > 15000) stop('no way round was found'); return; }
    if (now - d.on < 4000) return; d.sum += lost; d.c++; if (now - d.on < 20000) return; const l = d.sum / d.c; if (l > Math.max(0.015, d.l0 * 0.6)) return stop(`the way round loses ${pc(l)}: back`); say(`the way round is kept: ${pc(l)} lost, ${Math.round(rtt)} ms`); d.st = 'yes'; d.avg = l; d.n = 0;
  } else if (d.st === 'yes') { d.n = lost > Math.max(0.03, d.l0) ? d.n + dt : Math.max(0, d.n - dt); if (d.n >= 20) stop(`the way round loses ${pc(d.avg)} now: back`); }
}
// The way to our own server and back, once a second: when a call stands still for a moment, the side where this is late too is the side with the trouble (the log shows the usual and the worst of the last five seconds)
function echoTick() { const e = (S.echo ||= { n: 0, i: 0, a: [], at: 0 }), now = performance.now(); if (S.ws?.readyState !== 1 || S.ws.bufferedAmount > 4000 || document.hidden) { e.n = 0; return; } if (e.n && now - e.at < 8000) return; e.mute = !!e.n; /* (eight seconds without an answer: silent until one comes) */ e.n = (e.i = (e.i % 1e6) + 1); e.at = now; try { S.ws.send(JSON.stringify({ type: 'echo', n: e.n })); } catch { e.n = 0; } }
function echoSay() { const e = S.echo; if (!e) return '- -'; const w = Math.max(...e.a, e.n ? performance.now() - e.at : 0); e.a = []; return `${e.low < 1e8 ? Math.round(e.low) : '-'} ${w ? Math.round(w) : '-'}`; }
// The same rows go to our own server every half minute and at the end, so that nobody has to copy and send them by hand when a call was bad. Numbers about the line, the program and the size of the screen: no name, no room, no address, nothing of what is said or shown (the server writes them into its own output and nowhere else)
function logSend(all) {
  const L = S.linkLog, now = performance.now(); if (!L || !S.entered) return; L.sent ??= 0; S.logAt ??= now - 25000; if (L.sent >= L.rows.length || (!all && now - S.logAt < 30000)) return;
  for (let i = all ? 4 : 1; i > 0 && L.sent < L.rows.length; i--) { const r = L.rows.slice(L.sent, L.sent + 40).map((x) => String(x).slice(0, 500)); if (!wsSend({ type: 'log', at: L.at, i: L.sent, r, ...(L.sent ? {} : { d: logHead() }) })) return; L.sent += r.length; S.logAt = now; } // (no connection to the server: they wait for it)
}
function logKeep(L) { if (L === S.linkLog) logSend(); if (L.rows.length > 900) { L.rows.splice(0, 100); if (L.sent) L.sent = Math.max(0, L.sent - 100); } if (L.rows.length < 6 || L.rows.length % 6 === 0) put('gc-linklog', JSON.stringify(L)); }
addEventListener('visibilitychange', () => { if (document.hidden) logSend(true); });
addEventListener('pagehide', () => { logSend(true); if (S.linkLog?.rows.length) put('gc-linklog', JSON.stringify(S.linkLog)); });
function logRow(txt) { const L = (S.linkLog ||= { at: new Date().toISOString().slice(0, 16), rows: [] }), sec = Math.round((Date.now() - S.startedAt) / 1000); L.rows.push(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} ${txt}`); logKeep(L); }
// What the group server reports about our line, once per REPORT: the statistics show the same old one again every second until the next comes (after one second, or after five), and one heavy moment counted five times spoilt experiments and made pictures smaller.
// Of the last three reports the middle one counts, so a single outlier (a key frame in the queue, a radio that changes its cell) is nobody's verdict; two in a row are. The round trip from the reports about our picture; from the path's own checks only while there are none.
const mid3 = (a, v) => { a.push(v); if (a.length > 3) a.shift(); const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
function newReports(G, pair, rin, now) {
  const seen = (k, id) => (G[k] === id ? false : ((G[k] = id), true)), r = rin && seen('rk', `${rin.id}/${rin.timestamp ?? now}`), c = pair && seen('ck', `${pair.id}/${pair.responsesReceived ?? now}/${pair.totalRoundTripTime ?? ''}`);
  if (r && typeof rin.fractionLost === 'number') { G.loss = G.loss * 0.7 + mid3((G.l3 ||= []), Math.min(1, Math.max(0, rin.fractionLost))) * 0.3; G.lossAt = now; } else if (now - (G.lossAt ?? now) > 10000) G.loss *= 0.7; // (no report for ten seconds: the last one is about another line)
  const own = r && rin.roundTripTime > 0; if (own) G.rrAt = now; const by = now - (G.rrAt ?? -1e9) < 10000 ? 'rin' : 'pair', rt = by === 'rin' ? (own ? rin.roundTripTime * 1000 : 0) : c ? (pair.currentRoundTripTime || 0) * 1000 : 0; if (!(rt > 0)) return;
  if (G.rby !== by) { G.rby = by; G.r3 = []; G.rtt = 0; G.low = 1e9; } const m = mid3(G.r3, rt); G.rtt = G.rtt ? G.rtt * 0.7 + m * 0.3 : m; G.low = Math.min(G.low + 1, rt);
}
// A group, once a second: the big copy goes up once and everybody who shows it large gets it, so it is one more stream for the same engine. The small copies keep their share.
function groupSend(sfu, G, { all, pair, rin, msrc, codecs }, now) {
  newReports(G, pair, rin, now); const rtt = G.rtt || 0, dt = G.ts ? (now - G.ts) / 1000 : 0; G.ts = now;
  for (const r of all) { const k = r.rid || 'f', b = r.bytesSent || 0; G.kb[k] = dt && G.up[k] != null && b >= G.up[k] ? Math.min(((b - G.up[k]) * 8) / dt / 1000, r.targetBitrate > 0 ? r.targetBitrate / 770 : Infinity) : 0; G.up[k] = b; } // (at most 1.3 of what the encoder aims at: the browser fills an allowance that a copy does not use with packets sent again, and counts them as that copy's. The smallest one 'had' a megabit that way, and looked like a scene that needs it)
  for (const r of all) { const c = ((G.own ||= {})[r.rid || 'f'] ||= {}), l = Math.min(r.frameWidth || 0, r.frameHeight || 0), codec = codecs[r.codecId] || ''; qpRead(c, r, codec); ownNeed(c, l ? { q: c.q, kb: G.kb[r.rid || 'f'], need: needFor(l, codec), h: l } : { kb: 0 }); /* (a copy that is off has no size any more after five seconds: it still has to forget the scene it knew) */ } // (every copy by its own coarseness: at the same bits per point a small one is coarser than a big one)
  const f = all.find((r) => (r.rid || 'f') === (S.sfuPlan?.half ? 'h' : 'f')); if (!f || !S.sfuPlan || !camTrackFor(null) || G.pz || S.sfuPlan.only) { E.step(G.scr || []); return; } if (!f.frameWidth && now - G.t0 < 8000) return; const codec = codecs[f.codecId] || '', fps = f.framesPerSecond || 0, h1 = Math.min(f.frameWidth || 0, f.frameHeight || 0) || 720, h = G.hair?.to && Math.abs(h1 - G.hair.to) <= 2 ? G.hair.from : h1; /* (a hair smaller only to begin again: for the engine it is the same size) */ qpRead(G, f, codec);
  if (S.rawVideo?.muted || S.rawVideo?.readyState === 'ended' || camHeld() || (document.visibilityState === 'hidden' && (IS_IOS || Fx.running()))) G.still = now + 3000;
  { const k = S.sfuPlan.half ? 'h' : 'f', top = all.find((r) => (r.rid || 'f') === k); if (top?.framesPerSecond > 0 && top.framesPerSecond <= 2 && G.kb[k] < 20 && !(pair?.availableOutgoingBitrate < 150000)) G.still = Math.max(G.still || 0, now + 2500); } // (the black page of a silent camera, see adaptTick)
  // Who looks at the big copy, and whom do our extra bits hurt? Somebody who stuttered before we added any is not our doing (then only when a third of them do); somebody who had the big copy and was moved to the half one by the server is.
  const k = E.k('sfu'), had = (G.had ||= new Set()), was = (G.was ||= new Set()); let big = 0, sick = 0, old = 0, mute = 0;
  for (const p of peers.values()) {
    const m = p.hint; if (p.away) continue; if (m?.g == null) { if (now - (p.sinceAt ||= now) < 30000) mute++; continue; } if (now - m.at > 50000) continue; const full = m.g >= h * 0.8, bad = !!m.lv && now - m.at < 7000 && !(m.q && m.f >= fps * 0.7);
    if (full) { big++; if (bad) { if (k > 1 && !was.has(p.id)) sick++; else { old++; was.add(p.id); } } else was.delete(p.id); if (k === 1) had.add(p.id); } else if (k > 1 && had.has(p.id) && m.h >= h * 0.5 && m.g > 0) { sick++; } else if (k === 1) had.delete(p.id);
  }
  const ids = [S.id, ...peers.keys()].sort(), turn = Math.floor(Date.now() / 20000) % ids.length === ids.indexOf(S.id); // (everybody's extra bits meet at the same viewers: one person asks at a time, twenty seconds each, by the clock)
  if (old * 3 > big) sick += old; G.cpu = f.qualityLimitationReason === 'cpu' ? Math.min((G.cpu || 0) + 1, 8) : Math.max(0, (G.cpu || 0) - 1);
  const max = S.sfuPlan.f / 1000, avail = pair?.availableOutgoingBitrate > 0 ? Math.max(0, (pair.availableOutgoingBitrate / 1000 - 110) * 0.9 - (S.sfuPlan.half ? 0 : G.kb.h || 0) - (G.kb.q || 0)) : null, sent = G.kb[S.sfuPlan.half ? 'h' : 'f'] || 0, queue = rtt > G.low + 100, own = sick > 0 || queue || (avail != null && sent > 0 && avail < sent * 1.15), loss = G.loss >= (own ? 0.02 : 0.15);
  E.step([...(G.scr || []), { key: 'sfu', run: sfu, mem: `${E.codecOf(codec)}/${Math.round(h)}/g`, src: camTrackFor(null)?.id, h, kbps: sent, max, cap: Math.max(max, S.sfuPlan.cap / 1000), avail, need: needFor(h, codec), q: G.q, qp: fps ? G.qp : null, fps, ref: E.care.goal(30), cpu: G.cpu >= 4, still: now < (G.still || 0) || (!!G.hair?.idle && now - G.hair.tick < 2500), lost: G.loss, own, held: G.loss >= 0.03 || !turn, small: !big || mute > 0,
    hard: now - G.t0 < 8000 || S.sharing || !/^(max|ultra)$/.test(S.quality), worn: G.cpu >= 6 || (E.care.H.st !== 'ok' && !E.care.steady()), heat: G.cpu >= 4 || (E.care.H.st !== 'ok' && !E.care.steady()), loss: G.loss >= 0.03, rx: sick > 0, hurt: loss || sick > 0 || queue || (k > 1 && !fps), full: queue, quiet: G.loss < 0.005 && rtt < G.low + 40, short: avail != null && avail < max * 0.97 && sent > avail * 0.7 }]);
  if (E.k('sfu') !== S.sfuPlan.k) applySfuQuality();
}
// Does this device keep up with its three copies? The same judge as in a direct call (careTick), and the same memory: hot in a call of two, it starts small here, and the other way round.
function groupDevice(sfu, G, st, now, warm) {
  const f = st.all.find((x) => (x.rid || 'f') === (G.half ? 'h' : 'f')), s = S.rawVideo?.getSettings?.() || {}, top = Math.min(s.width || 1920, s.height || 1080) / (IS_MOBILE ? 1.5 : 1), codec = st.codecs[f?.codecId] || '', cool = () => E.cool('sfu');
  E.care.step({ phone: IS_MOBILE, key: careKey(codec, false), top, load: 1.3 /* (three encoders at once are more work than their points) */, h: Math.min(f?.frameWidth || 0, f?.frameHeight || 0) /* (the size really packed: the line makes the big copy smaller too, and the time for a frame is compared by size) */, fps: f?.framesPerSecond || null, ref: Math.min(s.frameRate || 30, sharpNow() ? 24 : 30), cam: st.msrc?.framesPerSecond, src: S.rawVideo?.id, cpu: f?.qualityLimitationReason === 'cpu', tired: G.cpu >= 6, en: f?.framesEncoded, et: f?.totalEncodeTime, cool,
    idle: warm || S.sharing || !(f?.framesPerSecond > 0) /* (nobody asks for the big copy or the half one, or the line has stopped it: no frames, no verdict) */ || !camTrackFor(null) || now < (G.still || 0) || document.visibilityState === 'hidden' || !!G.hair?.idle, net: G.loss >= 0.03 || !!G.shortN || !!G.crumbs || f?.qualityLimitationReason === 'bandwidth' }); const l = E.care.lim(top, 1.3), was = G.care ?? '', is = l.h + '/' + l.f; G.care = is; return was !== is && (was !== '' || is !== 'Infinity/Infinity');
}
// A line that carries hardly more than the voice, for five seconds, and the voice has stepped down already: the camera pauses, as in a direct call and with the same clock (a try after 8, 16, 30 s, or as soon as the line is clearly wide enough). Also while a screen is shown and starves: its letters come before the face.
// The camera's line is not left quite empty: two tiny pictures a second keep it, for a line that carries nothing for half a minute is forgotten by the server, and the way back would be a new session that cuts everybody's voice.
function groupPause(G, total, warm, now) {
  const was = !!G.pz, cam = !!camTrackFor(null) && !(S.sharing && !S.sfuDual), est = total == null ? null : (total - (S.studio ? VOICE.studio : VOICE.plain)[G.v || 0] / 800) * 0.9, sh = S.sharing && G.sh?.lvl >= 3;
  if (!cam) { G.pz = false; G.pzN = G.pzOk = 0; }
  else if (was) { G.pzOk = est >= 250 ? (G.pzOk || 0) + 1 : 0; if (!sh && (G.pzOk >= 8 || now - G.pzAt > G.pzHold)) { G.pz = false; G.pzUp = now; G.pzN = 0; } }
  else if (warm || est == null || now < (G.still || 0)) G.pzN = 0;
  else { const low = G.v >= 2 && est < 70 && now - (G.pzUp ?? -1e9) > 3000, face = sh && now - (G.pzUp ?? -1e9) > 15000; G.pzN = low ? (G.pzN || 0) + 1 : 0; if (G.pzN >= 5 || face) { G.pz = true; G.pzHold = face ? 20000 : now - (G.pzUp ?? -1e9) < 20000 ? Math.min((G.pzHold || 8000) * 2, 30000) : 8000; G.pzAt = now; G.pzOk = 0; if (now - (S.pauseAt || -1e9) > 60000) { S.pauseAt = now; toast(t('netPause'), 5000); } } }
  if (!!G.pz === was) return false; logRow(`group: the camera ${G.pz ? 'pauses' : 'is back'}`); for (const p of peers.values()) sendHint(p, now); return true; // (the others are told at once)
}
// Which copies of our camera go up. The others tell what they show (hint: h lines, r the copy they ask for) and what they get (g); the division itself is the engine's (copyPlan). A copy nobody has asked for in half a minute is switched off and its place goes to the others; asked for again it is back with the next second.
// The smallest one always goes up, with next to no bits while nobody looks at it: it is what a person whose line breaks down falls back on within a second, and what somebody who has just come in sees first.
// How much of a narrow line the smallest copy has. For the one person whose line broke down 15 % are enough; where many look at it (a room of small tiles) it is the picture, and it has up to a third; where nobody asks for a bigger one it has all there is.
const smallPart = (fOn, hOn, share) => (!fOn && !hOn ? 1 : 0.15 + 0.2 * share);
// Those who get the smallest one stutter: their lines, or ours? While our own line loses packets, or half of those who get a bigger copy stutter as well, or (nobody gets a bigger one) all of them at once, it is ours, and fewer bits for the smallest one would help nobody.
function smallOurs(G, full) {
  let big = 0, bad = 0, qs = 0, sore = 0; const now = performance.now(); for (const p of peers.values()) { const m = p.hint; if (p.away || !m?.g || now - m.at > 50000) continue; const ill = m.lv && !m.q && now - m.at < 7000; if (m.g >= full * 0.4) { big++; if (ill) bad++; } else { qs++; if (ill) sore++; } }
  return G.loss >= 0.02 || !!G.shortN || (big ? bad > 0 && bad * 2 >= big : qs > 1 && sore === qs);
}
function groupCopies(G, st, total, now, warm) {
  const f = st.all.find((x) => (x.rid || 'f') === 'f'), codec = st.codecs[f?.codecId] || '', need = (h) => needFor(h, codec), cam = S.rawVideo?.getSettings?.() || {}, full = Math.min(cam.width || 1920, cam.height || 1080) / camScaleNow(), x = E.dump().st.get('sfu'), P = S.sfuPlan || {}, C = (G.cp ||= { f: true, h: true, fs: 1, hB: P.h || 1040, qB: P.q || 390 });
  if (G.fullN !== full) { G.fullN = full; G.fN = 0; } // (the device or the preset changed the size: the same)
  const F = full / (C.fs || 1), up = (G.fN = C.f && G.kb.f > 30 ? (G.fN || 0) + 1 : 0) > 8 /* (a copy that has just begun needs its time to reach them) */, views = []; let qSeen = false, some = 0, qs = 0, sore = 0; const mark = (k) => (G[k + 'At'] = now);
  for (const p of peers.values()) {
    const m = p.hint; if (p.away) continue; some++; if (m?.g == null || !(m.h > 0) || now - m.at > 50000) { mark('f'); mark('h'); qSeen = true; views.push({ want: full, can: 'f' }); continue; } // (an old page, or one that has just come in: it may want anything)
    const want = Math.min(m.h, full), s = want / F, ask = m.r || (s > 0.62 ? 'f' : s > 0.31 ? 'h' : 'q'), got = !m.g ? '' : m.g >= F * 0.8 ? 'f' : m.g >= full * 0.4 ? 'h' : 'q', less = ask === 'f' && up && got !== 'f'; // (up: it really goes out, so it is their line that does not take it, or the server that does not trust it yet)
    if (less && got === 'q' && C.h) { if ((p.hN = (p.hN || 0) + 1) >= 20) { p.hN = 0; p.hTill = now + (p.hW = Math.min((p.hW || 30000) * 2, 600000)); } } else { p.hN = 0; if (got === 'h') p.hW = 0; } // (their line does not even carry the half copy: made for them in vain, looked at again after one minute, then two ...)
    if (ask === 'f') mark('f'); if (ask === 'h' || (less && !(now < p.hTill))) mark('h'); if (ask === 'q' || got === 'q') qSeen = true; if (got === 'q') { qs++; if (m.lv && !m.q && now - m.at < 7000) sore++; } views.push({ want, can: less && got ? 'h' : 'f' });
  }
  // The two small copies get no more than they are clean with: the browser keeps for them what they are allowed, used or not, and it is missing in the big one
  const own = G.own || {}, qF = Math.max(120, cleanWith(own.q, need(full / 4))), hF = Math.max(150, cleanWith(own.h, need(full / 2))), ref = Math.min(st.msrc?.framesPerSecond || 30, E.care.H.f), fps = f?.framesPerSecond || 0, why = f?.qualityLimitationReason, sick = C.f && (why === 'bandwidth' || (why == null && G.kb.f < 30)) /* (a browser that does not say why) */ && fps < ref * 0.6 && now - (C.at ?? -1e9) > 2500 || G.crumbs > 0, thin = G.crumbs >= 2, cut = (G.cutN = (G.cutN || 0) * 0.95 + sick) > 4.5; // (sick: the line is short, and the browser drops frames of the big copy or has switched it off; cut: for five seconds, or every now and then, on and off)
  if (!some) { mark('f'); mark('h'); } const on = (k) => now - (G[k + 'At'] ??= now) < 30000, fOn = on('f'), ask = on('h'), B = total == null ? (thin ? G.kb.f + G.kb.h + G.kb.q : Infinity) /* (no estimate, and the big one starves: then the line carries about what goes out) */ : Math.max(0, (total - 110) * 0.9), tight = sore * 3 >= qs && sore > 0 && !smallOurs(G, full) && (now < (G.qTill || 0) || ++G.soreN >= 3), qB = qSeen && !(now < (G.qTill || 0) || tight) ? Math.round(Math.max(120, Math.min(P.q || 390, B * smallPart(fOn, ask, qs / Math.max(some, 1)), qF))) : 120, mx = P.top || 2600; // (the ceiling of the big copy, also while it is off: P.f is then that of the half one)
  if (!sore) G.soreN = 0; else if (tight) { if (!(now < (G.qTill || 0))) G.qHold = now - (G.qTill ?? -1e9) < 30000 ? Math.min(G.qHold * 2, 600000) : 60000; G.qTill = now + G.qHold; } // (a third of those who get the smallest one do not even get that whole: fewer bits for it, as long as it takes)
  // A line that carries the big copy with room to spare keeps a cheap half one in reserve: without it whoever loses the big one for a moment falls to a quarter of the lines. On after ten good seconds, off after three short ones, and then asked again after four minutes, eight ... (the estimate promises more than the line carries while less is sent)
  const spare = Math.round(need(full / 2) * 0.5), had = !!C.net, fits = fOn && (had || !(now < G.netTill)) && B >= (mx + qB + spare) * (had ? 1 : 1.25); G.netN = fits ? Math.min((G.netN || 0) + 1, 10) : had ? (G.netN || 0) - 4 : 0;
  C.net = had ? G.netN > 0 : G.netN >= 10; if (had && !C.net && fOn) G.netTill = now + (G.netHold = Math.min((G.netHold || 120000) * 2, 1200000)); const hOn = ask || C.net; C.ask ??= ask;
  (G.bs ||= []).push(total == null ? Infinity : B); if (G.bs.length > 12) G.bs.shift();
  const hd = G.kb.f > 30 && own.f?.s != null && own.h?.s != null ? (G.hd = own.h.s - own.f.s) : G.hd ?? 6, big = own.f?.s != null ? own.f : own.h?.s != null ? { s: own.h.s - hd, hi: own.h.hi - hd } : null; // (the big copy is off: the half one tells about the scene, but it is coarser at the same rate, and taken by its own word a quiet scene looked like a busy one and the big copy never came back)
  const low = Math.min(...G.bs), hNow = Math.min(C.hB, C.hN ?? Infinity), lk = leastSeen((G.least ||= { k: 1, n: 0, on: [], till: 0 }), { h: F, room: Math.min(B * 1.05 - C.qB - (C.h ? hNow : 0), mx), on: up && fps >= ref * 0.8, cut: sick }, now);
  C.ok = (C.ok || 0) + (G.kb.f > 30 && fps >= ref * 0.8);
  const o = copyPlan({ B, lk, low, full, need, q: x?.q, b: x?.b, part: G.qp > 36 ? 0.85 : 0.6 /* (a coarse picture shows that this scene needs its bits; a quiet one does with fewer) */, mx, capH: P.h || 1040, views, hOn: ask, qB, own: { f: big ?? undefined, h: own.h, q: own.q }, hN: hF, fine: G.kb.f > 30 && own.f?.qp != null && own.f.qp <= 28 && fps >= ref * 0.8, sick: sick || cut, was: { ...C, hB: hNow } });
  const put = (n, why) => { const was = C.fs; if (C.fs !== (fOn && n.f ? n.fs : 1)) G.fN = 0; /* (another size: what they report is still the old one, and says nothing about their lines) */ Object.assign(C, { f: fOn && n.f, h: hOn || (fOn && !n.f), fs: fOn && n.f ? n.fs : 1, hB: ask || !fOn || !n.f ? n.hB : spare, ask, qB, hN: hF, at: now, short: fOn && !n.f, thB: thin && fOn && !(n.f && n.fs === was) ? B : null }); G.half = !C.f; G.fs = C.fs; G.shortN = G.longN = G.cutN = G.oldN = G.tryN = C.ok = 0; C.first = false; if (thin && G.few && C.f && C.fs === was && f?.frameWidth) groupAnew(G, f, (G.hair ||= { k: 1, h: 0, at: -1e9, wait: 5000, n: 0 }), now); /* (it gets its bits now, and an encoder that began with none stays lame for a long time, see groupLimp) */ G.crumbs = 0; logRow(`group: copies ${C.f ? 'f ' + Math.round(full / C.fs) + ' ' : ''}${C.h ? 'h ' + (C.f ? C.hB : '') + ' ' : ''}q, ${why}`); return true; };
  const same = C.f && o.down.f && o.down.fs < C.fs ? { ...o.down, fs: C.fs } : o.down; // (the half copy comes or goes: that is no proof for a bigger big one. It was enlarged here a second after the line had made it smaller)
  if (had && !C.net && !ask && fOn && C.f && C.h) { C.h = C.ask = false; logRow('group: copies, no half one in reserve'); return true; } // (that alone: whether the big one still fits is looked at for five seconds, as always)
  if ((fOn && !C.f && !C.short) || (hOn && !C.h)) return put(same, ask || fOn && !C.f ? 'asked for' : 'the half one in reserve'); if ((C.f && !fOn) || (C.h && !hOn && !C.short)) return put(same, 'nobody looks'); if (C.f && C.h && hOn && C.ask !== ask) return put(same, ask ? 'asked for' : 'the half one in reserve'); let other = false;
  // (somebody begins to move: the small copies need more at once, and all of it taken from the big one in the same second switched that off for as long as they moved. They get what leaves the big one its least; who gives way for good is decided by copyPlan)
  const keep = C.f ? Math.min(least(F) * lk * 1.05, mx) : 0, qN = C.f && qB > C.qB ? Math.max(C.qB, Math.min(low - keep - (C.h ? hNow : 0), qB)) : qB, hN = C.f && C.h ? Math.min(hF, Math.max(low - keep - Math.max(qN, C.qB), hNow)) : hF;
  if (Math.abs(C.qB - qN) > C.qB * 0.3) { C.qB = qN; other = true; } if (Math.abs(Math.min(C.hB, hN) - hNow) > hNow * 0.25) { C.hN = hN; other ||= C.f && C.h; }
  G.shortN = fOn && o.short && (G.kb.f > o.left * 0.7 || G.kb.f < 30 || sick) /* (the browser gave the big copy up altogether) */ ? (G.shortN || 0) + 1 : Math.max(0, (G.shortN || 0) - 1) /* (at the end of a line the estimate saws up and down: one better second is no other line) */; G.longN = fOn && o.up.f && (!C.f || o.up.fs < C.fs || (o.up.fs === C.fs && !(now < C.sameTill) && o.up.cost < o.now - views.length / 2)) ? (G.longN || 0) + 1 : 0; // (too much for the line: five seconds; more than enough: ten, and twice as long after every step up that did not hold: the estimate promises more than a narrow line carries while little is sent)
  const climbs = !own.f?.h && B > G.bs.at(-4) * 1.05; if (((cut && !climbs) || thin || G.shortN >= (now - (C.upAt ?? -1e9) < 9000 || (warm && !climbs) ? 3 : climbs ? 10 : 5)) /* (a try that fails is over sooner; a big copy that the browser has not even begun with takes nothing from the others: while the estimate is still on its way up, as in the first seconds of a call, it gets five seconds more) */ && (!o.down.f || o.down.fs > C.fs || o.down.hB < C.hB)) { const ago = now - (C.upAt ?? -1e9), fell = C.ok >= 8 && B < C.upB * 0.7; /* (it ran well for eight seconds, and then the line itself broke down: that says nothing against the step) */ if ((ago < 30000 && !fell) || (ago < 120000 && B > C.upB * 0.8) /* (the line is the same and the scene is not: somebody who moves every now and then) */) { C.hold = Math.min((C.hold || 10) * 2, o.down.f || (total == null && !thin) ? 320 : 60); C.noB = C.upB; } /* (without the big copy little is sent, and the estimate cannot show that the line has become wide: three seconds of trying once a minute. Where nobody says what the line carries the same, since crumbs are seen in two looks: it waited for up to five minutes, on a line that was long wide again) */ return put(o.down, 'the line'); } if (C.hold > 10 && !G.longN && now - C.upAt > 120000) C.hold = 10;
  const past = total != null && C.thB != null && !(C.hold > 10) && G.longN >= 4 && Math.min(...G.bs.slice(-4)) > C.thB * 1.6; // (taken away after two looks, because of crumbs, and four looks in a row show a line that carries far more than it did then: it was a moment, or the estimate was still on its way up in the first seconds of a call. Judged by the lowest of twelve seconds it was away for sixteen, on a good line. Did it not hold, the next one has to wait as ever)
  if (C.first && !warm && o.up.f && o.up.fs <= C.fs && o.up.hB > C.hB && o.up.cost < o.now - views.length / 2) return put(o.up, 'there is room'); // (it began with little, and now it is seen that somebody needs it: at once, this first time)
  G.oldN = fOn && o.old.f && (!C.f || (x?.q == null && o.old.fs < C.fs)) ? (G.oldN || 0) + 1 : 0; if (G.oldN >= Math.max(30, C.hold || 0)) { C.upAt = now; C.upB = B; return put(o.old, 'it would fit again'); } // (off, and what would be kept if it were on would fit for half a minute: without this a line between the two bounds stays for ever as it happened to begin. The same for its size where the browser does not say how coarse it is)
  G.tryN = fOn && !C.f && B < Infinity && B > (G.kb.h + G.kb.q) * 1.2 && G.loss < 0.02 ? (G.tryN || 0) + 1 : 0; if (G.tryN >= Math.max(20, C.hold || 0)) { C.upAt = now; C.upB = B; return put({ f: true, fs: 1.5, hB: Math.round(Math.min(C.hB, need(full / 2) * 0.5)) }, 'a try'); } // (the estimate stands above all we send: it is we who send little, not the line that is full, and it can never show that there is room for more. A line that is really full has no such gap and is left in peace)
  if (past || G.longN >= (B > C.noB * 1.25 ? 10 : C.hold > 10 ? C.hold : big?.hi < 23 || B > C.upB * 1.5 ? 5 : 10 /* (measured, and quiet: such a step costs little; or the estimate has grown by half since the last step) */)) /* (clearly more than at the last try that failed: another line, no need to wait) */ if (past || (o.sure.f && (o.sure.fs === o.up.fs || !C.f)) || G.longN >= 18) /* (the estimate saws up and down, and a bigger copy that the browser switches off at every low point is worse than none: does the size fit the lowest of the last twelve seconds as well? If that does not come, the size that does) */ { const n = !past && o.sure.f && o.sure.fs > o.up.fs && (!C.f || o.sure.fs < C.fs) ? o.sure : o.up; if (C.f && n.fs === C.fs) C.sameTill = now + (C.sameWait = Math.min((C.sameWait || 15000) * 2, 480000)); /* (the same size, the bits divided in another way: each time it looks a little better the other way round, and with nine people it went to and fro every twelve seconds. So the next time after half a minute, one, two ...) */ C.upAt = now; C.upB = B; return put(total == null && C.f && n.fs === C.fs ? { ...n, hB: Math.min(n.hB, C.hB * 2) } /* (no estimate: the half copy grows step by step) */ : n, 'there is room'); } return other || groupLoad() !== P.n;
}
// The rest of what a direct call has for a weak line and a hot device, for the one connection of a group. Once a second.
// A second, smaller copy of the screen, only while somebody asks for it (their line does not carry the big one, see scrFit) and only as long as our own line and processor have it to spare: as soon as the big one or the voices suffer, it goes. Once a second.
function screenHurt(n, now) { // everybody in the group receives our extra bits for the screen: does somebody suffer who was well without them? (An older page tells only about the faces, on the same line)
  const sore = [...peers.values()].filter((p) => !p.away && (([1, 2, 5].includes(p.scrSays?.s) && now - p.scrSays.at < 9000) || (p.hint?.lv && !p.hint.q && now - p.hint.at < 7000))).map((p) => p.id); if (!((n.k || 1) > 1)) n.sore = new Set(sore); return sore.some((id) => !n.sore?.has(id));
}
function lowCare(sfu, G, n, out, now) {
  const L = (G.lo ||= { lvl: 0, poor: 0, till: 0, wait: 60000, want: -1e9, step: now }), ask = [...peers.values()].filter((p) => !p.away && p.scrSays?.s >= 2 && p.scrSays.s < 5 && now - p.scrSays.at < 15000), on = !!sfu.real.sharel, was = L.lvl; if (ask.length) L.want = now; if (S.slSaid !== (on && !L.end)) { S.slSaid = on && !L.end; broadcastState(); } // (the others are told when it is there and when it goes, also after a new session of ours)
  const est = out.targetBitrate > 0 ? out.targetBitrate / 1000 : null; L.poor = n.lvl > 0 || (n.loss || 0) >= 0.04 || out.qualityLimitationReason === 'cpu' || (est != null && est < Math.min(shareNeed(sharePlan(0, 1)) + (on ? 0 : 450), sharePlan(0, 1).bps / 1000 * 0.95)) ? L.poor + 1 : 0;
  if (L.end) { if (now < L.end) return false; L.end = 0; sfu.replace('sharel', null); return true; }
  if (!on) { if (!ask.length || L.busy || L.poor || now < L.till || now - n.t0 < 8000 || !S.screenTrack) return false; L.busy = true; L.lvl = 0; L.step = now; sfu.addLine('sharel', S.screenTrack).then((ok) => { if (ok && S.sfu === sfu) { logRow('group: a smaller copy of the screen for somebody'); applySfuQuality(); } }, () => { L.till = now + 600000; }).finally(() => { L.busy = false; }); return false; }
  const off = L.poor >= 5 ? 'our line needs it' : now - L.want > 30000 ? 'nobody needs it' : ''; if (off) { if (L.poor >= 5) { L.till = now + L.wait; L.wait = Math.min(L.wait * 2, 960000); } L.end = now + 8000; L.lvl = LOW.length - 1; logRow('group: no smaller copy of the screen any more: ' + off); return true; } // (those who watch it change over meanwhile)
  if (ask.some((p) => p.scrSays.s === 4)) { if (L.lvl < LOW.length - 1 && now - L.step > 10000) { L.lvl++; L.step = now; } } else if (L.lvl && now - L.step > 60000) { L.lvl--; L.step = now; } return L.lvl !== was;
}
// The big copy limps: half of the camera's frames, coarse, with half of the bits it is meant to have or less, and the browser names no reason. That is neither the line nor this device: the encoder began (its connection, or its size) while there were hardly any bits, and stays as it was although it is allowed far more by then (H.264 in software, Chromium 158; seen for more than twenty seconds, twice: after a fourth person came, and after a shared screen ended. In both a new size cured it at once). It is rare: mostly few frames mean few bits, and the aim says so.
// What wakes it is a new beginning, and a new size is one: a hair smaller (702 lines for 720, and the next time back), with one whole picture. Not again within ten seconds, twenty, forty ...: if it does not help, it is something else after all, and the device and the copies are judged as ever.
const hair = (w, h) => { const l = Math.max(w, h), s = Math.min(w, h); for (let x = Math.floor((s * 0.985) / 2) * 2; x > s * 0.95; x -= 2) if (Math.abs((((l * x) / s) % 2)) < 1e-6) return s / x; return 1 / 0.98; }; // (both sides whole and even)
function groupAnew(G, f, H, now) { // the encoder of the big copy begins again, at a size that is a hair smaller, or the full one again
  const l = Math.min(f.frameWidth, f.frameHeight), s = bigScale() * camScaleNow(), on = H.k > 1 && H.h === s; H.at = now; H.n = 0; H.h = s; H.k = on ? 1 : hair(f.frameWidth, f.frameHeight); if (!on) { H.from = l; H.to = Math.round(l / H.k); } // (at another size than the last time the factor of then is not in force)
}
// The big copy lives on crumbs: the browser serves the small ones first, and what is left for the big one is less than it needs at its size. It does not always switch it off then, and often names no reason ('none'): it sends one to five frames a second, and everybody who is shown the big copy sees a picture that stands. That is told by three numbers together: few frames (compared with the camera, and with the half copy: in the dark, or on a computer that is too slow, that one has few as well), few bits, and no word about the processor.
// Two looks are enough (groupCopies decides then, by what the line carries: the bits of the small ones, a smaller big one, or none). A big copy that has not gone out yet is shown to nobody, and has the time it always had. Without targetBitrate (Safari) the bits really sent have to do.
function groupCrumbs(G, st, now) {
  const f = st.all.find((x) => x.rid === 'f'), h = st.all.find((x) => x.rid === 'h'), fps = f?.framesPerSecond || 0, C = G.cp, to = (f?.targetBitrate || 0) / 1000, l = Math.min(f?.frameWidth || 0, f?.frameHeight || 0), ref = Math.min(st.msrc?.framesPerSecond || 30, E.care.H.f, h?.framesPerSecond || 30), x = Math.min(least(l || 720) * Math.min(G.least?.k || 1, 1), S.sfuPlan?.top || Infinity); if (fps > 0 || G.kb.f > 10) G.fOut = now;
  const on = !!f && C?.f && !G.half && !S.sharing && now - G.t0 >= 1500 && now - (C.at ?? -1e9) > 2500 && now - (G.fOut ?? -1e9) < 4000 && !(now < (G.still || 0)) && ref >= 4 && f.qualityLimitationReason !== 'cpu', few = fps < ref * 0.6;
  G.crumbs = on && few && (to > 0 ? to < x * 0.9 : G.kb.f < x * 0.6) ? (G.crumbs || 0) + 1 : on && to > 0 && to < x * 0.7 && G.own?.f?.qp > 34 ? (G.crumbs || 0) + 0.7 : 0; G.few = few; // (all its frames still, but coarse and with so little that the browser is about to give it up: three looks. Seen: 540 lines at 200 kbit/s for four seconds, and then everybody's picture stood for a second and a half)
}
function groupLimp(G, st, now) {
  const f = st.all.find((x) => x.rid === 'f'), fps = f?.framesPerSecond || 0, ref = Math.min(st.msrc?.framesPerSecond || 30, E.care.H.f), to = (f?.targetBitrate || 0) / 1000, H = (G.hair ||= { k: 1, h: 0, at: -1e9, wait: 5000, n: 0 }), l = Math.min(f?.frameWidth || 0, f?.frameHeight || 0);
  const limp = !!f && f.active !== false && !S.sharing && !G.half && fps > 0 && ref >= 12 && fps < ref * 0.7 && to > 200 && G.kb.f < to * 0.6 && G.own?.f?.q > 28 && !/cpu|bandwidth/.test(f.qualityLimitationReason || ''); H.n = limp ? H.n + 1 : 0; H.tick = now; H.idle = (limp && now - H.at > H.wait) || now - H.at < 4000; // (idle: no verdict about the device meanwhile)
  if (limp || !H.seen) H.seen = now; else if (now - H.seen > 120000) H.wait = 5000; if (H.n < 3 || now - H.at < H.wait || !l) return false; H.wait = Math.min(H.wait * 2, 320000); groupAnew(G, f, H, now); logRow(`group: the big copy limps (${Math.round(fps)} of ${Math.round(ref)} frames, ${Math.round(G.kb.f)} of ${Math.round(to)} kbit/s), its encoder begins again`); return true;
}
function groupCare(sfu, G, rep, st, now) {
  const total = st.pair?.availableOutgoingBitrate > 0 ? st.pair.availableOutgoingBitrate / 1000 : null, warm = now - G.t0 < 8000; let ch = false;
  if (S.sharing && S.sfuDual) { // the screen
    const { out, msrc, rin, pair, codecs } = senderStats(rep, sfu.senders?.sharev), n = (G.sh ||= { lvl: 0, bad: 0, good: 0, downAt: -1e9, upAt: -1e9, t: now, t0: now, bytes: out?.bytesSent || 0, hold: 8 });
    if (out) { const kbps = now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : 0; n.t = now; n.bytes = out.bytesSent; n.kbps = kbps; n.fps = out.framesPerSecond ?? null; if (now - n.t0 > 8000 && kbps >= 0) ch = shareStep(n, { now, est: out.targetBitrate > 0 ? out.targetBitrate / 1000 : total, kbps, why: out.qualityLimitationReason || 'none', fps: n.fps, src: msrc?.framesPerSecond, faceLow: n.lvl > 0 || !!n.press || !camTrackFor(null), face: 0, lines: 1, codec: '' }); }
    shareTold(n); if (typeof rin?.fractionLost === 'number') n.loss = (n.loss || 0) * 0.7 + Math.min(1, Math.max(0, rin.fractionLost)) * 0.3;
    const avail = total == null ? null : Math.max(0, total * 0.9 - 110 - (G.kb.f || 0) - (G.kb.h || 0) - (G.kb.q || 0) - (sfu.real.sharel && G.lo ? lowPlan(G).bps / 1000 : 0)); if (out && now - n.t0 > 8000 && screenAsk(n, { now, avail, why: n.why, lines: 1, codec: '', busy: false })) ch = true;
    if (out) { G.scr = [screenOf('sfu/s', n, out, { run: n, now, codec: codecs[out.codecId] || '', pl: sharePlan(n.lvl, 1), kbps: n.kbps, avail, src: msrc?.framesPerSecond, rin, pair, hurt: screenHurt(n, now) })]; const k = moreSh('sfu/s', n); if (k !== (n.k || 1)) { n.k = k; ch = true; } } // (the engine looks after the letters here as well: it is given this with its next step)
    if (out && lowCare(sfu, G, n, out, now)) ch = true;
  } else if (G.sh) { G.sh = G.scr = G.lo = null; if (sfu.real.sharel) sfu.replace('sharel', null); ch = true; }
  if (!warm && total != null) { // the voice
    const v = G.v || 0, only = !camTrackFor(null) && !S.sharing /* (the estimate cannot grow far above the little that is sent) */, to = only ? (total < 45 ? 3 : total < 65 ? 2 : total < 85 ? 1 : 0) : total < 120 ? 3 : total < 200 ? 2 : total < 320 ? 1 : 0; if (to > v) { G.vUp = 0; if (++G.vDn >= 4) { G.v = to; G.vDn = 0; ch = true; } } else { G.vDn = 0; if (v && total > (only ? [0, 105, 80, 60] : [0, 420, 300, 200])[v]) { if (++G.vUp >= 8) { G.v = v - 1; G.vUp = 0; ch = true; } } else G.vUp = 0; }
  }
  if (warm && groupAsked(G, total, now)) ch = true; if (groupPause(G, total, warm, now)) ch = true; if (G.pz) { G.fN = 0; return ch; }
  groupCrumbs(G, st, now); if (groupLimp(G, st, now)) ch = true; if (groupDevice(sfu, G, st, now, warm)) ch = true;
  const f = st.all.find((x) => (x.rid || 'f') === 'f'), many = st.all.length > 1; if (now - G.t0 < (G.crumbs >= 2 || G.cp?.thB != null ? 0 : f?.qualityLimitationReason === 'bandwidth' && !(f.framesPerSecond >= 18) ? 3000 : 8000) /* (the first probe of the line is answered within a second: where the browser makes no whole big copy by then, five seconds of waiting are five seconds of mush) */ || S.sharing || !many || !f || !camTrackFor(null) || now < (G.still || 0)) { G.fN = 0; return ch; }
  return groupCopies(G, st, total, now, warm) || ch;
}
// How much somebody counts when not everybody can be shown in full: pinned, or the one big picture of the speaker view, 2; heard within ten seconds 1.5; the others 1 (the name that the speaker view leaves behind is nobody in the grid).
// hush: how long they have been silent, ms. talks: they are really in the conversation (heard in four looks out of ten, two seconds each) and did not just cough: only then may they take a place over from a silent person (Sfu.judge).
function weightOf(p, now) {
  const hush = now - (tiles.get(p.id)?.lastLoud || -1e9), stage = S.pin ? S.pin === p.id : S.view === 'speaker' && S.activeId === p.id; if (p.talkAt !== now) { p.talkAt = now; p.talk = (((p.talk || 0) << 1) | (hush < 2100 ? 1 : 0)) & 1023; } /* (one look, one mark: groupThin asks many times in one) */ let n = 0; for (let b = p.talk; b; b >>= 1) n += b & 1;
  return { w: stage ? 2 : hush < 10000 ? 1.5 : 1, hush, talks: n >= 4 };
}
// A line of somebody that brings nothing (their camera or microphone is on, they are here, and other things do reach us) is asked for anew, that line alone: after 8 s, then after 16, 32, 64. count: the frames or packets so far. -> 'ask' = now
// dead: it stayed silent for six seconds more in spite of that. The clock stands while nothing at all comes in: then it is our own way, and others look after that.
function lineWatch(p, kind, count, on, flows, now) {
  const w = ((p.lw ||= {})[kind] ||= { n: -1, at: now, t: now, ok: 0, asks: 0, wait: 8000, dead: false }), more = w.n >= 0 && count > w.n, gone = now - w.t; w.n = count; w.t = now;
  if (!on || more) { w.at = now; w.dead = false; if (!on) w.ok = 0; else w.ok ||= now; if (!on || now - w.ok > 10000) { w.asks = 0; w.wait = 8000; } return ''; }
  w.ok = 0; if (!flows || gone > 6000) w.at += gone; if (w.asks && now - w.at >= 6000) w.dead = true; if (now - w.at < w.wait) return '';
  w.asks++; w.wait = Math.min(w.wait * 2, 64000); w.at = now; return 'ask';
}
const askLine = (p, kind) => { if (!p.got.has(kind)) return; S.sfu?.dropLine(p.id, kind); p.got.delete(kind); p.wait?.delete(kind); p.tries = 0; pullPeer(p); }; // (the others go on meanwhile; a line that the server does not have yet is asked for again by pullPeer itself)
// The other end of it: half of the others or more tell us that nothing of our picture (or voice) comes although they have asked twice. Then it is our line and not theirs. First that encoder is started again, as in a direct call (kick);
// if they still say so half a minute later, the server has lost the line: a new session, once in five minutes at most.
function groupKick(sfu, now) {
  const ms = [...peers.values()].filter((p) => !p.away && p.hint && now - p.hint.at < 25000), K = (S.kicks ||= {}); if (!ms.length) return;
  for (const [bit, kind] of [[1, 'cam'], [2, 'mic']]) {
    const n = ms.filter((p) => p.hint.no & bit).length, tr = sfu.real[kind], k = (K[kind] ||= { at: -1e9, n: 0, full: -1e9 }); if (!n || n * 2 < ms.length || !tr || tr.muted || (kind === 'mic' && !S.micOn)) { if (!n && now - k.at > 60000) k.n = 0; continue; } if (now - k.at < 30000) continue;
    k.at = now; if (k.n++ && now - k.full > 300000) { k.full = now; k.n = 0; logRow(`group: our ${kind === 'cam' ? 'picture' : 'voice'} does not arrive, a new session`); restartSfu(); return; }
    const s = sfu.senders[kind]; logRow(`group: our ${kind === 'cam' ? 'picture' : 'voice'} does not arrive, started again`); s?.replaceTrack(null).then(() => new Promise((ok) => setTimeout(ok, 150))).then(() => (s.track || S.sfu !== sfu ? null : s.replaceTrack(sfu.real[kind] || null))).catch(() => {});
  }
}
// Our line does not even carry the smallest pictures of everybody (the group server has none smaller, and the voices are lost together with them): one picture less every eight seconds, first of those who are silent, and that tile says so. The voices stay.
// Half a minute without trouble and one of them comes back, the most important one; does not work: the next try after twice as long (up to five minutes).
function groupThin(sfu, seen, loss, now) {
  const T = (S.thin ||= { n: 0, at: -1e9, hold: 30000, back: -1e9 }), off = [...peers.values()].filter((p) => p.thin), on = seen.filter((x) => camOn(x.p) && !x.p.vp && !x.p.thin && !(x.p.state.sharing && !x.p.state.sv)), rank = (p) => { const w = weightOf(p, now); return w.w * 1e6 - Math.min(w.hush || 0, 9e8) / 1e3; };
  const small = on.length > 0 && !sfu.forced.size && on.every((x) => !x.got || !x.p.state.camRes || x.got <= Math.min(x.p.state.camRes[0], x.p.state.camRes[1]) * 0.35), sick = on.filter((x) => (x.p.rxh?.loss || 0) >= 0.06 || x.f > 0.5).length, tight = small && !document.hidden && sick * 2 > on.length && (loss >= 0.08 || sick >= 2);
  const set = (p, v) => { p.thin = v; if (v) { S.sfu?.dropLine(p.id, 'cam'); p.got?.delete('cam'); } else { p.offTill = now + 6000; p.tries = 0; pullPeer(p); } renderPeerState(p); sendHint(p, now); logRow(`group: our line is full, the picture of #${[...peers.keys()].indexOf(p.id) + 1} ${v ? 'pauses' : 'comes back'}`); };
  T.n = tight ? T.n + 1 : Math.max(0, T.n - 1); const pin = off.find((p) => p.id === S.pin); if (pin) { set(pin, false); T.back = now; return; }
  if (T.n >= 4 && now - T.at >= 8000) { const p = on.map((x) => x.p).filter((x) => x.id !== S.pin).sort((a, b) => rank(a) - rank(b))[0]; if (!p) return; if (now - T.back < 20000) T.hold = Math.min(T.hold * 2, 300000); T.at = now; T.n = 2; set(p, true); return; }
  if (!off.length) { if (now - T.back > 120000) T.hold = 30000; return; } if (tight) { T.calm = 0; return; }
  T.calm ||= now; if (now - Math.max(T.at, T.back, T.calm) >= (T.back > T.at ? 10000 : T.hold)) { T.back = now; set(off.sort((a, b) => rank(b) - rank(a))[0], false); }
}
function groupLines(sfu, rep, trs, flows, now) { // picture and voice of everybody in a group, every two seconds
  const got = new Map(); rep.forEach((r) => { if (r.type === 'inbound-rtp') got.set(r.trackIdentifier, r.kind === 'audio' ? r.packetsReceived || 0 : r.framesDecoded || 0); }); const at = new Map([...sfu.midMap].map(([mid, x]) => [x.owner + ' ' + x.name, got.get(trs.find((y) => y.mid === mid)?.receiver.track?.id) || 0]));
  for (const p of peers.values()) {
    const here = !p.away && !p.held && !!p.sfuInfo, cam = here && camOn(p) && !p.vp && !p.thin && !(p.state.sharing && !p.state.sv) && now >= (p.offTill || 0) && !document.hidden, mic = here && p.state.mic !== false && !p.state.nm;
    for (const [kind, on] of [['cam', cam], ['mic', mic]]) if (lineWatch(p, kind, at.get(p.id + ' ' + kind) || 0, on, flows, now) === 'ask') { logRow(`group: the ${kind === 'cam' ? 'picture' : 'voice'} of #${[...peers.keys()].indexOf(p.id) + 1} is asked for again`); askLine(p, kind); }
    // Said on the tile in the words of a direct call: the picture stands, or it has never started (then once with a button as well: nobody has to wait for the next look). A voice that is missing: the sign of a weak line beside the name
    const h = (p.rxh ||= { loss: 0, fz: [], lv: 0, q: 0, fps: 0, got: 0 }), v = p.lw.cam, never = !tiles.get(p.id)?.video?.videoWidth, was = `${h.stalled} ${h.decStuck} ${h.mute}`; h.stalled = v.dead && !never; h.decStuck = v.dead && never; h.mute = p.lw.mic.dead; if (was !== `${h.stalled} ${h.decStuck} ${h.mute}` && !(was.startsWith('undefined') && !v.dead && !h.mute)) renderPeerState(p);
    if (h.decStuck && v.asks >= 2 && !p.decToast) { p.decToast = 1; toast({ icon: 'alert', text: t('vNoDecode', { name: p.name }), dwell: 8000, actions: [{ label: t('connRetry'), primary: true, run: () => peers.get(p.id) === p && askLine(p, 'cam') }] }); }
  }
}
// Every two seconds, what goes up (three copies) and what comes down from each person. It keeps the copies as big as the tiles need them (Sfu.judge) and writes the log
// What was found out about the line outlives the session with the group server (10 minutes, this network only): how much it carries, which copies fit, how much the voice may have. A new session, the way from a direct call into a group, a reload: each began with everything at full size on a line known to be narrow, and squeezed the voice for a quarter of a minute until all of it had been found out again.
const camLines = () => { const c = S.rawVideo?.getSettings?.() || {}; return Math.min(c.width || 1920, c.height || 1080) / camScaleNow(); }; // the lines of our big copy at its full size
function groupOf(sfu, now, begin) {
  let G = S.grp?.sfu === sfu ? S.grp : null; if (!G) { const w = groupWas(now); G = S.grp = { sfu, n: 0, low: 1e9, in: new Map(), up: {}, kb: {}, loss: 0, vDn: 0, vUp: 0, soreN: 0, k0: w?.k }; if (w) { Object.assign(G, { v: w.v, cp: { ...w.cp, hold: 10, upAt: undefined }, half: !w.cp.f, fs: w.cp.fs }); if (!w.cp.h) G.hAt = -1e9; if (!w.cp.f && !w.cp.short) G.fAt = -1e9; if (w.pz && now - w.at < 60000) Object.assign(G, { pz: true, pzAt: now, pzHold: w.pz }); } else if (camTrackFor(null) && !S.sharing) G.cp = { f: true, h: true, fs: 1, hB: Math.round(needFor(camLines() / 2, '') * 0.5), qB: 120, first: true }; /* (a line that nobody knows: the small ones begin with little, see groupAsked. With all they may have they took everything that a line of 1.3 Mbit/s carries, and the big one, which everybody was shown, went out at one to five frames a second) */ }
  if (!begin) G.t0 ??= now; return G; // (the clock starts with the first report, not with the first try to connect)
}
function groupWas(now) {
  if (S.netChanged) return null; if (S.gWas) return now - S.gWas.at < 600000 ? S.gWas : null; try { const x = JSON.parse(localStorage.getItem('gc-group') || 'null'), age = Date.now() - x?.at, c = x?.cp; if (age >= 0 && age < 600000 && x.k > 0 && [0, 1, 2, 3].includes(x.v) && [1, 1.2, 1.5].includes(c?.fs) && c.hB > 0 && c.qB > 0) return x; } catch {}
  const k = lineWas(), T = k / 0.9 + 110; return k ? { k: T, at: now, v: T < 120 ? 3 : T < 200 ? 2 : T < 320 ? 1 : 0, cp: { f: false, h: true, fs: 1, hB: 1040, qB: 120, short: true } } : null; // (a direct call just before: what it knew)
}
function groupNote(G, pair, now) {
  const k = (pair?.availableOutgoingBitrate || 0) / 1000, C = G.cp; if (!(k > 0) || !C || now - G.t0 < 12000 || S.sharing || !camTrackFor(null) || now < (G.still || 0)) return; const less = G.v > 0 || G.pz || C.short || C.fs > 1; // (less than we would like to send: only then the number is the line's and not ours)
  S.gWas = { k: less || k >= START_K ? k : START_K, at: now, v: G.v || 0, cp: { f: C.f, h: C.h, fs: C.fs, hB: C.hB, qB: C.qB, short: C.short }, pz: G.pz ? G.pzHold : 0 }; if (now - (S.gWasAt ?? -1e9) < 8000) return; S.gWasAt = now;
  try { if (less) localStorage.setItem('gc-group', JSON.stringify({ ...S.gWas, k: Math.round(k), at: Date.now(), pz: 0 })); else localStorage.removeItem('gc-group'); } catch {} if (less || k >= START_K) lineSay(less ? Math.max(60, (k - 110) * 0.9) : Infinity); // (and a direct call after it knows it as well)
}
// What was remembered about the copies was right for those who looked then. In the first seconds of a session nothing is decided yet, but if somebody here wants the big one (or has not said yet what they want) and it is switched off, it goes up at once, or the half one on a line known to be narrow
function groupAsked(G, total, now) {
  const C = G.cp; if (C?.first) { // (the small ones get all they may have as soon as they have all said that nobody wants the big one, or the line is seen to carry all three, three looks in a row: whoever cannot take the big one looks at the half one, and at a quarter of its bits that is a coarse picture)
    const ms = [...peers.values()].filter((p) => !p.away).map((p) => p.hint), P = S.sfuPlan; if (!P || !ms.length) return false; C.wide = now > G.t0 && (total - 110) * 0.9 >= P.top + P.h + P.q ? (C.wide || 0) + 1 : 0; if (C.wide < 3 && !ms.every((m) => m?.g != null && m.h > 0 && m.r && m.r !== 'f')) return false; C.first = false; C.hB = P.h; C.qB = P.q; return true;
  }
  if (!C || C.f || C.short || ![...peers.values()].some((p) => !p.away && (p.hint?.g == null || !(p.hint.h > 0) || (p.hint.r || 'f') === 'f'))) return false;
  const f = !(G.k0 < START_K); Object.assign(C, { f, h: true, fs: 1, hB: Math.min(C.hB, 300), qB: 120, short: !f }); /* (the small ones first with little: what they are allowed is missing in the big one, and on a line nobody knows yet the browser would not begin with it) */ G.half = !f; G.fs = 1; G.fAt = G.hAt = now; return true;
}
const groupForget = () => { S.gWas = null; if (S.gbk) S.gbk.net = true; try { localStorage.removeItem('gc-group'); } catch {} }; // another network: nothing of it holds
// The voices in the log of a group, every twelve seconds. Ours: what the encoder gets / the ceiling, kbit/s, lost % on the way to the server and how often it asked for a packet again. Of each person: lost %, missing % (silent holes too), packets put right by Opus's own repair, how often we asked again.
// Once for a session: whether the lines of sound that the server gave us carry repairs (nack) and redundant sound (red). It says what a listener on a losing line is protected by at all
function groupVoice(sfu, G, rep, trs) {
  if (!G.vSaid && sfu.midMap.size) { G.vSaid = 1; const a = (sfu.pc.remoteDescription?.sdp || '').split(/(?=^m=)/m).filter((x) => /^m=audio/.test(x)), n = (re) => a.filter((x) => re.test(x)).length; logRow(`group: ${a.length} lines of sound, with nack ${n(/^a=rtcp-fb:\S+ nack\s*$/m)}, with red ${n(/ red\/48000/i)}`); }
  if ((G.vN = (G.vN || 0) + 1) % 6) return; const r = (x) => (Number.isFinite(x) ? Math.round(x) : '-'), was = G.vIn || new Map(), mic = trs.find((x) => x.sender === sfu.senders?.mic)?.mid, say = []; G.vIn = new Map(); let o = null, back = null; rep.forEach((x) => { if (x.type === 'outbound-rtp' && x.kind === 'audio' && x.mid === mic) o = x; }); if (o) rep.forEach((x) => { if (x.type === 'remote-inbound-rtp' && x.localId === o.id) back = x; });
  rep.forEach((x) => { const w = x.type === 'inbound-rtp' && x.kind === 'audio' && sfu.midMap.get(x.mid); if (!w || w.name !== 'mic') return; const c = [x.packetsLost || 0, x.packetsReceived || 0, x.concealedSamples || 0, x.totalSamplesReceived || 0, x.fecPacketsReceived || 0, x.nackCount || 0], q = was.get(w.owner + x.id); G.vIn.set(w.owner + x.id, c); if (!q) return; const d = c.map((v, i) => v - q[i]); say.push(`#${[...peers.keys()].indexOf(w.owner) + 1} ${r((d[0] / (d[0] + d[1])) * 100)} ${r((d[2] / d[3]) * 100)} ${d[4]} ${d[5]}`); });
  logRow(`group voice: out ${r((o?.targetBitrate ?? NaN) / 1000)}/${r((sfu.senders?.mic?.getParameters?.().encodings?.[0]?.maxBitrate ?? NaN) / 1000)} lost ${r((back?.fractionLost ?? NaN) * 100)} again ${r(o?.nackCount ?? NaN)} | in ${say.join(', ') || '-'}`);
}
async function groupTick(now) {
  const sfu = S.sfu; if (!S.sfuMode || !S.sfuUp || !sfu?.pc || (S.grpBusy && now - S.grpAt < 6000) || now - (S.grpAt || 0) < 900) return; S.grpBusy = true; S.grpAt = now;
  try {
    const rep = await sfu.pc.getStats(); if (S.sfu !== sfu) return; const G = groupOf(sfu, now), st = senderStats(rep, sfu.senders?.cam), { all, pair } = st, byTr = new Map(); sfu.idleCheck?.(rep); if (S.sfu !== sfu) return; roamGroup(sfu, rep, G, pair, now); if (S.sfu !== sfu) return; groupSend(sfu, G, st, now); if (groupCare(sfu, G, rep, st, now)) applySfuQuality(); groupNote(G, pair, now); { let l = 0, r = 0; rep.forEach((x) => { if (x.type === 'inbound-rtp' && x.kind === 'video') { l += x.packetsLost || 0; r += x.packetsReceived || 0; } }); if (!sfu.glance(l, r, now) && now - (G.t || 0) < 1900) return; } const dt = G.t ? (now - G.t) / 1000 : 0; G.t = now;
    rep.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') byTr.set(r.trackIdentifier, r); });
    const rtt = G.rtt; const trs = sfu.pc.getTransceivers(), list = [], seen = []; if (dt) groupVoice(sfu, G, rep, trs); if (dt) { const ears = new Map(); rep.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') ears.set(r.mid, r); }); for (const [mid, x] of sfu.midMap) if (x.name === 'mic' && peers.has(x.owner)) voiceGaps(peers.get(x.owner), ears.get(mid) || [...ears.values()].find((r) => r.trackIdentifier === trs.find((y) => y.mid === mid)?.receiver.track?.id), dt); } let lost = 0, recv = 0, frz = 0, some = 0;
    for (const p of peers.values()) {
      const mid = sfu.camMid.get(p.id), r = mid && byTr.get(trs.find((x) => x.mid === mid)?.receiver.track?.id); if (!r) { if (p.rxh) p.rxh.got = 0; sendHint(p, now); continue; } // (nothing of theirs comes, and they still have to know what we show and whether our own camera pauses)
      const q = G.in.get(p.id), c = { by: r.bytesReceived || 0, dec: r.framesDecoded || 0, lost: r.packetsLost || 0, recv: r.packetsReceived || 0, frz: r.totalFreezesDuration || 0, got: r.framesReceived || 0 }; G.in.set(p.id, c); picWatch(p, c.dec, now); if (!camOn(p) || p.vp) p.offTill = now + 4000; if (!q || !dt) continue;
      groupWait(p, (p.rxh ||= { loss: 0, fz: [], lv: 0, q: 0, fps: 0, got: 0 }), r, trs.find((x) => x.mid === mid)?.receiver, rtt, dt); { const mm = [...sfu.midMap].find(([, x]) => x.owner === p.id && x.name === 'mic')?.[0]; for (let s = Math.min(2, Math.round(dt)); s > 0; s--) lipSync(p, r, mm && trs.find((x) => x.mid === mm)?.receiver); } const fps = (c.dec - q.dec) / dt, rest = now < (p.offTill || 0), got = rest || fps < 1 ? 0 : Math.min(r.frameWidth || 0, r.frameHeight || 0), cr = p.state.camRes, f = rest ? 0 : Math.max(0, c.frz - q.frz);
      // (told to that person in a hint, as in a direct call; and a device that throws frames away undecoded asks for the smaller copy)
      const h = (p.rxh ||= { loss: 0, fz: [], lv: 0, q: 0, fps: 0, got: 0 }), dL = Math.max(0, c.lost - q.lost), dR = Math.max(0, c.recv - q.recv); h.loss = dR + dL >= 10 ? h.loss * 0.5 + (dL / (dR + dL)) * 0.5 : h.loss * 0.7; h.got = got; h.fps = Math.round(fps); h.fz.push(f); if (h.fz.length > 3) h.fz.shift();
      const z = h.fz.reduce((a, b) => a + b, 0), fl = rest || !c.dec ? 0 : fps < 6 ? 2 : fps < 10 ? 1 : 0, zl = z >= 1.5 ? 2 : z >= 0.4 ? 1 : 0; if (document.hidden && !inPip()) { h.lv = h.q = 0; h.fz.length = 0; } else { h.lv = Math.max(fl, zl, h.loss >= 0.1 ? 1 : 0); h.q = fl && fl === h.lv && zl < fl ? 1 : 0; if (!rest) rxHeat(p, h, (c.got - q.got) / dt, fps, now); } sendHint(p, now);
      lost += Math.max(0, c.lost - q.lost); recv += Math.max(0, c.recv - q.recv); some++; const want = sfu.layer.get(p.id) || 'h', kb = ((c.by - q.by) * 8) / dt / 1000, crumbs = cr && fps < 10 && got >= Math.min(cr[0], cr[1]) * 0.6 && kb < Math.min(cr[0], cr[1]) * 0.4 && h.loss < 0.01; if (f > 0.5 && !crumbs) frz++; /* (few frames, hardly any bits, nothing lost: their big copy limps, see limps in sfu.js, and our line has no part in it) */
      if (!(p.state.sharing && !p.state.sv)) list.push({ id: p.id, want, got, fps, full: cr ? Math.min(cr[0], cr[1]) : 0, frz: f, kb, ...weightOf(p, now) }); seen.push({ p, want, got, fps, kb, f });
    }
    const loss = lost + recv > 20 ? lost / (lost + recv) : 0, hurt = frz >= Math.max(some > 1 ? 2 : 1, some / 2) /* (one standing picture among many: that is their line, not ours) */ || (rtt > 0 && rtt > G.low + 200), bad = sfu.harm({ loss, n: lost + recv, kb: seen.reduce((a, x) => a + x.kb, 0), hurt }, now); { let b = 0; rep.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') b += r.bytesReceived || 0; }); if (dt && b >= (G.inV ?? Infinity)) sfu.look(list, ((b - G.inV) * 8) / dt / 1000, bad, now); G.inV = b; } /* (the screens too: the line carries them as well) */ const act = document.hidden ? null : sfu.judge(list.sort((a, b) => gain(b.w, b.full * { f: 1, h: 0.5, q: 0.25 }[b.want], b.got) - gain(a.w, a.full * { f: 1, h: 0.5, q: 0.25 }[a.want], a.got)), bad, now); /* (the person who is pinned or speaks comes first) */ if (act) G.act = act[0] + (act.length > 2 ? ' ' + (act.length - 1) : '');
    const inB = pair?.bytesReceived || 0, flows = inB - (G.inB ?? inB) > 1500 * dt; G.inB = inB; groupThin(sfu, seen, loss, now); groupLines(sfu, rep, trs, flows || seen.some((x) => x.fps > 5), now); groupKick(sfu, now);
    for (const p of peers.values()) if (p.sfuMode) { const of = (name) => { const mid = [...sfu.midMap].find(([, x]) => x.owner === p.id && x.name === name)?.[0]; return mid && byTr.get(trs.find((x) => x.mid === mid)?.receiver.track?.id); }, big = of('sharev'), low = of('sharel'); scrFit(p, big, low, rtt > 0 && rtt > G.low + 100, now); scrCare(p, scrNow(p) === 'sharel' ? low : big, now, flows || seen.some((x) => x.fps > 5)); } // (the screens)
    copyQ(G, st); const up = !sfu.real.cam ? ['no camera'] : ['f', 'h', 'q'].map((k) => { const r = all.find((x) => x.rid === k) || (k === 'f' && all.length === 1 ? all[0] : null); if (!r) return null; return `${k} ${r.active === false || !r.framesPerSecond ? '-' : Math.min(r.frameWidth || 0, r.frameHeight || 0)} ${Math.round(r.framesPerSecond || 0)} ${Math.round(G.kb[k] || 0)}/${r.active !== false && r.targetBitrate > 0 ? Math.round(r.targetBitrate / 1000) : '-'}${G.cq[k] != null ? ' q' + Math.round(G.cq[k]) : ''}${r.qualityLimitationReason && r.qualityLimitationReason !== 'none' ? ' ' + r.qualityLimitationReason : ''}`; }).filter(Boolean);
    if (++G.n % 3 === 0) { const ids = [...peers.keys()]; logRow(`group ${peers.size + 1} | sent ${up.join(', ')} | QP ${Math.round(G.qp ?? NaN) || '-'} x${+E.k('sfu').toFixed(2)} ${E.why('sfu') || '-'} | est ${Math.round((pair?.availableOutgoingBitrate || 0) / 1000) || '-'} | rtt ${Math.round(rtt) || '-'} loss up ${(G.loss * 100).toFixed(1)} down ${(loss * 100).toFixed(1)} again ${G.again.toFixed(1)}${document.hidden ? ' hidden' : ''}${kinSaid()}${G.act ? ' ' + G.act : ''} | ${seen.map((x) => `#${ids.indexOf(x.p.id) + 1} ${sfu.asks(x.p.id, x.want)}${sfu.alone(x.p.id) ? '!' : ''} ${x.got} ${Math.round(x.fps)} ${Math.round(x.kb)}${x.f > 0.05 ? ' frozen ' + x.f.toFixed(1) : ''}${x.p.gaps >= 1 ? ' voice ' + Math.round(x.p.gaps) : ''}${x.p.hint?.g != null ? ` < ${x.p.hint.r || '-'} ${x.p.hint.h || '-'}${x.p.hint.aw ? ' away' : ''} ${x.p.hint.g}` : ''}`).join(', ')}`); G.act = '';
      const ps = [...peers.values()].filter((p) => p.state.sharing && p.scr?.now); if (S.sharing && G.sh) logRow(`group: screen out ${Math.round(G.sh.fps || 0)} frames ${Math.round(G.sh.kbps || 0)} kbit/s of ${Math.round(G.sh.est || 0)} step ${G.sh.lvl}`); if (ps.length) logRow('group: ' + ps.map((p) => `screen in #${ids.indexOf(p.id) + 1} ${p.scr.now.join(' ')}`).join(', ')); }
  } catch (e) { if (!S.grpErr) { S.grpErr = 1; console.warn('group', e); logRow('group: ' + e.message); } } finally { S.grpBusy = false; }
}
// For the panel and the log: how coarse each copy of the camera is by itself, and how much of what we send is sent a second time because it was lost on our way to the server (per cent of the last two seconds)
function copyQ(G, { all, codecs }) {
  const L = (G.lq ||= {}); G.cq = {}; let b = 0, a = 0; for (const x of all) { const k = x.rid || 'f', w = L[k], n = (L[k] = { f: x.framesEncoded || 0, q: x.qpSum || 0, h: x.frameHeight, b: x.bytesSent || 0, a: x.retransmittedBytesSent || 0 }); if (!w || n.b < w.b) continue; b += n.b - w.b; a += n.a - w.a; if (n.h === w.h && n.f - w.f >= 3 && n.q > w.q) G.cq[k] = E.scale(codecs[x.codecId] || '', (n.q - w.q) / (n.f - w.f)); }
  G.again = b > 0 ? Math.min(100, (a / b) * 100) : 0;
}
// Several windows of one browser in a call at once (somebody tries the service out, or forgot a tab) share one line and one processor: then a coarse picture is nobody's fault. Each says every four seconds that it is there. Only for the words in the panel and for the log; another browser or another program is not seen.
const kin = { id: uid(), at: new Map(), ch: null, t: 0 }, kinN = () => 1 + [...kin.at.values()].filter((x) => performance.now() - x < 20000).length, kinSaid = () => (kinN() > 1 ? ' windows ' + kinN() : '');
function kinTick(on) {
  const now = performance.now(); if (on && kin.t && now - kin.t < 3900) return; kin.t = now;
  try { if (on && !kin.ch) { kin.ch = new BroadcastChannel('gc-call'); kin.ch.onmessage = ({ data: d }) => { if (!d?.id) return; if (d.on) { if (!kin.at.has(d.id)) kin.t = 0; kin.at.set(d.id, performance.now()); } else kin.at.delete(d.id); }; } kin.ch?.postMessage({ id: kin.id, on }); } catch {} // (a browser without it: nothing is said)
  if (!on) { try { kin.ch?.close(); } catch {} kin.ch = null; kin.t = 0; kin.at.clear(); }
}
// The last three calls stay on this device too: whoever is asked for the log is asked afterwards, and by then has often called somebody else
let logOld = []; try { const a = JSON.parse(localStorage.getItem('gc-linkold')), l = JSON.parse(localStorage.getItem('gc-linklog')); logOld = Array.isArray(a) ? a.filter((x) => Array.isArray(x?.rows)) : []; logPush(l); } catch {}
function logPush(L) { if (!L?.rows?.length || logOld[0]?.at === L.at && logOld[0].rows.length >= L.rows.length) return; logOld = [L, ...logOld.filter((x) => x.at !== L.at)].slice(0, 3); put('gc-linkold', JSON.stringify(logOld.map((x) => ({ ...x, rows: x.rows.slice(-400) })))); }
// Who gives the others their own voices back? The filter of the browser should take what the speaker plays out of the microphone. Where it does not, the microphone gets louder and softer with the others, a moment later. Five looks a second, a verdict every twenty seconds, only for the log.
const leak = { own: [], rest: [], at: 0, said: '' };
function leakTick() {
  const me = tiles.get('self'), on = S.micOn && S.audioTrack && !document.hidden && peers.size; if (!on) { leak.own.length = leak.rest.length = 0; return; }
  let r = 0; for (const tl of tiles.values()) if (!tl.isSelf) r = Math.max(r, tl.lv || 0); const db = (x) => 20 * Math.log10(Math.max(x || 0, 1e-4)); leak.own.push(db(me?.lv)); leak.rest.push(db(r)); if (leak.own.length < 100) return;
  const { own, rest } = leak; leak.own = []; leak.rest = []; const loud = rest.filter((x) => x > -34).length; if (loud < 20 || loud > 85) return; let best = 0, lag = 0;
  for (let d = 0; d <= 4; d++) { const n = own.length - d; let a = 0, b = 0, aa = 0, bb = 0, ab = 0; for (let i = 0; i < n; i++) { const x = own[i + d], y = rest[i]; a += x; b += y; aa += x * x; bb += y * y; ab += x * y; } const c = (n * ab - a * b) / Math.sqrt(Math.max(1e-9, (n * aa - a * a) * (n * bb - b * b))); if (c > best) { best = c; lag = d; } }
  if (best > 0.55 && performance.now() - leak.at > 60000) { leak.at = performance.now(); logRow(`echo? our microphone follows the others: ${best.toFixed(2)}, ${lag * 200} ms later, ${Math.round(Math.max(...own))} dB at most`); }
}
function soundSay() { // how the sound is set, once and at every change
  const can = S.rawAudio?.getCapabilities?.().echoCancellation;
  const s = S.rawAudio?.getSettings?.() || {}, x = `sound: echo filter ${s.echoCancellation ?? '?'}${Array.isArray(can) ? ` of ${can.join('/')}` : ''}, noise ${s.noiseSuppression ?? '?'}${S.studio ? ', studio' : ''}${S.denoise ? ', own noise filter' : ''}${S.spatial ? ', spatial' : ''}${S.devices.spk ? ', chosen speaker' : ''}${S.devices.mic ? ', chosen microphone' : ''}${S.audioPipe?.echo ? ', echo guard' : ''}, microphone ${S.micOn ? 'on' : 'off'}, camera ${S.videoTrack ? 'on' : 'off'}, players ${[...tiles.values()].flatMap(soundsOf).filter((e) => !e.muted && !e.paused && e.srcObject?.getAudioTracks?.().some((q) => !q.muted)).length} for ${peers.size}`; if (x !== leak.said) { leak.said = x; logRow(x); }
}
const logHead = () => `Glass ${ver.mine} ${IS_IOS ? 'iOS' : IS_MOBILE ? 'mobile' : 'computer'} ${UA.replace(/^Mozilla\/5\.0 /, '')}, screen ${innerWidth}x${innerHeight}@${devicePixelRatio}, quality ${S.quality}${kinSaid()}, codec ${[...peers.values()].map((p) => p.codec || '-').join(' ')}`;
function logText() {
  const one = (L) => (L?.rows?.length ? `${L.at} UTC\n${L.rows.join('\n')}` : ''), d = logHead();
  return [d, LOG_HEAD, one(S.linkLog) || '-', ...logOld.filter((x) => x.at !== S.linkLog?.at).map((x, i) => (i ? 'Earlier:\n' : 'The call before:\n') + one(x))].filter(Boolean).join('\n');
}
$('#linkLog').addEventListener('click', () => { copyText(logText()); if (!S.linkLog && !logOld.length) toast({ icon: 'alert', text: t('linkLogNone'), dwell: 9000 }); }); // (another browser of the same phone, the one inside a messenger for example, has a memory of its own)
// An effect that takes this device more than 40 ms a frame makes the picture jerk, whatever the line does: it is drawn smaller, 1280 and then 960 wide. If that is not enough, it is said once, with a way out.
function fxCare() {
  const f = (S.fxc ||= { n: 0, said: 0 }); if (!Fx.running() || document.hidden || !(Fx.renderMs() > 40)) { f.n = 0; return; } if (++f.n < 8) return; f.n = 0;
  const w = maxProcW(); if (w > 960) { S.fxW = w > 1280 ? 1280 : 960; logRow('effect: too slow, drawn ' + S.fxW + ' wide'); Fx.stop(); pipelineChanged(); return; }
  if (f.said) return; f.said = 1; toast({ icon: 'alert', text: t('fxHeavy'), dwell: 12000, actions: [{ label: t('fxHeavyOff'), primary: true, run: () => { Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none', frame: false, light: false }); applyFx(); } }] });
}
// How much of a voice had to be made up, in per cent, over about ten seconds: shown on the tile and in the panel, told to that person, written in the log. Called once a second in a direct call and every two seconds in a group (there nobody measured it at all: a voice could be torn for a whole call without a word about it, and a sign from the direct call before stayed for good)
function voiceGaps(p, heard, dt = 1) {
  if (!heard?.totalSamplesReceived) return; const c = (heard.concealedSamples || 0) - (heard.silentConcealedSamples || 0), a = heard.totalSamplesReceived, w = p.vq, k = 0.9 ** Math.min(Math.max(dt, 1), 6);
  if (w && w.id === heard.id && a - w.a > 0) p.gaps = (p.gaps || 0) * k + (Math.max(0, c - w.c) / (a - w.a)) * 100 * (1 - k); p.vq = { c, a, id: heard.id }; // (another line: its numbers begin anew)
}
async function rxTick() {
  if (S.live && S.fxcAt !== Math.floor(performance.now() / 1000)) { S.fxcAt = Math.floor(performance.now() / 1000); fxCare(); if (peers.size && !S.sfuMode) echoTick(); }
  if (LITE && S.live) { if (S.micOn === !!stopMuteWatch) armMuteWatch(); restCtx(); } if ((S.rxBusy && performance.now() - S.rxBusyAt < 6000) || S.sfuMode || !S.live) return; S.rxBusy = true; S.rxBusyAt = performance.now();
  try {
    for (const p of [...peers.values()]) {
      const pc = p.pc; if (!pc || !(pcUp(pc) || pc.iceConnectionState === 'disconnected')) { p.rxRun = 0; continue; }
      let rx = 0, iv = null, pair = null, heard = null, rep0 = null; const ivs = []; try { const rep = (rep0 = await statsOf(p)); pair = wayOf(rep); rep.forEach((r) => { if (r.type === 'candidate-pair') rx += r.bytesReceived || 0; else if (LITE && r.type === 'media-source' && r.kind === 'audio' && r.trackIdentifier === S.audioTrack?.id) S.ownLevel = r.audioLevel; else if (r.type === 'inbound-rtp') { rx += r.packetsReceived || 0; if (r.kind === 'video') ivs.push(r); else if (r.trackIdentifier && r.trackIdentifier === p.aRecv?.track?.id) heard = r; } }); } catch { continue; }
      iv = ivs.find((r) => r.trackIdentifier === p.vRecv?.track?.id) || ivs.find((r) => r.trackIdentifier !== p.shRecv?.track?.id) || null; // the FACE's numbers: the screen's own line (when someone presents) has its own, and a still page rightly sends next to nothing
      voiceGaps(p, heard);
      scrCare(p, ivs.find((r) => r.trackIdentifier === p.shRecv?.track?.id), performance.now()); // (their screen: does it reach this page?)
      lipSync(p, iv);
      const now = performance.now(), alive = rx !== p.rx; inOf(p, ivs, pair, rep0, now);
      if (alive) { p.rx = rx; p.rxAt = now; p.rxRun = (p.rxRun || 0) + 1; }
      else if (now - p.rxAt > 1700) { const busy = p.rxRun >= 5; p.rxRun = 0; if (busy && now - (p.rsAt || -1e9) > 3000) { wsProbe(); iceRestart(p); } } // an idle pair (nobody sends) only trickles: no verdict there
      if (peers.get(p.id) === p) roamTick(p, rep0, pair, heard, alive, now); if (peers.get(p.id) === p) { rxHealth(p, iv, pair, now, alive); sendHint(p, now); logTick(p, iv, pair, now, heard); if (iv) picWatch(p, iv.framesDecoded || 0, now); }
    }
    lineIn(performance.now());
  } finally { S.rxBusy = false; }
}
function inOf(p, ivs, pair, rep, now) { // the pictures of one person, over two seconds (see lineIn)
  let by = 0, lost = 0, recv = 0, fz = 0; for (const r of ivs) { by += r.bytesReceived || 0; lost += r.packetsLost || 0; recv += r.packetsReceived || 0; fz += r.totalFreezesDuration || 0; } const w = p.lineIn, q = w?.q, my = pair?.localCandidateId; if (w?.my && my && w.my !== my) S.bigOk?.delete(' line'); /* (another way out of this device, from Wi-Fi to the phone's network perhaps, and Safari tells nobody: found out anew within seconds if it is the same line) */ if (q && now - q.at < 1900) { w.at = now; w.my = my || w.my; return; }
  const type = (id) => rep.get?.(id)?.candidateType, k = [type(pair?.localCandidateId), type(pair?.remoteCandidateId)], dt = q ? now - q.at : 0, n = q ? Math.max(0, lost - q.lost) + Math.max(0, recv - q.recv) : 0;
  p.lineIn = { at: now, my: my || w?.my, q: { at: now, by, lost, recv, fz }, kb: q && dt < 4000 && by >= q.by ? ((by - q.by) * 8) / dt : null, loss: n > 20 ? Math.max(0, lost - q.lost) / n : 0, hung: !!q && fz - q.fz > 0.5, out: k.includes('srflx') || k.includes('relay') };
}
// What our line carries down to us in a call of two or three: known when the call moves to the group server, it need not be found out there from the start (Sfu.fits). Only what came from outside counts: two windows of one computer, or two devices behind one router, reach each other without touching the line, and their 11 Mbit/s say nothing about it.
function lineIn(now) {
  let kb = 0, ok = true, any = false; for (const p of peers.values()) { const w = p.lineIn; if (!w || now - w.at > 1500) continue; if (w.kb == null) { ok = false; continue; } if (!w.out) continue; any = true; kb += w.kb; ok &&= w.loss < 0.03 && !w.hung; } const L = (S.lineIn ||= { at: 0 }); if (!any || now - L.at < 1900) return; L.at = now; carried((S.bigOk ||= new Map()), kb, ok, now);
}

// Does somebody's screen really reach this page? Once a second in a direct call, every two in a group. A page that stands still sends next to nothing, and rightly: trouble is only a screen of which never a picture came, and packets that bring
// no picture for six seconds. Then a few plain words stand where the picture should be, the screen is asked for again (8, 18 s, then rarer), and the page of the one who shows it is told (once in a share it says so there).
const SCR = { none: 8, stuck: 6, soon: 2.5, slow: 20 }; // seconds (soon: a quiet word until the first picture; slow: a first picture that is on its way, only the line is narrow, is not begun again before that)
function scrCare(p, r, now, flows = true) { // r = the statistics of their screen's line, undefined = there is none yet; flows = something else does arrive (else it is our own line, and others look after that)
  const h = (p.scr ||= {}), q = h.q, on = !!p.state.sharing && isDual(p) && !p.away && !p.held && !(document.hidden && !inPip()) && !p.state.pz && (p.sfuMode ? S.sfuUp : pcUp(p.pc) && !!p.shRecv); if (!p.state.sharing) p.scrBase = { id: r?.id, dec: r?.framesDecoded || 0 }; /* (the line counts since the connection began: a second share starts from here) */ if (!on) { if (h.q || h.word) { p.scr = {}; scrWord(p, ''); scrSay(p, 0, now); } return; }
  const c = (h.q = { t: now, id: r?.id, dec: (r?.framesDecoded || 0) - (p.scrBase?.dec && p.scrBase.id === r?.id ? p.scrBase.dec : 0), pk: r?.packetsReceived || 0, by: r?.bytesReceived || 0 }), dt = q ? (now - q.t) / 1000 : 0; if (!(dt > 0) || dt > 6 || !flows) return; const same = q.id === c.id, dec = same ? c.dec - q.dec : c.dec, pk = same ? c.pk - q.pk : 0;
  h.t = (h.t || 0) + dt; h.now = [Math.min(r?.frameWidth || 0, r?.frameHeight || 0), Math.round(dec / dt), Math.round(((c.by - q.by) * 8) / dt / 1000)]; if (c.dec && !h.first) { h.first = 1; logRow(`a screen arrives here: first picture ${h.now[0]} lines, after about ${Math.round(h.t)} s`); }
  h.none = c.dec ? 0 : (h.none || 0) + dt; h.slow = c.dec ? 0 : (h.slow || 0) + (pk >= 5 * dt ? dt : 0); h.kb = Math.max((h.kb || 0) * 0.9, h.now[2]); const slow = !p.sfuMode && h.kb < 800 && h.none > 0 && h.slow > h.none / 2; /* (plenty of packets and no picture is no narrow line; in a group it is a key frame that is missing) */ h.stuck = dec > 0 || !c.dec ? 0 : (h.stuck || 0) + (pk >= 5 * dt ? dt : 0); const stuckAt = !p.sfuMode && h.kb > 0 && h.kb < 600 ? SCR.stuck * 2.5 : SCR.stuck /* (a whole page takes its time on a narrow line: that is no picture that hangs) */, bad = Math.max(h.none / SCR.none, h.stuck / stuckAt); // (a second without packets proves nothing either way)
  if (bad < 1) { h.asked = 0; scrWord(p, h.none >= SCR.soon ? 'scrSoon' : ''); return scrSay(p, 0, now); }
  scrWord(p, tiles.has(p.id) && screens.get(p.id)?.video.videoWidth ? 'scrStop' : slow ? 'scrSlow' : 'scrWait'); scrSay(p, slow ? 6 : 1, now); const x = h.none ? h.none - (slow ? SCR.slow : SCR.none) : h.stuck - stuckAt; const i = h.asked || 0; if (x >= (i < 3 ? [0, 10, 30][i] : 60 * (i - 1))) { h.asked = i + 1; scrAgain(p, i === 1, !!h.stuck); }
}
// In a group everybody gets the same screen. Whose line does not carry it: first the faces go to their smallest copy, then a smaller copy of the screen is asked for (an older page makes none: then it stays as it is). It takes the place of the big one
// with its first picture. If the losses stay the same, the size was not the reason and the big one comes back. Else the big one is tried again beside it after a minute, later more rarely, and taken when it arrives whole for eight seconds. Nobody sees a gap: whatever takes over already has its pictures. Every two seconds.
const scrNow = (p) => (p.low === 'on' || (p.low === 'try' && !p.fit?.force) ? 'sharel' : 'sharev'); // the copy that is looked at
function scrLine(f, k, r, queue, now) { // what one line did since the last look
  const q = f[k], c = (f[k] = { t: now, id: r?.id, lost: r?.packetsLost || 0, pk: r?.packetsReceived || 0, dec: r?.framesDecoded || 0 }); if (!r || !q || q.id !== c.id || !(now > q.t)) return { dec: c.dec, loss: 0, bad: false, n: 0 };
  const dt = (now - q.t) / 1000, lost = Math.max(0, c.lost - q.lost), n = lost + Math.max(0, c.pk - q.pk), loss = n >= 20 ? lost / n : 0; return { dec: c.dec, n, loss, bad: loss >= 0.1 || (loss >= 0.03 && queue) || (n >= 25 * dt && c.dec - q.dec < 1.5 * dt) }; // (a page that stands sends hardly anything: no verdict)
}
function scrFit(p, big, low, queue, now) {
  if (!p.state.sharing || !p.state.sv || p.state.pz || p.away || (document.hidden && !inPip())) { if (!p.state.sharing && p.fit) { scrDrop(p, 'sharel'); p.fit = p.low = p.lowTr = p.bigTr = null; } return; }
  const f = (p.fit ||= { sick: 0, well: 0, wait: 60000, tight: 60000, say: 0, was: 0 }), b = scrLine(f, 'b', big, queue, now), l = scrLine(f, 'l', low, queue, now), to = (m) => { p.low = m; f.sick = f.well = 0; f.at = now; };
  const back = () => { to('try'); f.force = 1; f.say = 0; p.bigTr = null; pullPeer(p); }; if (p.low === 'on' && !p.state.sl) return back(); // (they will not make it any longer: a few seconds are left to change over)
  if (!p.low || p.low === 'ask') {
    f.sick = b.bad ? f.sick + 1 : b.n >= 20 ? Math.max(0, f.sick - 1) : f.sick; if (b.bad) { f.was = f.was ? f.was * 0.6 + b.loss * 0.4 : b.loss; f.lastBad = now; } if (now < (f.useless || 0)) { f.sick = 0; return; } if (!p.low) f.say = b.bad ? 5 : f.sick ? f.say : 0;
    if (!p.low && f.sick >= 2 && !(S.scrTight > now)) { if (now - (f.tightAt ?? -1e9) < f.tight * 2) f.tight = Math.min(f.tight * 2, 960000); else f.tight = 60000; f.tightAt = now; S.scrTight = now + f.tight; f.sick = 0; adaptLayers(true); }
    else if (!p.low && f.sick >= 3) { if (now - (f.bigAt ?? -1e9) < 60000) f.wait = Math.min(f.wait * 2, 960000); else if (f.bigAt) f.wait = 60000; f.say = 2; to('ask'); if (p.state.sl) pullPeer(p); }
    else if (p.low === 'ask' && l.dec > 0 && p.lowTr) { takeShare(p, p.lowTr); scrDrop(p, 'sharev'); f.say = 3; to('on'); f.first = 1; logRow('group: a smaller screen fits our line'); }
    else if (p.low === 'ask' && now - (f.lastBad || 0) > 30000) { to(''); f.say = 0; scrDrop(p, 'sharel'); } // (it has passed by itself)
  } else if (p.low === 'on') {
    f.sick = l.bad ? f.sick + 1 : l.n >= 10 ? Math.max(0, f.sick - 1) : f.sick; if (l.n >= 20) f.now = f.now == null ? l.loss : f.now * 0.6 + l.loss * 0.4;
    if (f.first && now - f.at > 12000 && f.now != null) { f.first = 0; if (f.was >= 0.03 && f.now > f.was * 0.7 && !queue) { f.useless = now + 600000; f.now = null; return back(); } } // (as many losses as before and no queue: a line that loses whatever its load)
    f.say = f.sick >= 3 ? 4 : f.sick ? f.say : 3; if (now - f.at > f.wait && !f.sick) { to('try'); S.scrTight = Math.max(S.scrTight || 0, now + 20000); p.bigTr = null; pullPeer(p); }
  } else { // 'try': both arrive for a moment, the small one is what is seen
    if (!p.state.sl) f.force = 1; // (it ends in a few seconds: the big one with its first picture)
    if (b.bad || l.bad) f.sick += b.loss >= 0.25 ? 2 : 1; else if (b.dec > 0 && p.bigTr) f.well++; if (!f.force && (f.sick >= 2 || now - f.at > 40000)) { f.wait = Math.min(f.wait * 2, 960000); to('on'); scrDrop(p, 'sharev'); }
    else if (f.well >= 4 || (f.force && b.dec > 0 && p.bigTr)) { takeShare(p, p.bigTr); to(''); f.say = f.force = 0; f.bigAt = now; scrDrop(p, 'sharel'); logRow('group: the big screen fits our line again'); }
  }
}
function scrDrop(p, name) { if (p.got?.has(name)) { p.got.delete(name); S.sfu?.dropLine(p.id, name); } }
function scrAgain(p, second, stuck) {
  if (p.sfuMode) { const n = scrNow(p); if (p.got.has(n)) { p.shKeep = performance.now() + 20000; p.got.delete(n); S.sfu?.dropLine(p.id, n); } logRow('group: a screen is asked for again'); return void pullPeer(p); } // (only this line is made anew, the voice goes on)
  let hevc = false; try { hevc = stuck && (p.shRecv.getParameters?.().codecs || []).some((c) => /H265|HEVC/i.test(c.mimeType)); } catch {} if (hevc && !(S.noHevc ||= new Set()).has(p.id)) { S.noHevc.add(p.id); for (const tr of p.pc.getTransceivers()) if (tr.receiver === p.vRecv || tr.receiver === p.shRecv) setCodecPrefs(tr, true); return renegotiate(p); } // (packets and no picture: perhaps this device cannot open that codec)
  logRow('a screen is asked for again' + (second ? ': new talk' : '')); if (second) renegotiate(p); else sendSignal(p.id, { kick: 2 }); // their encoder starts again; then a new negotiation
}
function scrWord(p, key) { // the words lie on the picture, like those of a share that is paused; without a tile of the screen on the tile of the person
  const h = p.scr, face = tiles.get(p.id)?.el, at = key ? screens.get(p.id)?.el || face : null; if (h.word === key && h.at === at) return; if (h.word !== key && (key || h.word)) logRow('a screen: ' + (key || 'fine again')); h.word = key; h.at = at; for (const el of [screens.get(p.id)?.el, face]) el?.querySelector('.scr-lab')?.remove(); if (!at) return;
  const l = document.createElement('span'); l.className = 'chip chip-sm scr-lab'; l.setAttribute('role', 'status'); l.textContent = t(key); (at.querySelector('.tile-media') || at).append(l);
}
function scrSay(p, s, now) { const h = p.scr; s ||= p.fit?.say || 0; if (!(p.v >= 9) || (h.said || 0) === s && !(s && now - h.sayAt > 5000)) return; h.said = s; h.sayAt = now; sendSignal(p.id, { scr: { s } }); } // 1 = your screen does not arrive here; 2 = it is too much for this line, a smaller copy please; 3 = the smaller one is what we watch; 4 = that is too much as well; 5 = the big one loses packets here just now; 6 = it is on its way, slowly (an older page takes that for 0)
function onScr(p, m) { // from a person who looks at our screen
  const s = Number.isInteger(m?.s) && m.s >= 0 && m.s <= 6 ? m.s : 0, now = performance.now(); if (S.sharing && (p.scrSays?.s || 0) !== s) logRow(`#${[...peers.keys()].indexOf(p.id) + 1} says about our screen: ${['fine', 'nothing comes', 'too much', 'smaller', 'smaller is too much', 'losses', 'slow'][s]}`); p.scrSays = { s, at: now }; if (S.sharing && s === 6 && S.scrSlowTold !== S.screenTrack?.id) { S.scrSlowTold = S.screenTrack?.id; toast(t('scrSlowP', { name: dispName(p.id) || p.name }), 6000); } if (s !== 1 || !S.sharing) return; if (S.scrTold !== S.screenTrack?.id) { S.scrTold = S.screenTrack?.id; toast(t('scrNone', { name: dispName(p.id) || p.name }), 6000); }
  if (!p.sfuMode) return; const all = [...peers.values()].filter((x) => !x.away), sick = all.filter((x) => x.scrSays?.s === 1 && now - x.scrSays.at < 9000).length; if (sick * 2 > all.length && now - (S.scrKick ?? -1e9) > 20000) { S.scrKick = now; S.sfu?.nudge('sharev'); } // (most of them do not get it: then it is our end)
}

// The voice comes fifty times a second, so silence shows long before that second look: an iPhone that went from Wi-Fi to mobile tells the page nothing, and its socket looks open for a long time as well.
// After three quarters of a second without a packet the socket is asked (harmless when nothing is wrong), after 1.4 s the route is renewed: through a socket that has answered since, or through the new one (heal). Measured: 2.4-2.7 s without a picture instead of 6-9.
async function quietGroup() {
  const sfu = S.sfu; if (!S.sfuUp || !sfu?.pc || sfu.qBusy || S.leaving) return; const now = performance.now(); let ts = 0;
  try { for (const r of sfu.pc.getReceivers()) for (const x of r.getSynchronizationSources?.() || []) ts = Math.max(ts, x.timestamp); } catch {}
  if (ts !== sfu.qTs) { sfu.qTs = ts; if (!sfu.qAt || now - sfu.qAt > 700) sfu.qSince = now; sfu.qAt = now; sfu.qBytes = null; sfu.qSaid = 0; return; }
  if (!ts || sfu.qSaid > 1 || now - sfu.qAt < 700 || sfu.qAt - sfu.qSince < 4000) return;
  sfu.qBusy = true; const b = await within(sfu.rxBytes()).catch(() => null); sfu.qBusy = false; if (b == null || b !== sfu.qBytes) { sfu.qBytes = b; sfu.qLast = now; return; } // (something still comes: they are only silent)
  if (!sfu.qSaid) { sfu.qSaid = 1; wsProbe(false, 900); } else if (now - sfu.qLast >= 1500 && S.sfu === sfu && S.ws?.readyState === 1 && !S.probed) { sfu.qSaid = 2; S.bigOk?.clear(); restartSfu(); }
}
const heardAt = (p) => { let ts = 0; try { for (const r of [p.aRecv, p.vRecv]) for (const s of r?.getSynchronizationSources?.() || []) ts = Math.max(ts, s.timestamp); } catch {} return ts; }; // when the last packet of their voice or picture came
async function quietTick() {
  if (S.sfuMode && S.live) return quietGroup(); if (!S.live) return;
  for (const p of [...peers.values()]) {
    if (p.qBusy || p.away || !p.pc || !(p.state.mic || camOn(p)) || !(pcUp(p.pc) || p.pc.iceConnectionState === 'disconnected')) continue; const now = performance.now(), ts = heardAt(p);
    if (ts !== p.qTs) { p.qTs = ts; if (!p.qAt || now - p.qAt > 500) p.qSince = now; p.qAt = now; p.qBytes = p.qSaid = 0; continue; }
    if (!ts || p.qSaid > 1 || now - p.qAt < 250 || p.qAt - p.qSince < 4000) continue; // (only a stream that has been flowing can fall silent)
    let rx = 0; p.qBusy = true; try { (await statsOf(p)).forEach((r) => { if (r.type === 'candidate-pair') rx += r.bytesReceived || 0; }); } catch { rx = null; } p.qBusy = false; if (rx == null || peers.get(p.id) !== p) continue; // (no answer is no silence)
    if (rx !== p.qBytes) { p.qBytes = rx; continue; } // (something still arrives, so the way is there)
    if (now - p.qAt < 480) continue; if (!p.qSaid) { p.qSaid = 1; p.wayAsk = now; p.wayOk = 0; wsProbe(false, 900); if (!p.round && now >= (S.noAnew || 0)) sendSignal(p.id, { way: 1 }); } else if (p.qSaid === 1 && wayDead(p, now)) p.qSaid = 2; else if (now - p.qAt >= 1400) { p.qSaid = 2; iceRestart(p); }
  }
}
// Only the way between the two houses has died: both pages still reach our server, and nothing comes over the direct way any more. Told by real calls, 2026-12-29 and 31 (Cyprus and far away, 300 ms): ten seconds after the first picture, every time, four seconds without voice and picture.
// A new search on the same connection takes that long whatever we do: the browser leaves a pair of addresses only three and a half seconds after its last packet, even when a living one stands beside it. A connection begun anew knows nothing of the dead pair (measured, test/farnet.mjs: voice back after 2.3 s and not 4.3). The old one stays beside it, in case the way comes back by itself.
function wayDead(p, now) {
  const b = (p.bk ||= { a: [], on: 0, ok: 0, gap: 20000, at: -1e9, next: 0 }); if (!(p.wayOk > p.wayAsk) || p.round || now - p.qAt < 850 || (b.on && b.on < p.qAt - 1800) /* (it was bad for a while before: that is the line, not the way; roamTick begins anew when it is good again) */ || !mayAnew(p, b, now)) return false;
  anew(p, b, now, true, `nothing comes for ${((now - p.qAt) / 1000).toFixed(1)} s, both reach the server`); return true;
}

// Voice and picture together. On a long line with losses the picture waits for repairs and comes 130-250 ms behind the voice (measured at a 300 ms round trip): the lips no longer fit. The browser's own lip sync (one stream name
// for both) holds the voice back all the way, 140-250 ms more there, and people start to talk over each other. So the voice waits only until it leads by LEAD ms (ITU-R BT.1359: up to 90 ms is acceptable), and never so long
// that it takes more than about 400 ms from mouth to ear (ITU-T G.114). On a good line nothing is set. LEAD = Infinity switches it off, for one device: localStorage 'gc-lips' = '0'.
const LEAD = localStorage.getItem('gc-lips') === '0' ? Infinity : 80;
function lipSync(p, iv, recv = p.aRecv) {
  if (recv && p.lip && p.lip.recv !== recv) { p.lip.set = p.lip.at = null; p.lip.n = 0; } // (a new line knows nothing of it)
  const l = (p.lip ||= { set: null, n: 0 }), n = iv?.jitterBufferEmittedCount || 0, d = iv?.jitterBufferDelay || 0, on = JBT && recv && camOn(p) && !p.vp && document.visibilityState !== 'hidden';
  if (!on) l.wait = null; else if (l.at && n > l.at.n) { const w = ((d - l.at.d) / (n - l.at.n)) * 1000; l.wait = l.wait == null ? w : l.wait * 0.8 + w * 0.2; } l.at = { n, d }; l.recv = recv; // how long the picture waits on arrival, in ms
  const most = 350 - (p.rxh?.rtt || 0) / 2, want = Math.round(Math.min(l.wait - LEAD, most) / 20) * 20, to = want >= 120 && l.wait - most < 200 ? want : null; // (a picture that comes a little late is no reason to make the talk slower, and with one that comes far too late, as in loss mode, waiting would not bring the lips back)
  if (to === l.set || (to && l.set && Math.abs(to - l.set) < 40)) l.n = 0; else if (++l.n >= 4) { l.n = 0; l.set = to; try { recv.jitterBufferTarget = to; } catch (e) { console.warn('voice wait', e); } }
}

// ---------------- What only the receiving side knows ----------------
// Freezes, the real frame rate, and how big the picture is on this screen. Once a second (same tick, same stats) that is summed up per person, and a small 'hint' tells the sender through signalling:
// the picture size this screen can show (so nobody encodes 1080p for a 300 px tile) and whether the video stutters here. On a lossy link with a long round trip the video also waits longer for repairs.
const JBT = (() => { try { return 'jitterBufferTarget' in RTCRtpReceiver.prototype; } catch { return false; } })(); // Chrome 124+, Firefox 115+, Safari 27+
function rxHealth(p, iv, pair, now, alive) {
  const h = (p.rxh ||= { loss: 0, frz: [], lv: 0, q: 0, fps: 0, still: 0, lossy: 0, clean: 0, jb: null });
  if (!iv || (document.visibilityState === 'hidden' && !inPip())) { h.prev = null; h.lv = h.q = h.still = 0; h.frz.length = 0; return; } // a page in the background decodes when it pleases: its numbers say nothing, and neither does the first sample after it
  const pv = h.prev, c = (h.prev = { t: now, recv: iv.packetsReceived || 0, rtx: iv.retransmittedPacketsReceived || 0, lost: iv.packetsLost || 0, dec: iv.framesDecoded || 0, got: iv.framesReceived || 0, frz: iv.totalFreezesDuration || 0 });
  if (!pv || now - pv.t > 3000 || c.recv < pv.recv || c.dec < pv.dec) return;
  const dR = Math.max(0, c.recv - pv.recv - Math.max(0, c.rtx - pv.rtx)), dL = Math.max(0, c.lost - pv.lost), dF = c.dec - pv.dec, fps = (dF * 1000) / (now - pv.t); // (repair and padding packets are counted as received too: under loss they are half of all packets and would hide it)
  h.loss = dR + dL >= 5 ? h.loss * 0.7 + (dL / (dR + dL)) * 0.3 : h.loss * 0.85; // loss of this second, smoothed
  if (camOn(p) && !p.vp) rxHeat(p, h, ((c.got - pv.got) * 1000) / (now - pv.t), fps, now);
  if (!camOn(p)) h.offTill = now + 2500; h.frz.push(now < (h.offTill || 0) ? 0 : Math.max(0, c.frz - pv.frz)); /* (a phone that was put away: the pause is counted as a standing picture when the first frame is back) */ if (h.frz.length > 5) h.frz.shift(); const frz = h.frz.reduce((a, b) => a + b, 0); // seconds frozen within the last five
  // Packets arrive but no frame was ever decoded (an HEVC the browser accepted in the offer and cannot decode, a broken decoder): after 6 s say so, and take HEVC out of this pair (a new negotiation); if that does not help, offer Retry.
  if (camOn(p) && !p.away && c.dec === 0 && dR >= 5) h.noDec = (h.noDec || 0) + (now - pv.t) / 1000; else if (c.dec > 0 || !camOn(p)) h.noDec = 0;
  if (h.noDec >= 6 && !h.decStuck) decStuck(p, h);
  if (h.decStuck && c.dec > 0) { h.decStuck = false; renderPeerState(p); }
  const live = camOn(p) && c.dec > 0; // a picture is expected (a shared screen that does not change sends next to nothing, rightly)
  if (h.still === 10 && dR >= 5) decStuck(p, h, true); // packets come, no picture for ten seconds, in the middle of a call: without HEVC, then
  // "The camera is on", the connection lives, and not one packet of it comes: their encoder hangs. They start the camera line again; then a new negotiation; then a new connection.
  h.none = camOn(p) && !p.away && !p.vp && !h.vpTheirs && alive && pcUp(p.pc) && dR === 0 && dF === 0 && !p.state.sharing && !p.held ? (h.none || 0) + 1 : 0; if (h.none === 8 && !(now - (h.kickAt ?? -1e9) < 60000)) { h.kickAt = now; sendSignal(p.id, { kick: 1 }); } else if (h.none === 16) renegotiate(p); else if (h.none === 26) { h.none = -90; const M = (S.noneReset ||= new Map()); if (now - (M.get(p.id) ?? -1e9) > 900000) { M.set(p.id, now); resetPeer(p); return; } } // (a new connection cuts the voice: once in a quarter of an hour, it cannot cure a camera that gives nothing)
  if (S.hevcTry === p.id && dF > 0) { S.hevcTry = null; try { localStorage.setItem('gc-nohevc', String(Date.now())); } catch {} } // (it was HEVC: this device remembers that for a month)
  h.flow = dF > 0; h.still = live && !p.vp && alive && dF === 0 ? h.still + 1 : 0; h.stalled = h.still >= 5; // the connection lives, the sound goes on, the picture does not
  const fl = !live || p.vp ? 0 : fps < 6 ? 2 : fps < 10 ? 1 : 0, zl = frz >= 1.5 ? 2 : frz >= 0.4 ? 1 : 0, ll = h.loss >= 0.1 ? 1 : 0;
  h.lv = Math.max(fl, zl, ll); h.q = fl === h.lv && zl < fl && ll < fl ? 1 : 0; h.fps = Math.round(fps); // 0 fine, 1 stutters, 2 bad; q = only the frame rate says so
  // Lost packets are repaired by retransmission, which takes a round trip. With a long round trip the repair comes after the frame was due and the picture freezes every time (measured at 10 % loss, 300 ms:
  // 13 s frozen in 30 s; 1 s with a smaller picture AND a buffer of two round trips). So: only then, only for video (the voice has nothing to wait for), and back to the browser's own choice once the link is clean.
  const rtt = p.net?.rttNow || (pair?.currentRoundTripTime || 0) * 1000; if (rtt > 0) h.rtt = h.rtt ? h.rtt * 0.7 + rtt * 0.3 : rtt; // (measured on our own video's reports once a second where we send one; the connection check is only repeated every few seconds)
  repairWait(p, h, p.vRecv);
  if (p.vpShown !== (camOn(p) && ((!!p.vp && !h.flow) || h.stalled || !!h.decStuck))) renderPeerState(p); // (!!: 'undefined' is not 'false', and this ran once a second for everybody)
}
function repairWait(p, h, recv) { // how long the picture of one person waits for lost packets (h: loss, rtt and the counters of that line; once a second; a group calls it as well, see groupWait)
  if (JBT && recv && !h.jbOff && !window.__noLoss) {
    const set = (v) => { try { recv.jitterBufferTarget = v; h.jb = v; } catch (e) { h.jbOff = true; console.warn('jitterBufferTarget', e); } };
    // The other case: few losses on a long line. The browser counts at most 200 ms for a repair, so when a round trip takes longer than the picture waits, every lost packet holds it up: too short to be called a freeze, long enough to be seen as a jerk.
    // Then the picture waits for one round trip and a little more (measured at 300 ms and 1.4 % loss: frames held up by more than 50 ms 33-54 a minute without it, 0-9 with it; at 150 ms it brings nothing, so it starts at 200). Not while the round trip is long because of a queue (well above the best one seen): more waiting does not help there.
    h.low = h.low ? Math.min(h.low * 1.002, h.rtt || Infinity) : h.rtt || 0; const hard = h.loss >= 0.04 && (h.rtt || 0) >= 120, need = Math.min(450, Math.round((h.rtt + 40) / 20) * 20), late = !hard && h.loss >= 0.003 && h.rtt < h.low * 1.5 && (h.jb == null ? h.rtt >= 200 && p.lip?.wait > 0 && p.lip.wait < need - 20 : !h.big && h.rtt >= 160);
    if (h.big && !hard && h.loss >= 0.015) { if ((h.mid = (h.mid || 0) + 1) >= 10) { h.mid = 0; h.big = false; if (h.rtt < 160) set(null); } } else h.mid = 0; // (few losses are left: waiting two round trips for them put the picture 700 ms behind the voice till the end of the call)
    if (hard || late) { h.clean = h.near = 0; h.lossy = Math.min(h.lossy + 1, 12); const tgt = hard ? Math.min(800, Math.round((2 * h.rtt + 100) / 50) * 50) : need; if (h.lossy >= (hard ? 10 : 5) && (h.jb == null || Math.abs(tgt - h.jb) >= (hard ? 100 : 60))) { set(tgt); h.big = hard; } } // about ten bad seconds: the burst of loss and delay when a link suddenly narrows is not this case (the ladder deals with that one)
    else { h.lossy = Math.max(0, h.lossy - 2); if (h.jb != null) { h.clean = h.loss < (h.big ? 0.015 : 0.003) ? h.clean + 1 : 0; h.near = (h.rtt || 0) < 80 ? (h.near || 0) + 1 : 0; if (h.clean >= 30 || h.near >= 10) set(null); } } // clean for half a minute, or the round trip is short again (then retransmission copes by itself)
  }
}
function decStuck(p, h, mid) {
  if (mid && S.noHevc?.has(p.id)) return; h.decStuck = true; let hevc = false; try { hevc = (p.vRecv?.getParameters?.().codecs || []).some((c) => /H265|HEVC/i.test(c.mimeType)); } catch {}
  const first = !((S.noHevc ||= new Set()).has(p.id)) && hevc; // the fallback is tried once per person, and only when HEVC could be the cause
  if (mid && !first) { h.decStuck = false; return; }
  if (first) { logRow(`#${[...peers.keys()].indexOf(p.id) + 1} their picture does not open here: without H.265`); S.noHevc.add(p.id); if (!mid && h.prev?.got > 5 && h.loss < 0.03) S.hevcTry = p.id; /* (whole pictures came and were not opened: the decoder, not the line) */ const trs = p.pc.getTransceivers().filter((x) => x.receiver === p.vRecv || x === p.shTr || x.receiver === p.shRecv); if (trs.length) { trs.forEach((tr) => setCodecPrefs(tr, true)); renegotiate(p); } h.noDec = 0; h.decStuck = false; h.tries = (h.tries || 0) + 1; return; }
  renderPeerState(p); if (!p.decToast) { p.decToast = 1; toast({ icon: 'alert', text: t('vNoDecode', { name: p.name }), dwell: 8000, actions: [{ label: t('connRetry'), primary: true, run: () => retryPeer(p) }] }); }
}
function wantShort(p) { // short side (px) of the picture this screen can really show for that person: the box it is drawn in x pixel density, cropped or whole as it is really drawn (read from the page and not from the tile's class: an upright phone fills three quarters of its height with a picture that is called 'whole', and asked for a third of the size it needed)
  const tl = tiles.get(p.id), v = tl?.video, w = v?.clientWidth || tl?.el.clientWidth, h = v?.clientHeight || tl?.el.clientHeight; if (!v?.videoWidth || !v.videoHeight || !w || !h) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 3 : 2), k = (getComputedStyle(v).objectFit === 'contain' ? Math.min : Math.max)(w / v.videoWidth, h / v.videoHeight);
  return Math.round(Math.min(v.videoWidth, v.videoHeight) * k * dpr * (dpr >= 1.5 ? 0.85 : 1)); // a dense screen hides a slight upscale
}
// A picture in a group has two ways to go, theirs to the server and ours from it, and a packet that is lost on either is sent again there. The rule is that of a direct call (repairWait), with the round trip of the way that loses: ours we measure, about theirs they tell us (ul, ur).
// The voice then waits for the picture by the same rule as well (lipSync); from mouth to ear counts the sum of both ways.
function groupWait(p, h, r, recv, rtt, dt) {
  const o = h.rep, w = o?.recv === recv ? o : (h.rep = { recv, lossy: o?.jb != null ? 12 : 0, clean: 0, jb: null, own: o?.own || 0, low: o?.low, big: o?.big }), a = w.at, c = (w.at = { recv: r.packetsReceived || 0, rtx: r.retransmittedPacketsReceived || 0, lost: r.packetsLost || 0 }), m = p.hint && performance.now() - p.hint.at < 45000 ? p.hint : {}; // (a line that was made anew goes on where the old one was)
  if (a && c.recv >= a.recv) { const R = Math.max(0, c.recv - a.recv - Math.max(0, c.rtx - a.rtx)), L = Math.max(0, c.lost - a.lost); w.own = R + L >= 10 ? w.own * 0.5 + (L / (R + L)) * 0.5 : w.own * 0.7; }
  const theirs = (m.ul || 0) / 100, far = theirs >= 0.003 && m.ur > (w.own >= 0.003 ? rtt : 0); w.loss = 1 - (1 - w.own) * (1 - theirs); w.rtt = far ? m.ur : rtt; if (far) w.low = m.ur; else if (w.far) w.low = rtt; w.far = far; h.rtt = rtt + (m.ur || 0);
  if (rtt > 0 && camOn(p) && !p.vp) for (let s = Math.min(3, Math.round(dt)); s > 0; s--) repairWait(p, w, recv); h.jb = w.jb; // (it counts seconds)
}
const groupUp = () => { const G = S.grp?.sfu === S.sfu ? S.grp : {}; return { ul: G.loss >= 0.003 ? Math.max(0.5, Math.round(G.loss * 50) * 2) : 0, ur: Math.round(Math.min(G.rtt || 0, (G.low || 0) * 1.5) / 20) * 20 }; }; // our own way to the server: per cent lost, and the round trip without a queue
// Somebody's picture is wanted bigger than before (a tile was enlarged, the page is in front again): said at once and not with the next report, because the copy may be switched off over there. While nothing of that size comes it is said twice more, three seconds apart: the message may be lost
function moreAsked(p, s, x, g, due) {
  const k = 'qhf'.indexOf(x?.r || '-'), c = p.state.camRes; return k > 0 && (k > 'qhf'.indexOf(s.sr || 'q') || (s.more > 0 && due >= 3000 && g < (c ? Math.min(c[0], c[1]) : 0) * (k > 1 ? 0.6 : 0.3)));
}
const groupWish = (p) => ({ r: p.thin ? 'q' : S.sfu?.asks(p.id), nb: [...(S.sfu?.layer || [])].filter(([id, k]) => k === 'f' && peers.has(id) && camOn(peers.get(id))).length, no: (p.lw?.cam?.asks >= 2 && p.lw.cam.dead ? 1 : 0) | (p.lw?.mic?.asks >= 2 && p.lw.mic.dead ? 2 : 0), ...groupUp() }); // what only a group tells. r: the copy of theirs that we ask for, nb: how many big ones we ask for in all; no: asked for twice, and still nothing of them arrives here (1 the picture, 2 the voice)
function sendHint(p, now) { // at most one small message per 2.5 s and peer; repeated while something is wrong (the sender forgets a report after 7 s), otherwise only on change
  if (!(p.v >= 3) || p.away || !(p.sfuMode ? S.sfuUp : pcUp(p.pc))) return; const h = p.rxh || {}, s = (p.tx ||= { at: -1e9, h: 0, up: 0, dn: 0, sh: 0, slv: 0, svp: 0, sg: 0 }), g = p.sfuMode ? h.got || 0 : 0;
  const away = document.visibilityState === 'hidden' && !inPip() && !S.rec; if (!away) S.unseenAt = 0; else S.unseenAt ||= now;
  let w = away ? 0 : document.visibilityState === 'hidden' && !S.rec ? 540 /* (only the small window shows them) */ : wantShort(p); if (away && now - S.unseenAt > 8000) s.h = 360; /* (nobody sees it: the other side need not send, nor encode, the big picture) */ else if (p.rxCap && w > p.rxCap) { w = p.rxCap; s.h = Math.min(s.h || w, w); }
  if (w && !s.h) s.h = w; // the wanted size follows the tile at once when it grows (two looks in a row, so not in the middle of a layout animation), slowly and only for a real difference when it shrinks
  else if (w > s.h * 1.1) { s.dn = 0; if (++s.up >= 2) { s.h = w; s.up = 0; } }
  else if (w && w < s.h * 0.8) { s.up = 0; if (++s.dn >= 6) { s.h = w; s.dn = 0; } }
  else s.up = s.dn = 0;
  const x = p.sfuMode ? groupWish(p) : null, xs = x ? Object.values({ ...x, ur: 0 }).join() : '';
  const vp = (p.sfuMode ? S.grp?.sfu === S.sfu && S.grp.pz : p.net?.paused) ? 1 : 0, lv = h.lv || 0, vg = p.gaps >= 5 && p.state.mic !== false ? 1 : 0, due = now - s.at, aw = away && now - S.unseenAt > 8000 ? 1 : 0, changed = s.sh !== s.h || (s.aw || 0) !== aw || s.slv !== lv || (s.svg || 0) !== vg || Math.abs(g - (s.sg || 0)) > g * 0.19 /* (540 lines to 720 is a change) */ || (s.sx ?? xs) !== xs;
  if (!(s.svp !== vp || moreAsked(p, s, x, g, due) || (changed && due >= 2500) || ((lv || vp || vg || x?.no) && due >= 3000) || due >= 20000) || (!s.h && !lv && !vp && !s.svp && !vg && !x?.no)) return;
  if (sendSignal(p.id, { hint: { h: s.h, aw /* (nobody looks: only for the words in their panel) */, lv, f: h.fps || 0, q: h.q || 0, vp, ...(p.rxCap ? { hot: 1 } : {}), ...(vg ? { vg: Math.min(100, Math.round(p.gaps)) } : {}), ...(p.sfuMode ? { g, ...x } : {}) } })) { if (x) { s.more = s.sr !== x.r ? 2 : Math.max(0, (s.more || 0) - 1); s.sr = x.r; } s.at = now; s.aw = aw; s.sx = xs; s.sh = s.h; s.slv = lv; s.svp = vp; s.svg = vg; s.sg = g; }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) return; S.unseenAt = 0; for (const p of peers.values()) if (p.tx?.sh === 360 && p.tx.h === 360) { p.tx.h = 0; p.tx.at = -1e9; sendHint(p, performance.now()); } }); // (back again: the full picture at once)
// Frames arrive and are thrown away undecoded: this device cannot keep up (a hot phone). It asks for a smaller picture, and after a while for the full one again.
function rxHeat(p, h, got, dec, now) {
  if (p.rxCap === undefined) { const m = E.care.mem('rx', 600000); p.rxCap = m?.till > Date.now() ? m.cap : 0; p.rxCapTill = now + Math.min((m?.till || 0) - Date.now(), 600000); } // (it is this device that was too slow a moment ago, not that connection: a new one, a group and a page loaded again start from there)
  if (p.rxCap && now > p.rxCapTill) { p.rxCap = 0; p.rxUpAt = now; } if (p.rxCap === 540) return;
  h.late = got >= 15 && dec < got * 0.8 && h.loss < 0.03 ? (h.late || 0) + 1 : Math.max(0, (h.late || 0) - 2); if (h.late < 6) return; h.late = 0;
  const v = tiles.get(p.id)?.video, sh = Math.min(v?.videoWidth || 0, v?.videoHeight || 0), cap = sh > 720 ? 720 : 540; if (sh <= cap) return;
  p.rxHold = Math.min(p.rxUpAt && now - p.rxUpAt < 60000 ? (p.rxHold || HEAT.rx) * 2 : HEAT.rx, 1200000); p.rxCap = cap; p.rxCapTill = now + p.rxHold; E.care.note('rx', { cap, till: Date.now() + p.rxHold });
}
function onHint(p, m) { // from the other side: how big it shows our picture, whether it stutters there, and whether it has paused its own camera for lack of bandwidth
  if (!m || typeof m !== 'object') return; const num = (x, lo, hi) => (typeof x === 'number' && x >= lo && x <= hi ? x : 0), cap = p.hint?.cap, h = num(m.h, 1, 16384), vp = m.vp === 1 || m.vp === true;
  p.hint = { h, cap: h ? rungAbove(Math.max(h, 360)) : Infinity, lv: Math.round(num(m.lv, 0, 2)), f: num(m.f, 0, 1000), q: m.q === 1 || m.q === true, g: typeof m.g === 'number' ? num(m.g, 0, 16384) : null, hot: m.hot === 1, aw: m.aw === 1 ? true : m.aw === 0 ? false : null, vg: num(m.vg, 0, 100), r: ['f', 'h', 'q'].includes(m.r) ? m.r : '', nb: num(m.nb, 1, 16), no: num(m.no, 1, 3), ul: num(m.ul, 0, 100), ur: num(m.ur, 0, 5000), at: performance.now() }; // (never below 360p for a small tile: pinning it must not start from a postage stamp)
  if (vp !== !!p.vp) { p.vp = vp; renderPeerState(p); } if (p.sfuMode) return;
  if (p.hint.cap !== (cap || Infinity)) applyPeerQuality(p); // the ladder plans with the new top from its next tick on
}

// ---------------- Bitrate & quality ----------------
// The most a picture of a given size can usefully spend: kbit/s for the sizes in RUNGS (H.264, 30 fps, a computer, a 1:1 call, "Maximum"). More than that buys nothing visible and only makes
// the congestion controller overshoot on an average uplink. The ceiling follows the picture really sent (preset, group, the size the other side can show) and the codec that was negotiated.
const CEIL = [12000, 8000, 6000, 3000, 1800, 1000, 600, 350];
const QMUL = { ultra: 1.15, max: 1, balanced: 0.58, saver: 0.6 }; // Saver and 4K already change the picture size, this comes on top
const GROUP = [1, 0.75, 0.6, 0.5, 0.45]; // per connection, by number of other people: one uplink carries them all
const codecK = (c) => (/AV1/i.test(c) ? 0.58 : /H265|VP9/i.test(c) ? 0.75 : 1); // newer codecs need fewer bits for the same picture
function capFor(p, k = E.k(p.id)) { // (k: how many times the plain bits, see engine.js) bit/s for one peer's CAMERA line: the encoder's maxBitrate AND what its ladder plans with (one source of truth)
  const old = S.sharing && !p.dual, h = old ? trackShort(p) || 1080 : ladderFor(p).top; // (an older page gets the screen on this line: the old rules)
  const base = interp(CEIL, h) * 1000 * codecK(p.codec || '') * (IS_MOBILE ? 0.65 : 1) * (QMUL[S.quality] || 1) * GROUP[Math.min(Math.max(peers.size, 1), 5) - 1] * (old ? 1.3 : 1), cap = old ? base : moreBits(base, k, MOST2);
  return (S.sharing && p.dual) || filmFace(p) ? Math.min(cap, FACE_BPS * (peers.size > 1 ? 0.75 : 1)) : cap; // presenting: the face is a small tile, the budget belongs to the screen
}
// ---- Presenting (protocol 5): the screen has a line of its own and gets the uplink; the camera shrinks to a face-sized picture.
// Face: at most 540p (360p with several viewers) and ~600 kbit/s (450). Screen: the size of the screen up to 2560 px wide, ~2.6 Mbit/s for 1080p text (more for bigger, less per viewer when there are several),
// 'detail' + maintain-resolution: when the link is short the frame rate gives way first, then the size (see shareTick). Each stream has its own plan; the browser's bitrate split is told which one matters (priority).
const FACE_BPS = 600000, FACE_TOP = 540, SHARE_GROUP = [1, 0.62, 0.5, 0.42, 0.36];
const SHARE_LV = [{ fps: 30, k: 1 }, { fps: 15, k: 1 }, { fps: 8, k: 1 }, { fps: 8, k: 1.4 }, { fps: 5, k: 2 }, { fps: 5, k: 2.7 }]; // the ladder of the screen: first fewer frames, then a smaller picture (never below 1280 wide, a document must stay readable; the last step, 960 wide, only in a direct call on a line of 400 kbit/s and less: there it is this or nothing)
const shareLast = () => SHARE_LV.length - (S.sfuMode ? 2 : 1); // (through the group server everybody gets the same copy: one weak line there must not make it that small for all)
// The first picture of a screen is a whole page of letters: 2.9 Mbit for 2560x1600, 1.2 for 1280 wide, 0.9 for 960 (measured with H.264). On a line of 400 kbit/s the big one crowded out the voice, was lost on the way and never came whole.
// So the size it begins with is one that needs three seconds at most on the best that this line has shown in its last six looks (one look alone says little: 240 and five seconds later 1800; fifteen still remembered a line that was gone). From there the ladder climbs as ever.
function shareFirst(p) {
  p.shn = null; if (S.sfuMode || !p.dual || !p.shSender) return; const n = p.net, now = performance.now(), up = (p.upE || []).filter(([t, , sure]) => now - t < 10000 || (sure && now - t < 600000)) /* (the camera may be off since: then what it showed last, but not from the first seconds of a call, when the estimate is still climbing) */, own = p.shEst && now - p.shEst[0] < 30000 ? p.shEst[1] : 0, est = own || (n?.paused ? 100 : up.length >= 3 ? Math.max(...up.map((x) => x[1])) : 0); if (!est) return; const b = shareBase(), bits = (l) => 2900 * Math.pow((b.w * b.h) / Math.pow(sharePlan(l, peers.size).scale, 2) / 3.95e6, 0.6);
  let l = 0; while (l < shareLast() && bits(l) > est * 3) l++; if (!l) return; p.shn = { lvl: l, first: 1, bad: 0, good: 0, downAt: now, upAt: -1e9, t: now, t0: now, bytes: null, kbps: 0, hold: 8 };
  if (l >= 4 && n && !n.paused && p.vSender?.track) Object.assign(n, { paused: true, pausedAt: now, pauseHold: 8000, okN: 0, starve: 0 }); logRow(`our screen begins at step ${l}: the line shows ${Math.round(est)} kbit/s`); // (at the two smallest sizes there is no room for the face beside it)
}
function shareBase() { // what this screen is, as we send it: size, ceiling
  const st = S.screenTrack?.getSettings?.() || {}, v = S.shareEl, big = !(st.width > 640) && v?.videoWidth > (st.width || 0) /* (Safari says 640x480 until its first picture) */, w = (big ? v.videoWidth : st.width) || 1920, h = (big ? v.videoHeight : st.height) || 1080, k0 = Math.max(1, w / 2560, h / 1600), px = (w * h) / (k0 * k0);
  return { w, h, k0, bps: Math.min(5e6, Math.max(1.2e6, 2.6e6 * Math.pow(px / 2073600, 0.75))) * (QMUL[S.quality] || 1) };
}
function sharePlan(lvl, n) { // n = how many connections carry it (one uplink)
  const m = !!S.shareMotion, b = shareBase(), L = (m ? SHARE_LV_M : SHARE_LV)[Math.max(0, Math.min(lvl || 0, shareLast()))], scale = Math.min(b.k0 * L.k, Math.max(b.k0, b.w / (m || lvl > 4 ? 960 : 1280)));
  return { fps: L.fps, scale, bps: (m ? Math.min(4e6, Math.max(b.bps, 3e6)) : b.bps) * SHARE_GROUP[Math.min(Math.max(n, 1), 5) - 1], short: Math.min(b.w, b.h) / scale, motion: m };
}
const SHARE_LV_M = [{ fps: 30, k: 1 }, { fps: 30, k: 1.3 }, { fps: 24, k: 1.6 }, { fps: 20, k: 2 }, { fps: 15, k: 2.4 }, { fps: 12, k: 2.7 }]; // the ladder in motion mode (a video clip is played in the shared window): the frame rate holds, the picture gives way first; text is a little softer
const shareNeed = (pl) => interp(NEED.h264, pl.short) * 0.5 * (0.5 + 0.5 * pl.fps / 30); // kbit/s a readable picture of that size and rate needs
function applyQuality() {
  if (S.sfuMode) return applySfuQuality();
  for (const p of peers.values()) applyPeerQuality(p);
}
const baseScale = (n) => (S.quality === 'saver' ? 2 : IS_MOBILE && n >= 2 ? 1.5 : S.quality === 'ultra' ? (n >= 4 ? 2 : n >= 3 ? 1.5 : 1) : n >= 5 || (S.quality === 'balanced' && n >= 3) ? 1.5 : 1); // (a phone in a 3-person call runs two encoders: 720p each)
function applyPeerQuality(p) { // one at a time per peer: overlapping getParameters/setParameters pairs throw and would leave stale settings behind
  const part = async (fn) => { try { await within(fn(), 4000); } catch (e) { if (e.message === 'no answer' && p.net) { p.net.key = null; p.setTill = performance.now() + 10000; } /* else: not negotiated yet; retried on connect */ } }; // (each line by itself: one refused setting must not leave the others as they were)
  if (p.qNext) return p.qNext; // (one is waiting already, and reads the newest plan when its turn comes)
  return (p.qNext = p.qChain = (p.qChain || Promise.resolve()).then(async () => {
    p.qNext = null; try {
      if (!p.vSender || !peers.has(p.id)) return;
      try { p.red = (RED_OUT && !!p.redSdp) || /red/i.test(p.aSender.getParameters().codecs?.[0]?.mimeType || ''); } catch {} // redundant audio is in use: the voice budget is per frame, and every frame goes out twice
      const plan = netPlan(p), vp = p.vSender.getParameters(); if (!vp.encodings?.length) vp.encodings = [{}];
      Object.assign(vp.encodings[0], { active: !plan.paused, maxBitrate: Math.round(lineFor(p)), maxFramerate: S.sharing && !p.dual ? 30 : plan.fps, scaleResolutionDownBy: S.sharing && !p.dual ? 1 : Math.max(1, plan.scale), networkPriority: 'high', priority: S.sharing && p.dual ? 'low' : 'high' }); // (an older page's camera line carries the screen: never scaled; with a screen of its own the face is the one that gives way)
      // The picture size is OURS to choose (the ladder below). The browser's own 'balanced' mode fights it: it caps small pictures at 7-15 fps and stays 'limited' long after the link recovered (seen in test/badnet.mjs).
      // 'maintain-framerate' below the full picture was tried as well: its own down-scaling reports 'bandwidth' to the ladder, a climb then looks failed and recovery got stuck in one run of five (no gain in freezes).
      vp.degradationPreference = 'maintain-resolution'; const own = !S.sharing && (p.outH264 || (p.outH264 == null && hevcBad())) && (vp.codecs || []).find((c) => /H264/i.test(c.mimeType)); if (own) vp.encodings[0].codec = own;
      await part(async () => { try { await p.vSender.setParameters(vp); } catch (e) { if (!own) throw e; p.outH264 = false; const v2 = p.vSender.getParameters(), { codec, ...e0 } = vp.encodings[0]; Object.assign(v2.encodings[0], e0); v2.degradationPreference = vp.degradationPreference; await p.vSender.setParameters(v2); } }); // (refused: the other settings must not be lost with it)
      await part(async () => { const ap = p.aSender.getParameters(); if (!ap.encodings?.length) ap.encodings = [{}];
        const cap = voiceCeil(p, p.vc ? Math.min(S.studio ? VOICE.studio[p.vc.l] : p.vc.l ? VOICE_ONLY[p.vc.l] : [VOICE_ONLY[0], VOICE.solo, VOICE.wide][p.wideV || 0], S.quality === 'saver' ? 40000 : 1e9) : plan.audio);
        Object.assign(ap.encodings[0], { maxBitrate: cap, priority: 'high', networkPriority: 'high' }); await p.aSender.setParameters(ap); if (p.vCap !== cap) { p.vCap = cap; p.vCapAt = performance.now(); } });
      // An idle sender still RESERVES its maxBitrate in the browser's bitrate split: an unused 128 kbit/s screen-sound line took most of a weak link away from the camera (target fell to ~30 kbit/s). Switch it off until there is sound to send.
      await part(async () => { const sp = p.sSender.getParameters(); if (!sp.encodings?.length) sp.encodings = [{}]; Object.assign(sp.encodings[0], { maxBitrate: 128000, active: !!S.shareAudio }); await p.sSender.setParameters(sp); });
      if (p.shSender) { // the screen's line: switched off (no bits reserved) unless a screen is on it
        const hp = p.shSender.getParameters(); if (!hp.encodings?.length) hp.encodings = [{}]; const on = S.sharing && !!S.screenTrack, pl = sharePlan(p.shn?.lvl || 0, peers.size);
        Object.assign(hp.encodings[0], on ? { active: true, maxBitrate: Math.round(shareBits(pl, p.codec || '', moreSh(p.id + '/s', p.shn)) * askK(p.shn)), maxFramerate: pl.fps, scaleResolutionDownBy: pl.scale, priority: 'high', networkPriority: 'high' } : { active: false });
        hp.degradationPreference = pl.motion ? 'maintain-framerate' : 'maintain-resolution'; await part(() => p.shSender.setParameters(hp));
      }
    } catch { /* not negotiated yet; retried on connect */ }
  }));
}

// ---------------- Adaptive resolution (weak links, busy CPUs) ----------------
// Congestion control only moves the BITRATE. At a fixed resolution a weak uplink turns into 1080p at 3 fps with freezes (reproduced in test/badnet.mjs).
// Once a second we look at what the encoder is allowed to spend and pick the picture size that stays fluid and clean on that budget,
// then climb back as soon as the link can carry more. Going down is quick, going up is careful.
const RUNGS = [2160, 1440, 1080, 720, 540, 360, 270, 180]; // short side of the picture, px
// kbit/s an encoder needs for a clean picture at that size (libwebrtc/LiveKit tables; bits per pixel rise as the picture shrinks)
const NEED = { h264: [8000, 4000, 2200, 1100, 600, 350, 220, 0], hevc: [5000, 2500, 1300, 700, 400, 240, 150, 0], av1: [4000, 2000, 1000, 580, 380, 250, 170, 0] };
const interp = (tb, h) => { // a table over RUNGS, interpolated, so a 1200 px or an effects-canvas source gets a sensible number too
  if (h >= RUNGS[0]) return tb[0] * (h / RUNGS[0]); const i = RUNGS.findIndex((r) => r <= h); if (i < 0) return tb[tb.length - 1];
  return RUNGS[i] === h ? tb[i] : tb[i] + ((tb[i - 1] - tb[i]) * (h - RUNGS[i])) / (RUNGS[i - 1] - RUNGS[i]);
};
const needFor = (h, codec) => interp(/AV1/i.test(codec) ? NEED.av1 : /H265|VP9/i.test(codec) ? NEED.hevc : NEED.h264, h) * (sharpNow() ? 0.7 : 1); // "sharpness first" holds on to pixels longer (and pays with frame rate, see rungFps)
const rungFps = (h, top) => (h >= top ? 30 : sharpNow() ? (h >= 500 ? 20 : 15) : h >= 500 ? 30 : h >= 340 ? 24 : h >= 250 ? 20 : 15); // small pictures: fewer frames, more bits each
const rungAbove = (h) => { let r = Infinity; for (const x of RUNGS) if (x >= h) r = x; return r; }; // the smallest standard size that is not below h
const trackShort = (p) => { const s = p.vSender?.track?.getSettings?.() || {}; return Math.min(s.width || 0, s.height || 0) || 0; }; // the track really on the wire (camera or effects canvas)
const pcUp = (pc) => (typeof pc.connectionState === 'string' ? pc.connectionState === 'connected' : ['connected', 'completed'].includes(pc.iceConnectionState)); // up = ICE AND DTLS are done (connectionState). ICE alone is not enough: 'connected' with a DTLS handshake that never completes (a path that drops big packets) carries nothing. Only a browser without connectionState falls back to the ICE state
// A browser call that never answers (one hanging connection is enough) must not stop the care for everybody else: every one that the loops wait for has a time limit, and a connection that let it pass is asked again after ten seconds.
const within = (pr, ms = 2500) => { let to; return Promise.race([pr, new Promise((_, no) => { to = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(to)); };
// (only that connection, not the one made after it; and a clock that rang much too late means that this page was asleep, a locked phone: that is no silence of the connection, and just then it has to be looked at)
async function statsOf(p, ...a) { const pc = p.pc, t0 = performance.now(); if (t0 < (p.mute || 0) && p.mutePc === pc) throw new Error('no answer'); try { return await within(pc.getStats(...a)); } catch (e) { if (e.message === 'no answer' && performance.now() - t0 < 4000) { p.mute = performance.now() + 10000; p.mutePc = pc; } throw e; } }
// The ladder of one peer: the full picture this preset sends (source / preset scale, and never more than the other side can show: hint.cap), then the standard sizes clearly below it.
function ladderFor(p) { const src = p.net?.src || trackShort(p) || 1080, top = Math.min(src / baseScale(peers.size), p.hint?.cap || Infinity, S.sharing && p.dual ? (p.shn?.lvl > 0 || p.shn?.press ? 180 : peers.size > 1 ? 360 : FACE_TOP) : filmFace(p) ? FACE_TOP : Infinity, IS_IOS && /VP8|VP9|AV1/i.test(p.codec || '') ? 720 : Infinity); /* (an iPhone has no chip for these: 1080p on the processor would only heat it) */ return { src, top, hs: [top, ...((IS_MOBILE || p.net?.cpuH === 900) && top >= 1000 && top <= 1200 ? [900] : []), ...RUNGS.filter((h) => h <= top * 0.8)] }; }
// Voice bitrate by state of the link: fine, weak, very weak, video paused. With redundant audio every frame is sent twice, so the frame itself gets fewer bits (Opus speech is still clean there).
// Floors matter for how the voice SOUNDS: Opus drops the top of the spectrum as its bitrate falls (measured with wideband noise: flat to 12 kHz down to 24 kbit/s, cut at 8 kHz at 20: that is the muffled voice).
// All of these are ceilings (maxBitrate), and a ceiling is not what the encoder gets: Chromium takes the headers of the packets out of it, 0 to 29 kbit/s, another number in every call. 64 gave the encoder 35 to 52, 40 gave it 11 to 28 and 28 gave it 6 to 17 (measured). At 11 everything above 8 kHz is gone, at 6 above 4 kHz: a telephone, by chance.
// So the table is written for a call in which 16 are taken, and what this call takes more or less is measured and put right (voiceRoom, voiceCeil): the encoder gets 48, 24, 24 and 20, every time. 24 sounds like 32, and 48 like 64; the next real step is 80 and more, where Opus codes a voice another way (s, f and sh are whole then).
const VOICE = { studio: [192000, 96000, 64000, 32000], plain: [96000, 56000, 40000, 32000], red: [64000, 40000, 40000, 36000], wide: 144000, solo: 112000, head: 16000 };
const RED_OUT = (() => { try { return RTCRtpSender.getCapabilities('audio').codecs.some((c) => /\/red$/i.test(c.mimeType)); } catch { return true; } })(); // can this browser SEND redundant audio at all?
// How much room there is for the voice, looked at once a second. p.wideV: 2 = the line is really wide (above 2 Mbit/s in three looks, until it is below 1.5): 128 kbit/s for the encoder, whatever the size of the picture. That the picture is big says nothing: at 900 kbit/s it has 1080 lines too, and a voice of 128 (260 on the wire) cost it three seconds of standing still.
// 1 = no camera, and more than 400 kbit/s: 96. est: what the browser thinks the line has, kbit/s. -> something has changed
// need: what the picture may take, kbit/s, when it is not the line that makes it small (a game, a film, a small window over there), else 0. A browser that sends little believes in little: in a real call a line of 7 Mbit/s "had" 1.4 for half an hour of games, and the voice went from 128 to 48 with it. There it is enough that picture and voice fit in side by side. (Only in a call of two: with three the copies share one line, and each would count the same room.)
function voiceRoom(p, rep, est, now, solo, need = 0) {
  let o = null; const mid = p.pc?.getTransceivers?.().find((x) => x.sender === p.aSender)?.mid; rep.forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'audio' && r.targetBitrate > 0 && (mid == null || r.mid == null || r.mid === mid)) o = r; }); p.vEnc = o ? o.targetBitrate / 1000 : null; if (!(est > 0)) return false;
  const z = p.vRoom ?? 2, was = `${p.wideV || 0} ${p.vOv} ${z}`; if (o && est > 80 && p.vCap > 0 && now - p.vCapAt > 1500) { const d = Math.round(Math.min(Math.max(p.vCap - o.targetBitrate, 0), 32000) / 1000) * 1000; p.ovN = (o.targetBitrate > 7000 || d > (p.vOv ?? VOICE.head)) /* (at the least the encoder can do the difference is no measure: it may say more, never less) */ && Math.abs(d - (p.vOv ?? VOICE.head)) > 2000 ? (p.ovN || 0) + 1 : 0; if (p.ovN >= 2) { p.vOv = d; p.ovN = 0; } }
  p.vRoom = est > (z === 2 ? 200 : 260) ? 2 : est > (z ? 60 : 80) ? 1 : 0; const free = !(now < p.wideTill), fits = need > 0 && est > (p.wideV === 2 ? Math.max(need + 300, 700) : Math.max((need + 300) * 1.2, 900)), wide = free && (fits || est > (p.wideV === 2 ? 1500 : 2000)); p.wideN = wide ? (p.wideN || 0) + 1 : 0;
  p.wideV = wide && (p.wideV === 2 || p.wideN >= 3) ? 2 : solo && free && est > (p.wideV ? 300 : 400) ? 1 : 0; return was !== `${p.wideV} ${p.vOv} ${p.vRoom}`;
}
const voiceCeil = (p, want) => (S.studio ? want : p.vRoom === 0 || p.vc?.l === 3 ? Math.min(want, p.vc ? 1e9 : 32000) : (p.vRoom === 1 && !p.vc ? Math.min(want, 40000) : want) + (p.vOv ?? VOICE.head) - VOICE.head); // from the table to the ceiling of this call. (A line of next to nothing: the least, uncorrected, every bit counts there)
function netPlan(p) {
  const n = p.net, { src, top, hs } = ladderFor(p), dev = n?.ht ? n.cpuH : E.care.lim(top).h /* (before the first look: what this device carried the last time) */, h = Math.min(top, dev, n ? Math.min(n.h, n.lossH) : Infinity), low = h < top, paused = !!n?.paused, heat = low && dev <= Math.min(n?.h ?? Infinity, n?.lossH ?? Infinity); // (heat: the device is the limit and not the link)
  const wide = !S.studio && p.wideV === 2 && !paused, voice = wide ? VOICE.wide : (S.studio ? VOICE.studio : p.red ? VOICE.red : VOICE.plain)[paused ? 3 : !low && !(S.sharing && top <= 180) /* (pressed that small by a screen that is short of bits: weak as well) */ ? 0 : h <= 200 ? 2 : h <= 380 ? 1 : 0]; // on a weak link the voice gives a little room to the picture
  return { h, top, low, heat, paused, scale: src / h, fps: Math.min(rungFps(h, top), n?.fpsH || 60) /* (a very hot phone: fewer, but even ones) */, audio: S.quality === 'saver' ? Math.min(voice, 40000) : voice, hs };
}
// The way in use. Its state is no mark of it: while the answer to a check is on its way (every two or three seconds, for one round trip) the browser calls it 'in-progress' and not 'succeeded'. With 310 ms to the other country one look in eight met such a moment, took the way for a new one,
// and everything learnt about the line was gone: the engine opened its ceiling to twelve megabits anew every five seconds. So the transport itself is asked; where it says nothing, the way that was chosen and is not dead, a confirmed one first, then the one that carried most.
function wayOf(rep) {
  let id, best = null; rep.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) id = r.selectedCandidatePairId; }); const w = id != null && rep.get?.(id); if (w) return w; const v = (r) => (r.state === 'succeeded' ? 1e15 : 0) + (r.bytesReceived || 0);
  rep.forEach((r) => { if (r.type === 'candidate-pair' && (r.nominated || r.selected) && (r.state === 'succeeded' || r.state === 'in-progress') && (!best || v(r) >= v(best))) best = r; }); return best || undefined;
}
function senderStats(rep, sender) { // the numbers of ONE video line (a call with a presenter has two): found by the track on the sender, never by "the" video stream
  const tid = sender?.track?.id; let out, pair, msrc, rin; const codecs = {}, vids = [];
  rep.forEach((r) => { if (r.type === 'media-source' && r.kind === 'video' && r.trackIdentifier === tid) msrc = r; else if (r.type === 'outbound-rtp' && r.kind === 'video') vids.push(r); else if (r.type === 'codec') codecs[r.id] = r.mimeType; }); pair = wayOf(rep);
  const own = msrc ? vids.filter((r) => r.mediaSourceId === msrc.id) : [], live = own.filter((r) => r.framesPerSecond > 0); // (in a group three copies go up at once: the biggest one that runs is the picture)
  out = (live.length ? live : own).sort((a, b) => (b.frameHeight || 0) - (a.frameHeight || 0))[0] || (vids.length === 1 ? vids[0] : null) || undefined;
  if (out) rep.forEach((r) => { if (r.type === 'remote-inbound-rtp' && r.kind === 'video' && (r.localId === out.id || r.ssrc === out.ssrc)) rin = r; });
  return { out, pair, msrc, rin, codecs, all: own };
}
// The screen's own plan (only while presenting on its own line): first fewer frames, then a smaller picture, and only once the face has nothing left to give (paused, or at its smallest) - a lesson needs the document readable, the face is the least important.
function shareTick(p, rep) {
  const { out, pair, rin, msrc, codecs } = senderStats(rep, p.shSender); if (!out) return; const now = performance.now(), n = (p.shn ||= { lvl: 0, bad: 0, good: 0, downAt: -1e9, upAt: -1e9, t: now, t0: now, bytes: out.bytesSent, kbps: 0, hold: 8 });
  n.bytes ??= out.bytesSent; const kbps = now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : 0; n.t = now; n.bytes = out.bytesSent; n.kbps = kbps; n.fps = out.framesPerSecond ?? null; n.res = [out.frameWidth || 0, out.frameHeight || 0];
  if (now - n.t0 < 8000) { n.eng = 0; return; } // the estimate is still ramping up
  const why = out.qualityLimitationReason || 'none', cn = p.net, faceLow = !p.vSender?.track || !cn || cn.paused || netPlan(p).h <= ladderFor(p).hs[ladderFor(p).hs.length - 1];
  const est = out.targetBitrate > 0 ? out.targetBitrate / 1000 : pair?.availableOutgoingBitrate > 0 ? pair.availableOutgoingBitrate / 1000 : null;
  if (faceLow && !n.faceAt) n.faceAt = now; // (for the tests: when the face first had nothing left to give)
  if (n.lvl !== 3) n.first = 0; if (n.lvl >= 3 && !(n.first && n.lvl === 3 && n.bad < 2) && cn && !cn.paused && now - (cn.resumedAt || -1e9) > 15000) { cn.paused = true; cn.pausedAt = now; cn.pauseHold = 20000; cn.okN = cn.starve = 0; applyPeerQuality(p); } // the screen is down to its small sizes and still short: the face stops altogether (its viewer is told, like on any weak link) rather than take bits from the text
  // Losses on a long way: fewer frames are fewer packets, and the letters stay whole. Until ten clean seconds have passed.
  if (typeof rin?.fractionLost === 'number') { n.loss = (n.loss || 0) * 0.7 + Math.min(1, Math.max(0, rin.fractionLost)) * 0.3; const far = (rin.roundTripTime || 0) >= 0.12 && !(n.low < 100) /* (a queue is no long way) */; if (n.loss >= 0.05 && far) { n.okN = 0; if (++n.lossN >= 4 || n.min) n.min = 2; else n.lossN ||= 1; } else { n.lossN = 0; if (n.min && n.loss < 0.02 && ++n.okN >= 10) n.min = 0; } }
  shareTold(n);
  if (shareStep(n, { now, est, kbps, why, fps: n.fps, src: msrc?.framesPerSecond, faceLow, face: cn?.paused ? 0 : cn?.est || 0, lines: peers.size, codec: p.codec || '' })) applyPeerQuality(p);
  if (pair?.availableOutgoingBitrate > 0) p.shEst = [now, pair.availableOutgoingBitrate / 1000]; /* (another window, or another share soon after: the line is known) */ const cap = pair?.availableOutgoingBitrate / 1000, torn = p.hint?.vg >= 5 && now - p.hint.at < 25000;
  if (screenAsk(n, { now, avail: cap > 0 ? Math.max(0, cap * 0.9 - 80 - (cn?.paused ? 0 : cn?.est || 0)) : null, why, lines: peers.size, codec: p.codec || '', busy: torn || [...peers.values()].some((x) => x !== p && x.shn?.ask?.on) })) applyPeerQuality(p);
  return screenOf(p.id + '/s', n, out, { run: n, now, codec: codecs[out.codecId] || p.codec || '', pl: sharePlan(n.lvl, peers.size), kbps, avail: cap > 0 ? Math.max(0, cap * 0.9 - 80 - (!p.vSender?.track || cn?.paused ? 0 : lineFor(p) / 1000)) : null, src: msrc?.framesPerSecond, rin, pair, hurt: torn });
}
// The screen for the engine: a picture of its own, and the one that counts most. Letters are what a screen is for, and how coarse they are the encoder says itself. Only the seconds in which the page moves count (pulse): one that stands
// still sends next to nothing whatever it may spend, so more bits are a permission that costs nothing until somebody scrolls.
const moreSh = (key, n) => (n?.eng ? E.k(key) : 1), askK = (n) => (n?.ask?.on ? 1.3 : 1) /* (a question is a ceiling above the ordinary one, or no probe is sent) */, shareBits = (pl, codec, k) => moreBits(pl.bps * codecK(codec), k, 8e6); // bit/s for the screen: the table's first guess times what the engine has found out
function screenOf(key, n, out, { run, now, codec, pl, kbps, avail, src, rin, pair, hurt }) {
  const h = Math.round(pl.short), base = shareBits(pl, codec, 1) / 1000, max = shareBits(pl, codec, moreSh(key, n)) / 1000, rtt = (rin?.roundTripTime || pair?.currentRoundTripTime || 0) * 1000, busy = kbps > Math.min(base, avail ?? base) * 0.5, qp0 = n.qp; n.eng = 1; qpRead(n, out, codec, 1); if (!busy && n.qp != null) { n.q = null; n.qp = qp0; } // (the one small repair a second of a page that stands says nothing about the letters while it moves)
  if (rtt > 0) { n.rtt = n.rtt ? n.rtt * 0.7 + rtt * 0.3 : rtt; n.low = Math.min((n.low ?? 1e9) + 1, rtt); } const queue = (n.rtt || 0) > (n.low || 0) + 100, loss = n.loss || 0, own = !!hurt || queue || (avail != null && kbps > 0 && avail < kbps * 1.15), still = !!S.frozen || n.q == null || !busy;
  // At its coarsest for a screen the encoder leaves pictures out instead (pages that are turned quickly: QP 34 and one picture a second out of five): every halving counts as three points. And one such picture fills a whole second, the next brings none: the rate is an average.
  if (!still) { const lack = n.why === 'bandwidth' && src > 0 && n.fps != null ? 3 * Math.max(0, Math.log2(Math.min(pl.fps, src) / Math.max(n.fps, 0.5))) : 0; n.lack = (n.lack || 0) * 0.8 + lack * 0.2; n.kbA = n.kbA ? n.kbA * 0.7 + kbps * 0.3 : kbps; } const coarse = (q) => (q == null ? q : Math.min(51, q + (n.lack || 0)));
  return { key, pulse: true, run, mem: `${codec.replace(/^video\//i, '') || '-'}/${h}/${pl.motion ? 'v' : 's'}`, src: S.screenTrack?.id, h, kbps: still ? kbps : n.kbA, max, cap: Math.max(max, shareBits(pl, codec, 4) / 1000), avail, need: shareNeed(pl), q: coarse(n.q), qp: coarse(n.qp), fps: null, ref: 0, cpu: n.why === 'cpu', w: 3, still, lost: loss, own, held: loss >= 0.03 || !!n.ask?.on,
    small: false, hard: now - n.t0 < 8000 || !/^(max|ultra)$/.test(S.quality), worn: n.lvl > 0, heat: false, loss: loss >= 0.03, rx: !!hurt, torn: !!hurt || queue, hurt: !!hurt || queue || loss >= (own ? 0.02 : 0.15), quiet: loss < 0.005 && !queue, short: avail != null && avail < max * 0.97 && kbps > avail * 0.7 };
}
// The next step of a screen picture: true = the level has changed. What counts is what the line gives (est) against what a readable picture of that size needs, and never more than the picture may spend at all (top): against the need alone,
// two students were enough that the way back up never opened, and between 0.9 and 2 Mbit/s nothing happened although the text was starving.
function shareTold(n) { shareCapUp(n.lvl); n.lowN = n.lvl >= 2 ? (n.lowN || 0) + 1 : 0; if (n.lowN === 5 && S.shareTold !== S.screenTrack?.id) { S.shareTold = S.screenTrack?.id; toast(t('shareSlow'), 6000); } } // (once in a share)
// The way back: every level has a proof of its own, four seconds in which the line would have carried it (after a climb that fell: longer), and the best proven one is taken at once. One step at a time took 31-58 s after a dip of twenty seconds.
// null: not even the next one is in sight; the level of now: not proven yet. A browser that gives no estimate looks at the next step only, and that by trying it.
function shareProof(n, ok, est, why, need) {
  let to = n.lvl, some = false; const least = est == null ? n.hold : Math.max(4, n.hold / 2); for (let l = n.lvl - 1; l >= (n.min || 0); l--) { const y = est != null ? est >= need(l) : why === 'none' && l === n.lvl - 1; ok[l] = y ? (ok[l] || 0) + 1 : 0; some ||= y; if (ok[l] >= least) to = l; }
  return some ? to : null;
}
// ... and the line is asked, as it is for a face (askTick): the estimate alone climbs by 8 % a second after a dip, a quarter of a minute until the full screen is proven. true = something has changed
function screenAsk(n, { now, avail, why, lines, codec, busy }) {
  const was = n.lvl, on = !!n.ask?.on, top = (sharePlan(0, lines).bps * codecK(codec)) / 1000; if (n.ask && n.downAt > (n.fellAt || 0)) { n.fellAt = n.downAt; if (n.downAt - n.upAt < 25000) askFell(n.ask, now); }
  const i = askTick(n, { now, avail, hs: SHARE_LV, floor: n.min || 0, cur: n.lvl, clean: !busy && why !== 'cpu' && (n.loss || 0) < 0.03 && !(n.rtt > n.low + 80) && now - n.downAt > 2000, need: (l) => Math.min(shareNeed(sharePlan(l, lines)) * 1.15, top * 0.9) });
  if (i >= 0 && i < n.lvl) { n.lvl = i; n.ok = null; } return n.lvl !== was || !!n.ask?.on !== on;
}
// Before the screen loses its first picture the face gives all it has: its smallest size at once, and only when the screen is still short with that is it the screen's turn (three more bad looks). Left to its own ladder the face was slower than the screen in most cases.
// It comes back when the screen has been in full and well for ten seconds; short again within two minutes: twice as long, and so on. true = something has changed
function faceFirst(n, short, faceLow, now) {
  if (!n.press) { if (!short || faceLow || n.lvl || (n.bad < 2 && !(n.lossN >= 2))) return false; n.press = now; n.easy = n.bad = 0; n.give = now - (n.freeAt ?? -1e9) < 120000 ? Math.min(n.give * 2, 640) : 10; return true; }
  n.easy = short || n.lvl || n.min ? 0 : n.easy + 1; if (n.easy < n.give) return false; n.press = 0; n.freeAt = now; return true;
}
function shareStep(n, { now, est, kbps, why, fps, src, faceLow, face, lines, codec }) {
  const pl = sharePlan(n.lvl, lines), top = (pl.bps * codecK(codec)) / 1000, want = (l) => Math.min(shareNeed(sharePlan(l, lines)), top), need = want(n.lvl), last = shareLast(), was = n.lvl; n.est = est; n.why = why; n.need = need;
  const calm = n.q != null && Math.max(n.q, n.qp) <= QP.fine + 1 && (n.loss || 0) < 0.02 && !(n.rtt > n.low + 100) && src > 0 && fps >= Math.min(pl.fps, src) * 0.7; // (it moves, every picture comes and the letters are clean: this page needs less than the table thinks)
  const short = est != null ? est < need * 0.85 && !calm && (kbps > est * 0.7 || why === 'bandwidth') : why === 'bandwidth'; // the encoder is held back by the link (a still page that sends next to nothing is no verdict)
  if (n.min > n.lvl) { n.lvl = n.min; n.downAt = now; n.good = 0; return true; }
  const ok = (n.ok ||= []), to = shareProof(n, ok, est, why, (l) => Math.min(shareNeed(sharePlan(l, lines)) * (calm && l === n.lvl - 1 ? 0.4 : 1.15), top * 0.9)), roomy = to != null; // the link would carry a step up, whatever the (heavy) picture makes the encoder say
  if (n.lvl && now - n.upAt > 60000 && now - n.downAt > 60000) n.hold = Math.min(n.hold, 8);
  if (why === 'cpu') { n.cpuN = (n.cpuN || 0) + 1; if (n.cpuN === 4) shareCapDown('cpu'); else if (n.cpuN >= 12 && fps != null && fps < Math.min(pl.fps, src || 0) * 0.6 && n.lvl < last) { n.lvl++; n.cpuN = 4; n.good = 0; n.downAt = now; n.hold = 32; return true; } } else n.cpuN = 0; // (the processor cannot keep up with this size: the capture itself steps down once, then there are fewer frames)
  if (roomy) { n.bad = 0; if (to < n.lvl && now - n.downAt > n.hold * 1000) { n.lvl = to; n.upAt = now; } }
  else if (short) {
    n.good = 0; n.bad++; if (est != null && est < need * 0.4) n.bad++; if (faceFirst(n, true, faceLow, now)) return true;
    if (n.bad >= (faceLow ? 3 : 6) && n.lvl < last) { if (n.lvl >= 1 && (lines === 1 || [...peers.values()].every((x) => !x.shn || x.shn.lvl >= 1))) shareCapDown('link'); /* (one weak line of several gets a smaller copy, the others keep the full one) */ do n.lvl++; while (n.lvl < last && est != null && want(n.lvl) * 0.85 > est + (faceLow ? 0 : face)); n.bad = 0; n.ok = null; n.downAt = now; n.stepAt ||= now; if (now - n.upAt < 25000) n.hold = Math.min(n.hold * 2, 64); } // (a line that is suddenly narrow: straight to the level that fits, not one after the other)
  } else { n.bad = 0; n.good = 0; }
  return (!short && faceFirst(n, n.lossN >= 2, faceLow, now)) || n.lvl !== was;
}
const weakToast = (now) => { if (now - (S.weakAt || -1e9) > 120000) { S.weakAt = now; toast(t('netWeak'), 4500); } };
const HEAT = { rx: 90000, ...window.__heat }; // milliseconds (__heat: for tests, the engine's own clock is set by it too)
// Does this device keep up with what it sends? The verdict is the engine's (engine.js, createCare), once a second and one for all lines; here it only gets its numbers, from the line that says most: one that is held back by nothing else.
function careTick(dev) {
  if (!dev?.length) return; const load = Math.sqrt(dev.length), cool = () => { let c = false; for (const x of dev) if (E.cool(x.id)) c = true; return c; };
  E.care.step({ ...(dev.find((x) => !x.idle && !x.net) || dev[0]), load, cool }); for (const { n, top } of dev) { const l = E.care.lim(top, load); n.cpuH = l.h; n.fpsH = l.f; n.ht = E.care.H; }
}
const careKey = (codec, small) => (IS_MOBILE ? 'phone' : (/H26[45]|VP[89]|AV1/i.exec(codec)?.[0] || '-') + (Fx.running() ? '+fx' : '')) + (small ? '/s' : ''); // (what the limit of this device belongs to)
function careOf(p, n, { now, warm, fps, why, est, plan, codec, link, msrc, out }) { // the numbers of one line. net: the line's business is the ladder's
  const cam = p.vSender.track.getSettings?.().frameRate || 30, src = msrc?.framesPerSecond || 0, fx = Fx.running();
  // Back from the background, or after a cut: an iPhone needs up to ten seconds until its camera gives all its frames again. That was taken for heat, twice in one call, and the next call began with 720 lines. So the judge waits until the frames have been there for two seconds, twenty seconds at most
  if (document.visibilityState === 'hidden' || now < (n.still || 0)) { n.stir = now; n.stirOk = 0; } else if (n.stir && ((n.stirOk = fps >= cam * 0.8 ? n.stirOk + 1 : 0) >= 2 || now - n.stir > 20000)) n.stir = 0;
  return { id: p.id, n, phone: IS_MOBILE, key: careKey(codec, S.sharing || filmFace(p)), top: plan.top, h: Math.round(plan.h), fps, ref: Math.min(fx && why !== 'cpu' ? src || cam : cam, rungFps(plan.h, plan.top)), cam: src, src: S.rawVideo?.id, cpu: why === 'cpu', en: out.framesEncoded, et: out.totalEncodeTime, idle: warm || !!n.stir || n.paused || fps == null || document.visibilityState === 'hidden',
    net: link || (plan.h <= 360 && !plan.heat) /* (the line has made it that small: such a picture is no work, and few frames of it say nothing about the device. A line that broke down in a bus counted as heat, and afterwards the picture stayed smaller for minutes) */ || why === 'bandwidth' || n.loss >= 0.03 || now - n.downAt < 10000 || (est != null && est < Math.min(needFor(plan.h, codec), capFor(p) / 1000) * (n.qp != null && Math.max(n.qp, n.q ?? 0) <= QP.coarse && n.loss < 0.02 && n.rtt < n.low + 100 ? 0.4 /* (a calm scene is clean on far fewer bits than the table says: then it is not the line that takes the frames) */ : 0.9)) };
}
// What only the page can see of the camera. How many frames it has given: the browser's own count of the track, or of our small window ('media-source' in the statistics counts what the encoder let in and falls together with it).
function camGave() { if (Fx.running()) return null; const tr = S.rawVideo, d = tr?.stats?.deliveredFrames, v = tiles.get('self')?.video; if (d > 0) return { id: tr.id, n: d }; const n = v?.getVideoPlaybackQuality?.().totalVideoFrames; return n > 0 ? { id: 'own' + tr?.id, n } : null; }
// How bright its picture is, 0-255: 24 x 16 points of our own small window, every quarter of a minute at most.
function camLight() {
  const v = tiles.get('self')?.video; if (Fx.running() || !S.videoTrack || camHeld() || !(v?.videoWidth > 0) || v.paused) return null;
  try { const g = darkEye.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, 24, 16); const d = g.getImageData(0, 0, 24, 16).data; let a = 0; for (let i = 0; i < d.length; i += 4) a += 0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]; return a / 384; } catch { return null; }
}
// How hard the processor is pressed, where the browser tells it (Chrome): 0 not at all ... 3 critical. Watched only during a call.
let cpuPress = 0, cpuSeen = false;
function pressNow() {
  if (!cpuSeen && S.live && window.PressureObserver) { cpuSeen = true; try { const w = new PressureObserver((r) => { cpuPress = Math.max(0, ['nominal', 'fair', 'serious', 'critical'].indexOf(r.at(-1)?.state)); if (!S.live) { w.disconnect(); cpuSeen = false; cpuPress = 0; } }); w.observe('cpu', { sampleInterval: 2000 })?.catch?.(() => {}); } catch {} }
  return cpuPress;
}
const VOICE_ONLY = [64000, 40000, 33000, 16000]; // (ceilings as in VOICE: 33 is 17 for the encoder, the least with which a voice is no telephone)
async function voiceTick(p) {
  let pair, out, rin, rep0; try { const rep = (rep0 = await statsOf(p, p.aSender.track)); pair = wayOf(rep); rep.forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'audio') out = r; }); rep.forEach((r) => { if (r.type === 'remote-inbound-rtp' && r.localId === out?.id) rin = r; }); } catch { return; }
  const now = performance.now(), v = (p.vc ||= { l: 0, bad: 0, good: 0, hold: 20, at: now, t0: now, low: 1e9 }); if (now - v.t0 < 4000) return;
  const av = (pair?.availableOutgoingBitrate || 0) / 1000, by = (out?.bytesSent || 0) + (out?.headerBytesSent || 0), kb = v.by != null && by >= v.by ? ((by - v.by) * 8) / (now - v.t) : 0; v.kb = v.kb ? v.kb * 0.6 + kb * 0.4 : kb; v.by = by; v.t = now;
  if (voiceRoom(p, rep0, av, now, !p.vSender?.track)) applyPeerQuality(p); // (an older page gets our screen on the line of the camera: that is no call without a picture)
  const fresh = rin?.roundTripTime > 0 && rin.timestamp !== v.ts; if (fresh) { v.ts = rin.timestamp; v.rtt = rin.roundTripTime * 1000; if (pair && pair.id !== v.pair) { v.pair = pair.id; v.low = 1e9; } v.low = Math.min(v.low + 3, v.rtt); v.loss = rin.fractionLost || 0; } roundTick(p, v.loss || 0, v.rtt || 0, now); if (peers.get(p.id) !== p) return;
  const queue = (v.rtt || 0) > v.low + 150, down = (l) => { if (now - (v.up || -1e9) < 20000) v.hold = Math.min(v.hold * 2, 160); v.l = l; v.bad = v.good = 0; v.at = now; applyPeerQuality(p); };
  if (fresh) v.qN = queue ? (v.qN || 0) + 1 : 0; if (v.qN >= 3 && p.wideV) { v.qN = 0; p.wideTill = now + 60000; p.wideV = 0; applyPeerQuality(p); } // (a queue that stays, without losses: the redundant copies hide them, and the estimate does not see it either)
  const starve = av > 0 && av < v.kb * 0.7, late = queue && v.loss > 0.05; if (starve || late) { v.good = 0; if ((starve || fresh) && ++v.bad >= 2 && v.l < 3 && now - v.at > 5000) down(v.l < 2 ? 2 : 3); }
  else { v.bad = 0; if (v.l && !queue && ++v.good >= v.hold) { v.l--; v.good = 0; v.at = v.up = now; applyPeerQuality(p); } }
}
// What the encoder may spend at the size really sent. A small picture with the budget of the full one fills a weak line all the same (seen on a real call: 640x360 at 6.4 Mbit/s): the queue and the losses stay, and with them the small picture.
// Smaller than full: enough to prove room for the next size up. Small because of losses: only what this size needs, so that a frame is one or two packets.
function lineFor(p) {
  const full = capFor(p), n = p.net; if (!n || (S.sharing && !p.dual)) return full;
  const { h, top, hs } = netPlan(p); let k = full; if (h < top * 0.95) k = needFor(h >= n.lossH ? h : hs.filter((x) => x > h).pop() || top, p.codec || '') * (h >= n.lossH && n.wide && n.qp > 32 ? 3200 : 1600) * E.k(p.id) /* (what the engine has found out for this size; 1 while the line is what makes it small) */; /* (small and coarse on a wide line: that would be neither) */
  return Math.min(full, n.ask?.on ? Math.max(n.ask.k * 1000, k * 1.3) /* (a question is always above the ordinary ceiling, or no probe is sent) */ : Math.min(k, n.rateK ? n.rateK * 1000 : Infinity), n.top ? n.top * 1000 : Infinity, n.vk ? n.vk * 1000 : Infinity, peers.size > 1 && E.top(p.id) * 1000 || Infinity);
}
// A dip of the line is over long before the ladder has climbed back: the browser's estimate cannot grow far above what is really sent, and a small picture sends little (measured: from 14 s to more than half a minute until the full picture was back).
// So the line is asked: the ceiling goes up for two seconds at most, that alone makes the browser send a probe of a few hundredths of a second, and its new estimate is the answer. Yes: straight to the size that fits. No: everything as it was, and the next question waits longer, unless the estimate has begun to grow.
const askLater = (A, now, max = 60000) => { A.on = A.ok = 0; A.gap = Math.max(A.gap, Math.min(A.gap * 2, max)); A.next = now + A.gap; }; // (a "no" costs a dozen packets: asked again after 8, then 15 s)
const askFell = (A, now) => { A.no = Infinity; A.gap = Math.min(Math.max(A.gap * 2, 30000), 120000); A.on = A.ok = 0; A.next = now + A.gap; }; // (a climb that did not hold: the line comes and goes. Measured with a dip every 12 s: straight back each time means twice the frozen time, so half a minute, then a minute, then two)
function askTick(n, { now, clean, avail, hs, floor, cur, need }) { // -> the index of the size to go to, or -1
  const A = (n.ask ||= { on: 0, ok: 0, gap: 4000, next: 0, no: Infinity, k: 0 }); if (n.ls?.st === 'cut') { A.on = A.ok = 0; return -1; } // (half the bits are just being tried: the answer to that first)
  if (cur <= floor && (!n.rateK || n.top) /* (where the line loses is known: the way there needs no question) */) { A.on = A.ok = 0; if (now - n.upAt > 30000) A.gap = 4000; return -1; }
  if (!clean || avail == null) { A.ok = 0; if (A.on) { A.no = avail ?? Infinity; askLater(A, now, 15000); } return -1; }
  if (!A.on) { if (++A.ok >= 3 && (now >= A.next || (avail > A.no * 1.15 && now > A.next - A.gap + 2500))) { A.on = now; A.k = need(floor) * 1.4; } return -1; }
  if (avail >= need(floor)) { A.on = A.ok = 0; A.no = Infinity; A.next = now + A.gap; n.rateK = 0; if (n.ls) n.ls.st = 'ok'; n.upAt = now; return floor; }
  if (now - A.on < 1600) return -1;
  let i = cur; while (i > floor && avail >= need(i - 1)) i--; A.no = avail; askLater(A, now, 15000); if (n.rateK) n.rateK = Math.max(n.rateK, avail * 0.85); return i < cur ? i : -1;
}
// Their browser has to make up a part of our voice (their page says so: vg, per cent): then the picture gives way and not the voice, and not only the engine's extra bits. Half of what is sent, and after eight seconds their word is the answer. Better: that stays, and comes back in small steps once the voice has been whole for a quarter of a minute;
// torn again on the way up: back to the last step that was good, and the next look waits twice as long. No better after four of them: it is not our picture that crowds the voice (their own radio), so all of it comes back, and that is asked again after a minute, then two ...
// One bad second (their radio) looks torn for some seconds more, because the number is a mean: only a second report that is not falling counts (or a number no single second can give). And torn again at a level that had been whole: that was not our picture either. The second time all of it comes back.
function voiceTorn(V, vg, at) {
  if (vg < 5) { V.on = false; V.a1 = null; } else if (V.a1 == null) { V.on = vg > 10; V.v1 = vg; V.a1 = at; } else if (at - V.a1 >= 2500) { V.on ||= vg > 10 || vg >= V.v1 * 0.85; V.v1 = vg; V.a1 = at; } return V.on;
}
function voiceGive(n, vg, now, kbps, full, at = now, room = 0) { // n.vk: the most the picture may take meanwhile, kbit/s (0: no limit). room: what the browser thinks the line has
  const V = (n.vg ||= { st: 'ok', hold: 15, wait: 30000, till: 0, miss: 0 }), floor = 250, torn = vg >= 5, real = voiceTorn(V, vg, at), less = (from) => { V.cut = room > 0 && room < full * 0.5; /* (the whole line has broken down, the voice with it: that was not our picture) */ n.vk = Math.max(floor, from * 0.5); V.st = 'try'; V.at = now; V.v0 = vg; V.ok = V.good = V.whole = 0; }, all = () => { n.vk = 0; V.st = 'ok'; V.hold = 15; V.miss = 0; V.wait = Math.min(V.wait * 2, 600000); V.till = now + V.wait; };
  if (V.st === 'ok') { if (real && now > V.till && kbps > floor * 1.2) { V.n = 1; less(kbps); } }
  else if (V.st === 'try') { if (now - V.at < 3500) V.v0 = Math.max(V.v0, vg); /* (their number is a mean of about ten seconds) */ if (now - V.at < 8000) return; if (!torn || vg <= V.v0 * 0.65) { V.st = 'held'; V.at = now; } else if (V.n < 4 && n.vk > floor) { V.n++; less(n.vk); } else all(); }
  else if (torn) { V.whole = V.ok || V.whole; if ((real || V.good && V.good < n.vk * 0.97) && now - V.at > 10000) { V.at = now; if (V.good && V.good < n.vk * 0.97) { n.vk = V.good; V.good = 0; V.hold = Math.min(V.hold * 2, 120); } else if (V.whole >= 8 && ++V.miss >= 2) all(); else if (n.vk > floor) { V.n = 1; less(n.vk); } } V.ok = 0; }
  else { if (++V.ok % 4 === 0 && V.ok >= 8) V.good = n.vk; if (V.ok === 60) { V.wait = 30000; V.miss = 0; } const back = V.cut && room > n.vk * 1.3; if (V.ok >= (back ? 8 : V.hold) && V.ok % 4 === 0) { V.at = now - 10000; n.vk *= back ? 1.6 : 1.15; /* (it is there again: no need to creep) */ if (n.vk >= full) { n.vk = 0; V.st = 'ok'; V.hold = 15; } } }
}
// Where this line began to lose (n.top, kbit/s; for this path only): below it the line is clean, so the way up ends there and not at the full rate. Without it the full stream, and the losses with it, came back every half a minute;
// and the browser's "there is room" is no answer here: its estimate does not see a line that simply drops what is too much. A loss out of the blue may as well be the radio: a look above it after ten seconds, in big steps. A loss right after a step up (sure) is the line's edge:
// the next look after half a minute, then every minute, with ever smaller steps. A step that held for eight seconds is followed by a bigger one, so a line that has become wide is found out within a minute.
function topSet(n, k, floor, now, sure) { const M = (n.tm ||= { gap: 15000 }); topFell(n, M, k, sure); n.top = Math.max(floor, k); if (sure) M.gap = Math.min(M.gap * 2, 60000); M.next = now + (sure ? M.gap : 10000); M.step = sure ? Math.max(1.05, 1 + ((M.step || 1.3) - 1) / 2) : 1.3; M.old = 0; M.dn = null; }
// A line that fell far below what it has carried in this call (a dip) is asked soon again, and once it carries more than in the dip, the way back is two or three big steps and not seven small ones. The first big one that does not hold: then this is how the line is now.
function topFell(n, M, k, sure) { if (!(M.best > 0)) return; if (sure && M.big) { M.best = M.big = 0; M.step = 1.3; } else if (k < M.best * 0.5 && !M.dip) { M.dip = true; M.gap = 15000; } if (!M.best) M.dip = false; }
function topHeld(n, M) { if (M.dip && n.top < M.best * 0.8) return (M.big = Math.min(Math.max(M.best / n.top, 1.3), 2.5)); M.dip = false; M.big = 0; M.best = n.top; return Math.min(Math.min(M.step, 1.5) + 0.15, 1.5); }
function topTick(n, now, kbps, capK, floor) {
  const M = n.tm; if (!n.top || !M) return;
  if (M.dn) { if (now - M.at > 8000) { if (n.loss >= M.dn.l * 0.6) { n.top = M.dn.k; M.dnWait = 600000; } M.dn = null; } return; } // (a little is lost all the time just above what the line carries: a few per cent less tell whether that is so)
  M.lo = !M.old && n.loss >= 0.012 && n.loss < 0.03 && kbps > n.top * 0.9 ? (M.lo || 0) + 1 : 0; if (M.lo >= 8 && !(now - (M.dnAt ?? -1e9) < (M.dnWait || 0))) { M.dn = { k: n.top, l: n.loss }; M.at = M.dnAt = now; M.lo = M.dnWait = 0; n.top = Math.max(floor, n.top * (0.97 - n.loss)); return; }
  if (M.old) { if (n.lossNow >= Math.max(0.03, M.l0 + 0.02) && ++M.bad >= 2) { topSet(n, M.old, floor, now, true); n.ls.bad = 0; } else if (now - M.at > 8000) { if (n.loss > M.l0 + 0.012) return topSet(n, M.old, floor, now, true); M.old = 0; M.next = now + 2000; M.gap = 15000; M.step = topHeld(n, M); } }
  else if (now >= M.next && n.top > capK) { n.top = n.top > capK * 1.5 ? 0 : n.top * M.step; M.next = now + M.gap; } // (more than we send without the engine's extra bits: only those are held back by it)
  else if (now >= M.next && n.ls?.st === 'ok' && !n.ls.bad && n.loss < 0.03 && n.rtt < n.low + 80 && kbps > n.top * 0.75) { Object.assign(M, { old: n.top, at: now, bad: 0, l0: n.loss }); n.top *= M.step; }
}
// Packets get lost: is it our own stream that is too much for the line? Half the bits for a few seconds tell. If the losses go, the line keeps the lower rate and gets more little by little; if they stay, it is the radio's fault and the size has to help (below).
function lossTick(n, kbps, floor, capK, now, own = true) {
  const L = (n.ls ||= { st: 'ok', bad: 0, ok: 0, hold: 8, at: 0, l0: 0, till: 0 }); if (kbps != null) n.kbA = n.kbA ? n.kbA * 0.6 + kbps * 0.4 : kbps; const set = (st) => { L.st = st; L.at = now; L.bad = L.ok = 0; }, give = () => { n.rateK = 0; L.hold = 8; L.till = now + (L.wait ||= 60000); L.wait = Math.min(L.wait * 2, 600000); n.top = 0; n.tm = null; set('ok'); }; topTick(n, now, kbps, capK, floor);
  if (L.st === 'ok') { L.can = own && now > L.till && n.kbA > floor * 1.3; L.bad = !L.can || n.loss < 0.03 ? 0 : L.bad + (n.lossNow >= 0.03 ? 1 : 0); if (L.bad === 1 && n.lossNow >= 0.03) { L.k = Math.min(kbps ?? n.kbA, capK); L.s = L.c = 0; } if (L.bad) { L.s += (kbps ?? n.kbA) * (1 - n.lossNow); L.c++; } if (L.bad >= (n.top ? 3 : 4) && n.loss >= 0.04) { if (n.top && L.k > n.top * 0.7) { topSet(n, Math.min(L.k, n.top) * (1 - n.loss) * 0.95, floor, now); n.rateK = Math.max(floor, n.top * 0.85); set('held'); return true; } /* (this line is known: no need to try with half) */ L.l0 = n.loss; n.rateK = Math.max(floor, Math.min(n.kbA, capK) * 0.5); set('cut'); return true; } }
  else if (L.st === 'cut') { if (now - L.at > 6000) { if (n.loss < L.l0 * 0.5) { L.wait = 60000; topSet(n, (L.s / L.c || n.kbA * (1 - L.l0)) * 0.95 /* (what did arrive while it was lossy) */, floor, now); n.rateK = Math.max(n.rateK, n.top * 0.8); set('held'); } else give(); } }
  else if (n.loss >= 0.03 && (n.lossNow >= 0.03 || L.bad > 0)) { if (n.lossNow >= 0.03 && ++L.bad >= 3) { if (n.rateK <= floor) { give(); return false; } const rose = L.ok >= L.hold; /* (only then it is the line's edge. Losing on without any rise: the line is still falling, and may come back as fast) */ L.hold = rose ? Math.min(L.hold * 2, 90) : Math.max(8, L.hold / 2); topSet(n, Math.min(kbps ?? n.rateK, n.rateK, n.top || Infinity) * (1 - n.loss) * 0.95, floor, now, rose); n.rateK = Math.max(floor, Math.min(n.rateK, n.top) * 0.85); set('held'); return true; } }
  else { L.bad = 0; if (n.loss < 0.035 && ++L.ok >= L.hold && L.ok % 3 === 0) { n.rateK *= 1.12; if (n.rateK >= Math.min(capK, n.top || Infinity)) { n.rateK = 0; L.hold = 8; set('ok'); } } }
  return false;
}
// How coarse is the picture? The encoder says so itself: its quantiser (QP, 0-51 in H.264 and H.265; 6 steps up = twice as coarse). Measured on drawn scenes at 1080p: a calm face stops gaining at ~2 Mbit/s,
// leaves and text still gain at 8, yet both look clean at the same QP of about 24. So a table of bitrates is right for one scene only, and the QP corrects it. Browsers and codecs that do not report it keep the table.
// MOST2: direct calls. No limit in practice, only a stop for nonsense: what ends the climb is the picture (clean: QP 26 and finer, nobody sees more), the line, the device. Twelve megabits were the end here and then twenty, and a phone in a moving scene stood at it, coarse, on a line with twice the room. One jump still goes no further than FIRST in engine.js; beyond it step by step, each one measured.
const MOST2 = 50e6, QP = { fine: 26, coarse: 30 }, now0 = () => performance.now(), moreBits = (base, k, most = 12e6) => Math.min(base * k, Math.max(base * 1.5, most)); // (the outer limit. The engine gets there only step by step, and only as long as every step makes the picture measurably cleaner)
function qpRead(n, out, codec, least = 5) { // (least: so many pictures make a verdict; a screen may have one a second)
  const f = out.framesEncoded, s = out.qpSum, ok = E.codecOf(codec) !== '-', same = ok && n.qc === codec && n.qf != null && f >= n.qf && n.qh === out.frameHeight, d = f - n.qf; if (!same) n.qp = null;
  n.q = same && d >= least && s > n.qs ? E.scale(codec, (s - n.qs) / d) : null; n.qc = codec; if (n.q != null) n.qp = n.qp == null ? n.q : n.qp * 0.7 + n.q * 0.3; n.qf = f; n.qs = s; n.qh = out.frameHeight;
}
// What the engine (engine.js) is told about the picture that goes to one person. More bits, a bigger size on the same bits, one experiment at a time for all lines of this page: that is decided there.
function streamOf(p, n, { warm, kbps, line, avail, plan, rx, fps, ref, cpu }) {
  const calm = !p.hint?.hot && E.care.steady() /* (a smaller size, and it has been running smoothly for half a minute: the device keeps up, so this size may have more bits. They go first when it gets hot again, see cool) */, heat = !calm && ((!!n.ht && n.ht.st !== 'ok') || plan.heat || !!p.hint?.hot), torn = p.hint?.vg >= 5 && now0() - p.hint.at < 25000 /* (their browser has to make up a part of our voice: no more bits for the picture now) */, loss = n.loss >= (n.own ? 0.02 : 0.15), film = filmFace(p);
  return { key: p.id, run: `${n.t0}/${n.pid}`, mem: `${E.codecOf(p.codec)}/${Math.round(plan.h)}`, src: p.vSender?.track?.id, h: plan.h, kbps: kbps ?? 0, max: line, base: capFor(p, 1) / 1000, cap: Math.max(line, moreBits(capFor(p, 1), plan.heat ? 1.5 : 30 /* (hot a moment ago: it has to cool down) */, MOST2) / 1000), avail: n.top ? Math.min(avail ?? Infinity, n.top) : avail, need: needFor(plan.h, p.codec || ''), q: n.q, qp: n.qp, fps, ref, cpu, still: now0() < (n.still || 0), lost: n.loss, own: n.own, held: !!n.rateK || !!n.vk || !!n.ask?.on || !!n.tm?.old || n.loss >= 0.03, small: p.hint?.h > 0 && p.hint.h <= 360, magn: !IS_MOBILE && p.hint?.h >= plan.h * 1.2 && plan.h >= 1000 /* (a phone that sends stays cool) */,
    hard: warm || n.paused || S.sharing || film || !/^(max|ultra)$/.test(S.quality), worn: (plan.low && !(plan.heat && calm)) || heat, low: plan.low && !plan.heat && !heat && !(avail > line * 1.3) /* (small only until it has climbed back: the line is wide again, and nobody has to give anything) */, big: plan.top, heat, loss: n.loss >= 0.03, rx: !!rx, torn, hurt: !!rx || loss || torn || n.rtt > n.low + 100, full: n.rtt > n.low + 100, quiet: n.loss < 0.005 && n.rtt < n.low + 40, short: avail != null && avail < line * 0.97 && kbps > avail * 0.7, begin: warm && !n.paused && !S.sharing && !film && /^(max|ultra)$/.test(S.quality) };
}
const freshNet = (now, h = Infinity) => ({ h, cpuH: Infinity, lossH: Infinity, bad: 0, good: 0, soft: 0, cpu: 0, hold: 6, upAt: -1e9, downAt: -1e9, cpuAt: 0, t0: now, loss: 0, rtt: 0, lossN: 0, cleanN: 0, starve: 0, rxBad: 0 });
// The first eight seconds of a call on a line nobody knows. The estimate is still on its way up, so a LOW number says nothing; one that FELL does: from what the call started with (startK) to a part of what this size needs, or a queue in front of it. Two looks in a row (one, if both are there): straight to the size that fits,
// instead of eight seconds of a few big frames that hang. And back at once when the line turns out to be good after all: two looks with room to spare. Returns the step of the ladder.
function startTick(n, now, { est, room, queue, cur, floor, first, want, fit }) {
  const N = (n.st0 ||= { max: first, low: 0, up: 0 }); if (est == null || now < (n.still || 0) || now - n.t0 < 900) return cur; N.max = Math.max(N.max, est);
  const fell = est < N.max * 0.7, low = est < want * 0.45 && (fell || queue); N.low = low ? N.low + 1 : 0; if (N.low >= 2 || (low && fell && queue)) { N.low = N.up = 0; return Math.max(cur, fit(room, 0.85)); /* (the encoder's own number falls too far at first; the estimate of the line is close) */ }
  const up = cur > floor && !queue ? fit(room, 1.3) : cur; N.up = up < cur ? N.up + 1 : 0; if (N.up >= 2) { N.up = 0; return up; } return cur;
}
// The H.265 chip of some computers takes thirty pictures a second and gives one (a real call, 2026-12-28: a Mac with Yandex Browser, 80 s and then four minutes; H.264 on the same Mac was fine). Only what WE send changes: the browser may choose among the negotiated codecs by itself, so nothing is negotiated and their picture is not touched.
const hevcBad = () => Date.now() - (+localStorage.getItem('gc-hevcout') || 0) < 6048e5;
function encTick(p, n, out, msrc, pair, codec, now) {
  const f = out.framesEncoded, d = n.encF != null && f >= n.encF && now > n.encT ? ((f - n.encF) * 1000) / (now - n.encT) : null, pl = netPlan(p), src = Math.min(msrc?.framesPerSecond || 0, pl.fps), room = (pair?.availableOutgoingBitrate || 0) / 1000, v = S.rawVideo; n.encF = f; n.encT = now;
  const ok = d != null && src >= 10 && !IS_MOBILE && !document.hidden && !S.sharing && !n.paused && !(now - n.resumedAt < 5000) && now - n.t0 > 6000 && !p.away && !p.hint?.aw && !camHeld() && !v?.muted && v?.readyState !== 'ended' && now - (p.rxAt ?? 0) < 1500 && p.pc.signalingState === 'stable' && !(now - p.kickAt < 5000) && out.qualityLimitationReason !== 'bandwidth' && n.loss < 0.1 && room > Math.max(300, needFor(pl.h, codec)), hevc = /H265/i.test(codec);
  n.encN = !ok ? Math.max(0, (n.encN || 0) - 2) : d < src * 0.2 ? (n.encN || 0) + 1 : 0;
  if (n.encTry && ok && !hevc) { n.encOk = d >= src * 0.5 ? (n.encOk || 0) + 1 : 0; if (n.encOk >= 5) { n.encTry = 0; try { localStorage.setItem('gc-hevcout', String(Date.now())); } catch {} } } // (it was the chip: remembered for a week, for what we send)
  if (n.encN < 8 || n.encSaid === codec + p.outH264) return; n.encSaid = codec + p.outH264; n.encN = 0; const go = hevc && p.outH264 == null;
  logRow(`#${[...peers.keys()].indexOf(p.id) + 1} encoder gives ${Math.round(d)} of ${Math.round(src)} frames, ${codec.slice(6)} ${out.encoderImplementation || '-'}, may spend ${Math.round((out.targetBitrate || 0) / 1000)}${go ? ': H.264 instead' : ''}`);
  if (go) { p.outH264 = true; n.encTry = 1; n.still = Math.max(n.still || 0, now + 4000); applyPeerQuality(p); }
}
async function adaptTick() {
  if ((S.netBusy && performance.now() - S.netBusyAt < 6000) || S.sfuMode || !S.live) return; S.netBusy = true; S.netBusyAt = performance.now(); /* (a browser that never answers must not stop the ladder for the rest of the call) */ const list = [];
  try {
    for (const p of [...peers.values()]) {
      const cam = !!p.vSender?.track && !(S.sharing && !p.dual), scr = S.sharing && p.dual && !!p.shSender?.track; // an older page's camera line carries the screen: that is never planned or paused (as before)
      if (p.pc && pcUp(p.pc) && !(cam || scr)) voiceTick(p); else if (p.vc) { const l = p.vc.l; p.vc = null; if (l || p.wideV === 1) applyPeerQuality(p); } if (!p.pc || !(cam || scr) || !pcUp(p.pc)) { const n = p.net; if (n) { n.bad = n.good = n.soft = n.starve = 0; if (n.ask) n.ask.on = 0; if (n.paused) { n.paused = false; applyPeerQuality(p); } } continue; }
      let rep; try { rep = await statsOf(p); } catch { continue; }
      if (scr) { const s = shareTick(p, rep); if (s) list.push(s); } if (!cam) { if (voiceRoom(p, rep, (wayOf(rep)?.availableOutgoingBitrate || 0) / 1000, performance.now())) applyPeerQuality(p); continue; } // the screen has its own plan, checked first: its verdict looks at what the face line is doing
      const { out, pair, msrc, rin, codecs } = senderStats(rep, p.vSender);
      const now = performance.now(); if (!out && p.net?.paused && now - p.net.pausedAt > p.net.pauseHold) { p.net.paused = false; p.net.resumedAt = now; applyPeerQuality(p); } // a browser that reports nothing about a switched-off encoding must not leave the camera paused for good
      if (!out || !peers.has(p.id)) continue;
      const n = (p.net ||= freshNet(now)); voiceRoom(p, rep, (pair?.availableOutgoingBitrate || 0) / 1000, now, false, peers.size === 1 && !S.sharing && !n.paused && !(n.h < Infinity) && n.loss < 0.03 ? lineFor(p) / 1000 : 0); // (what it changes goes out with the plan below)
      n.src = Math.min(msrc?.width || 0, msrc?.height || 0) || trackShort(p) || n.src || 1080;
      const kbps = n.bytes != null && now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : null; const again = n.reB != null && now > n.t ? ((out.retransmittedBytesSent - n.reB) * 8) / (now - n.t) : 0; n.reB = out.retransmittedBytesSent; n.bytes = out.bytesSent; n.t = now;
      p.lgOut = { h: Math.min(out.frameWidth, out.frameHeight), fps: out.framesPerSecond, kbps, max: lineFor(p) / 1000, est: (pair?.availableOutgoingBitrate || 0) / 1000, why: out.qualityLimitationReason, again: again > 0 ? again : 0 }; if (p.lgOut.est > 0 && !n.paused) { (p.upE ||= []).push([now, p.lgOut.est, now - n.t0 > 8000]); if (p.upE.length > 6) p.upE.shift(); } // (for the log, and for the first picture of a screen)
      if (now - (p.rxAt ?? now) > 1500) n.still = Math.max(n.still || 0, now + 4000); // (nothing at all arrives from there: the way is cut, that is no narrow line; the numbers of a dead way are no verdict)
      if (S.rawVideo?.muted || S.rawVideo?.readyState === 'ended' || camHeld() || (document.visibilityState === 'hidden' && (IS_IOS || Fx.running()))) { n.still = now + 3000; n.deaf = now + 10000; } /* (deaf: the other side counts the pause as a picture that stands, and says so for some seconds more) */ // an iPhone that was put away for a moment (or a call that came in) gives no frames. That says nothing about the line, but the picture came back smaller and coarser, for a minute
      if (out.framesPerSecond <= 2 && kbps != null && kbps < 20 && !n.paused && !(pair?.availableOutgoingBitrate < 150000) /* (a line of next to nothing looks the same: there the picture has to give way to the voice) */) { // the black page a browser sends while the camera gives nothing: one frame a second, a thousand bits. No device is that hot and no line that narrow; it lasted twenty seconds, was taken for heat, and the picture stayed coarse for a minute afterwards
        n.still = Math.max(n.still || 0, now + 2500); n.deaf = Math.max(n.deaf || 0, now + 10000); if (!n.blank) { n.blank = now; const v = S.rawVideo; logRow(`camera silent: ${S.videoTrack ? 'on' : 'switched off'}, ${v ? v.readyState + (v.muted ? ' muted' : '') + (v.enabled ? '' : ' disabled') : 'no track'}${document.hidden ? ', hidden' : ''}`); }
      } else if (n.blank && out.framesPerSecond > 5) { logRow(`camera back after ${Math.round((now - n.blank) / 1000)} s`); n.blank = 0; }
      const codec = codecs[out.codecId] || p.codec || '', warm = now - n.t0 < 8000 || now < (n.still || 0); if (p.codec && codec && codec !== p.codec) logRow(`#${[...peers.keys()].indexOf(p.id) + 1} sends ${codec.slice(6)} now, ${p.codec.slice(6)} before`); p.codec = codec; qpRead(n, out, codec); encTick(p, n, out, msrc, pair, codec, now); // the first seconds of a call the estimate is still ramping up: no verdicts yet
      // ---- Loss mode. The bitrate estimate tolerates loss (it still allows ~1.7 Mbit/s at 10 %), and H.264/HEVC have no forward error correction: every lost packet stalls the picture for a round trip.
      // A smaller picture is fewer packets per frame, so more frames arrive whole. Only where repairs come late (long round trip): on a short one retransmission copes and the picture stays big.
      const fl = typeof rin?.fractionLost === 'number' ? Math.min(1, Math.max(0, rin.fractionLost)) : null, rtt = (rin?.roundTripTime || pair?.currentRoundTripTime || 0) * 1000;
      if (fl != null) n.loss = n.loss * 0.7 + fl * 0.3; n.lossNow = fl ?? 0; if (rtt > 0) n.rtt = n.rtt ? n.rtt * 0.7 + rtt * 0.3 : rtt; n.rttNow = rtt; if (now - n.t0 > 8000 && !n.paused) roundTick(p, n.lossNow, n.rtt, now, n.ls?.st === 'cut' || !!n.ls?.can && n.ls.bad > 0); if (peers.get(p.id) !== p) continue; /* (this very moment it moved to another connection) */ if (pair && pair.id !== n.pid) { n.pid = pair.id; /* (no way at all for a moment is not another one) */ n.low = 1e9; n.top = 0; n.tm = null; } if (rtt > 0) n.low = Math.min(n.low + 1, rtt); // (the best round trip on this path: what is above it is a queue)
      // Whose fault is a loss? Seen on a real call to another country: 5-17 % lost for some seconds, no queue, the line good for 7 Mbit/s, and the other side saw no stutter: its browser had repaired everything. Yet the picture went to 540, then to 360 lines and stayed there.
      // So a loss counts only when something says that it hurts: the viewer (who tells us), a queue, or an estimate of the line that has come down to what we send. A page that cannot tell (an old one) and a really long way (200 ms: a repair comes too late) are treated carefully, as before.
      const tells = p.v >= 3, hint = p.hint && now - p.hint.at < 7000 ? p.hint : null, rx = !hint || now < (n.deaf || 0) || (hint.q && out.framesPerSecond != null && hint.f >= out.framesPerSecond * 0.7) ? 0 : hint.lv, room = pair?.availableOutgoingBitrate / 1000 || 0;
      n.own = !tells || !!rx || n.rtt > n.low + 100 || (room > 0 && kbps > 0 && room < kbps * 1.15); n.wide = room > 2500; if (!warm && !n.paused) voiceGive(n, p.hint && now - p.hint.at < 25000 ? p.hint.vg || 0 : 0, now, kbps || 0, capFor(p) / 1000, p.hint?.at, room);
      const cut = !warm && !n.paused && lossTick(n, kbps, needFor(360, codec) * 1.6, capFor(p) / 1000, now, n.own); if (cut) { if (now - n.upAt < 25000) { n.fell = now; if (n.ask) askFell(n.ask, now); } const hs = ladderFor(p).hs, i = hs.findIndex((h) => needFor(h, codec) * 1.2 <= n.rateK), h = hs[i < 0 ? hs.length - 1 : i]; if (h < Math.min(n.h, hs[0])) { n.h = h; n.downAt = now; n.good = n.bad = n.soft = 0; n.est = null; } }
      const testing = !!n.ls && (n.ls.st !== 'ok' || n.ls.can); /* (fewer bits are tried first) */ if (testing) n.lossN = 0; if (!testing && !warm && !window.__noLoss && n.loss >= 0.05 && n.rtt >= 120 && !(tells && !rx && n.lossH < Infinity) /* (small already, and nobody sees a stop: from here the way leads up) */ && (!tells || rx || (n.low >= 180 && !(now - (n.lossUp ?? -1e9) < 120000)) /* (a really long way: at the first losses carefully; but where the viewer has just been fine with them, only their word counts) */)) { n.cleanN = n.fineN = 0; const cap = n.loss >= 0.08 && n.rtt >= 200 && n.low >= 160 /* (a queue is no long way) */ ? 360 : 540; if (++n.lossN >= 4 && cap < n.lossH) { if (cap < netPlan(p).h) weakToast(now); n.lossH = cap; n.lossWait = now - (n.lossUp ?? -1e9) < (n.low >= 180 ? 60000 : 30000) ? Math.min((n.lossWait || 8) * (n.low >= 180 ? 4 : 2), n.low >= 180 ? 120 : 64) /* (it did hurt again, and over a long way every try costs them seconds) */ : 8; } }
      else { if (n.loss < 0.02) { n.lossN = 0; n.cleanN++; } n.fineN = rx ? 0 : (n.fineN || 0) + 1; /* (losses go on, but nobody sees them: that is good enough as well. Waiting for a clean line kept the picture at 360 for minutes) */ n.midN = n.loss < 0.045 ? (n.midN || 0) + 1 : 0; if (n.lossH < Infinity && (n.cleanN >= 10 || n.midN >= (n.rtt < 100 ? 10 : 30) || (tells && n.fineN >= (n.low < 180 ? n.lossWait : Math.max(n.lossWait, 12)) /* (over 310 ms too. Seen from both ends of a real call: 4 to 16 % lost for a minute and not one stop over there, also at 1080 lines, and the picture was kept at 360) */))) { n.h = Math.min(n.h, n.lossH); n.lossH = Infinity; n.lossUp = now; n.lossN = n.good = 0; } } // clean again: the ordinary ladder takes over from this size and climbs as the estimate allows
      const plan = netPlan(p), hs = plan.hs, last = hs.length - 1, idx = (h) => { const i = hs.findIndex((x) => x <= h); return i < 0 ? last : i; };
      const floor = idx(Math.min(n.cpuH, n.lossH)), cur = Math.max(idx(n.h), floor), capK = capFor(p) / 1000; let next = cur;
      const why = out.qualityLimitationReason || 'none', fps = out.framesPerSecond ?? null, refFps = Math.min(msrc?.framesPerSecond || p.vSender.track.getSettings?.().frameRate || 30, plan.fps); // what the camera (or effects canvas) really delivers, not what was asked for
      // What the encoder may spend on video. Shrinking trusts the encoder target; climbing also trusts the transport estimate (hardware encoders cap their target by the CURRENT size, so the target alone could never show room for the next one).
      const avail = pair?.availableOutgoingBitrate > 0 ? Math.max(0, pair.availableOutgoingBitrate / 1000 - plan.audio * (p.red ? 2 : 1) / 800 - (scr ? p.shn?.est || 0 : 0)) * 0.9 : null; // minus the voice with its packet overhead
      const line = lineFor(p) / 1000, est0 = out.targetBitrate > 0 ? out.targetBitrate / 1000 : avail != null ? avail : why === 'bandwidth' && kbps != null ? kbps : null, est = est0 == null ? null : Math.min(est0, line);
      const estUp = est == null ? null : Math.min(capK, n.rateK || Infinity, n.top || Infinity, n.vk || Infinity, Math.max(est, avail ?? 0));
      // What the other side says it sees (see rxHealth). A report older than a few seconds says nothing; few frames over there that are simply all we send (a camera in the dark) are no fault of the link.
      if (hint && hint.at !== n.rxSeen) { n.rxSeen = hint.at; n.rxBad = rx === 2 && !warm ? n.rxBad + 1 : 0; /* (everybody stutters while a call starts) */ }
      if (rx) n.good = 0; // no climbing while the viewer sees stutter
      // A calm scene is clean at the big size on far fewer bits than NEED says (that table is for a busy one), and sharper than any smaller picture on the same bits: while the QP is good and the frames come, the size stays. (Not while a queue stands in front of the line, and not for a minute after a climb that fell: on a line that comes and goes the small picture is the smooth one. Not while presenting: there the face has to give way, or the screen never gets its turn.) (A phone counts against the camera's own rate: a hot one must still get its smaller picture.)
      const flows = fps != null && fps >= (IS_MOBILE ? E.care.goal(Math.min(p.vSender.track.getSettings?.().frameRate || 30, plan.fps)) : refFps) * 0.85, clean = (q, k) => flows && !rx && !S.sharing && rtt < n.low + 100 && now - (n.fell ?? -1e9) > 60000 && n.loss < 0.02 && n.qp != null && Math.max(n.qp, n.q ?? 0) <= q && est >= needFor(hs[k], codec) * 0.4;
      // a size fits when the budget covers its need, or (for presets whose own ceiling is below that) when the budget has reached the ceiling
      const fit = (budget, margin) => { let i = floor; while (i < last && Math.min(needFor(hs[i], codec) * margin, capK * 0.9) > budget) i++; return n.qp == null || rx || S.sharing || n.loss >= 0.02 || rtt > n.low + 100 || !flows || now - (n.fell ?? -1e9) < 60000 ? i : E.pick(p.id, { hs, floor, table: i, budget: budget / margin, need: (h) => needFor(h, codec) }); }; // (the table is for a busy scene; what the engine has learnt about this one may keep a bigger picture)
      const starving = why === 'bandwidth' || (fps != null && fps < refFps * 0.6);
      if (n.paused) { // only the voice is on the wire, so the estimate cannot grow by itself: besides a clearly healthy estimate, simply try again after 20 s (40, then 60 s when a try fails; switching the camera off and on tries at once)
        n.okN = avail != null && avail >= 250 ? (n.okN || 0) + 1 : 0; n.bad = n.good = n.soft = 0;
        if ((n.okN >= 8 || now - n.pausedAt > n.pauseHold) && !(S.sharing && p.dual && p.shn?.lvl >= 3)) { n.paused = false; n.resumedAt = now; n.starve = 0; n.est = null; }
      }
      else if (warm) { next = startTick(n, now, { est, room: estUp, queue: rtt > n.low + 100, cur, floor, first: Math.min(p.startK || 0, capK), want: Math.min(needFor(hs[cur], codec), capK * 0.9), fit: (b, m) => Math.min(fit(b, m), Math.max(cur, idx(270))) }); n.est = est; n.bad = n.good = n.soft = 0; }
      else if (est != null) {
        const budget = Math.max(est, n.est ?? est), before = n.est ?? 0; n.est = est; if (peers.size === 1 && !S.sharing) lineSay(n.h < Infinity ? est : Infinity); /* (little only because little is asked for says nothing) */ // two samples in a row must agree before we shrink the picture
        const down = fit(budget, 1), up = fit(estUp, 1.15);
        // The transport estimate cannot grow past ~1.5x of what is really sent. So when the encoder is satisfied (uses clearly less than it may) the numbers say nothing about the link:
        // the picture is as good as this size gets, and the only way to learn whether a bigger one fits is to try it (a failed try doubles the wait before the next one).
        const idle = kbps != null && kbps < est * 0.7;
        if (cur < last && hs[cur] > 400 && est < Math.min(needFor(hs[cur], codec), capK * 0.9) * 0.6 && kbps > est * 1.5 && (rtt > n.low + 100 || est < before * 0.2) && now - n.downAt > 1800 && (now - n.upAt > 6000 || n.sure)) next = Math.max(cur + 1, Math.min(fit(Math.max(est, (avail || 0) / 0.9), 0.85), idx(270))); // the line has just become much narrower and a queue stands in front of it (or the allowance fell to a fifth within a second, and the report about the queue is still on its way): every more second at this size is a second of standing picture (the encoder's first number after such a fall is far too low, the estimate of the line is close, so that one picks the size; 270 lines at least, the next looks may go further. Not from 360 lines, they ride out a short dip, and not right after a climb that was only tried: its key frame alone makes a queue on a narrow line)
        else if (down > cur && (clean(QP.coarse, cur) || (E.gives(p.id) && flows && n.qp < QP.coarse) /* (it gives a part of its bits to somebody else, and is clean without them) */)) { n.bad = n.good = n.soft = 0; }
        else if (down > cur && now - n.upAt < 8000 && n.upEst > 0 && est >= n.upEst * (1 + (now - n.upAt) * 0.00004) && est >= Math.min(needFor(hs[cur], codec), capK) * 0.75 && !rx && n.loss < 0.02 && rtt < n.low + 100) { n.bad = n.good = n.soft = 0; } // (just climbed, and the estimate keeps growing: a line that comes back. In a second or two it carries this size; going back meant a wait of 24 s)
        else if (down > cur && starving) { n.good = n.soft = 0; if (++n.bad >= 2) next = down; } // frames are being dropped: act now
        else if (!idle && fit(budget, 0.6) > cur) { n.bad = n.good = 0; if (++n.soft >= 5) next = down; } // still fluid, but the encoder spends all it may and that is far too little for this size (blocky): act after a few seconds
        else if (up < cur || (cur > floor && ((idle && !starving) || clean(QP.fine, cur - 1)))) { n.bad = n.soft = 0; if (++n.good >= (up === cur && !idle ? 10 : n.loss < 0.01 ? 4 : 6) && now - n.downAt >= n.hold * 1000) next = up >= cur ? cur - 1 : estUp >= needFor(hs[up], codec) * 2 ? up : Math.max(up, cur - 2); } // proven headroom: straight back or two steps; a try: one step.
        // 'hold' = seconds to wait after a try that failed: a climb that holds is no reason to wait longer for the next one, and on a link without loss the next look comes sooner (back to the full picture in ~20 s instead of a minute)
        else { n.bad = n.good = n.soft = 0; }
        // Below the smallest picture there is only "no picture". When even that one gets next to nothing, a few broken frames a second help nobody and take bits from the voice:
        // pause the camera (the other side is told and shows it), keep the sound, come back by ourselves.
        if (est < 70 && cur === last && next === cur && now - (n.resumedAt || -1e9) > 3000) { if (++n.starve >= 5) { n.paused = true; n.pauseHold = now - (n.resumedAt || -1e9) < 20000 ? Math.min((n.pauseHold || 8000) * 2, 30000) : 8000; n.pausedAt = now; n.okN = n.starve = 0; if (now - (S.pauseAt || -1e9) > 60000) { S.pauseAt = now; toast(t('netPause'), 5000); } } } else n.starve = 0;
      } else if (cur > floor && why === 'none') { n.bad = n.soft = 0; if (++n.good >= 10 && now - n.downAt >= n.hold * 1000) next = cur - 1; } // no estimate in this browser: probe upwards one step at a time
      else { n.bad = n.good = n.soft = 0; }
      // The viewer reports a bad picture three times in a row (6 to 7 s: one short stop is told twice) although our numbers look fine (frames arrive too late, or their device cannot decode this size): one size smaller, then look again. Not below 360p: nothing left to win there.
      if (!warm && !n.paused && n.rxBad >= 3 && next === cur && cur < last && hs[cur + 1] >= 350 && now - (n.rxAt || -1e9) > 10000) { next = cur + 1; n.rxAt = now; n.rxBad = 0; if (n.ask) { n.ask.no = Infinity; n.ask.gap = 15000; askLater(n.ask, now); } } // (our line said "fine" all the time: asking it again proves nothing, the slow climb has to do it)
      // the processor cannot encode this size at full frame rate: one rung smaller, and try again in a couple of minutes
      let byCpu = false, asked = false; if (!warm && !n.paused && !S.sharing && next >= cur) { const i = askTick(n, { now, avail: n.top && avail != null ? Math.min(avail, n.top) : avail /* (where it is known that this line loses, the browser's word does not count for the size either) */, hs, floor, cur, clean: next === cur && !n.vk && ![...peers.values()].some((x) => x !== p && x.net?.ask?.on) && why !== 'cpu' && !rx && n.loss < 0.06 && !(fl >= (n.own ? 0.01 : 0.05)) && rtt < n.low + 80 && now - n.downAt > 2000, need: (i) => Math.min(needFor(hs[i], codec) * (i === cur - 1 ? 0.8 : 1.15), capK * 0.9) /* (one step up is tried on a tight answer too: a size that turns out too big goes back and is not tried again soon) */ }); if (i >= 0 && i < cur) { next = i; asked = true; } }
      (list.dev ||= []).push(careOf(p, n, { now, warm, fps, why, est, plan, codec, link: next !== cur, msrc, out })); // the processor or the chip cannot make this size at the full frame rate: careTick, below
      if (IS_MOBILE && next < cur && next > 0 && hs[next] === 900 && n.cpuH > 900) next = 0; // (that step is there for a hot phone: a link that has recovered goes past it)
      if (next < cur && !E.mayGrow(p.id, hs[cur], hs[next], Math.max(estUp ?? 0, kbps || 0), (h) => needFor(h, codec))) { next = cur; n.good = 0; asked = false; }
      if (next !== cur) {
        if (next > cur) { if (now - n.upAt < 25000) { n.fell = now; n.hold = Math.min(n.hold * (n.asked ? 4 : 2), 96); /* (the careful single steps must not undercut the half minute that the next question waits) */ if (n.ask) askFell(n.ask, now); } n.downAt = now; } else { n.upAt = now; n.upEst = est ?? 0; n.asked = asked; n.sure = (avail ?? 0) >= Math.min(needFor(hs[next], codec) * 1.15, capK * 0.9); } // came straight back down after climbing: wait longer before the next climb
        n.h = next === 0 ? Infinity : hs[next]; n.bad = n.good = n.soft = 0; n.est = null;
        if (next > cur && !byCpu) weakToast(now);
      } else if (n.hold > 6 && ((cur === floor && !S.sharing) || (now - n.upAt > 30000 && (cur === floor || n.upAt > n.downAt)))) n.hold = 6; // a climb that held (or the full picture): back to the normal pace
      list.push(streamOf(p, n, { warm, kbps, line: lineFor(p) / 1000, avail, plan: netPlan(p), rx, fps, ref: E.care.goal(Math.min(p.vSender.track.getSettings?.().frameRate || 30, plan.fps)), cpu: why === 'cpu' }));
    }
    try { careTick(list.dev); } catch (e) { if (!S.careErr) { S.careErr = 1; console.warn('device', e); logRow('device: ' + e.message); } }
    try { E.step(list); } catch (e) { if (!S.engErr) { S.engErr = 1; console.warn('engine', e); logRow('engine: ' + e.message); } } // (the last plan stays)
    for (const p of peers.values()) { const n = p.shn, k = moreSh(p.id + '/s', n); if (n && k !== (n.k || 1)) { n.k = k; applyPeerQuality(p); } } // (the screen has more bits, or fewer)
    for (const { key: id } of list) { const p = peers.get(id), n = p?.net; if (!n) continue;
      const pl = netPlan(p), key = [Math.round(pl.h), pl.fps, voiceCeil(p, pl.audio), pl.paused ? 1 : 0, Math.round(lineFor(p) / 1000)].join('/'); if (key !== n.key && !(performance.now() < p.setTill)) { n.key = key; applyPeerQuality(p); } // also follows a changed source (camera switch, effects, someone joining), codec or tile size over there
    }
  } finally { S.netBusy = false; }
}

// ---------------- Call lifecycle ----------------
// The lobby stays on screen until the server lets us in: a password or the host's approval are asked for in the lobby's own column, never over a live call.
async function joinCall() {
  ncStop(); if (keepP) { /* (the key of a room of one's own is just being fetched) */ const at = S.room; await Promise.race([keepP, sleep(2000)]); if (S.live) return; /* (a second tap) */ if (S.room !== at) { clearTimeout(S.busyT); $('#joinBtn').classList.remove('busy'); return; } }
  ensureAudioCtx(); S.live = true; S.entered = false; S.leaving = false; S.movedTo = null; S.newId = false; S.beatAt = 0; clearTimeout(S.wakeT); S.wakeT = 0; S.sfuMode = false; S.gbk = null; S.noAnew = 0; S.camGapAt = -1e9; sfuDown(); S.sfuBad = S.sfuTry = 0; S.pin = null; S.hand = false; S.view = 'grid'; setUnread(0); S.met = new Set(); S.talkMs = S.talkAt = 0; S.fitHint = false;
  chatReset(); S.startedAt = Date.now(); logPush(S.linkLog); S.linkLog = null; armMuteWatch(); { const k = tokGet(S.room); if (k) S.token = k; }
  const me = makeTile('self', S.name, true);
  me.video.srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null; me.video.play().catch(() => {}); me.el.classList.toggle('cam-off', !S.videoTrack);
  if (S.audioTrack) me.stopLevel = makeLevel(new MediaStream([S.audioTrack]), (l) => speakLevel(me, l, S.micOn), () => S.ownLevel);
  me.el.classList.toggle('mic-off', !(S.micOn && S.audioTrack));
  updateControls(); layout();
  $('#bShare').hidden = IS_MOBILE || !navigator.mediaDevices?.getDisplayMedia; $('#mRec').hidden = !window.MediaRecorder; 
  // The TURN credentials request (started in the lobby) must never hold up the call. The socket opens in parallel; the first 'joined' waits for the credentials at most 1.5 s,
  // after that the call starts with STUN only and live connections get the relay when it arrives (upgradeIce).
  if (!S.ice.length) S.ice = STUN_ONLY; // (the relay credentials come with the seat token, see iceAfterJoin)
  connectWS(); requestWakeLock(); enumerate().then((d) => { if (S.live) spkLook(d); }).catch(() => {}); for (const [k, tr] of [['cam', S.rawVideo], ['mic', S.rawAudio]]) if (tr?.readyState === 'ended') { Object.assign(LR[k], { want: true, ended: true }); reacquire(k); } // (a device that died before the call began is opened again: the key said "on" and nobody heard a word)
  S.timer = setInterval(() => { if (!S.entered) return; talkClock(); tickShare(); if (document.hidden) return; $('#timer').textContent = fmtTime(Math.floor(together() / 1000)); tickDesk(); }, 1000); // (the clock text and the desk are drawn only while the tab is seen)
  S.statsTimer = setInterval(pollStats, 2000); S.netTimer = setInterval(() => { adaptTick(); rxTick(); groupTick(performance.now()); }, 1000); S.quietTimer = setInterval(quietTick, 250); leak.said = ''; leak.own.length = leak.rest.length = 0; S.leakTimer = IS_MOBILE ? setInterval(leakTick, 200) : setInterval(egTick, 1000); S.soundTimer = setInterval(soundSay, 4000); // same tick: the browser answers both getStats() calls from one snapshot
}
// the server let us in: the preview you were looking at becomes your own small window (one object, one move)
function enterCall() {
  if (!S.live) return; lobbyFace('form');
  if (S.entered) { if ($('#call').hidden) { show('call'); layout(); } return; }
  if (open) closeOverlay(true, true); /* (what was open in the lobby stays there) */ const pvr = $('#preview').getBoundingClientRect(); S.entered = true; S.startedAt = Date.now(); setTimeout(() => S.entered && endArt(), 12000); /* (the picture of the end is fetched while there is time) */ S.backAsk = false; guardOn(); $('#timer').textContent = '00:00';
  clearTimeout(S.busyT); $('#joinBtn').classList.remove('busy'); previewStop?.(); previewStop = null; $('#previewVideo').srcObject = null;
  const own = !!callNames[S.room]; Mv.forget(); if (own) Mv.stood($('#lobbyRoom .med')); show('call'); document.title = `${roomTitle(S.room)} — Glass`; layout(); renderSelf(); updateControls(); wakeUI(); callNews(); darkWatch();
  try { const rs = JSON.parse(sessionStorage.getItem('gc-reshare') || 'null'); sessionStorage.removeItem('gc-reshare'); if (rs && rs.room === S.room && Date.now() - rs.at < 10 * 60e3 && navigator.mediaDevices?.getDisplayMedia) setTimeout(() => S.live && S.room === rs.room && !S.sharing && toast({ icon: 'share', text: t('reshareAsk'), dwell: 25000, actions: [{ label: t('reshare'), primary: true, run: () => { const who = otherPresenter(); if (who) shareAsk(who); else { S.shareOver = false; startShare(); } } }, { label: t('gotIt') }] }), 1800); } catch {} // (a reload during a share: one tap brings it back)
  if (RM.matches) return;
  const flew = own && !Mv.holding() && Mv.carry(personAt()); if (!flew) Mv.forget();
  const pip = pipEl(), passed = S.passed; S.passed = false; if (pip && passed) pip.animate([{ opacity: 0, transform: pip.style.transform + ' scale(.86)' }, { opacity: 1, transform: pip.style.transform + ' scale(1)' }], { ...Mv.spring('soft'), delay: 300, fill: 'backwards' }); // (one tap from home: no big preview was seen, so nothing flies; the small window comes up in its corner)
  else if (pip && pvr.width) { const to = pip.getBoundingClientRect(), sx = pvr.width / to.width, sy = pvr.height / to.height; pip.animate([{ transformOrigin: '0 0', transform: `translate3d(${pvr.left}px,${pvr.top}px,0) scale(${sx},${sy})` }, { transformOrigin: '0 0', transform: pip.style.transform + ' scale(1,1)' }], Mv.spring('soft')); }
  if (!$('#waiting').hidden) (flew ? $('.alone-say') : $('#waiting')).animate([{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], { ...Mv.spring('soft'), delay: 180, fill: 'backwards' });
  $('#dock').animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { ...Mv.spring('soft'), delay: 260, fill: 'backwards' });
  $('#topbar').animate([{ opacity: 0, translate: '0 -8px' }, { opacity: 1, translate: '0 0' }], { ...Mv.spring('soft'), delay: 260, fill: 'backwards' });
}
const personAt = () => { for (const e of [$('#waitArt .wreath-face'), $('.tile.main .v-conn .med')]) if (e?.offsetWidth) return e; return null; }; // the face that stands for the other person now: in the laurel ring while we call, in the medallion while the picture is on its way
const talkClock = () => { const on = S.entered && peers.size > 0, now = Date.now(); if (on && !S.talkAt) S.talkAt = now; else if (!on && S.talkAt) { S.talkMs += now - S.talkAt; S.talkAt = 0; } }; // (only the time with somebody: the ringing and the waiting before it are not a talk)
const callNews = () => { talkClock(); dispatchEvent(new Event('gc-call')); }; // public/calls.js listens: a call was entered or left, somebody came in
async function requestWakeLock() { try { const w = await navigator.wakeLock?.request('screen'); if (!S.live) return void w?.release(); S.wakeLock = w; } catch {} }
document.addEventListener('visibilitychange', () => {
  const vis = document.visibilityState !== 'hidden';
  if (vis && S.live) { requestWakeLock(); wsProbe(); sfuCheck(); adaptLayers(true); } // back from the background: timers were frozen, the socket may be long dead
  if (S.live) fxHidden(!vis);
  if (OWN_VOICE && !vis && S.live) for (const tl of tiles.values()) if (tl.spat) { unrouteSpatial(tl); S.spatHeld = true; } // (iOS stops Web Audio in the background: the voices go on from their own players, recover() puts them back)
  if (vis) onReturn(); else { S.hiddenAt = performance.now(); if (S.live) logRow('page hidden'); }
});

// ---------------- Device lifecycle: the phone locked, another app, a phone call or Siri, headphones, a camera taken away ----------------
// Signalling and the media routes heal elsewhere (wsProbe, heal, sfuCheck). This is what is ours on this device: the sound graphs, the elements that play, the camera and the microphone.
// iOS is the reason: on the way back an AudioContext can stay 'suspended'/'interrupted', elements stay paused, capture comes back muted or ended. Nothing here may throw, all of it is feature-detected,
// and when the browser wants a tap for sound, one quiet prompt asks for it (a touch anywhere does the same).
const fxPrivate = () => Fx.cfg.bg !== 'none' || (Fx.cfg.face !== 'none' && Fx.cfg.face !== 'comic') || Fx.cfg.mask !== 'none'; // effects that hide the room or the face
const camHeld = () => !!(S.fxHeld || S.camSys); // the camera is on but no picture goes out right now: the others see your initial, not a frozen frame
// The canvas pipeline pauses in a hidden tab. A colour filter may fall back to the camera meanwhile; a background or face effect never does (the room would show): the last processed frame stays and the others are told the camera is paused.
function fxHidden(hidden) {
  if (!hidden) { S.fxRaw = false; if (Fx.running() && S.videoTrack) sendVideo(S.videoTrack); if (S.fxHeld) { S.fxHeld = false; broadcastState(); } return; }
  if (!Fx.running() || !S.rawVideo) return;
  if (fxPrivate()) { if (!S.fxHeld) { S.fxHeld = true; S.sfu?.mark('cam', false); broadcastState(); } } else { S.fxRaw = true; sendVideo(S.rawVideo); } // (fxRaw: somebody who comes in meanwhile gets the camera itself too, not the canvas that stands still)
}
function camSysSync() { // the system muted our camera (iOS in the background, another app took it): after a moment say so, at once when it is back
  const m = !!S.rawVideo?.muted; clearTimeout(S.camSysT);
  if (m && !S.camSys) S.camSysT = setTimeout(() => { if (S.rawVideo?.muted && !S.camSys) { S.camSys = true; if (S.live) broadcastState(); } }, 700);
  else if (!m && S.camSys) { S.camSys = false; if (S.live) broadcastState(); }
}
const LR = { cam: { n: 0, t: 0 }, mic: { n: 0, t: 0 } }; // re-acquiring: want (something to fix), ended (the track ended rather than muted), force (its device is gone), n (attempts this time in front), told
const coming = (kind) => !LR[kind].n && !!(LR[kind].busy || LR[kind].t), micShown = () => S.micOn && (!!S.audioTrack || coming('mic')), camShown = () => !!S.videoTrack || coming('cam'); // what the two keys show: "on" also while a device that dropped out is being opened again (the first try)
// An iPhone takes both away together for a call that comes in, Siri or another app, and gives both back by itself. Whoever asks for them again meanwhile makes it worse: WebKit ends the microphones that are there (CoreAudioCaptureSource), and the two requests put each other to silence.
// So there we wait: as long as the system says 'interrupted', and otherwise fifteen seconds (after a touch six). Then both are asked for in one request.
const heldBack = () => navigator.audioSession?.state === 'interrupted', CAP = { cam: 0, mic: 0, now: {} }; // CAP: since when it is silent (ms, 0: it is not); now: the page itself has silenced it, and it is not given back
const capSay = (kind, x) => S.live && logRow(`our ${kind === 'cam' ? 'camera' : 'microphone'} ${x}${document.hidden ? ', page hidden' : ''}${heldBack() ? ', the system is using the sound' : ''}`);
const ripe = (kind, tap) => { const now = performance.now(), since = now - Math.max(CAP[kind] || 0, S.visAt || 0); return CAP.now[kind] || (IS_IOS ? since > (heldBack() ? (tap ? 10000 : 45000) /* (a state that is never taken back must not cost the voice) */ : tap ? 6000 : 15000) : tap || now - (S.visAt || 0) > 3000); };
function guardTrack(tr, kind) {
  if (!tr?.addEventListener) return; CAP[kind] = tr.muted ? performance.now() : 0; CAP.now[kind] = false; if (kind === 'cam') S.camGapAt = performance.now(); const mine = () => (kind === 'cam' ? S.rawVideo : S.rawAudio) === tr;
  tr.addEventListener('ended', () => { if (!mine()) return; CAP[kind] = 0; capSay(kind, 'was ended by the system'); if (!S.live) { if (!$('#lobby').hidden) (kind === 'cam' ? startVideo() : startAudio()).then(() => { if (!$('#lobby').hidden) attachPreview(); }); return; } // (unplugged in the lobby: the default one takes over)
    Object.assign(LR[kind], { want: true, ended: true }); reacquire(kind); }); // (stop() of our own never fires 'ended')
  tr.addEventListener('mute', () => { if (!mine()) return; CAP[kind] ||= performance.now(); if (kind === 'cam') S.camGapAt = performance.now(); capSay(kind, 'was silenced by the system'); if (kind === 'cam') camSysSync(); else if (S.audioPipe) S.sfu?.mark('mic', false); if (!S.live || document.visibilityState === 'hidden') return; const ours = IS_IOS && Date.now() - (S.spokeAt || 0) < 9000, caps = kind === 'mic' && IS_IOS && S.caps && Date.now() - capAt < 4000; if (caps) { stopCaps(); updateControls(); toast({ icon: 'alert', text: t('capIos'), dwell: 7000 }); } clearTimeout(S.muteChkT); CAP.now[kind] = ours || caps; S.muteChkT = setTimeout(checkLocal, ours || caps ? 300 : 3500); }); // (an iPhone takes the microphone away for a spoken word of the page and for the captions, and never gives it back by itself)
  tr.addEventListener('unmute', () => { if (!mine()) return; if (CAP[kind]) capSay(kind, `is back after ${((performance.now() - CAP[kind]) / 1000).toFixed(1)} s`); CAP[kind] = 0; CAP.now[kind] = false; if (kind === 'cam') S.camGapAt = performance.now(); if (kind === 'cam') camSysSync(); else if (S.audioPipe) S.sfu?.mark('mic', true); });
}
// Only while the page is in front (getUserMedia fails or hands back another muted track in the background), with a capped backoff: 0, 1, 2, 4, 8 s, then a toast with a button.
function reacquire(kind) {
  const r = LR[kind]; if (!S.live || !r.want || r.busy || r.t || document.visibilityState === 'hidden') return; // hidden: the return to the page tries again (onReturn)
  if (r.n >= (r.ended ? 5 : 2)) { updateControls(); if (!r.told) { r.told = true; toast({ kind: 'err', icon: 'alert', text: t(kind === 'cam' ? 'camLost' : 'micLost'), dwell: 8000, actions: [{ label: t('camRetry'), run: () => { r.n = 0; r.told = false; r.want = true; reacquire(kind); } }] }); } return; }
  r.t = setTimeout(async () => {
    r.t = 0; if (!S.live || !r.want || document.visibilityState === 'hidden') return;
    r.busy = true; const t0 = performance.now(); capSay(kind, `is opened again (${r.ended ? 'ended' : r.force ? 'its device is gone' : 'silent'}, try ${r.n + 1})`); let ok = false; try { ok = await (kind === 'cam' ? redoCam(r) : redoMic(r)); } catch (e) { console.warn('reacquire', kind, e); } r.busy = false;
    capSay(kind, `${ok ? 'open' : 'not open'} after ${((performance.now() - t0) / 1000).toFixed(1)} s${(kind === 'cam' ? S.rawVideo : S.rawAudio)?.muted ? ', still silent' : ''}`); if (!S.live || !r.want) return;
    if (ok) { const said = r.ended || r.force; Object.assign(r, { want: false, ended: false, force: false, n: 0, told: false }); if (said) toast({ icon: kind, text: t(kind === 'cam' ? 'camBack' : 'micBack'), dwell: 3000 }); }
    else { r.n++; updateControls(); reacquire(kind); }
  }, r.n ? Math.min(8000, 1000 * 2 ** (r.n - 1)) : 0);
}
function cancelReacquire(kind) { const r = LR[kind]; clearTimeout(r.t); Object.assign(r, { t: 0, want: false, ended: false, force: false, n: 0, told: false }); }
const healthy = (tr) => tr && tr.readyState === 'live' && !tr.muted;
async function redoCam(r) { // the same steps as turning the camera round (startVideo stops the old track first: iOS mutes one capture when another starts)
  if (!r.force && healthy(S.rawVideo)) return true; // it came back by itself, or you fixed it meanwhile
  const ok = !!(await startVideo()); if (!S.live) return ok;
  await setOutgoingVideo(ok ? S.videoTrack : null);
  return ok;
}
async function redoMic(r) {
  if (!r.force && healthy(S.rawAudio)) return true;
  await swapAudio(); if (S.live) broadcastState(); return !!S.audioTrack;
}
function checkLocal(gesture) { // ended, or still muted a few seconds after the page came back (with a tap: at once; an iPhone: see ripe)
  if (!S.live || document.visibilityState === 'hidden') return; const go = []; let later = false;
  for (const [kind, tr] of [['cam', S.rawVideo], ['mic', S.rawAudio]]) {
    const r = LR[kind];
    if (!tr) { if (r.want) go.push(kind); continue; } // an attempt that failed left nothing: the camera was meant to be on
    if (tr.readyState === 'ended') { r.ended = r.want = true; go.push(kind); } else if (tr.muted) { if (ripe(kind, gesture)) { r.want = true; go.push(kind); } else later = true; }
  }
  if (later) { clearTimeout(S.muteChkT); S.muteChkT = setTimeout(checkLocal, IS_IOS ? 3000 : 1500); } // (what the page itself has silenced is ripe at once: nothing is put off by this)
  if (IS_IOS && go.length === 2 && !pair && !LR.cam.busy && !LR.mic.busy && !LR.cam.t && !LR.mic.t && !LR.cam.n && !LR.mic.n) { stopVideo(); stopAudio(); askPair(); }
  for (const k of go) reacquire(k); camSysSync();
}
// AudioContext: resume what is not running; one that says 'running' but whose clock stands still (seen on iOS after an interruption) is suspended and resumed
function wake(ctx) {
  try {
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state !== 'running') { ctx.resume?.()?.catch?.(() => {}); return; }
    const t0 = ctx.currentTime; setTimeout(() => { if (ctx.state === 'running' && ctx.currentTime === t0 && document.visibilityState !== 'hidden') { S.ctxBounce = true; ctx.suspend().then(() => ctx.resume()).catch(() => {}).finally(() => { S.ctxBounce = false; }); } }, 300);
  } catch {}
}
function onCtxState() {
  const ctx = S.audioCtx; if (!ctx || !S.live || S.ctxBounce) return;
  if (ctx.state === 'running') { if (S.spatHeld) { S.spatHeld = false; applySpatial(); } } // spatial sound goes back through the graph
  else if (ctx.state !== 'closed' && document.visibilityState !== 'hidden') { armTap(); setTimeout(() => recover(), 50); }
}
// One routine for every way back. The calls that need a tap (resume, play) happen before the first await, so a tap that runs this lends them its permission.
async function recover(gesture) {
  if (!S.live || document.visibilityState === 'hidden') return true;
  const now = performance.now(); if (!gesture && now - (S.recAt || 0) < 1000) return true; S.recAt = now;
  wake(S.audioCtx); try { wake(Aud.context?.()); Fx.resume?.(); } catch {}
  const plays = [];
  for (const tl of [...tiles.values(), ...screens.values()]) for (const el of soundsOf(tl)) {
    if (el.srcObject && el.paused) plays.push(Promise.resolve().then(() => el.play()).then(() => true, (e) => tl.isSelf || e?.name !== 'NotAllowedError'));
  }
  checkLocal(gesture);
  const played = (await Promise.all(plays)).every(Boolean); await sleep(gesture ? 250 : 600);
  if (!S.live) return true;
  const ctx = S.audioCtx;
  if (ctx && ctx.state !== 'running') { // voices with spatial sound play only through the graph: while it is stopped they play from their own elements
    for (const tl of tiles.values()) if (tl.spat) { unrouteSpatial(tl); S.spatHeld = true; voiceOf(tl).play?.().catch(() => {}); }
  }
  else if (S.spatHeld) { S.spatHeld = false; applySpatial(); }
  const actx = Aud.context?.(), pipeOk = !S.audioPipe || !actx || actx.state === 'running'; // noise reduction runs in its own context: stopped, the others hear nothing from us
  const ok = played && pipeOk;
  if (ok) tapDone(); else needTap();
  return ok;
}
function onReturn() { // visible again (or the page was restored from the back-forward cache)
  if (!S.live || document.visibilityState === 'hidden') return;
  S.visAt = performance.now(); for (const k of ['cam', 'mic']) if (!LR[k].busy) { LR[k].n = 0; LR[k].told = false; } // a new return is a new chance
  logRow(`page back${S.hiddenAt ? ` after ${Math.round((S.visAt - S.hiddenAt) / 1000)} s` : ''}`); recover(); armTap(); clearTimeout(S.muteChkT); S.muteChkT = setTimeout(checkLocal, 3500);
}
// The first touch, click or key after coming back runs the routine again, with the permission a tap gives (on iPhone that is pointerup/touchend, not pointerdown)
const TAP_EV = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
function onTap() { if (!S.live) return disarmTap(); recover(true).then((ok) => { if (ok) disarmTap(); }); }
function armTap() { if (S.tapArmed) return; S.tapArmed = true; for (const e of TAP_EV) addEventListener(e, onTap, { capture: true, passive: true }); }
function disarmTap() { if (!S.tapArmed) return; S.tapArmed = false; for (const e of TAP_EV) removeEventListener(e, onTap, { capture: true }); }
function needTap() { armTap(); if (S.tapToast && pile.includes(S.tapToast)) return; S.tapToast = toast({ icon: 'speaker', text: t('tapRestore'), sticky: true, actions: [{ label: t('restore'), primary: true, run: () => recover(true) }] }); }
function tapDone() { disarmTap(); if (S.tapToast) { dismiss(S.tapToast); S.tapToast = null; } }
function resetLifecycle() { mute0.n = mute0.at = 0; mute0.last = -1e9; cancelReacquire('cam'); cancelReacquire('mic'); clearTimeout(S.muteChkT); clearTimeout(S.camSysT); tapDone(); S.fxHeld = S.fxRaw = S.camSys = S.spatHeld = false; }
function spkLook(devs) { // the chosen headphones were unplugged: a browser goes on playing into nothing. The sound comes from the usual speaker, and goes back when they are there again (looked at when a call begins, too: they may have come back between two calls)
  const outs = devs.filter((d) => d.kind === 'audiooutput').map((d) => d.deviceId).filter(Boolean), cur = S.devices.spk; let own = ''; try { own = localStorage.getItem('gc-spk'); } catch {}
  if (cur && outs.length && !outs.includes(cur)) { S.devices.spk = ''; spkSet(); } else if (!cur && own && outs.includes(own)) { S.devices.spk = own; spkSet(); }
}
// A microphone or camera that disappears mid-call (AirPods out of battery, a USB camera unplugged): the default device takes over
navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (!S.live) { if ($('#lobby').hidden) return; const ds = await enumerate(); for (const [k, kd, tr, on, why] of [['mic', 'audioinput', S.audioTrack, S.micOn, noDev.audio], ['cam', 'videoinput', S.videoTrack, S.camOn, noDev.video]]) if (on && !tr && why === 'None' && !opening[k] && ds.some((d) => d.kind === kd)) await openDev(k); if (!S.live && !$('#lobby').hidden) { mediaHint(); rebuildLobbyDevices(); } return; } // (a headset or a camera plugged in in the lobby: in the lists at once, in use when there was none)
  const devs = await enumerate(); if (!devs.length || !S.live) return;
  spkLook(devs);
  for (const [kind, kd] of [['mic', 'audioinput'], ['cam', 'videoinput']]) {
    const ids = devs.filter((d) => d.kind === kd).map((d) => d.deviceId).filter(Boolean); if (!ids.length) continue; // labels and ids hidden: nothing to compare
    if (S.devices[kind] && !ids.includes(S.devices[kind])) S.devices[kind] = ''; // (the saved choice stays for next time)
    const tr = kind === 'cam' ? S.rawVideo : S.rawAudio, id = tr?.getSettings?.().deviceId;
    if (tr && (tr.readyState === 'ended' || (id && !ids.includes(id)))) { Object.assign(LR[kind], { want: true, ended: true, force: true, n: 0 }); reacquire(kind); }
  }
});
// The red key: the next screen comes first, the slow parts after it. Closing a connection with its encoder and giving the camera back can hold a phone's page for a good part of a second, and all that time the pressed key showed nothing.
// (The goodbye is sent at once and the microphone is silent at once; only what nobody sees or hears waits for the first picture of the new screen.)
let bin = null, binRun = null; const shut = (f) => { if (bin) bin.push(f); else try { f(); } catch {} }; addEventListener('pagehide', () => binRun?.());
function binOut() {
  const b = bin; bin = null; if (!b?.length) return; let tm = 0;
  const go = () => { clearTimeout(tm); if (binRun === go) binRun = null; for (const f of b.splice(0)) try { f(); } catch {} };
  binRun = go; tm = setTimeout(go, 400); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 0)));
}
function leave(toHome, note) {
  if (!S.live) { if (toHome && $('#home').hidden) { S.room = null; history.pushState({}, '', '/'); startHome(note); } return; } // a second tap of a double tap lands on nothing
  try { sessionStorage.removeItem('gc-reshare'); } catch {} const wasIn = S.entered; if (wasIn && !toHome) { bin = []; setTimeout(() => bin && binOut(), 500); /* (whatever happens on the way: nothing stays open) */ for (const k of ['audioTrack', 'rawAudio']) if (S[k]) S[k].enabled = false; } const met = [...S.met], ms = !wasIn ? 0 : met.length ? together() : Date.now() - S.startedAt; clearTimeout(S.busyT); $('#joinBtn').classList.remove('busy');
  holdSet(false); clearTimeout(S.darkT); S.leaving = true; S.seat = false; S.iceGate = null; S.noneReset = S.shareTold = null; S.fxW = 0; clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); clearTimeout(S.wsLostT); S.wsLost = false; S.wsTries = 0; // no pending retry may bring us back into the room after this
  kinTick(false); clearInterval(S.timer); clearInterval(S.statsTimer); clearInterval(S.netTimer); clearInterval(S.quietTimer); clearInterval(S.leakTimer); EG.off?.(); EG.off = null; EG.n++; clearInterval(S.soundTimer); if (S.rec) stopRec(); closeOverlay(true, true); hideTip();
  stopCaps(); pile.filter((p) => !p.o.keep && !['check', 'download', 'save'].includes(p.o.icon)).forEach((p) => dismiss(p, true)); lobbyFace('form'); // (a notice of the call goes with it: "Повторить" opened the camera and "Показать снова" the screen when nobody was there any more, and the next room saw it)
  const kept = IOS ? [...xfHeld.values()].filter((h) => !h.tried) : []; closeViewer(true); xfReset(); outClear(); resetLifecycle(); sayBye(false, 1); dropWS(); moveDone(true); sfuDown(); S.sfuMode = false; for (const id of [...peers.keys()]) closePeer(id); removeTile('self');
  stopVideo(); zoomReset(); stopAudio(); thawShare(true); S.screenTrack?.stop(); S.shareAudio?.stop(); S.screenTrack = S.shareAudio = null; S.sharing = NO_ALL.film = false; S.shareMotion = false; shHintOff(); dropShareEl(); presentCard(); AN?.destroy(!!S.movedTo); WD?.leave(); GP?.leave(); GM?.leave(); FM?.leave(); MW?.close(); gpQ.length = gmQ.length = fmQ.length = 0; boardCard();
  previewStop?.(); previewStop = null; $('#previewVideo').srcObject = null;
  if (S.asMoved) { S.asMoved = false; S.noName = false; try { S.name = localStorage.getItem('gc-name') || ''; } catch { S.name = ''; } } // (the call came from somebody else's device under their name: this device is its owner's again)
  S.wakeLock?.release?.().catch(() => {}); S.micOn = S.camOn = true; S.facing = 'user'; S.doneRoom = S.room; S.pass = ''; S.prot = null; S.hostNoted = false; S.protCheck = false; S.roomInfo = {}; S.hostId = null; S.live = false; S.entered = false; S.focusMode = false;
  $('#call').classList.remove('idle', 'calm', 'has-panel');  clearTimeout(idleTimer);
  history[history.state?.gc === 'call' ? 'replaceState' : 'pushState']({}, '', '/'); S.room = null;
  if (toHome || !wasIn) startHome(note); else { showEnded(ms, met); for (const h of kept) toast({ icon: 'download', text: t('fileLeft', { name: h.name }), sticky: true, file: true, actions: [{ label: t('fileSave'), primary: true, run: () => xfHand(h.blob, h.name) }] }); } callNews();
  if (ver.item && pile.includes(ver.item)) { const v = ver.item; ver.item = null; dismiss(v, true); newVersionToast(); } // (it spoke of coming back into this call)
  binOut();
}
let endN = 0;
function together3(names) { // the line under the digits: "Вы и Дима"; of a group the first three, the rest as a number
  const cut = (n) => { const a = [...String(n).trim()]; return a.length > 24 ? a.slice(0, 23).join('').trimEnd() + '…' : a.join(''); }, l = [t('you'), ...names.slice(0, 3).map(cut)], k = names.length - 3;
  return k > 0 ? l.join(', ') + ' ' + t('endedMore', { n: k }) : listNames(l);
}
function endArt() { const mv = !!S.movedTo, a = scene(mv ? 's/calling' : 's/ended', '', true); paintArt($('#endedArt'), mv ? 'moved' : 'ended', mv ? a : a + `<span class="twin-lamp">${scene('s/out', '', true)}</span>`); }
function showEnded(ms, names) {
  const art = $('#endedArt'), n = ++endN; art.classList.remove('go'); // (while the page is still hidden: the end of the next call begins dark as well)
  wordsLinks(); $('#endedChat').hidden = ![...chatMsgs.values()].some((m) => !m.del);  show('ended');
  endArt(); const im = [...art.querySelectorAll('img')]; art.classList.toggle('there', im.length > 0 && im.every((i) => i.complete && i.naturalWidth > 0)); // (loaded during the call: it stands there from the first moment. The lamp is turned down by a dark copy of its shade that comes up; nothing moves before both are ready)
  Promise.race([Promise.all(im.map((i) => i.decode().catch(() => {}))), sleep(4000)]).then(() => { if (n === endN) art.classList.add('go'); });
  setAmbient(IS_MOBILE ? null : 'ended', IS_MOBILE); /* (a phone gets the calm dark ground: starting the light took it a moment just when the screens change) */ document.title = t('titleEnded');
  const s = Math.round(ms / 1000); $('#endedFigure').textContent = fmtTime(s); $('#endedFigure').style.setProperty('--n', fmtTime(s).length);
  { const mv = !!S.movedTo; $('#endedT').textContent = t(mv ? (IS_MOBILE ? 'mvTitleM' : 'mvTitle') : 'endedTitle'); $('#rejoin').textContent = t(mv && S.movedTo.c ? 'mvBack' : 'rejoin'); $('#ended').classList.toggle('moved', mv); }
  { const rm = t(myRooms().some((r) => r.c === S.doneRoom) ? 'endedRoomOwn' : 'endedRoom'); $('#endedLede').textContent = S.movedTo ? t('mvLede') + (giver ? ' ' + t('mvPages') : '') : names.length ? together3(names) : rm; }
  const ea = $('#endedActions'); ea.classList.add('guard'); setTimeout(() => ea.classList.remove('guard'), 600); // a second tap of a double tap on Leave lands on nothing
  if (!RM.matches) $('.ended-body').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); // (the whole screen comes up as one and nothing in it moves: on a phone a picture drawing together, words rising and a light starting at once were a mess)
}
// The pages of a lesson prepared alone exist in this browser only. When the call goes on from another device, this page stays on the line and hands the pictures over until the other one has them all (or for ten minutes).
let giver = null;
function giveStop() { const g = giver; giver = null; if (!g) return; g.onmessage = g.onclose = null; try { g.close(); } catch {} if (S.movedTo && !$('#ended').hidden) $('#endedLede').textContent = t('mvLede'); }
function giveStart() {
  const ws = S.ws, give = ws && AN?.P?.giver((to, x) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'pg', to, x })); }); if (!give) return;
  S.ws = null; giver = ws; ws.onopen = ws.onerror = null; ws.onclose = giveStop; ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'pg') give(String(m.from), m.x); };
}
function onMoved(m) { // this seat goes on from another device: a quiet end here, with a way back (also the answer to "that was not me")
  if (m.src) giveStart();
  S.token = ''; try { sessionStorage.removeItem('gc-token'); } catch {} S.id = uid(); try { sessionStorage.setItem('gc-id', S.id); } catch {} S.movedTo = m.back ? { c: m.back, room: S.room } : { room: S.room };
  if (S.entered) leave(false); else leave(true);
}
$('#rejoin').onclick = () => { const mv = S.movedTo; if (mv?.c) { S.movedTo = null; history.pushState({}, '', roomPath(mv.room)); return moveLobby(mv.room, mv.c, true); } if (S.lastRoom) goRoom(S.lastRoom); else startHome(); };
$('#endedHome').onclick = () => Mv.screens(() => { if (!S.room && !S.live) startHome(); });
function sayBye(always, end) { try { logSend(true); } catch {} try { const sent = wsSend({ type: 'bye', end }); /* (end: the red key; a page that goes away may be a reload) */ if ((always || !sent) && S.token) navigator.sendBeacon?.('/api/bye', S.token + (end ? ' end' : '')); } catch {} } // no socket right now (or the page is going away): give the seat up over HTTP, or the others would see us "reconnecting" for 30 s
function setKey(btn, on) { btn.setAttribute('aria-pressed', String(on)); }
function updateControls() {
  const micOn = micShown(), camOn = camShown();
  setKey($('#bMic'), micOn); setKey($('#bCam'), camOn); setKey($('#bShare'), S.sharing);
  $('#bReact').classList.toggle('live', S.hand); $('#reactPop').classList.toggle('is-up', S.hand);
  for (const b of [$('#handBtn'), $('#mHand')]) { b.classList.toggle('is-swapped', S.hand); b.classList.toggle('is-up', S.hand); b.setAttribute(b.id === 'mHand' ? 'aria-checked' : 'aria-pressed', String(S.hand)); }
  $('#mCaps').setAttribute('aria-checked', String(!!S.caps)); $('#mRec').setAttribute('aria-checked', String(!!S.rec));
  $('#recFlag').hidden = !(S.rec || [...peers.values()].some((p) => p.state?.rec)); if ($('#call').matches('.calm') && !calmOk()) $('#call').classList.remove('calm');
  const me = tiles.get('self'); if (me) { me.el.classList.toggle('mic-off', !micOn); tileAria(me); }
  syncFlip(); fxValues(); simpleSync();
}
function fxValues() { // what Effects shows as its value: the names of what is on
  const on = [];
  for (const tab of ['bg', 'face', 'mask', 'filter']) { const id = Fx.cfg[tab]; if (id && id !== 'none') { const it = Fx.CATALOG[tab]?.find((x) => x.id === id); if (it) on.push(it[lang]); } }
  for (const it of Fx.CATALOG.enh || []) if (Fx.cfg[it.id]) on.push(it[lang]);
  const v = on.length ? on.join(', ') : t('fxNone'); $('#mFxV').textContent = v; $('#pvFxV').textContent = v;
}
function renderSelf() { // your own window shows your camera only (and, while you present, says so): the screen has its own line and the camera stays on air
  const me = tiles.get('self'); if (!me) return; const cam = S.videoTrack || null;
  if ((me.video.srcObject?.getVideoTracks?.()[0] || null) !== cam) { me.video.srcObject = cam ? new MediaStream([cam]) : null; me.video.play().catch(() => {}); }
  me.el.classList.toggle('cam-off', !cam); me.video.classList.toggle('mirror', S.facing === 'user');
  setState(me, 'share', S.sharing); me.el.classList.toggle('mic-off', !micShown()); tileAria(me); if (S.sharing) presentCard(); // (its words follow the camera)
}
async function setOutgoingVideo(track) { // track = the camera; a connection whose camera line carries a screen (an older page) keeps it
  await sendVideo(track); if (document.hidden) fxHidden(true); // (switched on from the small window: the canvas stands still behind it)
  renderSelf(); broadcastState(); updateControls(); applyQuality();
}
let micBusy = false, camBusy = false; // one click at a time: a second click while the device is still opening would start a second capture
$('#bMic').onclick = async (e) => { if (e?.isTrusted) Mv.buzz(S.micOn ? 14 : 8); // (off is felt a little longer than on)
  if (micBusy || !S.live) return; micBusy = true;
  try { // a press does the opposite of what the key shows. "Off" also counts while the microphone is being opened again (headphones that came back, a return from another app): it opens silent
    kbdFlag(e, $('#bMic'));
    if (micShown()) { S.micOn = false; micSet(); } else { cancelReacquire('mic'); if (!S.audioTrack || S.rawAudio?.readyState === 'ended' || (S.rawAudio?.muted && performance.now() - (CAP.mic || Infinity) > 4000)) await swapAudio(); S.micOn = true; micSet(); if (S.audioTrack) dismiss(devT.mic); else micFail(); }
    broadcastState(); updateControls(); live(t(S.micOn && S.audioTrack ? 'liveMicOn' : 'liveMicOff')); refreshTip();
  } finally { micBusy = false; }
};
const devT = { mic: null, cam: null }; // what the page says about them: taken back when they work
const micFail = () => { dismiss(devT.mic, true); devT.mic = toast({ kind: 'err', icon: 'alert', text: t('mic' + (noDev.audio || 'None'), { how: t(howKey()) }), dwell: 7000, actions: [{ label: t('camRetry'), run: () => $('#bMic').click() }] }); };
const camFail = () => { dismiss(devT.cam, true); devT.cam = toast({ kind: 'err', icon: 'alert', text: t(['No', 'Busy'].includes(noDev.video) ? 'cam' + noDev.video : 'noCam', { how: t(howKey()) }), dwell: 7000, actions: [{ label: t('camRetry'), run: () => $('#bCam').click() }] }); };
$('#bCam').onclick = async (e) => {
  if (camBusy || !S.live) return; camBusy = true;
  try {
    kbdFlag(e, $('#bCam')); const was = camShown(); cancelReacquire('cam');
    if (was) { stopVideo(); await setOutgoingVideo(null); } // (while you present the camera is yours to switch as ever: the share is on its own line)
    else { if (!(await startVideo())) return camFail(); dismiss(devT.cam); await setOutgoingVideo(S.videoTrack); }
    live(t(S.videoTrack ? 'liveCamOn' : 'liveCamOff')); refreshTip();
  } finally { camBusy = false; }
};
async function flipCamera() { if (!S.videoTrack || camBusy) return; camBusy = true; try { await flipCam(); } finally { camBusy = false; } } // (one thing at a time: the camera key pressed while the other lens opens would start a third one)
async function flipCam() {
  S.facing = S.facing === 'user' ? 'environment' : 'user'; turnFlip($('#bFlip')); zoomReset(); // the other lens has its own field of view: zoom starts again from 1x
  if (!(await startVideo())) { // the other camera cannot be opened (another app has it): back to the one that worked; when that is gone too, the others are told instead of looking at a picture that stands still
    if (!S.live) return; S.facing = S.facing === 'user' ? 'environment' : 'user'; turnFlip($('#bFlip')); const ok = !!(await startVideo()); if (!S.live) return; await setOutgoingVideo(ok ? S.videoTrack : null); syncFlip(); if (ok) toast({ kind: 'err', icon: 'alert', text: t('flipNo'), dwell: 5000 }); else camFail(); return;
  }
  await setOutgoingVideo(S.videoTrack);
  const me = tiles.get('self'); if (me && !RM.matches) me.video.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  syncFlip(); live(t(S.facing === 'user' ? 'liveFront' : 'liveBack'));
}
$('#bFlip').onclick = flipCamera;
// The presenter never sees the shared screen: the browser offers no copy of this tab, and the stage becomes a composed card.
const DISPLAY_OPTS = { video: { frameRate: { ideal: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 }, cursor: 'always' }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, restrictOwnAudio: true }, systemAudio: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' };
function dropShareEl() { if (S.shareEl) { try { S.shareEl.srcObject = null; } catch {} S.shareEl = null; } }
// Text is what a lesson shares, so the capture asks for 1440p (the browser gives the screen's own size when it is smaller) on a laptop in a small call, 1080p otherwise (a phone, saver quality, four or more people).
// Then a ladder: the send side first lowers frames and size (SHARE_LV); when the encoder is still short, or the processor says it cannot keep up, the capture itself steps down to 1080p once (shareCapDown). 'detail' keeps the letters sharp.
const NO_SHARE_SOUND = IS_SAFARI || /Firefox\//.test(UA); // (neither gives the sound of what it shows)
function shareFilm(sure) { // from 'Смотрим вместе': the tab with the film, moving smoothly and with its sound
  if (NO_SHARE_SOUND && !sure) return void toast({ icon: 'alert', text: t('shFilmNo'), dwell: 20000, actions: [{ label: t('shFilmYes'), run: () => shareFilm(true) }] });
  const who = otherPresenter(); if (who) return shareAsk(who); S.shareOver = false; gameAsk(() => startShare(true));
}
const filmMute = () => { NO_ALL.film = true; if (strongEcho()) echoAnew('a film without its sound'); dismiss(S.shNoT, true); S.shNoT = toast({ icon: 'alert', text: t('shFilmMute'), dwell: 20000, actions: [{ label: t('shFilmTab'), primary: true, run: () => startShare(true) }] }); };
function displayOpts(film) { const big = !IS_MOBILE && S.quality !== 'saver' && peers.size <= 3, h = big ? 1440 : 1080; return { ...DISPLAY_OPTS, video: { ...DISPLAY_OPTS.video, width: { ideal: Math.round((h * 16) / 9) }, height: { ideal: h }, ...(film ? { displaySurface: 'browser' } : {}) }, ...(film ? { audioSelection: 'preferred' } : {}) }; }
function shareCapUp(lvl) { // five minutes without any shortage: the capture gets its size back (what is too much steps down again, and then it stays)
  const now = performance.now(); if (lvl > 0) S.capAt = now; if (S.shareCap !== 1080 || S.capBack || !S.capWas || S.frozen || now - (S.capAt || now) < 300000) return; S.capBack = true; S.shareCap = 0;
  S.screenTrack?.applyConstraints({ width: { max: S.capWas[0] }, height: { max: S.capWas[1] } }).then(() => { S.shareStep = null; applyQuality(); }).catch(() => {});
}
async function shareCapDown(why) {
  const tr = S.screenTrack; if (!tr || S.frozen || S.shareCap === 1080) return; S.shareCap = 1080; const st = tr.getSettings?.() || {}; if ((st.height || 0) <= 1080 && (st.width || 0) <= 1920) return; S.capWas = [st.width, st.height]; S.capAt = performance.now();
  try { await tr.applyConstraints({ width: { max: 1920 }, height: { max: 1080 } }); S.shareStep = { why, at: Date.now() }; applyQuality(); } catch { /* a source that cannot be changed stays as it is: the send ladder still works */ }
}
// The pause of a share: everybody keeps the last picture, drawn ink goes on. The window really stays on this laptop: what is sent is a canvas that holds the last frame (kept alive, so somebody who comes later sees it too),
// the capture itself is off the wire and switched off, and so is its sound.
function freezeShare() {
  const live0 = S.screenTrack, v = S.shareEl; if (!S.sharing || S.frozen || !live0) return; const no = () => toast({ kind: 'err', icon: 'alert', text: t('pzFail'), dwell: 4000 }); if (!(v?.videoWidth > 0)) return no();
  const mk = () => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; return c; }, still = mk(), c = mk(), g = c.getContext('2d', { alpha: false }); let tr = null; try { still.getContext('2d').drawImage(v, 0, 0); g.drawImage(still, 0, 0); tr = c.captureStream(10).getVideoTracks()[0]; } catch {} if (!tr) return no();
  const set = live0.getSettings?.() || {}; tr.getSettings = () => ({ ...set, width: c.width, height: c.height }); tr.contentHint = 'detail'; const f = (S.frozen = { live: live0, tr, t: 0 }); let n = 0;
  const run = () => { g.drawImage(still, 0, 0); f.t = setTimeout(run, ++n < 20 ? 200 : 1000); }; S.screenTrack = tr; run(); if (S.shareAudio) S.shareAudio.enabled = false; f.off = setTimeout(() => { live0.enabled = false; }, 400); // (first the still picture takes its place on every connection, then the capture goes dark)
  S.shareEl.srcObject = new MediaStream([tr]); S.shareEl.play().catch(() => {}); routeVideo(); broadcastState(); layout(); live(t('pzSee'));
}
function thawShare(quiet) { // quiet: the share itself ends or changes, nothing is put back on the wire
  const f = S.frozen; if (!f) return; S.frozen = null; clearTimeout(f.t); clearTimeout(f.off); S.screenTrack = f.live; if (quiet) { f.tr.stop(); return; } f.live.enabled = true; if (S.shareAudio) S.shareAudio.enabled = true;
  setTimeout(() => f.tr.stop(), 600); S.screenTrack.contentHint = S.shareMotion ? 'motion' : 'detail'; if (S.shareEl) { S.shareEl.srcObject = new MediaStream([S.screenTrack]); S.shareEl.play().catch(() => {}); } routeVideo(); applyQuality(); broadcastState(); layout(); live(t('pzOff'));
}
$('#dmPause').onclick = () => { closeOverlay(true); S.frozen ? thawShare() : freezeShare(); };
function pauseMarks() { // the words on the picture: at the presenter over the plate, with the key to go on; at everybody else a quiet label
  const c = $('#presentCard'); let b = $('#pzBar');
  if (S.sharing && S.frozen && c) { if (!b) { b = document.createElement('div'); b.id = 'pzBar'; b.className = 'pz-bar'; b.setAttribute('role', 'status'); b.innerHTML = `${svg('pause', 'ic-m')}<span></span><button class="btn sm primary" type="button"></button>`; b.lastChild.onclick = (e) => { e.stopPropagation(); thawShare(); }; } b.children[1].textContent = t('pzT'); b.lastChild.textContent = t('pzGo'); if (b.parentElement !== c) c.append(b); } else b?.remove();
  for (const p of peers.values()) { const face = tiles.get(p.id), tl = screens.get(p.id) || face, on = !!p.state?.pz && shReal(p); for (const x of [screens.get(p.id), face]) { if (!x) continue; let l = $('.pz-lab', x.el); const here = on && x === tl; if (here && !l) { l = document.createElement('span'); l.className = 'chip chip-sm pz-lab'; l.setAttribute('role', 'status'); l.innerHTML = svg('pause', 'ic-s') + `<span>${esc(t('pzSee'))}</span>`; ($('.tile-media', x.el) || x.el).append(l); } else if (!here) l?.remove(); } }
}
// No screen came. A person who changes their mind needs no words. But a Mac that does not allow it, and Safari that forgets the window one has just chosen (its bug 259823: the second try works), looked exactly the same: nothing happened at all, and a teacher thought the call was broken.
// Safari gives one name to all of this, so its words claim nothing.
function shareNo(e, ms, other) { // other: a second choice is still open (the key was pressed twice), nothing is lost yet
  const n = String(e?.name || 'Error'), m = String(e?.message || ''), mac = /Macintosh/.test(UA); logRow(`our screen: refused, ${n.slice(0, 40)}, after ${Math.round(ms)} ms, ${m.slice(0, 80)}`);
  const k = mac && (/by system/i.test(m) || (n === 'NotFoundError' && /Firefox\//.test(UA))) ? 'shNoSys' : n === 'NotAllowedError' && !IS_SAFARI ? '' : n === 'NotAllowedError' && ms < 1000 ? 'shSafNo' : 'shNo'; if (!k || other || S.sharing) return;
  dismiss(S.shNoT, true); S.shNoT = toast({ icon: 'alert', text: t(k), dwell: k === 'shNo' ? 9000 : 20000, actions: [{ label: t('shAgain'), primary: true, run: () => startShare() }] });
}
// The browser says yes and then gives not one picture (Safari does that without a word): five seconds after the choice, and only while this page is seen (a hidden one is given no picture to look at)
function shareLook(tr) {
  const v = S.shareEl, at = performance.now(); let n = 0; const look = () => { if (S.screenTrack !== tr || S.shareEl !== v || !v || v.videoWidth || tr.readyState !== 'live') return; if (document.hidden) { n = 0; return setTimeout(look, 1500); } if (++n < 2) return setTimeout(look, 3000);
    logRow('our screen: the browser gives no picture' + (tr.muted ? ', muted' : '')); dismiss(S.shNoT, true); S.shNoT = toast({ icon: 'alert', text: t('shNoPic'), dwell: 15000, actions: [{ label: t('shAgain'), primary: true, run: () => startShare() }] }); };
  setTimeout(look, 3000); tr.addEventListener('mute', () => S.screenTrack === tr && logRow('our screen: muted by the browser'));
  let was = '', tm = 0; const sized = () => { clearTimeout(tm); const z = v.videoWidth + 'x' + v.videoHeight, first = !was; if (z === was || S.shareEl !== v || !v.videoWidth) return; tm = setTimeout(() => { if (S.shareEl !== v || !S.sharing || S.frozen) return; was = z; logRow(`our screen: ${z}`); if (first && performance.now() - at < 8000 && [...peers.values()].every((p) => !p.shn || p.shn.first || !p.shn.lvl)) { const b = shareBase(); if (S.shBase && b.w > S.shBase * 1.2) for (const p of peers.values()) shareFirst(p); } applyQuality(); }, first ? 0 : 400); };
  v.addEventListener('loadedmetadata', sized); v.addEventListener('resize', sized); // (its true size is known with its first picture, and a window can be made larger later)
}
async function startShare(film) {
  if (!S.live) return; const call = S.startedAt, asked = performance.now(); let ds; S.shPend = (S.shPend || 0) + 1; try { const p = navigator.mediaDevices.getDisplayMedia(displayOpts(film)); safHint(); if (film && !IS_SAFARI) { shHintOff(); S.shHintT = toast({ icon: 'film', text: t('shFilm'), sticky: true }); } ds = await p; } catch (e) { if (S.shPend < 2) shHintOff(); if (S.live && S.startedAt === call) shareNo(e, performance.now() - asked, S.shPend > 1); return; } finally { S.shPend--; if ((IS_SAFARI || film) && !S.shPend) shHintOff(); }
  if (!S.live || S.startedAt !== call) { ds.getTracks().forEach((x) => x.stop()); return; } // (the call ended while the window was being chosen, or another one has begun: nothing may stay captured)
  thawShare(true); const again = S.sharing, hadAudio = !!S.shareAudio; if (!again) { S.shareOver ||= !!otherPresenter(); S.shAt = performance.now(); S.lostTold = null; } // (somebody else may have begun while the window was being chosen: the later one is the one for everybody)
  if (again) { if (S.screenTrack) S.screenTrack.onended = null; S.screenTrack?.stop(); S.shareAudio?.stop(); }
  S.filmShare = !!film; if (film) S.shareMotion = true; S.screenTrack = ds.getVideoTracks()[0]; S.screenTrack.contentHint = S.shareMotion ? 'motion' : 'detail'; S.sharing = true; S.screenTrack.onended = () => { logRow('our screen: ended by the browser'); stopShare(); }; S.shareCap = 0; S.capWas = null; S.capBack = false; dropShareEl(); dismiss(S.shNoT, true); S.shBase = shareBase().w; for (const p of peers.values()) shareFirst(p); // 'detail': resolution before frame rate, text must stay readable
  S.shareAudio = ds.getAudioTracks()[0] || null; if (S.shareAudio || hadAudio) sendShare(S.shareAudio); if (S.shareAudio) S.rec?.addAudio(S.shareAudio);
  dropShareEl(); S.shareEl = document.createElement('video'); S.shareEl.muted = true; S.shareEl.playsInline = true; S.shareEl.srcObject = new MediaStream([S.screenTrack]); shareLook(S.screenTrack); S.shareEl.play().catch(() => {}); // for the recording only: never on screen
  { const st = S.screenTrack.getSettings?.() || {}; logRow(`our screen: ${again ? 'another window' : 'begins'}, ${st.width || '-'}x${st.height || '-'} ${st.displaySurface || '-'}${S.shareAudio ? ' with sound' : ''}, chosen in ${((performance.now() - asked) / 1000).toFixed(1)} s`); }
  if (!again) { try { sessionStorage.setItem('gc-reshare', JSON.stringify({ room: S.room, at: Date.now() })); } catch {} S.shareAt = Date.now(); S.pvOff = false; S.pvNag = false; S.marks = []; closeOverlay(true); anLoad(); } else if (AN?.sess && AN.isOwner()) setTimeout(() => AN?.askPage(), 1200); // another window: the old ink may belong to the old picture: ask, do not clear
  routeVideo(); renderSelf(); broadcastState(); updateControls(); applyQuality(); layout(); if (!again) live(t('liveSharing')); wakeUI(); if (!again) { S.monNote = false; if (IS_SAFARI) hostNote(); } if (!film) wholeScreenNote(); else if (S.shareAudio) toast({ icon: 'film', text: t('shFilmOk'), dwell: 12000 }); else if (!NO_SHARE_SOUND) filmMute(); // (the camera is not touched: only the screen line and, for an older page, its one video line change)
}
function tellLost(id, name, board) { if (S.lostTold === id) return; S.lostTold = id; const msg = t(board ? 'boardLost' : 'sessLost', { name }); live(msg); toast({ icon: 'share', text: msg, dwell: 6000 }); } // (once: the end of my share and the change of the session both say it)
function overTaken() { // somebody else's screen has come in place of mine (their page asked them, see shareAsk): mine ends as soon as theirs is really there. Two shares at once meant that one of the two showed to nobody and did not know
  if (!S.sharing) return; const p = [...peers.values()].find((x) => x.shAt > S.shAt && shReal(x) && (x.state.ov || (AN?.sess?.kind === 'share' && AN.sess.owner === x.id))); if (p) stopShare(p);
}
async function stopShare(by) { if (NO_ALL.film) { NO_ALL.film = false; if (!NO_ALL.is && !S.studio && S.micOn) echoAnew('the film is over'); }
  shHintOff(); try { sessionStorage.removeItem('gc-reshare'); } catch {} if (!S.sharing) return; logRow(`our screen: ends after ${Math.round((performance.now() - S.shAt) / 1000)} s`); dismiss(S.shNoT, true); S.shareOver = false; S.shareMotion = false; anPageDone(); thawShare(true); S.sharing = false; S.screenTrack?.stop(); S.screenTrack = null; S.shareAudio?.stop(); S.shareAudio = null; dropShareEl();
  sendShare(null); for (const p of peers.values()) p.shn = null;
  routeVideo(); renderSelf(); broadcastState(); updateControls(); applyQuality(); layout();
  if (!RM.matches) flowEls().forEach((el, i) => el.animate([{ opacity: 0, scale: '.97' }, { opacity: 1, scale: '1' }], { ...Mv.spring('sheet'), delay: i ? 40 : 0, fill: 'backwards' }));
  if (by) tellLost(by.id, dispName(by.id) || by.name || ''); else toast({ icon: 'share', text: t('shareStopped'), dwell: 3000 }); wakeUI();
}
function stopShareAsk(after) { // a share with ink on it is not ended by one stray tap: the marks go with it (after: what to do once it has stopped)
  if (!S.sharing) return; const ink = AN?.sess?.kind === 'share' && AN.count() > 0, go = async () => { await stopShare(); after?.(); };
  if (!ink) return go();
  if (S.stopAsk && pile.includes(S.stopAsk)) { dismiss(S.stopAsk); S.stopAsk = null; return go(); } // the question is on screen and the same key is pressed again: yes
  S.stopAsk = toast({ icon: 'alert', text: t('stopAsk'), dwell: 6000, actions: [{ label: t('stopYes'), primary: true, run: () => { S.stopAsk = null; go(); } }, { label: t('stopNo') }] });
}
async function openBoard() { if (!(await anLoad())) { if (S.annotOn) noLoad(); return; } const g = grid(); const narrow = g.clientWidth < 700; AN.openBoard(Math.round(100 * Math.max(narrow ? 0.6 : 1, Math.min(1.8, narrow ? g.clientWidth / Math.max(1, g.clientHeight - 96) : g.clientWidth / Math.max(1, g.clientHeight))))); }
// What a teacher is told while she starts a share (only then, and only in the share flow: a plain call never shows these): choose a window or a tab; the whiteboard is one tap away
const shHintOff = () => { if (S.shHintT && pile.includes(S.shHintT)) dismiss(S.shHintT, true); S.shHintT = null; }; // the hint belongs to the moment a share starts: gone when it stops, is cancelled, or the call ends
function safHint() { if (!IS_SAFARI) return; shHintOff(); dismiss(S.shNoT, true); S.shHintT = toast({ icon: 'share', text: t('shSaf'), sticky: true }); } // Safari asks in two steps, and the second one (point at a window, press the button on it) is easily missed. Only after the browser is asked: the tap must reach it first
function shareHint() {
  let n = 0; try { n = +localStorage.getItem('gc-shh') || 0; localStorage.setItem('gc-shh', String(n + 1)); } catch {} if (n >= 4 || !S.annotOn) return; // (the first four times)
  S.shHintT = toast({ icon: 'share', text: t('shHint'), dwell: 8000, actions: [{ label: t('shBoard'), run: () => { if (S.sharing) stopShareAsk(openBoard); else openBoard(); } }] });
}
function wholeScreenNote() { if (S.shareOver) return; const surf = S.screenTrack?.getSettings?.().displaySurface; if (surf !== 'monitor' || S.monNote) return; S.monNote = true; afterHostNote(() => S.sharing && (shHintOff(), toast({ icon: 'alert', text: t('shMon'), dwell: 9000, actions: [{ label: t('shOther'), primary: true, run: () => startShare() }] }))); } // (replaces the choose-a-window hint: it is the same advice, said better now that the whole screen is chosen)
function otherPresenter() { // somebody else is presenting a lesson page or a board right now: their name, else ''
  const own = AN?.sess?.owner; if (AN?.sess && own && own !== S.id) return dispName(own) || peers.get(own)?.name || '?';
  const sh = [...peers.values()].find((p) => !p.gone && shReal(p)); return sh ? dispName(sh.id) || sh.name || '?' : '';
}
function shareAsk(who) { // a second share over a lesson never replaces it silently: say so, and let them choose
  S.shareAsk && dismiss(S.shareAsk, true);
  S.shareAsk = toast({ icon: 'alert', text: t(AN?.sess?.kind === 'board' ? 'shareOverB' : 'shareOver', { name: who }), dwell: 10000, actions: [{ label: t('shareOverYes'), primary: true, run: () => { S.shareAsk = null; S.shareOver = true; startShare(); } }, { label: t('shareOverNo'), run: () => { S.shareAsk = null; } }] });
}
// Somebody who starts a share or a board without being the host (the room was opened by somebody else before them) hears once who the host is: they cannot protect the room or remove people. A plain call never shows this.
function hostNote() { // once: "you do not own this room", with the way out (a new link). It is shown ALONE: the other first-share notices wait for it (see afterHostNote)
  if (S.hostNoted || !S.hostId || S.hostId === S.id || S.cr || !peers.get(S.hostId)) return null; S.hostNoted = true; S.hostNoteUntil = Date.now() + 14000;
  return toast({ icon: 'alert', html: `<b>${esc(t('notOwner'))}</b> ${esc(t('hostNote', { name: dispName(S.hostId) || peers.get(S.hostId).name }))}`, dwell: 14000, actions: [{ label: t('newLink'), primary: true, run: newLinkMove }, { label: t('gotIt') }] });
}
const afterHostNote = (fn) => { const w = (S.hostNoteUntil || 0) - Date.now(), r = S.room; if (w > 0) setTimeout(() => { if (S.live && S.room === r) fn(); }, w + 400); else fn(); }; // first-share notices queue behind the host note instead of stacking over it
async function newLinkMove() { // a fresh room for the person who leads: the link is copied, they leave this room and wait in the new one's lobby (whoever opens it first owns it)
  const room = newRoomId(), url = roomLink(room); let copied = false; try { await navigator.clipboard.writeText(url); copied = true; } catch {}
  const go = () => { leave(false); goRoom(room); toast({ icon: copied ? 'check' : 'alert', text: t(copied ? 'newLinkCopied' : 'newLinkNo', { url }), dwell: 14000, ...(copied ? {} : { sticky: true, actions: [{ label: t('gotIt') }] }) }); };
  if (S.sharing) stopShareAsk(go); else go();
}
$('#bShare').onclick = () => { if (S.sharing) return void (performance.now() - S.shAt > 1500 && stopShareAsk()); /* (an impatient second press, made while the window was still being chosen, ended the share at once) */ const who = otherPresenter(); if (who) return shareAsk(who); S.shareOver = false; gameAsk(() => { if (!IS_SAFARI) { hostNote(); afterHostNote(shareHint); } startShare(); }); };
$('#bLeave').onclick = () => (S.simple ? ask('simpleLeaveT', '', 'simpleLeaveY', 'simpleLeaveN', () => leave()) : leave()); // one tap; the ended screen ignores input for 600 ms, so a double tap cannot fall through
function byHand(host, text, k = 'copyHere') { // the browser would not copy: the whole text stands in a field, chosen already, in the sheet where the key was pressed
  let b = $('.iv-hand', host); if (!b) { b = document.createElement('div'); b.className = 'iv-hand'; b.setAttribute('role', 'alert'); host.insertBefore(b, $(':scope > .btn', host)); }
  b.innerHTML = `<p class="iv-p">${esc(t(k))}</p><p class="iv-url is-hand" translate="no">${esc(text)}</p>`; b.scrollIntoView({ block: 'nearest' }); getSelection().selectAllChildren(b.lastChild);
}
async function copyLink(btn, share) {
  const url = roomLink(S.room);
  if (share && navigator.share) { try { await navigator.share({ url, title: 'Glass' }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); swapLabel(btn); live(t('liveCopied')); } // the label is the feedback; no toast
  catch { const m = await ivLoad(); if (!S.live) return; if (!m) return void toast({ kind: 'err', icon: 'alert', text: t('copyFail'), sticky: true, actions: [{ label: t('gotIt') }] }); // the browser refuses: the whole address, chosen already, waits in the invitation to be copied by hand
    m.byHand(); if (open?.name !== 'invite') { m.open(); openOverlay('invite', btn.isConnected && btn.offsetParent ? btn : $('#copyLink')); } m.pick(); }
}
// "Пригласить": a computer copies the link at once and shows the QR code beside it; a phone gets one sheet with the same (public/invite.js). Without the module the key does what it always did.
let IV = null, ivP = null;
const ivLoad = () => (ivP ||= Promise.all([part('/invite.js?v=1'), cssLoad('/invite.css?v=1')]).then(([m]) => { addStrings(m.STR);
  IV = m.createInvite({ $, t, esc, svg, send: wsSend, url: () => roomLink(S.room), copy: copyLink, share: isTouch() && !!navigator.share, canMove: () => !IS_MOBILE && !isTouch() && S.entered, sharing: () => S.sharing, rec: () => !!S.rec, pages: () => AN?.sess?.kind === 'board' && !peers.size && AN.order.some((p) => p.bg), refit: () => { if (open?.name === 'invite' && open.kind === 'pop') placePop(open.el, open.trigger); } }); OVER.invite = '#invitePop'; return IV; })
  .catch((e) => { console.warn('invite', e); ivP = null; staleProbe('/invite.js?v=1'); return null; }));
async function invite(btn, byKey) {
  const touch = isTouch(); if (!touch && btn.id !== 'waitQr' && open?.name !== 'invite') copyLink(btn); const m = await ivLoad(); if (!m) return touch ? copyLink(btn, true) : undefined; if (!S.live || !btn.isConnected) return;
  if (open?.name !== 'invite') m.open(); openOverlay('invite', btn, byKey);
}
$('#waitQr').onclick = (e) => invite($('#waitQr'), e.detail === 0); $('#copyLink').onclick = (e) => invite($('#copyLink'), e.detail === 0); $('#waitCopy').onclick = () => copyLink($('#waitCopy'), false); $('#waitShare').onclick = () => copyLink($('#waitCopy'), true); { const can = isTouch() && !!navigator.share; $('#waitShare').hidden = !can; $('#waiting').classList.toggle('can-share', can); for (const b of [$('#waitShare'), $('#waitCopy')]) b.classList.toggle('wait-main', can === (b.id === 'waitShare')); } // where the device sends links by itself (a phone, a tablet), sending is the main key and copying the second; on a computer copying comes first
$('#hideUi').onclick = () => hideUiNow();

// ---------------- reactions, hand, More ----------------
const REACTIONS = ['❤️', '😂', '👏', '🔥', '🎉', '👍', '😮'];
$$('.emoji-row').forEach((row) => { const mi = row.closest('[role="menu"]') ? ' role="menuitem"' : ''; row.innerHTML = REACTIONS.map((e) => `<button type="button" data-e="${e}" data-stk="${e}" aria-label="${esc(stkName(e))}"${mi}>${stk(e, '', true)}</button>`).join(''); }); // (drawn stickers; on the wire a reaction stays an emoji)
const relabelStk = () => { for (const b of $$('[data-stk]')) b.setAttribute('aria-label', stkName(b.dataset.stk)); };
function setHand(up) { S.hand = up; broadcastState(); updateControls(); live(t(up ? 'liveHandUp' : 'liveHandDown')); }
$('#handBtn').onclick = () => setHand(!S.hand);
$('#mHand').onclick = () => { setHand(!S.hand); closeOverlay(); };
$('#bReact').onclick = (e) => openOverlay('react', $('#bReact'), e.detail === 0);
$('#bChat').onclick = (e) => openOverlay('chat', $('#bChat'), e.detail === 0);
$('#bMore').onclick = (e) => { updateControls(); $('#mChat').hidden = kindOf($('#morePop')) !== 'sheet' && !!$('#bChat').offsetParent; /* (it stands in the dock already; on a phone the sheet covers the dock) */ openOverlay('more', $('#bMore'), e.detail === 0); };
$('#mChat').onclick = (e) => reopen('chat', e.detail === 0);
$('#mSettings').onclick = (e) => reopen('settings', e.detail === 0);
$('#mFx').onclick = (e) => reopen('fx', e.detail === 0);
$('#mZoom').onclick = (e) => reopen('zoom', e.detail === 0);
$('#mStats').onclick = (e) => reopen('stats', e.detail === 0);
$('#mProtect').onclick = (e) => reopen('protect', e.detail === 0);
const closeMoreSoon = () => setTimeout(() => { if (open?.name === 'more') closeOverlay(); }, 160); // the switch is seen moving, then the menu goes
$('#mCaps').onclick = () => { S.caps ? stopCaps() : startCaps(); $('#caps').hidden = !S.caps; updateControls(); closeMoreSoon(); };
$('#mRec').onclick = () => { S.rec ? stopRec() : startRec(); updateControls(); closeMoreSoon(); };
$('#mPip').onclick = () => { closeOverlay(true); togglePip(); };
$('#mBoard').onclick = async () => { closeOverlay(true); if (AN?.sess?.kind === 'board') { if (AN.canClose()) boardClose(); return; } gameAsk(() => { hostNote(); openBoard(); }, true); };
$('#mFit').onclick = () => { const m = mainTile(); if (m) setFit(m, fitNext(m)); closeMoreSoon(); };
$('#mView').onclick = () => { closeOverlay(); flip(flowEls(), () => { S.view = S.view === 'grid' && !S.pin ? 'speaker' : 'grid'; S.pin = null; layout(); }); updateControls(); };
$('#mSnap').onclick = async () => { const all = $('#mSnap').dataset.k === 'all'; closeOverlay(all, all); if (all) { const p = await photoLoad(); if (!p) noLoad(); else if (!p.start()) toast({ kind: 'err', icon: 'alert', text: t('gmNoLoad'), dwell: 4000 }); return; } const pick = tiles.get(S.pin) || mainTile() || tiles.get(S.activeId) || [...tiles.values()].find((x) => !x.isSelf && x.video.videoWidth) || tiles.get('self'); if (pick) takeSnapshot(pick.id); };
function floatEmoji(fromId, emojiChar) { // the one sanctioned playful moment: from the sender's tile, transform and opacity only, at most six in the air
  const layer = $('#reactLayer'); if (layer.childElementCount >= 6) return;
  const tl = tiles.get(fromId === S.id ? 'self' : fromId), c = $('#callMain').getBoundingClientRect(), r = tl?.el.getBoundingClientRect() || c;
  const s = document.createElement('span'), src = stkSrc(emojiChar); s.className = 'float-emoji';
  s.style.setProperty('--x', r.left - c.left + r.width / 2 - 17 + 'px'); s.style.setProperty('--y', r.top - c.top + r.height / 2 - 17 + 'px'); s.style.setProperty('--dx', Math.round(Math.random() * 40 - 20) + 'px');
  const fly = () => { if (s.isConnected || layer.childElementCount >= 6) return; layer.appendChild(s); setTimeout(() => s.remove(), RM.matches ? 1600 : 2300); };
  if (!src) { s.textContent = emojiChar; return fly(); } const i = new Image(); i.alt = ''; i.className = 'stk'; i.src = src; s.append(i); i.decode().then(fly, fly); // (it takes off when it is there: the first one of a kind is 6 KB)
}

// ---- calm UI: the panels leave after 3.5 s of stillness so the picture is all you see; any movement, tap or key brings them back. Hidden chrome is inert.
let idleTimer = null; const IDLE_MS = 3500;
const uiPinned = () => window.__noIdle || S.simple || !S.autoHide || !!open || tiles.size < 2 || gameOn() || FM?.on() || (deskMode ? !S.deskTight : S.sharing || !!AN?.drawing || AN?.sess?.kind === 'board') || knockPending() || (!isTouch() && !!$('.chrome:hover')) || (!!document.activeElement?.closest?.('.chrome') && document.activeElement.matches(':focus-visible'));
function setIdle(on) { const c = $('#call'); c.classList.toggle('idle', on); c.classList.remove('calm'); if (on) // (unseen and out of the way of taps, but never taken from a keyboard or a screen reader: the microphone and Leave are always there for them; focus brings everything back)
    { hideTip(); $('#dock').classList.remove('gliding'); setTimeout(() => { const a = document.activeElement; if (c.classList.contains('idle') && a?.closest('.chrome')) a.blur(); }); /* (a key pressed long ago does not hold the panels) */ } }
function hideUiNow() { if ($('#call').hidden) return; closeOverlay(true); S.focusMode = true; clearTimeout(idleTimer); setIdle(true); } // (closing a panel wakes the panels up: first that, then the hiding)
function wakeUI(e) {
  const c = $('#call'); if (!c || c.hidden) return;
  if (S.deskTight && AN?.down && c.classList.contains('idle')) return; // while a stroke is down the dock stays away
  if (S.focusMode) { if (e && e.type === 'pointermove') return; S.focusMode = false; }
  if (c.classList.contains('idle')) setIdle(false); if (!(e?.type === 'pointermove' && AN?.down)) c.classList.remove('calm'); idleSoon();
}
function idleSoon() { clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (!uiPinned()) return setIdle(true); calm(); idleSoon(); }, IDLE_MS); }
// where the panels have to stay (a group with a card, a share, a board) they grow dim while somebody talks, in a lesson more; at full strength again with the first touch, move, key or focus. Never while your microphone is off, something is recorded, a menu is open or somebody knocks, and never in the simple view
const calmOk = () => !window.__noIdle && S.autoHide && !S.simple && !open && S.micOn && !!S.audioTrack && $('#recFlag').hidden && !knockPending() && !$('.chrome:hover') && !document.activeElement?.closest?.('.chrome') && peers.size > 0;
function calm() { const c = $('#call'), now = performance.now(); c.classList.toggle('calm', calmOk() && (c.classList.contains('calm') || [...tiles.values()].some((x) => x.speaking || now - x.lastLoud < 5000))); }
let idleAtDown = false;
document.addEventListener('pointerdown', () => { idleAtDown = !$('#call').hidden && $('#call').classList.contains('idle'); }, true);
document.addEventListener('click', (e) => { if (idleAtDown) { idleAtDown = false; if (e.target.closest?.('.an-fab, .an-bar, .an-zchip, .an-osel, .an-ted, .dk-lesson, .toast, .chrome')) return; /* (.chrome: hidden keys take no pointer, so this press comes from a screen reader) */ e.stopPropagation(); e.preventDefault(); } }, true); // the tap that wakes the UI must not also pin a tile or press a button
['pointermove', 'touchstart'].forEach((ev) => document.addEventListener(ev, wakeUI, { passive: true }));
document.addEventListener('keydown', (e) => { if (e.code !== 'KeyH') wakeUI(e); });
document.addEventListener('focusin', (e) => { if (e.target.closest?.('.chrome, .zoomctl')) wakeUI(); });
document.addEventListener('click', (e) => { if (e.target.closest?.('.chrome') && $('#call').classList.contains('idle')) wakeUI(); }, true); // (a key pressed through a screen reader: what it did is seen at once)
document.addEventListener('pointerdown', (e) => {
  // by finger: a tap anywhere brings the panels back; a tap on the 1:1 picture while they are up hides them at once
  if (e.pointerType !== 'mouse' && !$('#call').hidden && !open && !$('#call').classList.contains('idle') && e.target.closest?.('.tile.main:not(.selfview)') && !e.target.closest('button, .chip') && !popShut && S.autoHide && !uiPinned()) { S.focusMode = false; clearTimeout(idleTimer); setIdle(true); return; }
  wakeUI(e);
}, { passive: true });
// A list may be drawn anew between the press and the release (somebody comes in, writes, draws): the browser then gives the click to nobody. The same key at the same place gets it.
let press = null; const pressSig = (b) => [b.id, ...[...b.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-tip' && a.name !== 'data-key').map((a) => a.name + '=' + a.value)].filter(Boolean).join();
function released(e) {
  const p = press; if (!p || p.up || (e.pointerId !== undefined && e.pointerId !== p.id)) return; if (p.b.isConnected) { press = null; return; } p.up = true; const x = e.clientX ?? p.x, y = e.clientY ?? p.y;
  setTimeout(() => { if (press !== p) return; press = null; const home = p.up2.find((n) => n.isConnected), n = document.elementFromPoint(x, y)?.closest('button'); if (n && home && home !== document.body && home !== toastBox && home.contains(n) && !n.disabled && pressSig(n) === p.sig) n.click(); }, p.touch ? 380 : 0); // (after a touch the browser may still send a click of its own)
}
addEventListener('pointerdown', (e) => {
  const b = e.isPrimary && e.button === 0 ? e.target.closest?.('button') : null, sig = b ? pressSig(b) : ''; press = null; if (!sig) return; const up2 = []; for (let n = b.parentElement; n; n = n.parentElement) up2.push(n);
  press = { b, sig, up2, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; if (press.touch) b.addEventListener('touchend', () => released({}), { once: true, passive: true }); // (iOS goes on talking to the element that is gone)
}, true);
addEventListener('pointerup', released, true); for (const x of ['pointercancel', 'click']) addEventListener(x, () => { press = null; }, true);
const KEY_OWN = ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Delete', 'Backspace'];
function keyTaken(e) { // a menu, a list or a key that has the focus gets these before the board does (Enter on "Отмена" is not a new text on the page, the arrows of a menu do not push a sticker). Esc closes what lies on top; the chat that stands beside the page stays while one draws
  if (e.key === 'Escape') return !!open && (open.kind !== 'panel' || open.el.contains(document.activeElement));
  if (!KEY_OWN.includes(e.key)) return false; const a = document.activeElement; if (!a || a === document.body) return false; if (open && open.el.contains(a)) return true;
  return (e.key === 'Enter' || e.key === ' ') && !byMouse && a.matches('button, a[href], summary, [role="button"], [role="switch"]');
}
addEventListener('keydown', (e) => { // somebody types without looking and the field goes away under their hands (the teacher has turned the page, drawing was switched off): the rest of the word is no shortcut (it switched the microphone off and raised a hand). Its keys go nowhere until the keyboard has rested for a moment
  if (e.target.closest?.('input:not([type="range"]), textarea, [contenteditable]')) { typedIn = ['Escape', 'Enter', 'Tab'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey ? null : e.target; typedAt = performance.now(); return; } if (!typedIn) return;
  if (typedIn.isConnected && typedIn.getClientRects().length || performance.now() - typedAt > 1200 || e.ctrlKey || e.metaKey || e.key === 'Escape') { typedIn = null; return; } typedAt = performance.now(); e.preventDefault(); e.stopImmediatePropagation();
}, true); addEventListener('pointerdown', () => { typedIn = null; }, true);
addEventListener('keydown', (e) => { // shortcuts are bound to the physical key, so they work on the Russian layout; never animated
  if ($('dialog[open]')) return; // (a question has every key to itself)
  if (AN && !S.simple && document.body.dataset.view === 'call' && !keyTaken(e) && AN.key(e)) { e.preventDefault(); return; } // drawing: D, Esc, Ctrl+Z and the tool letters
  if (e.key === 'Tab' && !e.shiftKey && AN?.sess && !AN.drawing && document.body.dataset.view === 'call' && (!document.activeElement || document.activeElement === document.body || document.activeElement.id === 'call')) { const f = $('.an-fab'); if (f && f.offsetParent) { e.preventDefault(); f.focus(); return; } } // while a share is on and drawing is allowed, the first Tab lands on "Рисовать"
  if (e.key === 'Escape') { if ((!open || document.activeElement?.closest?.('#gmAsk, #fmAsk')) && (GM?.esc() || FM?.esc())) { e.preventDefault(); return; } if (chatEsc()) { e.preventDefault(); return; } if (ownFull && !open) return fullOff(); if (open) { open.byKey = true; closeOverlay(); } hideTip(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input:not([type="range"]), textarea, select')) return; // (a slider takes the arrows only)
  if (GM?.key(e)) { e.preventDefault(); return; } // ("Угадай слово" from a keyboard: a letter is a letter)
  if (e.repeat) return; const view = document.body.dataset.view, inCall = view === 'call', fine = !isTouch(), click = (id) => $(id).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  if (view === 'lobby' && !S.live) { if (e.code === 'KeyM') { e.preventDefault(); click('#pvMic'); } else if (e.code === 'KeyV') { e.preventDefault(); click('#pvCam'); } return; }
  if (!inCall) return; if (S.simple && !['KeyM', 'KeyV'].includes(e.code) && !(e.code === 'KeyL' && e.shiftKey)) return;
  switch (e.code) {
    case 'KeyM': click('#bMic'); break;
    case 'KeyV': click('#bCam'); break;
    case 'KeyS': if (fine && !$('#bShare').hidden) click('#bShare'); break;
    case 'KeyR': if (fine) openOverlay('react', $('#bReact'), true); break;
    case 'KeyC': openOverlay('chat', fine ? $('#bChat') : $('#bMore'), true); break;
    case 'KeyH': if ($('#call').classList.contains('idle')) { S.focusMode = false; wakeUI(); } else hideUiNow(); break;
    case 'KeyY': setHand(!S.hand); break;
    case 'KeyB': if (!deskMode) return; deskFold(); break; // fold the panel of a share or a board
    case 'KeyF': if (deskMode) { deskFull(); break; } else { const m = mainTile(); if (m) setFit(m, fitNext(m)); break; }
    case 'KeyL': if (e.shiftKey) click('#bLeave'); break;
    default: return;
  }
  e.preventDefault();
});

// ---------------- chat ----------------
function setUnread(n) { S.unread = n; for (const b of [$('#chatBadge'), $('#moreBadge'), $('#mChatBadge')]) { b.hidden = !n; b.textContent = n > 99 ? '99+' : n; } const say = (k, on) => t(k) + (n && on ? ', ' + t('unrA', { n }) : ''); $('#bChat').setAttribute('aria-label', say('chat', true)); $('#bMore').setAttribute('aria-label', say('moreBtn', isTouch())); } // (the number is part of the name: a reader of the screen says the name only)
const hhmm = (ts) => { try { return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', hour12: false }).format(ts ? new Date(ts) : new Date()); } catch { return ''; } };
const CHAT_REACTS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const CHAT_EMOJI = [...CHAT_REACTS, '🙏', '🎉', '😍', '🤔', '👏', '😊', '😅', '🙌', '💯', '✅', '👀', '😎', '🥳', '🤝', '😭', '😡', '💪', '🤗']; // 24, the same set for reactions and for the composer
const chatLog = $('#chatLog'), chatIn = $('#chatInput');
{ let h = 0, top = 0; chatLog.addEventListener('scroll', () => { if (chatLog.clientHeight === h) top = chatLog.scrollTop; }, { passive: true }); new ResizeObserver(() => { const n = chatLog.clientHeight; if (h && n && n !== h) chatLog.scrollTop = top + h - n; top = chatLog.scrollTop; h = n; }).observe(chatLog); chatLog.keep = () => { top = chatLog.scrollTop; h = chatLog.clientHeight; }; } /* (a list that grows at its end is moved by the browser itself: a "scroll" at another height is that, not a finger) */ // the keyboard opens, the field grows: the last messages stay in sight
const chatMsgs = new Map(); // message number -> { id, from, name, text, ts, re, rq, ed, del }
const chatRx = new Map(); // message number -> Map(emoji -> Set(peer ids))
const chatTyping = new Map(); // peer id -> { name, until }
const chat = { reply: 0, edit: 0, stash: '', last: null, day: '', firstUnread: null, typedAt: 0, mention: null, typT: 0 };
const firstLine = (s, n = 80) => String(s).split('\n')[0].slice(0, n);
const plainOf = (m) => (m.file ? m.file.name : m.img ? t('attImg') : m.text), noClip = (s) => String(s || '').replace(/^(?:📎|📷) /u, ''); // what a message says when it is not shown as text (quotes, reply chip, labels, toasts)
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentionsMe = (text) => !!S.name && new RegExp('(^|[^\\p{L}\\p{N}_])@' + reEsc(S.name) + '(?![\\p{L}\\p{N}_])', 'iu').test(text);
const URL_RE = /https?:\/\/(?:(?!\p{Extended_Pictographic})[^\s<>"'`])+/giu; // (a sign right behind a link is not part of it: the key of the signs adds no space)
// a link is shown the way a person reads it: Cyrillic path and query instead of %D0%.., a Russian domain instead of xn--..; the href stays the exact address. A name that mixes alphabets (a look-alike trick) keeps its xn-- form.
function punyDecode(inp) {
  const out = [], base = 36; let n = 128, i = 0, bias = 72; let b = inp.lastIndexOf('-'); if (b < 0) b = 0; for (let j = 0; j < b; j++) out.push(inp.charCodeAt(j));
  const adapt = (d, np, first) => { d = first ? Math.floor(d / 700) : d >> 1; d += Math.floor(d / np); let k = 0; for (; d > 455; k += base) d = Math.floor(d / 35); return k + Math.floor(36 * d / (d + 38)); };
  for (let idx = b > 0 ? b + 1 : 0; idx < inp.length;) { const oi = i; for (let w = 1, k = base; ; k += base) { if (idx >= inp.length) throw new Error('p'); const c = inp.charCodeAt(idx++), dg = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base; if (dg >= base) throw new Error('p'); i += dg * w; const tt = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (dg < tt) break; w *= base - tt; } const len = out.length + 1; bias = adapt(i - oi, len, oi === 0); n += Math.floor(i / len); i %= len; out.splice(i++, 0, n); }
  return String.fromCodePoint(...out);
}
function niceHost(h) {
  try { return h.split('.').map((l) => { if (!/^xn--/i.test(l)) return l; const d = punyDecode(l.slice(4).toLowerCase()); return (/\p{Script=Latin}/u.test(d) && /\p{Script=Cyrillic}/u.test(d)) || (/^[аысԁеԍһіюјӏорԗԛѕԝхуъьҽпгѵѡ0-9-]+$/.test(d) && /^[a-z]+$/i.test(h.split('.').pop())) ? l : d; }).join('.'); } catch { return h; } // (a name made only of letters that look Latin, under a Latin ending, is a trick as well)
}
function niceTail(x) { return x.replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { const d = decodeURIComponent(m); return /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\/?#&=%+]/.test(d) ? m : d; } catch { return m; } }); } // (only plain letters and spaces are decoded: an escaped / ? # & = stays escaped, and so does a broken sequence)
const STK_RE = /\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}\ufe0f?)*/gu;
const signs = (s) => esc(s).replace(STK_RE, (m) => (hasStk(m) ? `<img class="stk in-txt" src="${stkSrc(m)}" alt="${m}" width="128" height="128" draggable="false" decoding="async">` : m)); // the same for a line of a message shown elsewhere (a toast, a quote)
function richText(box, text) { // plain text, links and @mentions, all built as text nodes: nothing here is ever parsed as HTML
  box.textContent = '';
  const names = [...new Set([S.name, ...[...peers.values()].map((p) => p.name)].filter(Boolean))].sort((a, b) => b.length - a.length);
  const men = names.length ? new RegExp('@(' + names.map(reEsc).join('|') + ')(?![\\p{L}\\p{N}_])', 'giu') : null;
  const drawn = (s) => { let i = 0; for (const m of s.matchAll(STK_RE)) { if (!hasStk(m[0])) continue; const im = new Image(128, 128); im.className = 'stk in-txt'; im.src = stkSrc(m[0]); im.alt = m[0]; im.title = stkName(m[0]); im.draggable = false; im.decoding = 'async'; box.append(s.slice(i, m.index), im); i = m.index + m[0].length; } box.append(s.slice(i)); }; // (the alternative text is the sign itself: a copied sentence stays what was typed)
  const plain = (s) => {
    if (!s) return; if (!men) return drawn(s); let i = 0;
    for (const mm of s.matchAll(men)) { if (mm.index > 0 && /[\p{L}\p{N}_]/u.test(s[mm.index - 1])) continue; const sp = document.createElement('span'); sp.className = 'mention' + (mm[1].toLowerCase() === S.name.toLowerCase() ? ' me' : ''); sp.textContent = mm[0]; drawn(s.slice(i, mm.index)); box.append(sp); i = mm.index + mm[0].length; }
    drawn(s.slice(i));
  };
  let i = 0;
  for (const mm of text.matchAll(URL_RE)) {
    let raw = mm[0]; while (/[.,;:!?'"»”’…—–\]}]$/.test(raw) || (raw.endsWith(')') && raw.split(')').length > raw.split('(').length)) raw = raw.slice(0, -1);
    let u; try { u = new URL(raw); } catch { continue; } if (u.protocol !== 'http:' && u.protocol !== 'https:' || !u.hostname) continue;
    const a = document.createElement('a'), shown = niceHost(u.host) + niceTail((u.pathname + u.search + u.hash).replace(/^\/$/, ''));
    a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; for (const x of (shown.length > 40 ? shown.slice(0, 39) + '…' : shown).match(/[^/?&=]*[/?&=]|[^/?&=]+/g) || []) a.append(x, document.createElement('wbr')); /* (a long address breaks behind a stroke, not inside a word) */ a.title = u.href;
    plain(text.slice(i, mm.index)); box.append(a); i = mm.index + raw.length;
  }
  plain(text.slice(i));
}
function quoteEl(m) { // the quoted message above a reply; a tap jumps to the original
  const b = document.createElement('button'); b.type = 'button'; b.className = 'quote'; b.dataset.re = m.re; b.append(document.createElement('b'), document.createElement('span')); b.lastChild.dir = 'auto'; b.setAttribute('aria-label', t('quoteGo')); paintQuote(b, m); return b;
}
function paintQuote(b, m) {
  const o = chatMsgs.get(+b.dataset.re), rq = m.rq || {}; b.firstChild.textContent = o ? (o.from === S.id ? t('you') : o.name) : rq.n || ''; b.lastChild.innerHTML = signs(o ? (o.del ? t('msgDeleted') : firstLine(plainOf(o))) : rq.t === '📷 Изображение' ? t('attImg') : noClip(rq.t));
  b.firstChild.style.setProperty('--who', o && o.from !== S.id ? `var(--p-${hueOf(o.from)})` : ''); b.classList.toggle('gone', !!o?.del);
}
function msgEl(m, mine) {
  const el = document.createElement('div'); el.className = 'msg new' + (mine ? ' own' : '');
  el.innerHTML = `<span class="who"><b${mine ? '' : ` style="--who:var(--p-${hueOf(m.from)})"`}>${esc((mine ? t('you') : m.name) || '')}</b><time>${hhmm(m.ts)}</time><i class="ed" hidden>${esc(t('edited'))}</i></span><span class="line"><span class="txt"></span><button type="button" class="mk" aria-expanded="false"></button></span><span class="rxs"></span>`;
  el.querySelector('.txt').textContent = m.text;
  el.dataset.mid = m.id; el.querySelector('.mk').innerHTML = svg('dots-v', 'ic-s'); if (m.img || m.file) el.classList.add('mmedia'); if (m.re) el.querySelector('.who').after(quoteEl(m));
  if (!mine) { const z = peers.get(m.from)?.state?.tz; if (window.Hour && Number.isInteger(z) && Math.abs(z) <= 840 && Hour.of(z).light !== Hour.of(Hour.mine()).light) Hour.put(el.querySelector('.txt'), Hour.of(z)); } // (it is day there and night here, or the other way round: their words come in the sky they were written under)
  paintMsg(el); return el;
}
function paintMsg(el) { // text, edited flag, deleted state: everything that can change after the message arrived
  if (typeof el === 'number') el = chatLog.querySelector(`.msg[data-mid="${el}"]`); const m = el && chatMsgs.get(+el.dataset.mid); if (!m) return;
  const tx = el.querySelector('.txt'), mk = el.querySelector('.mk'), media = !m.del && !!(m.img || m.file); el.classList.toggle('deleted', m.del); el.classList.toggle('mmedia', media); el.classList.toggle('mentioned', m.from !== S.id && !m.del && !media && mentionsMe(m.text));
  if (m.del) { tx.className = 'txt'; delete tx.dataset.built; tx.removeAttribute('style'); delete tx.dataset.sky; tx.removeAttribute('dir'); tx.textContent = t('msgDeleted'); el.querySelector('.rxs').textContent = ''; el.querySelector('.msg-menu')?.remove(); el.classList.remove('sel'); mk.hidden = true; el.querySelector('.quote')?.remove(); }
  else { if (m.file) paintFile(tx, m); else if (m.img) paintImg(tx, m); else { const big = hasStk(m.text) && m.text.trim().length <= 8; tx.classList.toggle('is-stk', big); tx.dir = 'auto'; if (big) { tx.innerHTML = stk(m.text); tx.firstChild.alt = stkName(m.text); } else richText(tx, m.text); } mk.setAttribute('aria-label', t('msgMenu') + ': ' + firstLine(plainOf(m), 50)); }
  el.querySelector('.ed').hidden = !m.ed || m.del;
}
function paintQuotes(id) { for (const b of $$(`.quote[data-re="${id}"]`, chatLog)) paintQuote(b, chatMsgs.get(+b.closest('.msg').dataset.mid) || {}); }
// One reaction per person per message (the server decides and says what came out: 'chat-rx'). chatRx keeps who has which emoji; the chips are reconciled by emoji, so a chip that stays does not blink.
const myRx = (id) => { for (const [e, who] of chatRx.get(id) || []) if (who.has(S.id)) return e; return ''; };
function renderRx(id) {
  const el = chatLog.querySelector(`.msg[data-mid="${id}"]`); if (!el) return; const box = el.querySelector('.rxs'), r = chatRx.get(id), mine = myRx(id);
  const atEnd = !chatLog.hidden && chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 8, want = r ? [...r].filter(([, who]) => who.size) : [];
  const have = new Map([...box.children].map((c) => [c.dataset.rx, c]));
  for (const [e, c] of have) if (!want.some(([x]) => x === e)) { c.remove(); have.delete(e); }
  want.forEach(([e, who], i) => {
    let c = have.get(e); if (!c) { c = document.createElement('button'); c.type = 'button'; c.className = 'rx'; c.dataset.rx = e; c.innerHTML = '<span></span><span class="tnum"></span>'; if (hasStk(e)) c.firstChild.innerHTML = stk(e); else c.firstChild.textContent = e; c.classList.add('in'); }
    c.setAttribute('aria-pressed', String(e === mine)); c.setAttribute('aria-label', stkName(e) + ' ' + who.size); c.lastChild.textContent = who.size;
    if (box.children[i] !== c) box.insertBefore(c, box.children[i] || null);
  });
  for (const b of $$('.msg-menu [data-rxp]', el)) b.setAttribute('aria-pressed', String(b.dataset.rxp === mine));
  if (atEnd) chatLog.scrollTop = chatLog.scrollHeight; // the row grows under the last message: the log stays at its end
}
function setRx(id, from, emoji) { // `from` now has `emoji` (or nothing) on message `id`: whatever it had before goes
  let r = chatRx.get(id); if (!r) chatRx.set(id, (r = new Map()));
  for (const [e, who] of [...r]) if (who.delete(from) && !who.size) r.delete(e);
  if (emoji) { let who = r.get(emoji); if (!who) r.set(emoji, (who = new Set())); who.add(from); }
  if (!r.size) chatRx.delete(id); renderRx(id);
}
function onChatRx(m) { // the server's word: what this person has now (null = nothing). `tog` = the room no longer keeps that message, so the rule is applied to what this page holds
  const id = +m.id; if (!(id > 0) || chatMsgs.get(id)?.del || typeof m.from !== 'string') return;
  let e = typeof m.emoji === 'string' && m.emoji ? m.emoji : null; if (m.tog && e && chatRx.get(id)?.get(e)?.has(m.from)) e = null;
  setRx(id, m.from, e);
}
const onChatReact = (m) => onChatRx({ ...m, tog: 1 }); // an older server still toggles
// ---- the menu under a tapped message: reactions (six, and a bigger set behind "…") and actions
function buildMenu(msg) {
  const m = chatMsgs.get(+msg.dataset.mid), own = m.from === S.id, mn = document.createElement('span'); mn.className = 'msg-menu'; mn.setAttribute('role', 'group'); mn.setAttribute('aria-label', t('msgMenu'));
  const mine = myRx(m.id), btn = (e) => `<button type="button" data-rxp="${e}" aria-label="${esc(stkName(e))}" aria-pressed="${e === mine}">${stk(e, '', true)}</button>`;
  mn.innerHTML = `<span class="rx-pick">${CHAT_REACTS.map(btn).join('')}<button type="button" data-rxmore aria-expanded="false" aria-label="${esc(t('rxMore'))}">…</button></span><span class="rx-more" hidden>${CHAT_EMOJI.map(btn).join('')}</span>`
    + `<span class="acts"><button type="button" data-act="reply">${svg('reply', 'ic-s')}${esc(t('actReply'))}</button>` + (m.img || m.file ? (m.img?.url && !m.file ? `<button type="button" data-act="save">${svg('download', 'ic-s')}${esc(t('actSave'))}</button>` : '') : `<button type="button" data-act="copy">${svg('copy', 'ic-s')}${esc(t('actCopy'))}</button>`) + (own ? (m.img || m.file ? '' : `<button type="button" data-act="edit">${esc(t('actEdit'))}</button>`) + `<button type="button" data-act="del" class="danger">${esc(t('actDel'))}</button>` : '') + '</span>';
  msg.append(mn);
}
function closeMenus(focusBack) {
  let was = false; for (const x of $$('.msg.sel', chatLog)) { was = true; x.classList.remove('sel'); const mk = x.querySelector('.mk'); mk?.setAttribute('aria-expanded', 'false'); if (focusBack && x.contains(document.activeElement)) mk?.focus({ preventScroll: true }); x.querySelector('.rx-more')?.setAttribute('hidden', ''); x.querySelector('[data-rxmore]')?.setAttribute('aria-expanded', 'false'); }
  return was;
}
function toggleMenu(msg, byKey) {
  const on = !msg.classList.contains('sel'); closeMenus(); if (!on || msg.dataset.mid == null || msg.classList.contains('deleted')) return;
  if (!msg.querySelector('.msg-menu')) buildMenu(msg);
  msg.classList.add('sel'); msg.querySelector('.mk').setAttribute('aria-expanded', 'true'); placeMenu(msg); if (byKey) msg.querySelector('.msg-menu button').focus({ preventScroll: true });
  msg.querySelector('.msg-menu').scrollIntoView({ block: 'nearest' });
}
function placeMenu(msg) { // the menu floats: below the message, or above it when the log ends before the menu does and there is room
  const mn = msg.querySelector('.msg-menu'); if (!mn) return; mn.classList.remove('up'); const r = mn.getBoundingClientRect(), lr = chatLog.getBoundingClientRect();
  if (r.bottom > lr.bottom - 6 && msg.getBoundingClientRect().top - lr.top >= r.height + 10) mn.classList.add('up');
}
function jumpTo(id) {
  let el = chatLog.querySelector(`.msg[data-mid="${id}"]`); if (!el && chatMsgs.has(+id) && chatEarlier()) el = chatLog.querySelector(`.msg[data-mid="${id}"]`); if (!el) return; el.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' });
  el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1600);
}
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); } catch { const ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
  toast({ icon: 'copy', text: t('copied'), dwell: 1800 }); live(t('copied'));
}
function chatAct(act, msg, b) {
  const id = +msg.dataset.mid, m = chatMsgs.get(id); if (!m) return;
  if (act === 'reply') { closeMenus(); setCtx('reply', id); }
  else if (act === 'copy' && !m.img && !m.file) { closeMenus(true); copyText(m.text); }
  else if (act === 'save' && m.img?.url) { closeMenus(true); const f = 'glass-' + m.id + (IMG_EXT[m.img.mime] || '.jpg'); if (m.img.b && IS_IOS) saveOut(m.img.b, f); else saveUrl(m.img.url, f); } // (an iPhone: the share sheet. In the app on the Home Screen of an iPhone a plain download opens a page without a way back)
  else if (act === 'edit' && m.from === S.id && !m.img && !m.file) { closeMenus(); setCtx('edit', id); }
  else if (act === 'del' && m.from === S.id) {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('actDelSure'); clearTimeout(b._t); b._t = setTimeout(() => { delete b.dataset.sure; b.textContent = t('actDel'); }, 3500); return; } // a second tap confirms
    chatPost({ type: 'chat-del', id }); closeMenus(true);
  }
}
chatLog.addEventListener('click', (ev) => {
  const msg = ev.target.closest('.msg'); if (!msg || ev.target.closest('a, .fail')) return;
  const q = ev.target.closest('.quote'), rx = ev.target.closest('[data-rx],[data-rxp]'), act = ev.target.closest('[data-act]');
  if (q) return jumpTo(+q.dataset.re);
  if (msg.dataset.mid == null) return;
  const ib = ev.target.closest('.img-btn'); if (ib) return openViewer(+msg.dataset.mid, ib);
  const xb = ev.target.closest('[data-xf]'); if (xb) return xfClick(xb.dataset.xf, +msg.dataset.mid, xb);
  if (ev.target.closest('[data-rxmore]')) { const more = msg.querySelector('.rx-more'), on = more.hidden; more.hidden = !on; ev.target.closest('[data-rxmore]').setAttribute('aria-expanded', String(on)); placeMenu(msg); if (on) more.querySelector('button').focus({ preventScroll: true }); msg.querySelector('.msg-menu').scrollIntoView({ block: 'nearest' }); return; }
  if (rx) { if (!wsSend({ type: 'chat-react', id: msg.dataset.mid, emoji: rx.dataset.rx || rx.dataset.rxp })) toast({ icon: 'chat', text: t('wsLost'), dwell: 3000 }); if (rx.dataset.rxp) closeMenus(true); return; }
  if (act) return chatAct(act.dataset.act, msg, act);
  if (ev.target.closest('.mk')) return toggleMenu(msg, ev.detail === 0);
  if (ev.target.closest('.txt') && !String(getSelection()).length) toggleMenu(msg, false); // (a tap on text that is being selected does not pop the menu)
});
// swipe a message to the right (touch): reply
(() => {
  let g = null;
  const end = (reply) => { if (!g) return; const { el, dx } = g; g = null; el.classList.remove('swiping', 'armed'); el.style.removeProperty('--sw'); el.querySelector('.swipe-ic')?.remove(); if (reply && dx > 56) { closeMenus(); setCtx('reply', +el.dataset.mid); } };
  chatLog.addEventListener('pointerdown', (e) => { const el = e.pointerType === 'touch' && e.target.closest('.msg[data-mid]'); if (!el || e.clientX < 28 || el.classList.contains('deleted') || e.target.closest('a, button')) return; /* (the edge of the screen belongs to the phone: there a swipe means back) */ g = { el, x: e.clientX, y: e.clientY, dx: 0, on: null }; });
  chatLog.addEventListener('pointermove', (e) => {
    if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.on === null) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; g.on = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.4; if (!g.on) return end(false); g.el.classList.add('swiping'); g.el.insertAdjacentHTML('afterbegin', svg('reply', 'ic-s swipe-ic')); }
    g.dx = Math.max(0, dx); g.el.style.setProperty('--sw', Math.min(72, g.dx * .6) + 'px'); if (g.dx > 56 !== g.el.classList.contains('armed')) { g.el.classList.toggle('armed'); if (g.dx > 56) Mv.buzz(8); }
  });
  chatLog.addEventListener('pointerup', () => end(true)); chatLog.addEventListener('pointercancel', () => end(false));
})();
// ---- what has gone out and has not been answered yet. A socket can be dead for seconds before the page knows it (a lift, a tunnel, the Wi-Fi left behind), and a server that restarts forgets what was on its way.
// Every message carries a mark (k) and stays here until the server has answered it: the message itself comes back, or 'chat-ok', or 'chat-no'. After a reconnect it goes out again (the server knows the mark and does not say
// it twice). One that takes longer than a second is shown as "being sent"; one the server did not take says so, with a way to try again.
const outbox = new Map(); let outTm = 0; // mark -> { m, thumb, t0, ws, pn, el }
function chatPost(m, thumb) {
  if (m.type === 'chat') m.k = randId(12); else { m.k = 1; if (m.type === 'chat-del') outbox.delete('chat-edit' + m.id); }
  const o = { m, thumb, t0: Date.now(), ws: null, pn: 0, el: null }; outbox.set(m.type === 'chat' ? m.k : m.type + m.id, o); outGo(o); outTick(); return true;
}
function outGo(o) {
  if (!S.ws || S.wsIn !== S.ws || S.ws.readyState !== 1) return; const s = JSON.stringify(o.m), now = Date.now(); S.ws.send(s); o.ws = S.ws; o.pn = S.pingN;
  if (s.length > 20000) { S.wsBusy = Math.max(now, S.wsBusy) + Math.min(45000, s.length / 8); S.busyN = S.pingN; } // (8 KB a second is allowed for, and it is over with the first answer to a ping sent after it)
}
const outFlush = () => { for (const o of outbox.values()) if (o.ws !== S.ws) outGo(o); };
function outHeard() { for (const o of [...outbox.values()]) if (o.ws === S.ws && S.pongN > o.pn) outNo({ k: o.m.k, op: o.m.type, id: o.m.id }); } // (the server has answered a ping sent AFTER the message, so it has seen the message and did not take it)
function outTick() {
  clearTimeout(outTm); if (!outbox.size) return; const now = Date.now(), up = S.wsIn === S.ws && S.ws?.readyState === 1;
  for (const o of outbox.values()) if (o.m.type === 'chat' && (o.el || now - o.t0 > (up ? 1000 : 300))) outShow(o, t(up ? 'msgSending' : 'msgWait'));
  outTm = setTimeout(outTick, 400);
}
function outShow(o, say, again) {
  if (!o.el) {
    const el = (o.el = document.createElement('div')), m = o.m; el._out = o; el.className = 'msg new own failed'; el.innerHTML = `<span class="who"><b>${esc(t('you'))}</b></span><span class="line"><span class="txt" dir="auto"></span></span><span class="fail"><span></span></span>`;
    const tx = el.querySelector('.txt'); if (m.img && o.thumb) { const i = new Image(); i.alt = t('attImg'); i.className = 'out-th'; o.url = i.src = URL.createObjectURL(o.thumb); tx.append(i); } else tx.textContent = m.text || (m.file ? m.file.name : t('attImg'));
    const atEnd = chatLog.hidden || chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 60; showLog(); chat.last = null; chatLog.appendChild(el); if (atEnd) chatLog.scrollTop = chatLog.scrollHeight;
  }
  const f = o.el.querySelector('.fail'); if (f.firstChild.textContent !== say) f.firstChild.textContent = say;
  if (again) { f.setAttribute('role', 'alert'); f.insertAdjacentHTML('beforeend', `<button type="button" data-retry="1">${esc(t('msgRetry'))}</button>`); if (chatLog.lastElementChild === o.el) chatLog.scrollTop = chatLog.scrollHeight; }
}
function outOk(k) { const o = outbox.get(k); if (!o) return; outbox.delete(k); o.el?.remove(); if (o.url) URL.revokeObjectURL(o.url); }
function outNo(m) { // not taken: a message says so on itself, a change of an old one in one line
  const key = m.k && m.k !== 1 ? m.k : m.op + m.id, o = outbox.get(key); if (!o) return; outbox.delete(key);
  if (o.m.type === 'chat') outShow(o, t(m.why === 'many' ? 'msgMany' : 'msgFailed'), m.why !== 'bad'); else if (m.why !== 'done') { if (o.m.type === 'chat-del' && chatMsgs.get(o.m.id)?.file) onChatDel(o.m); else toast({ icon: 'chat', text: t('msgOld'), dwell: 4000 }); } // (a file lives on this page: withdrawing it always works)
}
// A page loaded again for a new version meets a server that was started anew and remembers nothing: the conversation goes along in this tab (the words; the pictures stay behind). Read once, for the same room, within ten minutes.
function chatKeep() {
  try {
    if (!S.live || !chatMsgs.size) return; const msgs = [...chatMsgs.values()].slice(-100).map((h) => ({ id: h.id, from: h.from, name: h.name, text: h.text, ts: h.ts, re: h.re, rq: h.rq, ed: h.ed, del: h.del, file: h.file, img: h.img ? { gone: 1, w: h.img.w, h: h.img.h } : null, rx: [...(chatRx.get(h.id) || [])].map(([e, who]) => [e, [...who]]) }));
    sessionStorage.setItem('gc-chat', JSON.stringify({ r: S.room, t: Date.now(), msgs }));
  } catch {}
}
function chatTake() { try { const k = JSON.parse(sessionStorage.getItem('gc-chat')); sessionStorage.removeItem('gc-chat'); if (k && k.r === S.room && Date.now() - k.t < 600000 && !chatMsgs.size) onChatHistory(k); } catch {} }
addEventListener('pagehide', () => { if (ver.mine && ver.seen && ver.seen !== ver.mine) chatKeep(); });
function outClear() { clearTimeout(outTm); for (const o of outbox.values()) if (o.url) URL.revokeObjectURL(o.url); outbox.clear(); }
// ---- the log
const sysEl = (text, cls) => { const d = document.createElement('div'); d.className = 'sys' + (cls ? ' ' + cls : ''); d.textContent = text; return d; };
function appendLog(el, m) { // day line when the day changes; consecutive messages of one author within two minutes share one header
  const d = new Date(m.ts), key = d.toDateString();
  if (chat.day && chat.day !== key) { let lab = ''; try { lab = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(d); } catch {} chatLog.appendChild(sysEl(lab, 'dayline')); chat.last = null; } chat.day = key;
  if (chat.last && m.from && chat.last.from === m.from && m.ts - chat.last.ts < 120000 && m.ts >= chat.last.ts) el.classList.add('grp'); chat.last = { from: m.from, ts: m.ts };
  chatLog.appendChild(el);
}
// A long chat stays light: only the last CHAT_DOM_MAX messages are drawn; older ones (still in chatMsgs, still searchable) sit behind "Показать ранние" (search and "jump to the quoted message" open them first).
const CHAT_DOM_MAX = 300;
function capLog() {
  if (chat.expanded) return; const els = chatLog.querySelectorAll(':scope > .msg'); if (els.length <= CHAT_DOM_MAX + 20) return; // (hysteresis: trimmed in steps of 20, not on every message)
  const keepFrom = els[els.length - CHAT_DOM_MAX]; let c = chatLog.firstChild; while (c && c !== keepFrom) { const nx = c.nextSibling; if (c.id !== 'chatEarlier') c.remove(); c = nx; }
  if (!$('#chatEarlier')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'chatEarlier'; b.className = 'chat-earlier'; b.onclick = () => chatEarlier(); chatLog.prepend(b); } $('#chatEarlier').textContent = t('chatEarlier');
}
function chatEarlier() { // draw the messages that were collapsed, keeping the view where it is
  const b = $('#chatEarlier'); if (!b) return false; const first = chatLog.querySelector(':scope > .msg[data-mid]'), fid = first ? +first.dataset.mid : Infinity, old = [...chatMsgs.values()].filter((m) => m.id < fid).sort((a, z) => a.id - z.id);
  const frag = document.createDocumentFragment(); let day = '', last = null;
  for (const m of old) { const key = new Date(m.ts).toDateString(); if (day && day !== key) { let lab = ''; try { lab = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(new Date(m.ts)); } catch {} frag.appendChild(sysEl(lab, 'dayline')); last = null; } day = key; const el = msgEl(m, m.from === S.id); if (last && m.from && last.from === m.from && m.ts - last.ts < 120000 && m.ts >= last.ts) el.classList.add('grp'); last = m; frag.appendChild(el); }
  const h0 = chatLog.scrollHeight, t0 = chatLog.scrollTop; b.remove(); chatLog.prepend(frag); for (const m of old) if (chatRx.has(m.id)) renderRx(m.id); chatLog.scrollTop = t0 + chatLog.scrollHeight - h0; chatLog.keep(); /* (the search opens in the same moment and makes the list lower: that is reckoned from here) */ chat.expanded = true; return true;
}
function showLog() { chatLog.hidden = false; $('#chatEmpty').hidden = true; }
function addChat(m, quiet) {
  const id = +m.id, own = m.k && String(m.from) === S.id ? outbox.get(m.k)?.thumb : null; if (m.k && String(m.from) === S.id) outOk(m.k); if (!(id > 0) || chatMsgs.has(id)) return;
  m = { id, from: String(m.from || ''), name: String(m.name || ''), text: String(m.text || ''), ts: +m.ts || Date.now(), re: +m.re > 0 ? +m.re : 0, rq: m.rq && typeof m.rq === 'object' ? { n: String(m.rq.n || ''), t: String(m.rq.t || '') } : null, ed: !!m.ed, del: !!m.del, img: m.del ? null : parseImg(m.img), file: m.del ? null : parseFile(m.file) }; chatMsgs.set(id, m); if (m.img?.u && own && IMG_EXT[own.type]) m.img = { url: URL.createObjectURL(own), b: own, n: own.size, mime: own.type, w: m.img.w, h: m.img.h }; if (m.img?.url) imgBudget(id); else if (m.img?.u) picLoad(); // (one's own picture is here already)
  if (m.from !== S.id && peers.has(m.from)) m.name = uniqName(m.from, m.name);
  const mine = m.from === S.id, shown = open?.name === 'chat', isOpen = shown && !document.hidden, atEnd = chatLog.hidden || chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 60;
  if (chatTyping.delete(m.from)) paintTyping();
  showLog(); const el = msgEl(m, mine); appendLog(el, m); capLog(); if (quiet) { chatLog.scrollTop = chatLog.scrollHeight; return; }
  if (!m.img && !m.file) party(m.text);
  const ment = !mine && !m.img && !m.file && mentionsMe(m.text), note = () => chatNote(m, ment);
  if (isOpen) { if (atEnd || mine) chatLog.scrollTop = chatLog.scrollHeight; else { $('#chatNew').hidden = false; if (ment) { setUnread(S.unread + 1); note(); } } }
  else { if (!shown || atEnd) chatLog.scrollTop = chatLog.scrollHeight; if (!mine) { chat.firstUnread ||= el; setUnread(S.unread + 1); note(); snd('chat'); } }
  searchSoon();
}
function chatNote(m, ment) { // one line about a message while the chat is closed (or, for one that names you, while you read further up)
  const preview = firstLine(plainOf(m).replace(/\s+/g, ' ')), openIt = { label: t('openChat'), run: () => (open?.name === 'chat' ? jumpTo(m.id) : openOverlay('chat', isTouch() ? $('#bMore') : $('#bChat'))) };
  toast({ pic: letterMed(initial(m.name)), tz: peers.get(m.from)?.state?.tz, html: ment ? `<b>${esc(t('mentionToast', { name: m.name }))}</b> ${signs(preview)}` : `<b>${esc(m.name)}:</b> ${signs(preview)}`, dwell: ment ? 7000 : 5000, actions: S.simple ? [] : [openIt], chatNote: true });
}
function onChatHistory(m) { // what was said before we came: no badge, no toast. What was said while the connection was away (chatBack) counts as new: the badge, the line "new" and one notice for all of it
  if (!Array.isArray(m.msgs)) return; const back = S.chatBack, miss = [], isOpen = open?.name === 'chat', top = chatLog.scrollTop, atEnd = chatLog.hidden || chatLog.scrollHeight - top - chatLog.clientHeight < 60; S.chatBack = false;
  for (const h of m.msgs.slice(-100)) {
    if (!h || typeof h !== 'object') continue; const id = +h.id, cur = chatMsgs.get(id);
    const rxFrom = () => { if (h.del) return; const r = new Map(); if (Array.isArray(h.rx)) for (const [e, who] of h.rx) if (typeof e === 'string' && Array.isArray(who)) { const prev = [...r.values()]; r.set(e, new Set(who.map(String).filter((w) => !prev.some((x) => x.has(w))))); } if (r.size) chatRx.set(id, r); else chatRx.delete(id); renderRx(id); }; // the room's tally is the truth (also for a message we already show: a socket that was away may have missed some)
    if (cur) { if (cur.img?.gone && !cur.img.cut && (h.img?.u || h.img?.d)) { cur.img = parseImg(h.img); if (cur.img?.url) imgBudget(id); paintMsg(id); picLoad(); } if (h.del && !cur.del) onChatDel({ id }); else if (h.ed && !cur.del && typeof h.text === 'string' && h.text !== cur.text) onChatEdit({ id, text: h.text }); rxFrom(); continue; }
    addChat(h, true); if (h.del) { const c = chatMsgs.get(id); if (c) { c.del = true; paintMsg(id); } } else if (back && chatMsgs.has(id) && String(h.from) !== S.id) miss.push(id);
    rxFrom();
  }
  if (isOpen && !atEnd) { chatLog.scrollTop = top; if (miss.length) $('#chatNew').hidden = false; }
  if (!miss.length || isOpen) return; const last = chatMsgs.get(miss.at(-1)); chat.firstUnread ||= chatLog.querySelector(`.msg[data-mid="${miss[0]}"]`); setUnread(S.unread + miss.length); chatNote(last, !last.img && !last.file && mentionsMe(last.text));
}
function onChatEdit(m) { const h = chatMsgs.get(+m.id); if (!h || h.del || typeof m.text !== 'string') return; h.text = m.text; h.ed = true; paintMsg(h.id); paintQuotes(h.id); if (chat.edit === h.id) setCtx(''); searchSoon(); }
function onChatDel(m) { const h = chatMsgs.get(+m.id); if (!h || h.del) return; h.del = true; h.text = ''; imgFree(h); if (h.file) xfWithdraw(h.file.id); h.img = h.file = null; if (viewer.id === h.id) closeViewer(); chatRx.delete(h.id); paintMsg(h.id); paintQuotes(h.id); if (chat.edit === h.id || chat.reply === h.id) setCtx(''); searchSoon(); }
function sysLine(text) { chatLog.appendChild(sysEl(text)); chat.last = null; if (!chatLog.hidden && chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 80) chatLog.scrollTop = chatLog.scrollHeight; } // someone came or went (not for a socket that blinks: that is 'peer-away')
function chatReset() { closeViewer(true); searchClose(true); attClear(); xfReset(); outClear(); S.chatBack = false; for (const h of chatMsgs.values()) imgFree(h); chatLog.innerHTML = ''; chatMsgs.clear(); chatRx.clear(); chatTyping.clear(); Object.assign(chat, { reply: 0, edit: 0, stash: '', last: null, day: '', firstUnread: null, mention: null, expanded: false }); chatIn.value = ''; $('#chatCtx').hidden = true; mentionClose(); emoClose(); paintTyping(); syncComposer(); chatLog.hidden = true; $('#chatEmpty').hidden = false; }
function chatOpened() { // unread line at the first message that arrived while the chat was closed
  for (const it of pile.slice()) if (it.o.chatNote) dismiss(it, true); // (the "new message" toast has nothing left to say: the chat is open)
  setUnread(0); $$('.sys.unread', chatLog).forEach((x) => x.remove()); const fu = chat.firstUnread; chat.firstUnread = null;
  if (fu?.isConnected) { fu.classList.remove('grp'); const d = sysEl(t('unreadDiv'), 'unread'); d.setAttribute('role', 'separator'); fu.before(d); chatLog.scrollTop += d.getBoundingClientRect().top - chatLog.getBoundingClientRect().top - 12; }
  else chatLog.scrollTop = chatLog.scrollHeight;
  $('#chatNew').hidden = true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && open?.name === 'chat' && S.unread) chatOpened(); }); // (the chat was open all the time, but nobody was looking)
function chatClosed() { $$('.sys.unread', chatLog).forEach((x) => x.remove()); closeMenus(); mentionClose(); emoClose(); attMenuClose(); if (!$('#chatSearch').hidden) searchClose(true); }
chatLog.addEventListener('scroll', () => { if (chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 40) { $('#chatNew').hidden = true; if (open?.name === 'chat' && S.unread) setUnread(0); } });
$('#chatNew').onclick = () => { chatLog.scrollTop = chatLog.scrollHeight; $('#chatNew').hidden = true; };
// ---- typing
function paintTyping() {
  clearTimeout(chat.typT); const now = Date.now(); for (const [k, v] of chatTyping) if (v.until <= now) chatTyping.delete(k);
  const names = [...chatTyping].map(([k, v]) => peers.get(k)?.name || v.name), a = names.join(', ');
  $('#chatTyping').textContent = !names.length ? '' : names.length === 1 ? t('typing1', { a }) : names.length <= 3 ? t('typingN', { a }) : t('typingMany'); if (chatTyping.size) chat.typT = setTimeout(paintTyping, 600);
}
function onTyping(m) { if (!m.from || m.from === S.id) return; chatTyping.set(m.from, { name: String(m.name || ''), until: Date.now() + 4000 }); paintTyping(); }
// ---- composer
const countEl = $('#chatCount');
function syncComposer() {
  const v = chatIn.value; $('#chatSend').setAttribute('aria-disabled', v.trim() || (att.f && att.ready) ? 'false' : 'true');
  const top = chatLog.scrollTop; chatIn.style.height = 'auto'; chatIn.style.height = Math.min(chatIn.scrollHeight, 124) + 'px'; chatIn.style.overflowY = chatIn.scrollHeight > 124 ? 'auto' : 'hidden'; if (chatLog.scrollTop !== top) chatLog.scrollTop = top; // (while the field is measured it is one line high, the log above it taller: it would be left scrolled back by the difference)
  const left = 1000 - v.length; countEl.hidden = left > 150; countEl.textContent = left; countEl.setAttribute('aria-label', t('charsLeft', { n: left })); countEl.classList.toggle('full', left <= 20);
}
function setCtx(kind, id) { // the chip above the composer: replying to a message, or editing your own
  const wasEdit = !!chat.edit, m = id && chatMsgs.get(id); if (!m) kind = ''; chat.reply = chat.edit = 0;
  if (kind === 'edit') { if (!wasEdit) chat.stash = chatIn.value; chat.edit = id; chatIn.value = m.text; } else if (wasEdit) { chatIn.value = chat.stash; chat.stash = ''; }
  if (kind === 'reply') chat.reply = id;
  const c = $('#chatCtx'); c.hidden = !kind; c.dataset.kind = kind;
  if (kind) { $('#chatCtxWho').textContent = kind === 'edit' ? t('editing') : t('replyTo', { name: m.from === S.id ? t('you') : m.name }); $('#chatCtxText').textContent = firstLine(plainOf(m)); }
  syncComposer(); if (kind) { chatIn.focus({ preventScroll: true }); chatIn.setSelectionRange(chatIn.value.length, chatIn.value.length); }
}
$('#chatCtxX').onclick = () => { setCtx(''); chatIn.focus({ preventScroll: true }); };
function chatEsc() { // Esc closes the smallest thing first; true = it was used here
  if (open?.name !== 'chat') return false;
  if (!$('#chatSearch').hidden) { searchClose(); return true; } if (!$('#attMenu').hidden) { attMenuClose(true); return true; }
  if (chat.mention) { mentionClose(); return true; } if (!$('#emoGrid').hidden) { emoClose(true); return true; }
  if (closeMenus(true)) return true; if (chat.reply || chat.edit) { setCtx(''); chatIn.focus({ preventScroll: true }); return true; } return false;
}
// emoji for the composer
const emoGrid = $('#emoGrid'); emoGrid.innerHTML = CHAT_EMOJI.map((e) => `<button type="button" data-emo="${e}" data-stk="${e}" aria-label="${esc(stkName(e))}">${stk(e, '', true)}</button>`).join('');
function emoClose(focus) { emoGrid.hidden = true; $('#chatEmo').setAttribute('aria-expanded', 'false'); if (focus) $('#chatEmo').focus({ preventScroll: true }); }
$('#chatEmo').onclick = () => { if (emoGrid.hidden) { mentionClose(); emoGrid.hidden = false; $('#chatEmo').setAttribute('aria-expanded', 'true'); if (!isTouch()) emoGrid.querySelector('button').focus({ preventScroll: true }); } else emoClose(); };
emoGrid.addEventListener('click', (ev) => { const b = ev.target.closest('[data-emo]'); if (!b) return; const s = chatIn.selectionStart ?? chatIn.value.length, e = chatIn.selectionEnd ?? s; if (chatIn.value.length + b.dataset.emo.length > 1000) return; chatIn.setRangeText(b.dataset.emo, s, e, 'end'); emoClose(); chatIn.focus({ preventScroll: true }); chatIn.dispatchEvent(new Event('input')); });
emoGrid.addEventListener('keydown', (ev) => { // arrows move over the grid
  const bs = [...emoGrid.children], i = bs.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[ev.key]; if (!step || i < 0) return; ev.preventDefault(); bs[Math.max(0, Math.min(bs.length - 1, i + step))].focus({ preventScroll: true });
});
// @mentions: the list of people in the call appears after an @ in the composer
const mList = $('#mentionList');
function mentionClose() { chat.mention = null; mList.hidden = true; mList.textContent = ''; chatIn.removeAttribute('aria-activedescendant'); }
function mentionScan() {
  const pos = chatIn.selectionStart, mm = /(?:^|\s)@([^\n@]{0,30})$/u.exec(chatIn.value.slice(0, pos)); if (!mm) return mentionClose();
  const q = mm[1].toLowerCase(), names = [...new Set([...peers.values()].map((p) => p.name).filter((n) => n && n !== S.name))].filter((n) => n.toLowerCase().startsWith(q)).slice(0, 6); if (/\S\s$/.test(q) && [...peers.values()].some((p) => p.name?.toLowerCase() === q.trim())) return mentionClose(); // ("@Саша " is complete, although there is a "Саша Петров" too)
  if (!names.length) return mentionClose();
  const at = pos - mm[1].length - 1, i = chat.mention && chat.mention.names.join() === names.join() ? chat.mention.i : 0; chat.mention = { names, i, at };
  mList.innerHTML = names.map((n, k) => `<button type="button" role="option" id="mo${k}" tabindex="-1" aria-selected="${k === i}" data-name="${esc(n)}"><b style="--who:var(--p-${hueOf([...peers].find(([, p]) => p.name === n)?.[0] || n)})">${esc(n)}</b></button>`).join(''); mList.hidden = false;
  emoClose(); chatIn.setAttribute('aria-activedescendant', 'mo' + i);
}
function mentionPick(name) {
  const mn = chat.mention; if (!mn) return; const pos = chatIn.selectionStart, ins = '@' + name + ' ';
  chatIn.setRangeText(ins, mn.at, pos, 'end'); mentionClose(); chatIn.focus({ preventScroll: true }); chatIn.dispatchEvent(new Event('input'));
}
mList.addEventListener('mousedown', (e) => e.preventDefault()); mList.addEventListener('click', (e) => { const b = e.target.closest('[data-name]'); if (b) mentionPick(b.dataset.name); });
chatIn.addEventListener('input', () => {
  syncComposer(); mentionScan();
  if (chatIn.value.trim() && !chat.edit && Date.now() - chat.typedAt > 2500) { chat.typedAt = Date.now(); wsSend({ type: 'typing' }); }
});
chatIn.enterKeyHint = isTouch() ? 'enter' : 'send'; // on a phone Return is a new line (the arrow sends): the key must not say "Send"
chatIn.addEventListener('click', mentionScan); chatIn.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) mentionScan(); });
chatIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== chatIn && !mList.contains(document.activeElement)) mentionClose(); }, 150));
chatIn.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) { if (e.key === 'Enter') e.stopPropagation(); return; } // IME: Enter confirms a candidate, it is not "send"
  const mn = chat.mention;
  if (mn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); mn.i = (mn.i + (e.key === 'ArrowDown' ? 1 : mn.names.length - 1)) % mn.names.length; [...mList.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === mn.i))); chatIn.setAttribute('aria-activedescendant', 'mo' + mn.i); return; }
  if (mn && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) { e.preventDefault(); mentionPick(mn.names[mn.i]); return; }
  if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !isTouch()) { e.preventDefault(); $('#chatForm').requestSubmit(); } // on a phone Enter is a new line and the arrow sends
});
$('#chatForm').onsubmit = (e) => {
  e.preventDefault(); const v = chatIn.value.trim().slice(0, 1000); if (att.f && !chat.edit) { attSend(v); return; } if (!v) { chatIn.focus(); return; }
  if (chat.edit) { const m = chatMsgs.get(chat.edit); if (m && v !== m.text) chatPost({ type: 'chat-edit', id: chat.edit, text: v }); setCtx(''); chatIn.focus({ preventScroll: true }); return; }
  const re = chat.reply; mentionClose(); emoClose();
  chatPost({ type: 'chat', text: v, ...(re ? { re } : {}) });
  setCtx(''); chatIn.value = ''; syncComposer(); if (!isTouch()) chatIn.focus({ preventScroll: true });
};
// ---- attachments: images (compressed here, sent through the socket), files (peer to peer), the tray, the viewer, search
const FILE_MAX = 200 * 1024 * 1024, IMG_MAX = 400 * 1024, IMG_TARGET = 300 * 1024, IMG_SIDE = 1600, IMG_KEEP = 12 * 1024 * 1024; // IMG_KEEP: what this page keeps of received images (the server keeps 3 MB per room)
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MEM_MAX = IOS ? 100 * 1024 * 1024 : FILE_MAX; // without a "save as" dialog the whole file waits in memory (as pieces of a Blob): be conservative on a phone
const IMG_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const nfmt = (x, d) => { try { return new Intl.NumberFormat(lang, { maximumFractionDigits: d }).format(x); } catch { return String(x); } };
const fmtSize = (n) => (n < 1024 ? n + '\u00a0' + t('szB') : n < 1048576 ? nfmt(n / 1024, n < 10240 ? 1 : 0) + '\u00a0' + t('szK') : nfmt(n / 1048576, n < 10485760 ? 1 : 0) + '\u00a0' + t('szM'));
const cleanFileName = (v) => { // the same rules as the server: no path, no control or bidi characters, no leading dots, no trailing dots or spaces, <= 120 characters keeping the extension
  let s = String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffc/\\:*?"<>|]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '');
  if (s.length > 120) { const m = /\.[\p{L}\p{N}]{1,10}$/u.exec(s), ext = m ? m[0] : ''; s = s.slice(0, 119 - ext.length) + '…' + ext; }
  return s || 'file';
};
const extOf = (name) => { const m = /\.([\p{L}\p{N}]{1,6})$/u.exec(name); return m ? m[1].toUpperCase() : ''; };
const paperSvg = (name, mime) => { const x = extOf(name).slice(0, 4), k = fileIcon(name, mime); return `<svg class="paper" viewBox="0 0 40 48"><path d="M5 1.5h20.5L38.500 14.500V44a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 44V4A2.500 2.500 0 0 1 5 1.500z" fill="#fff3e0"/><path d="M25.500 1.500 38.500 14.500H28a2.500 2.500 0 0 1-2.500-2.500z" fill="#ff8a2b"/><path d="M24 5H7.500A1.500 1.500 0 0 0 6 6.500v35A1.500 1.500 0 0 0 7.500 43h26a1.500 1.500 0 0 0 1.500-1.500V18" fill="none" stroke="none"/><use href="#i-${k}" x="10" y="${x ? 11 : 15}" width="${x ? 17 : 20}" height="${x ? 17 : 20}" style="color:#1d2c7c" fill="none" stroke="currentColor" stroke-width="1.3"/>${x ? `<text x="20.500" y="39" text-anchor="middle" font-size="${x.length > 3 ? 9 : 11}">${esc(x)}</text>` : ''}<path class="run" pathLength="1" d="M5 1.500h20.500L38.500 14.500V44a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 44V4A2.500 2.500 0 0 1 5 1.500z"/></svg>`.replace(/(\.\d)00/g, '$1'); };
function fileIcon(name, mime) { // only picks an icon: the type is never used to decide how a file is shown or opened
  const e = extOf(name).toLowerCase(), mm = String(mime || '');
  if (/^image\//.test(mm) || /^(jpe?g|png|gif|webp|heic|avif|bmp|svg|tiff?)$/.test(e)) return 'image'; if (/^video\//.test(mm) || /^(mp4|mov|m4v|webm|mkv|avi)$/.test(e)) return 'film';
  if (/^audio\//.test(mm) || /^(mp3|m4a|wav|ogg|flac|aac|opus)$/.test(e)) return 'music'; if (/^(zip|rar|7z|tar|gz|tgz|bz2|xz)$/.test(e)) return 'archive'; return 'file';
}
const mkEl = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
function saveUrl(url, name) { const a = mkEl('a'); a.href = url; a.download = name; a.rel = 'noopener'; a.hidden = true; document.body.append(a); a.click(); a.remove(); }
function saveBlob(blob, name) { const u = URL.createObjectURL(blob); saveUrl(u, name); setTimeout(() => URL.revokeObjectURL(u), 60000); } // always as "octet-stream": whatever the sender claims the file is, it is never shown by this page
// -- images that arrive
function parseImg(f) {
  if (!f || typeof f !== 'object') return null; const dim = (x) => Math.max(16, Math.min(4096, Math.round(+x) || 0)), w = dim(f.w), h = dim(f.h);
  if (f.gone) return { gone: true, w, h }; if (f.u) return IMG_EXT[f.m] ? { u: true, w, h } : null; // (u: it can be fetched, see picLoad)
  if (typeof f.d !== 'string' || f.d.length > 560000 || !IMG_EXT[f.m]) return null;
  try { const bin = atob(f.d), u = new Uint8Array(bin.length); if (u.length > IMG_MAX + 16) return null; for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const b = new Blob([u], { type: f.m }); return { url: URL.createObjectURL(b), b, n: u.length, mime: f.m, w, h }; } catch { return null; }
}
// A picture comes on a connection of its own (GET /api/pic/<number>), one at a time, the newest first: on a slow line it does not hold up the call's own messages, and a socket that is replaced meanwhile does not lose it.
let picRun = false, picTm = 0;
async function picLoad() {
  clearTimeout(picTm); if (picRun) return; picRun = true; let again = 0;
  while (S.live && S.token) {
    const m = [...chatMsgs.values()].reverse().find((x) => x.img?.u); if (!m) break; const im = m.img; let r = null, b = null;
    try { r = await fetch('/api/pic/' + m.id, { cache: 'no-store', headers: { 'x-peer': S.token }, signal: AbortSignal.timeout?.(90000) }); if (r.ok) b = await r.blob(); } catch { r = null; } // (a request that hangs would hold up every picture after it)
    if (m.img !== im || chatMsgs.get(m.id) !== m) continue; // deleted meanwhile, or another call
    if (b) m.img = b.size && b.size <= IMG_MAX + 16 && IMG_EXT[b.type] ? { url: URL.createObjectURL(b), b, n: b.size, mime: b.type, w: im.w, h: im.h } : { gone: true, w: im.w, h: im.h }; else if (r?.status === 404) m.img = { gone: true, w: im.w, h: im.h }; else { again = r?.status === 429 ? 10000 : 2500; break; } // (no connection, or the seat is just being taken again: once more in a moment)
    const atEnd = chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 60; if (m.img.url) imgBudget(m.id); paintMsg(m.id); if (atEnd) chatLog.scrollTop = chatLog.scrollHeight;
  }
  picRun = false; if (again) picTm = setTimeout(picLoad, again);
}
function imgFree(h) { if (h?.img?.url) { try { URL.revokeObjectURL(h.img.url); } catch {} h.img.url = ''; h.img.b = null; } }
function imgBudget(keepId) { // this page keeps at most IMG_KEEP bytes of images: the oldest turn into the placeholder
  let total = 0; for (const h of chatMsgs.values()) total += h.img?.n && h.img.url ? h.img.n : 0;
  for (const h of chatMsgs.values()) { if (total <= IMG_KEEP) break; if (!h.img?.url || h.id === keepId || h.id === viewer.id) continue; total -= h.img.n; imgFree(h); h.img = { gone: true, cut: true, w: h.img.w, h: h.img.h }; paintMsg(h.id); }
}
function imgDims(im, minW) { // the box of a chat picture: its own shape, but never thinner than 1:3 or wider than 3:1 (a panorama or a long screenshot is cropped to a sensible tile; the viewer shows all of it)
  const r = Math.max(0.4, Math.min(3, im.w / im.h)), eh = im.w / r, sc = Math.min(1, 260 / im.w, 320 / eh); return { w: Math.max(minW, Math.round(im.w * sc)), ar: +r.toFixed(4) };
}
function paintImg(tx, m) {
  const im = m.img, sig = im.url ? 'iu' : im.u ? 'iw' : 'ig'; if (tx.dataset.built === sig) return; tx.dataset.built = sig; tx.textContent = '';
  const who = (m.from === S.id ? S.name : m.name) || '';
  if (im.u) { const dm = imgDims(im, 96); tx.className = 'txt imgbox wait'; tx.style.setProperty('--w', dm.w + 'px'); tx.style.setProperty('--ar', String(dm.ar)); const w = mkEl('span', 'img-btn'); w.setAttribute('role', 'img'); w.setAttribute('aria-label', t('imgWait')); w.innerHTML = svg('image', 'ic-m'); tx.append(w); return; } // on its way: the box has its final size already
  if (!im.url) { tx.className = 'txt imgbox gone'; tx.removeAttribute('style'); tx.insertAdjacentHTML('afterbegin', svg('image', 'ic-s')); tx.append(t('imgGone')); return; }
  tx.className = 'txt imgbox'; const dm = imgDims(im, 96); tx.style.setProperty('--w', dm.w + 'px'); tx.style.setProperty('--ar', String(dm.ar)); // the box has its final size before the picture is decoded: nothing jumps
  const b = mkEl('button', 'img-btn'); b.type = 'button'; b.setAttribute('aria-label', t('imgOpen') + ': ' + t('imgFrom', { name: who }));
  const i = new Image(); i.alt = t('imgFrom', { name: who }); i.decoding = 'async'; i.draggable = false; i.src = im.url; b.append(i); tx.append(b);
}
// -- the full-screen viewer: Esc, a tap, or a swipe down closes it; focus stays inside and comes back to the picture
const viewer = { id: 0, from: null };
function openViewer(id, from) {
  const m = chatMsgs.get(id); if (!m?.img?.url) return; const v = $('#imgView'), im = $('#imgViewImg'), who = (m.from === S.id ? S.name : m.name) || '';
  viewer.id = id; viewer.from = from; im.src = m.img.url; im.alt = t('imgFrom', { name: who }); im.style.removeProperty('--dy'); $('#imgViewCap').textContent = who + ' · ' + hhmm(m.ts);
  v.classList.toggle('long', m.img.h / m.img.w > 1.7 * (innerHeight / innerWidth) && m.img.h > 1200); v.scrollTop = 0; // (a long screenshot: as wide as the screen, and it scrolls)
  $('#app').inert = true; $('#chat').inert = true; v.hidden = false; $('#imgViewX').focus({ preventScroll: true });
  Mv.stop(im); if (!RM.matches) im.decode().then(() => { const k = viewer.id === id && !v.hidden && !v.classList.contains('long') && !(parseFloat(im.style.getPropertyValue('--dy')) > 0) && thumbWay(from, im.getBoundingClientRect()); if (k) Mv.move(im, [k, { transform: 'none', clipPath: 'inset(0px round 10px)' }], Mv.spring('sheet')); }, () => {}); // the small picture itself grows into the large one
}
function thumbWay(btn, b) { const a = btn?.isConnected && $('img', btn)?.getBoundingClientRect(), l = chatLog.getBoundingClientRect(); if (!a?.width || !b.width || a.bottom < l.top || a.top > l.bottom) return null; const s = Math.max(a.width / b.width, a.height / b.height); return { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${s})`, clipPath: `inset(${Math.max(0, (b.height - a.height / s) / 2)}px ${Math.max(0, (b.width - a.width / s) / 2)}px round ${14 / s}px)` }; }
function backToThumb(im, btn) { // the viewer is gone at once, focus and taps are back in the chat; a copy of the picture goes home over it
  const b = im.getBoundingClientRect(), k = thumbWay(btn, b), h = mkEl('div', 'pic-home'), i = im.cloneNode(); if (!b.width) return; i.removeAttribute('id'); i.alt = ''; h.setAttribute('aria-hidden', 'true'); h.append(i); Object.assign(i.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }); $$('.pic-home').forEach((e) => e.remove()); document.body.append(h);
  const o = Mv.spring('snap'), end = () => h.remove(); h.animate([{ background: 'rgba(14,12,10,.9)' }, { background: 'rgba(14,12,10,0)' }], { duration: 220, fill: 'forwards' }); Mv.move(i, k ? [{ transform: 'none', clipPath: 'inset(0px round 10px)' }, k] : [{ opacity: 1 }, { opacity: 0, transform: 'scale(.94)' }], k ? o : { duration: 180 }, 'm', end); setTimeout(end, o.duration + 300);
}
function closeViewer(quiet) {
  const v = $('#imgView'); if (v.hidden) return; if (!quiet && !RM.matches && !v.classList.contains('long')) backToThumb($('#imgViewImg'), viewer.from); v.hidden = true; $('#imgViewImg').removeAttribute('src'); $('#app').inert = open?.kind === 'sheet'; $('#chat').inert = false; viewer.id = 0; // (what is under it NOW: the chat may have been closed meanwhile, by a group photo, the end of the call or the host, and a page left locked answers to nothing)
  const f = viewer.from; viewer.from = null; if (!quiet && f?.isConnected) f.focus({ preventScroll: true });
}
window.addEventListener('keydown', (e) => {
  if ($('#imgView').hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeViewer(); } else if (e.key === 'Tab') { e.preventDefault(); $('#imgViewX').focus({ preventScroll: true }); } else e.stopImmediatePropagation();
}, true);
(() => {
  const v = $('#imgView'), im = $('#imgViewImg'); let g = null, moved = false;
  v.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || v.classList.contains('long')) return; g = { id: e.pointerId, y: e.clientY, dy: 0, trail: [{ t: e.timeStamp, x: 0, y: e.clientY }] }; moved = false; });
  v.addEventListener('pointermove', (e) => { if (!g || e.pointerId !== g.id) return; g.dy = Math.max(0, e.clientY - g.y); g.trail.push({ t: e.timeStamp, x: 0, y: e.clientY }); if (g.dy > 8) { moved = true; im.style.setProperty('--dy', g.dy + 'px'); } });
  const up = (e) => { if (!g) return; const dy = g.dy, v = Mv.speed(g.trail, e.timeStamp)[1]; g = null; if (e.type === 'pointerup' && (dy > 90 || (dy > 24 && v > 350))) return closeViewer(); im.style.removeProperty('--dy'); if (dy > 8 && !RM.matches) Mv.move(im, [{ translate: `0 ${dy}px` }, { translate: '0 0' }], Mv.spring('pop', Math.max(-8, Math.min(8, -v / dy))), 'dy'); };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  v.addEventListener('click', (e) => { if (moved) { moved = false; return; } closeViewer(); });
})();
// -- compressing a photo before it is sent
async function loadPicture(file) { // the <img> element first: Safari and Chrome orient by EXIF there; createImageBitmap for what it cannot show
  const url = URL.createObjectURL(file);
  try { const im = new Image(); im.decoding = 'async'; im.src = url; await im.decode(); if (im.naturalWidth > 0) return { src: im, w: im.naturalWidth, h: im.naturalHeight, done: () => URL.revokeObjectURL(url) }; } catch { /* e.g. HEIC where the browser cannot read it */ }
  URL.revokeObjectURL(url);
  if (!window.createImageBitmap) throw new Error('decode');
  let bm; try { bm = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bm = await createImageBitmap(file); }
  return { src: bm, w: bm.width, h: bm.height, done: () => bm.close?.() };
}
const toBlob = (cv, type, q) => new Promise((res) => { try { cv.toBlob((b) => res(b), type, q); } catch { res(null); } });
async function prepImage(file) { // -> { blob, w, h } : <= 1600 px (a long screenshot or a panorama: as many pixels, up to 4096 on its long side, so its letters stay readable), JPEG (WebP when it is smaller and the browser can write it, PNG only for a tiny picture with transparency), <= IMG_TARGET if it can be, EXIF gone (a canvas knows nothing of it)
  const pic = await loadPicture(file);
  try {
    const { w, h } = pic; if (!(w > 0 && h > 0) || w * h > 150e6) throw new Error('size');
    const mayAlpha = /png|webp|gif|avif/.test(file.type); let side = IMG_SIDE, best = null;
    for (let round = 0; round < 4; round++, side = Math.round(side * 0.8)) {
      const big = Math.max(w, h), sc = Math.min(1, big > 2.2 * Math.min(w, h) ? Math.max(side / big, Math.min(4096 / big, Math.sqrt((side * side * 0.75) / (w * h)))) : side / big), cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc)), cv = mkEl('canvas'); cv.width = cw; cv.height = ch;
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic.src, 0, 0, cw, ch); // (small handwriting stays smooth)
      let alpha = false; if (mayAlpha) { const d = g.getImageData(0, 0, cw, ch).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; } }
      if (alpha && Math.max(cw, ch) <= 512) { const p = await toBlob(cv, 'image/png'); if (p && p.type === 'image/png' && p.size <= IMG_TARGET / 2) return { blob: p, w: cw, h: ch }; }
      if (alpha) { const wb = await toBlob(cv, 'image/webp', 0.8); if (wb && wb.type === 'image/webp' && wb.size <= IMG_TARGET) return { blob: wb, w: cw, h: ch }; g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); } // JPEG has no transparency: onto white
      for (const q of [0.82, 0.74, 0.66, 0.58, 0.5]) {
        let b = await toBlob(cv, 'image/jpeg', q); if (!b || b.type !== 'image/jpeg') throw new Error('encode');
        if (!alpha) { const wb = await toBlob(cv, 'image/webp', q); if (wb && wb.type === 'image/webp' && wb.size < b.size) b = wb; }
        if (!best || b.size < best.blob.size) best = { blob: b, w: cw, h: ch };
        if (b.size <= IMG_TARGET) return { blob: b, w: cw, h: ch };
      }
      if (best && best.blob.size <= IMG_MAX && round >= 1) return best; // a little over the target is fine, a smaller picture is not
      if (Math.max(w, h) * sc < 700) break;
    }
    if (best && best.blob.size <= IMG_MAX) return best; throw new Error('too big');
  } finally { pic.done(); }
}
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
// -- what is waiting in the composer
const att = { f: null, name: '', kind: '', blob: null, w: 0, h: 0, asFile: false, ready: false, thumb: '', seq: 0, busy: false };
let attTimes = [];
function attClear() {
  att.seq++; if (att.thumb) URL.revokeObjectURL(att.thumb); Object.assign(att, { f: null, name: '', kind: '', blob: null, w: 0, h: 0, asFile: false, ready: false, thumb: '', busy: false });
  $('#chatTray').hidden = true; if (typeof syncComposer === 'function') syncComposer();
}
function paintTray() {
  const tr = $('#chatTray'); tr.hidden = !att.f; if (!att.f) return;
  $('#trayName').textContent = att.name; const th = $('#trayTh'); th.textContent = '';
  if (att.kind === 'img' && att.thumb) { const i = new Image(); i.alt = ''; i.src = att.thumb; th.append(i); } else th.innerHTML = att.kind === 'img' ? svg('image', 'ic-m') : paperSvg(att.name, att.f.type);
  $('#traySub').textContent = !att.ready ? t('attPrep') : att.kind === 'img' && !att.asFile ? `${att.w}×${att.h} · ${fmtSize(att.blob.size)}` : fmtSize(att.f.size);
  const as = $('#trayAs'); as.hidden = att.kind !== 'img' || !att.ready; as.setAttribute('aria-pressed', String(att.asFile));
}
async function attSet(file) {
  if (!file || typeof file.size !== 'number' || !S.live || att.busy) return;
  if (!file.size) return toast({ icon: 'chat', text: t('attEmpty'), kind: 'err' });
  if (file.size > FILE_MAX) return toast({ icon: 'chat', text: t('attBig'), kind: 'err' });
  attClear(); const seq = att.seq, nm = String(file.name || ''), gif = file.type === 'image/gif' || /\.gif$/i.test(nm), isImg = (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif|avif|bmp)$/i.test(nm)) && file.type !== 'image/svg+xml';
  att.f = file; att.name = cleanFileName(nm || (isImg ? 'photo.jpg' : 'file')); att.kind = isImg && !gif && file.size <= 80 * 1024 * 1024 ? 'img' : 'file'; att.ready = att.kind === 'file';
  if (gif) toast({ icon: 'chat', text: t('attGif'), dwell: 5000 });
  paintTray(); syncComposer(); if (open?.name === 'chat' && !isTouch()) chatIn.focus({ preventScroll: true });
  if (att.kind !== 'img') return;
  try { const r = await prepImage(file); if (att.seq !== seq) return; Object.assign(att, r, { ready: true }); att.thumb = URL.createObjectURL(r.blob); }
  catch { if (att.seq !== seq) return; att.kind = 'file'; att.ready = true; toast({ icon: 'chat', text: t('attImgFail'), dwell: 5000 }); }
  paintTray(); syncComposer();
}
async function attSend(text) {
  if (!att.ready || att.busy) return; const now = Date.now(); attTimes = attTimes.filter((x) => now - x < 60000);
  if (attTimes.length >= 6) return toast({ icon: 'chat', text: t('attFlood'), kind: 'err' });
  const re = chat.reply, a = { ...att }, seq0 = att.seq; att.busy = true; let ok = false; // (a copy: while the picture is being encoded the composer may already be showing something else)
  try {
    const pv = a.kind === 'img' && a.blob ? { d: await b64(a.blob), n: a.blob.size, w: a.w, h: a.h } : null;
    ok = pv && !a.asFile ? chatPost({ type: 'chat', img: pv, ...(re ? { re } : {}) }, a.blob) : xfShare(a.f, a.name, re, pv, pv ? a.blob : null);
  } catch { ok = false; }
  if (!ok) { att.busy = false; return toast({ icon: 'chat', text: t('msgFailed'), kind: 'err' }); }
  attTimes.push(now); if (att.seq === seq0) attClear(); setCtx('');
  if (text) { chatPost({ type: 'chat', text }); chatIn.value = ''; } syncComposer(); if (!isTouch()) chatIn.focus({ preventScroll: true });
}
$('#trayX').onclick = () => { attClear(); chatIn.focus({ preventScroll: true }); };
$('#trayAs').onclick = () => { att.asFile = !att.asFile; paintTray(); };
function attMenuClose(focus) { $('#attMenu').hidden = true; $('#chatAttach').setAttribute('aria-expanded', 'false'); if (focus) $('#chatAttach').focus({ preventScroll: true }); }
$('#chatAttach').onclick = () => { if ($('#attMenu').hidden) { mentionClose(); emoClose(); $('#attMenu').hidden = false; $('#chatAttach').setAttribute('aria-expanded', 'true'); if (!isTouch()) $('#attPhoto').focus({ preventScroll: true }); } else attMenuClose(); };
$('#attPhoto').onclick = () => { attMenuClose(); $('#fPhoto').click(); };
$('#attAny').onclick = () => { attMenuClose(); $('#fAny').click(); };
for (const sel of ['#fPhoto', '#fAny']) $(sel).addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) attSet(f); });
document.addEventListener('pointerdown', (e) => { if (!$('#attMenu').hidden && !$('#attMenu').contains(e.target) && !$('#chatAttach').contains(e.target)) attMenuClose(); });
$('#chatEmo').addEventListener('click', () => attMenuClose());
// paste (desktop: a screenshot, a copied file) and drag and drop
document.addEventListener('paste', (e) => { // a picture from the clipboard becomes a page of the board, by the same way (and limits) as a chosen file; not while typing, not with a panel or a question open
  if (!S.live || AN?.sess?.kind !== 'board' || S.sharing || (open && open.name !== 'pages') || document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const f = [...(e.clipboardData?.files || [])].filter((x) => /^image\//.test(x.type)); if (!f.length) return; e.preventDefault(); if (pgBusy.on) return toast({ icon: 'file', text: t('imBusy'), dwell: 3000 }); openOnBoard(f.slice(0, 1));
});
document.addEventListener('paste', (e) => { if (open?.name !== 'chat' || !S.live) return; const cd = e.clipboardData, f = cd?.files?.[0]; if (!f || (/^image\//.test(f.type) && [...cd.types].includes('text/html') && cd.getData('text/plain').trim())) return; e.preventDefault(); attSet(f); if (cd.files.length > 1) toast({ icon: 'chat', text: t('attOne'), dwell: 5000 }); }); // (cells of a table and pieces of a document come as words AND as a picture of them: the words are meant)
(() => {
  let n = 0; const drop = $('#chatDrop'), has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  document.addEventListener('dragenter', (e) => { if (!S.live || !has(e)) return; e.preventDefault(); n++; if (open?.name === 'chat') { paintArt($('#dropArt'), 'inv', cover('invite')); drop.hidden = false; } });
  const stray = (e) => S.live && !has(e) && !e.target.closest?.('input, textarea, [contenteditable]'); // a link or a piece of text dropped on the call: Firefox and Safari would open it in this tab, in place of the call
  document.addEventListener('dragover', (e) => { if (stray(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; return; } if (!S.live || !has(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('dragleave', (e) => { if (!has(e)) return; n = Math.max(0, n - 1); if (!n) drop.hidden = true; });
  document.addEventListener('drop', (e) => { if (stray(e)) return e.preventDefault(); if (!S.live || !has(e)) return; e.preventDefault(); n = 0; drop.hidden = true; const f = e.dataTransfer.files[0]; if (!f) return; if (e.dataTransfer.items?.[0]?.webkitGetAsEntry?.()?.isDirectory) return void toast({ icon: 'chat', text: t('attDir'), kind: 'err', dwell: 5000 }); if (open?.name !== 'chat') openOverlay('chat', isTouch() ? $('#bMore') : $('#bChat')); attSet(f); if (e.dataTransfer.files.length > 1) toast({ icon: 'chat', text: t('attOne'), dwell: 5000 }); });
})();

// -- files: the server relays a card (id, name, size, type) and nothing else. The bytes go from the sender to each receiver over a data-only connection of its own,
//    negotiated through the same 'signal' relay as the call (so the server-set `from` says who is who), one connection per transfer, in mesh and SFU rooms alike.
const XID = /^[a-z0-9]{8,24}$/, FID = /^[\w-]{8,32}$/, CH = 16384, HI = 1 << 20, LO = 1 << 18, XF_CONNECT = 25000, XF_STALL = 30000;
const xfOut = new Map(); // file id -> { file, name, size, dead } : what this page offers
const xfTx = new Map(); // transfer id -> one transfer, either side
const xfRes = new Map(); // file id -> how our last download ended ({ state: 'done' | 'fail', why })
const randId = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => (b % 36).toString(36)).join('');
const xfSig = (to, x) => wsSend({ type: 'signal', to, data: { xf: x } });
const CRC_T = (() => { const a = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; a[n] = c >>> 0; } return a; })();
const crcUp = (c, u) => { for (let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8); return c >>> 0; }; // CRC-32, incremental: the integrity check besides the byte count
function parseFile(f) {
  if (!f || typeof f !== 'object') return null; const id = String(f.id || ''), size = f.size; if (!FID.test(id) || !Number.isInteger(size) || size < 1 || size > FILE_MAX) return null;
  return { id, name: cleanFileName(f.name), size, mime: typeof f.mime === 'string' ? f.mime.slice(0, 100) : '', gone: !!f.gone };
}
function xfShare(file, name, re, img, thumb) { // img = the compressed preview (thumb = the same as a Blob) of a picture sent "as a file": the same message carries both (one bubble: the preview, and the original behind a button)
  const id = randId(16), mime = /^[a-z0-9][a-z0-9.+-]{0,40}\/[a-z0-9][a-z0-9.+-]{0,60}$/i.test(file.type) ? file.type : '';
  xfOut.set(id, { file, name, size: file.size, dead: false, got: new Set() }); // got: who has downloaded it completely
  return chatPost({ type: 'chat', file: { id, name, size: file.size, mime }, ...(img ? { img } : {}), ...(re ? { re } : {}) }, thumb);
}
const xfPaint = (fid) => { for (const m of chatMsgs.values()) if (m.file?.id === fid) paintMsg(m.id); };
const xfPaintSoon = (tx) => { if (!tx.raf) tx.raf = setTimeout(() => { tx.raf = 0; xfPaint(tx.fid); }, 120); };
const xfRecvOf = (fid) => { for (const x of xfTx.values()) if (x.role === 'recv' && x.fid === fid) return x; return null; };
const xfActive = (fid) => { let n = 0; for (const x of xfTx.values()) if (x.role === 'send' && x.fid === fid) n++; return n; };
function xfNew(role, tid, fid, peer, size) {
  const tx = { role, tid, fid, peer, size, state: 'connecting', got: 0, sent: 0, crc: 0xffffffff, last: performance.now(), t0: Infinity, pend: [], wq: Promise.resolve(), ended: false, q: 0 }; // (q: what still waits in the connection; while it shrinks, a slow line is moving, not standing)
  tx.timer = setInterval(() => { if (tx.ended) return; const now = performance.now(), q = role === 'send' && tx.dc ? tx.dc.bufferedAmount : 0; if (q !== tx.q) { tx.q = q; tx.last = now; } if ((tx.state === 'connecting' && now - tx.t0 > XF_CONNECT) || (tx.state !== 'connecting' && now - tx.last > XF_STALL)) xfEnd(tx, 'timeout'); }, 2000);
  xfTx.set(tid, tx); xfPaint(fid); return tx;
}
function xfEnd(tx, why) { // why: done | cancel (this side) | remote (the other side stopped) | gone (it left) | timeout | fail | cut (wrong length or checksum) | busy | withdrawn
  if (!tx || tx.ended) return; tx.ended = true; clearInterval(tx.timer); clearTimeout(tx.raf); xfTx.delete(tx.tid);
  if (['cancel', 'fail', 'cut', 'withdrawn', 'timeout'].includes(why) && (tx.role === 'send' || tx.reqd)) { try { if (tx.dc?.readyState === 'open') tx.dc.send(JSON.stringify({ k: 'x', why })); } catch {} xfSig(tx.peer, { t: 'cancel', tid: tx.tid, why }); }
  if (tx.role === 'send' && why === 'done') xfOut.get(tx.fid)?.got.add(tx.peer);
  if (tx.role === 'recv') {
    if (why !== 'done') Promise.resolve(tx.sink?.abort?.()).catch(() => {});
    if (why === 'cancel') xfRes.delete(tx.fid); else xfRes.set(tx.fid, { state: why === 'done' ? 'done' : 'fail', why, saved: why === 'done' && !!tx.confirmed });
    if (why === 'done') live((tx.confirmed ? t('fileDone') : t('fileGot')) + ': ' + tx.name); else if (why !== 'cancel') live(xfFailText(why, tx.peer, [...chatMsgs.values()].find((c) => c.file?.id === tx.fid)?.name));
  }
  setTimeout(() => { try { tx.dc?.close(); } catch {} try { tx.pc?.close(); } catch {} }, why === 'done' ? 1500 : 250); // the last message (the receipt, the cancel notice) leaves first
  xfPaint(tx.fid);
}
function xfFailText(why, peer, name) { const nm = peers.get(peer)?.name || name || ''; return why === 'busy' ? t('fileBusy') : why === 'cut' ? t('fileCut') : why === 'gone' || why === 'unavail' ? (peers.has(peer) ? t('fileGoneMe') : t('fileGone', { name: nm })) : t('fileFail'); }
function xfWire(tx) { // connection state of the data-only connection
  tx.pc.onconnectionstatechange = () => { if (tx.pc.connectionState === 'failed') xfEnd(tx, 'fail'); };
}
async function xfAddIce(tx, c) {
  if (!c || typeof c !== 'object' || typeof c.candidate !== 'string' || c.candidate.length > 600) return;
  if (!tx.pc?.remoteDescription) { if (tx.pend.length < 60) tx.pend.push({ candidate: c.candidate, sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid.slice(0, 20) : null, sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null }); return; }
  try { await tx.pc.addIceCandidate({ candidate: c.candidate, sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid.slice(0, 20) : null, sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null }); } catch {}
}
function onXf(from, x) { // `from` is what the SERVER says (it sets it from the socket); a transfer only listens to the person it was made with
  if (!x || typeof x !== 'object' || typeof x.t !== 'string') return;
  if (x.t === 'req') return void xfServe(from, x);
  const tx = XID.test(String(x.tid)) ? xfTx.get(x.tid) : null; if (!tx || tx.peer !== from) return;
  if (x.t === 'offer' && tx.role === 'recv') xfAnswer(tx, x.sdp);
  else if (x.t === 'answer' && tx.role === 'send') xfGotAnswer(tx, x.sdp);
  else if (x.t === 'ice') xfAddIce(tx, x.c);
  else if (x.t === 'cancel') xfEnd(tx, 'remote');
  else if (x.t === 'no' && tx.role === 'recv') xfEnd(tx, x.why === 'busy' ? 'busy' : 'unavail');
}
// sender
async function xfServe(from, x) {
  const tid = String(x.tid || ''), fid = String(x.fid || ''); if (!XID.test(tid) || !FID.test(fid) || xfTx.has(tid)) return;
  const f = xfOut.get(fid); if (!f || f.dead || !peers.has(from) || from === S.id) return void xfSig(from, { t: 'no', tid, why: 'gone' });
  for (const v of [...xfTx.values()]) if (v.role === 'send' && v.peer === from && v.fid === fid) xfEnd(v, 'withdrawn'); // a second request from the same person replaces the first
  if ([...xfTx.values()].filter((v) => v.role === 'send').length >= 4) return void xfSig(from, { t: 'no', tid, why: 'busy' });
  const tx = xfNew('send', tid, fid, from, f.size); tx.t0 = performance.now();
  try {
    await freshIce(); if (tx.ended) return;
    const pc = (tx.pc = newPc()), dc = (tx.dc = pc.createDataChannel('xf', { ordered: true })); dc.binaryType = 'arraybuffer'; dc.bufferedAmountLowThreshold = LO; xfWire(tx);
    dc.onopen = () => { if (tx.ended) return; tx.state = 'sending'; tx.last = performance.now(); xfPaint(fid); xfPump(tx); };
    dc.onclose = () => { if (!tx.ended) xfEnd(tx, 'fail'); };
    dc.onmessage = (ev) => { if (typeof ev.data !== 'string') return; let c; try { c = JSON.parse(ev.data); } catch { return; } tx.last = performance.now(); if (c.k === 'ok') xfEnd(tx, 'done'); else if (c.k === 'x') xfEnd(tx, 'remote'); };
    pc.onicecandidate = (e) => { if (e.candidate) xfSig(from, { t: 'ice', tid, c: e.candidate.toJSON() }); };
    await pc.setLocalDescription(await pc.createOffer()); if (tx.ended) return;
    xfSig(from, { t: 'offer', tid, sdp: pc.localDescription.sdp });
  } catch { xfEnd(tx, 'fail'); }
}
async function xfGotAnswer(tx, sdp) {
  if (!tx.pc || tx.pc.remoteDescription || typeof sdp !== 'string' || sdp.length > 30000) return;
  try { await tx.pc.setRemoteDescription({ type: 'answer', sdp }); for (const c of tx.pend.splice(0)) await tx.pc.addIceCandidate(c).catch(() => {}); } catch { xfEnd(tx, 'fail'); }
}
const xfDrain = (tx) => new Promise((res) => { const dc = tx.dc; let tm = 0; const done = () => { clearTimeout(tm); dc.onbufferedamountlow = null; res(); }; if (dc.bufferedAmount <= LO) return done(); dc.onbufferedamountlow = done; tm = setTimeout(done, 1500); });
async function xfPump(tx) { // ~16 KB messages; never more than ~1 MB queued in the connection (bufferedAmount); the file is read a block at a time, never whole
  const f = xfOut.get(tx.fid), dc = tx.dc; if (!f || f.dead) return xfEnd(tx, 'withdrawn');
  try {
    dc.send(JSON.stringify({ k: 'hdr', size: f.size, v: 1 })); let off = 0, crc = 0xffffffff;
    while (off < f.size) {
      const end = Math.min(f.size, off + 262144), buf = new Uint8Array(await f.file.slice(off, end).arrayBuffer()); if (tx.ended) return;
      if (buf.length !== end - off) throw new Error('the file changed');
      for (let i = 0; i < buf.length; i += CH) {
        while (dc.bufferedAmount > HI && !tx.ended) await xfDrain(tx); if (tx.ended) return;
        const part = buf.subarray(i, i + CH); crc = crcUp(crc, part); dc.send(part); tx.sent += part.length; tx.last = performance.now();
      }
      off = end;
    }
    dc.send(JSON.stringify({ k: 'end', size: f.size, crc: (crc ^ 0xffffffff) >>> 0 }));
  } catch { xfEnd(tx, 'fail'); }
}
// receiver
const fsaSink = async (h) => { const w = await h.createWritable(); return { write: (u) => w.write(u), end: () => w.close(), abort: () => w.abort() }; };
function memSink() { // pieces of a Blob (the browser may keep them off the JS heap); end() hands the whole Blob to the caller, which decides how it is saved (see xfFinish)
  const parts = []; let pend = [], pn = 0; const flush = () => { if (pend.length) { parts.push(new Blob(pend)); pend = []; pn = 0; } };
  return { write(u) { pend.push(u); pn += u.length; if (pn >= 4 << 20) flush(); }, async end() { flush(); const b = new Blob(parts, { type: 'application/octet-stream' }); parts.length = 0; return b; }, abort() { pend = []; parts.length = 0; } };
}
// What "saved" can mean. Only a write we have seen finish (the "save as" dialog of Chromium answered, and its file closed) is "Сохранено". Anywhere else (iOS, Safari, Firefox) the bytes are in this tab (a Blob):
// the card says "Файл получен", and the button "Сохранить" hands them to the system INSIDE the tap (the iOS share sheet: Save to Files / Save Image / AirDrop). A browser that downloaded on its own may be asked again.
const xfHeld = new Map(); // file id -> { blob, name, tried } : what this tab holds of received files that no dialog saved (a few: the memory of a phone is small)
function xfHold(fid, blob, name) {
  xfHeld.delete(fid); xfHeld.set(fid, { blob, name, tried: false });
  while (xfHeld.size > (IOS ? 2 : 1)) { const old = xfHeld.keys().next().value; xfHeld.delete(old); xfPaint(old); }
}
const SHARE_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', zip: 'application/zip', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', txt: 'text/plain', csv: 'text/csv' };
const shareType = (name) => SHARE_TYPES[extOf(name).toLowerCase()] || 'application/octet-stream'; // from the extension, never from what the sender claims: the system sheet shows "Save Image" for a picture
const canShareFiles = () => typeof navigator.share === 'function';
function xfHand(blob, name, then) { // to the share sheet of the phone, inside a tap
  let f = null; try { f = new File([blob], name, { type: shareType(name) }); } catch {} if (!f || !canShareFiles() || (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [f] }))) return false;
  navigator.share({ files: [f] }).catch((e) => { if (e?.name !== 'AbortError') saveBlob(blob, name); }).finally(() => then?.()); return true;
}
function xfSave(fid, again) { // inside a tap
  const h = xfHeld.get(fid); if (!h) return; h.tried = true;
  if ((!again || IOS) && canShareFiles()) {
    if (xfHand(h.blob, h.name, () => xfPaint(fid))) return xfPaint(fid); // (closed without choosing: nothing is claimed, the card stays as it is)
  }
  saveBlob(h.blob, h.name); xfPaint(fid);
}
async function xfStart(m) { // runs inside the tap: the "save as" dialog needs that
  const f = m.file; if (!peers.has(m.from) || m.from === S.id || xfRecvOf(f.id)) return;
  if ([...xfTx.values()].filter((v) => v.role === 'recv').length >= 3) return toast({ icon: 'chat', text: t('fileBusy'), kind: 'err' });
  const fsa = typeof window.showSaveFilePicker === 'function' && window.isSecureContext;
  if (!fsa && f.size > MEM_MAX) return toast({ icon: 'chat', text: t('fileBig', { max: fmtSize(MEM_MAX) }), kind: 'err', dwell: 7000 });
  const pick = fsa ? window.showSaveFilePicker({ suggestedName: f.name }).catch((e) => e || new Error('picker')) : null;
  xfRes.delete(f.id); const tx = xfNew('recv', randId(14), f.id, m.from, f.size); tx.name = f.name;
  let handle = null; if (pick) { const r = await pick; if (tx.ended) return; if (r && typeof r.createWritable === 'function') handle = r; else if (r?.name === 'AbortError') { toast({ icon: 'chat', text: t('fileSavedNo'), dwell: 2500 }); return xfEnd(tx, 'cancel'); } }
  if (!handle && f.size > MEM_MAX) { xfEnd(tx, 'cancel'); return toast({ icon: 'chat', text: t('fileBig', { max: fmtSize(MEM_MAX) }), kind: 'err', dwell: 7000 }); }
  tx.confirmed = !!handle; xfHeld.delete(f.id); try { tx.sink = handle ? await fsaSink(handle) : memSink(); } catch { return xfEnd(tx, 'fail'); }
  if (tx.ended) { Promise.resolve(tx.sink.abort?.()).catch(() => {}); return; }
  await freshIce(); if (tx.ended) return; if (!peers.has(m.from)) return xfEnd(tx, 'gone');
  tx.t0 = performance.now(); tx.reqd = true; if (!xfSig(m.from, { t: 'req', fid: f.id, tid: tx.tid })) xfEnd(tx, 'fail');
}
async function xfAnswer(tx, sdp) {
  if (tx.pc || typeof sdp !== 'string' || sdp.length > 30000) return xfEnd(tx, 'fail');
  try {
    const pc = (tx.pc = newPc()); xfWire(tx);
    pc.onicecandidate = (e) => { if (e.candidate) xfSig(tx.peer, { t: 'ice', tid: tx.tid, c: e.candidate.toJSON() }); };
    pc.ondatachannel = (e) => { if (tx.dc || e.channel.label !== 'xf') return; tx.dc = e.channel; tx.dc.binaryType = 'arraybuffer'; xfRecvWire(tx); };
    await pc.setRemoteDescription({ type: 'offer', sdp }); for (const c of tx.pend.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    await pc.setLocalDescription(await pc.createAnswer()); xfSig(tx.peer, { t: 'answer', tid: tx.tid, sdp: pc.localDescription.sdp });
  } catch { xfEnd(tx, 'fail'); }
}
function xfRecvWire(tx) {
  const dc = tx.dc;
  dc.onmessage = (ev) => {
    if (tx.ended) return; tx.last = performance.now();
    if (typeof ev.data === 'string') {
      let c; try { c = JSON.parse(ev.data); } catch { return; }
      if (c.k === 'hdr') { if (c.size !== tx.size) return xfEnd(tx, 'cut'); tx.state = 'receiving'; xfPaint(tx.fid); } else if (c.k === 'end') xfFinish(tx, c); else if (c.k === 'x') xfEnd(tx, 'remote');
      return;
    }
    if (tx.state !== 'receiving' || !(ev.data instanceof ArrayBuffer)) return;
    const u = new Uint8Array(ev.data); tx.got += u.length; if (tx.got > tx.size) return xfEnd(tx, 'cut'); // more than the card said
    tx.crc = crcUp(tx.crc, u); tx.wq = tx.wq.then(() => tx.sink.write(u)).catch(() => { tx.werr = true; }); xfPaintSoon(tx);
  };
  dc.onclose = () => { if (!tx.ended && !tx.finishing) xfEnd(tx, 'fail'); };
}
async function xfFinish(tx, c) {
  tx.finishing = true;
  if (tx.got !== tx.size || c.size !== tx.size || ((tx.crc ^ 0xffffffff) >>> 0) !== c.crc) return xfEnd(tx, 'cut');
  try {
    await tx.wq; if (tx.werr) throw new Error('write'); const out = await tx.sink.end();
    if (out instanceof Blob) { xfHold(tx.fid, out, tx.name); if (!IOS) saveBlob(out, tx.name); } // a browser that can show a download of its own gets one; iOS gets the card with "Сохранить" instead (a download started by a timer, not by a tap, is the one that "saved" nothing)
  } catch { return xfEnd(tx, 'fail'); }
  try { tx.dc.send(JSON.stringify({ k: 'ok' })); } catch {}
  xfEnd(tx, 'done');
}
function xfClick(act, mid, btn) {
  const m = chatMsgs.get(mid); if (!m?.file) return; const fid = m.file.id;
  if (act === 'get' || act === 'retry') return void xfStart(m);
  if (act === 'save' || act === 'again') return xfSave(fid, act === 'again');
  if (act === 'cancel') return xfEnd(xfRecvOf(m.file.id), 'cancel');
  if (act === 'withdraw') {
    if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.querySelector('.fl').textContent = t('fileWithdrawSure'); clearTimeout(btn._t); btn._t = setTimeout(() => { delete btn.dataset.sure; xfPaint(fid); }, 3500); return; }
    chatPost({ type: 'chat-del', id: mid });
  }
}
function xfWithdraw(fid) { // the card was deleted: nothing is served any more, nothing is received any more
  const f = xfOut.get(fid); if (f) { f.dead = true; xfOut.delete(fid); } xfHeld.delete(fid);
  for (const tx of [...xfTx.values()]) if (tx.fid === fid) xfEnd(tx, tx.role === 'send' ? 'withdrawn' : 'gone'); xfRes.delete(fid);
}
function xfPeerGone(id) { for (const tx of [...xfTx.values()]) if (tx.peer === id) xfEnd(tx, 'gone'); for (const m of chatMsgs.values()) if (m.file && m.from === id) paintMsg(m.id); }
function xfPeerBack(id, fresh) { if (fresh) for (const tx of [...xfTx.values()]) if (tx.peer === id) xfEnd(tx, 'gone'); for (const m of chatMsgs.values()) if (m.file && m.from === id) { if (fresh) m.file.gone = true; paintMsg(m.id); } } // (fresh: a new page of theirs, which has nothing of what the last one offered)
function xfReset() { for (const tx of [...xfTx.values()]) xfEnd(tx, 'cancel'); for (const f of xfOut.values()) f.dead = true; xfOut.clear(); xfRes.clear(); xfHeld.clear(); }
function paintFile(tx, m) { // a file card; with a preview (a picture sent "as a file") the card is the picture with the original behind a button
  const f = m.file, pv = !!m.img?.url, sig = pv ? 'fi' : 'f'; let btn = tx.querySelector('.fbtn');
  if (tx.dataset.built !== sig) {
    tx.dataset.built = sig; tx.className = 'txt fcard' + (pv ? ' withimg' : ''); tx.textContent = ''; tx.removeAttribute('style');
    const nm = mkEl('b', 'fname'); nm.textContent = f.name; nm.title = f.name; const sub = mkEl('span', 'fsub'); sub.textContent = [pv ? t('fileOrig') : '', fmtSize(f.size), extOf(f.name)].filter(Boolean).join(' · ');
    const bar = mkEl('span', 'fbar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.append(mkEl('i')); bar.hidden = true;
    const fact = mkEl('span', 'fact'); btn = mkEl('button', 'fbtn'); btn.type = 'button'; const btn2 = mkEl('button', 'fbtn alt'); btn2.type = 'button'; btn2.hidden = true; fact.append(btn, btn2);
    if (pv) {
      const im = m.img, who = (m.from === S.id ? S.name : m.name) || '', dm = imgDims(im, 200); tx.style.setProperty('--w', dm.w + 'px'); tx.style.setProperty('--ar', String(dm.ar));
      const ib = mkEl('button', 'img-btn'); ib.type = 'button'; ib.setAttribute('aria-label', t('imgOpen') + ': ' + t('imgFrom', { name: who }));
      const i = new Image(); i.alt = t('imgFrom', { name: who }); i.decoding = 'async'; i.draggable = false; i.src = m.img.url; ib.append(i);
      const meta = mkEl('span', 'fmeta'); meta.append(nm, sub, mkEl('span', 'fnote'), mkEl('span', 'fhint'), bar, fact); tx.append(ib, meta);
    } else {
      const ic = mkEl('span', 'fic'); ic.innerHTML = paperSvg(f.name, f.mime); ic.setAttribute('aria-hidden', 'true');
      tx.append(ic, nm, sub, mkEl('span', 'fnote'), mkEl('span', 'fhint'), bar, fact);
    }
  }
  const note = tx.querySelector('.fnote'), hint = tx.querySelector('.fhint'), bar = tx.querySelector('.fbar'), btn2 = tx.querySelector('.fbtn.alt'); let text = '', sub2 = '', err = false, frac = -1, act = '', label = '', act2 = '', label2 = '';
  const getLabel = pv ? t('fileGetOrig') : t('fileGet');
  if (m.from === S.id) { // the sender: who has it, and until when it can be had
    const o = xfOut.get(f.id), n = xfActive(f.id);
    if (!o) text = t('fileGoneMe'); else { text = n ? plural('dl', n) : o.got.size ? t('fileSavedBy', { n: o.got.size }) : t('fileNoOne'); sub2 = t('fileAvailMe'); act = 'withdraw'; label = t('fileWithdraw'); }
  } else {
    const rx = xfRecvOf(f.id), res = xfRes.get(f.id), here = peers.has(m.from) && !f.gone, held = xfHeld.get(f.id);
    if (rx) { act = 'cancel'; label = t('fileCancel'); if (rx.state === 'receiving') { frac = rx.got / rx.size; text = t('fileProg', { done: fmtSize(rx.got), total: fmtSize(rx.size), pct: Math.floor(frac * 100) }); } else { text = t('fileConnecting'); frac = 0; } }
    else if (res?.state === 'done') {
      if (res.saved) { text = t('fileDone'); if (here) { act = 'get'; label = t('fileAgain'); } } // a write that was seen to finish
      else {
        text = t('fileGot'); // received, in this tab; nobody has seen it saved
        if (held) {
          const inApp = IOS && !canShareFiles(); sub2 = inApp ? t('fileInApp') : IOS ? t('fileGotShare') : t('fileGotAuto');
          if (IOS) { act = 'save'; label = t('fileSave'); if (held.tried) { act2 = 'again'; label2 = t('fileSaveAgain'); } } else { act = 'again'; label = t('fileSaveAgain'); }
        } else if (here) { act = 'get'; label = t('fileAgain'); }
      }
    }
    else if (res?.state === 'fail') { text = xfFailText(res.why, m.from, m.name); err = true; if (here) { act = 'retry'; label = t('fileRetry'); } }
    else if (!here) text = f.gone ? t('fileGoneMe') : t('fileGone', { name: m.name });
    else { text = t('fileAvail', { name: m.name }); act = 'get'; label = getLabel; }
  }
  note.textContent = text; note.hidden = !text; note.classList.toggle('err', err); hint.textContent = sub2; hint.hidden = !sub2; bar.hidden = frac < 0; tx.classList.toggle('is-run', frac >= 0); if (frac >= 0) { bar.style.setProperty('--p', frac.toFixed(3)); tx.style.setProperty('--p', frac.toFixed(3)); bar.setAttribute('aria-valuenow', String(Math.floor(frac * 100))); bar.setAttribute('aria-label', text); }
  const fact = btn.parentNode; fact.hidden = !act; // no button, no row
  btn.hidden = !act; btn.classList.toggle('danger', act === 'withdraw'); btn.classList.toggle('primary', act === 'save' || (act === 'get' && !xfRes.has(f.id)));
  const setBtn = (b, a, l) => { if (b.dataset.xf !== a) { b.dataset.xf = a; b.innerHTML = svg(a === 'get' || a === 'save' || a === 'again' ? 'download' : a === 'retry' ? 'reset' : 'x', 'ic-s') + '<span class="fl"></span>'; delete b.dataset.sure; } };
  setBtn(btn, act, label); if (!(act === 'withdraw' && btn.dataset.sure)) btn.querySelector('.fl').textContent = label;
  btn2.hidden = !act2; if (act2) { setBtn(btn2, act2, label2); btn2.querySelector('.fl').textContent = label2; }
}

// -- search: this page only, nothing is sent anywhere. Case-insensitive, Ё = Е, matches are wrapped in <mark> built from text nodes (never from HTML)
const srch = { on: false, hits: [], i: -1, T: 0, scroll: 0, pending: false };
const foldCh = (c) => { let l = c.toLocaleLowerCase(lang); if (l.length !== c.length) l = c.toLowerCase(); if (l.length !== c.length) l = c; return l === 'ё' ? 'е' : l; }; // one UTF-16 unit in, one out: offsets in the folded text are offsets in the real text
const foldStr = (s) => { let o = ''; for (let i = 0; i < s.length; i++) o += foldCh(s[i]); return o; };
function searchClear() { for (const mk of $$('mark', chatLog)) { const p = mk.parentNode; mk.replaceWith(document.createTextNode(mk.textContent)); p.normalize(); } srch.hits = []; srch.i = -1; }
function searchRun(keep) {
  chatEarlier(); srch.pending = false; const prev = srch.i; searchClear(); const q = foldStr($('#chatSearchIn').value.normalize('NFC').trim()); const n = $('#chatSearchN');
  if (!q) { n.textContent = ''; return; }
  for (const el of $$('.msg:not(.deleted) .who b, .msg:not(.deleted) .txt:not(.imgbox):not(.fcard), .msg:not(.deleted) .fname', chatLog)) {
    if (el.matches('.who b') && el.closest('.msg.grp')) continue; // (its name is not shown)
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = []; for (let x = w.nextNode(); x; x = w.nextNode()) nodes.push(x);
    for (const node of nodes) {
      const hay = foldStr(node.data), at = []; for (let i = hay.indexOf(q); i >= 0; i = hay.indexOf(q, i + q.length)) at.push([i, i + q.length]); if (!at.length) continue;
      let cur = node, used = 0; for (const [s, e] of at) { const mid = cur.splitText(s - used), rest = mid.splitText(e - s), mk = document.createElement('mark'); mid.replaceWith(mk); mk.append(mid); srch.hits.push(mk); cur = rest; used = e; }
    }
  }
  if (!srch.hits.length) { n.textContent = t('searchNone'); return; }
  searchGo(keep && prev >= 0 ? Math.min(prev, srch.hits.length - 1) : srch.hits.length - 1, !keep); // the newest match first
}
function searchGo(i, scroll = true) {
  const h = srch.hits; if (!h.length) return; srch.hits[srch.i]?.classList.remove('cur'); srch.i = (i + h.length) % h.length; const mk = h[srch.i]; mk.classList.add('cur');
  $('#chatSearchN').textContent = t('searchOf', { i: srch.i + 1, n: h.length }); if (scroll) mk.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' });
}
const searchSoon = () => { if (!srch.on || srch.pending) return; clearTimeout(srch.T); srch.T = setTimeout(() => searchRun(true), 150); };
function searchOpen() {
  chatEarlier(); if (srch.on) return $('#chatSearchIn').focus(); srch.on = true; srch.scroll = chatLog.scrollTop + chatLog.clientHeight; /* (the lower edge: on a phone the keyboard is still there when the search closes, and goes a moment later) */ $('#chatSearch').hidden = false; const b = $('#chatSearchBtn'); b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-label', t('searchClose')); $('#chatSearchIn').focus({ preventScroll: true });
}
function searchClose(quiet) {
  if (!srch.on) return; srch.on = false; clearTimeout(srch.T); searchClear(); $('#chatSearchIn').value = ''; $('#chatSearchN').textContent = ''; $('#chatSearch').hidden = true;
  const b = $('#chatSearchBtn'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', t('searchOpen')); if (!quiet) { const at = srch.scroll, back = () => { chatLog.scrollTop = at - chatLog.clientHeight; chatLog.keep(); }; back(); requestAnimationFrame(() => { if (!srch.on) back(); }); /* (the list may still be gliding to a hit: a last piece of that way comes after the first order) */ b.focus({ preventScroll: true }); }
}
$('#chatSearchBtn').onclick = () => (srch.on ? searchClose() : searchOpen());
$('#chatSearchIn').addEventListener('input', () => { clearTimeout(srch.T); srch.pending = true; srch.T = setTimeout(() => searchRun(false), 150); });
$('#chatSearchIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (srch.pending) { clearTimeout(srch.T); searchRun(false); } else searchGo(srch.i + (e.shiftKey ? -1 : 1)); } });
$('#chatSearchNext').onclick = () => searchGo(srch.i + 1); $('#chatSearchPrev').onclick = () => searchGo(srch.i - 1);
if (window.visualViewport) { // the on-screen keyboard must never cover the composer: Safari ignores interactive-widget, so follow visualViewport
  const vv = window.visualViewport, root = document.documentElement; let winH = innerHeight;
  const fieldUp = () => { // the field that is typed in stays above the keyboard, also inside a sheet that has just become lower
    const f = document.activeElement; if (!f?.matches?.('input,textarea')) return; let b = f.parentElement; while (b && b !== document.body && !(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement;
    if (!b || b === document.body) return; const r = f.getBoundingClientRect(), p = b.getBoundingClientRect(), low = Math.min(p.bottom, vv.offsetTop + vv.height) - 12; if (r.bottom > low) b.scrollTop += r.bottom - low; else if (r.top < p.top + 8) b.scrollTop -= p.top + 8 - r.top;
  };
  const onVV = () => {
    const zoomed = vv.scale > 1.02, k = zoomed ? 0 : Math.max(0, innerHeight - vv.height - vv.offsetTop), kb = k > 80 ? Math.round(k) : 0, was = root.style.getPropertyValue('--kb'); // (a page enlarged with two fingers is no keyboard)
    root.style.setProperty('--kb', kb + 'px'); root.style.setProperty('--vvt', (zoomed || innerHeight - vv.height < 80 ? 0 : Math.max(0, Math.round(vv.offsetTop))) + 'px'); root.classList.toggle('kb-up', kb > 0); // (--vvt: how far an iPhone has moved the page up behind the keyboard; what stands at the top follows)
    if (kb && was !== kb + 'px') fieldUp(); if (Math.abs(innerHeight - winH) > 1) { winH = innerHeight; if (!$('#call').hidden) layout(); } // (the newest iPhones make the page itself lower and send no "resize")
  };
  vv.addEventListener('resize', onVV); vv.addEventListener('scroll', onVV);
}

// ---------------- recording (local file; others are notified) ----------------
const steady = (fn, ms) => { try { const u = URL.createObjectURL(new Blob([`let busy = 0; onmessage = () => { busy = 0; }; setInterval(() => { if (!busy) { busy = 1; postMessage(0); } }, ${ms})`], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = () => { try { fn(); } finally { w.postMessage(0); } }; return () => { w.terminate(); URL.revokeObjectURL(u); }; } catch { const i = setInterval(fn, ms); return () => clearInterval(i); } }; // a clock that goes on in a tab behind another one (a page's own timers tick once a second there: the recording of a lesson was a slide show). It waits for the page: ticks that pile up on a slow computer would leave no time for anything else
addEventListener('beforeunload', (e) => { if (S.rec) { e.preventDefault(); e.returnValue = ''; } }); // (a reload would throw the recording away)
function startRec() {
  const ctx = ensureAudioCtx(); const dest = ctx.createMediaStreamDestination(); const nodes = new Map();
  const addAudio = (tr) => { if (!tr || nodes.has(tr.id)) return; try { const n = ctx.createMediaStreamSource(new MediaStream([tr])); n.connect(dest); nodes.set(tr.id, n); } catch {} };
  const name = `glass-${S.room}-`; if (S.audioTrack) addAudio(S.audioTrack); if (S.shareAudio) addAudio(S.shareAudio); for (const p of peers.values()) p.stream.getAudioTracks().forEach(addAudio); $$('#grid audio').forEach((a) => a.srcObject?.getAudioTracks().forEach(addAudio)); // (the voices, and the sound of what is shown)
  // the file is kept and sent on, so it wears the look of the call: the name of the site and the day at the foot, the letter in the sky of its person where a camera is off
  const W = 1280, H = 720, FOOT = 34, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H; const x = cvs.getContext('2d'), SERIF = '"Glass Pliant",system-ui,sans-serif', medals = new Map(), day = new Date().toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  try { for (const f of [`700 20px ${SERIF}`]) document.fonts.load(f, 'АяGz1').then(() => medals.clear()).catch(() => {}); } catch {}
  const medal = (l, px, ink) => { const k = l + px + ink; let c = medals.get(k); if (!c) { c = document.createElement('canvas'); c.width = c.height = Math.ceil(px * 1.3); drawLetter(c.getContext('2d'), c.width / 2, c.height / 2, px, l, ink); medals.set(k, c); } return c; }; // (drawn once, not thirty times a second)
  const cell = (tl, dx, dy, dw, dh, contain) => {
    x.save(); x.beginPath(); x.roundRect(dx, dy, dw, dh, 5); x.clip(); x.fillStyle = '#000b14'; x.fillRect(dx, dy, dw, dh);
    const own = tl.own, v = own ? S.shareEl : tl.video, ok = v?.videoWidth && (own || tl.isScreen || (!tl.el.classList.contains('cam-off') && !tl.el.classList.contains('vpaused')));
    if (ok) { const s = (contain || tl.el.classList.contains('contain') ? Math.min : Math.max)(dw / v.videoWidth, dh / v.videoHeight); const vw = v.videoWidth * s, vh = v.videoHeight * s; if (!own && tl.video.classList.contains('mirror')) { x.translate(dx + dw, 0); x.scale(-1, 1); x.drawImage(v, dw / 2 - vw / 2 + 0, dy + (dh - vh) / 2, vw, vh); } else x.drawImage(v, dx + (dw - vw) / 2, dy + (dh - vh) / 2, vw, vh); }
    else { const root = document.documentElement.style, c = tl.el.style?.getPropertyValue('--ivory') ? tl.el.style : root, ink = c.getPropertyValue('--ivory') || '#eef1f6'; x.fillStyle = c.getPropertyValue('--onyx-0') || '#00304f'; x.fillRect(dx, dy, dw, dh); const m = medal(initial(tl.name), Math.round(Math.min(dw, dh) * 0.7), ink); x.drawImage(m, dx + (dw - m.width) / 2, dy + dh * 0.47 - m.height / 2); }
    x.restore(); x.font = '500 18px "Glass Signs","Glass Pliant",system-ui,sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; let label = tl.name; while (label.length > 2 && x.measureText(label).width > dw - 44) label = label.slice(0, -2) + '…'; const tw = x.measureText(label).width + 24; x.fillStyle = (tl.el.style?.getPropertyValue('--onyx-0') || document.documentElement.style.getPropertyValue('--onyx-0') || '#00304f'); x.beginPath(); x.roundRect(dx, dy + dh - 36, tw, 36, [0, 16, 0, 0]); x.fill(); x.fillStyle = (tl.el.style?.getPropertyValue('--ivory') || document.documentElement.style.getPropertyValue('--ivory') || '#eef1f6'); x.fillText(label, dx + 12, dy + dh - 17);
  };
  const frame = () => { // the foot and the edge: never over a face
    x.font = `700 19px ${SERIF}`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = document.documentElement.style.getPropertyValue('--ivory') || '#eef1f6'; const y = H - FOOT / 2 - 2; x.fillText('Glass', 20, y); x.textAlign = 'right'; x.fillText(day, W - 20, y);
  };
  const draw = () => { x.fillStyle = skyNow(); x.fillRect(0, 0, W, H); faces(W, H - FOOT); frame(); };
  const faces = (W, H) => {
    const all = [...tiles.values()]; if (!all.length) return;
    // The screen is the lead; with its own line (protocol 5) every face stays in the strip, the presenter's included. Our own screen comes from the hidden element that plays it.
    const mine = S.sharing && S.shareEl ? { own: true, isSelf: false, name: S.name, el: { classList: { contains: () => true } }, video: S.shareEl } : null, theirs = [...screens.values()].find((q) => q.el.classList.contains('lead')) || [...screens.values()][0];
    const sharer = mine || theirs || all.find((tl) => !tl.isSelf && shReal(peers.get(tl.id)) && !isDual(peers.get(tl.id))); const g = 8;
    const board = !sharer && AN?.sess?.kind === 'board' ? AN.sess : null; // (a board is recorded like a share: the sheet is the lead, the faces stand in the strip)
    if (sharer || board) {
      const others = all.filter((a) => a !== sharer), sw = others.length ? W * .78 : W, dx = g, dy = g, dw = sw - 2 * g, dh = H - 2 * g;
      if (sharer) { cell(sharer, dx, dy, dw, dh, true); const v = sharer.own ? S.shareEl : sharer.video; if (AN?.sess?.kind === 'share' && v?.videoWidth) { const k = Math.min(dw / v.videoWidth, dh / v.videoHeight), vw = v.videoWidth * k, vh = v.videoHeight * k; AN.renderInk(x, { x: dx + (dw - vw) / 2, y: dy + (dh - vh) / 2, w: vw, h: vh }); } } // the marks are part of the picture: they go into the file
      else { const ar = (board.ar || 160) / 100, k = Math.min(dw / ar, dh), bw = k * ar, bh = k, bx = dx + (dw - bw) / 2, by = dy + (dh - bh) / 2; x.fillStyle = '#14100d'; x.fillRect(dx, dy, dw, dh); x.fillStyle = '#fff3e0'; x.beginPath(); x.roundRect(bx, by, bw, bh, 8); x.fill(); AN.renderInk(x, { x: bx, y: by, w: bw, h: bh }); }
      others.forEach((o, i) => { const h = (H - g) / others.length - g; cell(o, sw, g + i * (h + g), W - sw - g, h); }); return;
    }
    const n = all.length; let best = 1, bA = 0; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c); const a = Math.min((W - g) / c, ((H - g) / r) * 1.78); if (a > bA) { bA = a; best = c; } }
    const cols = best, rows = Math.ceil(n / cols), cw = (W - g * (cols + 1)) / cols, ch = (H - g * (rows + 1)) / rows;
    all.forEach((tl, i) => { const r = Math.floor(i / cols), short = r === rows - 1 ? (cols - (n - r * cols)) * (cw + g) / 2 : 0; cell(tl, g + short + (i % cols) * (cw + g), g + r * (ch + g), cw, ch); }); // (a row that is not full stands in the middle)
  };
  const mimes = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; const mime = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const stream = new MediaStream([...cvs.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 }); const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType }), file = name + stampName().slice(0, 13) + (rec.mimeType.includes('mp4') ? '.mp4' : '.webm'); if (IS_IOS) return void handOut('recReady', blob, file); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000); toast({ icon: 'check', text: t('recSaved'), dwell: 4500 }); };
  const timer = steady(draw, 1000 / 30); rec.start(1000);
  S.rec = { rec, timer, nodes, addAudio }; broadcastState(); updateControls();
}
let recT = null; const recSimple = () => { dismiss(recT, true); recT = S.rec && S.simple && S.live ? toast({ icon: 'rec', text: t('recSimple'), sticky: true, keep: true, actions: [{ label: t('recStopIt'), run: stopRec }] }) : null; }; // (the simple view has neither the sign nor the menu: the way to stop it stands on the page itself)
function stopRec() { const r = S.rec; if (!r) return; S.rec = null; recSimple(); r.timer(); try { r.rec.stop(); } catch {} r.nodes.forEach((n) => { try { n.disconnect(); } catch {} }); broadcastState(); updateControls(); }

// ---------------- settings ----------------
async function openSheet() {
  renderQuality(); renderSwitches();
  const n = await buildDeviceSelects($('#sheetDevices'), async (k) => {
    if (k === 'mic') await swapAudio();
    else if (k === 'cam' && S.videoTrack) { await startVideo(); await setOutgoingVideo(S.videoTrack); }
    else if (k === 'spk') spkSet();
  });
  $('#devSec').hidden = !n; placeThumbs(true);
}
function renderQuality() { $$('#qualitySeg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.q === S.quality))); $('#qualityHint').textContent = t({ ultra: 'qHintUltra', max: 'qHintMax', balanced: 'qHintBal', saver: 'qHintSave' }[S.quality]); }
function setOtherMon(on) { S.otherMon = !!on; try { localStorage.setItem('glass.mon2', on ? '1' : '0'); } catch {} renderSwitches(); if (S.sharing) layout(); live(t('monT')); }
function renderSwitches() { $('#spatialBtn').hidden = IS_IOS; const sw = $('#secShowWrap'); if (sw) sw.hidden = !S.stageUsed; $('#monBtn')?.setAttribute('aria-checked', String(S.otherMon)); for (const [id, on] of [['studioBtn', S.studio], ['denoiseBtn', S.denoise && !S.studio], ['sharpBtn', S.sharp], ['autoHideBtn', S.autoHide], ['spatialBtn', S.spatial], ['glowBtn', S.glow], ['soundsBtn', S.sounds], ['simpleBtn', S.simple]]) $('#' + id).setAttribute('aria-checked', String(!!on)); }
function placeThumbs(instant) { // one gliding thumb, moved by transform
  $$('.seg').forEach((seg) => {
    const on = seg.querySelector('[aria-checked="true"]'), th = seg.querySelector('.seg-thumb'); if (!on || !seg.offsetWidth) return;
    if (instant) th.style.transition = 'none'; th.style.width = on.offsetWidth + 'px'; th.style.translate = on.offsetLeft - th.offsetLeft + 'px 0'; if (instant) { void th.offsetWidth; th.style.transition = ''; }
  });
}
async function applyCameraRes() { const tr = S.rawVideo; if (!tr) return; const v = videoConstraints(); const big = S.cap4k ? { width: { ideal: 3840 }, height: { ideal: 2160 } } : v; try { await tr.applyConstraints({ width: big.width, height: big.height, frameRate: v.frameRate, ...(S.zoomHw && S.zoom > 1.001 ? zoomCons(S.zoom) : {}) }); } catch { if (S.cap4k) { S.cap4k = false; S.can4k = false; zoomUI(); } } } // applyConstraints replaces the set: the optical zoom is restated with it
$$('#qualitySeg button').forEach((b) => (b.onclick = (e) => { S.quality = b.dataset.q; put('gc-quality', S.quality); renderQuality(); placeThumbs(e.detail === 0); applyCameraRes(); applyQuality(); }));
$('#qualitySeg').addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const bs = $$('#qualitySeg button'), i = bs.indexOf(document.activeElement); const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; e.preventDefault(); n.focus(); n.click(); });
$('#sharpBtn').onclick = () => { S.sharp = !S.sharp; put('gc-sharp', S.sharp ? '1' : '0'); for (const tr of [S.rawVideo, S.videoTrack]) if (tr) tr.contentHint = S.sharp ? 'detail' : 'motion'; renderSwitches(); applyQuality(); };
$('#spatialBtn').onclick = () => { if (!window.StereoPannerNode) return toast(t('capNo')); S.spatial = !S.spatial; put('gc-spatial', S.spatial ? '1' : '0'); renderSwitches(); applySpatial(); };
$('#autoHideBtn').onclick = () => { S.autoHide = !S.autoHide; put('gc-autohide', S.autoHide ? '1' : '0'); renderSwitches(); wakeUI(); };
$('#monBtn').onclick = () => setOtherMon(!S.otherMon);
$('#soundsBtn').onclick = () => { S.sounds = !S.sounds; try { localStorage.setItem('gc-sounds', S.sounds ? '1' : '0'); } catch {} renderSwitches(); if (S.sounds) snd('hand', true); };
$('#glowBtn').onclick = () => { S.glow = !S.glow; put('gc-glow', S.glow ? '1' : '0'); renderSwitches(); glowSync(); };
$('#studioBtn').onclick = async () => { S.studio = !S.studio; put('gc-studio', S.studio ? '1' : '0'); renderSwitches(); await swapAudio(); soundAnew(); };
const soundAnew = () => { if (S.sfuMode) restartSfu(); else for (const p of [...peers.values()]) renegotiate(p); }; // (stereo and the bit rate stand in the description a connection is made with)
$('#denoiseBtn').onclick = async () => { const was = S.studio; if (S.studio) { S.studio = false; put('gc-studio', '0'); S.denoise = true; } else S.denoise = !S.denoise; put('gc-denoise2', S.denoise ? '1' : '0'); renderSwitches(); await swapAudio(); if (was) soundAnew(); };

// ---------------- the simple view: three large keys with words, nothing to press by accident. By a link (?simple=1, for this visit) or by the switch in Settings (kept on this device). The way back is asked twice.
S.simple = false; S.simpleLink = false;
function simpleSync() {
  const micOn = S.live ? micShown() : S.micOn, camOn = S.live ? camShown() : S.camOn; document.body.classList.toggle('simple', S.simple); document.body.classList.toggle('simple-link', S.simple && S.simpleLink); if (!S.simple) return;
  $('#kwMic').textContent = t(micOn ? 'kwMic' : 'kwMicOff'); $('#kwCam').textContent = t(camOn ? 'kwCam' : 'kwCamOff'); $('#kwLeave').textContent = t('kwLeave'); if (!$('#lobby').hidden) paintLobbyRoom();
}
function setSimple(on, link) {
  S.simple = !!on; S.simpleLink = !!(on && link); try { if (link) sessionStorage.setItem('gc-simple', '1'); else sessionStorage.removeItem('gc-simple'); if (!link) localStorage.setItem('gc-simple', on ? '1' : '0'); } catch {}
  if (!on && /[?&]simple=1/.test(location.search)) history.replaceState({}, '', location.pathname);
  if (on) { AN?.setDrawing(false); anHintDrop(); } if (on && open) closeOverlay(true, true); if (on && S.pin) S.pin = null; document.body.classList.toggle('simple', S.simple); $('#waiting .lede').textContent = t(S.simple ? 'simpleAlone' : 'aloneLede'); renderSwitches(); simpleSync(); recSimple();
  if (!on && !$('#lobby').hidden && S.room) { paintLobbyRoom(); if (!S.live) ncStart(); } layout(); wakeUI(); if (S.live) broadcastState(); /* (a leader with the simple view is not counted among those who answer a poll) */ if (!$('#lobby').hidden) setAmbient('lobby', true); callsM?.words(); // (the waiting screen of a call to a friend has words of its own)
}
function simpleBoot() { const q = /[?&]simple=([01])/.exec(location.search)?.[1]; let ls = false, ss = false; try { ls = localStorage.getItem('gc-simple') === '1'; ss = sessionStorage.getItem('gc-simple') === '1'; } catch {} if (q === '1' || (q !== '0' && ss)) setSimple(true, true); else if (q === '0') setSimple(false); else if (ls) setSimple(true); }
function ask(title, text, yes, no, run, v, danger) { // the safe answer comes first; `danger`: the other one is said in terracotta
  const d = $('#ask'); $('#askT').textContent = t(title, v); $('#askP').textContent = text ? t(text, v) : ''; $('#askYes').classList.toggle('danger', !!danger); $('#askP').hidden = !text; $('#askYes').textContent = t(yes); $('#askNo').textContent = t(no);
  $('#askYes').onclick = () => { d.close(); run(); }; $('#askNo').onclick = () => d.close(); if (!d.open) d.showModal();
}
$('#simpleBtn').onclick = () => setSimple(!S.simple);
$$('[data-simpleoff]').forEach((b) => (b.onclick = () => ask('simpleOffT', 'simpleOffP', 'simpleOffY', 'simpleOffN', () => setSimple(false))));

// ---------------- effects ----------------
let fxTab = 'enh'; const fxGroup = { enh: 'all', bg: 'all', face: 'all', mask: 'all', filter: 'all' }; let fxQuery = '';
function refreshFxLive() { const v = $('#fxLive video'); if ($('#fxWrap').hidden && open?.name !== 'fx') return; const tr = S.videoTrack; if ((v.srcObject?.getVideoTracks?.()[0] || null) !== (tr || null)) v.srcObject = tr ? new MediaStream([tr]) : null; v.classList.toggle('mirror', S.facing === 'user'); $('#fxLive').classList.toggle('empty', !tr); v.play?.().catch(() => {}); }
let inkBox = null;
function placeInk(instant) { // the hairline under the tabs runs to its new place front edge first
  const tabs = $('#fxTabs'), on = tabs.querySelector('[aria-selected="true"]'), ink = tabs.querySelector('.tab-ink'); if (!on || !tabs.offsetWidth) return;
  const to = { l: on.offsetLeft, w: on.offsetWidth }, set = (b) => { ink.style.transform = `translateX(${b.l}px) scaleX(${b.w / 100})`; };
  if (instant || !inkBox || RM.matches) { ink.style.transition = 'none'; set(to); void ink.offsetWidth; ink.style.transition = ''; inkBox = to; return; }
  const l = Math.min(inkBox.l, to.l), r = Math.max(inkBox.l + inkBox.w, to.l + to.w); ink.style.transitionDuration = '170ms'; set({ l, w: r - l });
  clearTimeout(ink._t); ink._t = setTimeout(() => { ink.style.transitionDuration = ''; set(to); }, 110); inkBox = to;
}
$$('#fxTabs [role="tab"]').forEach((b) => (b.onclick = (e) => { if (fxTab !== b.dataset.tab) { fxQuery = ''; $('#fxSearch').value = ''; } fxTab = b.dataset.tab; renderFx(); fxShow(); placeInk(e.detail === 0); if (!RM.matches) $('#fxGrid').animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], Mv.spring('sheet')); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }));
// the previews: our own engine on the drawn portrait (scripts/fxthumbs.mjs), 2-4 KB each, fetched when a row is about to be seen
const tabEdges = (e) => { e.classList.toggle('can-left', e.scrollLeft > 4); e.classList.toggle('can-right', e.scrollLeft + e.clientWidth < e.scrollWidth - 4); }; { const e = $('#fxTabs'); e.addEventListener('scroll', () => tabEdges(e), { passive: true }); new ResizeObserver(() => tabEdges(e)).observe(e); }
const FXPIC = '/art/v4/fx/', fxSee = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const i = e.target; fxSee.unobserve(i); i.onload = () => i.classList.add('in'); i.onerror = () => { i.closest('.fx-chip')?.classList.add('is-plain'); i.outerHTML = svg('blend'); }; i.src = i.dataset.src; } }, { root: $('#fxGrid'), rootMargin: '60px 0px' });
function renderFx() {
  $$('#fxTabs [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === fxTab)));
  const isEnh = fxTab === 'enh'; $('#fxSearchWrap').hidden = isEnh; $('#fxRandom').hidden = isEnh;
  const all = Fx.CATALOG[fxTab]; const gs = Fx.GROUPS[fxTab] || {}; const counts = {}; all.forEach((i) => (counts[i.g || 'classic'] = (counts[i.g || 'classic'] || 0) + 1));
  const gk = Object.keys(gs).filter((k) => counts[k]);
  $('#fxGroups').hidden = isEnh || !!fxQuery.trim() || !gk.length;
  $('#fxGroups').innerHTML = [`<button class="pill" type="button" data-g="all" aria-pressed="${fxGroup[fxTab] === 'all'}">${esc(t('all'))}<small>${all.length}</small></button>`, ...gk.map((k) => `<button class="pill" type="button" data-g="${k}" aria-pressed="${fxGroup[fxTab] === k}">${esc(gs[k][lang === 'ru' ? 0 : 1])}<small>${counts[k]}</small></button>`)].join('');
  $$('#fxGroups button').forEach((b) => (b.onclick = () => { fxGroup[fxTab] = b.dataset.g; renderFx(); }));
  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е'), q = norm(fxQuery.trim()); // (a search goes through the whole tab)
  const items = all.filter((i) => (q || i.id === 'none' || fxGroup[fxTab] === 'all' || (i.g || 'classic') === fxGroup[fxTab]) && (!q || norm(i.ru).includes(q) || i.en.toLowerCase().includes(q)));
  // a choice only moves the mark: the list, its scroll and its pictures stay
  const g = $('#fxGrid'), onOf = (id) => String(isEnh ? !!Fx.cfg[id] : Fx.cfg[fxTab] === id), sig = [lang, fxTab, fxGroup[fxTab], q, all.length, items.map((i) => +Fx.filterAvailable(i.id)).join('')].join('|');
  if (g._sig === sig) $$('.fx-chip', g).forEach((b) => b.setAttribute('aria-pressed', onOf(b.dataset.id)));
  else {
    g._sig = sig; const kind = fxTab + fxGroup[fxTab] + q, top = g._kind === kind ? g.scrollTop : 0; g._kind = kind;
    g.innerHTML = items.map((i) => { const ok = Fx.filterAvailable(i.id), plain = i.id === 'none' || i.id === 'image', pic = plain ? svg(i.id) : `<img alt="" width="240" height="180" decoding="async" data-src="${FXPIC}${fxTab}/${esc(i.id)}${isEnh ? '-2' : ''}.webp">`; const wide = isEnh ? `<small>${esc(t('fxEnh_' + i.id))}</small>` : ''; return `<button class="fx-chip${plain ? ' is-plain' : ''}${isEnh ? ' is-wide' : ''}" type="button" data-id="${esc(i.id)}" aria-pressed="${onOf(i.id)}" ${ok ? '' : `disabled title="${esc(t('fxNoFilter'))}"`}><span class="th">${pic}<span class="tick">${svg('check')}</span></span><span class="nm">${esc(i.id === 'none' ? t('fxOff') : i[lang])}${wide}</span></button>`; }).join('');
    g.scrollTop = top; $$('.fx-chip', g).forEach((b) => (b.onclick = () => pickFx(fxTab, b.dataset.id)));
    if (!items.some((i) => i.id !== 'none')) g.insertAdjacentHTML('beforeend', `<div class="fx-empty" role="status">${scene2('lens')}<p>${esc(t('fxEmpty'))}</p></div>`);
    fxSee.disconnect(); $$('img[data-src]', g).forEach((i) => fxSee.observe(i));
  }
  fxHint(); placeInk(true);
}
$('#fxSearch').oninput = (e) => { fxQuery = e.target.value; renderFx(); };
$('#fxRandom').onclick = () => { const pool = Fx.CATALOG[fxTab].filter((i) => i.id !== 'none' && i.id !== 'image' && Fx.filterAvailable(i.id) && (fxGroup[fxTab] === 'all' || (i.g || 'classic') === fxGroup[fxTab])); if (pool.length) pickFx(fxTab, pool[Math.floor(Math.random() * pool.length)].id).then(() => fxShow(true)); };
function fxShow(smooth) { if (!smooth && getComputedStyle($('#fxGrid')).overflowY === 'visible') return; /* (a short phone scrolls the whole panel: its head stays in sight) */ $('#fxGrid [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', behavior: smooth && !RM.matches ? 'smooth' : 'auto' }); } // the chosen one is in sight
$('#fxReset').onclick = async () => { Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none', frame: false, light: false }); await applyFx(); };
function fxHint() {
  const h = $('#fxHint'); const st = Fx.status; const wantFace = Fx.needsFace();
  h.textContent = st === 'loading' ? t('fxLoading') : st === 'error' ? t('fxError') : !S.rawVideo ? t('fxNoCam') : wantFace && Fx.running() && !Fx.faceFound() ? t('fxNoFace') : fxTab === 'face' || fxTab === 'mask' ? t('fxFace') : '';
}
// The background was chosen to hide the room: until it is ready the whole picture is a blur, and that is said; when it did not load, too.
function fxBgSay() {
  clearTimeout(S.fxBgA); S.fxBgA = setTimeout(() => { if (S.fxBgT && pile.includes(S.fxBgT) && S.fxBgT.o.k === 'wait') fxBgSay(); }, 700); // (the first mask makes no event of its own)
  const st = Fx.status, on = S.rawVideo && Fx.cfg.bg !== 'none' && Fx.running(), was = S.fxBgT && pile.includes(S.fxBgT) ? S.fxBgT : null, kind = !on || Fx.bgReady() ? '' : st === 'error' ? 'fail' : 'wait';
  if (was && was.o.k === kind) return; if (was) dismiss(was, true); S.fxBgT = null; if (!kind) return;
  S.fxBgT = toast(kind === 'wait' ? { k: kind, icon: 'spin', text: t('fxBgWait'), sticky: true } : { k: kind, kind: 'err', icon: 'alert', text: t('fxBgFail'), sticky: true, actions: [{ label: t('camRetry'), primary: true, run: () => Fx.ensureModels() }, { label: t('fxBgOff'), run: () => { Fx.cfg.bg = 'none'; applyFx(); } }] });
}
Fx.onStatus.cb = (s) => { if (!$('#fxWrap').hidden) fxHint(); clearTimeout(S.fxBgW); S.fxBgW = setTimeout(fxBgSay, s === 'loading' ? 3000 : 400); };
Fx.onLib.cb = () => { if (!$('#fxWrap').hidden) renderFx(); };
setInterval(() => { if (!$('#fxWrap').hidden) fxHint(); }, 700);
async function pickFx(tab, id) {
  if (tab === 'enh') { Fx.cfg[id] = !Fx.cfg[id]; return applyFx(); }
  if (tab === 'bg' && id === 'image') {
    const f = $('#bgFile'); f.onchange = () => { const file = f.files[0]; if (!file) return; const img = new Image(); img.onerror = () => toast({ kind: 'err', icon: 'alert', text: t('bgBad'), dwell: 6000 }); img.onload = async () => { Fx.setBgImage(img); Fx.keepBgImage(file); Fx.cfg.bg = 'image'; await applyFx(); }; img.src = URL.createObjectURL(file); f.value = ''; }; f.click(); return;
  }
  Fx.cfg[tab] = id; await applyFx();
}
async function applyFx() { Fx.save(); renderFx(); await pipelineChanged(); setTimeout(fxBgSay, 400); updateControls(); renderFx(); refreshFxLive(); await Fx.ensureModels(); setTimeout(() => { fxHint(); fxBgSay(); }, 400); } // (the picture goes through the effects at once, blurred as a whole until the model is here: nobody sees the room that was to be hidden)

// ---------------- room protection (host) ----------------
// ---- moderation by the host: ask somebody to mute, take somebody out. Muting is a polite request that the other page applies to its own microphone (the media never pass through the server, so nothing can force it); the person can switch it back on.
function onMod(m) {
  if (m.a === 'mute') {
    if (S.micOn) { S.micOn = false; micSet(); broadcastState(); updateControls(); live(t('liveMicOff')); refreshTip(); }
    toast({ icon: 'mic-off', text: t(m.all ? 'modMutedAll' : 'modMutedMe', { name: m.name || '' }), dwell: 6000 });
  } else if (m.a === 'removed') { const nm = S.kickName || '', gone = S.kickGone; S.kickName = ''; if (nm) toast({ icon: 'check', text: t('kickDone', { name: nm }), dwell: S.cr && !gone && !S.roomInfo.locked ? 12000 : 4000, actions: S.cr && !gone && !S.roomInfo.locked ? [{ label: t('kickLock'), run: kickLock }] : [] }); }
}
function kickLock() { // from another browser a person who was taken out could come straight back: the room is closed for newcomers
  if (S.hostId !== S.id || !wsSend({ type: 'protect', locked: true })) return; S.prot = { pass: S.pass || '', approve: !!S.roomInfo.approve, allowed: [], ...S.prot, locked: true }; toast({ icon: 'lock', text: t('kickLocked'), dwell: 6000 });
}
function modMute(id) { const p = peers.get(id); if (!p || S.hostId !== S.id) return; wsSend({ type: 'mod', a: 'mute', id }); toast({ icon: 'mic-off', text: t('modMuteAsked', { name: p.name }), dwell: 3000 }); }
function presenterGone(p, ms = 45000) { // somebody who was presenting a screen to us lost their connection (a reload, a drop): say so, instead of letting the lesson picture vanish without a word. The lesson comes back by itself when their share returns.
  if (S.sharing || !p?.state?.sharing || (S.tgItem && pile.includes(S.tgItem))) return; S.tgFor = p.id;
  S.tgItem = toast({ icon: 'spin', text: t('presBack', { name: dispName(p.id) || p.name }), dwell: ms });
}
function presenterBack(p) { if (S.tgFor === p?.id && S.tgItem) { dismiss(S.tgItem); S.tgItem = null; S.tgFor = null; } }
function modGive(id) { // the creator hands the room over to the person who will lead it
  const p = peers.get(id); if (!p || S.hostId !== S.id || !S.cr) return;
  ask('giveAsk', 'giveAskP', 'giveYes', 'cancel', () => { if (peers.has(id)) wsSend({ type: 'mod', a: 'give', id }); }, { name: p.name });
}
function modKick(id) {
  const p = peers.get(id); if (!p || S.hostId !== S.id) return;
  ask('kickAsk', p.away ? 'kickAwayP' : 'kickAskP', 'kickYes', 'cancel', () => { if (!peers.has(id)) return; S.kickName = p.name; S.kickGone = !!p.away; wsSend({ type: 'mod', a: 'kick', id }); }, { name: p.name }, true);
}
$('#mMuteAll').onclick = () => { closeOverlay(true); if (S.hostId !== S.id) return; wsSend({ type: 'mod', a: 'muteall' }); toast({ icon: 'mic-off', text: t('modMuteAllAsked'), dwell: 3000 }); };
// What this page set (S.prot, kept in memory only: the password is never stored) is put back when the room comes back without it (a restart, an empty room that was forgotten).
function protCheck(again) {
  if (!again && !S.protCheck) return; if (!again) S.protCheck = false; const want = S.prot, m = S.roomInfo; if (!want || !m || m.type !== 'room-info') return;
  const lost = (want.pass && !m.hasPass) || (want.locked && !m.locked) || (want.approve && !m.approve) || (want.allowed?.length && !m.restricted); if (!lost) return;
  if (S.hostId === S.id) { wsSend({ type: 'protect', keep: true, ...(want.pass ? { pass: want.pass } : {}), locked: !!want.locked, approve: !!want.approve, allowed: want.allowed || [] }); toast({ icon: 'lock', text: t('protRestored'), dwell: 5000 }); }
  else if (!again) toast({ icon: 'alert', text: t('protReset'), dwell: 6000 });
}
let protLocked = false, protApprove = false, protBoard = false;
function openProtect() {
  delete $('#protNames').dataset.dirty; protLocked = !!S.roomInfo.locked; protApprove = !!S.roomInfo.approve; protBoard = !!S.roomInfo.boardOpen; $('#protBoard').setAttribute('aria-checked', String(protBoard)); $('#protApprove').setAttribute('aria-checked', String(protApprove)); $('#protLock').setAttribute('aria-checked', String(protLocked));
  const pp = $('#protPass'); delete pp.dataset.dirty; pp.value = S.roomInfo.hasPass ? S.pass || '' : ''; pp.placeholder = S.roomInfo.hasPass && !S.pass ? '••••••' : t('protPassPh'); // empty = no password; a password we do not know is kept unless the field is edited
  S.protGot = false; wsSend({ type: 'protect' });
}
$('#protApprove').onclick = () => { protApprove = !protApprove; $('#protApprove').setAttribute('aria-checked', String(protApprove)); };
$('#protNames').oninput = () => ($('#protNames').dataset.dirty = '1');
$('#protNames').addEventListener('paste', (e) => { const x = e.clipboardData?.getData('text/plain') || ''; if (!/[\r\n]/.test(x)) return; e.preventDefault(); document.execCommand('insertText', false, x.trim().replace(/\s*[\r\n]+\s*/g, ', ')); }); // (a list with a name on every line: a field of one line would glue the names together)
$('#protPass').oninput = () => ($('#protPass').dataset.dirty = '1');
$('#protBoard').onclick = () => { protBoard = !protBoard; $('#protBoard').setAttribute('aria-checked', String(protBoard)); };
$('#protLock').onclick = () => { protLocked = !protLocked; $('#protLock').setAttribute('aria-checked', String(protLocked)); };
$('#protSave').onclick = () => {
  const names = $('#protNames'), m = { type: 'protect', locked: protLocked, approve: protApprove }; if (S.protGot || names.dataset.dirty) m.allowed = names.value.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean); // (the list that the server keeps has not come yet: it stays as it is)
  if ($('#protPass').dataset.dirty) { const p = $('#protPass').value.trim(); if (p && p.length < 6) { toast({ icon: 'alert', text: t('passShort'), dwell: 4000 }); $('#protPass').focus(); return; } if (p) m.pass = p; else if (S.roomInfo.hasPass) m.pass = null; }
  if (!wsSend(m)) return void toast({ kind: 'err', icon: 'alert', text: t('wsLost'), dwell: 4000 }); // no connection right now: nothing is kept, the sheet stays open
  if ('pass' in m) S.pass = m.pass || ''; S.prot = { pass: S.pass || '', locked: m.locked, approve: m.approve, allowed: m.allowed || S.prot?.allowed || [] }; // (lost with a dying connection? 'joined' looks at the room again, see protCheck)
  if (protBoard !== !!S.roomInfo.boardOpen) wsSend({ type: 'an', a: 'oa', on: protBoard }); closeOverlay(); toast({ icon: 'lock', text: t('protSaved'), dwell: 3000 });
};

// ---------------- Live stats: a verdict in words, then facts ----------------
const fact = (k, v) => `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>`;
const engFact = (w) => (w ? fact('eng', esc(t('eng_' + w))) : ''), chosen = () => (/^(max|ultra)$/.test(S.quality) ? '' : 'chosen'); // what the engine does with the picture just now, in a few words
// Why the picture is as big as it is. The engine knows about bits; a small size often has a simpler reason: over there nobody looks, or the window is small. Said only when that is what holds it (not the line, not the heat, not the preset), and only when they told us (an old page does not say whether anybody looks).
function sizeWhy(p) {
  const pl = netPlan(p), m = p.hint; if (pl.paused || pl.low || p.away) return ''; const free = ladderFor({ ...p, hint: null }).top; // (free: how big it would be if they wanted everything)
  if (m?.aw != null && pl.top < free * 0.95 && pl.top < 1000) return m.aw ? 'away' : m.hot && m.h >= 540 ? 'theirs' : 'tiny'; return S.sharing && p.dual && camTrackFor(p) ? 'screen' : '';
}
function sizeWhyGroup(out) { // the same for the one connection of a group: the big copy goes up as long as one person wants it. out: the biggest one that goes out
  const G = S.grp?.sfu === S.sfu ? S.grp : null, C = G?.cp, c = S.rawVideo?.getSettings?.() || {}; if (!G || G.pz || Math.min(out.frameWidth || 0, out.frameHeight || 0) >= Math.min(c.width || 0, c.height || 0) * 0.9) return ''; if (S.sharing) return S.sfuDual ? 'screen' : ''; if (!C || C.f) return ''; if (C.short) return 'line';
  const ms = [...peers.values()].filter((p) => !p.away).map((p) => p.hint); return !ms.length || ms.some((m) => m?.aw == null) ? '' : ms.every((m) => m.aw) ? 'aways' : 'tinies';
}
const res = (w, h, f) => (w && h ? `${w}\u00a0×\u00a0${h}, ${plural('fr', Math.round(f || 0))}` : '—');
const mbpsTxt = (x) => `${num(x)}\u00a0${t('mbps')}`;
const raySign = (n) => `<svg class="rays5" viewBox="0 0 52 40" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<rect class="${i < n ? 'on' : ''}" x="${i * 10.6}" y="${28 - i * 7}" width="8" height="${12 + i * 7}" rx="1.6"/>`).join('')}</svg>`; // five fat steps, all lit: a good connection
// First one plain sentence about the line and its steps; what is wrong or fine with the picture in a second one; every number waits under "Подробно"
function statsDraw(weak, dg, less, facts) {
  const b = $('#statsBody'), u = [...new Set(dg)]; if (!$('.st-facts', b)) b.innerHTML = '<div class="st-top"></div><details class="st-more"><summary></summary><div class="st-facts"></div></details>';
  const top = peers.size ? `<p class="verdict">${raySign(weak ? (u.length > 1 ? 1 : 2) : 5)}<span>${esc(t(weak ? 'stBad' : 'stGood'))}</span></p>` + (u.length ? u : weak ? [] : [t(less ? 'diagOkS' : 'diagOk')]).concat(kinN() > 1 ? t('manyWin') : []).map((x) => `<p class="dg">${esc(x)}</p>`).join('') : `<p class="verdict">${raySign(0)}<span>${esc(t('statsAlone'))}</span></p>`;
  $('.st-top', b).innerHTML = top; $('.st-more', b).hidden = !facts; $('summary', b).textContent = t('stMore'); $('.st-facts', b).innerHTML = facts;
}
function netState(weak) { // the words that say it: the top chip, the More row, a chip on a person's tile
  $('#netFlag').hidden = !weak; $('#roomWrap').classList.toggle('has-net', weak); $('#mStatsV').textContent = t(weak ? 'statsWeak' : 'statsGood');
}
const jerky = (p, r) => (r.framesPerSecond || 0) < Math.min(12, (p.state.camRes?.[2] || 30) * 0.7); // (a camera that itself gives twelve a second is no trouble on the way)
const seenOf = (p) => camOn(p) || (!!p.state.sharing && !isDual(p)); // something real comes on their camera's line (an older page puts its screen there)
function fits(p, r) { // their picture is smaller than their camera gives, because this window shows no more of it: that is what we asked for and got
  const c = p.state.camRes, full = c ? Math.min(c[0], c[1]) : 0, g = Math.min(r.frameWidth || 0, r.frameHeight || 0); if (!g || !full || g > full * 0.9 || p.rxCap || S.scrTight > performance.now()) return false;
  if (p.sfuMode) { const k = S.sfu?.layer.get(p.id); return (k === 'h' || k === 'q') && g >= full * (k === 'h' ? 0.45 : 0.22); } return p.tx?.sh > 0 && rungAbove(Math.max(p.tx.sh, 360)) < full * 0.95 && g >= rungAbove(Math.max(p.tx.sh, 360)) * 0.95;
}
async function pollStatsSfu() {
  const panel = $('#stats'), sfu = S.sfu; if (!sfu?.pc) return; let rep; try { rep = await sfu.pc.getStats(); } catch { return; } if (S.sfu !== sfu) return; // (the call may have ended while the report was on its way)
  const st = (S.sfuStats ||= { t: 0, sent: null, recv: {} }); const now = performance.now(); const dt = st.t ? (now - st.t) / 1000 : 0; st.t = now; const codecs = {}; let out; const ins = [];
  rep.forEach((r) => { if (r.type === 'codec') codecs[r.id] = r.mimeType?.replace('video/', ''); if (r.type === 'inbound-rtp' && r.kind === 'video') ins.push(r); });
  // An idle line carries a stand-in (standIn), and a capture that the browser has stopped its last picture (stillOf): they keep the line alive, nobody looks at them, so they are neither shown nor judged. (real: what this page wants to send there; kept.on: the last picture goes out in its place)
  const outSh = sfu.real.sharev ? senderStats(rep, sfu.senders?.sharev).out : null, still = (k) => !!sfu.kept?.[k]?.on, camS = senderStats(rep, sfu.senders?.cam), G = S.grp?.sfu === sfu ? S.grp : null; let less = ''; if (sfu.real.cam) out = camS.all.filter((r) => r.active !== false && r.framesPerSecond > 0).sort((a, b) => (b.frameHeight || 0) - (a.frameHeight || 0))[0] || camS.out; // (the biggest copy that really goes out)
  const mbps = (cur, prev) => (dt && prev != null ? ((cur - prev) * 8) / dt / 1e6 : 0);
  const dg = [], slow = []; let html = ''; let weak = false;
  if (out) {
    const by = camS.all.length ? camS.all.reduce((n, r) => n + (r.bytesSent || 0), 0) : out.bytesSent, sent = mbps(by, st.sent); st.sent = by; const c = S.rawVideo && !(S.sharing && !S.sfuDual) ? S.rawVideo.getSettings() : null;
    less = sizeWhyGroup(out); if (G?.pz) { dg.push(t('netPause')); weak = true; } else if (still('cam')) { /* (the camera itself gives nothing now) */ } else if (phoneK() > (IS_MOBILE ? 1.5 : 1)) dg.push(t(IS_MOBILE ? 'dHeat' : 'dCpu')); else if (out.qualityLimitationReason === 'cpu') dg.push(t('dCpu')); else if (less === 'line') { dg.push(t('dNet')); weak = true; } else if (out.qualityLimitationReason === 'bandwidth') { dg.push(t('dBw')); weak = true; }
    html += `<section class="sec"><h3 class="sec-h">${esc(t('youSend'))}</h3><dl class="facts">` + (c ? fact('dCam', res(c.width, c.height, c.frameRate)) : '') + fact('picture', res(out.frameWidth, out.frameHeight, out.framesPerSecond)) + fact('stream', mbpsTxt(sent)) + fact('codec', esc((codecs[out.codecId] || '—') + (G?.cq?.[out.rid || 'f'] ? ` · QP ${Math.round(G.cq[out.rid || 'f'])}` : ''))) + engFact(less || E.why('sfu') || chosen()) + fact('path', esc(t(S.sfuUp ? 'viaSfu' : 'connecting'))) + '</dl></section>';
  } else { st.sent = null; html += `<section class="sec"><h3 class="sec-h">${esc(t('youSend'))}</h3><dl class="facts">` + fact('picture', '—') + fact('path', esc(t(S.sfuUp ? 'viaSfu' : 'connecting'))) + '</dl></section>'; }
  if (outSh) { const sent = mbps(outSh.bytesSent, st.sentSh); st.sentSh = outSh.bytesSent; html += `<section class="sec"><h3 class="sec-h">${esc(t('youSendScreen'))}</h3><dl class="facts">` + fact('picture', res(outSh.frameWidth, outSh.frameHeight, outSh.framesPerSecond)) + fact('stream', mbpsTxt(sent)) + fact('codec', esc((codecs[outSh.codecId] || '—') + (G?.sh?.qp ? ` · QP ${Math.round(G.sh.qp)}` : ''))) + engFact(E.why('sfu/s')) + '</dl></section>'; if (outSh.qualityLimitationReason === 'bandwidth' && !still('sharev')) { dg.push(t('dBw')); weak = true; } }
  for (const r of ins) {
    const who = sfu.midMap.get(r.mid); const p = who && peers.get(who.owner); if (!p) continue; const m = mbps(r.bytesReceived, st.recv[r.mid]); st.recv[r.mid] = r.bytesReceived;
    if (who.name !== 'cam') { if (!p.state.sharing || !p.state.sv || who.name !== scrNow(p)) continue; /* (nobody presents any more: only the stand-in comes; or the other copy of the screen is the one that is shown) */ html += `<section class="sec"><h3 class="sec-h">${esc(t('sharesScreen', { name: p.name }))}</h3><dl class="facts">` + fact('picture', res(r.frameWidth, r.frameHeight, r.framesPerSecond)) + fact('stream', mbpsTxt(m)) + '</dl></section>'; continue; }
    const tl = tiles.get(p.id), bad = (r.framesPerSecond || 0) <= 12 && jerky(p, r) && camOn(p) && !!r.frameHeight; if (tl) setState(tl, 'weak', (tl.weakSeen = bad && !tl.isSelf) || !!p.rxh?.mute); weak ||= bad; if (bad && !p.vp) slow.push(p.name);
    html += `<section class="sec"><h3 class="sec-h">${esc(p.name)}</h3><dl class="facts">` + fact('picture', seenOf(p) ? res(r.frameWidth, r.frameHeight, r.framesPerSecond) + (fits(p, r) ? ` (${esc(t('fitWin'))})` : '') : '—') + fact('stream', mbpsTxt(seenOf(p) ? m : 0)) + '</dl></section>';
  }
  if (slow.length) dg.push(`${listNames(slow)}: ${t('dSlow')}`); netState(weak); // (the sign of a weak line at the top and "all good" here would contradict each other)
  if (!panel.hidden) statsDraw(weak, dg, less, html);
}
async function pollStats() {
  kinTick(true); if (S.sfuMode) return pollStatsSfu();
  const panel = $('#stats'), secs = []; let mine = null, mineSh = '', less = ''; const dgAll = []; let weak = false;
  for (const p of peers.values()) {
    let rep; try { rep = await statsOf(p); } catch { continue; }
    const now = performance.now(); const st = p.stats; const o = {}; let pair; const codecs = {}, locals = {};
    rep.forEach((r) => {
      if (r.type === 'codec') codecs[r.id] = r.mimeType?.replace('video/', ''); if (r.type === 'local-candidate') locals[r.id] = r;
      if (r.type === 'inbound-rtp' && r.kind === 'video') (r.trackIdentifier === p.shRecv?.track?.id ? (o.shIn = r) : r.trackIdentifier === p.vRecv?.track?.id || !o.in ? (o.in = r) : null);
    }); pair = wayOf(rep);
    o.out = senderStats(rep, p.vSender).out || (S.sharing && p.dual ? null : [...rep.values()].find((r) => r.type === 'outbound-rtp' && r.kind === 'video')); if (S.sharing && p.dual) o.shOut = senderStats(rep, p.shSender).out;
    const dt = st.t ? (now - st.t) / 1000 : 0; const mbps = (cur, prev) => (dt && prev != null ? ((cur - prev) * 8) / dt / 1e6 : 0);
    const shMbps = o.shOut ? mbps(o.shOut.bytesSent, st.shSent) : 0, shIn = o.shIn ? mbps(o.shIn.bytesReceived, st.shRecv) : 0; st.shSent = o.shOut?.bytesSent; st.shRecv = o.shIn?.bytesReceived;
    const soon = dt > 0 && dt < 0.8 && st.outM != null; if (!soon) { st.outM = o.out ? mbps(o.out.bytesSent, st.sent) : 0; st.inM = o.in ? mbps(o.in.bytesReceived, st.recv) : 0; st.t = now; st.sent = o.out?.bytesSent; st.recv = o.in?.bytesReceived; } const outMbps = st.outM, inMbps = st.inM; // (the panel has just been opened between two rounds: one burst in a tenth of a second is no rate)
    const rtt = pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null;
    let loss = 0; if (o.in) { const tot = o.in.packetsReceived + o.in.packetsLost; loss = tot ? (o.in.packetsLost / tot) * 100 : 0; const dl = o.in.packetsLost - (st.lost ?? o.in.packetsLost); st.lost = o.in.packetsLost; st.recentLoss = dl; }
    const type = pair ? locals[pair.localCandidateId]?.candidateType : null; p.path = type; { const far = pair && rep.get(pair.remoteCandidateId)?.candidateType; p.pathFar = (type === 'relay' && locals[pair.localCandidateId].relayProtocol !== 'udp' && locals[pair.localCandidateId].relayProtocol ? '/' + locals[pair.localCandidateId].relayProtocol : '') + (far && far !== type ? '>' + far : ''); } const ctypes = new Set(Object.values(locals).map((l) => l.candidateType).filter(Boolean)); const rtypes = new Set(); rep.forEach((r) => { if (r.type === 'remote-candidate' && r.candidateType) rtypes.add(r.candidateType); });
    // "Weak" is about what you SEE (stutter, lost packets), not about distance: a friend on another continent has 300 ms of delay on a perfect 1080p picture, and that is physics, not a bad line.
    const choppy = !!o.in?.frameHeight && camOn(p) && (o.in.framesPerSecond || 0) > 0 && jerky(p, o.in);
    const level = rtt == null ? '' : (st.recentLoss || 0) > 30 || choppy || rtt > 1000 ? 'poor' : rtt > 150 || (st.recentLoss || 0) > 8 ? 'fair' : 'good';
    const small = !!o.in?.frameHeight && Math.min(o.in.frameWidth, o.in.frameHeight) < (p.tx?.sh ? rungAbove(Math.max(p.tx.sh, 360)) : Infinity) * 0.95; // smaller than this screen asked for (a picture sized to its tile is no fault)
    const tl = tiles.get(p.id), pWeak = level === 'poor' || (p.rxh?.lv || 0) >= 2 || p.state.out?.[2] === 'net'; p.torn = p.state.mic !== false && p.gaps >= (p.torn ? 3 : 5); /* (more than one word in twenty is missing) */ if (tl) { setState(tl, 'torn', p.torn); setState(tl, 'weak', pWeak && !p.torn); } // a word on that person's tile, never a coloured dot or "360p"
    if (o.out && o.out.frameHeight) { const cur = [o.out.frameWidth, o.out.frameHeight, netPlan(p).heat ? 'cpu' : netPlan(p).low ? 'net' : o.out.qualityLimitationReason || 'none']; const prev = S.myOut; if (!prev || prev[1] !== cur[1] || prev[2] !== cur[2]) { S.myOut = cur; if (!S.outAt || now - S.outAt > 4000) { S.outAt = now; broadcastState(); } } }
    weak ||= pWeak || (netPlan(p).low && !netPlan(p).heat);
    const dg = [];
    const cs = S.rawVideo && !(S.sharing && !p.dual) ? S.rawVideo.getSettings() : null;
    if (o.out) {
      const why = o.out.qualityLimitationReason; if (netPlan(p).paused) dg.push(t('netPause')); else if (netPlan(p).heat) dg.push(t(IS_MOBILE ? 'dHeat' : 'dCpu')); else if (netPlan(p).low) dg.push(t('dNet')); else if (why === 'cpu') dg.push(t('dCpu')); else if (why === 'bandwidth') dg.push(t('dBw'));
      if (S.codecErr) dg.push(t('dCodec'));
      if (cs?.height && cs.height < 1000 && !IS_MOBILE) dg.push(t('dCamLow', { n: Math.min(cs.width, cs.height) }) + (/Mac/.test(navigator.platform || UA) ? ' ' + t('dCamMac') : '')); if (cs?.frameRate && cs.frameRate < 22) dg.push(t('dFps'));
      if ((!why || why === 'none') && o.out.frameHeight && cs?.height && Math.min(o.out.frameWidth, o.out.frameHeight) < Math.min(cs.width, cs.height) * 0.7 && Math.min(o.out.frameWidth, o.out.frameHeight) < netPlan(p).top * 0.9 && !dg.length && !(p.hint?.cap <= netPlan(p).top)) dg.push(t('dRes')); // short sides: phones report the camera rotated
    }
    if (p.gaps >= 3 && p.state.mic !== false) dg.push(`${p.name}: ${t('dVoice', { n: Math.round(p.gaps) })}`); // (whatever the size of the picture)
    if (small && o.in.frameHeight < 1000 && inMbps > 0 && camOn(p)) { // why is THEIR picture soft?
      const po = p.state.out, pc = p.state.camRes, nm = p.name; const n2 = (v) => Math.round(Number(v) || 0);
      if (po?.[2] === 'net') dg.push(`${nm}: ${t('dPeerNet')}`); else if (po?.[2] === 'cpu') dg.push(`${nm}: ${t('dPeerCpu')}`); else if (po?.[2] === 'bandwidth') dg.push(`${nm}: ${t('dPeerBw')}`);
      else if (S.sfuMode && pc) { /* (a phone reports what it sends to the group, not what its camera can) */ } else if (pc && pc[1] < 1000) dg.push(`${nm}: ${t('dPeerCam')} ${n2(pc[0])}×${n2(pc[1])}`); else if (!pc) dg.push(`${nm}: ${t('dPeerLow')}`);
      else dg.push(`${nm}: ${t('dPeerSends')} ${o.in.frameWidth}×${o.in.frameHeight}`);
    }
    if ((choppy || (p.rxh?.lv || 0) >= 2) && camOn(p) && !p.vp) dg.push(`${p.name}: ${t('dSlow')}`);
    if (type === 'relay') { if (!p.round) dg.push(t('dRelay')); /* (chosen by ourselves because the direct way loses: that is no advice to look for another network) */ } else if (type && !panel.hidden) sideTest(p); if (loss > 2) dg.push(t('dLoss'));
    dgAll.push(...dg);
    const why = sizeWhy(p); less ||= why; const pic = !o.out || !p.vSender?.track ? '' : !cs?.height || cs.height > cs.width === o.out.frameHeight > o.out.frameWidth ? res(o.out.frameWidth, o.out.frameHeight, o.out.framesPerSecond) : res(o.out.frameHeight, o.out.frameWidth, o.out.framesPerSecond); /* (a phone sends it lying down, with a note to turn it) */ const size = pic ? Math.min(o.out.frameWidth || 0, o.out.frameHeight || 0) : -1;
    if (pic && !(mine?.size >= size)) mine = { size, id: p.id, why, html: fact('picture', pic) + fact('stream', mbpsTxt(outMbps)) + fact('codec', esc((codecs[o.out.codecId] || '—') + (p.net?.qp ? ` · QP ${Math.round(p.net.qp)}` : '') + (o.out.powerEfficientEncoder === false ? ' · ' + t('swEnc') : ''))) }; // (two people, two connections: the bigger picture stands here, the other one in the section of that person)
    if (o.shOut && !mineSh) mineSh = fact('picture', res(o.shOut.frameWidth, o.shOut.frameHeight, o.shOut.framesPerSecond)) + fact('stream', mbpsTxt(shMbps)) + fact('codec', esc((codecs[o.shOut.codecId] || '—') + (p.shn?.qp ? ` · QP ${Math.round(p.shn.qp)}` : ''))) + engFact(E.why(p.id + '/s')) + (p.shn?.lvl ? fact('shLevel', esc(t('shLv' + Math.min(p.shn.lvl, 4)))) : '');
    // How long the way through our server would be: only worth a line when the direct one is in trouble, or clearly longer. Beside a healthy call it only frightened.
    const via = p.sideRes && type !== 'relay' && rtt != null && (rtt > 150 || loss > 2 || pWeak || p.sideRes.ms < rtt - 30) ? p.sideRes : null;
    secs.push({ id: p.id, size, why, you: pic ? fact('fromYou', pic + (why ? ` · ${esc(t('eng_' + why))}` : '')) : '', a: `<section class="sec"><h3 class="sec-h">${esc(p.name)}</h3><dl class="facts">` + fact('picture', o.in && seenOf(p) ? res(o.in.frameWidth, o.in.frameHeight, o.in.framesPerSecond) + (!small && fits(p, o.in) ? ` (${esc(t('fitWin'))})` : '') : '—') + fact('stream', mbpsTxt(inMbps)) +
      fact('delay', rtt != null ? `${rtt}\u00a0${t('ms')}` + (p.net?.low < rtt - 40 ? ` (${esc(t('dBest', { n: Math.round(p.net.low) }))})` : '') : '—') + (via ? fact('sideWay', `${via.ms}\u00a0${t('ms')}` + (via.lost >= 3 ? ` · ${esc(t('loss'))} ${Math.round(via.lost)}\u00a0%` : '')) : '') + fact('loss', `${num(loss)}\u00a0%`) + fact('path', esc(t(type === 'relay' ? 'relay' : 'direct'))) + (panel.hidden ? '' : sasRow(p)) + fact('cands', esc(`${[...ctypes].sort().join('/') || '—'} – ${[...rtypes].sort().join('/') || '—'}`)) + (o.shIn && p.state.sharing ? fact('theirScreen', res(o.shIn.frameWidth, o.shIn.frameHeight, o.shIn.framesPerSecond) + ` · ${mbpsTxt(shIn)}`) : '') });
  }
  netState(weak);
  const eng = !mine ? '' : engFact(secs.length > 1 && /^(away|tiny)$/.test(mine.why) ? (secs.every((x) => x.why === 'away') ? 'aways' : 'tinies') : mine.why || E.why(mine.id) || chosen()); // (the biggest one is small for the sake of the one who looks at it: then nobody needs more)
  const theirs = secs.map((x) => x.a + (secs.length > 1 && x.id !== mine?.id && (x.size < mine?.size * 0.95 || x.why !== mine?.why) ? x.you : '') + '</dl></section>').join('');
  const c = S.rawVideo ? S.rawVideo.getSettings() : null, camLine = c ? fact('dCam', res(c.width, c.height, c.frameRate)) : '';
  if (!panel.hidden) statsDraw(weak, dgAll, less, (camLine || mine ? `<section class="sec"><h3 class="sec-h">${esc(t('youSend'))}</h3><dl class="facts">${camLine}${mine?.html || ''}${eng}</dl></section>` : '') + (mineSh ? `<section class="sec"><h3 class="sec-h">${esc(t('youSendScreen'))}</h3><dl class="facts">${mineSh}</dl></section>` : '') + theirs + (theirs.includes('class="sas"') ? `<p class="help sas-p">${esc(t('sasP'))}</p>` : ''));
}

// ---------------- boot ----------------
function boot() { let at = location.pathname; try { at = decodeURIComponent(at); } catch {} const m = at.match(/^\/r\/([a-z0-9-]*[a-z0-9])[^a-z0-9]*$/i); if (m && location.pathname !== '/r/' + cleanRoom(m[1])) history.replaceState(history.state, '', '/r/' + cleanRoom(m[1]) + location.search + location.hash); /* (a messenger glued a full stop or a bracket to the link) */ const mv = m && /^#move=([\w-]{22})$/.exec(location.hash); if (mv) { history.replaceState({}, '', location.pathname); moveLobby(cleanRoom(m[1]), mv[1]); } else if (m) startLobby(cleanRoom(m[1])); else if (location.pathname.startsWith('/r/')) { history.replaceState({}, '', '/'); startHome('noteBadLink'); } else if (location.pathname === '/add' || /^#(ring|back)=/.test(location.hash)) { const h = location.hash; S.ringTap = h.startsWith('#ring=') ? h.slice(6) : null; if (location.pathname !== '/add' || !CALLS) history.replaceState({}, '', '/'); startHome(); callsLoad().then((m) => m?.route(h)); } else { const go = /[?&]new=1/.test(location.search); if (go) history.replaceState({}, '', '/'); startHome(); if (go && S.name) goRoom(newRoomId()); else if (CALLS && INSTALLED && /(^|; )gc-inv=/.test(document.cookie)) callsLoad().then((m) => m?.unpack()); } } // (?new=1: the app icon's own shortcut on Android)
// During a call the Back key (Android, a browser's own, the swipe from the edge of an iPhone) closes what lies on top: the picture, then the chat or the menu. With nothing on top it asks once; pressed again it leaves. One entry of the history stands guard for that.
// An entry that no tap has made is skipped by Safari and Chrome (Back would jump over the call and out of the page): without a fresh tap it waits for the next one.
let guardDue = false;
const guardOn = () => {
  if (!S.live || !S.entered || history.state?.gc === 'call') return; const at = roomPath(S.room); if (navigator.userActivation && !navigator.userActivation.isActive) { guardDue = true; if (location.pathname + location.search !== at) history.replaceState(history.state, '', at); return; }
  guardDue = false; history.pushState({ gc: 'call' }, '', at);
};
addEventListener('click', () => { if (guardDue) guardOn(); }, true);
const guardBack = () => { if (navigator.userActivation && !navigator.userActivation.isActive) history.forward(); else guardOn(); }; // (without a fresh tap no new entry can stand guard, but the old one is still there, one step ahead)
addEventListener('popstate', () => {
  if (!S.live && open && open.kind !== 'pop' && !location.hash) { const at = open.at; closeOverlay(); if (location.pathname + location.search !== at) history.pushState({}, '', at); return; } // (Back closes the sheet that lies on top, and the page under it stays)
  if (!S.live && !$('#lobby').hidden && S.room && location.pathname === roomPath(S.room).split('?')[0]) return history.back(); // (the lobby after a page that was loaded again during the call: its entry of the history was the guard, and the same lobby is not what Back means)
  if (!S.live) { const over = $('#lobby').hidden && S.doneRoom && location.pathname === roomPath(S.doneRoom).split('?')[0]; if (!$('#lobby').hidden) lobbyOff(); if (over) { history.replaceState({}, '', '/'); return startHome(); } /* (from the page after a call Back does not lead into the lobby of that call, with the camera on) */ return boot(); }
  if (!S.entered) return leave(true); // (waiting at the door, or the password: Back gives up, like "Отменить")
  if (history.state?.gc === 'call') return;
  if (!$('#imgView').hidden) { closeViewer(); return guardBack(); } if (open) { closeOverlay(); return guardBack(); }
  if (S.backAsk) { S.backAsk = false; return leave(false); }
  S.backAsk = true; toast({ text: t('backAgain'), dwell: 3000 }); const off = () => { removeEventListener('pointerdown', off, true); clearTimeout(tm); S.backAsk = false; guardBack(); }, tm = setTimeout(off, 3500); addEventListener('pointerdown', off, true);
});
addEventListener('pagehide', () => { if (!S.live) return; kinTick(false); sayBye(true); try { S.ws?.close(); } catch {} });
// The network came back or changed (Wi-Fi <-> cellular): signalling first (an offer written into the dead socket would be lost), then heal() renews every media route at once.
addEventListener('online', () => { S.netChanged = true; S.bigOk?.clear(); wsProbe(true); sfuCheck(); });
addEventListener('pageshow', () => { wsProbe(); sfuCheck(); onReturn(); });
addEventListener('focus', () => recover());
try { const cn = navigator.connection; let type = cn?.type; cn?.addEventListener?.('change', () => { if (cn.type !== type) { type = cn.type; S.netChanged = true; wsProbe(true); sfuCheck(); } }); } catch {} // Android: Wi-Fi <-> mobile data without ever going offline
window.__glass = { E, sideSum, kinN, calls: () => callsM, callsLoad, gm: () => GM, fm: () => FM, mw: () => MW, pipMode, gp: () => GP, addChat, chatMsgs, cleanRoom, snd, xfFailText, niceHost, niceTail, shareCapDown, displayOpts, verCheck, ver, xfHeld, an: () => AN, openOnBoard, S, Fx, peers, sharePlan, screens, xfTx, tiles, recover, LR, onMuteLevel, heal, wsProbe, layerFor, wantedLayer, adaptLayers, net: (id) => { const p = peers.get(id), n = p?.net; if (!n) return null; const pl = netPlan(p); return { rung: Math.round(pl.h), top: Math.round(pl.top), low: pl.low, est: Math.round(n.est ?? -1), hold: n.hold, cap: Math.round(capFor(p) / 1000), loss: +n.loss.toFixed(3), rtt: Math.round(n.rtt), lossH: n.lossH < Infinity ? n.lossH : null, paused: pl.paused, audio: pl.audio, qp: n.qp == null ? null : +n.qp.toFixed(1), more: +E.k(id).toFixed(2), why: E.why(id), red: !!p.red, jb: p.rxh?.jb ?? null, rxLv: p.rxh?.lv ?? 0 }; } }; // debugging / tests
// The page pictures of a lesson stay in this browser for a quarter of an hour after the call (the notebook may come back). If Glass was closed before that, they go now (the note is taken away when a board opens).
(function pagesGo() { try { const at = +localStorage.getItem('gc-pgout'), ms = at + 15 * 60e3 - Date.now(); if (!at) return; if (ms > 0) return void setTimeout(pagesGo, ms + 1000); localStorage.removeItem('gc-pgout'); caches.delete('glass-pages').catch(() => {}); } catch {} })();
applyI18n(); renderSwitches(); zoomUI();
const start = () => { simpleBoot(); boot(); $('#noapp')?.remove(); keepBack(); };
{ const m = MV_WAY === 'from' && /^#from=([\w-]{22})(?:&(.*))?$/.exec(location.hash), rest = m?.[2] ? '#' + m[2] : '';
  if (m) (async () => { keepBack(); await keepP; return (await import('/moved.js?v=1')).take(m[1], MV_SITE, rest); })().catch(() => true).then((ok) => { if (!ok) return; if (location.hash !== rest) history.replaceState({}, '', location.pathname + location.search + rest); start(); });
  /* (Safari had emptied this address too: its own copy first) */ else if (MV_WAY === 'to' && !INSTALLED && !/[?&]stay=/.test(location.search)) import('/moved.js?v=1').then((x) => x.go(MV_SITE)).catch(() => false).then((gone) => { if (!gone) start(); });
  else { if (MV_WAY === 'to') try { localStorage.removeItem('gc-sent'); } catch {} start(); } }
if (document.fonts?.ready) document.fonts.ready.then(() => { if (!$('#call').hidden) layout(); if (ambName === 'lobby' || ambName === 'home') setAmbient(ambName, true); });
