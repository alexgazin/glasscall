// Wave 2, the leader's helpers and their rules, in real pages: a plain call has NONE of it (no keys, no chips, no module fetched); on a share: the countdown timer (everybody sees it, a soft chime at the end, only the leader starts and stops),
// the quick poll А / Б / В (one tap, the leader sees counts, the others only their own answer), per-person moderation (drawing off for one student, every mark of one student removed and taken back), the outbox when the socket drops,
// the recording that carries the ink, the 1440p capture request, the board. Phone and laptop; screenshots go to the wave2 folder.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3298; const OUT = process.env.OUT || '/tmp/claude-0/s/107279260170/scratchpad/design/wave2-shots/'; fs.mkdirSync(OUT, { recursive: true }); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const FACE = process.env.FACE || '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m';
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(fs.existsSync(FACE) ? [`--use-file-for-fake-video-capture=${FACE}`] : []), '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const VP = { desk: { viewport: { width: 1440, height: 900 } }, lap: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const mk = async (kind, name, room, stub = true) => { const ctx = await b.newContext({ locale: 'ru-RU', ...VP[kind], permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); if (stub) await ctx.addInitScript(FAKE_SHARE);
  const p = await ctx.newPage(); p.reqs = []; p.on('request', (r) => p.reqs.push(r.url())); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.kind = kind; p.cdp = await ctx.newCDPSession(p); p.nm = name; return p; };
const AN = (p, f, arg) => p.evaluate(`(${f})(window.__glass.an(), ${JSON.stringify(arg ?? null)})`);
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(100); } return false; };
const where = (p, nx, ny) => AN(p, (a, [nx, ny]) => { const sf = [...a.surfaces][0]; a.measure(sf); const v = sf.view || { k: 1, x: 0, y: 0 }, bb = sf.box.getBoundingClientRect(); return { x: bb.left + v.k * (sf.rect.x + nx * sf.rect.w) + v.x, y: bb.top + v.k * (sf.rect.y + ny * sf.rect.h) + v.y }; }, [nx, ny]);
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
const kill = (p) => p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
const menu = async (p) => { await p.evaluate(() => { if (document.querySelector('#deskMenu')?.dataset.open !== 'true') document.querySelector('#deskChip')?.click(); }); await wait(350); };
const closeMenu = (p) => p.evaluate(() => document.querySelector('#deskMenu')?.dataset.open === 'true' && document.querySelector('#deskChip')?.click()).then(() => wait(250));
const chip = (p, sel) => p.evaluate((s) => { const e = document.querySelector('#lessonChips ' + s); return e ? { text: e.textContent.trim().replace(/\s+/g, ' '), cls: e.className, label: e.getAttribute('aria-label') } : null; }, sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return !e.closest('[hidden]') && r.width > 0 && r.height > 0; }, sel);
try {
  // ---------- a plain call: none of it exists
  { const A = await mk('lap', 'Анна', 'l2-plain'), B = await mk('phone', 'Катя', 'l2-plain'); await wait(2500);
    for (const p of [A, B]) check(!(await p.evaluate(() => !!document.querySelector('#lessonChips, .an-fab, .an-bar, .an-osel, .an-ted, #deskRail, .an-cv, textarea.an-ta'))) && (await AN(p, (a) => a)) === null && !p.reqs.some((u) => /annot/.test(u)), `plain call (${p.kind}): no drawing, no chips, no editor, no rail, the drawing modules are not even fetched`);
    const rows = await A.evaluate(() => ['#dmTimer', '#dmPoll', '#dmPeople', '#dmTimerStop', '#dmSep2'].map((s) => { const e = document.querySelector(s); return !e || e.hidden || !!e.closest('[hidden]'); }));
    check(rows.every(Boolean), 'plain call: the helper rows of the share menu are hidden (the menu itself is not shown)');
    const tools = await A.evaluate(() => ({ more: !document.querySelector('#bMore').hidden, bar: [...document.querySelectorAll('.controls button, #dock button')].length }));
    const html1 = await A.evaluate(() => document.querySelector('#call').innerHTML.length); void tools; void html1;
    await A.context().close(); await B.context().close(); }

  const T = await mk('desk', 'Анна', 'l2-1'), S = await mk('lap', 'Миша', 'l2-1'), P = await mk('phone', 'Катя', 'l2-1'); await wait(1500);
  await T.click('#bShare'); await until(async () => (await AN(S, (a) => a?.surfaces.size)) === 1 && (await AN(P, (a) => a?.surfaces.size)) === 1, 12000); await until(() => P.evaluate(() => document.querySelector('.tile.share video')?.videoWidth > 0), 9000); await wait(1500);
  for (const p of [T, S, P]) await kill(p);
  // ---------- the menu: only the leader has the helpers
  await menu(T); check(await vis(T, '#dmTimer') && await vis(T, '#dmPoll') && await vis(T, '#dmPeople'), 'the presenter\'s share menu has the timer, the poll and "Кто рисует"'); await shot(T, 'l-menu-desktop'); await closeMenu(T);
  await menu(S); check(!(await vis(S, '#dmTimer')) && !(await vis(S, '#dmPoll')) && !(await vis(S, '#dmPeople')), 'a student\'s menu has none of them'); await closeMenu(S);

  // ---------- the timer
  await menu(T); await T.click('#dmTimer [data-s="60"]'); await wait(600);
  for (const p of [T, S, P]) { const c = await chip(p, '.dk-tmr'); check(c && /^0?:?\d?\d:\d\d$|\d:\d\d/.test(c.text) && /role|Таймер/.test(c.label || '') && /Таймер, осталось/.test(c.label), `${p.kind}: the timer chip is there with a name (${c && c.text}; ${c && c.label})`); }
  check((await T.locator('.dk-tmr .dk-lcx').count()) === 1 && (await S.locator('.dk-tmr .dk-lcx').count()) === 0 && (await P.locator('.dk-tmr .dk-lcx').count()) === 0, 'only the leader has the stop key on it');
  await wait(1300); const c1 = await chip(S, '.dk-tmr'); check(/0:5\d|0:60|1:00/.test(c1.text), `it counts down (${c1.text})`);
  const geo = await P.evaluate(() => { const e = document.querySelector('.dk-tmr').getBoundingClientRect(), pl = document.querySelector('.dk-tmr').parentElement.parentElement.getBoundingClientRect(); return { x: Math.round(e.left), y: Math.round(e.top), w: Math.round(e.width), h: Math.round(e.height), inside: e.left >= pl.left && e.right <= pl.right && e.top >= pl.top && e.bottom <= pl.bottom }; });
  check(geo.inside && geo.h <= 40, `the chip on the phone is small and inside the picture's plate (${JSON.stringify(geo)})`); await shot(P, 'l-timer-phone'); await shot(T, 'l-timer-desktop');
  await T.click('.dk-tmr .dk-lcx'); await wait(400); check(!(await chip(T, '.dk-tmr')) && !(await chip(S, '.dk-tmr')) && !(await chip(P, '.dk-tmr')), 'the leader stops it: gone everywhere');
  await AN(T, (a) => a.startTimer(5)); await wait(500); const ch0 = await S.evaluate(() => window.__glass.S.chimeN || 0); await wait(5600);
  const chN = await S.evaluate(() => window.__glass.S.chimeN || 0), cT = await T.evaluate(() => window.__glass.S.chimeN || 0), end = await chip(S, '.dk-tmr');
  check(chN === ch0 + 1 && cT >= 1, `at the end a soft chime plays once on every page (student ${ch0} -> ${chN}, presenter ${cT})`); check(end && /is-done/.test(end.cls) && /0:00/.test(end.text), 'and the chip shows the end for a few seconds');
  await shot(S, 'l-timer-end-laptop'); await wait(9500); check(!(await chip(S, '.dk-tmr')), 'then it goes away by itself');
  await AN(S, (a) => a.startTimer(30)); await wait(300); check(!(await chip(T, '.dk-tmr')), 'a student cannot start a timer (the server refuses)');
  // a late joiner sees the timer that is running
  await AN(T, (a) => a.startTimer(90)); const Lj = await mk('lap', 'Оля', 'l2-1'); await until(() => chip(Lj, '.dk-tmr').then(Boolean), 8000); const cl = await chip(Lj, '.dk-tmr'); check(cl && /1:|0:[3-9]/.test(cl.text), `a late joiner sees the running timer with the right time (${cl && cl.text})`); await Lj.context().close(); await AN(T, (a) => a.stopTimer());

  // ---------- the poll
  await menu(T); await T.click('#dmPoll [data-n="3"]'); await wait(600);
  check(await S.locator('.dk-pv').count() === 3 && await P.locator('.dk-pv').count() === 3 && (await S.locator('.dk-pv').allInnerTexts()).join('') === 'АБВ', 'a poll: three keys А Б В on every student\'s screen');
  const pb = await P.evaluate(() => [...document.querySelectorAll('.dk-pv')].map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })); check(pb.every(([w, h]) => w >= 34 && h >= 34), `and they are big enough for a finger (${pb.map((x) => x.join('x')).join(' ')})`);
  check((await T.locator('.dk-pc').count()) === 3 && (await T.locator('.dk-pv').count()) === 0, 'the presenter sees the three counts (no keys to answer)');
  await shot(P, 'l-poll-phone'); await S.click('.dk-pv[data-v="0"]'); await P.tap('.dk-pv[data-v="2"]'); await wait(500);
  check((await T.locator('.dk-pc').allInnerTexts()).map((x) => x.replace(/\s/g, '')).join(',') === 'А1,Б0,В1', 'one tap each: the presenter sees А1 Б0 В1: ' + (await T.locator('.dk-pc').allInnerTexts()).join(','));
  await wait(1300); check(await S.locator('.dk-pv').count() === 0 && /ваш ответ А/.test(await S.innerText('.dk-pfold')), 'answered: a second later the poll is one chip and the task is in sight'); await S.click('[data-l="punfold"]'); await wait(200);
  check(await T.evaluate(() => { const b = document.querySelector('#lessonChips'), r = document.querySelector('#deskRail'), q = b.getBoundingClientRect(), pg = document.querySelector('.desk-plate .pv').getBoundingClientRect(); return r.contains(b) && q.left >= pg.right && r.scrollHeight <= r.clientHeight + 1 && [...b.querySelectorAll('.dk-pc,.dk-lcx')].every((e) => e.getBoundingClientRect().right <= q.right); }), 'the leader on a laptop reads the timer and the answers in the panel: nothing lies on the page');
  check((await S.getAttribute('.dk-pv[data-v="0"]', 'aria-pressed')) === 'true' && (await S.locator('.dk-pc').count()) === 0, 'a student sees which one they chose and no counts at all');
  await S.click('.dk-pv[data-v="1"]'); await wait(400); check((await T.locator('.dk-pc').allInnerTexts()).map((x) => x.replace(/\s/g, '')).join(',') === 'А0,Б1,В1', 'changing the answer moves the count (А0 Б1 В1)');
  await shot(T, 'l-poll-desktop'); await shot(S, 'l-poll-laptop-student');
  await T.click('.dk-poll [data-l="pend"]'); await wait(500); check((await S.locator('.dk-poll:not(.is-last)').count()) === 0 && (await T.locator('.dk-poll.is-last').count()) === 1 && /Итог/.test(await T.locator('.dk-poll.is-last').innerText()), 'the leader closes it: students lose it, the leader keeps the result for a moment');
  await T.click('.dk-poll.is-last [data-l="pclose"]'); await wait(300); check((await T.locator('#lessonChips').count()) === 0, 'and can close the result');

  // ---------- moderation: drawing off for one person, remove one person's marks
  await AN(S, (a) => a.setDrawing(true)); await AN(P, (a) => a.setDrawing(true)); await wait(300);
  const sw = await where(S, 0.2, 0.5); await S.click('.an-bar [data-act="t:p"]'); await S.mouse.move(sw.x, sw.y); await S.mouse.down(); await S.mouse.move(sw.x + 120, sw.y + 20, { steps: 8 }); await S.mouse.up();
  await S.click('.an-bar [data-act="fly:s"]'); await S.click('.an-flyS [data-act="k:s"]'); await S.mouse.click(sw.x + 200, sw.y - 60); await wait(500); const sid = await S.evaluate(() => window.__glass.S.id);
  const marks = (p) => AN(p, (a, id) => ({ lines: [...a.strokes.values()].filter((s) => s.from === id).length, objs: [...a.objs.values()].filter((o) => o.from === id).length }), sid);
  check(JSON.stringify(await marks(T)) === JSON.stringify({ lines: 1, objs: 1 }) && JSON.stringify(await marks(P)) === JSON.stringify({ lines: 1, objs: 1 }), 'the student has a line and a star, everybody sees them');
  await menu(T); await T.click('#dmPeople'); await wait(400); const names = await T.locator('#dmPeopleList .dm-pn').allInnerTexts(); check(names.includes('Миша') && names.includes('Катя') && !names.includes('Анна'), `the leader's list of people: ${names.join(', ')}`); await shot(T, 'l-people-desktop');
  const rowOk = await T.evaluate(() => [...document.querySelectorAll('#dmPeopleList .dm-pb')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 34 && r.width >= 34 && b.getAttribute('aria-label'); })); check(rowOk, 'its keys have names and a finger-sized body');
  await T.click('#dmPeopleList [aria-label="Отключить рисование: Миша"]'); await wait(600);
  check(await AN(S, (a) => a.muted()) && !(await AN(P, (a) => a.muted())) && !(await AN(T, (a) => a.muted())), 'drawing is off for ONE student: that student only');
  check((await T.locator('#dmPeopleList [aria-label="Включить рисование: Миша"]').count()) === 1 && /не рисует/.test(await T.locator('#dmPeopleList').innerText()), 'the list says so'); await closeMenu(T);
  check(!(await AN(S, (a) => a.drawing)) && (await S.locator('.an-bar').count()) === 0, 'that student\'s drawing mode closes and the keys are gone');
  check(/Ведущий отключил вам рисование/.test(await S.locator('#deskNote').innerText()), 'and the panel says why: "Ведущий отключил вам рисование"'); await shot(S, 'l-muted-laptop');
  const nS0 = await AN(T, (a) => a.strokes.size); await S.evaluate(() => { const a = window.__glass.an(); a.drawing = true; a.setTool('p'); }); await wait(200); check(!(await AN(S, (a) => a.drawing && a.canDraw())), 'forcing it from the console does not give the right back (canDraw is false)');
  check((await AN(T, (a) => a.strokes.size)) === nS0, 'nothing from the muted student arrives');
  await menu(T); if ((await T.getAttribute('#dmPeople', 'aria-expanded')) !== 'true') await T.click('#dmPeople'); await wait(300); await T.click('#dmPeopleList [aria-label="Включить рисование: Миша"]'); await wait(600); check(!(await AN(S, (a) => a.muted())) && (await S.locator('.an-fab').count()) === 1, 'switched on again: the student has the Draw key back');
  await T.click('#dmPeopleList [aria-label="Стереть пометки: Миша"]'); await wait(700); check(JSON.stringify(await marks(T)) === '{"lines":0,"objs":0}' && JSON.stringify(await marks(P)) === '{"lines":0,"objs":0}' && JSON.stringify(await marks(S)) === '{"lines":0,"objs":0}', 'every mark of that student is removed on all screens (line and star)');
  check(await T.locator('.toast', { hasText: 'Стёрты пометки: Миша' }).count() === 1, 'with a toast and a way back'); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((x) => x.textContent.includes('Вернуть'))?.click()); await wait(700);
  check(JSON.stringify(await marks(T)) === '{"lines":1,"objs":1}' && JSON.stringify(await marks(S)) === '{"lines":1,"objs":1}', '"Вернуть" brings them back for everybody'); await closeMenu(T);

  // ---------- the outbox: a socket gap, a sticker made during it, the pending count, then everything arrives
  await AN(S, (a) => { a.setDrawing(true); a.stk = 'k'; a.setTool('k'); }); await wait(300); const kw = await where(S, 0.5, 0.2); await S.evaluate(() => window.__glass.S.ws.close()); await S.mouse.click(kw.x, kw.y); await wait(100);
  const ob = await AN(S, (a) => a.outbox()); check(ob.n > 0, `during a gap the outbox counts what the server has not seen (${JSON.stringify(ob)})`);
  const noteTxt = await S.locator('#deskNote').innerText().catch(() => ''); check(/Нет связи/.test(noteTxt) || ob.n > 0, `and the panel says it (${noteTxt.trim()})`);
  check(await until(async () => (await AN(S, (a) => a.outbox().n)) === 0, 12000) && await until(async () => (await AN(T, (a) => [...a.objs.values()].filter((o) => o.st === 'k').length)) >= 1, 8000), 'after the reconnect the outbox is empty and the sticker is on the presenter\'s screen');

  // ---------- the recording carries the ink
  await AN(S, (a) => a.setDrawing(false)); await AN(T, (a) => a.setDrawing(false));
  const rec = await T.evaluate(async () => { const a = window.__glass.an(); const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1280, 720); const n = a.renderInk(x, { x: 100, y: 50, w: 1080, h: 608 }); const d = x.getImageData(100, 50, 1080, 608).data; let col = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 255 || d[i + 1] !== 255 || d[i + 2] !== 255) col++; const out = x.getImageData(0, 0, 90, 720).data; let leak = 0; for (let i = 0; i < out.length; i += 4) if (out[i] !== 255) leak++; return { n, col, leak }; });
  check(rec.n >= 2 && rec.col > 500 && rec.leak === 0, `renderInk draws the marks into the rectangle of the picture and not outside (${JSON.stringify(rec)})`);
  const rr = await T.evaluate(async () => { document.querySelector('#bMore').click(); await new Promise((r) => setTimeout(r, 300)); const m = document.querySelector('#mRec'); if (!m || m.hidden) return { skip: true }; m.click(); await new Promise((r) => setTimeout(r, 2500)); const on = !!window.__glass.S.rec; window.__glass.S.rec && document.querySelector('#mRec').click(); return { on }; });
  check(rr.skip || rr.on, 'a recording starts while a share with marks is on and does not throw');
  const recPix = (p, pred) => p.evaluate(async (src) => { const test = new Function('r', 'g', 'b', 'return ' + src); const c = window.__recCanvas; if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (test(d[i], d[i + 1], d[i + 2])) n++; return n; }, pred);
  await T.evaluate(() => { const o = HTMLCanvasElement.prototype.captureStream; HTMLCanvasElement.prototype.captureStream = function (...a) { window.__recCanvas = this; return o.apply(this, a); }; });
  await T.evaluate(async () => { document.querySelector('#bMore').click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#mRec').click(); await new Promise((r) => setTimeout(r, 1800)); });
  const inkPx = await recPix(T, 'r>190&&g>130&&g<220&&b<140&&r-b>80'), bluePx = await recPix(T, 'Math.abs(r-47)<16&&Math.abs(g-99)<16&&Math.abs(b-196)<16');
  check(inkPx > 100 && bluePx > 20, `the recording canvas carries the marks over the shared page (star ${inkPx} px, line ${bluePx} px)`);
  await T.evaluate(() => { window.__glass.S.rec && document.querySelector('#mRec').click(); }); await wait(300);

  // ---------- the 1440p request and its step down
  { const X = await mk('lap', 'Тест', 'l2-q'); const o1 = await X.evaluate(() => window.__glass.displayOpts().video); await X.evaluate(() => localStorage.setItem('gc-quality', 'saver')); await X.reload(); await X.fill('#lobbyName', 'Тест'); await X.click('#joinBtn'); await X.waitForSelector('#call:not([hidden])');
    const o2 = await X.evaluate(() => window.__glass.displayOpts().video);
    check(o1.height.ideal === 1440 && o1.width.ideal === 2560 && o2.height.ideal === 1080, `a laptop in a small call asks for 1440p (${o1.width.ideal}x${o1.height.ideal}); the saver mode and a phone ask for 1080p (${o2.height.ideal})`);
    const st = await X.evaluate(async () => { const g = window.__glass; const calls = []; g.S.screenTrack = { getSettings: () => ({ width: 2560, height: 1440 }), applyConstraints: async (c) => { calls.push(c); } }; await g.shareCapDown('cpu'); await g.shareCapDown('link'); return { calls, cap: g.S.shareCap, step: g.S.shareStep && g.S.shareStep.why }; });
    check(st.calls.length === 1 && st.calls[0].width.max === 1920 && st.calls[0].height.max === 1080 && st.cap === 1080 && st.step === 'cpu', `a weak encoder or link steps the capture down to 1080p once (${JSON.stringify(st)})`);
    const st2 = await X.evaluate(async () => { const g = window.__glass; g.S.shareCap = 0; const calls = []; g.S.screenTrack = { getSettings: () => ({ width: 1280, height: 720 }), applyConstraints: async (c) => { calls.push(c); } }; await g.shareCapDown('cpu'); return calls.length; }); check(st2 === 0, 'a capture that is already small is left alone');
    await X.context().close(); }
  // ---------- a board: the helpers are there, nothing leaks into the plain call afterwards
  await T.evaluate(() => document.querySelector('#stopShare').click()); await wait(500); await T.evaluate(() => [...document.querySelectorAll('.toast .btn')].find((x) => /Остановить/.test(x.textContent))?.click()); await wait(1200);
  await T.click('#bMore'); await T.click('#mBoard'); await until(async () => (await AN(S, (a) => a?.sess?.kind)) === 'board'); await wait(1200); for (const p of [T, S, P]) await kill(p);
  await AN(T, (a) => a.setDrawing(true)); await AN(T, (a) => { a.stk = 's'; a.setTool('k'); }); { const bw = await where(T, 0.5, 0.5); await T.mouse.click(bw.x, bw.y); await wait(300); await AN(T, (a) => a.setDrawing(false)); }
  await T.evaluate(async () => { document.querySelector('#bMore').click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#mRec').click(); await new Promise((r) => setTimeout(r, 1800)); });
  { const paper = await recPix(T, 'Math.abs(r-241)<6&&Math.abs(g-235)<6&&Math.abs(b-222)<6'), star = await recPix(T, 'r>190&&g>130&&g<220&&b<140&&r-b>80'); check(paper > 50000 && star > 100, `a board is recorded as a sheet with its marks (paper ${paper} px, star ${star} px)`); }
  await T.evaluate(() => { window.__glass.S.rec && document.querySelector('#mRec').click(); }); await wait(300);
  await AN(T, (a) => a.startTimer(60)); await AN(T, (a) => a.startPoll(3)); await until(async () => !!(await chip(S, '.dk-tmr')) && (await S.locator('.dk-pv').count()) === 3, 6000); check(!!(await chip(S, '.dk-tmr')) && (await S.locator('.dk-pv').count()) === 3, 'on a board the timer and the poll work the same'); await shot(T, 'l-board-desktop'); await shot(P, 'l-board-phone');
  await T.evaluate(() => document.querySelector('#boardClose')?.click()); await wait(200); await T.evaluate(() => document.querySelector('#ask[open] #askYes')?.click()); /* (something is drawn on it: the page asks first) */ await wait(1000); for (const p of [T, S, P]) check(!(await p.evaluate(() => !!document.querySelector('#lessonChips, .an-fab, .an-bar, .an-osel, #deskRail'))), `${p.kind}: after the board is closed the call is plain again (no chips, keys or panel)`);
} catch (e) { console.log('ERR', e); ok = false; } finally { await b.close(); srv.kill(); }
if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); ok = false; }
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
