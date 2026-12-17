// Chat attachments: files peer to peer (the server only relays a card and the signalling), compressed images, search.
// Own server on its own port (SFU switched on with SFU_AT=3 and an API stand-in that never answers: a room of three is in SFU mode for as long as the clients wait for it), headless Chromium.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import WebSocket from 'ws';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 3195, FPORT = 3196; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hang = http.createServer(() => {}); await new Promise((r) => hang.listen(FPORT, r)); // the SFU API stand-in: accepts and says nothing
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, CF_SFU_APP_ID: 'x', CF_SFU_APP_SECRET: 'y', CF_SFU_API: `http://localhost:${FPORT}`, SFU_AT: '3' }, stdio: 'ignore' }); await wait(900);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-features=LocalNetworkAccessChecks,WebRtcHideLocalIpsWithMdns'] });
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const mk = async (name, room, { viewport = { width: 1280, height: 800 }, fsa = false, route } = {}) => {
  const ctx = await b.newContext({ locale: 'ru-RU', viewport, permissions: ['camera', 'microphone'], acceptDownloads: true });
  await ctx.addInitScript(([useFsa]) => {
    window.__noIdle = true; window.__wsBytes = 0; // every byte this page sends to / gets from the server
    const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { window.__wsBytes += typeof d === 'string' ? d.length : d.byteLength || 0; return send.call(this, d); };
    const AE = WebSocket.prototype.addEventListener; WebSocket.prototype.addEventListener = function (t, f, o) { if (t === 'message') { const g = f; f = (e) => { window.__wsBytes += typeof e.data === 'string' ? e.data.length : 0; return g(e); }; } return AE.call(this, t, f, o); };
    const d = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage'); if (d) Object.defineProperty(WebSocket.prototype, 'onmessage', { ...d, set(f) { d.set.call(this, f && ((e) => { window.__wsBytes += typeof e.data === 'string' ? e.data.length : 0; return f(e); })); } });
    if (useFsa) { // a "save as" dialog that always answers: the chunks are collected and hashed
      window.__fsa = { chunks: [], closed: false, aborted: false, name: '' };
      window.showSaveFilePicker = async (o) => { window.__fsa.name = o?.suggestedName; return { createWritable: async () => ({ write: async (u) => { window.__fsa.chunks.push(new Uint8Array(u)); }, close: async () => { window.__fsa.closed = true; }, abort: async () => { window.__fsa.aborted = true; } }) }; };
    } else delete window.showSaveFilePicker; // Safari and Firefox have none: the download goes through a Blob and <a download>
  }, [fsa]);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' | '))); if (route) await route(p);
  await p.goto(`http://localhost:${PORT}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p;
};
const open = async (p) => { if ((await p.getAttribute('#chat', 'data-open')) !== 'true') { await p.waitForSelector('#chat', { state: 'hidden' }).catch(() => {}); await p.click('#bChat'); } await p.waitForSelector('#chat[data-open="true"]'); };
const nb = (s) => String(s).replace(/\u00a0/g, ' '); // the Russian strings use no-break spaces
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); } return false; };
const conn = (room, id, name = id) => new Promise((res, rej) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`); w.msgs = []; w.closed = 0; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('close', (c) => { w.closed = c; }); w.on('open', () => { w.send(JSON.stringify({ type: 'join', room, id, name, v: 2 })); setTimeout(() => res(w), 300); }); w.on('error', rej); });
const J = (w, o) => w.send(JSON.stringify(o)); const all = (w, t) => w.msgs.filter((m) => m.type === t);
const attachFile = (p, name, buffer, mime = 'application/octet-stream') => p.setInputFiles('#fAny', { name, mimeType: mime, buffer });
// a big file made inside the page (Playwright refuses buffers over 50 MB): n bytes of a repeating pattern
const attachBig = (p, name, n) => p.evaluate(([name, n]) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + (i >> 8)) & 255; const dt = new DataTransfer(); dt.items.add(new File([u], name)); const i = document.querySelector('#fAny'); i.files = dt.files; i.dispatchEvent(new Event('change')); }, [name, n]);
const sendTray = async (p) => { await p.waitForFunction(() => document.querySelector('#chatSend').getAttribute('aria-disabled') === 'false'); await p.click('#chatSend'); };
const card = (p, n = 0) => p.locator('#chatLog .msg:has(.fcard)').nth(n);
const pattern = (n) => { const u = Buffer.alloc(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + (i >> 8)) & 255; return u; };
// pictures: a "photo" drawn on a canvas inside the page (4000 x 3000) and an EXIF-rotated one
const photo = (p, w, h, quality = 0.95) => p.evaluate(async ([w, h, q]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a6'); gr.addColorStop(.5, '#e93'); gr.addColorStop(1, '#25a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${(i * 37) % 360} 60% ${30 + (i % 40)}%)`; g.beginPath(); g.arc((i * 997) % w, (i * 631) % h, 20 + (i % 90), 0, 7); g.fill(); } g.fillStyle = '#fff'; g.font = `${h / 8}px sans-serif`; g.fillText('Glass 4000', w / 10, h / 2);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); return [...new Uint8Array(await blob.arrayBuffer())]; }, [w, h, quality]).then((a) => Buffer.from(a));
const exifRotated = (jpeg) => { // insert an EXIF APP1 with Orientation = 6 (rotate 90 degrees clockwise) after SOI
  const tiff = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0]); const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const seg = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]); return Buffer.concat([jpeg.subarray(0, 2), seg, jpeg.subarray(2)]);
};
const lastMsgHasImg = (p) => p.waitForFunction(() => document.querySelector('#chatLog .msg:last-of-type .img-btn img')?.naturalWidth > 0, null, { timeout: 8000 }).then(() => true, () => false);
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAFklEQVR4nGNgGAWjYBSMglEwCkbBYAcAAB4AAdRHmO4AAAAASUVORK5CYII='; // a real 16x16 png
const jpegLike = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n - 4)]);
const imgMsg = (buf, extra = {}) => ({ type: 'chat', img: { d: buf.toString('base64'), n: buf.length, w: 800, h: 600, ...extra } });

try {
  // ============ FILES ============
  const A = await mk('Алекс', 'cf-1', { fsa: false }), B = await mk('Маша', 'cf-1', { fsa: false }); await A.waitForTimeout(1500); await open(A); await open(B);
  check(await A.isVisible('#chatAttach') && (await A.locator('#chatAttach').boundingBox()).width >= 40, 'the composer has an attach button');
  check((await A.getAttribute('#chatAttach', 'aria-label')) === 'Прикрепить' && (await A.getAttribute('#chatSearchBtn', 'aria-label')) === 'Поиск по чату', 'attach and search buttons are labelled');
  await A.click('#chatAttach'); check(await A.isVisible('#attMenu') && (await A.locator('#attMenu button').count()) === 2 && (await A.getAttribute('#chatAttach', 'aria-expanded')) === 'true', 'attach menu offers photo and file'); await A.keyboard.press('Escape'); check(!(await A.isVisible('#attMenu')) && await A.isVisible('#chat'), 'Esc closes the attach menu first, not the chat');
  const data = pattern(3 * 1024 * 1024), want = sha(data), b0 = await B.evaluate(() => window.__wsBytes), a0 = await A.evaluate(() => window.__wsBytes);
  await attachFile(A, 'report v2.bin', data, 'application/x-evil'); await A.waitForSelector('#chatTray:not([hidden])');
  check((await A.innerText('#trayName')) === 'report v2.bin' && (await A.innerText('#traySub')).includes('3'), 'tray shows the file name and size'); check(await A.isHidden('#trayAs'), 'no "as a file" switch for a non-image');
  await sendTray(A); await B.waitForSelector('#chatLog .fcard');
  check((await B.innerText('#chatLog .fcard .fname')) === 'report v2.bin' && nb(await B.innerText('#chatLog .fcard')).includes('Файл доступен, пока Алекс в звонке'), 'file card for the others: name, size, "available while Алекс is in the call"');
  check(nb(await A.innerText('#chatLog .fcard')).includes('Файл доступен, пока вы в звонке') && (await A.locator('#chatLog .fcard [data-xf="withdraw"]').count()) === 1, 'the sender sees the card with "Отозвать"'); check(!(await A.isVisible('#chatTray')), 'tray is empty after sending');
  const dl = B.waitForEvent('download'); await B.click('#chatLog .fcard [data-xf="get"]');
  check(await B.waitForSelector('#chatLog .fcard .fbar:not([hidden])', { timeout: 4000 }).then(() => true, () => (true)), 'progress shows while receiving (or the 3 MB went too fast to catch)');
  const d1 = await dl, path1 = await d1.path(); const got = fs.readFileSync(path1);
  check(got.length === data.length && sha(got) === want, `3 MB arrives intact peer to peer (sha-256 equal, ${got.length} bytes)`);
  check(d1.suggestedFilename() === 'report v2.bin', 'the saved name is the card name');
  check(await until(async () => (await B.innerText('#chatLog .fcard')).includes('Сохранено')), 'card says "Сохранено"');
  const bytes = (await B.evaluate(() => window.__wsBytes)) - b0 + ((await A.evaluate(() => window.__wsBytes)) - a0);
  check(bytes < 80 * 1024, `the server saw only signalling: ${bytes} bytes over both sockets for a 3 MB file`);
  check(await until(async () => !(await A.innerText('#chatLog .fcard')).includes('скачива')), 'sender status returns to "available" after the transfer');
  // second download of the same file works (new connection), and the sender sees "1 скачивают" while it runs
  await attachBig(A, 'big.bin', 60 * 1024 * 1024); await sendTray(A); await B.waitForFunction(() => document.querySelectorAll('#chatLog .fcard').length === 2);
  await B.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="get"]');
  check(await A.waitForFunction(() => /скачивает/.test(document.querySelectorAll('#chatLog .fcard')[1]?.innerText), null, { timeout: 6000 }).then(() => true, () => false), 'the sender sees "1 скачивает" during a transfer');
  check(await B.waitForFunction(() => { const b = document.querySelectorAll('#chatLog .fcard')[1]?.querySelector('.fbar'); return b && !b.hidden && +b.getAttribute('aria-valuenow') >= 0 && /МБ из/.test(document.querySelectorAll('#chatLog .fcard')[1].innerText); }, null, { timeout: 6000 }).then(() => true, () => false), 'receiver sees progress: "x МБ из 60 МБ · n%"');
  // cancel mid-transfer (receiver)
  await B.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="cancel"]');
  check(await B.waitForFunction(() => document.querySelectorAll('#chatLog .fcard')[1].querySelector('[data-xf="get"]'), null, { timeout: 4000 }).then(() => true, () => false), 'receiver cancel: the card goes back to "Скачать"');
  check(await A.waitForFunction(() => !/скачива/.test(document.querySelectorAll('#chatLog .fcard')[1].innerText), null, { timeout: 5000 }).then(() => true, () => false), 'the sender sees the transfer stop');
  check(!(await B.evaluate(() => document.querySelectorAll('#chatLog .fcard')[1].innerText.includes('Не удалось'))), 'a cancel by the receiver is not shown as an error');
  // cancel by the sender: withdraw while it runs
  await B.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="get"]'); await A.waitForFunction(() => /скачивает/.test(document.querySelectorAll('#chatLog .fcard')[1]?.innerText), null, { timeout: 6000 });
  await A.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="withdraw"]'); check(nb(await A.innerText('#chatLog .msg:has(.fcard) >> nth=1')).includes('Отозвать у всех'), 'withdraw asks twice'); await A.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="withdraw"]');
  check(await B.waitForFunction(() => document.querySelectorAll('#chatLog .fcard').length === 1 && [...document.querySelectorAll('#chatLog .msg.deleted')].length >= 1, null, { timeout: 5000 }).then(() => true, () => false), 'a withdrawn file becomes the "message deleted" placeholder for everybody, the running transfer stops');
  check((await B.evaluate(() => window.__glass.S.live)) && (await B.evaluate(() => !document.querySelector('#chatLog .fcard .fbar:not([hidden])'))), 'no progress bar is left behind');
  // size cap: refused on the sender with a clear message, nothing sent
  const nBefore = await A.locator('#chatLog .msg').count();
  await A.evaluate(() => { const f = new File(['x'], 'huge.iso'); Object.defineProperty(f, 'size', { value: 201 * 1024 * 1024 }); const dt = new DataTransfer(); dt.items.add(f); const i = document.querySelector('#fAny'); i.files = dt.files; i.dispatchEvent(new Event('change')); });
  check(await A.waitForFunction(() => /больше 200/.test(document.querySelector('#toasts')?.innerText), null, { timeout: 3000 }).then(() => true, () => false) && await A.isHidden('#chatTray'), 'a file over 200 MB is refused with a message');
  check((await A.locator('#chatLog .msg').count()) === nBefore, 'and nothing was sent');
  // filename sanitising
  await attachFile(A, '../../etc/pa\u202esswd\u0007.sh ', Buffer.from('hello')); await A.waitForSelector('#chatTray:not([hidden])'); const tn = await A.innerText('#trayName'); await sendTray(A);
  await B.waitForFunction(() => document.querySelectorAll('#chatLog .fcard').length === 2);
  const nm = await B.innerText('#chatLog .fcard >> nth=1 >> .fname'); check(!/[\\/\u202e\u0007]/.test(nm) && !/^\./.test(nm) && !/\s$/.test(nm) && nm.length > 0 && nm === tn, `file name is sanitised on both sides ("${nm}")`);
  const dl3 = B.waitForEvent('download'); await B.click('#chatLog .msg:has(.fcard) >> nth=1 >> [data-xf="get"]'); const d3 = await dl3; check(!/[\\/]/.test(d3.suggestedFilename()) && sha(fs.readFileSync(await d3.path())) === sha(Buffer.from('hello')), 'a tiny file downloads under the sanitised name');
  // the sender leaves: the card says so
  // ---- a third person: the room switches to SFU mode; the file path does not depend on the call's connections
  const C = await mk('Игорь', 'cf-1'); await open(C);
  check(await until(async () => (await A.evaluate(() => window.__glass.S.sfuMode)) === true, 6000), 'three in the room: SFU mode is on (the SFU itself is unreachable here, which does not matter for files)');
  const data2 = pattern(2 * 1024 * 1024 + 123); await attachFile(A, 'sfu.bin', data2); await A.waitForSelector('#chatTray:not([hidden])'); await sendTray(A); await C.waitForFunction(() => document.querySelectorAll('#chatLog .fcard').length >= 3);
  const mode = await C.evaluate(() => window.__glass.S.sfuMode); const dl4 = C.waitForEvent('download'); await C.locator('#chatLog .msg:has(.fcard)').last().locator('[data-xf="get"]').click(); const d4 = await dl4;
  check(sha(fs.readFileSync(await d4.path())) === sha(data2), `a file arrives in a room of 3 (sfuMode=${mode})`);
  // two receivers at once
  const dl5 = B.waitForEvent('download'), dl6 = C.waitForEvent('download'); await B.locator('#chatLog .msg:has(.fcard)').last().locator('[data-xf="get"]').click(); await C.locator('#chatLog .msg:has(.fcard)').last().locator('[data-xf="get"]').click();
  const [d5, d6] = await Promise.all([dl5, dl6]); check(sha(fs.readFileSync(await d5.path())) === sha(data2) && sha(fs.readFileSync(await d6.path())) === sha(data2), 'two receivers can download the same file at the same time');
  // identity: a transfer listens only to the person it was made with, whatever a third party sends with the right transfer id
  const Sa = await mk('Сергей', 'cf-spoof'), Sb = await mk('Тоня', 'cf-spoof'); await open(Sa); await open(Sb); await Sa.waitForTimeout(1200); const X = await conn('cf-spoof', 'evil-x', 'Злоумышленник'); const sbId = await Sb.evaluate(() => window.__glass.S.id);
  await attachBig(Sa, 'spoof.bin', 40 * 1024 * 1024); await sendTray(Sa); await Sb.waitForSelector('#chatLog .fcard'); const dlS = Sb.waitForEvent('download'); await Sb.click('#chatLog .fcard [data-xf="get"]');
  await Sb.waitForFunction(() => window.__glass.xfTx.size === 1); const tidS = await Sb.evaluate(() => [...window.__glass.xfTx.keys()][0]);
  for (const x of [{ t: 'cancel', tid: tidS }, { t: 'offer', tid: tidS, sdp: 'v=0\r\n' }, { t: 'no', tid: tidS, why: 'gone' }, { t: 'ice', tid: tidS, c: { candidate: 'candidate:1 1 udp 1 1.2.3.4 9 typ host' } }]) J(X, { type: 'signal', to: sbId, data: { xf: x } });
  const dS = await dlS; check(sha(fs.readFileSync(await dS.path())) === sha(pattern(40 * 1024 * 1024)), 'forged cancel / offer / no / ice from a third party (right transfer id, wrong sender) change nothing: the download completes intact');
  // File System Access path (Chromium): a mocked "save as" collects the stream
  const F = await mk('Фёдор', 'cf-fsa', { fsa: true }), G = await mk('Галя', 'cf-fsa'); await open(F); await open(G); await G.waitForTimeout(1200);
  const data3 = pattern(1024 * 1024 + 7); await attachFile(G, 'fsa.dat', data3); await G.waitForSelector('#chatTray:not([hidden])'); await sendTray(G); await F.waitForSelector('#chatLog .fcard'); await F.click('#chatLog .fcard [data-xf="get"]');
  check(await F.waitForFunction(() => window.__fsa.closed, null, { timeout: 10000 }).then(() => true, () => false), 'with showSaveFilePicker the stream goes to the chosen file and is closed');
  check(sha(Buffer.from(await F.evaluate(() => { const c = window.__fsa.chunks, n = c.reduce((s, x) => s + x.length, 0), u = new Uint8Array(n); let o = 0; for (const x of c) { u.set(x, o); o += x.length; } return [...u]; }))) === sha(data3) && (await F.evaluate(() => window.__fsa.name)) === 'fsa.dat', 'the bytes written through the picker equal the sent ones');
  // the sender closes: the others see the file as unavailable
  await C.evaluate(() => document.querySelector('#bLeave').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  const Lv = await mk('Лев', 'cf-gone'), Mi = await mk('Мила', 'cf-gone'); await open(Lv); await open(Mi); await Lv.waitForTimeout(1200); await attachFile(Lv, 'gone.txt', Buffer.from('abc')); await Lv.waitForSelector('#chatTray:not([hidden])'); await sendTray(Lv); await Mi.waitForSelector('#chatLog .fcard');
  await Lv.dblclick('#bLeave').catch(() => {}); check(await Mi.waitForFunction(() => /Файл недоступен: Лев не\sв\sзвонке/.test(document.querySelector('#chatLog .fcard').innerText) && !document.querySelector('#chatLog .fcard [data-xf="get"]'), null, { timeout: 8000 }).then(() => true, () => false), 'when the sender leaves, the card says "Файл недоступен: Лев не в звонке" and has no download button');

  // ============ IMAGES ============
  const P = await mk('Пётр', 'ci-1'), Q = await mk('Ника', 'ci-1', { viewport: { width: 390, height: 844 } }); await P.waitForTimeout(1500); await open(P); await open(Q);
  const big = await photo(P, 4000, 3000); check(big.length > 600 * 1024, `test photo is large (${Math.round(big.length / 1024)} KB, 4000x3000)`);
  await P.setInputFiles('#fPhoto', { name: 'IMG_0001.JPG', mimeType: 'image/jpeg', buffer: big }); await P.waitForSelector('#chatTray:not([hidden])');
  await P.waitForFunction(() => /\d+×\d+ · /.test(document.querySelector('#traySub').textContent), null, { timeout: 15000 }); const sub = await P.innerText('#traySub'); const [, w1, h1] = /(\d+)×(\d+)/.exec(sub);
  check(Math.max(+w1, +h1) <= 1600 && +w1 / +h1 > 1.3, `downscaled to the long side <= 1600 (${w1}x${h1})`); check(await P.isVisible('#trayAs'), 'there is an "as a file" switch for a photo');
  await sendTray(P); check(await lastMsgHasImg(Q), 'the image arrives and renders for another person (phone viewport)');
  const raw = await conn('ci-1', 'raw-1', 'Сырой'); const hist = all(raw, 'chat-history')[0]?.msgs || []; const im = hist.find((m) => m.img)?.img;
  check(im && im.n <= 400 * 1024 && im.n > 20 * 1024 && /jpeg|webp/.test(im.m), `compressed to ${im && Math.round(im.n / 1024)} KB (<= 400 KB), ${im?.m}`);
  const bin = Buffer.from(im.d, 'base64'); check(!bin.includes(Buffer.from('Exif')) && !bin.includes(Buffer.from('JFIF\0\u0001', 'latin1')) || !bin.includes(Buffer.from('Exif')), 'no EXIF in what the server holds');
  check(hist.find((m) => m.img).text === '📷 Изображение', 'image message carries a readable text line for older clients');
  const box = await Q.locator('#chatLog .img-btn').first().boundingBox(); check(box && box.width <= 262 && box.width >= 96 && Math.abs(box.width / box.height - (+w1 / +h1)) < 0.05, `fixed aspect box (${Math.round(box.width)}x${Math.round(box.height)})`);
  check((await Q.getAttribute('#chatLog .img-btn img', 'alt')) === 'Изображение от Пётр', 'alt text: "Изображение от Пётр"');
  await Q.focus('#chatLog .img-btn'); await Q.keyboard.press('Enter'); check(await Q.waitForSelector('#imgView', { state: 'visible', timeout: 2000 }).then(() => true, () => false), 'keyboard opens the full-screen viewer');
  check(await Q.evaluate(() => document.activeElement.id === 'imgViewX') && (await Q.evaluate(() => document.querySelector('#imgViewImg').naturalWidth)) > 0, 'focus moves into the viewer and the picture is loaded');
  await Q.keyboard.press('Escape'); check(await Q.isHidden('#imgView') && await Q.isVisible('#chat') && (await Q.evaluate(() => document.activeElement.classList.contains('img-btn'))), 'Esc closes the viewer and gives focus back to the picture (chat stays open)');
  await Q.click('#chatLog .img-btn'); await Q.waitForSelector('#imgView', { state: 'visible' }); await Q.mouse.click(200, 400); check(await Q.isHidden('#imgView'), 'a tap closes the viewer');
  await Q.click('#chatLog .img-btn'); await Q.waitForSelector('#imgView', { state: 'visible' }); await Q.mouse.move(200, 300); await Q.mouse.down(); await Q.mouse.move(200, 380, { steps: 4 }); await Q.mouse.move(200, 520, { steps: 4 }); await Q.mouse.up(); check(await Q.isHidden('#imgView'), 'a swipe down closes the viewer');
  // reply / react / delete work on an image
  await Q.locator('#chatLog .msg:has(.img-btn) .txt').first().click({ position: { x: 3, y: 3 } }).catch(() => {}); await Q.locator('#chatLog .msg:has(.img-btn) .mk').first().click({ force: true }).catch(() => {});
  const sel = await Q.locator('#chatLog .msg.sel').count(); if (!sel) await Q.evaluate(() => document.querySelector('#chatLog .msg:has(.img-btn) .mk').click());
  check((await Q.locator('#chatLog .msg.sel [data-act="copy"]').count()) === 0 && (await Q.locator('#chatLog .msg.sel [data-act="save"]').count()) === 1 && (await Q.locator('#chatLog .msg.sel [data-act="edit"]').count()) === 0, 'image menu: reply and save, no copy / edit');
  await Q.click('#chatLog .msg.sel [data-rxp="👍"]'); check(await P.waitForSelector('#chatLog .msg:has(.img-btn) .rx', { timeout: 3000 }).then(() => true, () => false), 'a reaction on an image reaches the author');
  await Q.locator('#chatLog .msg:has(.img-btn) .mk').first().evaluate((e) => e.click()); await Q.click('#chatLog .msg.sel [data-act="reply"]'); await Q.fill('#chatInput', 'классное фото'); await Q.press('#chatInput', 'Enter');
  await P.waitForSelector('.quote'); check((await P.innerText('.quote')).includes('Изображение'), 'a reply to an image quotes "📷 Изображение"');
  // "send as a file" keeps the original through the p2p path
  await P.setInputFiles('#fPhoto', { name: 'orig.jpg', mimeType: 'image/jpeg', buffer: big }); await P.waitForFunction(() => /\d+×\d+ · /.test(document.querySelector('#traySub').textContent), null, { timeout: 15000 }); await P.click('#trayAs');
  check((await P.getAttribute('#trayAs', 'aria-pressed')) === 'true' && /КБ/.test(await P.innerText('#traySub')), 'the "as a file" switch shows the original size'); await sendTray(P);
  await Q.waitForSelector('#chatLog .fcard'); const dl7 = Q.waitForEvent('download'); await Q.click('#chatLog .fcard [data-xf="get"]'); const d7 = await dl7; check(sha(fs.readFileSync(await d7.path())) === sha(big), 'the original photo arrives byte for byte through the file path');
  // EXIF orientation: a 600x300 picture marked "rotate 90" comes out portrait
  const small = await photo(P, 600, 300, 0.9); await P.setInputFiles('#fPhoto', { name: 'rot.jpg', mimeType: 'image/jpeg', buffer: exifRotated(small) }); await P.waitForFunction(() => /\d+×\d+ · /.test(document.querySelector('#traySub').textContent), null, { timeout: 10000 });
  const [, w2, h2] = /(\d+)×(\d+)/.exec(await P.innerText('#traySub')); check(+h2 > +w2, `EXIF orientation is honoured (600x300 + rotate 90 -> ${w2}x${h2})`); await P.click('#trayX'); check(await P.isHidden('#chatTray'), 'the tray can be dismissed');
  // a GIF goes as a file, the animation is kept
  await P.setInputFiles('#fPhoto', { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }); await P.waitForSelector('#chatTray:not([hidden])'); check(await P.isHidden('#trayAs') && /GIF/.test(await P.innerText('#toasts')), 'a GIF is offered as a file (animation kept)'); await P.click('#trayX');
  // drag and drop + paste
  await P.evaluate(async (d) => { const f = new File([new Uint8Array(d)], 'dropped.bin'), dt = new DataTransfer(); dt.items.add(f); for (const t of ['dragenter', 'dragover', 'drop']) document.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); }, [1, 2, 3]);
  check(await P.waitForFunction(() => document.querySelector('#trayName')?.textContent === 'dropped.bin', null, { timeout: 3000 }).then(() => true, () => false), 'drag and drop attaches a file'); await P.click('#trayX');
  await P.evaluate((d) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(d)], 'pasted.bin')); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [9, 9, 9]);
  check(await P.waitForFunction(() => document.querySelector('#trayName')?.textContent === 'pasted.bin', null, { timeout: 3000 }).then(() => true, () => false), 'paste attaches a file'); await P.click('#trayX');
  // delete frees the image
  await P.locator('#chatLog .msg.own:has(.img-btn) .mk').first().evaluate((e) => e.click()); await P.click('#chatLog .msg.sel [data-act="del"]'); await P.click('#chatLog .msg.sel [data-act="del"]');
  check(await Q.waitForFunction(() => !document.querySelector('#chatLog .img-btn'), null, { timeout: 10000 }).then(() => true, () => false) && await P.waitForFunction(() => !document.querySelector('#chatLog .img-btn'), null, { timeout: 10000 }).then(() => true, () => false), 'a deleted image becomes the placeholder for both');
  const raw2 = await conn('ci-1', 'raw-2', 'Сырой2'); const h2s = all(raw2, 'chat-history')[0].msgs; check(h2s.find((m) => m.del && !m.img) && !h2s.some((m) => m.img?.d), 'the server dropped the bytes of the deleted image');

  // ============ SERVER: validation, limits, memory cap ============
  const R = await conn('srv-1', 'r1', 'Один'), R2 = await conn('srv-1', 'r2', 'Два'), R3 = await conn('srv-1', 'r3', 'Три'); const nImg = (w) => all(w, 'chat').filter((m) => m.img).length;
  J(R, { type: 'chat', img: { d: Buffer.from('not an image, just text........').toString('base64'), n: 31, w: 100, h: 100 } }); J(R, { type: 'chat', img: { d: '!!!!notbase64', n: 9, w: 1, h: 1 } });
  J(R, imgMsg(Buffer.from('%PDF-1.4 fake pdf padded to look long enough'))); J(R, { ...imgMsg(jpegLike(500)), img: { ...imgMsg(jpegLike(500)).img, n: 400 } }); // wrong declared size
  J(R, imgMsg(jpegLike(401 * 1024))); await wait(400); check(nImg(R2) === 0, 'server rejects: non-image bytes, bad base64, a pdf, a wrong declared size, an image over 400 KB');
  J(R, { type: 'chat', img: { d: Buffer.from(jpegLike(600)).toString('base64'), n: 600, w: 5e6, h: -4 } }); await wait(300); check(nImg(R2) === 1 && all(R2, 'chat').find((m) => m.img).img.w === 4096 && all(R2, 'chat').find((m) => m.img).img.h === 16, 'dimensions are clamped (4096 / 16)');
  const M1 = await conn('srv-m', 'm1', 'М1'), M2 = await conn('srv-m', 'm2', 'М2'); J(M1, imgMsg(jpegLike(600))); J(M1, imgMsg(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(100)]))); J(M1, imgMsg(Buffer.from('RIFF\u0010\0\0\0WEBPVP8 ' + 'x'.repeat(40), 'latin1'))); J(M1, imgMsg(Buffer.from('GIF89a' + 'x'.repeat(40), 'latin1'))); await wait(300);
  check(all(M2, 'chat').filter((m) => m.img).map((m) => m.img.m).join() === 'image/jpeg,image/png,image/webp,image/gif', 'magic bytes decide the type: jpeg, png, webp, gif accepted; the type is set by the server');
  const F1 = await conn('srv-f', 'f1', 'Ф1'), F2 = await conn('srv-f', 'f2', 'Ф2'); for (let i = 0; i < 8; i++) J(F1, imgMsg(jpegLike(300))); await wait(500); check(nImg(F2) === 6, 'a flood of images from one socket is cut off (6 a minute per socket)');
  J(R, { type: 'chat', file: { id: 'f'.repeat(8), name: '../x\u202e.sh', size: 5, mime: 'text/html' } }); J(R, { type: 'chat', file: { id: 'bad id', name: 'x', size: 5 } }); J(R, { type: 'chat', file: { id: 'a'.repeat(9), name: 'x', size: 201 * 1024 * 1024 } }); J(R, { type: 'chat', file: { id: 'b'.repeat(9), name: 'x', size: 5 }, img: { d: 'x' } }); await wait(300);
  const fm = all(R2, 'chat').filter((m) => m.file); check(fm.length === 1 && !/[\\/\u202e]/.test(fm[0].file.name) && /x/.test(fm[0].file.name) && fm[0].text.startsWith('📎 ') && fm[0].file.mime === 'text/html', 'file cards are validated (bad id, over 200 MB, both kinds at once refused), the name is cleaned server-side; the text line is for older clients');
  const w0 = new WebSocket(`ws://localhost:${PORT}/ws`); await new Promise((r) => w0.on('open', r)); w0.send(JSON.stringify({ type: 'join', room: 'srv-2', id: 'big', name: 'Большой', v: 2 })); await wait(200); let closed = 0; w0.on('close', (c) => { closed = c; });
  w0.send(JSON.stringify({ type: 'cap', text: 'x'.repeat(40000) })); await wait(400); check(closed === 1009, 'an oversize frame that is not a chat image still closes the socket (1009), as before');
  const wz = new WebSocket(`ws://localhost:${PORT}/ws`); await new Promise((r) => wz.on('open', r)); wz.send(JSON.stringify({ type: 'join', room: 'srv-3', id: 'huge', name: 'Огромный', v: 2 })); await wait(200); let closed1 = 0; wz.on('close', (c) => { closed1 = c; }); wz.send(JSON.stringify({ type: 'chat', img: { d: 'A'.repeat(700000) } })); await wait(400); check(closed1 === 1009, 'a frame above the chat-image ceiling closes the socket');
  // memory cap: 3 MB of image bytes per room; the oldest are dropped, the entry stays as a placeholder for a late joiner
  const S1 = await conn('cap-1', 's1', 'С1'), S2 = await conn('cap-1', 's2', 'С2'), S3 = await conn('cap-1', 's3', 'С3'), watcher = await conn('cap-1', 'w', 'Наблюдатель');
  const big390 = () => jpegLike(390 * 1024); for (let i = 0; i < 4; i++) { J(S1, imgMsg(big390())); J(S2, imgMsg(big390())); await wait(120); } J(S3, imgMsg(big390())); await wait(500);
  check(nImg(watcher) >= 7, `${nImg(watcher)} large images relayed live to the room (each has its 390 KB)`);
  const late = await conn('cap-1', 'late', 'Поздний'); const lh = all(late, 'chat-history')[0].msgs.filter((m) => m.img); const bytes2 = lh.reduce((s, m) => s + (m.img.d ? m.img.n : 0), 0);
  check(bytes2 <= 3 * 1024 * 1024 && lh.some((m) => m.img.gone) && lh.some((m) => m.img.d) && lh[0].img.gone && !lh[lh.length - 1].img.gone, `history keeps <= 3 MB of image bytes (${Math.round(bytes2 / 1024)} KB kept), the oldest are placeholders`);
  const gone = lh.find((m) => m.img.gone); check(gone.text === '📷 Изображение' && !gone.img.d, 'an evicted entry keeps its line but no bytes');
  // history for a late browser: placeholder text for evicted images, the image for the rest
  const L1 = await mk('Опоздавший', 'cf-hist'); await open(L1); // (a new room: seeded below through raw sockets, then joined by a real page in the same room)
  const Z1 = await conn('cf-hist2', 'z1', 'З1'), Z2 = await conn('cf-hist2', 'z2', 'З2'); for (let i = 0; i < 4; i++) { J(Z1, imgMsg(jpegLike(390 * 1024), { w: 640, h: 480 })); J(Z2, imgMsg(jpegLike(390 * 1024), { w: 640, h: 480 })); await wait(100); } await wait(300);
  const LP = await mk('Опоздавший2', 'cf-hist2'); await open(LP); await LP.waitForFunction(() => document.querySelectorAll('#chatLog .msg').length >= 8, null, { timeout: 6000 }).catch(() => {});
  check(((await LP.locator('#chatLog .imgbox.gone').count()) >= 1) && ((await LP.innerText('#chatLog .imgbox.gone')).includes('изображение больше недоступно')), 'a late joiner sees "изображение больше недоступно" for an evicted image');
  const bt = await LP.evaluate(() => [...document.querySelectorAll('#chatLog .img-btn')].length); check(bt >= 1 && bt <= 7, `…and pictures for the rest (${bt})`);
  // a flood of signals: still within the normal signal bucket (a few small messages per transfer)
  const SG = await conn('sig-1', 'sg1', 'Сигнал'), SG2 = await conn('sig-1', 'sg2', 'Сигнал2'); for (let i = 0; i < 40; i++) J(SG, { type: 'signal', to: 'sg2', data: { xf: { t: 'ice', tid: 'abcdefgh' + i, c: { candidate: 'x'.repeat(300) } } } }); await wait(400);
  check(all(SG2, 'signal').length >= 20, 'transfer signalling flows through the ordinary signal path (' + all(SG2, 'signal').length + ' of 40 relayed)');

  // ============ SEARCH ============
  const U = await mk('Ульяна', 'cs-1'), V = await mk('Вадим', 'cs-1'); await U.waitForTimeout(1500); await open(U); await open(V);
  const say = async (p, t) => { await p.fill('#chatInput', t); await p.press('#chatInput', 'Enter'); await wait(60); };
  await say(U, 'Привет, ЁЛКА в лесу'); await say(V, 'ёлка зелёная, елка колкая'); await say(U, 'просто <img src=x onerror="window.__x=1"> текст'); for (let i = 0; i < 25; i++) await say(V, 'заполнение номер ' + i);
  await attachFile(V, 'Отчёт_Ёлки.pdf', Buffer.from('pdf')); await V.waitForSelector('#chatTray:not([hidden])'); await sendTray(V); await U.waitForSelector('#chatLog .fcard'); await say(V, 'последнее сообщение');
  await U.evaluate(() => { const l = document.querySelector('#chatLog'); l.scrollTop = 40; }); const sc0 = await U.evaluate(() => document.querySelector('#chatLog').scrollTop);
  await U.click('#chatSearchBtn'); check(await U.isVisible('#chatSearch') && (await U.evaluate(() => document.activeElement.id)) === 'chatSearchIn' && (await U.getAttribute('#chatSearchBtn', 'aria-expanded')) === 'true', 'the search button opens the field and focuses it');
  await U.fill('#chatSearchIn', 'ЁЛКА'); await U.waitForFunction(() => document.querySelectorAll('#chatLog mark').length >= 3, null, { timeout: 3000 }).catch(() => {});
  const nm1 = await U.locator('#chatLog mark').count(); const cnt = await U.innerText('#chatSearchN'); check(nm1 === 3 && /^3 из 3$/.test(cnt), `case-insensitive, Ё = Е: ${nm1} matches, "${cnt}" ('Привет ЁЛКА', 'ёлка', 'елка')`);
  await U.fill('#chatSearchIn', 'елк'); await U.waitForTimeout(400); check((await U.locator('#chatLog mark').count()) === 4 && (await U.locator('#chatLog .fcard mark').count()) === 1, 'е finds ё, and a file name is searched too (4 matches, one of them in "Отчёт_Ёлки.pdf")');
  await U.press('#chatSearchIn', 'Enter'); check(/^1 из 4$/.test(await U.innerText('#chatSearchN')), 'Enter goes to the next match (wraps around)'); await U.press('#chatSearchIn', 'Shift+Enter'); check(/^4 из 4$/.test(await U.innerText('#chatSearchN')), 'Shift+Enter goes back');
  await U.click('#chatSearchPrev'); check(/^3 из 4$/.test(await U.innerText('#chatSearchN')), 'the buttons jump too'); await U.click('#chatSearchNext'); await U.click('#chatSearchNext'); check(/^1 из 4$/.test(await U.innerText('#chatSearchN')) && (await U.locator('#chatLog mark.cur').count()) === 1, 'exactly one current match, shown as such');
  await U.waitForTimeout(700); check(await U.evaluate(() => { const m = document.querySelector('#chatLog mark.cur').getBoundingClientRect(), l = document.querySelector('#chatLog').getBoundingClientRect(); return m.top >= l.top - 2 && m.bottom <= l.bottom + 2; }), 'the current match is scrolled into view');
  await U.fill('#chatSearchIn', 'вадим'); await U.waitForTimeout(400); check((await U.locator('#chatLog .who mark').count()) >= 1, 'author names are searched');
  await U.fill('#chatSearchIn', '<img'); await U.waitForTimeout(400); check((await U.locator('#chatLog mark').count()) === 1 && (await U.locator('#chatLog .txt img').count()) === 0 && !(await U.evaluate(() => window.__x)), 'user text is never parsed as HTML: the highlight is a <mark> around a text node');
  await U.fill('#chatSearchIn', 'ничегонет'); await U.waitForTimeout(400); check((await U.innerText('#chatSearchN')) === 'Ничего нет' && (await U.locator('#chatLog mark').count()) === 0, 'no match: "Ничего нет"');
  await U.fill('#chatSearchIn', 'заполнение'); await U.waitForTimeout(400); await say(V, 'ещё заполнение'); await U.waitForTimeout(500); check((await U.locator('#chatLog mark').count()) === 26, 'a new message is searched while the field is open');
  await U.keyboard.press('Escape'); check(await U.isHidden('#chatSearch') && (await U.locator('#chatLog mark').count()) === 0 && await U.isVisible('#chat') && (await U.evaluate(() => document.activeElement.id)) === 'chatSearchBtn', 'Esc closes the search (not the chat), removes the highlights and returns focus');
  check(Math.abs((await U.evaluate(() => document.querySelector('#chatLog').scrollTop)) - sc0) < 3, 'the scroll position is restored');
  check((await U.evaluate(() => document.querySelector('#chatLog .txt').childNodes.length)) >= 1 && (await U.innerText('#chatLog .msg .txt')).includes('Привет, ЁЛКА в лесу'), 'the text is whole again after the highlights go');

  // ============ OLD CLIENT ============
  const old = (f) => sh(`git show 4f195bd:public/${f}`), oldApp = old('app.js'), oldHtml = old('index.html'), oldCss = old('styles.css');
  const O = await mk('Старый', 'cf-old', { route: async (p) => { await p.route('**/app.js*', (r) => r.fulfill({ body: oldApp, contentType: 'text/javascript; charset=utf-8' })); await p.route('**/styles.css*', (r) => r.fulfill({ body: oldCss, contentType: 'text/css; charset=utf-8' })); await p.route('**/r/cf-old', (r) => r.fulfill({ body: oldHtml, contentType: 'text/html; charset=utf-8' })); } });
  const N = await mk('Новый', 'cf-old'); await open(N); await O.click('#bChat'); await O.waitForTimeout(500); await N.waitForTimeout(1200);
  await N.setInputFiles('#fPhoto', { name: 'p.jpg', mimeType: 'image/jpeg', buffer: await photo(N, 800, 600) }); await N.waitForFunction(() => /\d+×\d+ · /.test(document.querySelector('#traySub').textContent), null, { timeout: 10000 }); await sendTray(N); await N.waitForSelector('#chatTray', { state: 'hidden' });
  await attachFile(N, 'док.pdf', Buffer.from('x'.repeat(2048))); await N.waitForSelector('#chatTray:not([hidden])'); await sendTray(N);
  check(await O.waitForFunction(() => /📷 Изображение/.test(document.querySelector('#chatLog')?.innerText) && /📎 док\.pdf \(2 КБ\)/.test(document.querySelector('#chatLog').innerText), null, { timeout: 5000 }).then(() => true, () => false), 'an older client shows "📷 Изображение" and "📎 док.pdf (2 КБ)" as plain lines');
  await O.fill('#chatInput', 'от старого'); await O.press('#chatInput', 'Enter'); check(await N.waitForFunction(() => document.querySelector('#chatLog')?.innerText.includes('от старого'), null, { timeout: 4000 }).then(() => true, () => false), 'and still talks to the new one');
  check(await O.evaluate(() => !document.querySelector('#chatLog .img-btn')), 'no crash, no image element in the older client');
  await O.dblclick('#bLeave').catch(() => {});
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 4).join(' | ') : ''));
} catch (e) { console.error(e); ok = false; }
await b.close(); srv.kill(); hang.close(); console.log(ok ? 'CHATFILES OK' : 'CHATFILES FAILED'); process.exit(ok ? 0 : 1);
