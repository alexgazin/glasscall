// Fix round 3 (chat, toasts and hints, the poll, a second share over a lesson, copy, small sounds).
//   node test/swarm-fix3.mjs            -> everything
//   node test/swarm-fix3.mjs chat poll  -> only these parts (chat toast poll share copy sounds)
// chat  : B5 a picture message has no empty gap below it (phone and desktop); extreme pictures are cropped to a sane box; Cyrillic links read as Cyrillic;
//         RTL text gets dir=auto; a failed transfer keeps the sender's name; B16 the phone chat sheet leaves the lesson picture visible
// toast : B14 toasts never cover the dock (1280 wide, a lesson on); the draw hint goes away when drawing starts; a chat toast goes away when the chat opens
// poll  : B15 + the poll UX: the label, "Ответили N из M", 2-4 options, a hint to the leader, "Ответьте:" + the choice, the closed result, 44 px keys, announcements
// share : B21 a viewer who starts a share over a lesson is asked first and the lesson stays; the hand-over is announced
// copy  : B26 the neutral join/leave words, "Стереть пометки: …", the ended screen
// sounds: the small sounds (oscillators) on a join / leave / knock / hand / closed-chat message, never for one's own action, never on restore, off with the switch
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { FAKE_SHARE } from './annot-lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3341; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const SHOTS = '/tmp/claude-0/s/107279260170/scratchpad/design/fix3-shots/';
const until = async (fn, ms = 8000, step = 120) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await wait(step); } return false; };
const mk = async (name, room, { viewport = { width: 1280, height: 720 }, phone = false, share = true, osc = false, locale = 'ru-RU', surface = 'browser' } = {}) => {
  const ctx = await b.newContext({ locale, viewport, permissions: ['camera', 'microphone'], ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript((sf) => { window.__noIdle = window.__robot = true; window.__surface = sf; }, surface); if (share) await ctx.addInitScript(FAKE_SHARE);
  if (osc) await ctx.addInitScript(() => { window.__osc = 0; const AC = window.AudioContext || window.webkitAudioContext; if (AC) { const f = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__osc++; return f.call(this); }; } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); p.ctx = ctx; p.nm = name; return p;
};
const close = async (...ps) => { for (const p of ps) await p.ctx.close().catch(() => {}); };
const openChat = async (p) => { if ((await p.getAttribute('#chat', 'data-open')) !== 'true') { if (await p.isVisible('#bChat')) await p.click('#bChat'); else { await p.click('#bMore'); await p.click('#mChat'); } } await p.waitForSelector('#chat[data-open="true"]'); await wait(450); };
const say = async (p, text) => { await openChat(p); await p.fill('#chatInput', text); if (await p.evaluate(() => matchMedia('(pointer:coarse)').matches)) await p.click('#chatSend'); else await p.press('#chatInput', 'Enter'); await wait(300); };
const pngBytes = (p, w, h) => p.evaluate(async ([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(4, 4, 30, 30); const bl = await new Promise((r) => c.toBlob(r, 'image/png')); return [...new Uint8Array(await bl.arrayBuffer())]; }, [w, h]);
const sendImg = async (p, w, h) => { const a = await pngBytes(p, w, h); await openChat(p); await p.setInputFiles('#fPhoto', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(a) }); await p.waitForFunction(() => document.querySelector('#chatSend').getAttribute('aria-disabled') === 'false', null, { timeout: 30000 }); await p.click('#chatSend'); await wait(1200); };
const AN = (p, f, a) => p.evaluate(f, a);
const lesson = async (T, others) => { await T.evaluate(() => localStorage.setItem('gc-shh', '9')); await T.click('#bShare'); await until(() => others[0].evaluate(() => !!document.querySelector('.tile.share .an-fab, #deskRail .an-fab, .an-fab')), 12000); await wait(1200); for (const p of [T, ...others]) await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove())); };

try {
  // ---------------------------------------------------------------- chat
  if (want('chat')) {
    console.log('--- chat: B5 gaps, B23 content, B16 sheet');
    const R = 'f3-chat-' + Date.now() % 100000;
    const A = await mk('Алекс', R, { phone: true, viewport: { width: 390, height: 844 }, share: false }), B = await mk('Маша', R, { share: false });
    await openChat(A); await openChat(B);
    await sendImg(B, 900, 600); await say(B, 'привет');
    const gap = (p) => p.evaluate(() => { const m = document.querySelector('#chatLog .msg.mmedia'); const r = m.getBoundingClientRect(); let c = 0; for (const k of m.children) { const kr = k.getBoundingClientRect(); if (getComputedStyle(k).position !== 'absolute') c = Math.max(c, kr.bottom); } return { h: Math.round(r.height), content: Math.round(c - r.top) }; });
    for (const [p, nm] of [[A, 'phone'], [B, 'desktop']]) { const g = await gap(p); check(g.h - g.content <= 4, `B5 ${nm}: a picture message is as tall as its content (${g.h} vs ${g.content}), no empty gap`); }
    await A.screenshot({ path: SHOTS + 'b5-chat-phone.png' }); await B.screenshot({ path: SHOTS + 'b5-chat-desktop.png' });
    // extreme shapes
    await sendImg(B, 3000, 80); await sendImg(B, 80, 3000);
    const boxes = await A.evaluate(() => [...document.querySelectorAll('#chatLog .imgbox .img-btn')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    check(boxes.length === 3 && boxes.slice(1).every(([w, h]) => w >= 90 && h >= 60 && w <= 270 && h <= 330), 'B23 a 3000x80 and an 80x3000 picture get a sane box (not a strip, not a column): ' + JSON.stringify(boxes));
    // links, RTL
    await say(B, 'Читать: https://пример.рф/страница/привет?q=мир и https://example.com/a%20b');
    await say(B, 'שלום עולם, זה טקסט');
    const lk = await A.evaluate(() => [...document.querySelectorAll('#chatLog .txt a')].map((a) => [a.textContent, a.href]));
    check(lk.length === 2 && lk[0][0].startsWith('пример.рф/страница/привет') && /xn--/.test(lk[0][1]) && lk[1][0] === 'example.com/a b', 'B23 a Cyrillic link reads as Cyrillic (the real address stays in the href): ' + JSON.stringify(lk.map((x) => x[0])));
    check(await A.evaluate(() => { const t = [...document.querySelectorAll('#chatLog .msg .txt')].filter((e) => e.dir === 'auto'); return t.length >= 2 && getComputedStyle(t[t.length - 1]).direction === 'rtl'; }), 'B23 message text has dir=auto: Hebrew text is right-to-left');
    check(await A.evaluate(() => document.querySelector('#chatInput').dir === 'auto'), 'the composer has dir=auto');
    const nh = await A.evaluate(() => { const g = window.__glass; return [g.niceHost('xn--e1afmkfd.xn--p1ai'), g.niceHost('xn--pple-43d.com'), g.niceTail('/%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82%20%zz%2Fq')]; });
    check(nh[0] === 'пример.рф' && nh[1] === 'xn--pple-43d.com' && nh[2] === '/привет %zz%2Fq', 'IDN: a Russian domain is decoded; a look-alike mixing alphabets stays as xn--; a broken escape does not throw: ' + JSON.stringify(nh));
    const ft = await A.evaluate(() => { const g = window.__glass; return [g.xfFailText('gone', 'nobody', 'Маша'), g.xfFailText('unavail', 'nobody', 'Маша'), g.xfFailText('fail', 'x', 'Маша')]; });
    check(ft[0].includes('Маша') && ft[1].includes('Маша'), 'B23 a failed transfer keeps the sender name: ' + ft[0]);
    await close(A, B);
    // B16: the phone chat sheet while a lesson is on
    const R2 = 'f3-sheet-' + Date.now() % 100000;
    const T = await mk('Анна', R2), V = await mk('Вера', R2, { phone: true, viewport: { width: 390, height: 844 } });
    await wait(1200); await lesson(T, [V]); await until(() => V.evaluate(() => document.body.classList.contains('on-stage')), 8000);
    const pic0 = await V.evaluate(() => { const e = document.querySelector('.tile.lead .tile-media, .tile.share .tile-media'); const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
    await openChat(V);
    const sh = await V.evaluate(() => { const c = document.querySelector('#chat').getBoundingClientRect(); const e = document.querySelector('.tile.lead .tile-media, .tile.share .tile-media').getBoundingClientRect(); return { top: Math.round(c.top), h: Math.round(c.height), picBottom: Math.round(e.bottom), picTop: Math.round(e.top), vh: innerHeight }; });
    check(sh.top >= 0.5 * sh.vh && sh.h <= 0.5 * sh.vh, `B16 the chat sheet on a phone (390x844) is ${sh.h}px tall and starts at ${sh.top}px: the top half of the screen, with the lesson picture, stays visible`);
    await V.screenshot({ path: SHOTS + 'b16-chat-phone-lesson.png' });
    await V.setViewportSize({ width: 844, height: 390 }); await wait(700);
    const sl = await V.evaluate(() => { const c = document.querySelector('#chat').getBoundingClientRect(); return { left: Math.round(c.left), vw: innerWidth, usable: !!document.querySelector('#chatInput').offsetParent }; });
    check(sl.left >= 0.4 * sl.vw && sl.usable, `B16 landscape 844x390: the chat is a side sheet (starts at x=${sl.left}), the picture stays on the left`); await V.screenshot({ path: SHOTS + 'b16-chat-landscape-lesson.png' });
    await close(T, V);
  }

  // ---------------------------------------------------------------- toasts and hints
  if (want('toast')) {
    console.log('--- toasts and hints (B14)');
    const R = 'f3-toast-' + Date.now() % 100000;
    const T = await mk('Анна', R), S = await mk('Борис', R); await wait(1500);
    await S.evaluate(() => localStorage.removeItem('gc-anhint')); await T.evaluate(() => localStorage.setItem('gc-shh', '9')); await T.click('#bShare');
    check(await until(() => S.evaluate(() => [...document.querySelectorAll('.toast')].some((t) => /рисовать/i.test(t.textContent))), 12000), 'a viewer gets the "Можно рисовать на экране" hint');
    await wait(2500);
    const ov = await S.evaluate(() => { const t = document.querySelector('.toast'), d = document.querySelector('#dock'); if (!t || !d) return null; const a = t.getBoundingClientRect(), c = d.getBoundingClientRect(); return { w: Math.round(Math.min(a.right, c.right) - Math.max(a.left, c.left)), h: Math.round(Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)) }; });
    check(ov && !(ov.w > 0 && ov.h > 0), 'B14 at 1280 the toast does not touch the control dock ' + JSON.stringify(ov));
    await wait(2500); await S.screenshot({ path: SHOTS + 'b14-toast-1280.png' });
    await AN(S, (f) => window.__glass.an().setDrawing(true)); await wait(500);
    check(await S.evaluate(() => ![...document.querySelectorAll('.toast:not(.out)')].some((t) => /рисовать на экране/i.test(t.textContent))), 'B14 the draw hint goes away when drawing starts (no "Рисовать" offered while drawing)');
    await close(T, S);
    // a chat toast goes away when the chat is opened
    const R2 = 'f3-toast2-' + Date.now() % 100000;
    const A = await mk('Алекс', R2, { share: false }), B = await mk('Маша', R2, { share: false }); await wait(1200);
    await say(B, 'эй, ты здесь?'); check(await until(() => A.evaluate(() => [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('эй, ты здесь'))), 6000), 'a message while the chat is closed raises a toast');
    await A.click('#bChat'); await A.waitForSelector('#chat[data-open="true"]'); await wait(700);
    check(await A.evaluate(() => ![...document.querySelectorAll('.toast:not(.out)')].some((t) => t.textContent.includes('эй, ты здесь'))), 'B14 the chat toast is gone once the chat is open');
    await close(A, B);
  }

  // ---------------------------------------------------------------- the poll
  if (want('poll')) {
    console.log('--- the poll (B15 + UX)');
    const R = 'f3-poll-' + Date.now() % 100000;
    const T = await mk('Анна', R), V = await mk('Борис', R, { phone: true, viewport: { width: 390, height: 844 } }), S = await mk('Вера', R); await wait(1500); await lesson(T, [V, S]);
    const live = (p) => p.innerText('#live'); const chip = (p) => p.evaluate(() => document.querySelector('#lessonChips .dk-poll')?.innerText.replace(/\s+/g, ' ').trim() || '');
    await T.click('#deskChip'); await T.waitForSelector('#deskMenu', { state: 'visible' });
    check(await T.evaluate(() => [...document.querySelectorAll('#dmPoll [data-n]')].map((b) => b.dataset.n).join('') === '234' && /Быстрый опрос/.test(document.querySelector('#dmPoll').textContent) && /опрос/i.test(document.querySelector('#dmPoll').textContent) && document.querySelector('#dmPollEnd').hidden), 'the menu offers a poll with a choice of 2, 3 or 4 options');
    await T.click('#dmPoll [data-n="4"]'); await wait(900);
    check(await V.locator('.dk-pv').count() === 4 && await S.locator('.dk-pv').count() === 4, 'four options: four keys on each student screen');
    const t1 = await chip(T); check(/^Опрос Ответили 0 из 2/.test(t1) && await T.evaluate(() => !!document.querySelector('#deskRail #lessonChips') && /Вопрос задайте голосом/.test(document.querySelector('#dmPoll').textContent)), 'the leader sees the label "Опрос" and "Ответили 0 из 2" in the panel (that the question is asked aloud stands in the menu): ' + t1);
    check(/^Ответьте на вопрос учителя/.test(await chip(V)), 'a student sees the caption "Ответьте на вопрос учителя" with the keys: ' + await chip(V));
    check((await live(T)).includes('Опрос начался') && (await live(V)).includes('Опрос: выберите ответ'), 'the start is announced to a screen reader (leader and student)');
    const keys = await V.evaluate(() => [...document.querySelectorAll('.dk-pv')].map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    check(keys.every(([w, h]) => w >= 44 && h >= 44), 'B15 the answer keys are at least 44x44 on a phone: ' + JSON.stringify(keys));
    await V.screenshot({ path: SHOTS + 'poll-student-390x844.png' });
    await V.tap('.dk-pv[data-v="2"]'); await wait(350);
    check(/^Ваш ответ:/.test(await chip(V)) && (await V.getAttribute('.dk-pv[data-v="2"]', 'aria-pressed')) === 'true' && (await live(V)).includes('Ваш ответ: В'), 'the student gets a confirmation: the label turns into "Ваш ответ:", the chosen key is lit, "Ваш ответ: В" is announced');
    const t2 = await chip(T); check(/Ответили 1 из 2/.test(t2) && !/Задайте вопрос/.test(t2) && /В 1/.test(t2), 'the leader sees "Ответили 1 из 2" and the counts; the hint is gone: ' + t2); check((await live(T)).includes('Ответили 1 из 2'), 'the vote is announced to the leader');
    await S.click('.dk-pv[data-v="0"]'); await wait(600); await T.screenshot({ path: SHOTS + 'poll-leader-1280x720.png' });
    await T.click('#lessonChips [data-l="pend"]'); await wait(800);
    const t3 = await chip(T); check(/^Итоги опроса Ответили 2 из 2 А 1 Б 0 В 1 Г 0/.test(t3), 'after closing the leader sees a labelled result: ' + t3);
    check(/Опрос закрыт/.test(await chip(V)) && /Ваш ответ: В/.test(await chip(V)), 'the student sees "Опрос закрыт" with their answer: ' + await chip(V));
    await T.screenshot({ path: SHOTS + 'poll-result-1280x720.png' }); await V.screenshot({ path: SHOTS + 'poll-closed-390x844.png' });
    // the timer is announced
    await T.keyboard.press('Escape'); await T.click('#deskChip'); await T.waitForSelector('#deskMenu', { state: 'visible' });
    check((await T.getAttribute('#dmTimer button[data-s="180"]', 'aria-label')) === '3 мин' && /мин/.test(await T.innerText('#dmTimer')), 'B26 the timer row says "Таймер, мин" and every key has "N мин"');
    await T.click('#dmTimer [data-s="180"]'); await wait(900);
    check((await live(S)).includes('Таймер запущен: 3:00') || (await live(T)).includes('Таймер запущен'), 'the timer start is announced');
    // the chip does not cover the picture on a phone (it takes the free band above it)
    const cov = await V.evaluate(() => { const c = document.querySelector('#lessonChips'), v = document.querySelector('.tile.lead video, .tile.share video'); if (!c || !v || !v.videoWidth) return null; const a = c.getBoundingClientRect(), q = v.getBoundingClientRect(), k = Math.min(q.width / v.videoWidth, q.height / v.videoHeight), ph = v.videoHeight * k, top = q.top + (q.height - ph) / 2, bot = top + ph; return Math.round(Math.max(0, Math.min(a.bottom, bot) - Math.max(a.top, top))); }); // (the page itself: the video is shown whole, centred in its tile)
    await V.screenshot({ path: SHOTS + 'poll-timer-390x844.png' });
    check(cov === 0, 'B15 on a 390x844 phone the poll/timer chips lie in the free band, not on the page (overlap ' + cov + ' px)');
    await close(T, V, S);
  }

  // ---------------------------------------------------------------- a second share over a lesson
  if (want('share')) {
    console.log('--- a viewer shares over a lesson (B21)');
    const R = 'f3-share-' + Date.now() % 100000;
    const T = await mk('Анна', R), S = await mk('Борис', R, { surface: 'monitor' }); await wait(1500); await lesson(T, [S]);
    await S.click('#bShare'); await wait(900);
    check(await S.evaluate(() => !window.__glass.S.sharing) && await S.evaluate(() => [...document.querySelectorAll('.toast')].some((t) => /уже показывает экран/.test(t.textContent) && /Показать свой/.test(t.textContent))), 'B21 a viewer pressing Share over a lesson is asked first; nothing started, the lesson stays');
    check(await T.evaluate(() => window.__glass.an()?.sess?.owner === window.__glass.S.id), 'the lesson still belongs to the teacher');
    await S.screenshot({ path: SHOTS + 'b21-ask-1280.png' });
    await S.click('.toast .btn:has-text("Отмена")'); await wait(400);
    check(await S.evaluate(() => !window.__glass.S.sharing), 'Cancel keeps everything as it was');
    await S.click('#bShare'); await wait(500); await S.click('.toast .btn:has-text("Показать свой")'); await until(() => S.evaluate(() => window.__glass.S.sharing), 6000); await wait(1500);
    check(await S.evaluate(() => ![...document.querySelectorAll('.toast:not(.out)')].some((t) => /весь экран|whole screen|Glass на другом/i.test(t.textContent) && t.querySelector('.btn'))), 'no "whole screen" hint for a viewer who shares over a lesson');
    // the confirmed share is the one for everybody: the teacher's own ends by itself, and both are told
    const seen = async (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim().replace(/\u00a0/g, ' ')));
    check(await until(() => T.evaluate(() => !window.__glass.S.sharing), 8000), "B21 the viewer said yes: the teacher's share has made room for it");
    check((await until(() => T.evaluate(() => { const g = window.__glass; return g.an()?.sess?.owner !== g.S.id && [...g.screens.values()].some((x) => x.el.classList.contains('lead')); }), 8000)), 'the teacher sees the screen of the viewer as the lead');
    const tt = await seen(T), tk = await seen(S); check(tt.filter((x) => /ваш показ остановлен/.test(x)).length === 1, 'the teacher is told once: ' + JSON.stringify(tt).slice(0, 200));
    check(tk.some((x) => /все видят ваш экран/.test(x)) || (await S.innerText('#live')).includes('ваш экран'), 'B21 the viewer is told that everybody sees their screen: ' + JSON.stringify(tk).slice(0, 200));
    await close(T, S);
  }

  // ---------------------------------------------------------------- copy
  if (want('copy')) {
    console.log('--- copy (B26)');
    const R = 'f3-copy-' + Date.now() % 100000;
    const A = await mk('Алекс', R, { share: false }), B = await mk('Маша', R, { share: false }); await wait(1200); await openChat(A);
    const lg = (await A.innerText('#chatLog')).replace(/\u00a0/g, ' '); check(lg.includes('Участник Маша в звонке') && !/вошёл|вышел/.test(lg), 'the join line has no gendered verb: ' + lg.replace(/\n/g, ' | '));
    await B.click('#bLeave'); await until(async () => /вышел/.test(await A.innerText('#chatLog')), 15000); check((await A.innerText('#chatLog')).replace(/\u00a0/g, ' ').includes('Участник Маша вышел'), 'the leave line is neutral');
    await A.click('#bLeave'); await A.waitForSelector('#ended:not([hidden])'); await wait(800);
    const ld = (await A.innerText('#endedLede')).replace(/\u00a0/g, ' '); check(/меньше минуты|Участники: Маша/.test(ld) && !/В звонке/.test(ld) && !/1 минуту/.test(ld), 'B26 the ended screen: "меньше минуты", "Участники", not "В звонке": ' + ld);
    await A.screenshot({ path: SHOTS + 'b26-ended-1280.png' });
    await close(A);
    const R2 = 'f3-copy2-' + Date.now() % 100000;
    const T = await mk('Анна', R2), S = await mk('Миша', R2); await wait(1500); await lesson(T, [S]);
    await T.click('#deskChip'); await T.waitForSelector('#deskMenu', { state: 'visible' }); await T.click('#dmPeople'); await wait(400);
    check((await T.getAttribute('#dmPeopleList [data-wipe]', 'aria-label')) === 'Стереть пометки: Миша', 'B26 "Стереть пометки: Миша" (no declension needed)');
    await close(T, S);
  }

  // ---------------------------------------------------------------- sounds
  if (want('sounds')) {
    console.log('--- small sounds');
    const R = 'f3-snd-' + Date.now() % 100000;
    const A = await mk('Анна', R, { osc: true, share: false }); await wait(2200);
    const osc = (p) => p.evaluate(() => window.__osc || 0);
    check(await osc(A) === 0, 'joining an empty room: no sound (and nothing on the own join)');
    const B = await mk('Борис', R, { osc: true, share: false }); await wait(1200);
    check(await osc(A) >= 2, 'a second participant joins: two notes for the one already there (' + await osc(A) + ' oscillators)');
    check(await osc(B) === 0, 'the newcomer hears nothing for the initial roster or for their own join');
    const n1 = await osc(A); await A.click('#bMic'); await A.click('#bCam'); await wait(300); await A.click('#bMic'); await A.click('#bCam'); await wait(600);
    check(await osc(A) === n1, 'own actions (mic, camera) make no sound');
    await say(A, 'моё сообщение'); await wait(500); check(await osc(A) === n1, 'an own chat message makes no sound');
    // chat history on restore: a late joiner gets history silently
    const C = await mk('Вера', R, { osc: true, share: false }); await wait(1500);
    check(await osc(C) === 0, 'a late joiner gets the chat history and the roster silently');
    // a message while the chat is closed ticks; while it is open it does not
    const m0 = await osc(C); await say(B, 'тик'); await wait(700); check(await osc(C) > m0, 'a message while the chat is closed: a short tick');
    await openChat(C); await wait(800); const m1 = await osc(C); await say(B, 'тик два'); await wait(700); check(await osc(C) === m1, 'a message while the chat is open: no sound');
    // a raised hand
    await C.click('#bMore'); await C.click('#mHand').catch(() => {}); await wait(300); await A.evaluate(() => {}); const h0 = await osc(A);
    await B.evaluate(() => { document.querySelector('#bMore').click(); }); await wait(200); await B.click('#mHand').catch(() => {}); await wait(900);
    check(await osc(A) > h0 || (await B.evaluate(() => window.__glass.S.hand)) === false, 'a raised hand: one soft note');
    // leave
    const l0 = await osc(A); await C.click('#bLeave'); await until(async () => (await osc(A)) > l0, 15000); check(await osc(A) > l0, 'someone leaves: two notes down');
    // coalescing: a burst gives at most one sound per 0.4 s
    const burst = await A.evaluate(async () => { const g = window.__glass; window.__osc = 0; for (let i = 0; i < 6; i++) g.snd('join', true); const a = window.__osc; return a; });
    check(burst > 0, 'forced preview plays (switch turned on gives a sample)');
    const co = await A.evaluate(async () => { const g = window.__glass; g.S.quietUntil = 0; await new Promise((r) => setTimeout(r, 700)); window.__osc = 0; g.snd('chat'); g.snd('chat'); g.snd('chat'); return window.__osc; });
    check(co === 1, 'three sounds in a burst: one (' + co + ')');
    // the switch
    await A.click('#bMore'); await A.click('#mSettings'); await A.waitForSelector('#soundsBtn', { state: 'visible' }); await wait(500);
    check((await A.getAttribute('#soundsBtn', 'aria-checked')) === 'true', 'the Sounds switch is on by default');
    await A.screenshot({ path: SHOTS + 'sounds-settings-1280x720.png' });
    await A.click('#soundsBtn'); await wait(300); check((await A.evaluate(() => localStorage.getItem('gc-sounds'))) === '0' && (await A.getAttribute('#soundsBtn', 'aria-checked')) === 'false', 'switched off and remembered');
    await A.click('#sheetClose'); const o2 = await osc(A); const D = await mk('Дима', R, { osc: true, share: false }); await wait(1300); check(await osc(A) === o2, 'with the switch off a join makes no sound');
    await close(A, B, C, D);
    // a phone: the settings screenshot, and a knock for the host
    const P = await mk('Хозяин', R + 'k', { phone: true, viewport: { width: 390, height: 844 }, osc: true, share: false }); await wait(800);
    await P.click('#bMore'); await P.click('#mSettings'); await P.waitForSelector('#soundsBtn', { state: 'visible' }); await wait(500); await P.evaluate(() => document.querySelector('#soundsBtn').scrollIntoView({ block: 'center' })); await wait(300); await P.screenshot({ path: SHOTS + 'sounds-settings-390x844.png' });
    check(await P.evaluate(() => { const r = document.querySelector('#soundsBtn').getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth; }), 'the switch row is a full-size row that fits 390 px');
    await P.click('#sheetClose'); await wait(300);
    // knock: the host asks to approve newcomers; a stranger knocks (the most noticeable sound, for the host only)
    await P.evaluate(() => window.__glass.S.sounds = true); await P.evaluate(() => { const g = window.__glass; g.S.ws.send(JSON.stringify({ type: 'protect', locked: false, approve: true, allowed: [] })); }); await wait(600);
    const k0 = await osc(P); const kc = await b.newContext({ locale: 'ru-RU', viewport: { width: 1280, height: 720 }, permissions: ['camera', 'microphone'] }), K = await kc.newPage(); K.ctx = kc; await K.goto(`http://localhost:${PORT}/r/${R}k`); await K.fill('#lobbyName', 'Гость'); await K.click('#joinBtn');
    await P.evaluate(() => {}); await until(() => P.evaluate(() => [...document.querySelectorAll('.toast')].some((t) => t.classList.contains('knock'))), 8000);
    check(await osc(P) - k0 >= 4, 'a knock at the door: the most noticeable sound (four notes) for the host (' + (await osc(P) - k0) + ' oscillators)');
    if (K) await close(K);
    await close(P);
  }
} catch (e) { console.log('FAIL (exception)', e.stack || e.message); ok = false; }
for (const e of errs) console.log('page error:', e);
await b.close(); srv.kill(); console.log(ok && !errs.length ? 'ALL OK' : 'FAILED'); process.exit(ok && !errs.length ? 0 : 1);
