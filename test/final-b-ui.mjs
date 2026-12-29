// Moderation and host safety in the page: remove / mute from the tile menu and More (host only), the confirm, the banned person's screen, a forged "sharing" flag, the host note, a stale module, the TURN request after joining, the empty-board hint.
// Screenshots at eight sizes go to final-b-shots. ONLY=mod|forge|stale|board|shots runs one part.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import WebSocket from 'ws';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3331; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/final-b-shots/'; fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY || ''; const want = (k) => !ONLY || ONLY === k;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const SIZES = { '390x844': [390, 844, 1], '375x667': [375, 667, 1], '360x740': [360, 740, 1], '320x568': [320, 568, 1], '844x390': [844, 390, 1], '768x1024': [768, 1024, 1], '1280x720': [1280, 720, 0], '1440x900': [1440, 900, 0] };
const mk = async (size, name, room, { stub = true, join = true, route, store } = {}) => {
  const [w, h, touch] = SIZES[size] || size; const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, isMobile: !!touch, hasTouch: !!touch, permissions: ['camera', 'microphone'], ...(store ? { storageState: store } : {}) });
  await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.reqs = []; p.on('request', (r) => { if (/\/api\/ice/.test(r.url())) p.reqs.push({ t: Date.now(), h: r.headers()['x-peer'] || '' }); }); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); if (route) await route(p);
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name);
  if (join) { await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); } p.nm = name; p.size = size; return p;
};
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const kill = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].filter((x) => !x.classList.contains('out')).map((x) => x.textContent.trim()));
const hasToast = async (p, re) => (await toasts(p)).some((x) => re.test(x));
const openTile = (p, id) => p.evaluate((id) => { const k = document.querySelector(`.tile[data-id="${id}"] .tile-key`); k.click(); }, id);
const visible = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const inside = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 }; }, sel);
const idOf = (p) => p.evaluate(() => window.__glass.S.id);
try {
  // ---------------- remove / mute (desktop pair, then the full flow once more on a phone)
  if (want('mod')) for (const size of ['1280x720', '390x844']) {
    const room = 'fb-mod-' + size; const A = await mk(size, 'Анна', room); const idA = await idOf(A); const Bc = await mk(size, 'Миша', room); const idB = await idOf(Bc);
    check(await until(() => A.evaluate((id) => !!document.querySelector(`.tile[data-id="${id}"]`), idB), 15000), `${size}: the host sees the guest tile`);
    check(A.reqs.length >= 1 && A.reqs.every((r) => r.h.length >= 30), `${size}: the TURN credentials were asked for after joining, with the seat token (${A.reqs.length} request(s))`);
    // the guest sees no moderation anywhere
    await openTile(Bc, idA); await wait(500); check(!(await visible(Bc, '#tilePop [data-tile="kick"]')) && !(await visible(Bc, '#tilePop [data-tile="mute"]')), `${size}: a guest's tile menu has no remove / mute rows`); await Bc.keyboard.press('Escape'); await wait(300);
    await Bc.click('#bMore'); await wait(500); check(!(await visible(Bc, '#mMuteAll')) && !(await visible(Bc, '#mProtect')), `${size}: a guest's More menu has no "mute everyone" and no room protection`); await Bc.keyboard.press('Escape'); await wait(300);
    // the host
    await A.click('#bMore'); await wait(600); check(await visible(A, '#mProtect') && !(await visible(A, '#mMuteAll')), `${size}: two people: room protection is there, "Заглушить всех" is not`); const third = await mk('1280x720', 'Оля', room); check(await until(() => visible(A, '#mMuteAll'), 15000), `${size}: a third person comes: the host's open More menu has "Заглушить всех"`); await shot(A, `more-host-${size}`);
    check((await inside(A, '#mMuteAll'))?.ok, `${size}: the row is inside the window (${JSON.stringify(await inside(A, '#mMuteAll'))})`);
    await A.evaluate(() => document.querySelector('#mMuteAll').click()); check(await until(async () => !(await Bc.evaluate(() => window.__glass.S.micOn)), 6000) && await hasToast(Bc, /Ведущий.*микрофон/), `${size}: "mute everyone": the guest's microphone is off and they are told`);
    check(await hasToast(A, /Всем отправлена просьба/), `${size}: the host sees that the request was sent`); await third.evaluate(() => document.querySelector('#bLeave').click()); check(await until(() => A.evaluate(() => window.__glass.peers.size === 1), 15000) && !(await visible(A, '#mMuteAll')), `${size}: two again: the row is gone`); if (await visible(A, '#morePop')) { await A.keyboard.press('Escape'); await wait(400); }
    await Bc.evaluate(() => { const S = window.__glass.S; S.micOn = true; if (S.audioTrack) S.audioTrack.enabled = true; }); await kill(A); await kill(Bc);
    await openTile(A, idB); await wait(500); check(await visible(A, '#tilePop [data-tile="kick"]') && await visible(A, '#tilePop [data-tile="mute"]'), `${size}: the host's tile menu has "Попросить выключить микрофон" and "Убрать из звонка…"`); await shot(A, `tile-menu-host-${size}`);
    check((await inside(A, '#tilePop'))?.ok, `${size}: the tile menu fits the window (${JSON.stringify(await inside(A, '#tilePop'))})`);
    await A.click('#tilePop [data-tile="mute"]'); check(await until(async () => !(await Bc.evaluate(() => window.__glass.S.micOn)), 6000) && await hasToast(Bc, /Ведущий \(Анна\) выключил ваш микрофон/), `${size}: "ask to turn the microphone off": only that person, with the host's name`);
    await Bc.evaluate(() => { const S = window.__glass.S; S.micOn = true; if (S.audioTrack) S.audioTrack.enabled = true; }); await kill(A); await wait(500);
    // remove: a confirm first, "cancel" keeps them
    await openTile(A, idB); await wait(400); await A.click('#tilePop [data-tile="kick"]'); await wait(500);
    check(/Убрать «Миша» из.звонка\?/.test(await A.innerText('#ask[open]')), `${size}: removing asks first ("Убрать «Миша» из звонка?")`); await shot(A, `kick-confirm-${size}`);
    await A.click('#askNo'); await wait(700);
    check(await Bc.evaluate(() => !document.querySelector('#call').hidden), `${size}: "Отменить" keeps the guest in the call`);
    await kill(A); await wait(300); await openTile(A, idB); await wait(400); await A.click('#tilePop [data-tile="kick"]'); await wait(500); await A.click('#askYes');
    check(await until(() => Bc.evaluate(() => !document.querySelector('#home').hidden || /убрал вас/.test(document.body.innerText)), 9000), `${size}: the removed person is taken out of the call and told why`);
    const note = await Bc.evaluate(() => document.body.innerText.match(/Ведущий убрал вас[^\n]*/)?.[0] || ''); check(/убрал вас из этого звонка/.test(note), `${size}: the screen says: "${note}"`); await wait(1200); await shot(Bc, `removed-${size}`);
    check(await until(() => hasToast(A, /Миша убран из звонка/), 5000) && await until(() => A.evaluate((id) => !document.querySelector(`.tile[data-id="${id}"]`), idB), 5000), `${size}: the host is told and the tile is gone`);
    // trying to come back
    await Bc.goto(`http://localhost:${PORT}/r/${room}`); await Bc.waitForSelector('#joinBtn'); await Bc.fill('#lobbyName', 'Миша'); await Bc.click('#joinBtn'); await wait(2500);
    check(await Bc.evaluate(() => /убрал вас|не войдёт|нельзя/i.test(document.body.innerText) && document.querySelector('#call').hidden), `${size}: the same browser cannot come back to the room`);
    await A.context().close(); await Bc.context().close();
  }
  // ---------------- a forged "sharing" flag
  if (want('forge')) {
    const T = await mk('1280x720', 'Анна', 'fb-forge'); const S = await mk('1280x720', 'Миша', 'fb-forge'); await wait(1500);
    const bot = await new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': '10.7.7.7' } }); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => res(w)); w.on('error', rej); });
    bot.send(JSON.stringify({ type: 'join', room: 'fb-forge', id: 'evil', name: 'Злой', v: 5 })); await wait(500); bot.send(JSON.stringify({ type: 'meta', state: { mic: true, cam: true, cm: true, sv: true, sharing: true } })); await wait(2500);
    for (const P of [T, S]) {
      const r = await P.evaluate(() => ({ scene: document.body.dataset.scene, shareTiles: document.querySelectorAll('.tile.share, .tile.screen, .tile.presenter').length, sess: !!window.__glass.an()?.sess, board: !document.querySelector('#mBoard').hidden, chips: document.querySelectorAll('#lessonChips *').length, onstage: document.body.classList.contains('on-stage'), deskchip: !!document.querySelector('#deskChip') && !document.querySelector('#deskChip').hidden && document.querySelector('#deskChip').offsetParent !== null }));
      check(r.scene !== 'watching' && r.shareTiles === 0 && !r.sess && !r.onstage && r.chips === 0, `${P.nm}: a forged "sharing" flag changes nothing on the screen (${JSON.stringify(r)})`);
    }
    await T.click('#bMore'); await wait(500); check(await visible(T, '#mBoard'), 'the whiteboard row is still offered (nobody is really sharing)'); await shot(T, 'forge-more'); await T.keyboard.press('Escape');
    check(await T.evaluate(() => [...document.querySelectorAll('#grid .tile')].every((t) => !t.classList.contains('share'))), 'no tile is turned into a share');
    bot.close(); await T.context().close(); await S.context().close();
  }
  // ---------------- host note + stale module
  if (want('stale')) {
    const T = await mk('1280x720', 'Анна', 'fb-note'); const S = await mk('1280x720', 'Миша', 'fb-note'); await wait(1500);
    // (changed on purpose, round 2: a guest cannot open a board unless the host allows it, so the row is hidden for them; the note now comes with a share and says "Вы не владелец комнаты")
    await S.click('#bMore'); await wait(400); check(!(await visible(S, '#mBoard')), 'a guest does not get the whiteboard row (the host has not allowed it)'); await S.keyboard.press('Escape'); await wait(300);
    await S.click('#bShare'); await wait(1200);
    check(await hasToast(S, /Вы не владелец комнаты[\s\S]*Ведущий здесь\s+—\s+Анна/), 'a guest who starts a share hears once that they do not own the room, who the host is, and to create a new link'); await shot(S, 'host-note');
    check(!(await hasToast(T, /Вы не владелец комнаты/)), 'the host never sees that note');
    await T.context().close(); await S.context().close();
    const P = await mk('1280x720', 'Анна', 'fb-stale', { route: (p) => p.route('**/annot.js*', (r) => r.fulfill({ status: 409, contentType: 'text/plain', body: 'stale build' })) });
    await wait(1200); await P.click('#bMore'); await wait(400); await P.click('#mBoard');
    check(await until(() => hasToast(P, /Доступна новая версия/), 8000), 'a refused (stale) module shows "Доступна новая версия"'); await shot(P, 'stale-toast');
    // the server really refuses another build, and gives its own to a page of its own build
    const html = await (await fetch(`http://localhost:${PORT}/`)).text(), build = html.match(/app\.js\?v=([\w.-]+)/)?.[1]; check(!!build && !/^\d+$/.test(build), `the page carries its build id (${build})`);
    check((await fetch(`http://localhost:${PORT}/annot.js?v=${build}`)).status === 200 && (await fetch(`http://localhost:${PORT}/annot.js?v=zzzzzzzzzzzz`)).status === 409, 'its own lazy module is served, another build is refused');
    await P.context().close();
  }
  // ---------------- the empty-board hint, every size
  if (want('board')) for (const size of Object.keys(SIZES)) {
    const T = await mk('1280x720', 'Анна', 'fb-bd-' + size), S = await mk(size, 'Миша', 'fb-bd-' + size); await wait(1500);
    await T.click('#bMore'); await wait(400); await T.click('#mBoard'); await until(() => S.evaluate(() => !!document.querySelector('#boardCard')), 12000); await wait(1500);
    const hint = await S.evaluate(() => { const h = document.querySelector('#bdHint'); if (!h) return null; const r = h.getBoundingClientRect(), s = document.querySelector('#boardSheet').getBoundingClientRect(); const cs = getComputedStyle(h); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hidden: h.hidden, text: h.textContent, vis: cs.visibility !== 'hidden' && +cs.opacity > 0.5, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, onSheet: r.top >= s.top - 1 && r.bottom <= s.bottom + 1, covered: !!top && top !== h && !h.contains(top) && !top.closest('#boardCard') ? top.id || top.className : '' }; });
    check(hint && !hint.hidden && hint.vis && hint.inside && hint.onSheet && !hint.covered, `${size}: the first-use board hint shows (${JSON.stringify(hint)})`); await shot(S, `board-hint-${size}`);
    await T.context().close(); await S.context().close();
  }
  // ---------------- screenshots of the host menus on every size (phone layouts)
  if (want('shots')) for (const size of Object.keys(SIZES)) {
    const A = await mk(size, 'Анна', 'fb-sh-' + size); const idA = await idOf(A); const Bc = await mk('1280x720', 'Миша', 'fb-sh-' + size); const idB = await idOf(Bc); await until(() => A.evaluate((id) => !!document.querySelector(`.tile[data-id="${id}"]`), idB), 15000); const third = await mk('1280x720', 'Оля', 'fb-sh-' + size); await until(() => A.evaluate(() => window.__glass.peers.size === 2), 15000); await wait(800);
    await A.click('#bMore'); await wait(700); await shot(A, `more-${size}`); await A.evaluate(() => document.querySelector('#mMuteAll').scrollIntoView({ block: 'nearest' })); await wait(200); /* (the last row of the menu: a very small screen scrolls to it) */ const mi = await inside(A, '#mMuteAll'); check(mi?.ok, `${size}: "Заглушить всех" is reachable inside the window (${JSON.stringify(mi)})`); await A.keyboard.press('Escape'); await wait(400);
    await openTile(A, idB); await wait(600); await shot(A, `tile-menu-${size}`); const tp = await inside(A, '#tilePop'); check(tp?.ok && await visible(A, '#tilePop [data-tile="kick"]'), `${size}: the host tile menu with the remove row fits (${JSON.stringify(tp)})`);
    const hit = await A.evaluate(() => { const e = document.querySelector('#tilePop [data-tile="kick"]'), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { h: Math.round(r.height), hit: !!t && (t === e || e.contains(t)) }; }); check(hit.hit && hit.h >= (SIZES[size][2] ? 44 : 36), `${size}: the remove row can be tapped (${JSON.stringify(hit)})`);
    await A.keyboard.press('Escape'); await wait(300); await A.evaluate(() => document.querySelector('#mProtect') && 0); await A.context().close(); await Bc.context().close(); await third.context().close();
  }
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? 'FINAL-B UI OK' : 'FINAL-B UI FAILED'); process.exit(ok ? 0 : 1);
