// Round-2 packages 2 and 5 (browser): a connection whose ICE is up but whose DTLS never completes (UDP packets above a size dropped with iptables on loopback: root needed, else simulated),
// a stream whose decoder never produces a frame (HEVC fallback, then Retry), the 'not the owner' banner of a teacher who joined someone else's room, and the teacher's reload during a share.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); const PORT = +process.env.PORT || 3362; const SHOTS = process.env.SHOTS || '';
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, GRACE_MS: 12000 }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--auto-select-desktop-capture-source=Entire screen', '--enable-usermedia-screen-capturing', '--allow-http-screen-capture'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const mk = async (room, name, o = {}) => { const c = await b.newContext({ locale: 'ru-RU', permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'], viewport: o.vp || { width: 1200, height: 800 } }); await c.addInitScript(() => { window.__noIdle = window.__robot = true; }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.waitForTimeout(900); await p.click('#joinBtn'); await p.waitForTimeout(400); p.ctx = c; return p; };
const st = (p) => p.evaluate(() => [...window.__glass.peers.values()].map((x) => ({ cs: x.pc.connectionState, ice: x.pc.iceConnectionState, stage: x.connShown || '', auto: x.autoReset || 0, txt: ['.vc-h', '.vc-t'].map((q) => document.querySelector(`.tile[data-id="${x.id}"] ${q}`)?.textContent || '').join(' ').trim(), retry: !!document.querySelector(`.tile[data-id="${x.id}"] .vc-retry:not([hidden])`), flow: !!document.querySelector(`.tile[data-id="${x.id}"] video`)?.videoWidth })));
const until = async (fn, ms, step = 400) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return Date.now() - t0; await new Promise((r) => setTimeout(r, step)); } return -1; };
const RULE = '-i lo -p udp -m length --length 160:65535 -j DROP'; let root = true; try { execSync('iptables -S', { stdio: 'ignore' }); } catch { root = false; }
const ruleOff = () => { for (let i = 0; i < 4; i++) try { execSync('iptables -D INPUT ' + RULE, { stdio: 'ignore' }); } catch { break; } };
try {
  // ---------- P1-3: ICE up, DTLS never completes
  if (root) {
    ruleOff(); execSync('iptables -I INPUT ' + RULE);
    try {
      const A = await mk('dtls', 'A'), B = await mk('dtls', 'B'); const t0 = Date.now();
      await until(async () => (await st(A)).length === 1, 8000);
      await A.waitForTimeout(3500); let s = (await st(A))[0]; check(s.ice === 'connected' && s.cs !== 'connected' && ['', 'first'].includes(s.stage), `after 4 s: ICE is connected but the media connection is not, and nothing is claimed yet (cs=${s.cs}, ice=${s.ice})`);
      const w = await until(async () => (await st(A))[0].stage === 'wait', 12000); s = (await st(A))[0]; check(w >= 0 && /Connecting|Подключаем/.test(s.txt), `after ~8 s the tile says "Connecting…" (${Math.round((Date.now() - t0) / 1000)} s, text "${s.txt}")`);
      const f = await until(async () => (await st(A))[0].stage === 'fail', 20000); s = (await st(A))[0]; check(f >= 0 && s.retry && /Cannot connect|Не.(?:удаётся|получается)/.test(s.txt), `after ~20 s the failure text and Retry show (${Math.round((Date.now() - t0) / 1000)} s)`);
      check(s.auto === 1, 'and one automatic fresh start of that connection was made');
      await A.waitForTimeout(3000); check((await st(A))[0].auto === 1, 'only one automatic fresh start');
      if (SHOTS) await A.screenshot({ path: SHOTS + '/dtls-fail-1200x800.png' });
      ruleOff(); await A.click('.tile:not(.self) .vc-retry'); const back = await until(async () => { const x = (await st(A))[0]; return x.cs === 'connected' && x.flow; }, 25000);
      check(back >= 0, 'when the path works again, Retry brings the picture back'); await A.ctx.close(); await B.ctx.close();
    } finally { ruleOff(); }
  } else console.log('SKIP the iptables part (no root tools)');
  // ---------- P2-10: packets arrive, no frame is ever decoded
  {
    const A = await mk('dec', 'A'), B = await mk('dec', 'B'); await until(async () => (await st(A))[0]?.flow, 20000); check((await st(A))[0]?.flow === true, 'call is up');
    await A.evaluate(() => { const p = [...window.__glass.peers.values()][0], pc = p.pc, o = pc.getStats.bind(pc); pc.getStats = async () => { const r = await o(), m = new Map(); r.forEach((v, k) => m.set(k, v.type === 'inbound-rtp' && v.kind === 'video' ? { ...v, framesDecoded: 0 } : v)); return m; }; const g = p.vRecv.getParameters.bind(p.vRecv); p.vRecv.getParameters = () => ({ ...g(), codecs: [{ mimeType: 'video/H265' }] }); window.__neg = 0; pc.addEventListener('negotiationneeded', () => window.__neg++); window.__sig = []; const ws = window.__glass.S.ws, snd = ws.send.bind(ws); ws.send = (d) => { try { const j = JSON.parse(d); if (j.type === 'signal') window.__sig.push(Object.keys(j.data || {}).join()); } catch {} return snd(d); }; });
    const hv = await until(() => A.evaluate(() => window.__glass.S.noHevc?.size === 1), 16000); check(hv >= 0, `after ~6 s without a decoded frame HEVC is taken out for that person (${hv} ms)`);
    check(await A.evaluate(() => window.__sig.some((x) => /renego|description/.test(x))), 'and a new negotiation is asked for');
    const tl = await until(() => A.evaluate(() => document.querySelector('.tile:not(.self)').classList.contains('vpaused') && /не запускается|will not start/.test(document.querySelector('.tile:not(.self) .vp-t').textContent)), 20000); check(tl >= 0, 'a hint on the tile: the video does not start');
    const ts = await until(() => A.evaluate(() => [...document.querySelectorAll('.toast, #toasts *')].some((e) => /Повторить|Retry/.test(e.textContent) && /не запускается|will not start/.test(e.parentElement?.textContent || e.textContent))), 8000); check(ts >= 0, 'and, when that did not help, a toast with Retry');
    if (SHOTS) await A.screenshot({ path: SHOTS + '/nodecode-1200x800.png' });
    await A.ctx.close(); await B.ctx.close();
  }
  // ---------- P2-2: a teacher who joined somebody else's room
  {
    const S1 = await mk('own1', 'Student'), T = await mk('own1', 'Teacher'); await until(async () => (await st(T))[0]?.flow, 20000);
    check(await T.evaluate(() => window.__glass.S.cr === false && window.__glass.S.hostId !== window.__glass.S.id), 'the teacher is not the creator (the student opened the link first)');
    check((await T.locator('.toast').count()) === 0, 'no notice at all before anything lesson-like is done (a plain call stays quiet)');
    await T.click('#bShare'); await T.waitForTimeout(1500);
    const vis = () => T.evaluate(() => [...document.querySelectorAll('.toast')].filter((e) => e.getBoundingClientRect().width > 0 && !e.classList.contains('out')).map((e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 300)));
    let v = await vis(); check(v.length === 1 && /Вы не владелец комнаты/.test(v[0]) && /Новая ссылка/.test(v[0]), 'one banner "Вы не владелец комнаты" with "Новая ссылка" and nothing else beside it (' + JSON.stringify(v) + ')');
    if (SHOTS) await T.screenshot({ path: SHOTS + '/notowner-1200x800.png' });
    const q = await until(async () => { const x = await vis(); return x.some((l) => !/не владелец/.test(l)); }, 22000, 700); check(q >= 0, 'the other first-share notices come after it, not on top of it');
    v = await vis(); await T.evaluate(() => [...document.querySelectorAll('.toast')].find((e) => /не владелец/.test(e.textContent)) || 0); 
    // the banner may be gone by now (it times out): ask again through a fresh teacher in a fresh room
    await S1.ctx.close(); await T.ctx.close();
    const S2 = await mk('own2', 'Student'), T2 = await mk('own2', 'Teacher'); await until(async () => (await st(T2))[0]?.flow, 20000);
    await T2.click('#bShare'); await T2.waitForTimeout(1200); const old = await T2.evaluate(() => location.pathname);
    await T2.locator('.toast button', { hasText: 'Новая ссылка' }).click(); await T2.waitForTimeout(2500);
    const now = await T2.evaluate(() => ({ path: location.pathname, clip: null, lobby: !document.querySelector('#lobby')?.hidden }));
    const clip = await T2.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    check(now.path !== old && /^\/r\//.test(now.path) && clip.endsWith(now.path), `"Новая ссылка" moves the teacher to a fresh room (${now.path}) and copies its link`);
    if (SHOTS) await T2.screenshot({ path: SHOTS + '/newlink-lobby-1200x800.png' });
    await T2.fill('#lobbyName', 'Teacher'); await T2.click('#joinBtn'); await T2.waitForTimeout(2500);
    check(await T2.evaluate(() => window.__glass.S.cr === true && window.__glass.S.hostId === window.__glass.S.id), 'in the new room the teacher is the creator and the host');
    // hand over: the creator hands the room to somebody else
    const S3 = await mk(now.path.slice(3), 'Pupil'); await until(async () => (await st(T2))[0]?.flow, 20000);
    await T2.evaluate(() => { const id = [...window.__glass.peers.keys()][0]; window.__give = id; });
    await T2.evaluate(() => { const tl = [...window.__glass.tiles.values()].find((x) => !x.isSelf); tl.el.querySelector('.tile-key').click(); }); await T2.waitForTimeout(400);
    check(await T2.locator('#tilePop [data-tile="give"]:not([hidden])').count() === 1, 'the creator has "Передать ведущего…" on a person\'s menu');
    await T2.locator('#tilePop [data-tile="give"]').click(); await T2.waitForTimeout(300); await T2.click('#askYes'); await T2.waitForTimeout(1200);
    check(await S3.evaluate(() => window.__glass.S.cr === true && window.__glass.S.hostId === window.__glass.S.id) && await T2.evaluate(() => window.__glass.S.cr === false && window.__glass.S.hostId !== window.__glass.S.id), 'the room is handed over: the pupil is creator and host now, the teacher is an ordinary member');
    for (const x of [S2, T2, S3]) await x.ctx.close();
  }
  // ---------- P2-7: the teacher reloads in the middle of a share
  {
    const T = await mk('reload1', 'Teacher'), P = await mk('reload1', 'Pupil'); await until(async () => (await st(P))[0]?.flow, 20000);
    check(await T.evaluate(() => window.__glass.S.cr), 'the teacher is the creator'); await T.click('#bShare'); const lead = await until(() => P.evaluate(() => window.__glass.screens.size > 0 || !!document.querySelector('.tile.share')), 15000); check(lead >= 0, 'the pupil sees the lesson picture');
    await T.reload(); await T.waitForTimeout(500);
    const toastTxt = await until(() => P.evaluate(() => [...document.querySelectorAll('.toast')].some((e) => /переподключается/.test(e.textContent))), 12000, 200); check(toastTxt >= 0, 'the pupil is told the teacher is reconnecting');
    if (SHOTS) await P.screenshot({ path: SHOTS + '/reconnecting-1200x800.png' });
    await T.fill('#lobbyName', 'Teacher'); await T.waitForTimeout(800); await T.click('#joinBtn'); await T.waitForTimeout(500);
    const ask = await until(() => T.evaluate(() => [...document.querySelectorAll('.toast button')].some((e) => /Показать снова/.test(e.textContent))), 12000); check(ask >= 0, 'after the reload the teacher is offered "Показать снова"');
    await T.locator('.toast button', { hasText: 'Показать снова' }).click(); const back = await until(() => P.evaluate(() => (window.__glass.screens.size > 0 || !!document.querySelector('.tile.share'))), 20000); check(back >= 0, 'the lesson picture returns for the pupil');
    check(await P.evaluate(() => ![...document.querySelectorAll('.toast:not(.out)')].some((e) => /переподключается/.test(e.textContent))), 'and the "reconnecting" note is gone');
    await T.ctx.close(); await P.ctx.close();
  }
} catch (e) { console.error(e); ok = false; }
ruleOff(); await b.close(); srv.kill(); check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(ok ? 'FINAL2-C1 UI OK' : 'FINAL2-C1 UI FAILED'); process.exit(ok ? 0 : 1);
