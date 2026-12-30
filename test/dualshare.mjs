// The presenter's face stays on air while the screen is shared (protocol 5): the screen goes on a line of its own (mesh: a 4th m-line), the camera never leaves its line.
//   node test/dualshare.mjs            -> everything
//   node test/dualshare.mjs mesh old   -> only these parts (mesh old resil seen budget weak)
// mesh   : viewer has BOTH a live face tile and a live, large screen tile; the camera never stops when a share starts or ends (no renegotiation, same track, no frame gap); the presenter's camera toggles while sharing;
//          a third person joining mid-share gets both; the presenter sees every face; the drawing layer sits on the screen tile.
// old    : a page of the previous version (whole old client, served by the test) next to the new ones: it sees the share as before (screen instead of the face), the others see both; and the other way round.
// resil  : ICE restart, a lost socket and a rebuilt connection keep both streams (and the 4th line).
// seen   : a screen that does not arrive: words at the viewer and at the presenter, and it comes back.
// budget : the uplink rules while presenting (face <= 540p / 600 kbit/s, the screen gets the budget with maintain-resolution, idle share line switched off).
// weak   : the link is squeezed while sharing: the face degrades first, the screen stays readable (needs root + tc, else skipped).
// The SFU side (4+ people, the track 'sharev') is in test/sfu.mjs local.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process';
import { oldAmbient } from './annot-lib.mjs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3201; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-select-desktop-capture-source=Entire', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const until = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return Date.now() - t0; await wait(step); } return -1; };
let oldFiles = null; const oldPage = () => (oldFiles ||= { app: sh('git show da7338a:public/app.js'), html: sh('git show da7338a:public/index.html'), css: sh('git show da7338a:public/styles.css') });
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, stub = true, old = false, shareW = 1920, shareH = 1080, touch = false, noise = false } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(([w, h, n]) => { window.__noIdle = window.__robot = true; window.__shareW = w; window.__shareH = h; window.__shareNoise = n; }, [shareW, shareH, noise]); if (stub) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  if (old) { const o = oldPage(); await p.route('**/ambient.js*', oldAmbient); await p.route('**/app.js*', (r) => r.fulfill({ body: o.app, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: o.css, contentType: 'text/css; charset=utf-8' })); await p.route(`**/r/${room}`, (r) => r.fulfill({ body: o.html, contentType: 'text/html; charset=utf-8' })); }
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.nm = name; p.ctx = ctx; return p;
};
const idOf = (p) => p.evaluate(() => window.__glass.S.id);
const faceSel = (id) => `#grid .tile[data-id="${id}"]`, SCREEN = '#grid .tile.screen';
const nFrames = (p, sel) => p.evaluate((s) => document.querySelector(s + ' video')?.getVideoPlaybackQuality().totalVideoFrames ?? -1, sel);
const flowing = async (p, sel, ms = 1500, min = 6) => { const a = await nFrames(p, sel); await wait(ms); const c = await nFrames(p, sel); return a >= 0 && c - a >= min; };
const vsize = (p, sel) => p.evaluate((s) => { const v = document.querySelector(s + ' video'); return v ? [v.videoWidth, v.videoHeight] : [0, 0]; }, sel);
const sampler = (p, sel) => p.evaluate((s) => { const g = (window.__gap = { last: -1, t: performance.now(), max: 0, on: true }); g.id = setInterval(() => { const v = document.querySelector(s + ' video'); const n = v ? v.getVideoPlaybackQuality().totalVideoFrames : 0, now = performance.now(); if (n !== g.last) { if (g.last >= 0 && n > 0) g.max = Math.max(g.max, now - g.t); g.t = now; g.last = n; } else if (n > 0) g.max = Math.max(g.max, now - g.t); }, 40); }, sel);
const gap = (p) => p.evaluate(() => { const g = window.__gap; clearInterval(g.id); return Math.round(g.max); });
const lines = (p) => p.evaluate(() => [...window.__glass.peers.values()].map((x) => ({ n: x.pc.getTransceivers().length, dual: x.dual, v: x.v, cam: x.vSender?.track?.kind, camId: x.vSender?.track?.id || null, sh: x.shSender?.track?.id || null, offer: (x.pc.localDescription?.sdp.match(/^o=.*$/m) || [''])[0], gen: x.gen })));
const tilesOf = (p) => p.evaluate(() => [...document.querySelectorAll('#grid .tile')].map((t) => ({ id: t.dataset.id, cls: t.className })));
const share = async (p, on) => { const live = await p.evaluate(() => window.__glass.S.sharing); if (live !== on) await p.click('#bShare'); await until(() => p.evaluate((o) => window.__glass.S.sharing === o, on), 6000); };
const rect = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }, sel);
const inter = (a, c) => a[0] < c[2] - 1 && a[2] > c[0] + 1 && a[1] < c[3] - 1 && a[3] > c[1] + 1;
const close = async (...ps) => { for (const p of ps) await p.ctx.close().catch(() => {}); };

async function meshPart() {
  console.log('--- mesh: the presenter\'s face and the screen at the same time');
  const A = await mk('Маша', 'ds-mesh'), B = await mk('Петя', 'ds-mesh'); const aid = await idOf(A), bid = await idOf(B); await wait(3500);
  const l0 = await lines(A), lb = await lines(B);
  check(l0[0].n === 4 && lb[0].n === 4 && l0[0].dual && lb[0].dual, `two new pages: the pair has 4 m-lines (mic, camera, screen sound, screen picture) on both sides (${l0[0].n}/${lb[0].n}), the screen goes on its own line`);
  check(await flowing(B, faceSel(aid)), 'before the share: the friend\'s face plays');
  const before = await tilesOf(B); check(!before.some((t) => /screen/.test(t.cls)), 'no screen tile before anybody presents');
  await sampler(B, faceSel(aid)); const camBefore = l0[0].camId;
  await share(A, true);
  check((await until(() => B.evaluate(() => !!document.querySelector('#grid .tile.screen.lead')), 8000)) >= 0, 'B gets a lead screen tile');
  check((await until(async () => (await vsize(B, SCREEN))[0] >= 1280, 15000)) >= 0, `the screen arrives large (${await vsize(B, SCREEN)})`);
  check(await flowing(B, SCREEN, 2000, 8), 'the screen frames advance');
  check(await flowing(B, faceSel(aid), 1500, 8), 'the presenter\'s FACE still plays at the same time (frames advance)');
  const tb = await tilesOf(B), face = tb.find((t) => t.id === aid);
  check(face && !/share|cam-off/.test(face.cls) && /presenter/.test(face.cls), `the face tile stays a face (not turned into the share): ${face?.cls}`);
  const lr = await rect(B, SCREEN), fr = await rect(B, faceSel(aid)), sr = await rect(B, '.tile.self');
  check(lr && fr && sr && !inter(lr, fr) && !inter(lr, sr) && fr[2] - fr[0] > 80 && fr[3] - fr[1] > 60, `the face is a clear tile beside the screen, not on it (face ${fr[2] - fr[0]}x${fr[3] - fr[1]}, screen ${lr[2] - lr[0]}x${lr[3] - lr[1]})`);
  await wait(2500); const l1 = await lines(A);
  check(l1[0].camId === camBefore && l1[0].sh && l1[0].offer === l0[0].offer && l1[0].n === 4, 'the camera sender kept its track, and nothing was renegotiated (same offer version, still 4 lines)');
  check((await A.evaluate(() => { const me = document.querySelector('.tile.self'); return !me.classList.contains('cam-off') && me.querySelector('video').videoWidth > 0; })), 'the presenter\'s own thumbnail shows the camera again (not an initial)');
  check(await A.evaluate(() => !!document.querySelector('#presentCard') && !!document.querySelector('#deskRail .tile.self') && window.__glass.S.videoTrack?.readyState === 'live'), 'the presenter: the lesson panel has their own face tile and the camera stays on air');
  // the camera never stood still across the start of the share, and does not across its end
  await share(A, false); check((await until(() => B.evaluate(() => !document.querySelector('#grid .tile.screen')), 6000)) >= 0, 'stopping the share removes the screen tile'); await wait(2500);
  const g = await gap(B); check(g < 1000, `B's picture of the presenter's face never stood still while the share started and stopped (longest gap between frames ${g} ms)`);
  check(await flowing(B, faceSel(aid), 1500, 8), 'the face goes on after the share ends'); await share(A, true); await until(async () => (await tilesOf(B)).some((t) => /screen/.test(t.cls)) && (await flowing(B, SCREEN, 1000, 4)), 12000);
  // camera off / on while presenting
  await A.click('#bCam'); check((await until(() => B.evaluate((id) => document.querySelector(`#grid .tile[data-id="${id}"]`).classList.contains('cam-off'), aid), 6000)) >= 0, 'camera off while presenting: the face tile shows the initial'); check(await flowing(B, SCREEN, 1500, 6), '... and the screen goes on');
  check(!(await B.evaluate(() => document.querySelector('#grid .tile.screen').classList.contains('cam-off'))), 'the screen tile never turns into an initial');
  await A.click('#bCam'); check((await until(async () => !(await B.evaluate((id) => document.querySelector(`#grid .tile[data-id="${id}"]`).classList.contains('cam-off'), aid)) && (await flowing(B, faceSel(aid), 1000, 5)), 9000)) >= 0, 'camera on again: the face is back');
  // third person mid-share
  const C = await mk('Катя', 'ds-mesh', { viewport: { width: 1100, height: 760 } }); await wait(4000);
  check((await until(async () => (await tilesOf(C)).some((t) => /screen/.test(t.cls)) && (await flowing(C, SCREEN, 1200, 5)), 15000)) >= 0 && (await flowing(C, faceSel(aid), 1500, 6)), 'a third person joining mid-share gets both: the screen and the presenter\'s face');
  const ta = await tilesOf(A); check(ta.filter((t) => !/self/.test(t.cls)).length === 2 && (await flowing(A, faceSel(bid), 1500, 5)) && (await flowing(A, faceSel(await idOf(C)), 1500, 5)), 'the presenter sees both other faces live');
  check(!(await A.evaluate(() => !!document.querySelector('.tile.screen'))), 'the presenter has no tile of their own screen (preview card instead)');
  // drawing sits on the screen tile
  const sur = await C.evaluate(() => { const a = window.__glass.an(); const s = a && [...a.surfaces][0]; return s ? { inScreen: !!s.box.closest('.tile.screen'), kind: s.kind } : null; });
  check(sur && sur.inScreen, 'the drawing layer is attached to the screen tile on a viewer');
  // stop: screen goes away everywhere, the faces stay
  await share(A, false);
  check((await until(() => B.evaluate(() => !document.querySelector('#grid .tile.screen')), 6000)) >= 0 && (await until(() => C.evaluate(() => !document.querySelector('#grid .tile.screen')), 6000)) >= 0, 'stopping the share removes the screen tile everywhere');
  check(await flowing(C, faceSel(aid), 1500, 8), 'the face goes on after the share ends');
  // share again, then another window while someone watches
  await share(A, true); check((await until(() => B.evaluate(() => !!document.querySelector('#grid .tile.screen')), 6000)) >= 0 && (await flowing(B, SCREEN, 1500, 6)), 'a second share starts cleanly');
  await A.click('#deskChip').catch(() => {}); await A.click('#dmOther').catch(() => {}); await wait(1500); check(await flowing(B, SCREEN, 1500, 6) && await flowing(B, faceSel(aid), 1200, 5), 'sharing another window keeps the screen and the face');
  // the browser's own stop bar
  await A.evaluate(() => { window.__glass.S.screenTrack.dispatchEvent(new Event('ended')); }); // (what the browser's bar does: the track ends by itself)
  check((await until(() => A.evaluate(() => !window.__glass.S.sharing), 4000)) >= 0 && (await until(() => B.evaluate(() => !document.querySelector('#grid .tile.screen')), 5000)) >= 0, 'the browser\'s own "stop sharing" bar works: the tile goes away');
  check(await flowing(B, faceSel(aid), 1500, 8), 'and the face is still there');
  await close(A, B, C);
}

async function oldPart() {
  console.log('--- the previous client version in the same room');
  const A = await mk('Новая', 'ds-old'), O = await mk('Старый', 'ds-old', { old: true }), B = await mk('Новый', 'ds-old'); const aid = await idOf(A), oid = await idOf(O); await wait(4500);
  check(await O.evaluate(() => !window.__glass.heal === false && !window.__glass.an === false), 'one page is the old client (no protocol 5)');
  const lo = await lines(A); const po = lo.find((x) => x.v === 4 || x.v === 0 || x.v < 5), pn = lo.find((x) => x.v >= 5);
  check(po && po.n === 3 && !po.dual && pn && pn.n === 4 && pn.dual, `new presenter: 3 lines to the old page, 4 to the new one (${lo.map((x) => `v${x.v}:${x.n}`)})`);
  await share(A, true); await wait(1500);
  check((await until(async () => (await tilesOf(O)).some((t) => t.id === aid && /share/.test(t.cls)) && (await flowing(O, faceSel(aid), 1200, 4)), 15000)) >= 0, 'the old page sees the share as before: the one tile turns into the screen, and plays');
  check((await vsize(O, faceSel(aid)))[0] >= 640, `... in a good size (${await vsize(O, faceSel(aid))})`);
  check((await until(async () => (await tilesOf(B)).some((t) => /screen/.test(t.cls)) && (await flowing(B, SCREEN, 1200, 5)) && (await flowing(B, faceSel(aid), 1200, 5)), 15000)) >= 0, 'the new page in the same room sees both the screen and the face');
  const camTr = await A.evaluate(() => { const ps = [...window.__glass.peers.values()]; return ps.map((p) => ({ v: p.v, cam: p.vSender?.track?.id === window.__glass.S.videoTrack?.id, scr: p.vSender?.track?.id === window.__glass.S.screenTrack?.id })); });
  check(camTr.find((x) => x.v < 5).scr && camTr.find((x) => x.v >= 5).cam, 'per peer: the old page\'s camera line carries the screen, the new one\'s still the camera');
  await share(A, false);
  check((await until(async () => !(await tilesOf(O)).some((t) => /share/.test(t.cls)) && (await flowing(O, faceSel(aid), 1500, 5)), 10000)) >= 0, 'the share ends: the old page gets the presenter\'s camera back on the same line');
  // the old page presents
  await O.click('#bShare'); check((await until(async () => (await tilesOf(B)).some((t) => t.id === oid && /share/.test(t.cls) && !/screen/.test(t.cls)) && (await flowing(B, faceSel(oid), 1200, 4)), 15000)) >= 0, 'the old page presents: the new page shows it the old way (the one tile is the screen)');
  check((await until(async () => (await tilesOf(A)).some((t) => t.id === oid && /share/.test(t.cls)), 6000)) >= 0, 'and the other new page too');
  await O.click('#bShare'); check((await until(async () => !(await tilesOf(B)).some((t) => /share/.test(t.cls)), 8000)) >= 0, 'it stops: back to faces');
  await close(A, O, B);
}

async function resilPart() {
  console.log('--- both streams survive an ICE restart, a lost socket and a rebuilt connection');
  const A = await mk('Маша', 'ds-res'), B = await mk('Петя', 'ds-res'); const aid = await idOf(A); await wait(3000); await share(A, true);
  const both = async (ms = 1500) => (await flowing(B, SCREEN, ms, 4)) && (await flowing(B, faceSel(aid), ms, 6));
  check((await until(() => both(1000), 15000)) >= 0, 'both flow');
  await A.evaluate(() => { const g = window.__glass; [...g.peers.values()][0].pc.restartIce(); }); check((await until(() => both(1500), 20000)) >= 0, 'an ICE restart: both keep flowing');
  await A.evaluate(() => window.__glass.S.ws.close()); await wait(2500); check((await until(() => both(1500), 20000)) >= 0 && (await lines(A))[0].n === 4, 'a lost signalling socket: both flow, still 4 lines');
  await B.evaluate(() => { window.__tag = 1; const t = document.querySelector('#grid .tile.screen'); t.__tag = 'orig'; });
  const g0 = (await lines(A))[0].gen; await B.evaluate(() => { [...window.__glass.peers.values()][0].pc.close(); }); // one side's connection dies without a word: the pair is rebuilt from scratch
  const took = await until(async () => (await lines(A))[0].gen > g0 && (await lines(B))[0].gen === (await lines(A))[0].gen && (await both(1200)), 60000, 500);
  const la = await lines(A), lb = await lines(B); check(took >= 0 && la[0].n === 4 && lb[0].n === 4 && la[0].dual && lb[0].dual && la[0].sh && la[0].cam === 'video', `a rebuilt connection (generation ${la[0].gen}) recreates the 4th line and carries both again (${took} ms)`);
  check(await B.evaluate(() => document.querySelector('#grid .tile.screen')?.__tag === 'orig'), 'the screen tile stayed in place through the rebuild');
  await close(A, B);
}

async function seenPart() {
  console.log('--- a screen that does not arrive: words on both sides, and it is brought back');
  const A = await mk('Маша', 'ds-seen'), B = await mk('Петя', 'ds-seen'); await wait(3000); const lab = () => B.evaluate(() => document.querySelector('.scr-lab')?.textContent || ''), said = () => A.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).find((x) => /не.видит ваш экран/.test(x)) || '');
  await A.evaluate(() => { const s = [...window.__glass.peers.values()][0].shSender, f = s.replaceTrack.bind(s); window.__hold = 1; s.replaceTrack = (t) => f(window.__hold ? null : t); }); await share(A, true); // (the encoder of the screen gives nothing)
  const t1 = await until(async () => /Экран пока/.test(await lab()), 15000), t2 = await until(async () => /Петя/.test(await said()), 5000); check(t1 > 5000 && t2 >= 0, `after ${Math.round(t1 / 1000)} s the viewer reads "${await lab()}", the presenter "${await said()}"`);
  await A.evaluate(() => { window.__hold = 0; }); const t3 = await until(async () => !(await lab()) && (await flowing(B, SCREEN, 1000, 3)), 45000); check(t3 >= 0, `the encoder works again: the screen comes back by itself and the words go (${t3} ms)`);
  await wait(12000); check(!(await lab()), 'and none come while it plays'); await A.evaluate(() => clearInterval(window.__shareTimer)); await wait(14000); check(!(await lab()), 'nor while the page stands still'); await close(A, B);
}

async function budgetPart() {
  console.log('--- the uplink budget while presenting');
  const A = await mk('Маша', 'ds-bud'), B = await mk('Петя', 'ds-bud'); const aid = await idOf(A); await wait(3500);
  const enc = (p) => p.evaluate(() => { const x = [...window.__glass.peers.values()][0], c = x.vSender.getParameters(), s = x.shSender.getParameters(), S = window.__glass.S; return { cam: c.encodings[0], camDeg: c.degradationPreference, sh: s.encodings[0], shDeg: s.degradationPreference, hint: S.screenTrack?.contentHint || null, scr: S.screenTrack ? S.screenTrack.getSettings() : null }; });
  await until(async () => (await enc(A)).cam.maxBitrate > 0, 6000); const e0 = await enc(A);
  check(e0.sh.active === false, 'before a share the screen line is switched off (it reserves no bits)'); check(e0.cam.maxBitrate > 1.2e6, `the camera has the whole budget before (${Math.round(e0.cam.maxBitrate / 1000)} kbit/s)`);
  await share(A, true); await wait(3000); const e1 = await enc(A);
  check(e1.cam.maxBitrate <= 600000 && e1.cam.maxBitrate >= 250000 && e1.cam.scaleResolutionDownBy >= 1.9, `presenting: the camera shrinks to a face (${Math.round(e1.cam.maxBitrate / 1000)} kbit/s, scale ${e1.cam.scaleResolutionDownBy.toFixed(1)})`);
  check(e1.sh.active === true && e1.sh.maxBitrate >= 1.2e6 && e1.sh.maxBitrate <= 5e6 && e1.shDeg === 'maintain-resolution', `the screen gets ${Math.round(e1.sh.maxBitrate / 1000)} kbit/s with maintain-resolution`);
  check(e1.sh.scaleResolutionDownBy === 1 && e1.sh.maxFramerate === 30 && e1.hint === 'detail', `a 1080p screen goes native (scale ${e1.sh.scaleResolutionDownBy}), up to ${e1.sh.maxFramerate} fps, track hint ${e1.hint}`);
  check(e1.sh.maxBitrate > e1.cam.maxBitrate * 3, 'the screen has several times the budget of the face');
  check((await A.evaluate(() => { const x = [...window.__glass.peers.values()][0]; return x.vSender.getParameters().encodings[0].priority; })) === 'low', 'the face gets the lower priority in the browser\'s bitrate split');
  const big = await mk('Маша2', 'ds-bud2', { shareW: 3840, shareH: 2160 }); const big2 = await mk('Петя2', 'ds-bud2'); await wait(3000); await share(big, true); await wait(2500);
  const e2 = await enc(big); check(e2.sh.scaleResolutionDownBy >= 1.4 && e2.sh.maxBitrate > e1.sh.maxBitrate && e2.sh.maxBitrate <= 5e6, `a 4K screen is sent at most 2560 px wide (scale ${e2.sh.scaleResolutionDownBy.toFixed(2)}) with a larger budget (${Math.round(e2.sh.maxBitrate / 1000)} kbit/s)`);
  await share(A, false); await wait(2500); const e3 = await enc(A);
  check(e3.sh.active === false && e3.cam.maxBitrate > 1.2e6 && e3.cam.scaleResolutionDownBy === 1, 'the share ends: the screen line is off again and the camera gets its full budget back');
  // the pure functions
  const pl = await A.evaluate(() => { const g = window.__glass; return g.sharePlan ? [0, 1, 2, 3, 4].map((l) => g.sharePlan(l, 1)) : null; });
  if (pl) check(pl[0].fps === 30 && pl[1].fps === 15 && pl[2].fps === 8 && pl[2].scale === 1 && pl[3].scale > 1 && pl[4].scale > pl[3].scale && pl.every((x) => x.short >= 700 - 1), `the ladder of the screen: frame rate first (${pl.map((x) => x.fps)}), then size (${pl.map((x) => x.scale.toFixed(2))}), never below 720p`);
  await close(A, B, big, big2);
}

async function weakPart() {
  console.log('--- a weak link while presenting: the face gives way first, the text stays readable');
  const RATE = process.env.RATE || '1500kbit', LOSS = Number(process.env.LOSS || 0.01);
  const shape = { on() { sh('tc qdisc add dev lo root handle 1: htb default 10 r2q 1000'); sh('tc class add dev lo parent 1: classid 1:10 htb rate 10gbit'); sh(`tc class add dev lo parent 1: classid 1:20 htb rate ${RATE} ceil ${RATE}`); sh('tc qdisc add dev lo parent 1:20 handle 20: pfifo limit 60'); sh('tc filter add dev lo protocol ip parent 1: prio 1 u32 match ip protocol 17 0xff flowid 1:20'); if (LOSS > 0) sh(`iptables -I INPUT -i lo -p udp -m statistic --mode random --probability ${LOSS} -j DROP`); },
    off() { try { sh('tc qdisc del dev lo root'); } catch {} try { if (LOSS > 0) sh(`iptables -D INPUT -i lo -p udp -m statistic --mode random --probability ${LOSS} -j DROP`); } catch {} } };
  try { shape.on(); shape.off(); } catch (e) { shape.off(); console.log('SKIP weak: cannot shape loopback traffic here (' + String(e.message).split('\n')[0] + ')'); return; }
  const A = await mk('Маша', 'ds-weak', { noise: true, shareW: 1280, shareH: 720 }), B = await mk('Петя', 'ds-weak'); const aid = await idOf(A); await wait(3500); await share(A, true); await wait(9000);
  const probe = (p) => p.evaluate(async () => { const x = [...window.__glass.peers.values()][0]; const n = window.__glass.net(x.id), sh = x.shn || null; const rep = await x.pc.getStats(); let so = null; const tid = x.shSender.track?.id; let msid; rep.forEach((r) => { if (r.type === 'media-source' && r.trackIdentifier === tid) msid = r.id; }); rep.forEach((r) => { if (r.type === 'outbound-rtp' && r.mediaSourceId === msid) so = r; });
    const c = x.vSender.getParameters().encodings[0]; return { camActive: c.active, camRung: n?.rung ?? null, camPaused: !!n?.paused, camLow: !!n?.low, shLvl: sh ? sh.lvl : 0, shEst: sh ? Math.round(sh.est ?? -1) : 0, shWhy: sh?.why, shNeed: sh ? Math.round(sh.need || 0) : 0, shGood: sh?.good, faceAt: sh?.faceAt || 0, stepAt: sh?.stepAt || 0, shFps: so ? Math.round(so.framesPerSecond || 0) : 0, shW: so?.frameWidth || 0, shBytes: so?.bytesSent || 0, shFpsCap: x.shSender.getParameters().encodings[0].maxFramerate, shScale: x.shSender.getParameters().encodings[0].scaleResolutionDownBy }; });
  const base = await probe(A); check(base.shLvl === 0 && !base.camLow && base.camActive, 'clean link: the screen is at its first step and the face is as planned'); const rows = [];
  shape.on(); console.log(`     squeezed: ${RATE} shared, loss ${LOSS * 100}%`);
  try {
    for (let i = 0; i < 18; i++) { await wait(2500); const r = await probe(A); rows.push(r); if (i % 3 === 2) console.log('     ', JSON.stringify(r)); }
    const last = rows.slice(-4), faceDown = rows.some((r) => r.camLow || r.camPaused || !r.camActive || (r.camRung && r.camRung < 540));
    check(faceDown, 'on the weak link the face goes down first (smaller picture or paused)');
    const L = rows.at(-1), maxLv = Math.max(...rows.map((r) => r.shLvl));
    check(L.faceAt > 0 && (!L.stepAt || L.faceAt <= L.stepAt), `the screen gave up its first frames only after the face had nothing left to give (face ${Math.round(L.faceAt)} ms, screen ${Math.round(L.stepAt)} ms on the page clock)`);
    check(maxLv >= 1 && rows.some((r) => r.shLvl >= 3 && r.camPaused), `a screen starved for real (full-motion video) goes down in steps (max ${maxLv}: fewer frames first); from step 3 the face is paused`);
    check((await flowing(B, SCREEN, 4000, 2)), 'the screen keeps arriving at the viewer on the weak link');
    check((await vsize(B, SCREEN))[0] >= 1000, `and it is still wide enough to read (${await vsize(B, SCREEN)})`);
    check(last.every((r) => r.shW === 0 || r.shW >= 1000 || r.shScale <= 2), 'the screen is never scaled below ~1000 px wide');
  } finally { shape.off(); }
  const relRows = []; for (let i = 0; i < 8; i++) { await wait(5000); const r = await probe(A); relRows.push(r); if (process.env.DBG) console.log('     rel', JSON.stringify(r)); }
  // (the stand-in screen is incompressible noise: even at its smallest it never fits a link that ramps up slowly, so only the direction is asserted)
  check(Math.min(...relRows.map((r) => r.shLvl)) < Math.max(...rows.map((r) => r.shLvl)) || relRows.some((r) => r.shWhy === 'none'), `the link is released: the screen steps back up (steps seen: ${relRows.map((r) => r.shLvl)})`);
  check(await flowing(B, SCREEN, 3000, 2) && (await flowing(B, faceSel(aid), 3000, 4)), 'after the weak link both streams still play');
  await close(A, B);
}

try {
  if (want('mesh')) await meshPart(); if (want('old')) await oldPart(); if (want('resil')) await resilPart(); if (want('seen')) await seenPart(); if (want('budget')) await budgetPart(); if (want('weak')) await weakPart();
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'DUALSHARE OK' : 'DUALSHARE FAILED'); process.exit(ok ? 0 : 1);
