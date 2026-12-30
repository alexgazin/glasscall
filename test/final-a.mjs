// Final improvement pass A: the phone More sheet, the poll/timer rows and the student's poll card, the chat Return key, plain-call leaks,
// a connection that never forms (Подключаем… / Не удаётся подключиться + Повторить, candidate types), tablet and landscape polish.
// Screenshots at eight sizes go to final-a-shots. Set ONLY=more|poll|conn|polish to run one part.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3311; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/final-a-shots/'; fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY || ''; const want = (k) => !ONLY || ONLY === k;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const SIZES = { '390x844': [390, 844, 1], '375x667': [375, 667, 1], '360x740': [360, 740, 1], '320x568': [320, 568, 1], '844x390': [844, 390, 1], '768x1024': [768, 1024, 1], '1280x720': [1280, 720, 0], '1440x900': [1440, 900, 0] };
const mk = async (size, name, room, { stub = true, init, join = true } = {}) => {
  const [w, h, touch] = SIZES[size] || size; const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, isMobile: !!touch, hasTouch: !!touch, permissions: ['camera', 'microphone'] });
  await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name);
  if (join) { await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); } p.nm = name; p.size = size; return p;
};
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const kill = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
const menu = async (p) => { await p.evaluate(() => { if (document.querySelector('#deskMenu')?.dataset.open !== 'true') document.querySelector('#deskChip')?.click(); }); await wait(350); };
const closeMenu = (p) => p.evaluate(() => document.querySelector('#deskMenu')?.dataset.open === 'true' && document.querySelector('#deskChip')?.click()).then(() => wait(250));
const AN = (p, f) => p.evaluate(`(${f})(window.__glass.an())`);
try {
  // ---------------- P1-2 / P2-3 / P2-11: a plain call
  if (want('more')) for (const size of Object.keys(SIZES)) {
    const P = await mk(size, 'Анна', 'fa-more-' + size); await wait(1200); const touch = SIZES[size][2];
    await P.click('#bMore'); await wait(700);
    const r = await P.evaluate(() => { const pop = document.querySelector('#morePop'), ms = pop.querySelector('.menu-scroll'), vh = innerHeight, box = (id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(), m = ms.getBoundingClientRect(); return { in: r.top >= m.top - 1 && r.bottom <= m.bottom + 1, top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      const sheet = pop.classList.contains('is-sheet'); return { sheet, st: ms.scrollTop, sh: ms.scrollHeight, ch: ms.clientHeight, settings: box('mSettings'), stats: box('mStats'), rec: box('mRec'), board: box('mBoard'), hand: !!document.querySelector('#mHand') && document.querySelector('#mHand').getBoundingClientRect().height > 0, vh, popb: Math.round(pop.getBoundingClientRect().bottom), canDown: ms.classList.contains('can-down') }; });
    check(r.st === 0 || !r.sheet, `${size}: More opens at the top (scrollTop ${r.st}, sheet ${r.sheet})`);
    if (touch && r.sheet) { check(r.board?.in, `${size}: what people do together is visible at once (${JSON.stringify(r.board)})`); if (r.vh >= 500) check(r.settings?.in && r.stats?.in, `${size}: Settings and "Связь и качество" are visible at once (${JSON.stringify([r.settings, r.stats])})`); }
    else check(r.settings?.in && r.stats?.in, `${size}: Settings and Connection are visible in the popover`);
    if (touch && r.sh > r.ch + 4) check(r.canDown, `${size}: the soft edge cue shows more rows below`);
    console.log('     ', size, JSON.stringify(r)); await shot(P, 'more-' + size); await P.keyboard.press('Escape'); await wait(400);
    const hint = await P.evaluate(() => { document.querySelector('#bMore').click(); return null; }); void hint; await wait(500); await P.click('#mSettings'); await wait(600);
    const sh = await P.evaluate(() => document.querySelector('#soundsBtn small').textContent); check(!/таймер|timer/i.test(sh), `${size}: the Sounds text has nothing about a timer ("${sh}")`);
    const ek = await P.evaluate(() => document.querySelector('#chatInput').enterKeyHint); check(touch ? ek === 'enter' : ek === 'send', `${size}: chat Return key hint is "${ek}"`);
    check(await P.evaluate(() => !document.querySelector('#lessonChips, .an-bar, #dmTimer:not([hidden]), #dmPoll:not([hidden])')), `${size}: plain call has no lesson chips or teacher rows`);
    await P.context().close();
  }
  // the share hint toast goes when the share stops
  if (want('more')) {
    const T = await mk('1280x720', 'Анна', 'fa-hint'); await wait(800); await T.click('#bShare'); await wait(900);
    check(await T.evaluate(() => !![...document.querySelectorAll('.toast')].find((x) => /Доск|Whiteboard|board/i.test(x.textContent) && !x.classList.contains('out'))), 'the share hint toast (with the Whiteboard action) shows while sharing');
    await T.evaluate(() => window.__glass.S.screenTrack.stop()); await wait(900);
    check(await T.evaluate(() => ![...document.querySelectorAll('.toast')].find((x) => /Доск|Whiteboard|board/i.test(x.textContent) && !x.classList.contains('out'))), 'the share hint toast is gone after the share stops');
    await T.context().close();
  }
  // ---------------- P2-1: the teacher's rows and the student's card, at every size
  if (want('poll')) {
    const T = await mk('1280x720', 'Анна', 'fa-poll'); const S0 = await mk('1280x720', 'Миша', 'fa-poll'); await wait(1500);
    await T.click('#bShare'); await until(async () => (await AN(S0, (a) => a?.surfaces.size)) === 1, 12000); await kill(T); await kill(S0);
    await menu(T);
    const rows = await T.evaluate(() => ({ poll: document.querySelector('#dmPoll').innerText.replace(/\s+/g, ' '), timer: document.querySelector('#dmTimer').innerText.replace(/\s+/g, ' '), pb: [...document.querySelectorAll('#dmPoll button')].map((x) => x.textContent), tb: [...document.querySelectorAll('#dmTimer button')].map((x) => x.textContent) }));
    check(/Быстрый опрос/.test(rows.poll) && /Вопрос задайте голосом/.test(rows.poll) && rows.pb.join('|') === '2 варианта|3 варианта|4 варианта', `poll row is labelled with an explainer (${rows.poll})`);
    check(/Таймер/.test(rows.timer) && /обратный отсчёт/.test(rows.timer) && rows.tb.join('|') === '1 мин|3 мин|5 мин|10 мин', `timer row is labelled with an explainer (${rows.timer})`);
    await shot(T, 'teacher-menu-1280x720'); await T.click('#dmPoll [data-n="3"]'); await wait(900);
    await T.context().close(); void S0;
  }
  if (want('poll')) for (const size of Object.keys(SIZES)) {
    const T = await mk('1440x900', 'Анна', 'fa-p-' + size); const S = await mk(size, 'Миша', 'fa-p-' + size); await wait(1500); const touch = SIZES[size][2];
    await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1, 12000); await until(() => S.evaluate(() => document.querySelector('.tile.share video, .desk-plate video')?.videoWidth > 0), 9000); await kill(T); await kill(S);
    await menu(T); await T.click('#dmPoll [data-n="3"]'); await wait(900); await menu(T); await T.click('#dmTimer [data-s="180"]'); await wait(900);
    const cap = await S.evaluate(() => { const c = document.querySelector('#lessonChips .is-ans'); return c ? { t: c.querySelector('.dk-pl')?.textContent, fold: !!c.querySelector('[data-l="pfold"]'), btn: [...c.querySelectorAll('.dk-pv')].map((x) => Math.round(x.getBoundingClientRect().height)) } : null; });
    check(cap && /Ответьте на вопрос учителя/.test(cap.t) && cap.fold, `${size}: the student's poll has a caption and a fold key (${JSON.stringify(cap)})`);
    if (touch && cap) check(cap.btn.every((h) => h >= 44), `${size}: the answer keys are at least 44 px`);
    const inside = () => S.evaluate(() => [...document.querySelectorAll('#lessonChips .dk-lc')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }));
    check(await inside(), `${size}: the lesson cards are inside the window`); await shot(S, `poll-student-${size}`);
    await S.click('#lessonChips [data-l="pfold"]'); await wait(300);
    check(await S.evaluate(() => !!document.querySelector('#lessonChips .dk-pfold') && !document.querySelector('#lessonChips .is-ans')), `${size}: the card folds to one chip`); await shot(S, `poll-folded-${size}`);
    await S.click('#lessonChips .dk-pfold'); await wait(300); await S.click('#lessonChips [data-l="pv"][data-v="1"]'); await wait(500);
    check(await S.evaluate(() => /Ваш ответ/.test(document.querySelector('#lessonChips .is-ans .dk-pl')?.textContent || '')), `${size}: after answering the caption says "Ваш ответ:"`);
    if (size === '1440x900') await shot(T, 'poll-teacher-1440x900');
    await T.context().close(); await S.context().close();
  }
  // ---------------- P1-1: a connection that never forms
  if (want('conn')) {
    const RELAY = `(() => { const O = window.RTCPeerConnection; window.RTCPeerConnection = function (cfg, ...r) { return new O({ ...(cfg || {}), iceServers: [], iceTransportPolicy: 'relay' }, ...r); }; window.RTCPeerConnection.prototype = O.prototype; window.RTCPeerConnection.generateCertificate = O.generateCertificate?.bind(O); })();`;
    // normal connect: the message never flashes; a person who is alone gets nothing
    const A = await mk('1280x720', 'Анна', 'fa-ok', { stub: false }); await wait(10500);
    check(await A.evaluate(() => !document.querySelector('.tile[data-link="connecting"], .tile[data-link="noconn"]') && document.querySelectorAll('.tile').length === 1), 'alone in the room for 10 s: no connection message anywhere');
    const B = await mk('1280x720', 'Миша', 'fa-ok', { stub: false }); const seen = []; const t0 = Date.now();
    while (Date.now() - t0 < 10500) { seen.push(await A.evaluate(() => [...document.querySelectorAll('.tile')].map((x) => x.dataset.link || '').join('|'))); await wait(500); }
    check(!seen.some((x) => /connecting|noconn/.test(x)), `a normal connect never shows the message (${[...new Set(seen)].join(' ; ')})`);
    check(await A.evaluate(() => [...window.__glass.peers.values()].every((p) => p.everUp)), 'the normal pair is up');
    await A.click('#bMore'); await wait(500); await A.click('#mStats'); await wait(2500);
    await A.click('#stats .st-more > summary'); // (the numbers are under "Подробно")
    const stt = await A.evaluate(() => document.querySelector('#statsBody')?.innerText.replace(/\s+/g, ' ')); check(/Каналы\s+\S+ – \S+/.test(stt), `the stats panel shows the candidate types (${stt?.slice(0, 160)})`);
    await shot(A, 'stats-1280x720'); await A.context().close(); await B.context().close();
    // a connection that never forms
    const C = await mk('390x844', 'Анна', 'fa-bad', { stub: false, init: RELAY }); const D = await mk('1280x720', 'Миша', 'fa-bad', { stub: false, init: RELAY });
    const link = () => C.evaluate(() => [...document.querySelectorAll('.tile:not(.self)')].map((x) => x.dataset.link || '').join('|')); const t1 = Date.now();
    await wait(5500); check(!/connecting|noconn/.test(await link()), 'at 5 s nothing is shown yet');
    check(await until(async () => (await link()) === 'connecting', 6000), `"Подключаем…" after ~8 s (at ${Math.round((Date.now() - t1) / 1000)} s)`);
    const txt = await C.evaluate(() => { const v = document.querySelector('.tile:not(.self) .v-conn'); return { t: v.querySelector('.vc-t').textContent, btn: !v.querySelector('.vc-retry').hidden, shown: getComputedStyle(v).display }; });
    check(txt.t === 'Подключаем…' && !txt.btn && txt.shown !== 'none', `message text "${txt.t}", no Retry yet`); await shot(C, 'conn-wait-390x844');
    check(await until(async () => (await link()) === 'noconn', 14000), `the VPN/Wi-Fi message after ~20 s (at ${Math.round((Date.now() - t1) / 1000)} s)`);
    const f = await C.evaluate(() => { const v = document.querySelector('.tile:not(.self) .v-conn'), r = v.querySelector('.vc-retry'), rr = r.getBoundingClientRect(); return { t: v.querySelector('.vc-t').textContent, btn: !r.hidden, h: Math.round(rr.height), inside: rr.right <= innerWidth && rr.bottom <= innerHeight }; });
    check(/VPN/.test(f.t) && /Wi-Fi/.test(f.t) && f.btn && f.h >= 44 && f.inside, `message + Retry (${JSON.stringify(f)})`); await shot(C, 'conn-fail-390x844'); await shot(D, 'conn-fail-1280x720');
    const gen0 = await C.evaluate(() => [...window.__glass.peers.values()][0].gen); await C.click('.tile:not(.self) .vc-retry'); await wait(500);
    const after = await C.evaluate(() => ({ link: document.querySelector('.tile:not(.self)').dataset.link || '', gen: [...window.__glass.peers.values()][0].gen })); check(/^(first)?$/.test(after.link) && after.gen > gen0, `Retry recreates the connection and clears the message (gen ${gen0} -> ${after.gen})`);
    await C.context().close(); await D.context().close();
  }
  // ---------------- P2-14
  if (want('polish')) await (await import('./final-a-polish.mjs')).run({ mk, shot, until, kill, menu, closeMenu, AN, check, SIZES, wait });
} catch (e) { console.log('FAIL exception', e); ok = false; }
errs.length && console.log('page errors:', errs.slice(0, 6)); if (errs.length) ok = false;
await b.close(); srv.kill(); console.log(ok ? 'PASS' : 'FAILED'); process.exit(ok ? 0 : 1);
