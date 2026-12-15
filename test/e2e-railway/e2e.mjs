// Real-network E2E: 4 headless Chromium participants join a prod room (SFU kicks in at 4); then one pins a tile to verify simulcast layer switching.
import http from 'node:http'; import { chromium } from 'playwright';
const BASE = process.env.TARGET || 'https://glasscall-production-66f00fdd.up.railway.app'; const N = 4;
let result = { status: 'starting' };
http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(result, null, 1)); }).listen(process.env.PORT || 3000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function run() {
  result = { status: 'running' }; const room = 'e2e-' + Math.random().toString(36).slice(2, 8);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-dev-shm-usage'] }); const pages = [];
  try {
    for (let i = 0; i < N; i++) { const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 }); await c.addInitScript(() => { window.__noIdle = true; }); const p = await c.newPage(); await p.goto(`${BASE}/r/${room}`); await p.fill('#lobbyName', 'P' + i); await sleep(1500); await p.click('#joinBtn'); pages.push(p); await sleep(2500); }
    const snap = (p) => p.evaluate(async () => { const g = window.__glass; const out = {}; const r = await g.S.sfu.pc.getStats(); const enc = []; r.forEach((x) => { if (x.type === 'outbound-rtp' && x.kind === 'video') enc.push({ rid: x.rid, h: x.frameHeight, bps: Math.round((x.targetBitrate || 0) / 1000) }); if (x.type === 'inbound-rtp' && x.kind === 'video') { const w = g.S.sfu.midMap.get(x.mid); if (w) out[w.owner.slice(0, 4)] = { h: x.frameHeight, layer: g.S.sfu.layer.get(w.owner), frames: x.framesDecoded }; } }); return { up: g.S.sfuUp, sent: enc, recv: out, tiles: [...document.querySelectorAll('.tile:not(.self)')].map((t) => [Math.round(t.clientHeight)]) }; });
    await sleep(22000); result.before = await Promise.all(pages.map(snap));
    await pages[0].click('.tile:not(.self)'); await sleep(14000); result.afterPin = await snap(pages[0]); // the pinned tile is big now -> layer f (1080p); the rest small
    result.pinned = await pages[0].evaluate(() => { const t = document.querySelector('.tile.pinned'); return t ? Math.round(t.clientHeight) : null; });
    const rec = Object.values(result.afterPin.recv); const heights = rec.map((x) => x.h).sort((a, c) => c - a);
    result.verdict = result.before.every((s) => s.up) && heights[0] >= 1000 && heights[heights.length - 1] <= 600 ? 'SIMULCAST LAYERS WORK' : result.before.every((s) => s.up) ? 'SFU OK, LAYERS NOT AS EXPECTED' : 'BROKEN';
    result.status = 'done';
  } catch (e) { result = { ...result, status: 'error', error: String(e) }; }
  await b.close();
}
run();
