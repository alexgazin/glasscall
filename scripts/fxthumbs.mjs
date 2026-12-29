// The previews of the effects: every one is rendered by our own engine (public/fx.js) on the drawn portrait and saved as public/art/v4/fx/<tab>/<id>.webp.
//   python3 scripts/art/fxframe.py portrait.png cams ; node scripts/fxthumbs.mjs cams [enh,bg,face,mask,filter] [id,id,...]        (needs Playwright with Chromium)
// After adding an effect run it with the ids of the new ones: test/art.mjs says when a preview is missing. A new look of old ones needs a new folder (they are cached for a year): FXPIC in public/app.js.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), [cams, tabs = 'enh,bg,face,mask,filter', only = ''] = process.argv.slice(2), PORT = +process.env.PORT || 3127, DIR = process.env.OUT || 'public/art/v4/fx', wait = (ms) => new Promise((r) => setTimeout(r, ms));
// what her face does, per effect: the mouth opens for the ones that wait for it
const BS = { idle: { jaw: 0.25, smile: 0.4 }, fire: { jaw: 0.9 }, portal: { jaw: 0.95 }, steam: { browDown: 0.9, jaw: 0.1 }, brows: { browUp: 0.7 }, googly: { lookX: 0.6 }, grin: { smile: 0.8 }, hamster: { puff: 0.6 }, bugeyes: { wide: 0.9, browUp: 0.6 }, longface: { jaw: 0.6 }, bigmouth: { jaw: 0.3, smile: 0.5 }, panic: { jaw: 0.5 }, crybaby: { jaw: 0.3 }, buck: { jaw: 0.2, smile: 0.4 }, cyclops: { jaw: 0.05, browUp: 0.8 }, goblin: { jaw: 0.4, browUp: 0.4 }, vampire: { jaw: 0.05 }, piggy: { jaw: 0, browUp: 0.4 }, bulldog: { jaw: 0.6, smile: 0, browUp: 0.5 }, fish: { jaw: 0.6, smile: 0, browUp: 0.5 }, deer: { jaw: 0, browUp: 0.4 }, tongue: { jaw: 0.6 }, fibber: { jaw: 0.6, browUp: 0.5 }, glass: { jaw: 0.5 }, doll: { jaw: 0.1 }, whirl: { jaw: 0.1, smile: 0.3 }, oldie: { jaw: 0.3 } };
// the piece of the frame (top and height as a share of it, always 4:3 and centred): closer for what happens on the face, the whole bust for the rest
const CROP = { enh: [0.02, 0.98], bg: [0.02, 0.98], filter: [0.06, 0.9], face: [0.08, 0.68], mask: [0, 0.72] }, TALL = { dad: 1, alien: 1, bobble: 1, statue: 1, steam: 1, chin: 1, egghead: 1, deer: 1, piggy: 1, tongue: 1, fish: 1, glass: 1 };
const SWAY = ['jelly', 'smear', 'trail', 'wobbleheads', 'v-trail', 'badconn'], SIDE = ['mirror', 'mirrorL', 'v-mirror'], GHOST = { quake: 4, pulse: 4 };   // answers to a movement | a mirror needs a picture that is not the same on both sides | several moments in one picture
const camOf = (tab, i) => (SWAY.includes(i.id) && !(tab === 'filter' && i.id === 'jelly') ? 'sway' : i.id === 'mirrorR' ? 'other' : SIDE.includes(i.id) ? 'side' : tab === 'filter' && (['frame', 'text', 'fun', 'part'].includes(i.g) || i.id === 'kaleido') ? 'full' : 'room');
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' }); for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${PORT}/healthz`); break; } catch { await wait(200); } } let n = 0, sum = 0;
const session = async (cam, todo) => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${cams}/${cam}.y4m`, '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1000, height: 700 }, permissions: ['camera', 'microphone'], locale: 'ru-RU' })).newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`http://localhost:${PORT}/r/fx-thumbs-${cam}`); await p.fill('#lobbyName', 'Т'); await wait(1500); await p.click('#pvFx'); await p.click('#fxTabs [data-tab="bg"]'); await p.click('#fxGrid [data-id="blur"]'); await wait(5000);
  await p.evaluate(async () => { const { Fx } = window.__glass; Fx.cfg.bg = 'none'; Fx.cfg.face = 'dad'; await Fx.ensureModels(); Fx.cfg.face = 'none'; await Fx.ensureLib(); });
  const all = await p.evaluate(() => Object.fromEntries(Object.entries(window.__glass.Fx.CATALOG).map(([k, v]) => [k, v.map((i) => ({ id: i.id, g: i.g }))])));
  const list = todo || tabs.split(',').flatMap((tab) => all[tab].filter((i) => i.id !== 'none' && i.id !== 'image' && (!only || only.split(',').includes(i.id))).map((i) => ({ tab, ...i, cam: camOf(tab, i) })));
  for (const { tab, id, g } of list.filter((x) => x.cam === cam)) {
    if (id === 'surprise') continue; // (made of the others, below)
    fs.mkdirSync(`${DIR}/${tab}`, { recursive: true });
    await p.evaluate(async ([tab, id, bs]) => { const { Fx } = window.__glass; for (const k of ['bg', 'face', 'mask', 'filter']) Fx.cfg[k] = 'none'; Fx.cfg.frame = Fx.cfg.light = false; Fx.debug.bs = bs; Fx.debug.open = bs.jaw > 0.5 ? 0.16 : 0.03; Fx.cfg[tab === 'enh' ? id : tab] = tab === 'enh' ? true : id; await Fx.ensureModels(); }, [tab, id, { ...BS.idle, ...(BS[id] || {}) }]);
    await wait(tab === 'enh' ? 4500 : tab === 'bg' ? 700 : g === 'part' || g === 'beast' || id === 'tongue' || id === 'fibber' ? 4000 : tab === 'filter' ? 900 : 1500);
    for (let i = 0; i < 100 && !(await p.evaluate(() => !!window.__glass.Fx.debugCanvas())); i++) await wait(150); // (a busy machine)
    const u = await p.evaluate(async ([t, h, k, m]) => {
      const W0 = 216, H0 = 162, o = document.createElement('canvas'); o.width = W0; o.height = H0; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high';
      for (let i = 0; i < k; i++) { const c = window.__glass.Fx.debugCanvas(), H = h * c.height, W = H * 4 / 3; x.globalAlpha = 1 / (i + 1); x.drawImage(c, (c.width - W) / 2, t * c.height, W, H, 0, 0, W0, H0); if (i < k - 1) await new Promise((r) => setTimeout(r, 170)); }
      if (m) { x.globalAlpha = 1; x.strokeStyle = '#fff3e0'; x.lineWidth = 3; x.lineCap = 'round'; for (const [a, b, u, v] of [[62, 24, 1, 1], [154, 24, -1, 1], [62, 116, 1, -1], [154, 116, -1, -1]]) { x.beginPath(); x.moveTo(a, b + v * 16); x.lineTo(a, b); x.lineTo(a + u * 16, b); x.stroke(); } } // (the finder of the automatic frame)
      let q = 0.6, s; do { s = o.toDataURL('image/webp', q); q -= 0.05; } while (s.length * 0.75 > 3400 && q > 0.32); return s; }, [...(cam === 'full' || cam === 'side' || cam === 'other' ? [0, 1] : tab === 'face' && TALL[id] ? [0.02, 0.78] : CROP[tab]), GHOST[id] || 1, tab === 'enh' && id === 'frame']);
    const buf = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(`${DIR}/${tab}/${id}.webp`, buf); n++; sum += buf.length;
  }
  if (cam === 'room' && list.some((x) => x.id === 'surprise')) { // several of the faces in slanted strips
    const pics = ['skyward', 'nosey', 'saucers', 'specs'].map((i) => 'data:image/webp;base64,' + fs.readFileSync(`${DIR}/face/${i}.webp`).toString('base64')), u = await p.evaluate(async (pics) => {
      const o = document.createElement('canvas'), W = (o.width = 216), H = (o.height = 162), x = o.getContext('2d'), n = pics.length, k = 26; for (let i = 0; i < n; i++) { const m = new Image(); m.src = pics[i]; await m.decode(); const a = (W * i) / n, b = (W * (i + 1)) / n; x.save(); x.beginPath(); x.moveTo(i ? a + k / 2 : 0, 0); x.lineTo(i < n - 1 ? b + k / 2 : W, 0); x.lineTo(i < n - 1 ? b - k / 2 : W, H); x.lineTo(i ? a - k / 2 : 0, H); x.closePath(); x.clip(); x.drawImage(m, (a + b) / 2 - W / 2 - [10, -2, 2, -10][i], 0); x.restore(); }
      x.strokeStyle = '#fff3e0'; x.lineWidth = 2; for (let i = 1; i < n; i++) { const a = (W * i) / n; x.beginPath(); x.moveTo(a + k / 2, 0); x.lineTo(a - k / 2, H); x.stroke(); } return o.toDataURL('image/webp', 0.6); }, pics);
    const buf = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(`${DIR}/face/surprise.webp`, buf); n++; sum += buf.length;
  }
  await b.close(); return list;
};
try { const list = await session('room'); for (const cam of ['full', 'side', 'other', 'sway']) if (list.some((x) => x.cam === cam)) await session(cam, list); console.log(n, 'previews,', Math.round(sum / 1024), 'KB,', Math.round(sum / n), 'bytes each'); } finally { srv.kill(); }
