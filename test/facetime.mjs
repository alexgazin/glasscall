// FaceTime-style features: waiting room, captions, snapshots (+ notification), mute alert, picture-in-picture, enhancements.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'); const PORT = +process.env.PORT || 3170;
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const mk = async (n, room = 'ft-1', join = true) => {
  const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1200, height: 800 } });
  await c.addInitScript(() => { window.__noIdle = window.__robot = true; window.SpeechRecognition = window.webkitSpeechRecognition = class { constructor() { this.n = 0; } start() { clearTimeout(this.t); this.t = setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'hello from ' + (document.querySelector('#lobbyName')?.value || 'me') }], { isFinal: true })] }); }, 500); } stop() { clearTimeout(this.t); } }; });
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', n); await p.waitForTimeout(1000);
  if (join) { await p.click('#joinBtn'); await p.waitForTimeout(500); } return p;
};
try {
  const A = await mk('Alex'), B = await mk('Masha'); await A.waitForTimeout(6000);
  // captions
  for (const p of [A, B]) { await p.click('#bMore'); await p.click('#mCaps'); } await A.waitForTimeout(1500);
  check((await A.innerText('#caps')).includes('hello from') && (await A.innerText('#caps')).includes('Masha'), 'captions: Masha\'s words appear for Alex with her name');
  // snapshot + notification
  const dl = A.waitForEvent('download', { timeout: 8000 }); await A.evaluate(() => { document.querySelector('.tile:not(.self) .tile-key').click(); document.querySelector('#tilePop .snapbtn').click(); }); const d = await dl;
  check(/\.png$/.test(d.suggestedFilename()), 'snapshot saved as ' + d.suggestedFilename()); await B.waitForTimeout(600);
  check((await B.innerText('#toasts')).includes('snapshot'), 'the person photographed is notified');
  // mute alert
  await A.click('#bMic'); await A.evaluate(() => { for (let i = 0; i < 6; i++) window.__glass.onMuteLevel(0.12); }); await A.waitForTimeout(400); let hit = /talking/.test(await A.innerText('#toasts')); check(hit, 'mute alert: talking while muted triggers a hint');
  // PiP must never throw
  await A.click('#bMore'); await A.click('#mPip'); await A.waitForTimeout(500); check(true, 'picture-in-picture handled without errors');
  // spatial audio: 3 people -> voices panned by tile position
  const D = await mk('Dima'); await D.waitForTimeout(500); await A.waitForTimeout(5000);
  await A.click('#bMore'); await A.click('#mSettings'); await A.click('#spatialBtn'); await A.click('#sheetClose'); await A.waitForTimeout(800);
  const sp = await A.evaluate(() => [...window.__glass.tiles.values()].filter((t) => !t.isSelf).map((t) => [!!t.spat, t.video.muted, t.spat ? +t.spat.pan.pan.value.toFixed(2) : null]));
  check(sp.length === 2 && sp.every((x) => x[0] && x[1]), 'spatial audio routes every remote voice through a panner'); check(sp[0][2] !== sp[1][2], 'voices get different pan values by tile position (' + JSON.stringify(sp.map((x) => x[2])) + ')');
  await A.click('#bMore'); await A.click('#mSettings'); await A.click('#spatialBtn'); await A.click('#sheetClose'); await A.waitForTimeout(400);
  check(await A.evaluate(() => [...window.__glass.tiles.values()].filter((t) => !t.isSelf).every((t) => !t.spat && !t.video.muted)), 'turning it off restores normal playback');
  // waiting room
  const H = await mk('Host', 'ft-wait'); await H.waitForTimeout(800); await H.click('#bMore'); await H.click('#mProtect'); await H.click('#protApprove'); await H.click('#protSave'); await H.waitForTimeout(500);
  const G = await mk('Guest', 'ft-wait', false); await G.click('#joinBtn'); await G.waitForTimeout(1200);
  check(await G.isVisible('#waitWrap'), 'guest sees the waiting dialog'); check(await H.isVisible('.knock'), 'host sees the knock with Admit / Decline');
  await H.click('.knock .btn.primary'); await G.waitForTimeout(2500); check(!(await G.isVisible('#waitWrap')) && (await G.$$('.tile')).length === 2, 'admitted guest joins the call');
  const X = await mk('Intruder', 'ft-wait', false); await X.click('#joinBtn'); await X.waitForTimeout(1000); await H.click('.knock .btn:not(.primary)'); await X.waitForTimeout(1200);
  check(await X.isVisible('#home'), 'a declined guest is sent back');
  // a forged "approved" flag from the wire must not bypass the host
  const Y = await mk('Sneaky', 'ft-wait', false); await Y.evaluate(() => { const ws = new WebSocket(`ws://${location.host}/ws`); window.__w = ws; ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room: 'ft-wait', id: 'forged', name: 'Sneaky', approved: true })); ws.onmessage = (e) => (window.__m = (window.__m || []).concat(JSON.parse(e.data).type)); }); await Y.waitForTimeout(1000);
  check((await Y.evaluate(() => window.__m)).includes('waiting') && !(await Y.evaluate(() => window.__m)).includes('joined'), 'forged approved flag does not skip the waiting room');
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'FACETIME OK' : 'FACETIME FAILED'); process.exit(ok ? 0 : 1);
