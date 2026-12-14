// Visual test: runs every effect on a real face (video file as fake camera) and saves screenshots to shots/fx/
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const FACE = process.argv[2] || '/tmp/claude-0/s/107279260170/scratchpad/face/face.y4m';
const PORT = 3113; const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
fs.mkdirSync('shots/fx', { recursive: true });
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['camera', 'microphone'] }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 160)); });
await p.goto(`http://localhost:${PORT}/r/fx-test`); await p.fill('#lobbyName', 'Alex'); await p.waitForTimeout(1500);
const only = process.argv[3] ? process.argv[3].split(',') : null;
const set = async (cfg) => { await p.evaluate(async (c) => { const { Fx } = window.__glass; Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none' }, c); await Fx.ensureModels(); }, cfg); };
const pipe = async () => p.evaluate(async () => { const m = await import('/app.js'); }).catch(() => {});
// drive through the real UI path: open sheet, click chips
await p.click('#pvFx'); await p.waitForTimeout(500);
const cases = [['face', 'youth'], ['face', 'old'], ['face', 'baby'], ['face', 'bigeyes'], ['face', 'bighead'], ['face', 'bigmouth'], ['face', 'alien'],
  ['mask', 'shades'], ['mask', 'clown'], ['mask', 'cat'], ['mask', 'dog'], ['mask', 'crown'], ['mask', 'tophat'], ['mask', 'mustache'], ['mask', 'pirate'], ['mask', 'unicorn'], ['mask', 'love'],
  ['bg', 'blur'], ['bg', 'sunset'], ['bg', 'synth'], ['bg', 'city'], ['bg', 'space'], ['filter', 'retro'], ['filter', 'comic'], ['filter', 'mosaic'], ['filter', 'mirror'], ['filter', 'dream']];
const tabs = { bg: 'bg', face: 'face', mask: 'mask', filter: 'filter' }; let last = null;
for (const [tab, id] of cases) {
  if (only && !only.includes(id)) continue;
  if (last && last[0] !== tab) await p.evaluate(({ k }) => { window.__glass.Fx.cfg[k] = 'none'; }, { k: last[0] });
  else if (last) await p.evaluate(({ k }) => { window.__glass.Fx.cfg[k] = 'none'; }, { k: last[0] });
  await p.click(`#fxTabs [data-tab="${tab}"]`); await p.click(`#fxGrid [data-id="${id}"]`); await p.waitForTimeout(id === 'blur' || tab === 'bg' ? 4500 : 3000);
  await p.evaluate(() => { document.querySelector('#fxWrap').style.display = 'none'; });
  const el = await p.$('#previewVideo'); await el.screenshot({ path: `shots/fx/${tab}-${id}.png` });
  await p.evaluate(() => { document.querySelector('#fxWrap').style.display = ''; });
  last = [tab, id];
}
console.log('errors:', [...new Set(errs)].slice(0, 8)); await b.close(); srv.kill();
