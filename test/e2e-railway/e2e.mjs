// Real-network E2E: 4 headless Chromium participants join a prod room (SFU kicks in at 4). Result is served as JSON on /.
import http from 'node:http'; import { chromium } from 'playwright';
const BASE = process.env.TARGET || 'https://glasscall-production-66f00fdd.up.railway.app'; const N = Number(process.env.N || 4);
let result = { status: 'starting' };
http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(result, null, 1)); }).listen(process.env.PORT || 3000);
async function run() {
  result = { status: 'running', startedAt: new Date().toISOString() }; const room = 'e2e-' + Math.random().toString(36).slice(2, 8);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--disable-dev-shm-usage'] });
  const pages = [], logs = [];
  try {
    for (let i = 0; i < N; i++) {
      const c = await b.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1000, height: 700 } }); const p = await c.newPage();
      p.on('pageerror', (e) => logs.push(`P${i} pageerror ${e.message}`)); p.on('console', (m) => { const t = m.text(); if (/sfu|pull|SFU/.test(t) && !/GL Driver/.test(t)) logs.push(`P${i} ${m.type()} ${t.slice(0, 160)}`); });
      await p.goto(`${BASE}/r/${room}`); await p.fill('#lobbyName', 'P' + i); await new Promise((r) => setTimeout(r, 1500)); await p.click('#joinBtn'); pages.push(p); await new Promise((r) => setTimeout(r, 2500));
    }
    const snap = async () => Promise.all(pages.map((p) => p.evaluate(async () => { const g = window.__glass; const vids = [...document.querySelectorAll('.tile:not(.self) video')].map((v) => ({ w: v.videoWidth, h: v.videoHeight, t: +v.currentTime.toFixed(1) }));
      let inb = []; if (g.S.sfu?.pc) { const r = await g.S.sfu.pc.getStats(); r.forEach((x) => { if (x.type === 'inbound-rtp') inb.push({ kind: x.kind, mid: x.mid, bytes: x.bytesReceived, frames: x.framesDecoded, h: x.frameHeight }); }); }
      return { sfuMode: g.S.sfuMode, sfuUp: g.S.sfuUp, ice: g.S.sfu?.pc?.iceConnectionState, peers: g.peers.size, got: [...g.peers.values()].map((p) => [...(p.got || [])].join('+')), vids, inb: inb.filter((i) => i.kind === 'video') }; })));
    await new Promise((r) => setTimeout(r, 25000)); result.at25s = await snap(); await new Promise((r) => setTimeout(r, 20000)); result.at45s = await snap();
    result.logs = [...new Set(logs)].slice(0, 30);
    const s = result.at45s; result.verdict = s.every((x) => x.sfuMode && x.sfuUp && x.vids.length === N - 1 && x.vids.every((v) => v.w > 0 && v.t > 0)) ? 'SFU MEDIA FLOWS' : s.every((x) => !x.sfuMode) ? 'FELL BACK TO MESH' : 'PARTIAL / BROKEN';
    result.status = 'done';
  } catch (e) { result = { ...result, status: 'error', error: String(e) }; }
  await b.close();
}
run();
