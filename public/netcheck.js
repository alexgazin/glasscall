// The short check of the connection in the lobby (loaded there, after the camera). A few hundred bytes: five pings over the very socket path a call uses, and one question to the public STUN servers a call uses anyway.
// It never needs relay (TURN) credentials: those are for people who sit in a room (/api/ice), so whether the relay works is only known after joining, and the page says so. It does not measure the internet's speed and does not claim to.
export const STR = {
  ru: {
    ncOk: 'В~порядке', ncSlow: 'Медленная', ncMaybe: 'Могут быть помехи', ncNo: 'Нет связи',
    ncSrv: 'Glass отвечает быстро: {ms}~мс', ncSrvMid: 'Glass отвечает с~задержкой: {ms}~мс. Разговор получится, но~с~паузами', ncSrvNo: 'Glass не~отвечает. Проверьте интернет; войти можно попробовать всё~равно',
    ncWay: 'Прямой путь к~собеседнику открыт', ncWayNo: 'Прямой путь, похоже, закрыт этой сетью. Glass попробует обходной, это станет ясно после входа. Не~вышло? Попробуйте мобильный интернет',
    ncCam: 'Камера работает', ncCamOff: 'Камера выключена', ncCamNo: 'Камеры нет или к~ней нет доступа', ncMic: 'Микрофон вас слышит', ncMicSay: 'Скажите что‑нибудь: микрофон пока молчит', ncMicOff: 'Микрофон выключен', ncMicNo: 'Микрофона нет или к~нему нет доступа',
    ncNote: 'Скорость интернета здесь не~измеряется, чтобы не~тратить трафик.', ncAgain: 'Проверить снова',
  },
  en: {
    ncOk: 'Fine', ncSlow: 'Slow', ncMaybe: 'May have trouble', ncNo: 'No connection',
    ncSrv: 'Glass answers quickly: {ms} ms', ncSrvMid: 'Glass answers with a delay: {ms} ms. You can talk, with pauses', ncSrvNo: 'Glass does not answer. Check the internet; you can still try to join',
    ncWay: 'The direct way to the other person is open', ncWayNo: 'This network seems to close the direct way. Glass will try a way around, which shows after joining. No luck? Try mobile data',
    ncCam: 'The camera works', ncCamOff: 'The camera is off', ncCamNo: 'No camera, or no access to it', ncMic: 'The microphone hears you', ncMicSay: 'Say something: the microphone is silent so far', ncMicOff: 'The microphone is off', ncMicNo: 'No microphone, or no access to it',
    ncNote: 'The speed of the internet is not measured here, to save your traffic.', ncAgain: 'Check again',
  },
};
function server(ms, stop) { // median of five answers over a WebSocket of its own (no room is joined), or null
  return new Promise((resolve) => {
    let ws, at = 0; const got = [], end = () => { clearTimeout(to); try { ws.onclose = ws.onmessage = null; ws.close(); } catch {} got.sort((a, b) => a - b); resolve(got.length ? Math.round(got[got.length >> 1]) : null); }, to = setTimeout(end, ms); stop.push(end);
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return end(); }
    const ping = () => { at = performance.now(); try { ws.send('{"type":"ping"}'); } catch { end(); } };
    ws.onopen = ping; ws.onclose = end; ws.onmessage = () => { got.push(performance.now() - at); if (got.length >= 5) end(); else setTimeout(ping, 60); };
  });
}
function direct(iceServers, ms, stop) { // does an address of ours come back from outside over UDP: true | false (nothing came back in time: UDP is most likely blocked) | null (cannot tell)
  return new Promise((resolve) => {
    let pc, err = false; const end = (v) => { clearTimeout(to); try { pc.onicecandidate = pc.onicecandidateerror = null; pc.close(); } catch {} resolve(v); }, to = setTimeout(() => end(false), ms); stop.push(() => end(null));
    try {
      pc = new RTCPeerConnection({ iceServers }); pc.createDataChannel('x'); pc.onicecandidateerror = () => { err = true; };
      pc.onicecandidate = (e) => { const c = e.candidate; if (!c) return end(err ? false : null); if (/ typ srflx /.test(c.candidate)) end(true); };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => end(null));
    } catch { end(null); }
  });
}
export function check(iceServers) { // -> { done: Promise<{ rtt, way }>, cancel }
  const stop = []; return { done: Promise.all([server(4500, stop), direct(iceServers, 4000, stop)]).then(([rtt, way]) => ({ rtt, way })), cancel: () => stop.splice(0).forEach((f) => f()) };
}
export const verdict = ({ rtt, way }) => (rtt == null ? 'ncNo' : rtt > 350 ? 'ncSlow' : way === false ? 'ncMaybe' : 'ncOk');
export function lines({ rtt, way }, m) { // [state, key, vars]: state 1 fine, 0 worth a look
  const out = [rtt == null ? [0, 'ncSrvNo'] : rtt > 350 ? [0, 'ncSrvMid', { ms: rtt }] : [1, 'ncSrv', { ms: rtt }]];
  if (way === true) out.push([1, 'ncWay']); else if (way === false && rtt != null) out.push([0, 'ncWayNo']); // (null: this browser does not tell, so nothing is claimed)
  out.push(!m.camOn ? [1, 'ncCamOff'] : m.cam ? [1, 'ncCam'] : [0, 'ncCamNo'], !m.mic ? [0, 'ncMicNo'] : !m.micOn ? [1, 'ncMicOff'] : m.heard ? [1, 'ncMic'] : [0, 'ncMicSay']); return out;
}
