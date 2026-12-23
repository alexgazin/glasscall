// Renders EVERY effect: (1) on the face of an invented person (non-empty, changed, no render errors; expression channels are forced so the reactive ones show), (2) on a frame with NO face (must pass through unharmed).
// Thumbnails go to shots/all/<cat>/.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const SCR = '/tmp/claude-0/s/107279260170/scratchpad/funny/cams'; const FACE = process.argv[2] || `${SCR}/man.y4m`; const NOFACE = '/tmp/glass-noface.y4m'; const PORT = +process.env.PORT || 3118;
let fails = 0; const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL', msg); } return ok; };
try { execSync(`ffmpeg -v error -y -f lavfi -i "color=c=0x3a5a7a:s=1280x720:r=30,drawbox=x=200:y=150:w=300:h=200:color=0xd0a040:t=fill,drawbox=x=700:y=300:w=250:h=250:color=0x40a060:t=fill" -t 2 -pix_fmt yuv420p ${NOFACE}`); } catch { console.log('ffmpeg not available: no-face phase skipped'); }
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${PORT}/healthz`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
async function session(video, fn) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`, '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1000, height: 700 }, permissions: ['camera', 'microphone'] })).newPage(); const warns = [];
  p.on('console', (m) => { const t = m.text(); if (/fx render|fx gl|seg|CPU failed|GPU failed|fx engine/.test(t) && m.type() !== 'info') warns.push(t.slice(0, 200)); }); p.on('pageerror', (e) => warns.push('PAGEERR ' + e.message));
  await p.goto(`http://localhost:${PORT}/r/all-fx`); await p.fill('#lobbyName', 'T'); await p.waitForTimeout(1500);
  await p.click('#pvFx'); await p.click('#fxTabs [data-tab="bg"]'); await p.click('#fxGrid [data-id="blur"]'); await p.waitForTimeout(5000); // starts the pipeline, loads the nets
  await p.evaluate(async () => { const { Fx } = window.__glass; Fx.cfg.bg = 'none'; Fx.cfg.face = 'dad'; await Fx.ensureModels(); Fx.cfg.face = 'none'; });
  await fn(p, warns); await b.close();
}
const set = (p, cfg) => p.evaluate(async (c) => { const { Fx } = window.__glass; for (const k of ['bg', 'face', 'mask', 'filter']) Fx.cfg[k] = 'none'; Object.assign(Fx.cfg, c); await Fx.ensureModels(); }, cfg);
const frame = (p, crop) => p.evaluate((crop) => { const c = window.__glass.Fx.debugCanvas(); const t = document.createElement('canvas'); t.width = 200; t.height = Math.round(200 * crop[3] / crop[2]); const x = t.getContext('2d'); x.drawImage(c, crop[0] * c.width, crop[1] * c.height, crop[2] * c.width, crop[3] * c.height, 0, 0, t.width, t.height); return { url: t.toDataURL('image/jpeg', 0.75), px: Array.from(x.getImageData(0, 0, t.width, t.height).data) }; }, crop);
const stats = (a, b) => { let m = 0, d = 0, n = a.px.length / 4; for (let i = 0; i < a.px.length; i += 4) { m += a.px[i] + a.px[i + 1] + a.px[i + 2]; } m /= n * 3; let v = 0; for (let i = 0; i < a.px.length; i += 4) { const l = (a.px[i] + a.px[i + 1] + a.px[i + 2]) / 3; v += (l - m) ** 2; d += Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]); } return { sd: Math.sqrt(v / n), diff: d / n / 3 }; };
const report = {}; let total = 0;
await session(FACE, async (p, warns) => {
  const cats = await p.evaluate(async () => { await window.__glass.Fx.ensureLib(); return Object.fromEntries(Object.entries(window.__glass.Fx.CATALOG).map(([k, v]) => [k, v.map((i) => i.id)])); });
  await p.evaluate(() => { window.__glass.Fx.debug.bs = { jaw: 0.8, browDown: 0.7, smile: 0.5, browUp: 0.0, puff: 0.3 }; window.__glass.Fx.debug.open = 0.1; });
  await set(p, {}); await p.waitForTimeout(700); const crop = [0.3, 0.05, 0.4, 0.7]; const base = await frame(p, crop);
  for (const cat of (process.argv[3] ? process.argv[3].split(',') : ['bg', 'face', 'mask', 'filter'])) {
    fs.rmSync(`shots/all/${cat}`, { recursive: true, force: true }); fs.mkdirSync(`shots/all/${cat}`, { recursive: true }); report[cat] = { n: cats[cat].length, bad: [] };
    for (const id of cats[cat]) {
      if (id === 'none' || id === 'image') continue; warns.length = 0; await set(p, { [cat]: id }); await p.waitForTimeout(cat === 'bg' ? 700 : 1100);
      const f = await frame(p, crop); total++; fs.writeFileSync(`shots/all/${cat}/${id}.jpg`, Buffer.from(f.url.split(',')[1], 'base64')); const s = stats(f, base);
      const w = [...new Set(warns.filter((x) => /fx render|fx gl|PAGEERR/.test(x)))]; if (w.length) report[cat].bad.push([id, w[0]]);
      if (!check(s.sd > 10, `${cat}/${id}: empty picture (sd ${s.sd.toFixed(1)})`)) report[cat].bad.push([id, 'empty']);
      if ((cat === 'face' || cat === 'mask') && !check(s.diff > 0.15, `${cat}/${id}: no visible change on a face (diff ${s.diff.toFixed(2)})`)) report[cat].bad.push([id, 'unchanged']);
    }
  }
});
if (fs.existsSync(NOFACE)) await session(NOFACE, async (p, warns) => {
  const cats = await p.evaluate(() => Object.fromEntries(['face', 'mask'].map((k) => [k, window.__glass.Fx.CATALOG[k].map((i) => i.id)])));
  await set(p, {}); await p.waitForTimeout(800); const crop = [0, 0, 1, 1]; const base = await frame(p, crop); let n = 0;
  for (const cat of ['face', 'mask']) for (const id of cats[cat]) {
    if (id === 'none' || id === 'comic') continue; warns.length = 0; await set(p, { [cat]: id }); await p.waitForTimeout(900); const f = await frame(p, crop); const s = stats(f, base); n++;
    check(s.diff < 0.8, `${cat}/${id}: no face in the picture, yet the frame changed (diff ${s.diff.toFixed(2)})`); check(!warns.some((x) => /fx render|PAGEERR/.test(x)), `${cat}/${id}: errors on a frame without a face`);
  }
  check(await p.evaluate(() => !window.__glass.Fx.faceFound()), 'no face is reported for the face-less frame'); console.log('no-face pass-through checked for', n, 'effects');
});
fs.writeFileSync('shots/all/report.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { n: v.n, bad: v.bad.length }]))), 'rendered', total);
for (const [k, v] of Object.entries(report)) for (const [id, w] of v.bad) console.log(k, id, w);
srv.kill(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
