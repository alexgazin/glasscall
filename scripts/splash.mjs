// node scripts/splash.mjs  — the start pictures of the Home Screen app on iPhone and iPad (needs playwright). Plain onyx with the "Glass" wordmark exactly where the home page draws it, so the start has no white flash and no jump.
// Writes public/splash/*.png and the <link rel="apple-touch-startup-image"> lines between the two marks in public/index.html. Only iOS reads them, when the app is added and started; a browser tab never downloads one.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
// [width, height, pixels per point, status bar height, name] in points, portrait
const DEVICES = [
  [440, 956, 3, 62, '16/17 Pro Max'], [420, 912, 3, 68, 'Air'], [402, 874, 3, 62, '16/17 Pro, 17'], [430, 932, 3, 59, '14 Pro Max, 15/16 Plus'], [393, 852, 3, 59, '14 Pro, 15, 16'], [428, 926, 3, 47, '12/13 Pro Max, 14 Plus'], [390, 844, 3, 47, '12-14, 16e'],
  [375, 812, 3, 50, 'X, XS, 11 Pro, mini'], [414, 896, 3, 44, 'XS Max, 11 Pro Max'], [414, 896, 2, 48, 'XR, 11'], [375, 667, 2, 20, 'SE'],
  [744, 1133, 2, 24, 'iPad mini'], [768, 1024, 2, 20, 'iPad 9.7'], [810, 1080, 2, 20, 'iPad 10.2'], [820, 1180, 2, 24, 'iPad, Air 11'], [834, 1112, 2, 20, 'iPad 10.5'], [834, 1194, 2, 24, 'iPad Pro 11'], [834, 1210, 2, 24, 'iPad Pro 11 M4'], [1024, 1366, 2, 24, 'iPad Pro 12.9, Air 13'], [1032, 1376, 2, 24, 'iPad Pro 13 M4'],
];
const font = fs.readFileSync('public/fonts/noto-serif-display-latin-400.woff2').toString('base64'), dir = 'public/splash/', links = [];
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch();
for (const [w, h, dpr, bar] of DEVICES) for (const land of [false, true]) {
  const vw = land ? h : w, vh = land ? w : h, short = land && vh <= 480; // the same three rules as .masthead and --gutter in styles.css
  const left = short ? Math.max(24, bar > 20 ? bar : 0) : vw < 700 ? 24 : Math.min(96, Math.max(24, vw * 0.066)), top = short ? 12 : Math.max(20, land && w < 700 ? 0 : bar) + 4;
  const p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr }), n = `${vw * dpr}x${vh * dpr}.png`;
  await p.setContent(`<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${font})}body{margin:0;background:#0c0906;-webkit-font-smoothing:antialiased}b{position:absolute;left:${left}px;top:${top}px;padding:8px 0;font:400 26px/1 N;letter-spacing:-.008em;color:#f1ebde}</style><b>Glass</b>`); await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: dir + n }); await p.close();
  links.push(`<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${dpr}) and (orientation:${land ? 'landscape' : 'portrait'})" href="/splash/${n}">`);
}
await b.close();
const f = 'public/index.html', html = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, html.replace(/(<!-- splash:[^\n]*-->\n)[\s\S]*?(<!-- \/splash -->)/, (_, a, z) => a + links.join('\n') + '\n' + z)); console.log(links.length, 'pictures');
