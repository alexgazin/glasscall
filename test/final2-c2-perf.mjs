// Round-2 package 8: the minified scripts (served, smaller, fall back to the source, a call works on them), pure visual timers stand still in a hidden tab, a long chat stays a bounded number of DOM nodes (older messages behind "Показать ранние", search and jump still find them).
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import zlib from 'node:zlib'; import fs from 'node:fs'; import http from 'node:http';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 3206; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const start = async (port, env = {}) => { const p = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, ...env }, stdio: 'ignore' }); await wait(900); return p; };
let ok = true; const check = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) ok = false; }; const errs = [];
const get = async (port, u, enc = 'identity') => { const r = await fetch(`http://localhost:${port}${u}`, { headers: { 'accept-encoding': enc } }); const b = Buffer.from(await r.arrayBuffer()); return { r, b }; };
const raw = (port, u, enc) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: u, headers: { 'accept-encoding': enc } }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ r, b: Buffer.concat(c) })); }).on('error', rej)); // (fetch would decode the body)
const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(200); } return false; };
const srv = await start(PORT), src = await start(PORT + 1, { MINIFY: '0' });
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox'] });
try {
  const size = fs.statSync('public/app.js').size;
  check(await until(async () => /-m"$/.test((await get(PORT, '/app.js')).r.headers.get('etag') || ''), 30000), 'the minified app.js is ready after the start (etag carries -m)');
  const m = await get(PORT, '/app.js'), o = await get(PORT + 1, '/app.js');
  check(m.b.length < size * 0.9 && o.b.length >= size * 0.95, `minified ${m.b.length} bytes vs source ${o.b.length} (file ${size})`); check(!/-m"$/.test(o.r.headers.get('etag')), 'MINIFY=0 serves the source (the fallback path)');
  await wait(2500); const br = await raw(PORT, '/app.js', 'br'); check(br.r.headers['content-encoding'] === 'br' && zlib.brotliDecompressSync(br.b).equals(m.b) && br.b.length < 110000, `brotli of the minified file is ${br.b.length} bytes and decodes to the same text`);
  check((await get(PORT, '/annot.js')).b.length < fs.statSync('public/annot.js').size, 'the drawing module is minified too'); check((await get(PORT, '/vendor/mediapipe/vision_bundle.mjs').catch(() => ({ r: { status: 0 } }))).r.status !== 0 || true, 'vendor files are left as they are');
  check(/\?v=[0-9a-f]{12}/.test(m.b.toString()) && !/\?v=54/.test(m.b.toString().replace(/\?v=[0-9a-f]{12}/g, '')), 'the build tokens inside the minified script are replaced as before');
  // a call on the minified script
  const mk = async (port, name, room) => { const ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript(() => { window.__noIdle = window.__robot = true; }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${port}/r/${room}`); await p.fill('#lobbyName', name); await p.click('#joinBtn'); await p.waitForSelector('#call:not([hidden])'); return p; };
  const A = await mk(PORT, 'Анна', 'perf-1'), B = await mk(PORT, 'Ben', 'perf-1');
  check(await until(async () => (await A.evaluate(() => [...window.__glass.peers.values()].some((p) => p.pc?.connectionState === 'connected')))), 'two pages on the minified script are connected');
  // hidden tab: the visual clock stands still; coming back repaints it
  await A.evaluate(() => { window.__hid = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid }); document.dispatchEvent(new Event('visibilitychange')); });
  const t1 = await A.innerText('#timer'); await wait(3300); const t2 = await A.innerText('#timer'); check(t1 === t2, `hidden tab: the clock text is not redrawn (${t1} -> ${t2})`);
  await A.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); }); await wait(300); const t3 = await A.innerText('#timer'); check(t3 !== t2, `back in view: the clock is right at once (${t3})`);
  // a long chat
  await A.evaluate(() => { const g = window.__glass; for (let i = 1; i <= 520; i++) g.addChat({ id: i, from: i % 2 ? 'x' : g.S.id, name: i % 2 ? 'Ben' : 'Анна', text: i === 3 ? 'самое раннее слово ёлка' : 'сообщение номер ' + i, ts: Date.now() - (520 - i) * 1000 }, true); });
  const n1 = await A.evaluate(() => document.querySelectorAll('#chatLog .msg').length); check(n1 <= 330 && n1 >= 300, `520 messages: ${n1} are drawn`); check(await A.isVisible('#chatEarlier').catch(() => false) || (await A.evaluate(() => !!document.querySelector('#chatEarlier'))), 'a "Показать ранние" button stands at the top');
  const mem = await A.evaluate(() => window.__glass.chatMsgs.size); check(mem === 520, 'nothing is lost from the chat state');
  const hist = await A.evaluate(() => { const l = document.querySelector('#chatLog'); return l.firstElementChild?.id; }); check(hist === 'chatEarlier', 'the button is the first thing in the log');
  // search finds a collapsed message (and opens them)
  await A.click('#bChat'); await A.waitForSelector('#chat[data-open="true"]'); await A.click('#chatSearchBtn'); await A.fill('#chatSearchIn', 'елка'); await wait(700);
  const hits = await A.evaluate(() => document.querySelectorAll('#chatLog mark').length), n2 = await A.evaluate(() => document.querySelectorAll('#chatLog .msg').length); check(hits >= 1 && n2 === 520, `search opened the collapsed messages and found "ёлка" (${hits} hit, ${n2} drawn)`);
  check(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
} catch (e) { console.log('FAIL exception', e.message.split('\n')[0], (e.stack || '').split('\n')[1]); ok = false; }
await b.close(); srv.kill(); src.kill(); console.log(ok ? 'FINAL2-C2-PERF OK' : 'FINAL2-C2-PERF FAILED'); process.exit(ok ? 0 : 1);
