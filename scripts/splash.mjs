// node scripts/splash.mjs  — the start pictures of the Home Screen app on iPhone and iPad (needs playwright). The drawn lamp (scripts/art/emblem.png) in the middle of the plain onyx, exactly as the first frame of the page has it (body::before in styles.css), so the start has no white flash and no jump.
// Python with Pillow brings the files down to a third (a palette of 128 colours); without it they stay full PNGs.
// Writes public/splash/*.png and the <link rel="apple-touch-startup-image"> lines between the two marks in public/index.html. Only iOS reads them, when the app is added and started; a browser tab never downloads one.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
// [width, height, pixels per point, status bar height (not used any more), name] in points, portrait
const DEVICES = [
  [440, 956, 3, 62, '16/17 Pro Max'], [420, 912, 3, 68, 'Air'], [402, 874, 3, 62, '16/17 Pro, 17'], [430, 932, 3, 59, '14 Pro Max, 15/16 Plus'], [393, 852, 3, 59, '14 Pro, 15, 16'], [428, 926, 3, 47, '12/13 Pro Max, 14 Plus'], [390, 844, 3, 47, '12-14, 16e'],
  [375, 812, 3, 50, 'X, XS, 11 Pro, mini'], [414, 896, 3, 44, 'XS Max, 11 Pro Max'], [414, 896, 2, 48, 'XR, 11'], [375, 667, 2, 20, 'SE'],
  [744, 1133, 2, 24, 'iPad mini'], [768, 1024, 2, 20, 'iPad 9.7'], [810, 1080, 2, 20, 'iPad 10.2'], [820, 1180, 2, 24, 'iPad, Air 11'], [834, 1112, 2, 20, 'iPad 10.5'], [834, 1194, 2, 24, 'iPad Pro 11'], [834, 1210, 2, 24, 'iPad Pro 11 M4'], [1024, 1366, 2, 24, 'iPad Pro 12.9, Air 13'], [1032, 1376, 2, 24, 'iPad Pro 13 M4'],
];
const lamp = fs.readFileSync('scripts/art/emblem.png').toString('base64'), dir = 'public/splash/', links = [];
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch();
for (const [w, h, dpr] of DEVICES) for (const land of [false, true]) {
  const vw = land ? h : w, vh = land ? w : h, size = Math.min(0.62 * w, 320), p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr }), n = `${vw * dpr}x${vh * dpr}.png`;
  await p.setContent(`<style>body{margin:0;height:100vh;background:#0c0906 url(data:image/png;base64,${lamp}) center/${size}px auto no-repeat}</style>`); await p.evaluate(() => new Promise((r) => { const i = new Image(); i.onload = r; i.src = getComputedStyle(document.body).backgroundImage.slice(5, -2); }));
  await p.screenshot({ path: dir + n }); await p.close();
  links.push(`<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${dpr}) and (orientation:${land ? 'landscape' : 'portrait'})" href="/splash/${n}">`);
}
await b.close();
const py = spawnSync('python3', ['-c', `import glob\nfrom PIL import Image\nfor f in glob.glob('${dir}*.png'):\n  im=Image.open(f).convert('RGB').quantize(128,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.FLOYDSTEINBERG); im.save(f,optimize=True)`]); if (py.status) console.warn('no Pillow: the pictures are larger than they need to be');
const f = 'public/index.html', html = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, html.replace(/(<!-- splash:[^\n]*-->\n)[\s\S]*?(<!-- \/splash -->)/, (_, a, z) => a + links.join('\n') + '\n' + z)); console.log(links.length, 'pictures');
