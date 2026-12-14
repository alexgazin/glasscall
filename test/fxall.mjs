// Renders EVERY effect on a face video, records render errors, saves thumbnails to shots/all/<cat>/.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const FACE = '/tmp/claude-0/s/107279260170/scratchpad/face/face720.y4m'; const PORT = 3118;
const only = process.argv[2] ? process.argv[2].split(',') : ['bg', 'face', 'mask', 'filter'];
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 700 }, permissions: ['camera', 'microphone'] })).newPage();
let warns = []; p.on('console', (m) => { const t = m.text(); if (/fx render|seg|CPU failed|GPU failed/.test(t) && m.type() !== 'info') warns.push(t.slice(0, 200)); }); p.on('pageerror', (e) => warns.push('PAGEERR ' + e.message));
await p.goto(`http://localhost:${PORT}/r/all-fx`); await p.fill('#lobbyName', 'T'); await p.waitForTimeout(1500);
await p.click('#pvFx'); await p.click('#fxTabs [data-tab="bg"]'); await p.click('#fxGrid [data-id="blur"]'); await p.waitForTimeout(5000); // starts pipeline + loads models
await p.evaluate(async () => { await window.__glass.Fx.ensureModels(); window.__glass.Fx.cfg.face = 'youth'; await window.__glass.Fx.ensureModels(); window.__glass.Fx.cfg.face = 'none'; });
const cats = await p.evaluate(() => Object.fromEntries(Object.entries(window.__glass.Fx.CATALOG).map(([k, v]) => [k, v.map((i) => i.id)])));
const report = {}; let total = 0;
for (const cat of only) {
  fs.mkdirSync(`shots/all/${cat}`, { recursive: true }); report[cat] = { n: cats[cat].length, bad: [] };
  for (const id of cats[cat]) {
    if (id === 'none' || id === 'image') continue; warns = [];
    const url = await p.evaluate(async ({ cat, id }) => { const Fx = window.__glass.Fx; for (const k of ['bg', 'face', 'mask', 'filter']) Fx.cfg[k] = 'none'; Fx.cfg[cat] = id; if (cat !== 'bg' && cat !== 'filter') await Fx.ensureModels(); if (cat === 'bg') await Fx.ensureModels(); await new Promise((r) => setTimeout(r, 380));
      const c = Fx.debugCanvas(); if (!c) return null; const f = cat === 'face' || cat === 'mask'; const sx = f ? c.width * 0.3 : 0, sy = 0, sw = f ? c.width * 0.4 : c.width, sh = f ? c.height * 0.55 : c.height; const t = document.createElement('canvas'); t.width = 220; t.height = Math.round(220 * sh / sw); t.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.7); }, { cat, id });
    total++; if (!url) { report[cat].bad.push([id, 'no canvas']); continue; }
    fs.writeFileSync(`shots/all/${cat}/${id}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    const w = [...new Set(warns.filter((x) => /fx render|PAGEERR/.test(x)))]; if (w.length) report[cat].bad.push([id, w[0]]);
  }
}
fs.writeFileSync('shots/all/report.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { n: v.n, bad: v.bad.length }]))), 'rendered', total);
for (const [k, v] of Object.entries(report)) for (const [id, w] of v.bad.slice(0, 40)) console.log(k, id, w);
await b.close(); srv.kill();
