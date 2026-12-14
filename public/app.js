// Glass client — peer-to-peer WebRTC mesh tuned for maximum quality.
const $ = (s, r = document) => r.querySelector(s);
const UA = navigator.userAgent;
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_CHROMIUM = /Chrome\/|Chromium\/|Edg\//.test(UA) && !/OPR\//.test(UA);
const IS_SAFARI = /Safari\//.test(UA) && !/Chrome\/|Chromium\/|Android/.test(UA);

// ---------------- i18n ----------------
const I18N = {
  ru: { title: 'Звонки для своих', subtitle: 'Максимум качества картинки и звука. Без аккаунтов, без записи, напрямую между вами.',
    yourName: 'Ваше имя', newCall: 'Новый звонок', or: 'или войти по коду', join: 'Войти', room: 'Комната', joinCall: 'Присоединиться',
    invite: 'Пригласить', waitTitle: 'Пока вы одни', waitText: 'Отправьте ссылку друзьям — они появятся здесь.', copyLink: 'Скопировать ссылку',
    settings: 'Настройки', quality: 'Качество', qUltra: '4K', studio: 'Студийный звук', studioHint: 'Без шумо- и эхоподавления, стерео 192 кбит/с. Только в наушниках, иначе будет эхо.', qHintUltra: '4K, если камера умеет, до 14 Мбит/с. Для 1–2 собеседников и быстрого интернета.', qMax: 'Максимум', qBal: 'Баланс', qSave: 'Экономия',
    qHintMax: 'Лучшая картинка и звук. Нужен хороший интернет.', qHintBal: 'Хорошая картинка, вдвое меньше трафика.', qHintSave: 'Для слабой связи и мобильного интернета.',
    mic: 'Микрофон', cam: 'Камера', speaker: 'Динамик', default: 'По умолчанию', copied: 'Ссылка скопирована', joined: 'присоединился', left: 'вышел',
    you: 'Вы', full: 'Комната заполнена', noCam: 'Камера недоступна — вы в звонке только со звуком', noMedia: 'Нет доступа к камере и микрофону. Разрешите доступ в настройках браузера — пока вы сможете только смотреть и слушать.',
    reconnecting: 'Связь потеряна, переподключаемся…', back: 'Связь восстановлена', sharing: 'демонстрация экрана', shareOn: 'Вы показываете экран', direct: 'напрямую', relay: 'через relay',
    httpsOnly: 'Для камеры нужно HTTPS-соединение.' },
  en: { title: 'Calls for your people', subtitle: 'Maximum picture and sound quality. No accounts, no recording, straight between you.',
    yourName: 'Your name', newCall: 'New call', or: 'or join with a code', join: 'Join', room: 'Room', joinCall: 'Join call',
    invite: 'Invite', waitTitle: "You're the only one here", waitText: 'Send the link to your friends — they will show up here.', copyLink: 'Copy link',
    settings: 'Settings', quality: 'Quality', qUltra: '4K', studio: 'Studio sound', studioHint: 'No noise or echo cancelling, stereo 192 kbps. Headphones only, or you will get echo.', qHintUltra: '4K if your camera supports it, up to 14 Mbps. For 1–2 people on fast internet.', qMax: 'Maximum', qBal: 'Balanced', qSave: 'Saver',
    qHintMax: 'Best picture and sound. Needs a good connection.', qHintBal: 'Great picture, half the data.', qHintSave: 'For weak or mobile connections.',
    mic: 'Microphone', cam: 'Camera', speaker: 'Speaker', default: 'Default', copied: 'Link copied', joined: 'joined', left: 'left',
    you: 'You', full: 'This room is full', noCam: 'Camera unavailable — joining with audio only', noMedia: 'No camera/microphone access. Allow it in browser settings — for now you can only watch and listen.',
    reconnecting: 'Connection lost, reconnecting…', back: 'Back online', sharing: 'screen share', shareOn: 'You are sharing your screen', direct: 'direct', relay: 'relay',
    httpsOnly: 'Camera access requires HTTPS.' },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
const t = (k) => I18N[lang][k] ?? k;
document.documentElement.lang = lang;
document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
if (lang === 'en') document.title = 'Glass — calls for your people';

// ---------------- helpers ----------------
const WORDS_A = ['amber', 'azure', 'coral', 'cedar', 'dawn', 'ember', 'frost', 'golden', 'indigo', 'jade', 'lunar', 'maple', 'misty', 'neon', 'opal', 'pearl', 'quartz', 'ruby', 'solar', 'velvet'];
const WORDS_B = ['fox', 'owl', 'wolf', 'lynx', 'otter', 'heron', 'panda', 'tiger', 'koala', 'falcon', 'orca', 'raven', 'bison', 'gecko', 'manta', 'puma'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const newRoomId = () => `${rnd(WORDS_A)}-${rnd(WORDS_B)}-${Math.floor(10 + Math.random() * 90)}`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
const initials = (n) => (n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const roomLink = (room) => `${location.origin}/r/${room}`;
const cleanRoom = (s) => String(s || '').trim().replace(/^.*\/r\//, '').toLowerCase().replace(/[^a-z0-9-]/g, '');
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

// ---------------- state ----------------
const S = {
  id: sessionStorage.getItem('gc-id') || uid(), name: localStorage.getItem('gc-name') || '', room: null,
  ice: [], maxPeers: 8,
  audioTrack: null, videoTrack: null, screenTrack: null, sharing: false,
  micOn: true, camOn: true, facing: 'user',
  devices: { mic: localStorage.getItem('gc-mic') || '', cam: localStorage.getItem('gc-cam') || '', spk: localStorage.getItem('gc-spk') || '' },
  quality: localStorage.getItem('gc-quality') || 'max', studio: localStorage.getItem('gc-studio') === '1',
  ws: null, wsTries: 0, leaving: false, startedAt: 0,
  audioCtx: null, wakeLock: null,
};
sessionStorage.setItem('gc-id', S.id);
const peers = new Map();

// ---------------- media capture ----------------
function videoConstraints() {
  const ultra = S.quality === 'ultra';
  const base = IS_MOBILE ? (ultra ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1280 }, height: { ideal: 720 } }) : ultra ? { width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const c = { ...base, frameRate: { ideal: 30, max: 30 } };
  if (S.devices.cam && !IS_MOBILE) c.deviceId = { exact: S.devices.cam }; else if (IS_MOBILE) c.facingMode = S.facing;
  return c;
}
function audioConstraints() {
  const c = S.studio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, sampleRate: 48000 }
    : { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, sampleRate: 48000 };
  if (S.devices.mic) c.deviceId = { exact: S.devices.mic };
  return c;
}
async function getTrack(kind) {
  const attempts = kind === 'video'
    ? [videoConstraints(), { facingMode: S.facing }, true]
    : [audioConstraints(), true];
  for (const c of attempts) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ [kind]: c });
      const tr = s.getTracks()[0];
      if (kind === 'video') tr.contentHint = 'motion';
      return tr;
    } catch (e) { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') { if (e.name === 'NotAllowedError') return null; } }
  }
  return null;
}
async function enumerate() {
  try { return await navigator.mediaDevices.enumerateDevices(); } catch { return []; }
}
async function buildDeviceSelects(container, onChange) {
  const devs = await enumerate();
  const mk = (label, kind, key, list) => {
    if (!list.length) return null;
    const wrap = document.createElement('label'); wrap.className = 'field glass-inset';
    wrap.innerHTML = `<span>${label}</span><select></select>`;
    const sel = wrap.querySelector('select');
    sel.innerHTML = `<option value="">${t('default')}</option>` + list.map((d, i) => `<option value="${d.deviceId}">${d.label || `${label} ${i + 1}`}</option>`).join('');
    sel.value = list.some((d) => d.deviceId === S.devices[key]) ? S.devices[key] : '';
    sel.onchange = () => { S.devices[key] = sel.value; localStorage.setItem('gc-' + key, sel.value); onChange(key); };
    return wrap;
  };
  container.innerHTML = '';
  const parts = [
    mk(t('mic'), 'audioinput', 'mic', devs.filter((d) => d.kind === 'audioinput')),
    IS_MOBILE ? null : mk(t('cam'), 'videoinput', 'cam', devs.filter((d) => d.kind === 'videoinput')),
    'setSinkId' in HTMLMediaElement.prototype ? mk(t('speaker'), 'audiooutput', 'spk', devs.filter((d) => d.kind === 'audiooutput')) : null,
  ].filter(Boolean);
  parts.forEach((p) => container.appendChild(p));
}

// ---------------- audio level (speaking detection + lobby meter) ----------------
function ensureAudioCtx() {
  if (!S.audioCtx) S.audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  if (S.audioCtx.state === 'suspended') S.audioCtx.resume().catch(() => {});
  return S.audioCtx;
}
function makeLevel(stream, cb) {
  let src, an;
  try {
    const ctx = ensureAudioCtx(); an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6;
    src = ctx.createMediaStreamSource(stream); src.connect(an);
  } catch { return () => {}; }
  const buf = new Uint8Array(an.fftSize); let alive = true;
  const tick = () => {
    if (!alive) return; an.getByteTimeDomainData(buf);
    let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    cb(Math.sqrt(sum / buf.length)); setTimeout(tick, 120);
  };
  tick();
  return () => { alive = false; try { src.disconnect(); } catch {} };
}

// ---------------- Views: home ----------------
function startHome() {
  show('home');
  const input = $('#homeName'); input.value = S.name;
  const need = () => { const n = input.value.trim(); if (!n) { input.focus(); return null; } S.name = n; localStorage.setItem('gc-name', n); return n; };
  $('#newCall').onclick = () => { if (need()) goRoom(newRoomId()); };
  $('#joinForm').onsubmit = (e) => { e.preventDefault(); const r = cleanRoom($('#joinCode').value); if (r && need()) goRoom(r); };
}
function goRoom(room) { history.pushState({}, '', `/r/${room}`); startLobby(room); }

// ---------------- Views: lobby ----------------
let previewStop = null;
async function startLobby(room) {
  S.room = room; show('lobby');
  $('#lobbyRoom').textContent = room;
  const nameIn = $('#lobbyName'); nameIn.value = S.name;
  const pv = $('#previewVideo');
  if (!navigator.mediaDevices?.getUserMedia) { $('#lobbyHint').hidden = false; $('#lobbyHint').textContent = t('httpsOnly'); }

  const setAvatar = () => { $('#previewAvatar').textContent = initials(nameIn.value || S.name); };
  nameIn.oninput = setAvatar; setAvatar();
  const sync = () => {
    $('#pvMic').classList.toggle('off', !S.micOn); $('#pvMic').innerHTML = `<svg class="ic"><use href="#i-mic${S.micOn ? '' : '-off'}"/></svg>`;
    $('#pvCam').classList.toggle('off', !S.camOn); $('#pvCam').innerHTML = `<svg class="ic"><use href="#i-cam${S.camOn ? '' : '-off'}"/></svg>`;
    $('#previewOff').hidden = S.camOn && !!S.videoTrack; pv.style.visibility = S.camOn && S.videoTrack ? 'visible' : 'hidden';
  };
  const stopLevel = () => { previewStop?.(); previewStop = null; };
  const attachPreview = () => {
    pv.srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null;
    stopLevel();
    if (S.audioTrack) previewStop = makeLevel(new MediaStream([S.audioTrack]), (l) => { $('#pvMeter').style.width = Math.min(100, l * 380) + '%'; });
  };
  const acquire = async () => {
    S.audioTrack?.stop(); S.videoTrack?.stop();
    [S.audioTrack, S.videoTrack] = await Promise.all([getTrack('audio'), S.camOn ? getTrack('video') : null]);
    if (S.audioTrack) S.audioTrack.enabled = S.micOn;
    attachPreview(); sync();
    if (!S.audioTrack && !S.videoTrack) { $('#lobbyHint').hidden = false; $('#lobbyHint').textContent = t('noMedia'); }
    await buildDeviceSelects($('#lobbyDevices'), (k) => { if (k === 'spk') return; acquire(); });
  };
  $('#pvMic').onclick = () => { S.micOn = !S.micOn; if (S.audioTrack) S.audioTrack.enabled = S.micOn; sync(); };
  $('#pvCam').onclick = async () => {
    S.camOn = !S.camOn;
    if (S.camOn) S.videoTrack = await getTrack('video'); else { S.videoTrack?.stop(); S.videoTrack = null; }
    attachPreview(); sync();
  };
  $('#joinBtn').onclick = () => {
    const n = nameIn.value.trim() || (lang === 'ru' ? 'Гость' : 'Guest'); S.name = n; localStorage.setItem('gc-name', n);
    stopLevel(); pv.srcObject = null; joinCall();
  };
  sync(); await acquire();
}

// ---------------- Call: tiles & layout ----------------
const grid = () => $('#grid');
const tiles = new Map(); // id -> {el, video, ...}
function makeTile(id, name, isSelf) {
  const el = document.createElement('div'); el.className = 'tile' + (isSelf ? ' self' : '');
  el.innerHTML = `<video playsinline autoplay ${isSelf ? 'muted' : ''}></video>
    <div class="avatar-off"><div class="avatar"></div></div>
    <div class="qbadge glass"></div>
    <div class="nameplate glass"><i class="qdot"></i><span class="nm"></span><svg class="ic mi" hidden><use href="#i-mic-off"/></svg></div>`;
  const tile = { id, el, video: el.querySelector('video'), name, isSelf, stopLevel: null };
  grid().appendChild(el); tiles.set(id, tile); setTileName(tile, name);
  if (!isSelf && S.devices.spk && tile.video.setSinkId) tile.video.setSinkId(S.devices.spk).catch(() => {});
  layout(); return tile;
}
function setTileName(tile, name) {
  tile.name = name; tile.el.querySelector('.nm').textContent = tile.isSelf ? `${name} (${t('you')})` : name;
  tile.el.querySelector('.avatar').textContent = initials(name);
}
function removeTile(id) { const tl = tiles.get(id); if (!tl) return; tl.stopLevel?.(); tl.el.remove(); tiles.delete(id); layout(); }
function layout() {
  const g = grid(); if (!g) return;
  const all = [...tiles.values()]; const remotes = all.filter((x) => !x.isSelf);
  const self = tiles.get('self');
  const usePip = !!self && remotes.length === 1;
  all.forEach((x) => x.el.classList.remove('pip'));
  if (usePip) { self.el.classList.add('pip'); self.el.style.position = ''; }
  const flow = usePip ? remotes : all;
  const n = Math.max(1, flow.length);
  const cs = getComputedStyle(g); const w = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const aspect = w < h ? 0.75 : 1.6; let best = 1, bestA = 0;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c); const tw = (w - 10 * (c - 1)) / c, th = (h - 10 * (r - 1)) / r;
    const a = Math.min(tw, th * aspect) * Math.min(th, tw / aspect); if (a > bestA) { bestA = a; best = c; }
  }
  g.style.setProperty('--cols', best); g.style.setProperty('--rows', Math.ceil(n / best));
  $('#waiting').hidden = remotes.length > 0;
  $('#roomChip').textContent = S.room + (remotes.length ? ` · ${remotes.length + 1}` : '');
}
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200));

// pip dragging
(function pipDrag() {
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.('.tile.pip'); if (!el) return; const r = el.getBoundingClientRect(); const gr = grid().getBoundingClientRect();
    drag = { el, dx: e.clientX - r.left, dy: e.clientY - r.top, gr }; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing';
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return; const { el, dx, dy, gr } = drag;
    const x = Math.min(Math.max(e.clientX - dx, 8), gr.width - el.offsetWidth - 8); const y = Math.min(Math.max(e.clientY - dy, 8), gr.height - el.offsetHeight - 8);
    Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
  });
  document.addEventListener('pointerup', () => { if (drag) { drag.el.style.cursor = ''; drag = null; } });
})();

// ---------------- Signaling ----------------
function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`); S.ws = ws;
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'join', room: S.room, id: S.id, name: S.name }));
    if (S.wsTries > 0) toast(t('back'));
    S.wsTries = 0;
  };
  ws.onmessage = (e) => onWS(JSON.parse(e.data));
  ws.onclose = () => {
    if (S.leaving) return;
    if (S.wsTries++ === 0) toast(t('reconnecting'), 4000);
    setTimeout(connectWS, Math.min(1000 * 2 ** Math.min(S.wsTries, 4), 8000));
  };
}
const wsSend = (m) => S.ws?.readyState === 1 && S.ws.send(JSON.stringify(m));
function onWS(m) {
  if (m.type === 'joined') {
    // (re)join: rebuild every connection from the authoritative peer list
    for (const id of [...peers.keys()]) closePeer(id);
    for (const p of m.peers) createPeer(p.id, p.name);
    broadcastState();
  } else if (m.type === 'peer-joined') { createPeer(m.id, m.name); toast(`${m.name} ${t('joined')}`); broadcastState(); }
  else if (m.type === 'peer-left') { const p = peers.get(m.id); if (p) toast(`${p.name} ${t('left')}`); closePeer(m.id); }
  else if (m.type === 'signal') onSignal(m.from, m.data);
  else if (m.type === 'meta') {
    const p = peers.get(m.from); if (!p) return; if (m.name) { p.name = m.name; const tl = tiles.get(m.from); tl && setTileName(tl, m.name); }
    if (m.state) { p.state = m.state; renderPeerState(p); }
  } else if (m.type === 'full') { toast(t('full'), 4000); leave(); }
}
function broadcastState() { wsSend({ type: 'meta', name: S.name, state: { mic: S.micOn && !!S.audioTrack, cam: !!currentVideoTrack(), sharing: S.sharing } }); }
const currentVideoTrack = () => (S.sharing ? S.screenTrack : S.videoTrack);
function renderPeerState(p) {
  const tl = tiles.get(p.id); if (!tl) return;
  tl.el.querySelector('.mi').toggleAttribute('hidden', p.state.mic !== false);
  tl.el.classList.toggle('cam-off', p.state.cam === false);
  tl.el.classList.toggle('contain', !!p.state.sharing);
}

// ---------------- Peer connections (perfect negotiation) ----------------
function pickCodecOrder() {
  const prefer = IS_MOBILE || IS_SAFARI ? ['video/H264', 'video/VP8', 'video/VP9', 'video/AV1'] : ['video/VP9', 'video/H264', 'video/VP8', 'video/AV1'];
  return prefer;
}
function setCodecPrefs(transceiver) {
  try {
    const caps = RTCRtpSender.getCapabilities('video'); if (!caps || !transceiver.setCodecPreferences) return;
    const order = pickCodecOrder(); const rank = (c) => { const i = order.indexOf(c.mimeType); return i < 0 ? 99 : i; };
    const sorted = [...caps.codecs].sort((a, b) => rank(a) - rank(b));
    transceiver.setCodecPreferences(sorted);
  } catch (e) { console.warn('codec prefs', e); }
}
function tuneSdp(sdp) {
  // Opus: in-band FEC, no DTX, stereo-capable up to 192 kbps; actual rate is set per sender (voice 96k, studio 192k)
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/);
  if (m) {
    const pt = m[1]; const want = { minptime: 10, useinbandfec: 1, usedtx: 0, stereo: 1, 'sprop-stereo': 1, maxaveragebitrate: 192000, maxplaybackrate: 48000, cbr: 0 };
    const re = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
    sdp = re.test(sdp)
      ? sdp.replace(re, (_, params) => { const o = Object.fromEntries(params.split(';').filter(Boolean).map((p) => p.split('='))); Object.assign(o, want); return `a=fmtp:${pt} ${Object.entries(o).map(([k, v]) => `${k}=${v}`).join(';')}`; })
      : sdp.replace(new RegExp(`(a=rtpmap:${pt} opus/48000/2\\r?\\n)`), `$1a=fmtp:${pt} ${Object.entries(want).map(([k, v]) => `${k}=${v}`).join(';')}\r\n`);
  }
  if (IS_CHROMIUM) { // skip Chrome's slow bandwidth ramp: start high, let congestion control back off if needed
    const start = Math.round(bitrateFor(Math.max(1, peers.size)) / 1000 * 0.6);
    sdp = sdp.split(/(?=\r?\nm=)/).map((sec) => (/^\r?\n?m=video/.test(sec) ? sec.replace(/^(a=fmtp:\d+ (?!apt=)[^\r\n]*)/gm, `$1;x-google-start-bitrate=${start}`) : sec)).join('');
  }
  return sdp;
}
function createPeer(id, name) {
  if (peers.has(id)) return peers.get(id);
  const pc = new RTCPeerConnection({ iceServers: S.ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 });
  const peer = { id, name, pc, polite: S.id > id, makingOffer: false, ignoreOffer: false, pending: [], state: { mic: true, cam: true }, stream: new MediaStream(), restartTimer: null, stats: {} };
  peers.set(id, peer);
  const tile = makeTile(id, name, false); tile.video.srcObject = peer.stream;

  const at = pc.addTransceiver('audio', { direction: 'sendrecv' }); const vt = pc.addTransceiver('video', { direction: 'sendrecv' });
  peer.aSender = at.sender; peer.vSender = vt.sender; setCodecPrefs(vt);
  if (S.audioTrack) at.sender.replaceTrack(S.audioTrack).catch(() => {});
  const vtr = currentVideoTrack(); if (vtr) vt.sender.replaceTrack(vtr).catch(() => {});

  pc.ontrack = (e) => {
    peer.stream.addTrack(e.track);
    if (e.track.kind === 'audio' && !tile.stopLevel) tile.stopLevel = makeLevel(new MediaStream([e.track]), (l) => tile.el.classList.toggle('speaking', l > 0.03));
    playTile(tile);
  };
  pc.onicecandidate = (e) => e.candidate && sendSignal(id, { candidate: e.candidate });
  pc.onnegotiationneeded = async () => {
    try {
      peer.makingOffer = true; const offer = await pc.createOffer(); offer.sdp = tuneSdp(offer.sdp);
      if (pc.signalingState !== 'stable') return; await pc.setLocalDescription(offer); sendSignal(id, { description: pc.localDescription });
    } catch (e) { console.warn('negotiation', e); } finally { peer.makingOffer = false; }
  };
  pc.oniceconnectionstatechange = () => {
    clearTimeout(peer.restartTimer);
    if (pc.iceConnectionState === 'failed') pc.restartIce();
    else if (pc.iceConnectionState === 'disconnected') peer.restartTimer = setTimeout(() => pc.iceConnectionState !== 'connected' && pc.restartIce(), 3500);
    if (['connected', 'completed'].includes(pc.iceConnectionState)) applyQuality();
  };
  renderPeerState(peer); applyQuality(); layout();
  return peer;
}
function playTile(tile) {
  tile.video.play().catch(() => {
    if (tile._wait) return; tile._wait = true; toast(lang === 'ru' ? 'Нажмите на экран, чтобы включить звук' : 'Tap the screen to enable sound', 5000);
    document.addEventListener('pointerdown', () => { tile._wait = false; tile.video.play().catch(() => {}); }, { once: true });
  });
}
function sendSignal(to, data) { wsSend({ type: 'signal', to, data }); }
async function onSignal(from, { description, candidate }) {
  const peer = peers.get(from); if (!peer) return; const pc = peer.pc;
  try {
    if (description) {
      const collision = description.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
      peer.ignoreOffer = !peer.polite && collision; if (peer.ignoreOffer) return;
      await pc.setRemoteDescription(description);
      for (const c of peer.pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      if (description.type === 'offer') {
        const ans = await pc.createAnswer(); ans.sdp = tuneSdp(ans.sdp); await pc.setLocalDescription(ans); sendSignal(from, { description: pc.localDescription });
      }
    } else if (candidate) {
      if (!pc.remoteDescription) peer.pending.push(candidate);
      else try { await pc.addIceCandidate(candidate); } catch (e) { if (!peer.ignoreOffer) console.warn('ice', e); }
    }
  } catch (e) { console.warn('signal', e); }
}
function closePeer(id) {
  const p = peers.get(id); if (!p) return; clearTimeout(p.restartTimer); try { p.pc.close(); } catch {} peers.delete(id); removeTile(id); applyQuality();
}

// ---------------- Bitrate & quality ----------------
const QMUL = { ultra: 2.3, max: 1, balanced: 0.55, saver: 0.28 };
function bitrateFor(n) { // per-peer outgoing video bitrate (bps); mesh uplink = n * this
  const table = IS_MOBILE ? [3.2e6, 2.0e6, 1.4e6, 1.0e6] : [6.0e6, 3.2e6, 2.2e6, 1.5e6];
  let b = n >= 5 ? table[3] * 0.8 : table[Math.min(n, 4) - 1];
  b *= QMUL[S.quality]; if (S.sharing) b *= 1.3; return b;
}
function applyQuality() {
  const n = peers.size; if (!n) return; const bps = bitrateFor(n);
  const scale = S.quality === 'saver' ? 2 : S.quality === 'ultra' ? (n >= 4 ? 2 : n >= 3 ? 1.5 : 1) : n >= 5 || (S.quality === 'balanced' && n >= 3) ? 1.5 : 1;
  for (const p of peers.values()) {
    (async () => {
      try {
        const vp = p.vSender.getParameters(); if (!vp.encodings?.length) vp.encodings = [{}];
        Object.assign(vp.encodings[0], { maxBitrate: Math.round(bps), maxFramerate: S.sharing ? 30 : 30, scaleResolutionDownBy: S.sharing ? 1 : scale, networkPriority: 'high' });
        vp.degradationPreference = S.sharing ? 'maintain-resolution' : 'balanced';
        await p.vSender.setParameters(vp);
        const ap = p.aSender.getParameters(); if (!ap.encodings?.length) ap.encodings = [{}];
        Object.assign(ap.encodings[0], { maxBitrate: S.studio ? 192000 : S.quality === 'saver' ? 40000 : 96000, priority: 'high', networkPriority: 'high' });
        await p.aSender.setParameters(ap);
      } catch (e) { /* sender not negotiated yet; retried on connect */ }
    })();
  }
}

// ---------------- Call lifecycle ----------------
async function joinCall() {
  ensureAudioCtx(); S.leaving = false; show('call'); S.startedAt = Date.now();
  const me = makeTile('self', S.name, true);
  me.video.srcObject = S.videoTrack ? new MediaStream([S.videoTrack]) : null; me.video.play().catch(() => {});
  me.el.classList.toggle('cam-off', !S.videoTrack);
  if (S.audioTrack) me.stopLevel = makeLevel(new MediaStream([S.audioTrack]), (l) => me.el.classList.toggle('speaking', S.micOn && l > 0.03));
  me.el.querySelector('.mi').toggleAttribute('hidden', S.micOn && !!S.audioTrack);
  if (!S.videoTrack) toast(t('noCam'), 3500);
  updateControls(); layout();
  $('#bShare').hidden = IS_MOBILE || !navigator.mediaDevices?.getDisplayMedia; $('#bFlip').hidden = !IS_MOBILE || !S.videoTrack;
  try { const r = await fetch('/api/ice'); const j = await r.json(); S.ice = j.iceServers; S.maxPeers = j.maxPeers; } catch { S.ice = [{ urls: 'stun:stun.l.google.com:19302' }]; }
  connectWS(); requestWakeLock();
  S.timer = setInterval(() => {
    const s = Math.floor((Date.now() - S.startedAt) / 1000); const mm = String(Math.floor(s / 60) % 60).padStart(2, '0'); const ss = String(s % 60).padStart(2, '0');
    $('#timer').textContent = s >= 3600 ? `${Math.floor(s / 3600)}:${mm}:${ss}` : `${mm}:${ss}`;
  }, 1000);
  S.statsTimer = setInterval(pollStats, 2000);
}
async function requestWakeLock() { try { S.wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#call').hidden) requestWakeLock(); });
function leave() {
  S.leaving = true; clearInterval(S.timer); clearInterval(S.statsTimer);
  try { S.ws?.close(); } catch {} for (const id of [...peers.keys()]) closePeer(id); removeTile('self');
  [S.audioTrack, S.videoTrack, S.screenTrack].forEach((t) => t?.stop()); S.audioTrack = S.videoTrack = S.screenTrack = null; S.sharing = false;
  S.wakeLock?.release?.().catch(() => {}); S.micOn = S.camOn = true;
  history.pushState({}, '', '/'); startHome();
}

function updateControls() {
  const mic = $('#bMic'), cam = $('#bCam');
  mic.classList.toggle('off', !S.micOn || !S.audioTrack); mic.innerHTML = `<svg class="ic"><use href="#i-mic${S.micOn && S.audioTrack ? '' : '-off'}"/></svg>`;
  const camOn = !!S.videoTrack; cam.classList.toggle('off', !camOn); cam.innerHTML = `<svg class="ic"><use href="#i-cam${camOn ? '' : '-off'}"/></svg>`;
  $('#bShare').classList.toggle('active', S.sharing); $('#bStats').classList.toggle('active', !$('#stats').hidden);
}
async function setOutgoingVideo(track) {
  await Promise.all([...peers.values()].map((p) => p.vSender.replaceTrack(track).catch(() => {})));
  const me = tiles.get('self'); if (me) { me.video.srcObject = track ? new MediaStream([track]) : null; me.el.classList.toggle('cam-off', !track); me.el.classList.toggle('sharing', S.sharing); me.video.play().catch(() => {}); }
  broadcastState(); updateControls(); applyQuality();
}
$('#bMic').onclick = async () => {
  if (!S.audioTrack) { S.audioTrack = await getTrack('audio'); if (S.audioTrack) { S.micOn = true; for (const p of peers.values()) p.aSender.replaceTrack(S.audioTrack); } }
  else S.micOn = !S.micOn, (S.audioTrack.enabled = S.micOn);
  tiles.get('self')?.el.querySelector('.mi').toggleAttribute('hidden', S.micOn && !!S.audioTrack); broadcastState(); updateControls();
};
$('#bCam').onclick = async () => {
  if (S.sharing) await stopShare(true);
  if (S.videoTrack) { S.videoTrack.stop(); S.videoTrack = null; await setOutgoingVideo(null); }
  else { S.videoTrack = await getTrack('video'); if (!S.videoTrack) return toast(t('noCam')); await setOutgoingVideo(S.videoTrack); }
  $('#bFlip').hidden = !IS_MOBILE || !S.videoTrack;
};
$('#bFlip').onclick = async () => {
  S.facing = S.facing === 'user' ? 'environment' : 'user'; S.videoTrack?.stop(); S.videoTrack = await getTrack('video');
  const me = tiles.get('self'); me?.el.classList.toggle('self', S.facing === 'user'); await setOutgoingVideo(S.videoTrack);
};
$('#bShare').onclick = async () => (S.sharing ? stopShare() : startShare());
async function startShare() {
  try {
    const ds = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 }, cursor: 'always' }, audio: false });
    S.screenTrack = ds.getVideoTracks()[0]; S.screenTrack.contentHint = 'detail'; S.sharing = true;
    S.screenTrack.onended = () => stopShare(); await setOutgoingVideo(S.screenTrack); toast(t('shareOn'));
  } catch { /* cancelled */ }
}
async function stopShare(skipRestore) {
  if (!S.sharing) return; S.sharing = false; S.screenTrack?.stop(); S.screenTrack = null;
  if (!skipRestore) await setOutgoingVideo(S.videoTrack); else { await setOutgoingVideo(null); }
}
$('#bLeave').onclick = leave;
$('#bStats').onclick = () => { $('#stats').hidden = !$('#stats').hidden; updateControls(); pollStats(); };
async function copyLink() {
  const url = roomLink(S.room);
  try { if (IS_MOBILE && navigator.share) { await navigator.share({ url, title: 'Glass' }); return; } await navigator.clipboard.writeText(url); toast(t('copied')); }
  catch { try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { prompt('Link', url); } }
}
$('#copyLink').onclick = copyLink; $('#waitCopy').onclick = copyLink;

// settings sheet
function openSheet() {
  $('#sheet').hidden = false;
  buildDeviceSelects($('#sheetDevices'), async (k) => {
    if (k === 'mic') { S.audioTrack?.stop(); S.audioTrack = await getTrack('audio'); if (S.audioTrack) S.audioTrack.enabled = S.micOn; for (const p of peers.values()) p.aSender.replaceTrack(S.audioTrack); }
    else if (k === 'cam' && S.videoTrack && !S.sharing) { S.videoTrack.stop(); S.videoTrack = await getTrack('video'); await setOutgoingVideo(S.videoTrack); }
    else if (k === 'spk') for (const tl of tiles.values()) tl.video.setSinkId?.(S.devices.spk).catch(() => {});
  });
  renderQuality(); renderStudio();
}
function renderQuality() {
  document.querySelectorAll('#qualitySeg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.q === S.quality)));
  $('#qualityHint').textContent = t({ ultra: 'qHintUltra', max: 'qHintMax', balanced: 'qHintBal', saver: 'qHintSave' }[S.quality]);
}
document.querySelectorAll('#qualitySeg button').forEach((b) => (b.onclick = () => { S.quality = b.dataset.q; localStorage.setItem('gc-quality', S.quality); renderQuality(); applyCameraRes(); applyQuality(); }));
async function applyCameraRes() {
  const tr = S.videoTrack; if (!tr || S.sharing) return; const v = videoConstraints();
  try { await tr.applyConstraints({ width: v.width, height: v.height, frameRate: v.frameRate }); } catch { /* camera cannot do it: keeps best mode */ }
}
function renderStudio() { const b = $('#studioBtn'); b.setAttribute('aria-checked', String(S.studio)); b.classList.toggle('on', S.studio); }
$('#studioBtn').onclick = async () => {
  S.studio = !S.studio; localStorage.setItem('gc-studio', S.studio ? '1' : '0'); renderStudio();
  S.audioTrack?.stop(); S.audioTrack = await getTrack('audio'); if (S.audioTrack) S.audioTrack.enabled = S.micOn;
  for (const p of peers.values()) p.aSender.replaceTrack(S.audioTrack); applyQuality();
};
$('#bSettings').onclick = openSheet;
$('#sheetClose').onclick = () => ($('#sheet').hidden = true); $('.sheet-back').onclick = () => ($('#sheet').hidden = true);

// ---------------- Live stats ----------------
async function pollStats() {
  const panel = $('#stats'); const lines = [];
  for (const p of peers.values()) {
    let rep; try { rep = await p.pc.getStats(); } catch { continue; }
    const now = performance.now(); const st = p.stats; const o = {}; let pair, codecs = {}, locals = {};
    rep.forEach((r) => {
      if (r.type === 'codec') codecs[r.id] = r.mimeType?.replace('video/', '');
      if (r.type === 'local-candidate') locals[r.id] = r;
      if (r.type === 'outbound-rtp' && r.kind === 'video') o.out = r;
      if (r.type === 'inbound-rtp' && r.kind === 'video') o.in = r;
      if (r.type === 'candidate-pair' && (r.state === 'succeeded' && (r.nominated || r.selected))) pair = r;
    });
    const dt = st.t ? (now - st.t) / 1000 : 0; const mbps = (cur, prev) => (dt && prev != null ? ((cur - prev) * 8) / dt / 1e6 : 0);
    const outMbps = o.out ? mbps(o.out.bytesSent, st.sent) : 0, inMbps = o.in ? mbps(o.in.bytesReceived, st.recv) : 0;
    st.t = now; st.sent = o.out?.bytesSent; st.recv = o.in?.bytesReceived;
    const rtt = pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null;
    let loss = 0; if (o.in) { const tot = o.in.packetsReceived + o.in.packetsLost; loss = tot ? (o.in.packetsLost / tot) * 100 : 0; const dl = o.in.packetsLost - (st.lost ?? o.in.packetsLost); st.lost = o.in.packetsLost; st.recentLoss = dl; }
    const type = pair ? locals[pair.localCandidateId]?.candidateType : null;
    const level = rtt == null ? '' : rtt > 300 || (st.recentLoss || 0) > 30 ? 'poor' : rtt > 150 || (st.recentLoss || 0) > 8 ? 'fair' : 'good';
    const tl = tiles.get(p.id);
    if (tl) { tl.el.querySelector('.qdot').className = 'qdot ' + level; tl.el.querySelector('.qbadge').textContent = o.in?.frameHeight && p.state.cam !== false ? `${o.in.frameHeight}p` : ''; }
    lines.push(`<b>${p.name}</b><span>↑ ${outMbps.toFixed(1)} Mbps ${o.out ? `${o.out.frameWidth || '–'}×${o.out.frameHeight || '–'}@${Math.round(o.out.framesPerSecond || 0)} ${codecs[o.out.codecId] || ''}${o.out.qualityLimitationReason && o.out.qualityLimitationReason !== 'none' ? ' · ⚠ ' + o.out.qualityLimitationReason : ''}` : ''}</span>` +
      `<span>↓ ${inMbps.toFixed(1)} Mbps ${o.in ? `${o.in.frameWidth || '–'}×${o.in.frameHeight || '–'}@${Math.round(o.in.framesPerSecond || 0)}` : ''}</span>` +
      `<span>RTT ${rtt ?? '–'} ms · loss ${loss.toFixed(1)}% · ${type === 'relay' ? t('relay') : t('direct')}</span>`);
  }
  if (!panel.hidden) panel.innerHTML = lines.join('') || '<span>—</span>';
}

// ---------------- boot ----------------
async function boot() {
  const m = location.pathname.match(/^\/r\/([a-z0-9-]+)/i);
  if (m && S.name) startLobby(cleanRoom(m[1]));
  else if (m) { // need a name first: reuse lobby, which has a name field
    startLobby(cleanRoom(m[1]));
  } else startHome();
}
addEventListener('popstate', () => { if (!$('#call').hidden) return; boot(); });
addEventListener('pagehide', () => { try { S.ws?.close(); } catch {} });
boot();
