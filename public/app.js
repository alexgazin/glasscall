// Glass client — peer-to-peer WebRTC mesh tuned for maximum quality.
import * as Fx from '/fx.js';
import * as Aud from '/audio.js';
import { Sfu } from '/sfu.js';

const $ = (s, r = document) => r.querySelector(s);
const UA = navigator.userAgent;
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_SAFARI = /Safari\//.test(UA) && !/Chrome\/|Chromium\/|Android/.test(UA);

// ---------------- i18n ----------------
const I18N = {
  ru: { title: 'Звонки для своих', subtitle: 'Лучшее качество видео и звука. Без аккаунтов, напрямую между вами.', roomCode: 'Код комнаты', screen: 'Экран', moreBtn: 'Ещё', leaveBtn: 'Выйти', audioSec: 'Звук',
    yourName: 'Ваше имя', newCall: 'Новый звонок', or: 'или войти по коду', join: 'Войти', room: 'Комната', joinCall: 'Присоединиться',
    invite: 'Пригласить', waitTitle: 'Пока вы одни', waitText: 'Отправьте ссылку друзьям — они появятся здесь.', copyLink: 'Скопировать ссылку',
    settings: 'Настройки', quality: 'Качество видео', qUltra: '4K', qMax: 'Максимум', qBal: 'Баланс', qSave: 'Экономия',
    qHintUltra: '4K, если камера умеет, до 14 Мбит/с. Для 1–2 собеседников и быстрого интернета.', qHintMax: 'Лучшая картинка и звук. Нужен хороший интернет.', qHintBal: 'Хорошая картинка, вдвое меньше трафика.', qHintSave: 'Для слабой связи и мобильного интернета.',
    sharp: 'Максимальная чёткость', sharpHint: 'Для разговора лицом к лицу: приоритет чёткости картинки над частотой кадров.', diag: 'Диагноз', diagOk: 'Всё в порядке: картинка идёт без ограничений.', dCam: 'Камера отдаёт', dCpu: 'Процессор не успевает кодировать: закройте тяжёлые вкладки и приложения или выберите «Баланс».', dBw: 'Не хватает канала: подключитесь по Ethernet или Wi-Fi 5 ГГц, отключите VPN или выберите «Баланс».', dCamLow: 'Камера отдаёт меньше 1080p: выберите другую камеру (на Mac можно iPhone через Continuity Camera).', dFps: 'Камера снижает кадры из-за слабого света: добавьте свет спереди.', dRelay: 'Соединение идёт через relay: это добавляет задержку и режет качество. Попробуйте другую сеть.', dLoss: 'Теряются пакеты: проверьте Wi-Fi, возможно помехи.', dPeerLow: 'шлёт низкое разрешение (его канал, процессор или камера).', dPeerCpu: 'его процессор не успевает кодировать, картинка режется. Пусть закроет тяжёлые вкладки или выберет «Баланс».', dPeerBw: 'не хватает его исходящего канала (Wi-Fi, VPN?).', dPeerCam: 'его камера отдаёт только', dPeerSends: 'шлёт', dRes: 'Разрешение снижено под нагрузку.', netWeak: 'Слабая связь: уменьшаем картинку, чтобы видео шло плавно', dNet: 'Связь слабая: картинка временно уменьшена, чтобы видео не зависало. Вернётся сама, когда канал восстановится.', dPeerNet: 'у него слабая связь, картинка временно уменьшена.', leaveConfirm: 'Нажмите ещё раз, чтобы выйти', micOffChip: 'Микрофон выключен', camOffChip: 'Камера выключена', bothOff: 'Микрофон и камера выключены', uiSec: 'Интерфейс', autoHide: 'Автоскрытие панелей', autoHideHint: 'Панели исчезают через 4 секунды, остаётся только видео. Кнопка с глазом и клавиша H прячут их сразу.', hideUi: 'Скрыть панели', showUiHint: 'Нажмите на экран или любую клавишу, чтобы вернуть панели', snap: 'Сделать снимок', snapSaved: 'Снимок сохранён', snapNo: 'Видео ещё не загрузилось', snapTaken: 'сделал снимок вашего видео', pip: 'Картинка в картинке', pipNo: 'Картинка в картинке недоступна в этом браузере', capsOn: 'Субтитры: включить', capsOff: 'Субтитры: выключить', capNo: 'Распознавание речи недоступно в этом браузере или запрещено', capHint: 'Субтитры включены. Речь распознаёт ваш браузер (Chrome отправляет звук в Google).', mutedTalk: 'Вы говорите, но микрофон выключен', waitHost: 'Ждём хозяина комнаты', waitHostText: 'Хозяин получил запрос и впустит вас, как только подтвердит.', approveRoom: 'Подтверждать входящих', approveHint: 'Новые гости ждут, пока вы их впустите.', wantsIn: 'хочет войти', admit: 'Впустить', deny: 'Отклонить', deniedRejected: 'Хозяин не впустил вас', tabEnh2: '', spatial: 'Пространственный звук', spatialHint: 'Голоса звучат слева и справа там, где плитка на экране. Лучше в наушниках.', sfuOn: 'Большая комната: включён общий сервер (SFU)', sfuOff: 'Вернулись к прямым соединениям', sfuFail: 'Сервер для групп недоступен, переходим на прямые соединения', studio: 'Студийный звук', studioHint: 'Без шумо- и эхоподавления, стерео 192 кбит/с. Только в наушниках, иначе будет эхо.',
    denoise: 'Умное шумоподавление', denoiseHint: 'Убирает клавиатуру, вентилятор и шум улицы, голос остаётся.',
    mic: 'Микрофон', cam: 'Камера', speaker: 'Динамик', default: 'По умолчанию', copied: 'Ссылка скопирована', joined: 'присоединился', left: 'вышел',
    you: 'Вы', full: 'Комната заполнена', noCam: 'Камера недоступна — вы в звонке только со звуком', noMedia: 'Нет доступа к камере и микрофону. Разрешите доступ в настройках браузера — пока вы сможете только смотреть и слушать.',
    reconnecting: 'Связь потеряна, переподключаемся…', back: 'Связь восстановлена', peerAway: 'переподключается…', vPaused: 'Слабая связь — видео на паузе', vStalled: 'Видео остановилось', netPause: 'Очень слабая связь: видео на паузе, звук остаётся. Вернётся само.', dCodec: 'Браузер не принял наш порядок кодеков: работает его собственный выбор.', shareOn: 'Вы показываете экран', direct: 'напрямую', relay: 'через relay',
    httpsOnly: 'Для камеры нужно HTTPS-соединение.', roomPass: 'Пароль комнаты (необязательно)',
    hand: 'Поднять руку', handDown: 'Опустить руку', handUp: 'поднял руку', flip: 'Перевернуть камеру', stats: 'Связь и качество', chat: 'Чат', effects: 'Эффекты', reactions: 'Реакции и рука', more: 'Дополнительно',
    viewSpeaker: 'Вид: докладчик', viewGrid: 'Вид: сетка', rec: 'Записать звонок', recStop: 'Остановить запись', recStarted: 'записывает звонок', recSaved: 'Запись сохранена',
    protect: 'Защита комнаты', newPass: 'Новый пароль (пусто — не менять, «-» — убрать)', allowedNames: 'Разрешённые имена через запятую (пусто — все)', lockRoom: 'Закрыть комнату', lockHint: 'Никто новый не сможет войти, пока вы не откроете её.',
    save: 'Сохранить', saved: 'Сохранено', roomLocked: 'Комната под паролем', password: 'Пароль', enter: 'Войти', cancel: 'Отмена', badPass: 'Неверный пароль',
    deniedLocked: 'Комната закрыта хозяином', deniedNames: 'Вашего имени нет в списке гостей', deniedMany: 'Слишком много попыток', deniedTaken: 'Не удалось войти, попробуйте ещё раз',
    fxMasks: 'Эффекты и маски', search: 'Поиск эффектов…', all: 'Все',  tabEnh: 'Улучшения', tabBg: 'Фон', tabFace: 'Лицо', tabMask: 'Маски', tabFilter: 'Фильтры', fxLoading: 'Загружаем нейросети…', fxNoFace: 'Лицо не найдено: встаньте ближе к камере и включите свет.', fxError: 'Не удалось загрузить эффекты', fxNoCam: 'Включите камеру, чтобы увидеть эффект', fxFace: 'Покажите лицо в кадре — маски и эффекты лица следят за ним.',
    fxPick: 'Выберите фото', fxNoFilter: 'Не поддерживается этим браузером', typeMsg: 'Сообщение', pinned: 'Закреплено', tapSound: 'Нажмите на экран, чтобы включить звук' },
  en: { title: 'Calls for your people', subtitle: 'The best video and sound quality. No accounts, straight between you.', roomCode: 'Room code', screen: 'Screen', moreBtn: 'More', leaveBtn: 'Leave', audioSec: 'Sound',
    yourName: 'Your name', newCall: 'New call', or: 'or join with a code', join: 'Join', room: 'Room', joinCall: 'Join call',
    invite: 'Invite', waitTitle: "You're the only one here", waitText: 'Send the link to your friends — they will show up here.', copyLink: 'Copy link',
    settings: 'Settings', quality: 'Video quality', qUltra: '4K', qMax: 'Maximum', qBal: 'Balanced', qSave: 'Saver',
    qHintUltra: '4K if your camera supports it, up to 14 Mbps. For 1–2 people on fast internet.', qHintMax: 'Best picture and sound. Needs a good connection.', qHintBal: 'Great picture, half the data.', qHintSave: 'For weak or mobile connections.',
    sharp: 'Maximum sharpness', sharpHint: 'For face-to-face talk: picture sharpness over frame rate.', diag: 'Diagnosis', diagOk: 'All good: the picture runs without limits.', dCam: 'Camera delivers', dCpu: 'CPU cannot keep up with encoding: close heavy tabs/apps or pick Balanced.', dBw: 'Not enough bandwidth: use Ethernet or 5 GHz Wi-Fi, turn VPN off, or pick Balanced.', dCamLow: 'Camera delivers less than 1080p: pick another camera (on Mac an iPhone via Continuity Camera).', dFps: 'Camera lowers frame rate in dim light: add light in front of you.', dRelay: 'Connection goes through a relay: adds delay and cuts quality. Try another network.', dLoss: 'Packets are being lost: check Wi-Fi, maybe interference.', dPeerLow: 'sends low resolution (their link, CPU or camera).', dPeerCpu: 'their CPU cannot keep up encoding, the picture is cut down. Ask them to close heavy tabs or pick Balanced.', dPeerBw: 'their upload is too weak (Wi-Fi, VPN?).', dPeerCam: 'their camera only delivers', dPeerSends: 'is sending', dRes: 'Resolution was reduced under load.', netWeak: 'Weak connection: shrinking the picture to keep video fluid', dNet: 'Weak connection: the picture is temporarily smaller so video does not freeze. It comes back by itself when the link recovers.', dPeerNet: 'their connection is weak, the picture is temporarily smaller.', leaveConfirm: 'Tap again to leave', micOffChip: 'Microphone is off', camOffChip: 'Camera is off', bothOff: 'Microphone and camera are off', uiSec: 'Interface', autoHide: 'Auto-hide panels', autoHideHint: 'Panels fade after 4 seconds so only the video stays. The eye button and the H key hide them at once.', hideUi: 'Hide panels', showUiHint: 'Tap the screen or press any key to bring the panels back', snap: 'Take a snapshot', snapSaved: 'Snapshot saved', snapNo: 'Video is not loaded yet', snapTaken: 'took a snapshot of your video', pip: 'Picture in picture', pipNo: 'Picture in picture is not available in this browser', capsOn: 'Captions: turn on', capsOff: 'Captions: turn off', capNo: 'Speech recognition is unavailable in this browser or was blocked', capHint: 'Captions on. Your browser recognises your speech (Chrome sends audio to Google).', mutedTalk: 'You are talking but your mic is muted', waitHost: 'Waiting for the host', waitHostText: 'The host got your request and will let you in once confirmed.', approveRoom: 'Approve people who join', approveHint: 'New guests wait until you let them in.', wantsIn: 'wants to join', admit: 'Admit', deny: 'Decline', deniedRejected: 'The host did not let you in', spatial: 'Spatial audio', spatialHint: 'Voices come from the left or right where their tile is on screen. Best with headphones.', sfuOn: 'Big room: shared server (SFU) enabled', sfuOff: 'Back to direct connections', sfuFail: 'Group server unreachable, switching to direct connections', studio: 'Studio sound', studioHint: 'No noise or echo cancelling, stereo 192 kbps. Headphones only, or you will get echo.',
    denoise: 'Smart noise reduction', denoiseHint: 'Removes keyboard, fan and street noise; your voice stays.',
    mic: 'Microphone', cam: 'Camera', speaker: 'Speaker', default: 'Default', copied: 'Link copied', joined: 'joined', left: 'left',
    you: 'You', full: 'This room is full', noCam: 'Camera unavailable — joining with audio only', noMedia: 'No camera/microphone access. Allow it in browser settings — for now you can only watch and listen.',
    reconnecting: 'Connection lost, reconnecting…', back: 'Back online', peerAway: 'reconnecting…', vPaused: 'Weak connection — video paused', vStalled: 'Video stopped', netPause: 'Very weak connection: video is paused, sound stays on. It comes back by itself.', dCodec: 'The browser refused our codec order: its own choice is in use.', shareOn: 'You are sharing your screen', direct: 'direct', relay: 'relay',
    httpsOnly: 'Camera access requires HTTPS.', roomPass: 'Room password (optional)',
    hand: 'Raise hand', handDown: 'Lower hand', handUp: 'raised a hand', flip: 'Flip camera', stats: 'Connection & quality', chat: 'Chat', effects: 'Effects', reactions: 'Reactions & hand', more: 'More',
    viewSpeaker: 'View: speaker', viewGrid: 'View: grid', rec: 'Record call', recStop: 'Stop recording', recStarted: 'is recording the call', recSaved: 'Recording saved',
    protect: 'Room protection', newPass: 'New password (empty — keep, "-" — remove)', allowedNames: 'Allowed names, comma separated (empty — everyone)', lockRoom: 'Lock room', lockHint: 'Nobody new can enter until you unlock it.',
    save: 'Save', saved: 'Saved', roomLocked: 'Password-protected room', password: 'Password', enter: 'Enter', cancel: 'Cancel', badPass: 'Wrong password',
    deniedLocked: 'The host locked this room', deniedNames: 'Your name is not on the guest list', deniedMany: 'Too many attempts', deniedTaken: 'Could not join, please try again',
    fxMasks: 'Effects & masks', search: 'Search effects…', all: 'All',  tabEnh: 'Enhance', tabBg: 'Background', tabFace: 'Face', tabMask: 'Masks', tabFilter: 'Filters', fxLoading: 'Loading neural nets…', fxNoFace: 'No face found: move closer to the camera and add light.', fxError: 'Could not load effects', fxNoCam: 'Turn the camera on to see the effect', fxFace: 'Show your face — masks and face effects track it.',
    fxPick: 'Pick a photo', fxNoFilter: 'Not supported by this browser', typeMsg: 'Message', pinned: 'Pinned', tapSound: 'Tap the screen to enable sound' },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
const t = (k) => I18N[lang][k] ?? k;
document.documentElement.lang = lang;
document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
if (lang === 'en') document.title = 'Glass — calls for your people';
$('#chatInput').placeholder = t('typeMsg');

// ---------------- helpers ----------------
const WORDS_A = ['amber', 'azure', 'coral', 'cedar', 'dawn', 'ember', 'frost', 'golden', 'indigo', 'jade', 'lunar', 'maple', 'misty', 'neon', 'opal', 'pearl', 'quartz', 'ruby', 'solar', 'velvet'];
const WORDS_B = ['fox', 'owl', 'wolf', 'lynx', 'otter', 'heron', 'panda', 'tiger', 'koala', 'falcon', 'orca', 'raven', 'bison', 'gecko', 'manta', 'puma'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const newRoomId = () => `${rnd(WORDS_A)}-${rnd(WORDS_B)}-${Math.floor(10 + Math.random() * 90)}-${[...crypto.getRandomValues(new Uint8Array(4))].map((b) => (b % 36).toString(36)).join('')}`; // ~1.7M x more combinations than before
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
const initials = (n) => (n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const roomLink = (room) => `${location.origin}/r/${room}`;
const cleanRoom = (s) => String(s || '').trim().replace(/^.*\/r\//, '').toLowerCase().replace(/[^a-z0-9-]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function toast(text, ms = 2600) {
  const el = document.createElement('div'); el.className = 'toast glass'; el.textContent = text;
  $('#toasts').appendChild(el); setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 300); }, ms);
}
document.addEventListener('pointermove', (e) => { // light follows the pointer on glass
  const g = e.target.closest?.('.glass'); if (!g) return; const r = g.getBoundingClientRect();
  g.style.setProperty('--mx', `${e.clientX - r.left}px`); g.style.setProperty('--my', `${e.clientY - r.top}px`);
});
function show(view) {
  for (const v of ['home', 'lobby', 'call']) $('#' + v).hidden = v !== view;
  document.body.classList.toggle('in-call', view === 'call');
}
const bool = (v, d) => (v === null || v === undefined ? d : v === '1');

// ---------------- state ----------------
const S = {
  token: sessionStorage.getItem('gc-token') || '', id: sessionStorage.getItem('gc-id') || uid(), name: localStorage.getItem('gc-name') || '', room: null, pass: '',
  ice: [], iceAt: 0, iceTtl: 0, iceP: null, iceNext: 0, iceGate: null, maxPeers: 8, hostId: null, roomInfo: {},
  rawAudio: null, audioTrack: null, audioPipe: null, rawVideo: null, videoTrack: null, screenTrack: null, shareAudio: null, sfu: null, sfuMode: false, sfuReady: null, sfuTimer: null, sfuUp: false, sharing: false, sharp: localStorage.getItem('gc-sharp') === '1',
  micOn: true, camOn: true, facing: 'user', hand: false, rec: null,
  devices: { mic: localStorage.getItem('gc-mic') || '', cam: localStorage.getItem('gc-cam') || '', spk: localStorage.getItem('gc-spk') || '' },
  spatial: localStorage.getItem('gc-spatial') === '1' && !!window.StereoPannerNode, autoHide: localStorage.getItem('gc-autohide') !== '0', focusMode: false, quality: localStorage.getItem('gc-quality') || 'max', studio: localStorage.getItem('gc-studio') === '1', denoise: bool(localStorage.getItem('gc-denoise2'), false),
  view: 'grid', pin: null, activeId: null, unread: 0,
  ws: null, wsTries: 0, wsTimer: null, wsPingAt: 0, wsPong: false, seat: false, netChanged: false, leaving: false, startedAt: 0, audioCtx: null, wakeLock: null,
};
sessionStorage.setItem('gc-id', S.id);
const peers = new Map();

// ---------------- media capture ----------------
function videoConstraints() {
  const ultra = S.quality === 'ultra';
  const base = IS_MOBILE ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : ultra ? { width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const c = { ...base, frameRate: { ideal: 30, max: 30 } };
  if (S.devices.cam && !IS_MOBILE) c.deviceId = { exact: S.devices.cam }; else if (IS_MOBILE) c.facingMode = S.facing;
  return c;
}
function audioConstraints() {
  const c = S.studio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, sampleRate: 48000 }
    : { echoCancellation: true, noiseSuppression: !S.denoise, autoGainControl: true, channelCount: 1, sampleRate: 48000 };
  if (S.devices.mic) c.deviceId = { exact: S.devices.mic };
  return c;
}
async function getTrack(kind) {
  const vc = kind === 'video' ? videoConstraints() : null;
  const exact = vc && S.quality !== 'ultra' ? { ...vc, width: { exact: 1920 }, height: { exact: 1080 } } : null; // Safari/Android/webcams silently give 720p for 'ideal': insist on 1080p first, then fall back
  const attempts = kind === 'video' ? [...(exact ? [exact] : []), vc, { facingMode: S.facing }, true] : [audioConstraints(), true];
  for (const c of attempts) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ [kind]: c }); const tr = s.getTracks()[0];
      if (kind === 'video') tr.contentHint = S.sharp ? 'detail' : 'motion'; return tr;
    } catch (e) { if (e.name === 'NotAllowedError') return null; }
  }
  return null;
}
// audio: raw mic -> (RNNoise) -> outgoing track
async function startAudio() {
  stopAudio(); const raw = await getTrack('audio'); S.rawAudio = raw; if (!raw) { S.audioTrack = null; return null; }
  S.audioTrack = raw;
  if (S.denoise && !S.studio) { try { S.audioPipe = await Aud.denoise(raw); S.audioTrack = S.audioPipe.track; } catch (e) { console.warn('denoise unavailable', e); } }
  S.audioTrack.enabled = S.micOn; S.rec?.addAudio(S.audioTrack); S.watchTrack?.stop(); S.watchTrack = raw.clone(); if (!$('#call').hidden) armMuteWatch(); return S.audioTrack;
}
function stopAudio() { stopMuteWatch?.(); stopMuteWatch = null; S.watchTrack?.stop(); S.watchTrack = null; S.audioPipe?.stop(); S.audioPipe = null; S.rawAudio?.stop(); S.audioTrack?.stop(); S.rawAudio = S.audioTrack = null; }
const sendAudio = (tr) => (S.sfuMode ? S.sfu?.replace('mic', tr) : Promise.all([...peers.values()].map((p) => p.aSender?.replaceTrack(tr).catch(() => {}))));
const sendVideo = (tr) => (S.sfuMode ? S.sfu?.replace('cam', tr) : Promise.all([...peers.values()].map((p) => p.vSender?.replaceTrack(tr).catch(() => {}))));
const sendShare = (tr) => (S.sfuMode ? S.sfu?.replace('share', tr) : Promise.all([...peers.values()].map((p) => p.sSender?.replaceTrack(tr).catch(() => {}))));
async function swapAudio() { await startAudio(); sendAudio(S.audioTrack); applyQuality(); updateControls(); }
// video: raw camera -> (effects) -> outgoing track
const maxProcW = () => (IS_MOBILE ? 1280 : 1920);
async function startVideo() {
  stopVideo(); const raw = await getTrack('video'); if (!raw) return null; S.rawVideo = raw; await refreshPipeline(); if (!$('#call').hidden) setTimeout(broadcastState, 300); return S.videoTrack;
}
function stopVideo() { Fx.stop(); S.rawVideo?.stop(); S.rawVideo = S.videoTrack = null; }
async function refreshPipeline() { // returns true when the outgoing track changed
  if (!S.rawVideo) return false; const before = S.videoTrack;
  if (Fx.isActive()) { S.videoTrack = Fx.running() ? Fx.track() : await Fx.start(S.rawVideo, { maxW: maxProcW() }); }
  else { if (Fx.running()) Fx.stop(); S.videoTrack = S.rawVideo; }
  if (S.videoTrack) S.videoTrack.contentHint = S.sharp ? 'detail' : 'motion';
  return before !== S.videoTrack;
}
async function pipelineChanged() {
  const changed = await refreshPipeline(); if (!changed) return;
  if (!$('#lobby').hidden) attachPreview(); else if (!$('#call').hidden && !S.sharing) await setOutgoingVideo(S.videoTrack);
}
async function enumerate() { try { return await navigator.mediaDevices.enumerateDevices(); } catch { return []; } }
async function buildDeviceSelects(container, onChange) {
  const devs = await enumerate();
  const mk = (label, key, list) => {
    if (list.length < 2) return null; // nothing to choose from: do not clutter the UI
    const wrap = document.createElement('label'); wrap.className = 'field glass-inset'; wrap.innerHTML = `<span>${label}</span><select></select>`;
    const sel = wrap.querySelector('select');
    sel.innerHTML = `<option value="">${t('default')}</option>` + list.map((d, i) => `<option value="${d.deviceId}">${(d.label || `${label} ${i + 1}`).replace(/</g, '&lt;')}</option>`).join('');
    sel.value = list.some((d) => d.deviceId === S.devices[key]) ? S.devices[key] : '';
    sel.onchange = () => { S.devices[key] = sel.value; localStorage.setItem('gc-' + key, sel.value); onChange(key); };
    return wrap;
  };
  container.innerHTML = '';
  [mk(t('mic'), 'mic', devs.filter((d) => d.kind === 'audioinput')), IS_MOBILE ? null : mk(t('cam'), 'cam', devs.filter((d) => d.kind === 'videoinput')),
    'setSinkId' in HTMLMediaElement.prototype ? mk(t('speaker'), 'spk', devs.filter((d) => d.kind === 'audiooutput')) : null].filter(Boolean).forEach((p) => container.appendChild(p));
}

// ---------------- audio level (speaking detection + lobby meter) ----------------
function ensureAudioCtx() {
  if (!S.audioCtx) S.audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  if (S.audioCtx.state === 'suspended') S.audioCtx.resume().catch(() => {});
  return S.audioCtx;
}
function makeLevel(stream, cb) {
  let src, an;
  try { const ctx = ensureAudioCtx(); an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6; src = ctx.createMediaStreamSource(stream); src.connect(an); } catch { return () => {}; }
  const buf = new Uint8Array(an.fftSize); let alive = true;
  const tick = () => { if (!alive) return; an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } cb(Math.sqrt(sum / buf.length)); setTimeout(tick, 120); };
  tick(); return () => { alive = false; try { src.disconnect(); } catch {} };
}

// ---------------- Views: home ----------------
function startHome() {
  show('home'); const input = $('#homeName'); input.value = S.name;
  const need = () => { const n = input.value.trim(); if (!n) { input.focus(); return null; } S.name = n; localStorage.setItem('gc-name', n); return n; };
  $('#newCall').onclick = () => { if (need()) goRoom(newRoomId()); };
  $('#joinForm').onsubmit = (e) => { e.preventDefault(); const r = cleanRoom($('#joinCode').value); if (r && need()) goRoom(r); };
}
function goRoom(room) { history.pushState({}, '', `/r/${room}`); startLobby(room); }

// ---------------- Views: lobby ----------------
let previewStop = null;
// a toggle button: icon + red 'off' look + aria-pressed (= feature is ON) without touching its text label
function setBtn(btn, on, iconOn, iconOff) { btn.classList.toggle('off', !on); btn.setAttribute('aria-pressed', String(on)); btn.querySelector('use').setAttribute('href', '#' + (on ? iconOn : iconOff)); }
function lobbySync() {
  const pv = $('#previewVideo');
  setBtn($('#pvMic'), S.micOn, 'i-mic', 'i-mic-off'); setBtn($('#pvCam'), S.camOn, 'i-cam', 'i-cam-off');
  $('#previewOff').hidden = S.camOn && !!S.videoTrack; pv.style.visibility = S.camOn && S.videoTrack ? 'visible' : 'hidden';
}
function attachPreview() {
  $('#previewVideo').srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null; previewStop?.(); previewStop = null;
  if (S.audioTrack) previewStop = makeLevel(new MediaStream([S.audioTrack]), (l) => { $('#pvMic').style.setProperty('--lvl', S.micOn ? Math.min(1, l * 7).toFixed(2) : 0); });
  lobbySync();
}
async function startLobby(room) {
  fetchIce(); // warm up TURN credentials while the person is still in the lobby
  S.room = room; show('lobby'); $('#lobbyRoom').textContent = room;
  const nameIn = $('#lobbyName'); nameIn.value = S.name; const setAvatar = () => { $('#previewAvatar').textContent = initials(nameIn.value || S.name); }; nameIn.oninput = setAvatar; setAvatar();
  if (!navigator.mediaDevices?.getUserMedia) { $('#lobbyHint').hidden = false; $('#lobbyHint').textContent = t('httpsOnly'); }
  const acquire = async () => {
    await Promise.all([startAudio(), S.camOn ? startVideo() : null]); attachPreview();
    if (!S.audioTrack && !S.videoTrack) { $('#lobbyHint').hidden = false; $('#lobbyHint').textContent = t('noMedia'); }
    await buildDeviceSelects($('#lobbyDevices'), (k) => { if (k !== 'spk') acquire(); });
  };
  $('#pvMic').onclick = () => { S.micOn = !S.micOn; if (S.audioTrack) S.audioTrack.enabled = S.micOn; lobbySync(); };
  $('#pvCam').onclick = async () => { S.camOn = !S.camOn; if (S.camOn) await startVideo(); else stopVideo(); attachPreview(); };
  $('#pvFx').onclick = openFx; $('#fxOpen').onclick = openFx;
  $('#pvFlip').hidden = !IS_MOBILE; $('#pvFlip').onclick = async () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; if (S.camOn) { await startVideo(); attachPreview(); } };
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (!$('#lobby').hidden) buildDeviceSelects($('#lobbyDevices'), (k) => { if (k !== 'spk') acquire(); }); });
  $('#joinBtn').onclick = () => {
    const n = nameIn.value.trim() || (lang === 'ru' ? 'Гость' : 'Guest'); S.name = n; localStorage.setItem('gc-name', n); S.pass = $('#lobbyPass').value.trim();
    previewStop?.(); previewStop = null; $('#previewVideo').srcObject = null; joinCall();
  };
  lobbySync(); await acquire();
}

// ---------------- Call: tiles & layout ----------------
const grid = () => $('#grid');
const tiles = new Map();
function makeTile(id, name, isSelf) {
  const el = document.createElement('div'); el.className = 'tile' + (isSelf ? ' self' : '');
  el.innerHTML = `<video playsinline autoplay ${isSelf ? 'muted' : ''}></video>
    <div class="avatar-off"><div class="avatar"></div></div>
    <button class="snapbtn" type="button" aria-label="${t('snap')}" title="${t('snap')}"><svg class="ic sm"><use href="#i-snap"/></svg></button>
    <div class="qbadge glass"></div><div class="awaychip">${t('peerAway')}</div><div class="pausechip"></div>
    <div class="nameplate glass"><i class="qdot"></i><span class="nm"></span><span class="badges"></span><svg class="ic mi" hidden><use href="#i-mic-off"/></svg></div>`;
  const tile = { id, el, video: el.querySelector('video'), name, isSelf, stopLevel: null, lastLoud: 0 };
  el.querySelector('.snapbtn').addEventListener('click', (e) => { e.stopPropagation(); takeSnapshot(id); });
  el.addEventListener('click', () => { if (el.classList.contains('pip') || tiles.size < 3) return; S.pin = S.pin === id ? null : id; layout(); });
  grid().appendChild(el); tiles.set(id, tile); setTileName(tile, name);
  if (!isSelf && S.devices.spk && tile.video.setSinkId) tile.video.setSinkId(S.devices.spk).catch(() => {});
  layout(); return tile;
}
function setTileName(tile, name) { tile.name = name; tile.el.querySelector('.nm').textContent = tile.isSelf ? `${name} (${t('you')})` : name; tile.el.querySelector('.avatar').textContent = initials(name); }
function removeTile(id) { const tl = tiles.get(id); if (!tl) return; unrouteSpatial(tl); tl.stopLevel?.(); try { tl.video.srcObject = null; } catch {} tl.el.remove(); tiles.delete(id); if (S.pin === id) S.pin = null; if (S.activeId === id) S.activeId = null; layout(); }
function layout() {
  const g = grid(); if (!g) return;
  const all = [...tiles.values()]; const remotes = all.filter((x) => !x.isSelf); const self = tiles.get('self');
  const usePip = !!self && remotes.length === 1;
  all.forEach((x) => { x.el.classList.remove('pip'); x.el.style.gridColumn = x.el.style.gridRow = ''; x.el.classList.toggle('pinned', S.pin === x.id); });
  if (usePip) { self.el.classList.add('pip'); self.el.style.position = ''; }
  const flow = usePip ? remotes : all; const n = Math.max(1, flow.length);
  const cs = getComputedStyle(g); const w = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); const h = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let main = null;
  if (!usePip && n >= 3) main = tiles.get(S.pin) || (S.view === 'speaker' ? tiles.get(S.activeId) || remotes[0] : null);
  if (main) {
    const others = flow.filter((x) => x !== main); const k = others.length;
    if (w >= h) {
      g.style.gridTemplateColumns = 'minmax(0,1fr) clamp(140px,18vw,240px)'; g.style.gridTemplateRows = `repeat(${k},minmax(0,1fr))`;
      main.el.style.gridColumn = '1'; main.el.style.gridRow = `1 / span ${k}`; others.forEach((x, i) => { x.el.style.gridColumn = '2'; x.el.style.gridRow = String(i + 1); });
    } else {
      const cols = Math.min(k, 3); g.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`; g.style.gridTemplateRows = `minmax(0,1fr) repeat(${Math.ceil(k / cols)},clamp(90px,16dvh,140px))`;
      main.el.style.gridColumn = `1 / span ${cols}`; main.el.style.gridRow = '1';
    }
  } else {
    const aspect = w < h ? 0.75 : 1.6; let best = 1, bestA = 0;
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c); const tw = (w - 10 * (c - 1)) / c, th = (h - 10 * (r - 1)) / r; const a = Math.min(tw, th * aspect) * Math.min(th, tw / aspect); if (a > bestA) { bestA = a; best = c; } }
    const rowsN = Math.ceil(n / best); g.style.gridTemplateRows = `repeat(${rowsN},minmax(0,1fr))`;
    if (n % best === 0 || best === 1) g.style.gridTemplateColumns = `repeat(${best},minmax(0,1fr))`;
    else { // half-width columns let the last, shorter row sit centred instead of leaving a hole
      g.style.gridTemplateColumns = `repeat(${best * 2},minmax(0,1fr))`;
      flow.forEach((x, i) => { const row = Math.floor(i / best), inRow = row === rowsN - 1 ? n - row * best : best; x.el.style.gridRow = String(row + 1); x.el.style.gridColumn = `${1 + (best - inRow) + 2 * (i % best)} / span 2`; });
    }
  }
  const sig = [g.clientWidth, g.clientHeight, main?.id || '', ...flow.map((x) => x.id)].join('|'); if (sig !== S.gridSig) { S.gridSig = sig; all.forEach((x) => { x.bigW = x.bigH = 0; }); } // (see wantedLayer)
  $('#waiting').hidden = remotes.length > 0; requestAnimationFrame(updatePan);
  $('#roomChip').textContent = S.room + (remotes.length ? ` · ${remotes.length + 1}` : '') + (S.roomInfo.locked || S.roomInfo.hasPass || S.roomInfo.restricted ? ' 🔒' : '');
}
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200));
setInterval(() => { // active speaker (speaker view)
  if (S.view !== 'speaker' || S.pin) return; const now = performance.now(); let best = null;
  for (const tl of tiles.values()) if (!tl.isSelf && now - tl.lastLoud < 1200 && (!best || tl.lastLoud > best.lastLoud)) best = tl;
  const cur = tiles.get(S.activeId); if (best && best.id !== S.activeId && (!cur || now - cur.lastLoud > 2000)) { S.activeId = best.id; layout(); }
}, 500);
(function pipDrag() {
  let drag = null;
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('.tile.pip'); if (!el) return; const r = el.getBoundingClientRect(); drag = { el, dx: e.clientX - r.left, dy: e.clientY - r.top, gr: grid().getBoundingClientRect() }; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
  document.addEventListener('pointermove', (e) => { if (!drag) return; const { el, dx, dy, gr } = drag; const x = Math.min(Math.max(e.clientX - dx, 8), gr.width - el.offsetWidth - 8), y = Math.min(Math.max(e.clientY - dy, 8), gr.height - el.offsetHeight - 8); Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' }); });
  document.addEventListener('pointerup', () => { if (drag) { drag.el.style.cursor = ''; drag = null; } });
})();

// ---------------- Signaling ----------------
const PROTO = 3; // 2 = this client follows connection generations ('g') and 'reset' in signals. A tab still running the first protocol sends no 'v' and is never asked to reset.
// 3 = it also sets up its own encoders from the description it receives (see tuneRemote) and understands 'renego' and 'hint' in signals.
function sendJoin() { wsSend({ type: 'join', room: S.room, id: S.id, name: S.name, pass: S.pass, token: S.token, v: PROTO, resume: S.seat }); } // resume = this tab already sits in the room and its media connections live on, however the socket was lost
function dropWS() { const ws = S.ws; S.ws = null; if (!ws) return; ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} }
function connectWS() {
  clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); if (S.leaving || !S.room) return; // leaving while a retry was pending must not bring us back into the room
  dropWS(); // never two sockets: the server gives the seat to the newer one, and they would evict each other for ever
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); S.ws = ws; S.wsStart = Date.now(); S.wsPingAt = 0;
  ws.onopen = () => { if (S.ws !== ws) return; clearTimeout(S.wsOpenT); sendJoin(); wsPing(); };
  ws.onmessage = (e) => { if (S.ws !== ws) return; S.wsPingAt = 0; let m; try { m = JSON.parse(e.data); } catch { return; } if (S.iceGate) S.iceGate.then(() => S.ws === ws && onWS(m)); else onWS(m); };
  ws.onclose = () => { if (S.ws === ws) wsRetry(); };
  S.wsOpenT = setTimeout(() => { if (S.ws === ws && ws.readyState === 0) wsRetry(); }, Math.min(4000 + 2000 * S.wsTries, 10000)); // on a dead network a connection attempt can hang for minutes; a slow link gets more time with every try
}
function wsRetry(now) { // most drops are blips and the server keeps our seat for 30 s: first retry almost at once, then back off to 5 s
  clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); dropWS(); if (S.leaving) return;
  if (S.wsTries++ === 0) S.wsLostT = setTimeout(() => { S.wsLost = true; toast(t('reconnecting'), 4000); }, 1500); // a blip that heals at once needs no message
  S.wsTimer = setTimeout(connectWS, now ? 0 : Math.min(250 * 2 ** Math.min(S.wsTries - 1, 6), 5000) * (0.7 + Math.random() * 0.6));
}
const wsSend = (m) => S.ws?.readyState === 1 && (S.ws.send(JSON.stringify(m)), true);
function wsPing() { if (wsSend({ type: 'ping' }) && !S.wsPingAt) S.wsPingAt = Date.now(); } // wsPingAt = the oldest ping that nothing has come back for
function wsProbe(net) { // the network (net) or the page just came back: find out now whether signalling still works, not when a timer gets round to it
  if (S.leaving || $('#call').hidden || !S.room) return; const ws = S.ws, now = Date.now(); if (!net && now - (S.probeAt || 0) < 1000) return; S.probeAt = now;
  if (!ws || ws.readyState > 1 || (ws.readyState === 0 && (net || now - S.wsStart > 1500))) return connectWS(); // an attempt begun on the old network may hang: start over
  if (ws.readyState !== 1) return; if (now - (S.beatAt || now) > 12000) { S.beatAt = now; return wsRetry(true); } // the page was frozen (phone locked, app in the background): that socket is almost certainly dead, do not spend time asking it
  S.probed = true; wsPing(); const at = S.wsPingAt;
  setTimeout(() => { if (S.ws === ws && S.wsPong && S.wsPingAt && S.wsPingAt === at) wsRetry(true); }, 1500);
}
setInterval(() => { // heartbeat: browsers hide protocol pings, and a socket whose network is gone looks open for a long time. A ping unanswered for two rounds (8 s), or a page that was frozen -> replace the socket at once (the seat is resumed, the call stays up)
  if (S.leaving || $('#call').hidden || !S.room) return; const now = Date.now(), froze = now - (S.beatAt || now) > 12000 && document.visibilityState === 'visible'; S.beatAt = now;
  if (S.ws?.readyState === 1) { if (froze || (S.wsPong && S.wsPingAt && now - S.wsPingAt > 7000)) wsRetry(true); else { wsPing(); heal(); } }
  if (iceStale() && Date.now() > S.iceNext && !S.iceP) fetchIce().then((ok) => ok && !S.leaving && upgradeIce());
}, 4000);
const seatOf = (p) => ({ state: p.state, n: p.n, v: p.v, away: p.away }); // what the server told us about a participant (kept when its connection is rebuilt)
function onWS(m) {
  if (m.type === 'pong') { S.wsPong = true; if (S.netChanged || S.probed) { S.probed = false; heal(); } }
  else if (m.type === 'joined') {
    $('#passWrap').hidden = true; $('#waitWrap').hidden = true; S.hostId = m.host; updateHost(); if (m.token) { S.token = m.token; sessionStorage.setItem('gc-token', m.token); }
    S.seat = true; S.wsTries = 0; clearTimeout(S.wsLostT); if (S.wsLost) { S.wsLost = false; toast(t('back')); }
    // Catch up with what happened while the socket was away. A connection survives only if the server kept our seat AND the other side is still the same page in the same mode
    // (n = its seat number). Everything else is closed here and built again below, which is exactly what the other side does at its end.
    const ros = new Map(m.peers.map((r) => [r.id, r])), sfu = !!m.sfu;
    for (const [id, p] of [...peers]) { const r = ros.get(id); if (!r || !!p.pc === sfu || (r.n != null && p.n != null && r.n !== p.n) || !(m.resumed || (sfu && p.sfuMode))) closePeer(id); }
    if (sfu !== S.sfuMode) { S.sfuMode = sfu; if (!sfu) sfuDown(); } // the room changed mode during the gap
    for (const r of m.peers) {
      const p = sfu ? createSfuPeer(r.id, r.name, r.sfu || null) : createPeer(r.id, r.name); Object.assign(p, { n: r.n, v: r.v || 0, away: !!r.away }); if (r.state) p.state = r.state;
      if (r.name && r.name !== p.name) { p.name = r.name; const tl = tiles.get(r.id); tl && setTileName(tl, r.name); } renderPeerState(p);
    }
    if (sfu) { // big room: everyone talks through the SFU. Ours is started now if it is not there (also when a retry was waiting for the network), and replaced if it belongs to a seat we no longer hold
      if (!S.sfu) startSfu(); else if (S.sfu.peerId !== S.token) restartSfu(); else { if (S.sfuUp) wsSend({ type: 'sfu-publish', sessionId: S.sfu.sessionId }); for (const p of peers.values()) pullPeer(p); }
    }
    else heal(true);
    broadcastState();
  } else if (m.type === 'peer-joined') {
    const old = peers.get(m.id); if (old && m.n != null && old.n !== m.n) closePeer(m.id); // the same person as a new page: the old connection leads nowhere
    const p = S.sfuMode ? createSfuPeer(m.id, m.name) : createPeer(m.id, m.name); p.n = m.n; p.v = m.v || 0; toast(`${m.name} ${t('joined')}`); broadcastState();
  }
  else if (m.type === 'peer-left') { const p = peers.get(m.id); if (p) toast(`${p.name} ${t('left')}`); closePeer(m.id); }
  else if (m.type === 'peer-away' || m.type === 'peer-back') { // their socket is gone for the moment: the tile and its media stay, marked "reconnecting"
    const p = peers.get(m.id); if (!p) return; p.away = m.type === 'peer-away'; renderPeerState(p); if (!p.away && p.pc) heal(true, p);
  }
  else if (m.type === 'signal') onSignal(m.from, m.data);
  else if (m.type === 'sfu-peer') { const p = peers.get(m.id); if (!p || !S.sfuMode) return; if (p.sfuInfo && p.sfuInfo.sessionId !== m.sessionId) { S.sfu?.dropOwner(m.id); p.got = new Set(); p.busy = new Set(); p.wait?.clear(); p.tries = 0; } p.sfuInfo = { sessionId: m.sessionId }; pullPeer(p); }
  else if (m.type === 'sfu-mode') { m.on ? enterSfu() : leaveSfu(); }
  else if (m.type === 'meta') {
    const p = peers.get(m.from); if (!p) return; if (m.name) { p.name = m.name; const tl = tiles.get(m.from); tl && setTileName(tl, m.name); }
    if (m.state) { const prev = p.state; p.state = m.state; renderPeerState(p); if (p.sfuMode) { if (['mic', 'cam', 'sharing'].some((k) => prev[k] !== p.state[k])) { p.wait?.clear(); p.tries = 0; } pullPeer(p); } if (m.state.hand && !prev.hand) toast(`✋ ${p.name} ${t('handUp')}`); if (m.state.rec && !prev.rec) toast(`⏺ ${p.name} ${t('recStarted')}`, 4000); }
  } else if (m.type === 'chat') addChat(m);
  else if (m.type === 'react') floatEmoji(m.from, m.emoji);
  else if (m.type === 'host') { S.hostId = m.id; updateHost(); }
  else if (m.type === 'room-info') { S.roomInfo = m; layout(); }
  else if (m.type === 'protect-state') { if (!$('#protNames').dataset.dirty) $('#protNames').value = (m.allowed || []).join(', '); }
  else if (m.type === 'need-pass') askPass(m.bad);
  else if (m.type === 'waiting') $('#waitWrap').hidden = false;
  else if (m.type === 'knock') addKnock(m.id, m.name); else if (m.type === 'knock-cancel') $(`.knock[data-id="${CSS.escape(String(m.id))}"]`)?.remove();
  else if (m.type === 'cap') showCaption(m.from, m.name, m.text, m.final);
  else if (m.type === 'snap') toast(`📸 ${m.name} ${t('snapTaken')}`, 4000);
  else if (m.type === 'full') { toast(t('full'), 4000); leave(); }
  else if (m.type === 'denied') { toast(t({ locked: 'deniedLocked', 'not-allowed': 'deniedNames', 'too-many': 'deniedMany', taken: 'deniedTaken', rejected: 'deniedRejected' }[m.reason] || 'deniedLocked'), 4500); leave(); }
}
// ---------------- SFU mode (big rooms, Cloudflare Realtime SFU) ----------------
function createSfuPeer(id, name, info = null) {
  const have = peers.get(id); if (have) { if (info && have.sfuInfo && have.sfuInfo.sessionId !== info.sessionId) { S.sfu?.dropOwner(id); have.got = new Set(); have.busy = new Set(); have.wait?.clear(); have.tries = 0; } if (info) have.sfuInfo = info; return have; } // a new session of theirs (learnt after a socket gap): what we pulled from the old one is dead
  const peer = { id, name, sfuMode: true, sfuInfo: info, got: new Set(), busy: new Set(), wait: new Set(), tries: 0, state: { mic: true, cam: true }, stream: new MediaStream(), stats: {} };
  peers.set(id, peer); const tile = makeTile(id, name, false); tile.video.srcObject = peer.stream; renderPeerState(peer); layout(); return peer;
}
// A new track takes the place of whatever of its kind the tile still holds. A stream that keeps an ended track next to a live one shows nothing new (Chrome), and the level meter and
// the spatial route would stay on the dead one: after every rebuilt connection the tile would be a frozen frame without a voice.
function takeTrack(peer, tile, tr) {
  for (const o of peer.stream.getTracks()) if (o.kind === tr.kind && o !== tr) peer.stream.removeTrack(o);
  peer.stream.addTrack(tr); tr.addEventListener('ended', () => { try { peer.stream.removeTrack(tr); } catch {} }, { once: true });
  if (tr.kind === 'audio') { unrouteSpatial(tile); routeSpatial(tile); S.rec?.addAudio(tr); tile.stopLevel?.(); tile.stopLevel = makeLevel(new MediaStream([tr]), (l) => { tile.el.classList.toggle('speaking', l > 0.03); if (l > 0.04) tile.lastLoud = performance.now(); }); }
  playTile(tile);
}
function shareSound(tile, tr) { tile.el.querySelectorAll('audio').forEach((a) => a.remove()); const a = document.createElement('audio'); a.autoplay = true; a.srcObject = new MediaStream([tr]); tile.el.appendChild(a); a.play().catch(() => {}); S.rec?.addAudio(tr); } // screen-share sound plays next to the voice
function onSfuTrack(e, { owner, name }) {
  const peer = peers.get(owner), tile = tiles.get(owner); if (!peer || !tile) return;
  if (name === 'share') shareSound(tile, e.track); else takeTrack(peer, tile, e.track);
}
const wantedTracks = (peer) => ['mic', ...(peer.state.cam !== false ? ['cam'] : []), ...(peer.state.sharing ? ['share'] : [])];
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
  again.forEach((n) => wait.add(n)); const k = (peer.tries = (peer.tries || 0) + 1); clearTimeout(peer.pullT); peer.pullT = setTimeout(() => { wait.clear(); pullPeer(peer); }, k < 10 ? 400 + k * 600 : 8000);
}
// ---- simulcast: each tile asks the SFU for the layer that fits it (f = the full picture, h = half, q = a quarter of its size)
// Which layer a tile of tw x th CSS px needs from a camera whose full picture is sw x sh (the picture covers the tile, so the tighter side decides). cur = the layer it has now:
// the borders move 10 % away from it, so a size next to a border does not flip back and forth.
function layerFor(tw, th, sw, sh, dpr, cur) {
  const s = Math.max((tw * dpr) / sw, (th * dpr) / sh), T = [0.31, 0.62]; let k = 'qhf'.indexOf(cur); if (k < 0) return s > T[1] ? 'f' : s > T[0] ? 'h' : 'q';
  while (k < 2 && s > T[k] * 1.1) k++; while (k > 0 && s < T[k - 1] * 0.9) k--; return 'qhf'[k];
}
const inPip = () => !!document.pictureInPictureElement || [...tiles.values()].some((x) => x.video.webkitPresentationMode === 'picture-in-picture');
function wantedLayer(peer) {
  const tl = tiles.get(peer.id); if (!tl) return 'h'; if (document.hidden && !S.rec && !inPip()) return 'q'; // nobody is looking
  if (peer.state.sharing) return 'f'; // a screen is read, not watched: never a reduced copy
  // The tile is measured at its largest since the last real change of the layout: the panels hide and come back all the time and the tiles grow and shrink with them, which must not switch layers.
  const v = tl.video, tw = (tl.bigW = Math.max(tl.bigW || 0, tl.el.clientWidth)), th = (tl.bigH = Math.max(tl.bigH || 0, tl.el.clientHeight)), cr = peer.state.camRes;
  const short = cr ? Math.max(180, Math.min(cr[0], cr[1])) : 1080, ar = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : cr && cr[0] && cr[1] ? cr[0] / cr[1] : 16 / 9; // their camera as they report it, its shape as it arrives (a phone held upright sends an upright picture)
  const sw = ar >= 1 ? short * ar : short, sh = ar >= 1 ? short : short / ar;
  return layerFor(tw, th, sw, sh, Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 2 : 2.5), S.sfu?.layer.get(peer.id)); // a 3x phone screen gains nothing visible from 1080p in a tile, but pays for decoding it
}
function adaptLayers(now) { // now === true: without the wait (the page is in front again)
  if (!S.sfu || !S.sfuMode) return; const at = performance.now();
  for (const p of peers.values()) {
    if (!p.sfuMode || !p.got?.has('cam')) continue; const want = wantedLayer(p), cur = S.sfu.layer.get(p.id) || 'h';
    if (want === cur) { p.layerWant = null; continue; }
    if (p.layerWant !== want) { p.layerWant = want; p.layerSince = at; } // up or down, a switch waits until the tile has wanted the same layer for a second: every switch costs the sender a key frame
    if (now === true || at - p.layerSince >= (document.hidden ? 5000 : 900)) { S.sfu.setLayer(p.id, want); p.layerWant = null; } // (a glance at another tab is not worth two switches)
  }
}
setInterval(adaptLayers, 1000);
function startSfu() {
  if (S.sfu) return; clearTimeout(S.sfuRetryT); S.sfuRetryT = null; S.sfuUp = false; S.sfuAt = performance.now(); S.sfuTry = (S.sfuTry || 0) + 1;
  const up = (pc) => /^(connected|completed)$/.test(pc.iceConnectionState);
  const sfu = (S.sfu = new Sfu({ peerId: S.token, ice: S.ice, tune: (sdp) => tuneLocal(sdp, null), tuneIn: (sdp) => tuneRemote(sdp, START_K, false), onTrack: onSfuTrack,
    onLost: (e) => { console.warn('sfu', e.message); if (S.sfu === sfu) restartSfu(0.5); }, onStale: () => { if (S.sfu === sfu) restartSfu(); }, onState: (st) => {
      if (S.sfu !== sfu) return; clearTimeout(sfu.dcT);
      if (st === 'connected' || st === 'completed') { clearTimeout(S.sfuTimer); if (!S.sfuUp) { S.sfuUp = true; S.sfuTry = 0; sfu.okT = setTimeout(() => { if (S.sfu === sfu) S.sfuBad = 0; }, 20000); applySfuQuality(); setTimeout(() => S.sfu === sfu && wsSend({ type: 'sfu-publish', sessionId: sfu.sessionId }), 700); } }
      else if (st === 'failed') restartSfu(S.sfuUp ? 0 : 1.5);
      // The SFU knows no ICE restart and keeps a session that went silent for 30 s only: not waiting the 15-30 s until 'failed', a new session after 3 s
      else if (st === 'disconnected' && S.sfuUp) sfu.dcT = setTimeout(() => { if (S.sfu === sfu && !up(sfu.pc)) restartSfu(); }, 3000);
    } }));
  S.sfuReady = (async () => { await freshIce(); sfu.ice = S.ice; await sfu.start(); await sfu.publish({ audio: S.audioTrack, video: currentVideoTrack(), shareAudio: S.shareAudio });
    for (const [k, tr] of [['mic', S.audioTrack], ['cam', currentVideoTrack()], ['share', S.shareAudio]]) if ((sfu.senders[k]?.track || null) !== (tr || null)) sfu.replace(k, tr || null); // camera or microphone switched while the publish was on its way
    applySfuQuality(); })();
  S.sfuReady.then(() => { for (const p of peers.values()) pullPeer(p); }).catch((e) => { console.warn('sfu start failed', e.message); if (S.sfu === sfu) restartSfu(e.status && e.status !== 429 && e.status !== 403 ? 1 : e.status ? 0 : 0.5); }); // 429 = the room's request budget (everyone reconnecting at once), not the SFU refusing us
  clearTimeout(S.sfuTimer); S.sfuTimer = setTimeout(() => { if (S.sfu === sfu && !S.sfuUp) restartSfu(1.5); }, window.__sfuTimeout || 15000); // no media path to the SFU
}
function sfuDown() { clearTimeout(S.sfuTimer); clearTimeout(S.sfuRetryT); S.sfuRetryT = null; clearTimeout(S.sfu?.okT); S.sfu?.close(); S.sfu = null; S.sfuReady = null; S.sfuUp = false; }
// Our path to the SFU is broken, or cannot be trusted any more: a new session (the others drop what they pulled from the old one and pull the new one; tiles keep their last frame meanwhile).
// Local first. Offline or without signalling it just tries again (after 1, 2, 4, then every 8 s). The room is told to give the SFU up ('sfu-fail' moves everybody to direct connections)
// only when it keeps failing while the network and signalling are fine. w = how much this failure says about the SFU itself: 0 = nothing (it worked until now),
// 1 = it said no, 1.5 = a session was made but no media path came up in 15 s. Three points without 20 good seconds in between -> give up.
function restartSfu(w = 0) {
  if (!S.sfuMode || S.leaving) return; sfuDown(); for (const p of peers.values()) if (p.sfuMode) { p.got = new Set(); p.busy = new Set(); p.wait = new Set(); p.tries = 0; clearTimeout(p.pullT); }
  if (navigator.onLine !== false && S.ws?.readyState === 1) S.sfuBad = (S.sfuBad || 0) + w;
  if (S.sfuBad >= 3) { S.sfuBad = 0; toast(t('sfuFail'), 4500); wsSend({ type: 'sfu-fail' }); }
  const n = S.sfuTry || 0, d = Math.max(n ? Math.min(500 * 2 ** n, 8000) : 0, 2000 - (performance.now() - (S.sfuAt || 0)), 0); // (and never two sessions within 2 s)
  S.sfuRetryT = setTimeout(() => { S.sfuRetryT = null; startSfu(); }, window.__sfuFast ? Math.min(d, 300) : d);
}
async function sfuCheck() { // the network changed or the page is back in front: is the SFU still there? Asked, not assumed: replacing a healthy session would cut this person off and make everyone pull again
  if (!S.sfuMode || S.leaving || $('#call').hidden) return; const sfu = S.sfu; if (!sfu) { if (S.sfuRetryT) startSfu(); return; } // a retry was waiting: now
  if (!S.sfuUp || sfu.checking) return; sfu.checking = true; const a = await sfu.rxBytes(); await sleep(1500); const b = await sfu.rxBytes(); sfu.checking = false;
  if (S.sfu === sfu && (!/^(connected|completed)$/.test(sfu.pc.iceConnectionState) || (a != null && b != null && b <= a))) restartSfu(); // nothing at all came in for 1.5 s (on a live link reports and keep-alives arrive several times a second)
}
function enterSfu() {
  if (S.sfuMode) return; S.sfuMode = true; const roster = [...peers.values()].map((p) => ({ id: p.id, name: p.name, seat: seatOf(p) }));
  for (const id of [...peers.keys()]) closePeer(id);
  for (const r of roster) renderPeerState(Object.assign(createSfuPeer(r.id, r.name), r.seat));
  S.sfuBad = S.sfuTry = 0; startSfu(); toast(t('sfuOn'), 3500);
}
function leaveSfu() {
  if (!S.sfuMode) return; S.sfuMode = false; sfuDown();
  const roster = [...peers.values()].map((p) => ({ id: p.id, name: p.name, seat: seatOf(p) })); for (const id of [...peers.keys()]) closePeer(id);
  for (const r of roster) renderPeerState(Object.assign(createPeer(r.id, r.name), r.seat));
  broadcastState(); toast(t('sfuOff'), 3500);
}
function applySfuQuality() {
  adaptLayers();
  if (!S.sfu) return; const n = peers.size + 1;
  const tb = IS_MOBILE ? [2.4e6, 1.6e6, 1.1e6, 0.8e6] : [4e6, 2.6e6, 1.8e6, 1.2e6]; const base = n <= 3 ? tb[0] : n <= 6 ? tb[1] : n <= 10 ? tb[2] : tb[3];
  const q = { ultra: 1.2, max: 1, balanced: 0.6, saver: 0.35 }[S.quality] || 1;
  S.sfu.setEncoding({ videoBps: base * q * (S.sharing ? 1.3 : 1), fps: S.sharp ? 24 : 30, scale: S.quality === 'saver' ? 2 : 1, audioBps: S.studio ? 192000 : S.quality === 'saver' ? 40000 : 96000, share: !!S.shareAudio });
}
// ---- waiting room (host side) ----
function addKnock(id, name) {
  if ($(`.knock[data-id="${CSS.escape(String(id))}"]`)) return;
  const el = document.createElement('div'); el.className = 'knock glass'; el.dataset.id = id; const nm = document.createElement('span'); nm.textContent = `${name} ${t('wantsIn')}`;
  const no = document.createElement('button'); no.className = 'btn'; no.textContent = t('deny'); const yes = document.createElement('button'); yes.className = 'btn primary'; yes.textContent = t('admit');
  no.onclick = () => { wsSend({ type: 'admit', id, ok: false }); el.remove(); }; yes.onclick = () => { wsSend({ type: 'admit', id, ok: true }); el.remove(); }; el.append(nm, no, yes); $('#knocks').appendChild(el); wakeUI();
}
$('#waitCancel').onclick = () => { $('#waitWrap').hidden = true; leave(); };
// ---- snapshots (like FaceTime Live Photos: saved locally, the other person is told) ----
function takeSnapshot(id) {
  const tl = tiles.get(id); const v = tl?.video; if (!v || !v.videoWidth) return toast(t('snapNo'));
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); if (tl.isSelf && !S.sharing) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(v, 0, 0);
  c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `glass-${tl.name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); }, 'image/png');
  tl.el.classList.remove('flash'); void tl.el.offsetWidth; tl.el.classList.add('flash'); toast(t('snapSaved')); if (!tl.isSelf) wsSend({ type: 'snap', target: id });
}
// ---- picture in picture ----
async function togglePip() {
  try {
    if (document.pictureInPictureElement) return await document.exitPictureInPicture();
    const pick = tiles.get(S.pin) || tiles.get(S.activeId) || [...tiles.values()].find((x) => !x.isSelf && x.video.videoWidth); const v = pick?.video;
    if (!v || !document.pictureInPictureEnabled) return toast(t('pipNo')); await v.requestPictureInPicture();
  } catch { toast(t('pipNo')); }
}
// ---- live captions (each person opts in: your speech is recognised by your own browser and shared as text) ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let recog = null, lastCapSend = 0; const capEls = new Map();
function showCaption(id, name, text, final) {
  if (!S.caps) return; const box = $('#caps'); let e = capEls.get(id);
  if (!e) { const el = document.createElement('div'); el.className = 'cap'; const b = document.createElement('b'); const sp = document.createElement('span'); el.append(b, sp); box.appendChild(el); e = { el, sp, timer: null }; capEls.set(id, e); b.textContent = name; }
  e.sp.textContent = text; e.el.classList.toggle('interim', !final); clearTimeout(e.timer); e.timer = setTimeout(() => { e.el.remove(); capEls.delete(id); }, final ? 4500 : 6000);
}
function startCaps() {
  if (!SR) { toast(t('capNo'), 4000); return false; }
  S.caps = true; recog = new SR(); recog.lang = lang === 'ru' ? 'ru-RU' : 'en-US'; recog.continuous = true; recog.interimResults = true;
  recog.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i], txt = r[0].transcript.trim(); if (!txt) continue; showCaption(S.id, t('you'), txt, r.isFinal); const now = performance.now(); if (S.micOn && (r.isFinal || now - lastCapSend > 450)) { lastCapSend = now; wsSend({ type: 'cap', text: txt, final: r.isFinal }); } } };
  recog.onerror = (e) => { if (['not-allowed', 'service-not-allowed'].includes(e.error)) { toast(t('capNo'), 4000); stopCaps(); updateControls(); } };
  recog.onend = () => { if (S.caps) try { recog.start(); } catch {} };
  try { recog.start(); } catch {} toast(t('capHint'), 5000); return true;
}
function stopCaps() { S.caps = false; try { recog && (recog.onend = null, recog.stop()); } catch {} recog = null; capEls.forEach((e) => e.el.remove()); capEls.clear(); }
$('#mCaps').onclick = () => { closePops(); S.caps ? stopCaps() : startCaps(); updateControls(); };
$('#mPip').onclick = () => { closePops(); togglePip(); };
// ---- "you are muted" alert: watch the raw microphone while muted ----
let stopMuteWatch = null, loudScore = 0, lastMutedAlert = -1e9;
function onMuteLevel(l) { // speech has pauses: a score that rises with loud frames and decays in quiet ones
  if (S.micOn) { loudScore = 0; return; } loudScore = l > 0.03 ? loudScore + 1 : Math.max(0, loudScore - 0.4); const now = performance.now();
  if (loudScore >= 4 && now - lastMutedAlert > 20000) { lastMutedAlert = now; loudScore = 0; toast(t('mutedTalk'), 4500); }
}
function armMuteWatch() { stopMuteWatch?.(); stopMuteWatch = null; if (!S.watchTrack) return; loudScore = 0; stopMuteWatch = makeLevel(new MediaStream([S.watchTrack]), onMuteLevel); }
// ---- spatial audio (like FaceTime): each voice is placed left/right where its tile is on screen; best with headphones ----
function routeSpatial(tile) {
  if (!S.spatial || tile.isSelf || tile.spat) return; const peer = peers.get(tile.id); const at = peer?.stream?.getAudioTracks?.(); if (!at?.length) return;
  try { const ctx = ensureAudioCtx(); const src = ctx.createMediaStreamSource(new MediaStream(at)); const pan = ctx.createStereoPanner(); src.connect(pan); pan.connect(ctx.destination); tile.spat = { src, pan }; tile.video.muted = true; if (S.devices.spk && ctx.setSinkId) ctx.setSinkId(S.devices.spk).catch(() => {}); updatePan(); } catch (e) { console.warn('spatial', e); }
}
function unrouteSpatial(tile) { if (!tile.spat) return; try { tile.spat.src.disconnect(); tile.spat.pan.disconnect(); } catch {} tile.spat = null; if (!tile.isSelf) tile.video.muted = false; }
function updatePan() {
  const g = grid(); if (!g || !S.spatial) return; const gr = g.getBoundingClientRect(); const remotes = [...tiles.values()].filter((x) => !x.isSelf);
  for (const tl of remotes) { if (!tl.spat) continue; const r = tl.el.getBoundingClientRect(); const p = remotes.length < 2 ? 0 : Math.max(-0.85, Math.min(0.85, ((r.left + r.width / 2 - gr.left) / gr.width) * 2 - 1)); tl.spat.pan.pan.setTargetAtTime(p, S.audioCtx.currentTime, 0.08); }
}
function applySpatial() { for (const tl of tiles.values()) S.spatial ? routeSpatial(tl) : unrouteSpatial(tl); updatePan(); }
function updateHost() { $('#mProtect').hidden = S.hostId !== S.id; }
function askPass(bad) {
  $('#passWrap').hidden = false; $('#passErr').hidden = !bad; $('#passErr').textContent = t('badPass'); $('#passInput').value = ''; setTimeout(() => $('#passInput').focus(), 50);
}
$('#passForm').onsubmit = (e) => { e.preventDefault(); S.pass = $('#passInput').value; sendJoin(); };
$('#passCancel').onclick = () => { $('#passWrap').hidden = true; leave(); };
const camInfo = () => { const c = S.rawVideo && !S.sharing ? S.rawVideo.getSettings() : null; return c?.height ? [c.width, c.height, Math.round(c.frameRate || 0)] : null; };
const myState = () => ({ mic: S.micOn && !!S.audioTrack, cam: !!currentVideoTrack(), sharing: S.sharing, hand: S.hand, rec: !!S.rec, camRes: camInfo(), out: S.myOut || null });
function broadcastState() { wsSend({ type: 'meta', name: S.name, state: myState() }); renderSelfState(); }
const currentVideoTrack = () => (S.sharing ? S.screenTrack : S.videoTrack);
function renderBadges(tl, st) { tl.el.querySelector('.badges').textContent = (st.hand ? '✋' : '') + (st.rec ? '⏺' : ''); tl.el.classList.toggle('hand', !!st.hand); }
function renderPeerState(p) {
  const tl = tiles.get(p.id); if (!tl) return;
  tl.el.querySelector('.mi').toggleAttribute('hidden', p.state.mic !== false); tl.el.classList.toggle('cam-off', p.state.cam === false); tl.el.classList.toggle('contain', !!p.state.sharing); renderBadges(tl, p.state);
  tl.el.classList.toggle('away', p.pc ? !pcUp(p.pc) && (!!p.away || pcLost(p.pc)) : !!p.away); // "reconnecting…": the server lost that person's socket, or our media connection to them broke. The tile stays.
  // Their camera is on but no picture comes: they paused it for lack of bandwidth and told us so (vp), or frames simply stopped while the sound goes on. Say so instead of showing a frozen frame.
  const rh = p.rxh, paused = p.state.cam !== false && !p.state.sharing && ((!!p.vp && !rh?.flow) || !!rh?.stalled); p.vpShown = paused;
  tl.el.classList.toggle('vpaused', paused); if (paused) tl.el.querySelector('.pausechip').textContent = t(p.vp ? 'vPaused' : 'vStalled');
}
function renderSelfState() { const me = tiles.get('self'); if (me) renderBadges(me, { hand: S.hand, rec: !!S.rec }); }

// ---------------- Peer connections (perfect negotiation) ----------------
// Hardware H.264 (VideoToolbox / NVENC / QuickSync / MediaCodec) keeps 1080p30 smooth with ~0% CPU; software VP9 makes the browser drop resolution under load.
const IS_LINUX_DESKTOP = /Linux/.test(UA) && !/Android/.test(UA);
// HEVC (H.265) is what FaceTime uses: ~30-40% better quality per bit. Browsers expose it only when the hardware encoder exists; otherwise negotiation falls back to H.264.
const codecOrder = () => (IS_LINUX_DESKTOP ? ['video/VP9', 'video/H264', 'video/VP8', 'video/AV1'] : ['video/H265', 'video/H264', 'video/VP9', 'video/VP8', 'video/AV1']);
function setCodecPrefs(tr) { // the order is what we want to RECEIVE, so the list has to come from the receiver's capabilities (an entry outside them makes Chrome throw and every preference is lost)
  let list; try { list = (RTCRtpReceiver.getCapabilities?.('video') || RTCRtpSender.getCapabilities('video'))?.codecs; } catch {} if (!list?.length || !tr.setCodecPreferences) return;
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
const START_K = 1000; // kbit/s the video estimate starts from (the browser's own default is 300). ONE value for the whole life of a connection: a different one in a later description (ICE restart) starts bandwidth estimation over
function sdpEdit(sdp, mic, video) { // mic(section, opusPayloadType) for the first audio line (the microphone; the second one is screen sound), video(section) for the video lines
  let seen = false;
  return sdp.split(/(?=^m=)/m).map((sec) => {
    if (/^m=audio/.test(sec) && !seen) { seen = true; const pt = (/^a=rtpmap:(\d+) opus\/48000/im.exec(sec) || [])[1]; return pt && mic ? mic(sec, pt) : sec; } // (the RED payload type is "red/48000": never matched here)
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
function tuneRemote(sdp, startK, red) { // what OUR encoders do. Voice is MONO (a mono headset mic often has signal only in the left channel; sent as stereo the voice plays from the left speaker only): stereo is for Studio sound.
  const st = S.studio ? 1 : 0;
  return sdpEdit(sdp, (sec, pt) => {
    sec = fmtpSet(sec, pt, { stereo: st, useinbandfec: 1, maxaveragebitrate: st ? 192000 : 96000 });
    const rp = (/^a=rtpmap:(\d+) red\/48000/im.exec(sec) || [])[1]; if (!rp) return sec; // RED is used when it stands before Opus in the list we receive: that order is ours to choose here
    return sec.replace(/^(m=audio \S+ \S+) ([^\r\n]*)/, (x, head, pts) => `${head} ${[...(red ? [rp, pt] : [pt, rp]), ...pts.split(' ').filter((y) => y && y !== pt && y !== rp)].join(' ')}`);
  }, startK ? (sec) => startBitrate(sec, startK) : null);
}
function tuneLocal(sdp, peer) { // peer = null: the publish offer to the SFU
  const st = S.studio ? 1 : 0; if (peer && peer.v >= 3) return sdpEdit(sdp, (sec, pt) => fmtpSet(sec, pt, { stereo: 1, 'sprop-stereo': st }));
  // An older client (and the SFU) reads its encoder settings from this text. We never ask an older client for stereo: it would turn THEIR mono microphone into a stereo stream.
  return sdpEdit(sdp, (sec, pt) => fmtpSet(sec, pt, { minptime: 10, useinbandfec: 1, usedtx: 0, stereo: peer ? 0 : st, 'sprop-stereo': peer ? 0 : st, maxaveragebitrate: !peer && st ? 192000 : 96000, maxplaybackrate: 48000, cbr: 0 }), peer ? (sec) => startBitrate(sec, peer.startK) : null);
}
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
        const r = await fetch('/api/ice', { cache: 'no-store', signal: timeoutSignal(4000) }); const j = r.ok ? await r.json() : null;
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
function newPc() { // some WebKit builds throw SyntaxError on any TURN URL with "?transport=": better a call without that one relay path than no call at all
  const mk = () => new RTCPeerConnection({ iceServers: S.ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 1 }); // one bundled transport: one pre-gathered set of candidates is enough
  try { return mk(); } catch (e) { console.warn('ice servers refused', e); S.noQuery = true; S.ice = plainUrls(S.ice); try { return mk(); } catch { S.ice = STUN_ONLY; return mk(); } }
}
async function setLocal(peer, desc) { // SDP tuning is a nicety: if the browser refuses our edited text, use the description exactly as the browser wrote it rather than lose the pair
  const pc = peer.pc, raw = desc.sdp; let sdp = raw; try { sdp = tuneLocal(raw, peer); } catch (e) { console.warn('tune', e); }
  try { await pc.setLocalDescription({ type: desc.type, sdp }); } catch (e) { if (sdp === raw) throw e; console.warn('tuned SDP refused, using the plain one', e); await pc.setLocalDescription({ type: desc.type, sdp: raw }); }
}
async function setRemote(peer, desc) { // the same care for the description we receive: tuned first, exactly as it came if the browser refuses our edit
  const pc = peer.pc, raw = desc.sdp; let sdp = raw; try { sdp = tuneRemote(raw, peer.startK, !S.studio); } catch (e) { console.warn('tune', e); }
  try { await pc.setRemoteDescription({ type: desc.type, sdp }); } catch (e) { if (sdp === raw) throw e; console.warn('tuned remote SDP refused, using it as it came', e); sdp = raw; await pc.setRemoteDescription({ type: desc.type, sdp }); }
  const mic = sdp.split(/(?=^m=)/m).find((x) => /^m=audio/.test(x)) || '', rp = (/^a=rtpmap:(\d+) red\/48000/im.exec(mic) || [])[1], was = !!peer.redSdp; peer.redSdp = !!rp && new RegExp(`^m=audio \\S+ \\S+ ${rp}\\b`).test(mic); // redundant audio comes first in what we applied: our voice goes out twice (see netPlan)
  if (was !== peer.redSdp) applyPeerQuality(peer); // ... so its bitrate follows at once (Studio on or off), also while no camera is on and the ladder is not looking
}
async function makeOffer(peer) { // the one place offers are made, one at a time (a second wish while one is under way is remembered in 'again')
  const pc = peer.pc; if (peer.makingOffer) { peer.again = true; return; }
  try { peer.makingOffer = true; micPrefs(peer); const offer = await pc.createOffer(); if (pc.signalingState !== 'stable') return; await setLocal(peer, offer); peer.offerAt = performance.now(); sendSignal(peer.id, { description: pc.localDescription }); }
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
function createPeer(id, name, gen = 0) {
  if (peers.has(id)) return peers.get(id);
  const pc = newPc();
  // gen: which incarnation of this pair's connection this is (see resetPeer). downAt: since when we have been waiting for it to connect (0 = it is up).
  const peer = { id, name, pc, gen, polite: S.id > id, makingOffer: false, ignoreOffer: false, pending: [], outbox: [], state: { mic: true, cam: true }, stream: new MediaStream(), restartTimer: null, stats: {}, audioCount: 0, v: 0, downAt: performance.now(), offerAt: 0, iceAt: S.iceAt };
  peers.set(id, peer); peer.startK = Math.round(Math.min(START_K, (capFor(peer) / 1000) * 0.75)); // never above what this preset may send at all (whatever codec gets negotiated)
  const tile = tiles.get(id) || makeTile(id, name, false); tile.video.srcObject = peer.stream;
  // Only one side (the impolite one) creates the m-lines and offers; the other attaches its senders to the transceivers the offer created.
  if (!peer.polite) attachSenders(peer, [pc.addTransceiver('audio', { direction: 'sendrecv' }), pc.addTransceiver('video', { direction: 'sendrecv' }), pc.addTransceiver('audio', { direction: 'sendrecv' })]);
  pc.ontrack = (e) => {
    if (e.track.kind === 'audio' && pc.getTransceivers().indexOf(e.transceiver) === 2) { // 2nd audio m-line = screen-share sound
      return shareSound(tile, e.track);
    }
    if (e.track.kind === 'video') peer.vRecv = e.receiver; takeTrack(peer, tile, e.track);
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
function attachSenders(peer, [at, vt, st]) {
  if (peer.attached) return; peer.attached = true; for (const tr of [at, vt, st]) tr.direction = 'sendrecv';
  peer.aTr = at; peer.aSender = at.sender; peer.vSender = vt.sender; peer.sSender = st.sender; setCodecPrefs(vt);
  if (S.audioTrack) at.sender.replaceTrack(S.audioTrack).catch(() => {});
  const vtr = currentVideoTrack(); if (vtr) vt.sender.replaceTrack(vtr).catch(() => {});
  if (S.shareAudio) st.sender.replaceTrack(S.shareAudio).catch(() => {});
  applyQuality();
}
function playTile(tile) {
  tile.video.play().catch(() => {
    if (tile._wait) return; tile._wait = true; toast(t('tapSound'), 5000);
    document.addEventListener('pointerdown', () => { tile._wait = false; tile.video.play().catch(() => {}); }, { once: true });
  });
}
function sendSignal(to, data) { // every signal names the generation of the connection it belongs to. While the socket is down only ICE candidates are kept (descriptions are re-sent from the connection itself, see heal)
  const p = peers.get(to); if (p?.pc) data.g = p.gen; if (wsSend({ type: 'signal', to, data })) return true;
  if (data.candidate && p?.outbox && p.outbox.push(data.candidate) > 40) p.outbox.shift(); return false;
}
function flushOutbox(p) { const q = p.outbox.splice(0); (function go() { if (peers.get(p.id) !== p) return; for (const c of q.splice(0, 20)) sendSignal(p.id, { candidate: c }); if (q.length) setTimeout(go, 200); })(); } // paced, the server meters signals
const sdpId = (sdp) => (/^o=.*$/m.exec(sdp || '') || [''])[0] + (/^a=ice-ufrag:.*$/m.exec(sdp || '') || [''])[0]; // names one createOffer(): a re-sent offer has the same session version and ICE credentials (its full text differs: candidates get added)
async function onSignal(from, data) {
  let peer = peers.get(from); if (!peer || !peer.pc || !data) return;
  if (Number.isInteger(data.g) && data.g >= 0) {
    if (data.g < peer.gen) return; // from a connection that has been replaced
    if (data.g > peer.gen) { peer = rebuildPeer(peer, data.g); peer.resets = (peer.resets || 0) + 1; peer.resetNext = performance.now() + 15000 * 2 ** Math.min(peer.resets, 2); } // the other side started over: follow, then use the signal
  }
  const { description, candidate } = data, pc = peer.pc;
  if (data.restart) { if (!peer.polite && performance.now() - (peer.rsAt || -1e9) > 3000) iceRestart(peer); return; } // the polite side asks us to restart ICE (unless we just did, for the same incident)
  if (data.renego) { if (!peer.polite) renegotiate(peer); return; } // ... or for a plain offer
  if (data.hint) return onHint(peer, data.hint);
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
        if (!peer.attached && description.type === 'offer') { const trs = pc.getTransceivers(); if (trs.length >= 3) attachSenders(peer, trs); }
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
function closePeer(id, keepTile) {
  const p = peers.get(id); if (!p) return; clearTimeout(p.restartTimer); clearTimeout(p.pullT); if (p.sfuMode) S.sfu?.dropOwner(id); try { p.pc?.close(); } catch {} peers.delete(id);
  if (!keepTile) removeTile(id); else { const tl = tiles.get(id); if (tl) { unrouteSpatial(tl); tl.stopLevel?.(); tl.stopLevel = null; tl.el.querySelectorAll('audio').forEach((a) => a.remove()); } }
  applyQuality();
}

// ---------------- Keeping connections alive ----------------
function iceRestart(p) { // the one door for ICE restarts: never into a dead socket (the offer would be lost), not too often (5, 10, then 20 s apart), and with today's TURN credentials
  const pc = p.pc, now = performance.now(); if (!pc || pc.signalingState === 'closed' || !pc.localDescription) return;
  if (S.ws?.readyState !== 1 || now < (p.rsNext || 0)) { p.needRestart = true; return; } // heal() does it as soon as it can
  p.needRestart = false; p.rsN = Math.min((p.rsN || 0) + 1, 3); p.rsAt = now; p.rsNext = now + 2500 * 2 ** p.rsN;
  // Only the impolite side makes offers; the polite side asks it to. If both offered at once the polite one would have to roll its own offer back,
  // and a rollback leaves its incoming video frozen for good in Chrome (reproduced in 158 with two bare RTCPeerConnections). A tab on the old protocol cannot be asked.
  if (p.polite && p.v >= 2) return sendSignal(p.id, { restart: 1 });
  freshIce().then(() => { if (peers.get(p.id) !== p) return; p.iceAt = S.iceAt; applyIce(pc); try { pc.restartIce(); } catch (e) { console.warn('restartIce', e); } });
}
// Last resort (DTLS broke, or ICE restarts got nowhere): a brand-new connection. Only the impolite side creates the m-lines, so one side alone must never rebuild:
// the generation number travels in every signal, and whoever sees a higher one throws its connection away too. The tile stays.
function rebuildPeer(old, gen) { const { id, name, resets, resetNext } = old, seat = seatOf(old); closePeer(id, true); const p = Object.assign(createPeer(id, name, gen), seat, { resets, resetNext }); renderPeerState(p); return p; }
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
    // An unanswered offer: lost in a socket gap, written into a dead socket, or sent while the other side was away. Say it again (the receiver answers a repeat without redoing anything).
    if (pending && (force || now - p.offerAt > 3500)) { if (force && now - p.offerAt > 3000) p.needRestart = true; p.offerAt = now; sendSignal(p.id, { description: pc.localDescription }); } // an offer from before the gap may hold candidates of a network that is gone: gather again afterwards
    if (p.outbox.length) flushOutbox(p);
    if (p.needRenego) renegotiate(p); offerAgain(p);
    if (p.away) continue; // their socket is gone: restarts and resets must wait for 'peer-back' (which brings us here again)
    if (net || p.needRestart || (!up && !pending && (force || (pcLost(pc) && now - p.downAt > 7000)))) iceRestart(p); // (a first connection that is still being tried is left alone: restarting would throw its progress away)
    if (!up && now - p.downAt > 15000) resetPeer(p);
    else if (!up && p.polite && p.gen && !pc.remoteDescription && now - p.downAt > 3500) sendSignal(p.id, { reset: 1 }); // we cannot offer ourselves: ask again in case the request to start over was lost
  }
}
// Media stopped arriving although nothing says the connection is down: ICE takes ~6 s to notice, and 'online' never fires on a Wi-Fi -> mobile handover.
// After 2 s of silence on a path that was busy, check signalling and restart ICE straight away.
async function rxTick() {
  if (S.rxBusy || S.sfuMode || $('#call').hidden) return; S.rxBusy = true;
  try {
    for (const p of [...peers.values()]) {
      const pc = p.pc; if (!pc || !(pcUp(pc) || pc.iceConnectionState === 'disconnected')) { p.rxRun = 0; continue; }
      let rx = 0, iv = null, pair = null; try { (await pc.getStats()).forEach((r) => { if (r.type === 'candidate-pair') { rx += r.bytesReceived || 0; if (r.nominated && r.state === 'succeeded') pair = r; } else if (r.type === 'inbound-rtp') { rx += r.packetsReceived || 0; if (r.kind === 'video') iv = r; } }); } catch { continue; }
      const now = performance.now(), alive = rx !== p.rx;
      if (alive) { p.rx = rx; p.rxAt = now; p.rxRun = (p.rxRun || 0) + 1; }
      else if (now - p.rxAt > 1700) { const busy = p.rxRun >= 5; p.rxRun = 0; if (busy) { iceRestart(p); wsProbe(); } } // an idle pair (nobody sends) only trickles: no verdict there
      if (peers.get(p.id) === p) { rxHealth(p, iv, pair, now, alive); sendHint(p, now); }
    }
  } finally { S.rxBusy = false; }
}

// ---------------- What only the receiving side knows ----------------
// Freezes, the real frame rate, and how big the picture is on this screen. Once a second (same tick, same stats) that is summed up per person, and a small 'hint' tells the sender through signalling:
// the picture size this screen can show (so nobody encodes 1080p for a 300 px tile) and whether the video stutters here. On a lossy link with a long round trip the video also waits longer for repairs.
const JBT = (() => { try { return 'jitterBufferTarget' in RTCRtpReceiver.prototype; } catch { return false; } })(); // Chrome 124+, Firefox 115+, Safari 27+
function rxHealth(p, iv, pair, now, alive) {
  const h = (p.rxh ||= { loss: 0, frz: [], lv: 0, q: 0, fps: 0, still: 0, lossy: 0, clean: 0, jb: null });
  if (!iv || document.visibilityState === 'hidden') { h.prev = null; h.lv = h.q = h.still = 0; h.frz.length = 0; return; } // a page in the background decodes when it pleases: its numbers say nothing, and neither does the first sample after it
  const pv = h.prev, c = (h.prev = { t: now, recv: iv.packetsReceived || 0, rtx: iv.retransmittedPacketsReceived || 0, lost: iv.packetsLost || 0, dec: iv.framesDecoded || 0, frz: iv.totalFreezesDuration || 0 });
  if (!pv || now - pv.t > 3000 || c.recv < pv.recv || c.dec < pv.dec) return;
  const dR = Math.max(0, c.recv - pv.recv - Math.max(0, c.rtx - pv.rtx)), dL = Math.max(0, c.lost - pv.lost), dF = c.dec - pv.dec, fps = (dF * 1000) / (now - pv.t); // (repair and padding packets are counted as received too: under loss they are half of all packets and would hide it)
  h.loss = dR + dL >= 5 ? h.loss * 0.7 + (dL / (dR + dL)) * 0.3 : h.loss * 0.85; // loss of this second, smoothed
  h.frz.push(Math.max(0, c.frz - pv.frz)); if (h.frz.length > 5) h.frz.shift(); const frz = h.frz.reduce((a, b) => a + b, 0); // seconds frozen within the last five
  const live = p.state.cam !== false && !p.state.sharing && c.dec > 0; // a picture is expected (a shared screen that does not change sends next to nothing, rightly)
  h.flow = dF > 0; h.still = live && !p.vp && alive && dF === 0 ? h.still + 1 : 0; h.stalled = h.still >= 5; // the connection lives, the sound goes on, the picture does not
  const fl = !live || p.vp ? 0 : fps < 6 ? 2 : fps < 10 ? 1 : 0, zl = frz >= 1.5 ? 2 : frz >= 0.4 ? 1 : 0, ll = h.loss >= 0.1 ? 1 : 0;
  h.lv = Math.max(fl, zl, ll); h.q = fl === h.lv && zl < fl && ll < fl ? 1 : 0; h.fps = Math.round(fps); // 0 fine, 1 stutters, 2 bad; q = only the frame rate says so
  // Lost packets are repaired by retransmission, which takes a round trip. With a long round trip the repair comes after the frame was due and the picture freezes every time (measured at 10 % loss, 300 ms:
  // 13 s frozen in 30 s; 1 s with a smaller picture AND a buffer of two round trips). So: only then, only for video (the voice has nothing to wait for), and back to the browser's own choice once the link is clean.
  const rtt = p.net?.rttNow || (pair?.currentRoundTripTime || 0) * 1000; if (rtt > 0) h.rtt = h.rtt ? h.rtt * 0.7 + rtt * 0.3 : rtt; // (measured on our own video's reports once a second where we send one; the connection check is only repeated every few seconds)
  if (JBT && p.vRecv && !h.jbOff && !window.__noLoss) {
    const set = (v) => { try { p.vRecv.jitterBufferTarget = v; h.jb = v; } catch (e) { h.jbOff = true; console.warn('jitterBufferTarget', e); } };
    if (h.loss >= 0.04 && (h.rtt || 0) >= 120) { h.clean = h.near = 0; h.lossy = Math.min(h.lossy + 1, 12); const tgt = Math.min(800, Math.round((2 * h.rtt + 100) / 50) * 50); if (h.lossy >= 10 && (h.jb == null || Math.abs(tgt - h.jb) >= 100)) set(tgt); } // about ten bad seconds: the burst of loss and delay when a link suddenly narrows is not this case (the ladder deals with that one)
    else { h.lossy = Math.max(0, h.lossy - 2); if (h.jb != null) { h.clean = h.loss < 0.015 ? h.clean + 1 : 0; h.near = (h.rtt || 0) < 80 ? (h.near || 0) + 1 : 0; if (h.clean >= 30 || h.near >= 10) set(null); } } // clean for half a minute, or the round trip is short again (then retransmission copes by itself)
  }
  if (p.vpShown !== (p.state.cam !== false && !p.state.sharing && ((!!p.vp && !h.flow) || h.stalled))) renderPeerState(p);
}
function wantShort(p) { // short side (px) of the picture this screen can really show for that person: tile size x pixel density, cropped or letterboxed as the tile does it
  const tl = tiles.get(p.id), v = tl?.video, w = tl?.el.clientWidth, h = tl?.el.clientHeight; if (!v?.videoWidth || !v.videoHeight || !w || !h) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), k = (tl.el.classList.contains('contain') ? Math.min : Math.max)(w / v.videoWidth, h / v.videoHeight);
  return Math.round(Math.min(v.videoWidth, v.videoHeight) * k * dpr * (dpr >= 1.5 ? 0.85 : 1)); // a dense screen hides a slight upscale
}
function sendHint(p, now) { // at most one small message per 2.5 s and peer; repeated while something is wrong (the sender forgets a report after 7 s), otherwise only on change
  if (!(p.v >= 3) || p.away || !pcUp(p.pc)) return; const h = p.rxh || {}, s = (p.tx ||= { at: -1e9, h: 0, up: 0, dn: 0, sh: 0, slv: 0, svp: 0 });
  const w = document.visibilityState === 'hidden' ? 0 : wantShort(p);
  if (w && !s.h) s.h = w; // the wanted size follows the tile at once when it grows (two looks in a row, so not in the middle of a layout animation), slowly and only for a real difference when it shrinks
  else if (w > s.h * 1.1) { s.dn = 0; if (++s.up >= 2) { s.h = w; s.up = 0; } }
  else if (w && w < s.h * 0.8) { s.up = 0; if (++s.dn >= 6) { s.h = w; s.dn = 0; } }
  else s.up = s.dn = 0;
  const vp = p.net?.paused ? 1 : 0, lv = h.lv || 0, due = now - s.at, changed = s.sh !== s.h || s.slv !== lv;
  if (!(s.svp !== vp || (changed && due >= 2500) || ((lv || vp) && due >= 3000) || due >= 20000) || (!s.h && !lv && !vp && !s.svp)) return;
  if (sendSignal(p.id, { hint: { h: s.h, lv, f: h.fps || 0, q: h.q || 0, vp } })) { s.at = now; s.sh = s.h; s.slv = lv; s.svp = vp; }
}
function onHint(p, m) { // from the other side: how big it shows our picture, whether it stutters there, and whether it has paused its own camera for lack of bandwidth
  if (!m || typeof m !== 'object') return; const num = (x, lo, hi) => (typeof x === 'number' && x >= lo && x <= hi ? x : 0), cap = p.hint?.cap, h = num(m.h, 1, 16384), vp = m.vp === 1 || m.vp === true;
  p.hint = { h, cap: h ? rungAbove(Math.max(h, 360)) : Infinity, lv: Math.round(num(m.lv, 0, 2)), f: num(m.f, 0, 1000), q: m.q === 1 || m.q === true, at: performance.now() }; // (never below 360p for a small tile: pinning it must not start from a postage stamp)
  if (vp !== !!p.vp) { p.vp = vp; renderPeerState(p); }
  if (p.hint.cap !== (cap || Infinity)) applyPeerQuality(p); // the ladder plans with the new top from its next tick on
}

// ---------------- Bitrate & quality ----------------
// The most a picture of a given size can usefully spend: kbit/s for the sizes in RUNGS (H.264, 30 fps, a computer, a 1:1 call, "Maximum"). More than that buys nothing visible and only makes
// the congestion controller overshoot on an average uplink. The ceiling follows the picture really sent (preset, group, the size the other side can show) and the codec that was negotiated.
const CEIL = [12000, 8000, 6000, 3000, 1800, 1000, 600, 350];
const QMUL = { ultra: 1.15, max: 1, balanced: 0.58, saver: 0.6 }; // Saver and 4K already change the picture size, this comes on top
const GROUP = [1, 0.75, 0.6, 0.5, 0.45]; // per connection, by number of other people: one uplink carries them all
const codecK = (c) => (/AV1/i.test(c) ? 0.58 : /H265|VP9/i.test(c) ? 0.75 : 1); // newer codecs need fewer bits for the same picture
function capFor(p) { // bit/s for one peer: the encoder's maxBitrate AND what its ladder plans with (one source of truth)
  const h = S.sharing ? trackShort(p) || 1080 : ladderFor(p).top;
  return interp(CEIL, h) * 1000 * codecK(p.codec || '') * (IS_MOBILE ? 0.65 : 1) * (QMUL[S.quality] || 1) * GROUP[Math.min(Math.max(peers.size, 1), 5) - 1] * (S.sharing ? 1.3 : 1);
}
function applyQuality() {
  if (S.sfuMode) return applySfuQuality();
  for (const p of peers.values()) applyPeerQuality(p);
}
const baseScale = (n) => (S.quality === 'saver' ? 2 : IS_MOBILE && n >= 2 ? 1.5 : S.quality === 'ultra' ? (n >= 4 ? 2 : n >= 3 ? 1.5 : 1) : n >= 5 || (S.quality === 'balanced' && n >= 3) ? 1.5 : 1); // (a phone in a 3-person call runs two encoders: 720p each)
function applyPeerQuality(p) { // one at a time per peer: overlapping getParameters/setParameters pairs throw and would leave stale settings behind
  return (p.qChain = (p.qChain || Promise.resolve()).then(async () => {
    try {
      if (!p.vSender || !peers.has(p.id)) return;
      try { p.red = !!p.redSdp || /red/i.test(p.aSender.getParameters().codecs?.[0]?.mimeType || ''); } catch {} // redundant audio is in use: the voice budget is per frame, and every frame goes out twice
      const plan = netPlan(p), vp = p.vSender.getParameters(); if (!vp.encodings?.length) vp.encodings = [{}];
      Object.assign(vp.encodings[0], { active: !plan.paused, maxBitrate: Math.round(capFor(p)), maxFramerate: S.sharing ? 30 : plan.fps, scaleResolutionDownBy: S.sharing ? 1 : Math.max(1, plan.scale), networkPriority: 'high' });
      // The picture size is OURS to choose (the ladder below). The browser's own 'balanced' mode fights it: it caps small pictures at 7-15 fps and stays 'limited' long after the link recovered (seen in test/badnet.mjs).
      // 'maintain-framerate' below the full picture was tried as well: its own down-scaling reports 'bandwidth' to the ladder, a climb then looks failed and recovery got stuck in one run of five (no gain in freezes).
      vp.degradationPreference = 'maintain-resolution'; await p.vSender.setParameters(vp);
      const ap = p.aSender.getParameters(); if (!ap.encodings?.length) ap.encodings = [{}];
      Object.assign(ap.encodings[0], { maxBitrate: S.studio ? 192000 : plan.audio, priority: 'high', networkPriority: 'high' }); await p.aSender.setParameters(ap);
      // An idle sender still RESERVES its maxBitrate in the browser's bitrate split: an unused 128 kbit/s screen-sound line took most of a weak link away from the camera (target fell to ~30 kbit/s). Switch it off until there is sound to send.
      const sp = p.sSender.getParameters(); if (!sp.encodings?.length) sp.encodings = [{}]; Object.assign(sp.encodings[0], { maxBitrate: 128000, active: !!S.shareAudio }); await p.sSender.setParameters(sp);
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
const needFor = (h, codec) => interp(/AV1/i.test(codec) ? NEED.av1 : /H265|VP9/i.test(codec) ? NEED.hevc : NEED.h264, h) * (S.sharp ? 0.7 : 1); // "sharpness first" holds on to pixels longer (and pays with frame rate, see rungFps)
const rungFps = (h, top) => (h >= top ? 30 : S.sharp ? (h >= 500 ? 20 : 15) : h >= 500 ? 30 : h >= 340 ? 24 : h >= 250 ? 20 : 15); // small pictures: fewer frames, more bits each
const rungAbove = (h) => { let r = Infinity; for (const x of RUNGS) if (x >= h) r = x; return r; }; // the smallest standard size that is not below h
const trackShort = (p) => { const s = p.vSender?.track?.getSettings?.() || {}; return Math.min(s.width || 0, s.height || 0) || 0; }; // the track really on the wire (camera or effects canvas)
const pcUp = (pc) => pc.connectionState === 'connected' || ['connected', 'completed'].includes(pc.iceConnectionState); // iceConnectionState alone can stay 'new' on the answering side
// The ladder of one peer: the full picture this preset sends (source / preset scale, and never more than the other side can show: hint.cap), then the standard sizes clearly below it.
function ladderFor(p) { const src = p.net?.src || trackShort(p) || 1080, top = Math.min(src / baseScale(peers.size), p.hint?.cap || Infinity); return { src, top, hs: [top, ...RUNGS.filter((h) => h <= top * 0.8)] }; }
// Voice bitrate by state of the link: fine, weak, very weak, video paused. With redundant audio every frame is sent twice, so the frame itself gets fewer bits (Opus speech is still clean there).
const VOICE = { plain: [96000, 48000, 32000, 24000], red: [64000, 32000, 24000, 20000] };
function netPlan(p) {
  const n = p.net, { src, top, hs } = ladderFor(p), h = n ? Math.min(n.h, n.cpuH, n.lossH, top) : top, low = h < top, paused = !!n?.paused;
  const voice = (p.red ? VOICE.red : VOICE.plain)[paused ? 3 : !low ? 0 : h <= 200 ? 2 : h <= 380 ? 1 : 0]; // on a weak link the voice gives a little room to the picture
  return { h, top, low, paused, scale: src / h, fps: rungFps(h, top), audio: S.quality === 'saver' ? Math.min(voice, p.red ? 32000 : 40000) : voice, hs };
}
const weakToast = (now) => { if (now - (S.weakAt || -1e9) > 120000) { S.weakAt = now; toast(t('netWeak'), 4500); } };
async function adaptTick() {
  if (S.netBusy || S.sfuMode || $('#call').hidden) return; S.netBusy = true;
  try {
    for (const p of [...peers.values()]) {
      if (!p.pc || !p.vSender?.track || S.sharing || !pcUp(p.pc)) { const n = p.net; if (n) { n.bad = n.good = n.soft = n.starve = 0; if (n.paused) { n.paused = false; applyPeerQuality(p); } } continue; } // (a screen share is never paused)
      let rep; try { rep = await p.pc.getStats(); } catch { continue; }
      let out, pair, msrc, rin; const codecs = {};
      rep.forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'video') out = r; else if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; else if (r.type === 'codec') codecs[r.id] = r.mimeType; else if (r.type === 'media-source' && r.kind === 'video') msrc = r; else if (r.type === 'remote-inbound-rtp' && r.kind === 'video') rin = r; });
      const now = performance.now(); if (!out && p.net?.paused && now - p.net.pausedAt > p.net.pauseHold) { p.net.paused = false; p.net.resumedAt = now; applyPeerQuality(p); } // a browser that reports nothing about a switched-off encoding must not leave the camera paused for good
      if (!out || !peers.has(p.id)) continue;
      const n = (p.net ||= { h: Infinity, cpuH: Infinity, lossH: Infinity, bad: 0, good: 0, soft: 0, cpu: 0, hold: 6, upAt: -1e9, downAt: -1e9, cpuAt: 0, t0: now, loss: 0, rtt: 0, lossN: 0, cleanN: 0, starve: 0, rxBad: 0 });
      n.src = Math.min(msrc?.width || 0, msrc?.height || 0) || trackShort(p) || n.src || 1080;
      const kbps = n.bytes != null && now > n.t ? ((out.bytesSent - n.bytes) * 8) / (now - n.t) : null; n.bytes = out.bytesSent; n.t = now;
      const codec = codecs[out.codecId] || p.codec || '', warm = now - n.t0 < 8000; p.codec = codec; // the first seconds of a call the estimate is still ramping up: no verdicts yet
      // ---- Loss mode. The bitrate estimate tolerates loss (it still allows ~1.7 Mbit/s at 10 %), and H.264/HEVC have no forward error correction: every lost packet stalls the picture for a round trip.
      // A smaller picture is fewer packets per frame, so more frames arrive whole. Only where repairs come late (long round trip): on a short one retransmission copes and the picture stays big.
      const fl = typeof rin?.fractionLost === 'number' ? Math.min(1, Math.max(0, rin.fractionLost)) : null, rtt = (rin?.roundTripTime || pair?.currentRoundTripTime || 0) * 1000;
      if (fl != null) n.loss = n.loss * 0.7 + fl * 0.3; if (rtt > 0) n.rtt = n.rtt ? n.rtt * 0.7 + rtt * 0.3 : rtt; n.rttNow = rtt;
      if (!warm && !window.__noLoss && n.loss >= 0.05 && n.rtt >= 120) { n.cleanN = 0; const cap = n.loss >= 0.08 && n.rtt >= 200 ? 360 : 540; if (++n.lossN >= 4 && cap < n.lossH) { if (cap < netPlan(p).h) weakToast(now); n.lossH = cap; } }
      else if (n.loss < 0.02) { n.lossN = 0; if (n.lossH < Infinity && ++n.cleanN >= 10) { n.h = Math.min(n.h, n.lossH); n.lossH = Infinity; n.good = 0; } } // clean again: the ordinary ladder takes over from this size and climbs as the estimate allows
      const plan = netPlan(p), hs = plan.hs, last = hs.length - 1, idx = (h) => { const i = hs.findIndex((x) => x <= h); return i < 0 ? last : i; };
      const floor = idx(Math.min(n.cpuH, n.lossH)), cur = Math.max(idx(n.h), floor), capK = capFor(p) / 1000; let next = cur;
      const why = out.qualityLimitationReason || 'none', fps = out.framesPerSecond ?? null, refFps = Math.min(msrc?.framesPerSecond || p.vSender.track.getSettings?.().frameRate || 30, plan.fps); // what the camera (or effects canvas) really delivers, not what was asked for
      // What the encoder may spend on video. Shrinking trusts the encoder target; climbing also trusts the transport estimate (hardware encoders cap their target by the CURRENT size, so the target alone could never show room for the next one).
      const avail = pair?.availableOutgoingBitrate > 0 ? Math.max(0, pair.availableOutgoingBitrate / 1000 - plan.audio * (p.red ? 2 : 1) / 800) * 0.9 : null; // minus the voice with its packet overhead
      const est = out.targetBitrate > 0 ? out.targetBitrate / 1000 : avail != null ? avail : why === 'bandwidth' && kbps != null ? kbps : null;
      const estUp = est == null ? null : Math.min(capK, Math.max(est, avail ?? 0));
      // What the other side says it sees (see rxHealth). A report older than a few seconds says nothing; few frames over there that are simply all we send (a camera in the dark) are no fault of the link.
      const hint = p.hint && now - p.hint.at < 7000 ? p.hint : null, rx = !hint || (hint.q && fps != null && hint.f >= fps * 0.7) ? 0 : hint.lv;
      if (hint && hint.at !== n.rxSeen) { n.rxSeen = hint.at; n.rxBad = rx === 2 ? n.rxBad + 1 : 0; }
      if (rx) n.good = 0; // no climbing while the viewer sees stutter
      // a size fits when the budget covers its need, or (for presets whose own ceiling is below that) when the budget has reached the ceiling
      const fit = (budget, margin) => { for (let i = floor; i < last; i++) if (Math.min(needFor(hs[i], codec) * margin, capK * 0.9) <= budget) return i; return last; };
      const starving = why === 'bandwidth' || (fps != null && fps < refFps * 0.6);
      if (n.paused) { // only the voice is on the wire, so the estimate cannot grow by itself: besides a clearly healthy estimate, simply try again after 20 s (40, then 60 s when a try fails; switching the camera off and on tries at once)
        n.okN = avail != null && avail >= 250 ? (n.okN || 0) + 1 : 0; n.bad = n.good = n.soft = 0;
        if (n.okN >= 8 || now - n.pausedAt > n.pauseHold) { n.paused = false; n.resumedAt = now; n.starve = 0; n.est = null; }
      }
      else if (warm) { n.est = est; n.bad = n.good = n.soft = 0; }
      else if (est != null) {
        const budget = Math.max(est, n.est ?? est); n.est = est; // two samples in a row must agree before we shrink the picture
        const down = fit(budget, 1), up = fit(estUp, 1.15);
        // The transport estimate cannot grow past ~1.5x of what is really sent. So when the encoder is satisfied (uses clearly less than it may) the numbers say nothing about the link:
        // the picture is as good as this size gets, and the only way to learn whether a bigger one fits is to try it (a failed try doubles the wait before the next one).
        const idle = kbps != null && kbps < est * 0.7;
        if (down > cur && starving) { n.good = n.soft = 0; if (++n.bad >= 2) next = down; } // frames are being dropped: act now
        else if (!idle && fit(budget, 0.6) > cur) { n.bad = n.good = 0; if (++n.soft >= 5) next = down; } // still fluid, but the encoder spends all it may and that is far too little for this size (blocky): act after a few seconds
        else if (up < cur || (idle && !starving && cur > floor)) { n.bad = n.soft = 0; if (++n.good >= (n.loss < 0.01 ? 4 : 6) && now - n.downAt >= n.hold * 1000) next = up >= cur ? cur - 1 : estUp >= needFor(hs[up], codec) * 2 ? up : Math.max(up, cur - 2); } // proven headroom: straight back or two steps; a try: one step.
        // 'hold' = seconds to wait after a try that failed: a climb that holds is no reason to wait longer for the next one, and on a link without loss the next look comes sooner (back to the full picture in ~20 s instead of a minute)
        else { n.bad = n.good = n.soft = 0; }
        // Below the smallest picture there is only "no picture". When even that one gets next to nothing, a few broken frames a second help nobody and take bits from the voice:
        // pause the camera (the other side is told and shows it), keep the sound, come back by ourselves.
        if (est < 70 && cur === last && next === cur && now - (n.resumedAt || -1e9) > 3000) { if (++n.starve >= 5) { n.paused = true; n.pauseHold = now - (n.resumedAt || -1e9) < 20000 ? Math.min((n.pauseHold || 20000) + 20000, 60000) : 20000; n.pausedAt = now; n.okN = n.starve = 0; if (now - (S.pauseAt || -1e9) > 60000) { S.pauseAt = now; toast(t('netPause'), 5000); } } } else n.starve = 0;
      } else if (cur > floor && why === 'none') { n.bad = n.soft = 0; if (++n.good >= 10 && now - n.downAt >= n.hold * 1000) next = cur - 1; } // no estimate in this browser: probe upwards one step at a time
      else { n.bad = n.good = n.soft = 0; }
      // The viewer reports a bad picture twice in a row although our numbers look fine (frames arrive too late, or their device cannot decode this size): one size smaller, then look again. Not below 360p: nothing left to win there.
      if (!warm && !n.paused && n.rxBad >= 2 && next === cur && cur < last && hs[cur + 1] >= 350 && now - (n.rxAt || -1e9) > 10000) { next = cur + 1; n.rxAt = now; n.rxBad = 0; }
      // the processor cannot encode this size at full frame rate: one rung smaller, and try again in a couple of minutes
      let byCpu = false;
      if (!warm && why === 'cpu' && fps != null && fps < refFps * 0.6) n.cpu++; else n.cpu = Math.max(0, n.cpu - 1);
      if (n.cpu >= 8 && cur < last - 1) { n.cpuH = hs[cur + 1]; n.cpuAt = now; n.cpu = 0; if (cur + 1 > next) { next = cur + 1; byCpu = true; } }
      else if (n.cpuH < Infinity && now - n.cpuAt > 120000) { const i = idx(n.cpuH); n.cpuH = i <= 1 ? Infinity : hs[i - 1]; n.cpuAt = now; }
      if (next !== cur) {
        if (next > cur) { if (now - n.upAt < 25000) n.hold = Math.min(n.hold * 2, 96); n.downAt = now; } else n.upAt = now; // came straight back down after climbing: wait longer before the next climb
        n.h = next === 0 ? Infinity : hs[next]; n.bad = n.good = n.soft = 0; n.est = null;
        if (next > cur && !byCpu) weakToast(now);
      } else if (n.hold > 6 && (cur === floor || (n.upAt > n.downAt && now - n.upAt > 30000))) n.hold = 6; // a climb that held (or the full picture): back to the normal pace
      const pl = netPlan(p), key = [Math.round(pl.h), pl.fps, pl.audio, pl.paused ? 1 : 0, Math.round(capK)].join('/'); if (key !== n.key) { n.key = key; applyPeerQuality(p); } // also follows a changed source (camera switch, effects, someone joining), codec or tile size over there
    }
  } finally { S.netBusy = false; }
}

// ---------------- Call lifecycle ----------------
async function joinCall() {
  ensureAudioCtx(); S.leaving = false; S.beatAt = 0; S.sfuMode = false; sfuDown(); S.sfuBad = S.sfuTry = 0; S.pin = null; S.hand = false; S.view = 'grid'; S.unread = 0; $('#chatLog').innerHTML = ''; show('call'); S.startedAt = Date.now(); wakeUI(); armMuteWatch();
  const me = makeTile('self', S.name, true);
  me.video.srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null; me.video.play().catch(() => {}); me.el.classList.toggle('cam-off', !S.videoTrack);
  if (S.audioTrack) me.stopLevel = makeLevel(new MediaStream([S.audioTrack]), (l) => { me.el.classList.toggle('speaking', S.micOn && l > 0.03); if (S.micOn && l > 0.04) me.lastLoud = performance.now(); });
  me.el.querySelector('.mi').toggleAttribute('hidden', S.micOn && !!S.audioTrack);
  if (!S.videoTrack) toast(t('noCam'), 3500);
  updateControls(); layout();
  $('#bShare').hidden = IS_MOBILE || !navigator.mediaDevices?.getDisplayMedia; $('#mFlip').hidden = !IS_MOBILE; $('#mRec').hidden = !window.MediaRecorder;
  // The TURN credentials request (started in the lobby) must never hold up the call. The socket opens in parallel; the first 'joined' waits for the credentials at most 1.5 s,
  // after that the call starts with STUN only and live connections get the relay when it arrives (upgradeIce).
  const got = !S.iceAt || iceStale() ? fetchIce() : null;
  if (got) { const gate = (S.iceGate = Promise.race([got, sleep(1500)]).then(() => { if (S.iceGate === gate) S.iceGate = null; if (!S.ice.length) S.ice = STUN_ONLY; })); got.then((ok) => ok && !S.leaving && upgradeIce()); }
  connectWS(); requestWakeLock();
  S.timer = setInterval(() => { const s = Math.floor((Date.now() - S.startedAt) / 1000); const mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0'); $('#timer').textContent = s >= 3600 ? `${Math.floor(s / 3600)}:${mm}:${ss}` : `${mm}:${ss}`; }, 1000);
  S.statsTimer = setInterval(pollStats, 2000); S.netTimer = setInterval(() => { adaptTick(); rxTick(); }, 1000); // same tick: the browser answers both getStats() calls from one snapshot
}
async function requestWakeLock() { try { S.wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('#call').hidden) { requestWakeLock(); wsProbe(); sfuCheck(); adaptLayers(true); } // back from the background: timers were frozen, the socket may be long dead
  if ($('#call').hidden || S.sharing || !Fx.running()) return; // canvas pipeline pauses in background tabs: send the raw camera meanwhile
  const tr = document.visibilityState === 'hidden' ? S.rawVideo : S.videoTrack; sendVideo(tr);
});
function leave() {
  S.leaving = true; S.seat = false; S.iceGate = null; clearTimeout(S.wsTimer); clearTimeout(S.wsOpenT); clearTimeout(S.wsLostT); S.wsLost = false; S.wsTries = 0; // no pending retry may bring us back into the room after this
  clearInterval(S.timer); clearInterval(S.statsTimer); clearInterval(S.netTimer); if (S.rec) stopRec(); closePops();
  stopCaps(); $('#knocks').innerHTML = ''; $('#waitWrap').hidden = true;
  sayBye(); dropWS(); sfuDown(); S.sfuMode = false; for (const id of [...peers.keys()]) closePeer(id); removeTile('self');
  stopVideo(); stopAudio(); S.screenTrack?.stop(); S.shareAudio?.stop(); S.screenTrack = S.shareAudio = null; S.sharing = false;
  S.wakeLock?.release?.().catch(() => {}); S.micOn = S.camOn = true; S.pass = ''; S.roomInfo = {}; S.hostId = null;
  ['sheet', 'fxWrap', 'protectWrap', 'passWrap'].forEach((i) => ($('#' + i).hidden = true)); $('#chat').hidden = true; $('#stats').hidden = true;
  history.pushState({}, '', '/'); S.room = null; startHome();
}
function sayBye(always) { try { const sent = wsSend({ type: 'bye' }); if ((always || !sent) && S.token) navigator.sendBeacon?.('/api/bye', S.token); } catch {} } // no socket right now (or the page is going away): give the seat up over HTTP, or the others would see us "reconnecting" for 30 s
function updateControls() {
  const mic = $('#bMic'), cam = $('#bCam');
  setBtn(mic, S.micOn && !!S.audioTrack, 'i-mic', 'i-mic-off'); const camOn = !!currentVideoTrack() || !!S.videoTrack; setBtn(cam, camOn, 'i-cam', 'i-cam-off');
  $('#bShare').classList.toggle('active', S.sharing); $('#bShare').setAttribute('aria-pressed', String(S.sharing)); $('#bFx').classList.toggle('active', Fx.isActive()); $('#bReact').classList.toggle('active', S.hand);
  $('#mViewT').textContent = S.view === 'grid' ? t('viewSpeaker') : t('viewGrid'); $('#mRecT').textContent = S.rec ? t('recStop') : t('rec'); $('#mRec').classList.toggle('on', !!S.rec);
  $('.topbar .chip').classList.toggle('rec', !!S.rec); $('#mCapsT').textContent = S.caps ? t('capsOff') : t('capsOn'); $('#mCaps').classList.toggle('on', !!S.caps);
  const micOff = !(S.micOn && S.audioTrack), camOff = !camOn, mc = $('#muteChip'); mc.hidden = !(micOff || camOff); mc.textContent = micOff && camOff ? t('bothOff') : micOff ? t('micOffChip') : t('camOffChip');
}
async function setOutgoingVideo(track) {
  await sendVideo(track);
  const me = tiles.get('self'); if (me) { me.video.srcObject = track ? new MediaStream([track]) : null; me.el.classList.toggle('cam-off', !track); me.el.classList.toggle('sharing', S.sharing); me.video.play().catch(() => {}); }
  broadcastState(); updateControls(); applyQuality();
}
$('#bMic').onclick = async () => {
  if (!S.audioTrack) { await swapAudio(); S.micOn = true; if (S.audioTrack) S.audioTrack.enabled = true; } else { S.micOn = !S.micOn; S.audioTrack.enabled = S.micOn; }
  tiles.get('self')?.el.querySelector('.mi').toggleAttribute('hidden', S.micOn && !!S.audioTrack); broadcastState(); updateControls();
};
$('#bCam').onclick = async () => {
  if (S.sharing) await stopShare(true);
  if (S.videoTrack) { stopVideo(); await setOutgoingVideo(null); }
  else { if (!(await startVideo())) return toast(t('noCam')); await setOutgoingVideo(S.videoTrack); }
};
async function flipCamera() { S.facing = S.facing === 'user' ? 'environment' : 'user'; if (!(await startVideo())) return; const me = tiles.get('self'); me?.el.classList.toggle('self', S.facing === 'user'); await setOutgoingVideo(S.videoTrack); }
async function startShare() {
  try {
    const ds = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 }, cursor: 'always' }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'include' });
    S.screenTrack = ds.getVideoTracks()[0]; S.screenTrack.contentHint = 'detail'; S.sharing = true; S.screenTrack.onended = () => stopShare();
    S.shareAudio = ds.getAudioTracks()[0] || null; if (S.shareAudio) sendShare(S.shareAudio);
    await setOutgoingVideo(S.screenTrack); toast(t('shareOn'));
  } catch { /* cancelled */ }
}
async function stopShare(skipRestore) {
  if (!S.sharing) return; S.sharing = false; S.screenTrack?.stop(); S.screenTrack = null; S.shareAudio?.stop(); S.shareAudio = null;
  sendShare(null);
  await setOutgoingVideo(skipRestore ? null : S.videoTrack);
}
$('#bShare').onclick = () => (S.sharing ? stopShare() : startShare());
let leaveArmed = null;
$('#bLeave').onclick = () => { // accidental-hang-up guard: with other people in the call the first tap only arms the button
  if (!peers.size || leaveArmed) { clearTimeout(leaveArmed); leaveArmed = null; return leave(); }
  const b = $('#bLeave'), lbl = b.querySelector('.lbl'); lbl.textContent = t('leaveConfirm'); b.classList.add('armed'); toast(t('leaveConfirm'), 2800);
  leaveArmed = setTimeout(() => { leaveArmed = null; lbl.textContent = t('leaveBtn'); b.classList.remove('armed'); }, 3000);
};
async function copyLink() {
  const url = roomLink(S.room);
  try { if (IS_MOBILE && navigator.share) { await navigator.share({ url, title: 'Glass' }); toast(t('copied')); return; } await navigator.clipboard.writeText(url); toast(t('copied')); }
  catch { try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { prompt('Link', url); } }
}
$('#copyLink').onclick = copyLink; $('#waitCopy').onclick = copyLink;

// ---------------- popovers: reactions & more ----------------
const REACTIONS = ['❤️', '😂', '👏', '🔥', '🎉', '👍', '😮'];
$('#reactPop .emoji-row').innerHTML = REACTIONS.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('');
function closePops() { $('#reactPop').hidden = true; $('#morePop').hidden = true; $('#bMore').setAttribute('aria-expanded', 'false'); }
function anchorPop(el) { const b = $('#bMore').getBoundingClientRect(), c = $('#call').getBoundingClientRect(), half = (el.offsetWidth || 300) / 2; el.style.setProperty('--pop-x', Math.max(half + 12, Math.min(c.width - half - 12, b.left + b.width / 2 - c.left)) + 'px'); }
function togglePop(id) { const el = $('#' + id); const was = !el.hidden; closePops(); el.hidden = was; if (!was) anchorPop(el); if (id === 'morePop') $('#bMore').setAttribute('aria-expanded', String(!was)); }
// ---- calm UI: controls and bars fade out after a few idle seconds so the picture is all you see; any movement/tap/key brings them back
let idleTimer = null;
const uiPinned = () => window.__noIdle || !S.autoHide || !$('#morePop').hidden || !$('#reactPop').hidden || !$('#chat').hidden || !$('#sheet').hidden || !$('#fxWrap').hidden || !$('#protectWrap').hidden || !$('#passWrap').hidden || tiles.size < 2 || (!!document.activeElement?.closest?.('.controls, .pop, .chat, .sheet-wrap, .topbar') && document.activeElement.matches(':focus-visible')); // mouse clicks leave focus on a button: only keyboard focus keeps the UI open
function hideUiNow() { if ($('#call').hidden) return; S.focusMode = true; clearTimeout(idleTimer); $('#call').classList.add('idle'); closePops(); if (!S.hintHide) { S.hintHide = true; toast(t('showUiHint'), 3800); } }
function wakeUI(e) { const c = $('#call'); if (!c || c.hidden) return; if (S.focusMode) { if (e && e.type === 'pointermove') return; S.focusMode = false; } c.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(() => (uiPinned() ? wakeUI() : c.classList.add('idle')), 4200); }
let idleAtDown = false;
document.addEventListener('pointerdown', () => { idleAtDown = !$('#call').hidden && $('#call').classList.contains('idle'); }, true);
document.addEventListener('click', (e) => { if (idleAtDown) { idleAtDown = false; e.stopPropagation(); e.preventDefault(); } }, true); // the tap that wakes the UI must not also pin a tile or press a button
['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, wakeUI, { passive: true }));
addEventListener('keydown', (e) => { // layout-independent shortcuts: M = mic, V = camera
  if ($('#call').hidden || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
  if (e.code === 'KeyH') { e.preventDefault(); S.focusMode ? wakeUI() : hideUiNow(); } else if (e.code === 'KeyM') { e.preventDefault(); $('#bMic').click(); } else if (e.code === 'KeyV') { e.preventDefault(); $('#bCam').click(); }
});
$('#mFx').onclick = () => { closePops(); openFx(); };
$('#mReact').onclick = (e) => { e.stopPropagation(); closePops(); $('#handBtn span:last-child').textContent = S.hand ? t('handDown') : t('hand'); $('#reactPop').hidden = false; anchorPop($('#reactPop')); };
$('#mChat').onclick = () => { closePops(); toggleChat(); };
$('#bReact').onclick = (e) => { e.stopPropagation(); $('#handBtn span:last-child').textContent = S.hand ? t('handDown') : t('hand'); togglePop('reactPop'); };
$('#bMore').onclick = (e) => { e.stopPropagation(); updateControls(); togglePop('morePop'); };
document.addEventListener('click', (e) => { if (!e.target.closest('.pop')) closePops(); });
$('#reactPop .emoji-row').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; wsSend({ type: 'react', emoji: b.dataset.e }); closePops(); };
$('#handBtn').onclick = () => { S.hand = !S.hand; broadcastState(); updateControls(); closePops(); };
function floatEmoji(fromId, emojiChar) {
  const tl = tiles.get(fromId === S.id ? 'self' : fromId); const layer = $('#reactLayer'); const lr = layer.getBoundingClientRect(); const r = tl?.el.getBoundingClientRect() || lr;
  const el = document.createElement('div'); el.className = 'float-emoji'; el.textContent = emojiChar;
  if (tl && !tl.isSelf) { const nm = document.createElement('small'); nm.textContent = tl.name; el.appendChild(nm); }
  el.style.left = Math.min(lr.width - 60, Math.max(10, r.left - lr.left + 20 + Math.random() * Math.max(30, r.width - 100))) + 'px'; el.style.top = Math.max(80, r.bottom - lr.top - 100) + 'px';
  layer.appendChild(el); setTimeout(() => el.remove(), 2700);
}
$('#bFx').onclick = () => { closePops(); openFx(); };
$('#mFlip').onclick = () => { closePops(); flipCamera(); };
$('#mView').onclick = () => { S.view = S.view === 'grid' ? 'speaker' : 'grid'; S.pin = null; closePops(); updateControls(); layout(); };
$('#mStats').onclick = () => { closePops(); $('#stats').hidden = !$('#stats').hidden; pollStats(); };
$('#mRec').onclick = () => { closePops(); S.rec ? stopRec() : startRec(); };
$('#mSettings').onclick = () => { closePops(); openSheet(); };
$('#mProtect').onclick = () => { closePops(); openProtect(); };

// ---------------- chat ----------------
function addChat(m) {
  const mine = m.from === S.id; const log = $('#chatLog'); const el = document.createElement('div'); el.className = 'msg' + (mine ? ' me' : '');
  const b = document.createElement('b'); b.textContent = m.name; const tx = document.createElement('span'); tx.textContent = m.text; el.append(b, tx);
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80; log.appendChild(el); if (atBottom || mine) log.scrollTop = log.scrollHeight;
  if ($('#chat').hidden && !mine) { S.unread++; $('#chatBadge').hidden = false; $('#chatBadge').textContent = S.unread; $('#moreBadge').hidden = false; toast(`${m.name}: ${m.text.slice(0, 60)}`, 3000); }
}
function toggleChat() { const open = $('#chat').hidden; $('#chat').hidden = !open; closePops(); if (open) { S.unread = 0; $('#chatBadge').hidden = true; setTimeout(() => { $('#chatLog').scrollTop = 1e9; if (!IS_MOBILE) $('#chatInput').focus(); }, 30); $('#moreBadge').hidden = true; } }
$('#bChat').onclick = toggleChat;
$('#chatClose').onclick = () => ($('#chat').hidden = true);
$('#chatForm').onsubmit = (e) => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (!v) return; wsSend({ type: 'chat', text: v }); $('#chatInput').value = ''; };

// ---------------- recording (local file; others are notified) ----------------
function startRec() {
  const ctx = ensureAudioCtx(); const dest = ctx.createMediaStreamDestination(); const nodes = new Map();
  const addAudio = (tr) => { if (!tr || nodes.has(tr.id)) return; try { const n = ctx.createMediaStreamSource(new MediaStream([tr])); n.connect(dest); nodes.set(tr.id, n); } catch {} };
  if (S.audioTrack) addAudio(S.audioTrack); for (const p of peers.values()) p.stream.getAudioTracks().forEach(addAudio);
  const W = 1280, H = 720; const cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H; const x = cvs.getContext('2d');
  const cell = (tl, dx, dy, dw, dh, contain) => {
    x.save(); x.beginPath(); x.roundRect(dx, dy, dw, dh, 18); x.clip(); x.fillStyle = '#10142b'; x.fillRect(dx, dy, dw, dh);
    const v = tl.video, ok = v.videoWidth && !tl.el.classList.contains('cam-off') && !tl.el.classList.contains('vpaused');
    if (ok) { const s = (contain ? Math.min : Math.max)(dw / v.videoWidth, dh / v.videoHeight); const vw = v.videoWidth * s, vh = v.videoHeight * s; if (tl.isSelf && !S.sharing) { x.translate(dx + dw, 0); x.scale(-1, 1); x.drawImage(v, dw / 2 - vw / 2 + 0, dy + (dh - vh) / 2, vw, vh); } else x.drawImage(v, dx + (dw - vw) / 2, dy + (dh - vh) / 2, vw, vh); }
    else { x.fillStyle = '#4c6ef5'; x.beginPath(); x.arc(dx + dw / 2, dy + dh / 2, Math.min(dw, dh) * .16, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `600 ${Math.min(dw, dh) * .14}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(tl.name), dx + dw / 2, dy + dh / 2); }
    x.restore(); x.fillStyle = 'rgba(0,0,0,.55)'; x.font = '600 18px sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const label = tl.name; const tw = x.measureText(label).width + 20; x.beginPath(); x.roundRect(dx + 10, dy + dh - 38, tw, 28, 14); x.fill(); x.fillStyle = '#fff'; x.fillText(label, dx + 20, dy + dh - 18);
  };
  const draw = () => {
    x.fillStyle = '#0b0d1a'; x.fillRect(0, 0, W, H); const all = [...tiles.values()]; if (!all.length) return;
    const sharer = all.find((tl) => (tl.isSelf ? S.sharing : peers.get(tl.id)?.state.sharing)); const g = 8;
    if (sharer) { const others = all.filter((a) => a !== sharer); const sw = others.length ? W * .78 : W; cell(sharer, g, g, sw - 2 * g, H - 2 * g, true); others.forEach((o, i) => { const h = (H - g) / others.length - g; cell(o, sw, g + i * (h + g), W - sw - g, h); }); return; }
    const n = all.length; let best = 1, bA = 0; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c); const a = Math.min((W - g) / c, ((H - g) / r) * 1.78); if (a > bA) { bA = a; best = c; } }
    const cols = best, rows = Math.ceil(n / cols), cw = (W - g * (cols + 1)) / cols, ch = (H - g * (rows + 1)) / rows;
    all.forEach((tl, i) => cell(tl, g + (i % cols) * (cw + g), g + Math.floor(i / cols) * (ch + g), cw, ch));
  };
  const mimes = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; const mime = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const stream = new MediaStream([...cvs.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 }); const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `glass-${S.room}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${rec.mimeType.includes('mp4') ? 'mp4' : 'webm'}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); toast(t('recSaved')); };
  const timer = setInterval(draw, 1000 / 30); rec.start(1000);
  S.rec = { rec, timer, nodes, addAudio }; broadcastState(); updateControls();
}
function stopRec() { const r = S.rec; if (!r) return; S.rec = null; clearInterval(r.timer); try { r.rec.stop(); } catch {} r.nodes.forEach((n) => { try { n.disconnect(); } catch {} }); broadcastState(); updateControls(); }

// ---------------- settings sheet ----------------
function openSheet() {
  $('#sheet').hidden = false;
  buildDeviceSelects($('#sheetDevices'), async (k) => {
    if (k === 'mic') await swapAudio();
    else if (k === 'cam' && S.videoTrack && !S.sharing) { await startVideo(); await setOutgoingVideo(S.videoTrack); }
    else if (k === 'spk') for (const tl of tiles.values()) tl.video.setSinkId?.(S.devices.spk).catch(() => {});
  });
  renderQuality(); renderSwitches();
}
function renderQuality() { document.querySelectorAll('#qualitySeg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.q === S.quality))); $('#qualityHint').textContent = t({ ultra: 'qHintUltra', max: 'qHintMax', balanced: 'qHintBal', saver: 'qHintSave' }[S.quality]); }
function renderSwitches() { for (const [id, on] of [['studioBtn', S.studio], ['denoiseBtn', S.denoise && !S.studio], ['sharpBtn', S.sharp], ['autoHideBtn', S.autoHide], ['spatialBtn', S.spatial]]) { const b = $('#' + id); b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); } }
async function applyCameraRes() { const tr = S.rawVideo; if (!tr || S.sharing) return; const v = videoConstraints(); try { await tr.applyConstraints({ width: v.width, height: v.height, frameRate: v.frameRate }); } catch {} }
document.querySelectorAll('#qualitySeg button').forEach((b) => (b.onclick = () => { S.quality = b.dataset.q; localStorage.setItem('gc-quality', S.quality); renderQuality(); applyCameraRes(); applyQuality(); }));
$('#sharpBtn').onclick = () => { S.sharp = !S.sharp; localStorage.setItem('gc-sharp', S.sharp ? '1' : '0'); for (const tr of [S.rawVideo, S.videoTrack]) if (tr && !S.sharing) tr.contentHint = S.sharp ? 'detail' : 'motion'; renderSwitches(); applyQuality(); };
$('#spatialBtn').onclick = () => { if (!window.StereoPannerNode) return toast(t('capNo')); S.spatial = !S.spatial; localStorage.setItem('gc-spatial', S.spatial ? '1' : '0'); renderSwitches(); applySpatial(); };
$('#autoHideBtn').onclick = () => { S.autoHide = !S.autoHide; localStorage.setItem('gc-autohide', S.autoHide ? '1' : '0'); renderSwitches(); wakeUI(); };
$('#hideUi').onclick = hideUiNow; $('#hideUi').setAttribute('aria-label', t('hideUi'));
$('#studioBtn').onclick = async () => { S.studio = !S.studio; localStorage.setItem('gc-studio', S.studio ? '1' : '0'); renderSwitches(); await swapAudio(); for (const p of [...peers.values()]) renegotiate(p); };
$('#denoiseBtn').onclick = async () => { const was = S.studio; if (S.studio) { S.studio = false; localStorage.setItem('gc-studio', '0'); S.denoise = true; } else S.denoise = !S.denoise; localStorage.setItem('gc-denoise2', S.denoise ? '1' : '0'); renderSwitches(); await swapAudio(); if (was) for (const p of [...peers.values()]) renegotiate(p); };
const closeSheets = () => ['sheet', 'fxWrap', 'protectWrap'].forEach((i) => ($('#' + i).hidden = true));
$('#sheetClose').onclick = closeSheets; $('#fxClose').onclick = closeSheets; $('#protectClose').onclick = closeSheets;
document.querySelectorAll('.sheet-wrap .sheet-back').forEach((b) => (b.onclick = () => { if (b.parentElement.id !== 'passWrap') closeSheets(); }));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheets(); closePops(); } });

// ---------------- effects sheet ----------------
let fxTab = 'enh'; const fxGroup = { enh: 'all', bg: 'all', face: 'all', mask: 'all', filter: 'all' }; let fxQuery = '';
const TAB_KEYS = { enh: 'tabEnh', bg: 'tabBg', face: 'tabFace', mask: 'tabMask', filter: 'tabFilter' };
function openFx() { $('#fxWrap').hidden = false; $('#fxSearch').placeholder = t('search'); renderFx(); Fx.ensureModels(); }
function renderFx() {
  $('#fxTabs').innerHTML = Object.keys(TAB_KEYS).map((k) => `<button role="tab" data-tab="${k}" aria-selected="${k === fxTab}">${t(TAB_KEYS[k])}</button>`).join('');
  $('#fxTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { fxTab = b.dataset.tab; renderFx(); }));
  const isEnh = fxTab === 'enh'; $('#fxSearch').closest('label').hidden = isEnh; $('#fxRandom').hidden = isEnh; $('#fxGroups').hidden = isEnh;
  const all = Fx.CATALOG[fxTab]; const gs = Fx.GROUPS[fxTab] || {}; const counts = {}; all.forEach((i) => (counts[i.g || 'classic'] = (counts[i.g || 'classic'] || 0) + 1));
  const gk = Object.keys(gs).filter((k) => counts[k]);
  if (!isEnh) $('#fxGroups').hidden = !!fxQuery.trim();
  $('#fxGroups').innerHTML = [`<button class="fx-gchip" data-g="all" aria-pressed="${fxGroup[fxTab] === 'all'}">${t('all')}<small>${all.length}</small></button>`, ...gk.map((k) => `<button class="fx-gchip" data-g="${k}" aria-pressed="${fxGroup[fxTab] === k}">${gs[k][lang === 'ru' ? 0 : 1]}<small>${counts[k]}</small></button>`)].join('');
  $('#fxGroups').querySelectorAll('button').forEach((b) => (b.onclick = () => { fxGroup[fxTab] = b.dataset.g; renderFx(); }));
  const q = fxQuery.trim().toLowerCase();
  const items = all.filter((i) => (i.id === 'none' || fxGroup[fxTab] === 'all' || (i.g || 'classic') === fxGroup[fxTab]) && (!q || i.ru.toLowerCase().includes(q) || i.en.toLowerCase().includes(q)));
  $('#fxGrid').innerHTML = items.map((i) => `<button class="fx-chip" data-id="${i.id}" aria-pressed="${isEnh ? !!Fx.cfg[i.id] : Fx.cfg[fxTab] === i.id}" ${Fx.filterAvailable(i.id) ? '' : `disabled title="${t('fxNoFilter')}"`}><span class="fe">${i.e}</span><span>${i[lang]}</span></button>`).join('');
  $('#fxGrid').querySelectorAll('.fx-chip').forEach((b) => (b.onclick = () => pickFx(fxTab, b.dataset.id)));
  fxHint();
}
$('#fxSearch').oninput = (e) => { fxQuery = e.target.value; renderFx(); $('#fxSearch').focus(); };
$('#fxRandom').onclick = () => { const pool = Fx.CATALOG[fxTab].filter((i) => i.id !== 'none' && i.id !== 'image' && Fx.filterAvailable(i.id) && (fxGroup[fxTab] === 'all' || (i.g || 'classic') === fxGroup[fxTab])); if (pool.length) pickFx(fxTab, pool[Math.floor(Math.random() * pool.length)].id); };
$('#fxReset').onclick = async () => { Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none', frame: false, light: false }); await applyFx(); };
function fxHint() {
  const h = $('#fxHint'); const st = Fx.status; const wantFace = Fx.cfg.face !== 'none' || Fx.cfg.mask !== 'none' || Fx.cfg.frame || Fx.cfg.light;
  h.textContent = st === 'loading' ? t('fxLoading') : st === 'error' ? t('fxError') : !S.rawVideo ? t('fxNoCam') : wantFace && Fx.running() && !Fx.faceFound() ? t('fxNoFace') : fxTab === 'face' || fxTab === 'mask' ? t('fxFace') : '';
}
Fx.onStatus.cb = () => { if (!$('#fxWrap').hidden) fxHint(); };
setInterval(() => { if (!$('#fxWrap').hidden) fxHint(); }, 700);
async function pickFx(tab, id) {
  if (tab === 'enh') { Fx.cfg[id] = !Fx.cfg[id]; return applyFx(); }
  if (tab === 'bg' && id === 'image') {
    const f = $('#bgFile'); f.onchange = () => { const file = f.files[0]; if (!file) return; const img = new Image(); img.onload = async () => { Fx.setBgImage(img); Fx.cfg.bg = 'image'; await applyFx(); }; img.src = URL.createObjectURL(file); f.value = ''; }; f.click(); return;
  }
  Fx.cfg[tab] = id; const it = Fx.CATALOG[tab].find((x) => x.id === id); if (id !== 'none' && it) toast(`${it.e} ${it[lang]}`, 1400); await applyFx();
}
async function applyFx() { Fx.save(); renderFx(); await Fx.ensureModels(); await pipelineChanged(); updateControls(); renderFx(); setTimeout(fxHint, 100); }

// ---------------- room protection (host) ----------------
let protLocked = false;
let protApprove = false;
function openProtect() {
  $('#protectWrap').hidden = false; delete $('#protNames').dataset.dirty; protLocked = !!S.roomInfo.locked; protApprove = !!S.roomInfo.approve; $('#protApprove').setAttribute('aria-checked', String(protApprove)); $('#protApprove').classList.toggle('on', protApprove); $('#protLock').setAttribute('aria-checked', String(protLocked)); $('#protLock').classList.toggle('on', protLocked); $('#protPass').value = '';
  $('#protPass').placeholder = S.roomInfo.hasPass ? '••••••' : ''; wsSend({ type: 'protect' });
}
$('#protApprove').onclick = () => { protApprove = !protApprove; $('#protApprove').setAttribute('aria-checked', String(protApprove)); $('#protApprove').classList.toggle('on', protApprove); };
$('#protNames').oninput = () => ($('#protNames').dataset.dirty = '1');
$('#protLock').onclick = () => { protLocked = !protLocked; $('#protLock').setAttribute('aria-checked', String(protLocked)); $('#protLock').classList.toggle('on', protLocked); };
$('#protSave').onclick = () => {
  const m = { type: 'protect', locked: protLocked, approve: protApprove, allowed: $('#protNames').value.split(',').map((x) => x.trim()).filter(Boolean) };
  const p = $('#protPass').value.trim(); if (p === '-') { m.pass = null; S.pass = ''; } else if (p) { m.pass = p; S.pass = p; } // empty = keep current
  wsSend(m); closeSheets(); toast(t('saved'));
};

// ---------------- Live stats ----------------
async function pollStatsSfu() {
  const panel = $('#stats'); if (!S.sfu?.pc) return; let rep; try { rep = await S.sfu.pc.getStats(); } catch { return; }
  const st = (S.sfuStats ||= { t: 0, sent: null, recv: {} }); const now = performance.now(); const dt = st.t ? (now - st.t) / 1000 : 0; st.t = now; const codecs = {}; let out; const ins = [];
  rep.forEach((r) => { if (r.type === 'codec') codecs[r.id] = r.mimeType?.replace('video/', ''); if (r.type === 'outbound-rtp' && r.kind === 'video') out = r; if (r.type === 'inbound-rtp' && r.kind === 'video') ins.push(r); });
  const mbps = (cur, prev) => (dt && prev != null ? ((cur - prev) * 8) / dt / 1e6 : 0); const esc = (x) => String(x).replace(/</g, '&lt;');
  const lines = [`<b>SFU · ${S.sfuUp ? 'connected' : 'connecting…'}</b>`];
  if (out) { lines.push(`<span>↑ ${mbps(out.bytesSent, st.sent).toFixed(1)} Mbps ${out.frameWidth || '–'}×${out.frameHeight || '–'}@${Math.round(out.framesPerSecond || 0)} ${codecs[out.codecId] || ''}${out.qualityLimitationReason && out.qualityLimitationReason !== 'none' ? ' · ⚠ ' + out.qualityLimitationReason : ''}</span>`); st.sent = out.bytesSent; if (out.qualityLimitationReason === 'cpu') lines.push(`<span style="color:var(--warn)">• ${t('dCpu')}</span>`); else if (out.qualityLimitationReason === 'bandwidth') lines.push(`<span style="color:var(--warn)">• ${t('dBw')}</span>`); }
  for (const r of ins) { const who = S.sfu.midMap.get(r.mid); const p = who && peers.get(who.owner); if (!p) continue; const m = mbps(r.bytesReceived, st.recv[r.mid]); st.recv[r.mid] = r.bytesReceived; lines.push(`<span><b>${esc(p.name)}</b> ↓ ${m.toFixed(1)} Mbps ${r.frameWidth || '–'}×${r.frameHeight || '–'}@${Math.round(r.framesPerSecond || 0)}</span>`); const tl = tiles.get(p.id); if (tl) { tl.el.querySelector('.qbadge').textContent = r.frameHeight && r.frameHeight < 720 && p.state.cam !== false ? `${r.frameHeight}p` : ''; tl.el.querySelector('.qdot').className = 'qdot ' + ((r.framesPerSecond || 0) > 12 || p.state.cam === false ? 'good' : 'fair'); } }
  if (!panel.hidden) panel.innerHTML = lines.join('');
}
async function pollStats() {
  if (S.sfuMode) return pollStatsSfu();
  const panel = $('#stats'); const lines = [];
  for (const p of peers.values()) {
    let rep; try { rep = await p.pc.getStats(); } catch { continue; }
    const now = performance.now(); const st = p.stats; const o = {}; let pair; const codecs = {}, locals = {};
    rep.forEach((r) => {
      if (r.type === 'codec') codecs[r.id] = r.mimeType?.replace('video/', ''); if (r.type === 'local-candidate') locals[r.id] = r;
      if (r.type === 'outbound-rtp' && r.kind === 'video') o.out = r; if (r.type === 'inbound-rtp' && r.kind === 'video') o.in = r;
      if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r;
    });
    const dt = st.t ? (now - st.t) / 1000 : 0; const mbps = (cur, prev) => (dt && prev != null ? ((cur - prev) * 8) / dt / 1e6 : 0);
    const outMbps = o.out ? mbps(o.out.bytesSent, st.sent) : 0, inMbps = o.in ? mbps(o.in.bytesReceived, st.recv) : 0; st.t = now; st.sent = o.out?.bytesSent; st.recv = o.in?.bytesReceived;
    const rtt = pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null;
    let loss = 0; if (o.in) { const tot = o.in.packetsReceived + o.in.packetsLost; loss = tot ? (o.in.packetsLost / tot) * 100 : 0; const dl = o.in.packetsLost - (st.lost ?? o.in.packetsLost); st.lost = o.in.packetsLost; st.recentLoss = dl; }
    const type = pair ? locals[pair.localCandidateId]?.candidateType : null;
    const level = rtt == null ? '' : rtt > 300 || (st.recentLoss || 0) > 30 ? 'poor' : rtt > 150 || (st.recentLoss || 0) > 8 ? 'fair' : 'good';
    const small = !!o.in?.frameHeight && Math.min(o.in.frameWidth, o.in.frameHeight) < (p.tx?.sh ? rungAbove(Math.max(p.tx.sh, 360)) : Infinity) * 0.95; // smaller than this screen asked for (a picture sized to its tile is no fault)
    const tl = tiles.get(p.id); if (tl) { tl.el.querySelector('.qdot').className = 'qdot ' + level; tl.el.querySelector('.qbadge').textContent = small && o.in.frameHeight < 720 && p.state.cam !== false ? `${o.in.frameHeight}p` : ''; }
    const esc = (s) => String(s).replace(/</g, '&lt;');
    if (o.out && o.out.frameHeight) { const cur = [o.out.frameWidth, o.out.frameHeight, netPlan(p).low ? 'net' : o.out.qualityLimitationReason || 'none']; const prev = S.myOut; if (!prev || prev[1] !== cur[1] || prev[2] !== cur[2]) { S.myOut = cur; if (!S.outAt || now - S.outAt > 4000) { S.outAt = now; broadcastState(); } } }
    const dg = [];
    const cs = S.rawVideo && !S.sharing ? S.rawVideo.getSettings() : null;
    if (o.out) {
      const why = o.out.qualityLimitationReason; if (netPlan(p).paused) dg.push(t('netPause')); else if (netPlan(p).low) dg.push(t('dNet')); else if (why === 'cpu') dg.push(t('dCpu')); else if (why === 'bandwidth') dg.push(t('dBw'));
      if (S.codecErr) dg.push(t('dCodec'));
      if (cs?.height && cs.height < 1000 && !IS_MOBILE) dg.push(t('dCamLow')); if (cs?.frameRate && cs.frameRate < 22) dg.push(t('dFps'));
      if ((!why || why === 'none') && o.out.frameHeight && cs?.height && Math.min(o.out.frameWidth, o.out.frameHeight) < Math.min(cs.width, cs.height) * 0.7 && !dg.length && !(p.hint?.cap <= netPlan(p).top)) dg.push(t('dRes')); // short sides: phones report the camera rotated
    }
    if (small && o.in.frameHeight < 1000 && inMbps > 0 && p.state.cam !== false && p.state.sharing !== true) { // why is THEIR picture soft?
      const po = p.state.out, pc = p.state.camRes, nm = esc(p.name); const n2 = (v) => Math.round(Number(v) || 0);
      if (po?.[2] === 'net') dg.push(`${nm}: ${t('dPeerNet')}`); else if (po?.[2] === 'cpu') dg.push(`${nm}: ${t('dPeerCpu')}`); else if (po?.[2] === 'bandwidth') dg.push(`${nm}: ${t('dPeerBw')}`);
      else if (pc && pc[1] < 1000) dg.push(`${nm}: ${t('dPeerCam')} ${n2(pc[0])}×${n2(pc[1])}`); else if (!pc) dg.push(`${nm}: ${t('dPeerLow')}`);
      else dg.push(`${nm}: ${t('dPeerSends')} ${o.in.frameWidth}×${o.in.frameHeight}`);
    }
    if (type === 'relay') dg.push(t('dRelay')); if (loss > 2) dg.push(t('dLoss'));
    const dgHtml = `<span style="color:${dg.length ? 'var(--warn)' : 'var(--ok)'}">${dg.length ? dg.map((x) => '• ' + x).join('<br>') : '✓ ' + t('diagOk')}</span>`;
    lines.push(`<b>${esc(p.name)}</b><span>↑ ${outMbps.toFixed(1)} Mbps ${o.out ? `${o.out.frameWidth || '–'}×${o.out.frameHeight || '–'}@${Math.round(o.out.framesPerSecond || 0)} ${codecs[o.out.codecId] || ''}${o.out.encoderImplementation ? ' · ' + esc(String(o.out.encoderImplementation).slice(0, 24)) + (o.out.powerEfficientEncoder === false ? ' (software)' : '') : ''}${o.out.qualityLimitationReason && o.out.qualityLimitationReason !== 'none' ? ' · ⚠ ' + o.out.qualityLimitationReason : ''}` : ''}</span>` +
      `<span>↓ ${inMbps.toFixed(1)} Mbps ${o.in ? `${o.in.frameWidth || '–'}×${o.in.frameHeight || '–'}@${Math.round(o.in.framesPerSecond || 0)}` : ''}</span>` +
      `<span>RTT ${rtt ?? '–'} ms · loss ${loss.toFixed(1)}% · ${type === 'relay' ? t('relay') : t('direct')}</span>` + dgHtml);
  }
  const camLine = S.rawVideo ? (() => { const c = S.rawVideo.getSettings(); return `<b>${t('dCam')}: ${c.width || '–'}×${c.height || '–'}@${Math.round(c.frameRate || 0)}</b>`; })() : '';
  if (!panel.hidden) panel.innerHTML = camLine + (lines.join('') || '<span>—</span>');
}

// ---------------- boot ----------------
function boot() { const m = location.pathname.match(/^\/r\/([a-z0-9-]+)/i); if (m) startLobby(cleanRoom(m[1])); else startHome(); }
addEventListener('popstate', () => { if (!$('#call').hidden) return; boot(); });
addEventListener('pagehide', () => { if ($('#call').hidden) return; sayBye(true); try { S.ws?.close(); } catch {} });
// The network came back or changed (Wi-Fi <-> cellular): signalling first (an offer written into the dead socket would be lost), then heal() renews every media route at once.
addEventListener('online', () => { S.netChanged = true; wsProbe(true); sfuCheck(); });
addEventListener('pageshow', () => { wsProbe(); sfuCheck(); });
try { const cn = navigator.connection; let type = cn?.type; cn?.addEventListener?.('change', () => { if (cn.type !== type) { type = cn.type; S.netChanged = true; wsProbe(true); } }); } catch {} // Android: Wi-Fi <-> mobile data without ever going offline
window.__glass = { S, Fx, peers, tiles, onMuteLevel, heal, wsProbe, layerFor, wantedLayer, adaptLayers, net: (id) => { const p = peers.get(id), n = p?.net; if (!n) return null; const pl = netPlan(p); return { rung: Math.round(pl.h), top: Math.round(pl.top), low: pl.low, est: Math.round(n.est ?? -1), hold: n.hold, cap: Math.round(capFor(p) / 1000), loss: +n.loss.toFixed(3), rtt: Math.round(n.rtt), lossH: n.lossH < Infinity ? n.lossH : null, paused: pl.paused, audio: pl.audio, red: !!p.red, jb: p.rxh?.jb ?? null, rxLv: p.rxh?.lv ?? 0 }; } }; // debugging / tests
boot();
