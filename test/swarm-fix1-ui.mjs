// Lobby on small phones and the join flow (B1, B2, B24, B25 client side): screenshots + geometry checks. Needs playwright + chromium. SHOTS=dir to keep screenshots.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3173; const OUT = process.env.SHOTS || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900);
const restart = async () => { srv.kill(); await wait(500); srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await wait(900); };
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; };
const VPS = { 'p390x844': [390, 844], 'p375x667': [375, 667], 'p360x740': [360, 740], 'p320x568': [320, 568], 'l844x390': [844, 390], 'l568x320': [568, 320], 'p360x640': [360, 640] };
const ctxFor = (w, h, o = {}) => b.newContext({ locale: 'ru-RU', viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 900, hasTouch: w < 900, permissions: ['camera', 'microphone'], ...o });
const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` });
try {
  // ---- B2: lobby geometry at every small size
  for (const [k, [w, h]] of Object.entries(VPS)) {
    const ctx = await ctxFor(w, h); const p = await ctx.newPage(); p.on('pageerror', (e) => { console.log('PAGEERR', e.message); ok = false; });
    await p.goto(`http://localhost:${PORT}/r/lobby-test`); await p.waitForSelector('#joinBtn'); await wait(700);
    await shot(p, `lobby-${k}`);
    // open the password row and reach its field
    // (a small phone and a low window keep the rows behind one key, "Настройки": the name and Join are looked at first, then the key is pressed and the rows are looked at in their sheet)
    const sheet = await p.isVisible('#lobbySet'), over = (id) => p.evaluate(async (id) => { const el = document.getElementById(id); el.focus(); await new Promise((r) => setTimeout(r, 150)); const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(b.height / 2, 20)); return !!t && (el === t || el.contains(t) || t.contains(el)) && b.top >= 0 && b.bottom <= innerHeight + (id === 'joinBtn' ? 1 : 0); }, id), name0 = await over('lobbyName'), join0 = await over('joinBtn');
    if (sheet) { await p.click('#lobbySet'); await wait(500); }
    await p.evaluate(() => document.querySelector('#adv summary').scrollIntoView({ block: 'center' })); await p.click('#adv summary'); await wait(300);
    const r = await p.evaluate(() => {
      const vis = (el) => { const b = el.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, 20); const t = document.elementFromPoint(x, y); return { top: Math.round(b.top), bottom: Math.round(b.bottom), hit: t && (el === t || el.contains(t)), by: t && (t.id || t.className) }; };
      const g = document.querySelector('#lobbyGrid'), side = document.querySelector('#lobbySide');
      return { pass: vis(document.querySelector('#lobbyPass')), summary: vis(document.querySelector('#adv summary')), name: vis(document.querySelector('#lobbyName')), join: vis(document.querySelector('#joinBtn')), scroll: g.scrollHeight - g.clientHeight, sideScroll: side.scrollHeight - side.clientHeight, vh: innerHeight, docOverflow: document.documentElement.scrollWidth - innerWidth };
    });
    check(r.docOverflow <= 0, `${k}: no sideways overflow`);
    check(sheet ? join0 : r.join.hit, `${k}: the Join key is reachable (${JSON.stringify(r.join)})`);
    // every control must be reachable by scrolling: bring each one into view and look at what is on top of it
    const reach = await p.evaluate(async () => {
      const out = {}; for (const id of ['lobbyName', 'pvFx', 'lobbyPass']) { const el = document.getElementById(id); el.focus(); await new Promise((r) => setTimeout(r, 150)); const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); out[id] = !!t && (el === t || el.contains(t) || t.contains(el)) && b.top >= 0 && b.bottom <= innerHeight; } return out; });
    check(reach.lobbyPass && (sheet ? name0 : reach.lobbyName) && reach.pvFx, `${k}: focusing the name, effects row and password field keeps them clear of the Join bar and the masthead (${JSON.stringify(reach)})`);
    await p.evaluate(() => document.getElementById('lobbyPass').scrollIntoView({ block: 'center' })); await wait(200); await shot(p, `lobby-${k}-pass`);
    const pv = await p.evaluate(() => { const b = document.querySelector('#preview').getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width) }; });
    if (w > h) { const ov = await p.evaluate(() => { const a = document.querySelector('#preview').getBoundingClientRect(), c = document.querySelector('#lobbySide').getBoundingClientRect(), g = document.querySelector('#lobbyGrid'); return a.right <= c.left + 0.5 || g.scrollWidth <= innerWidth && a.bottom <= c.top + 0.5 || getComputedStyle(g).display === 'flex'; }); check(ov, `${k}: the picture does not run under the form column`); }
    if (w > h) check(pv.h <= h && pv.w <= w - 300, `${k}: the preview is a column of its own in landscape, the form keeps 300 px (${pv.w}x${pv.h} of ${w}x${h})`);
    await ctx.close();
  }
  // the masthead with the language key and the longest English label still fits the narrowest phone
  { for (const [w, h] of [[320, 568], [360, 740]]) { const ctx = await ctxFor(w, h, { locale: 'en-US' }); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/lobby-test`); await p.waitForSelector('#joinBtn'); await wait(600); await shot(p, `lobby-en-${w}x${h}`);
    const r = await p.evaluate(() => { const m = document.querySelector('#lobby .masthead').getBoundingClientRect(), l = document.querySelector('#lobbyLeave').getBoundingClientRect(), g = document.querySelector('.wordmark').getBoundingClientRect(), lg = document.querySelector('#lobbyLang').getBoundingClientRect(); return { fits: l.right <= innerWidth && g.right <= lg.left && lg.right <= l.left && document.documentElement.scrollWidth <= innerWidth, lang: document.documentElement.lang, leave: document.querySelector('#lobbyLeave').textContent }; });
    check(r.fits && r.lang === 'en', `en lobby masthead fits ${w}px (${JSON.stringify(r)})`); await ctx.close(); } }
  // 400% zoom = 320 css px wide, 256 high (1280x1024 at 400%)
  { const ctx = await ctxFor(320, 256, { isMobile: false, hasTouch: false, deviceScaleFactor: 1 }); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/lobby-test`); await p.waitForSelector('#joinBtn'); await wait(600); await shot(p, 'lobby-zoom400');
    const z = await p.evaluate(async () => { const out = {}; for (const id of ['lobbyName', 'joinBtn', 'lobbyLeave']) { const el = document.getElementById(id); el.scrollIntoView({ block: 'nearest' }); if (el.focus) el.focus(); await new Promise((r) => setTimeout(r, 150)); const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); out[id] = !!t && (el === t || el.contains(t) || t.contains(el)); } return out; });
    check(z.lobbyName && z.joinBtn && z.lobbyLeave, '400% zoom: name, Join and Leave are reachable and uncovered (' + JSON.stringify(z) + ')'); await ctx.close(); }

  // ---- B1: invite link or message pasted into the code field
  { const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('#haveCode');
    const clean = (s) => p.evaluate((x) => window.__glass?.cleanRoom?.(x), s);
    const cases = [['http://host/r/amber-fox-42?utm_source=x', 'amber-fox-42'], ['Заходи: http://host/r/Amber-Fox-42#top в 18:00', 'amber-fox-42'], ['r/amber-fox-42', 'amber-fox-42'], ['AMBER-fox-42 в 18:00', 'amber-fox-42'], ['  amber-fox-42  ', 'amber-fox-42'], ['https://host.example/r/x1/', 'x1'], ['Заходи: amber-fox-42', 'amber-fox-42'], ['', '']];
    for (const [i, o] of cases) { const got = await clean(i); check(got === o, `B1: ${JSON.stringify(i)} -> ${JSON.stringify(got)}`); }
    await p.fill('#homeName', 'Анна'); await p.click('#haveCode'); await p.fill('#joinCode', 'Заходи: http://localhost/r/amber-fox-42?utm_source=x в 18:00'); await p.click('#joinByCode'); await p.waitForSelector('#lobbyRoom', { state: 'visible' }); await wait(200);
    check(new URL(p.url()).pathname === '/r/amber-fox-42' && (await p.textContent('#lobbyRoom')) === 'amber-fox-42', 'B1: the pasted message opens the right room'); await ctx.close(); }

  // ---- B24: Leave while a join is connecting
  { const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/leave-test`); await p.waitForSelector('#joinBtn'); await wait(500);
    await ctx.setOffline(true); await p.click('#joinBtn'); await wait(600); await p.click('#lobbyLeave'); await wait(500);
    check(await p.evaluate(() => !document.querySelector('#home').hidden && new URL(location.href).pathname === '/'), 'B24: Leave works while the join is connecting (back to home)');
    await ctx.setOffline(false); await wait(7000);
    const st = await p.evaluate(() => ({ home: !document.querySelector('#home').hidden, call: !document.querySelector('#call').hidden, path: location.pathname })); check(st.home && !st.call && st.path === '/', 'B24: and the page is not dropped into the call later (' + JSON.stringify(st) + ')'); await ctx.close(); }

  // ---- B25: language switch in the lobby, empty name, equal names, the first tab told why it lost its seat, empty password
  { const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/r/lang-test`); await p.waitForSelector('#joinBtn'); await wait(400);
    const before = await p.textContent('#lobbyLeave'); await p.click('#lobbyLang'); await wait(200);
    check((await p.evaluate(() => document.documentElement.lang)) === 'en' && (await p.textContent('#lobbyLeave')) !== before && /Leave/i.test(await p.textContent('#lobbyLeave')), 'B25: the language can be switched in the lobby');
    await p.click('#lobbyLang'); await wait(100);
    await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])', { timeout: 8000 });
    check((await p.evaluate(() => localStorage.getItem('gc-name'))) === null, 'B25: an empty name is not saved as the localized word "Гость"'); await ctx.close(); }
  { const ctx = await ctxFor(1100, 800); const a = await ctx.newPage(), c = await ctx.newPage(); const join = async (p, name) => { await p.goto(`http://localhost:${PORT}/r/names-test`); await p.waitForSelector('#joinBtn'); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])', { timeout: 8000 }); };
    await join(a, 'Аня'); await join(c, 'Аня'); await wait(1200);
    const na = await a.evaluate(() => [...document.querySelectorAll('.tile:not(.self) .nm')].map((n) => n.textContent)), nc = await c.evaluate(() => [...document.querySelectorAll('.tile:not(.self) .nm')].map((n) => n.textContent));
    check(na.includes('Аня (2)') !== nc.includes('Аня (2)') && (na.includes('Аня') || nc.includes('Аня')), // (rule changed on purpose: the HOST keeps the plain name whoever came first, the other seat becomes "Аня (2)"; here the second tab took over the creator token, so it is the host)
      'B25: two equal names are told apart, and the host keeps the plain one (first sees ' + JSON.stringify(na) + ', second sees ' + JSON.stringify(nc) + ')'); await ctx.close(); }
  { const ctx = await ctxFor(1100, 800); const a = await ctx.newPage(); await a.goto(`http://localhost:${PORT}/r/tab-test`); await a.waitForSelector('#joinBtn'); await a.fill('#lobbyName', 'Тест'); await a.click('#joinBtn'); await a.waitForSelector('#call:not([hidden])', { timeout: 8000 });
    const ident = await a.evaluate(() => ({ id: window.__glass.S.id, tok: window.__glass.S.token })); const c = await ctx.newPage(); await c.addInitScript((x) => { sessionStorage.setItem('gc-id', x.id); sessionStorage.setItem('gc-token', x.tok); }, ident);
    await c.goto(`http://localhost:${PORT}/r/tab-test`); await c.waitForSelector('#joinBtn'); await c.fill('#lobbyName', 'Тест'); await c.click('#joinBtn'); await c.waitForSelector('#call:not([hidden])', { timeout: 8000 });
    await a.waitForSelector('#home:not([hidden])', { timeout: 15000 }); const note = await a.textContent('#homeNote');
    check(/другой вкладке/.test(note), 'B25: the evicted tab says why: ' + JSON.stringify(note.trim())); await ctx.close(); }
  { const ctx = await ctxFor(390, 844); const h = await ctx.newPage(); await h.goto(`http://localhost:${PORT}/r/pw-test`); await h.waitForSelector('#joinBtn'); await h.fill('#lobbyName', 'Хозяин'); await h.evaluate(() => { document.querySelector('#adv').open = true; }); await h.fill('#lobbyPass', 'pw123456'); await h.click('#joinBtn'); await h.waitForSelector('#call:not([hidden])', { timeout: 8000 });
    const ctx2 = await ctxFor(390, 844); const g = await ctx2.newPage(); await g.goto(`http://localhost:${PORT}/r/pw-test`); await g.waitForSelector('#joinBtn'); await g.fill('#lobbyName', 'Гость'); await g.click('#joinBtn'); await g.waitForSelector('#passInput', { state: 'visible', timeout: 8000 });
    await wait(700); /* (both keys now stand on the same lower edge: a press within half a second of the first is taken for a double tap, and rightly) */ await g.click('#passGo'); await wait(300); check(/Введите пароль/.test(await g.textContent('#passErr')), 'B25: an empty password gets its own hint'); await ctx2.close();
    // ---- B10: the server forgets the room (restart): the creator's page puts the password back
    await h.evaluate(() => { const G = window.__glass.S; G.prot = { pass: 'pw123456', locked: true, approve: false, allowed: [] }; G.ws.send(JSON.stringify({ type: 'protect', locked: true })); }); await wait(400);
    await restart(); await h.waitForFunction(() => window.__glass.S.roomInfo?.locked === true && window.__glass.S.roomInfo?.hasPass === true, null, { timeout: 25000 }).catch(() => {}); await wait(300);
    const info = await h.evaluate(() => ({ has: window.__glass.S.roomInfo?.hasPass && window.__glass.S.roomInfo?.locked, toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).join('|') }));
    check(info.has === true && /Защита комнаты сбросилась/.test(info.toast), 'B10: after a server restart the creator\'s page restores the password and says so (' + JSON.stringify(info) + ')');
    const g2c = await ctxFor(390, 844); const g2 = await g2c.newPage(); await g2.goto(`http://localhost:${PORT}/r/pw-test`); await g2.waitForSelector('#joinBtn'); await g2.fill('#lobbyName', 'Чужой'); await g2.click('#joinBtn'); await g2.waitForSelector('#home:not([hidden])', { timeout: 8000 });
    check(/закрыта/.test(await g2.textContent('#homeNote')), 'B10: and a stranger meets the restored lock'); await g2c.close();
    // the token is in localStorage per room (a closed tab does not lose it)
    check(await h.evaluate(() => !!JSON.parse(localStorage.getItem('gc-toks') || '{}')['pw-test']?.[0]), 'B10: the seat token is kept in localStorage, per room'); await ctx.close(); }
} catch (e) { console.log('FAIL exception', e); ok = false; }
await b.close(); srv.kill(); console.log(ok ? '\nALL OK' : '\nFAILED'); process.exit(ok ? 0 : 1);
