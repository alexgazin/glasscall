// Visual + behaviour test of the face effects through the REAL UI: a video of an invented person is the fake camera.
// Checks: the picker (tabs, groups, no retired items), lazy loading of the heavy engine, saved-id migration, every shown effect renders a non-empty, changed picture, and shots land in shots/fx/.
import { createRequire } from 'node:module'; import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const SCR = '/tmp/claude-0/s/107279260170/scratchpad/funny/cams';
const FACE = process.argv[2] || `${SCR}/man.y4m`;
const PORT = +process.env.PORT || 3113; const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${PORT}/healthz`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
fs.mkdirSync('shots/fx', { recursive: true });
let fails = 0; const check = (ok, msg) => { console.log(ok ? 'PASS' : 'FAIL', msg); if (!ok) fails++; };
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${FACE}`, '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['camera', 'microphone'] });
await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('gc-fx', JSON.stringify({ face: 'ey3', mask: 'face-1f600', filter: 'none' })); } });
const p = await ctx.newPage(); const errs = []; const reqs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { const t = m.text(); if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|WebGL|gl_context|TensorFlow|inference_feedback|odml.pa.googleapis/.test(t)) errs.push(t.slice(0, 160)); }); p.on('request', (r) => reqs.push(new URL(r.url()).pathname));
await p.goto(`http://localhost:${PORT}/r/fx-test`); await p.fill('#lobbyName', 'Alex'); await p.waitForTimeout(1500);
check(await p.evaluate(() => window.__glass.Fx.cfg.face === 'none' && window.__glass.Fx.cfg.mask === 'none'), 'saved ids of retired effects are migrated to "none"');
await p.click('#pvFx'); await p.waitForTimeout(400);
check(!reqs.some((r) => /fxlib\/(fun|effects|gl)\.js/.test(r)), 'the heavy face engine is not downloaded until a face effect is chosen');
// picker contents
const cat = await p.evaluate(() => Object.fromEntries(['face', 'mask'].map((k) => [k, window.__glass.Fx.CATALOG[k].map((i) => i.id)])));
check(cat.face.length >= 16 && cat.face.length <= 60 && cat.mask.length >= 5 && cat.mask.length <= 10, `curated line-up: ${cat.face.length - 1} transformations + ${cat.mask.length - 1} props`);
check(!cat.face.includes('bigeyes') && !cat.mask.includes('cat') && cat.face.includes('dad'), 'the weak warps and emoji stickers are gone, the cartoon dad is in');
await p.click('#fxTabs [data-tab="face"]');
const groups = await p.$$eval('#fxGroups .pill', (a) => a.map((x) => x.textContent)); check(groups.length >= 4, 'groups: ' + groups.join(' | '));
// pick the first effect through the UI: this starts the pipeline and fetches the engine
await p.click('#fxGrid [data-id="dad"]'); await p.waitForTimeout(3500);
check(reqs.some((r) => /fxlib\/fun\.js/.test(r)), 'the engine is fetched lazily on first use');
await p.waitForFunction(() => window.__glass.Fx.faceFound(), null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(1000);
const hint = await p.evaluate(() => [window.__glass.Fx.faceFound(), document.querySelector('#fxHint').textContent.trim()]); check(hint[0] && !/не найдено|No face|not found/i.test(hint[1]), 'the face is found and the panel does not say otherwise: ' + JSON.stringify(hint));
const only = process.argv[3] ? process.argv[3].split(',') : null;
const cases = [...['chin', 'heavy', 'skyward', 'nosey', 'specs', 'saucers', 'panic', 'crybaby', 'egghead', 'bigmouth', 'buck', 'lips', 'tongue', 'fibber', 'glass', 'oldie', 'doll', 'whirl', 'deer', 'goblin', 'cyclops', 'vampire', 'piggy', 'bulldog', 'fish', 'surprise'].map((i) => ['face', i]), ['face', 'dad'], ['face', 'alien'], ['face', 'baby'], ['face', 'zombie'], ['face', 'statue'], ['face', 'bobble'], ['face', 'bugeyes'], ['face', 'longface'], ['face', 'hamster'], ['face', 'jelly'], ['face', 'tiny'], ['face', 'spud'], ['face', 'grin'], ['face', 'fire'], ['face', 'portal'], ['face', 'steam'], ['face', 'brows'], ['face', 'googly'], ['face', 'comic'],
  ['mask', 'moustache'], ['mask', 'bunny'], ['mask', 'crown'], ['mask', 'gent'], ['mask', 'santa'], ['mask', 'glasses'], ['bg', 'sunset'], ['filter', 'retro']];
const grab = () => p.evaluate(() => { const c = window.__glass.Fx.debugCanvas(); const t = document.createElement('canvas'); t.width = 160; t.height = 90; t.getContext('2d').drawImage(c, 0, 0, 160, 90); const d = t.getContext('2d').getImageData(0, 0, 160, 90).data; let m = 0, v = 0; for (let i = 0; i < d.length; i += 4) m += d[i] + d[i + 1] + d[i + 2]; m /= d.length / 4 * 3; for (let i = 0; i < d.length; i += 4) v += (d[i] + d[i + 1] + d[i + 2]) / 3 - m > 0 ? ((d[i] + d[i + 1] + d[i + 2]) / 3 - m) ** 2 : ((d[i] + d[i + 1] + d[i + 2]) / 3 - m) ** 2; return { sd: Math.sqrt(v / (d.length / 4)), px: Array.from(d) }; });
await p.evaluate(() => { const { Fx } = window.__glass; Object.assign(Fx.cfg, { face: 'none', mask: 'none' }); Fx.debug.bs = { jaw: 0.8, browDown: 0.7, smile: 0.5, puff: 0.3 }; Fx.debug.open = 0.1; }); await p.waitForTimeout(700); const base = await grab(); // the expression channels are forced so the reactive effects (fire, portal, steam…) have something to react to
for (const [tab, id] of cases) {
  if (only && !only.includes(id)) continue;
  await p.evaluate(() => { const { Fx } = window.__glass; Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none' }); });
  await p.click(`#fxTabs [data-tab="${tab}"]`); await p.click(`#fxGrid [data-id="${id}"]`); await p.waitForTimeout(tab === 'bg' ? 4500 : 2200);
  const g = await grab(); let diff = 0; for (let i = 0; i < g.px.length; i += 4) diff += Math.abs(g.px[i] - base.px[i]) + Math.abs(g.px[i + 1] - base.px[i + 1]) + Math.abs(g.px[i + 2] - base.px[i + 2]); diff /= g.px.length / 4 * 3;
  check(g.sd > 12 && diff > 0.25, `${tab}/${id}: renders a non-empty picture that differs from the plain camera (sd ${g.sd.toFixed(0)}, diff ${diff.toFixed(1)})`);
  await p.evaluate(() => { document.querySelector('#fxWrap').style.display = 'none'; }); const el = await p.$('#previewVideo'); await el.screenshot({ path: `shots/fx/${tab}-${id}.png` }); await p.evaluate(() => { document.querySelector('#fxWrap').style.display = ''; });
}
// a face effect together with a background effect
await p.evaluate(() => { const { Fx } = window.__glass; Object.assign(Fx.cfg, { bg: 'none', face: 'none', mask: 'none', filter: 'none' }); });
await p.click('#fxTabs [data-tab="bg"]'); await p.click('#fxGrid [data-id="sunset"]'); await p.click('#fxTabs [data-tab="face"]'); await p.click('#fxGrid [data-id="dad"]'); await p.click('#fxTabs [data-tab="mask"]'); await p.click('#fxGrid [data-id="crown"]'); await p.waitForTimeout(5000);
check(await p.evaluate(() => { const { Fx } = window.__glass; return Fx.cfg.bg === 'sunset' && Fx.cfg.face === 'dad' && Fx.cfg.mask === 'crown' && Fx.running() && Fx.faceFound(); }), 'background + face + prop work together');
const el2 = await p.$('#previewVideo'); await p.evaluate(() => { document.querySelector('#fxWrap').style.display = 'none'; }); await el2.screenshot({ path: 'shots/fx/combo.png' });
check(errs.length === 0, 'no console errors / CSP violations' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 6).join(' | ') : ''));
await b.close(); srv.kill(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
