// node gen-icons.mjs  — draws the app icon (a lamp behind reeded glass: the light of the home page) and writes public/icon.svg and the PNG sizes (needs playwright)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const N = 8, W = 512 / N, R = 158, CX = 256, CY = 250; // eight flutes across the whole icon; the disc stays inside the 80 % circle a maskable icon may be cut to
const DY = [0, 22, -10, 14, -14, 10, -22, 0]; // each flute shows its slice of the lamp a little higher or lower, the way ribbed glass does
const flute = (i) => { const x = i * W; return `<g clip-path="url(#c${i})"><g transform="translate(0 ${DY[i]})"><circle cx="${CX}" cy="${CY}" r="${R + 46}" fill="url(#h)"/><circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#l)"/></g><rect x="${x}" width="${W}" height="512" fill="url(#r)"/></g>`; };
const art = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d130b"/><stop offset=".5" stop-color="#2e1d10"/><stop offset="1" stop-color="#120c07"/></linearGradient>
<radialGradient id="h"><stop offset=".72" stop-color="#c98a3e" stop-opacity=".5"/><stop offset="1" stop-color="#c98a3e" stop-opacity="0"/></radialGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".45" stop-color="#f1dfb8"/><stop offset=".8" stop-color="#e0b468"/><stop offset="1" stop-color="#b8742c"/></linearGradient>
<linearGradient id="r"><stop offset="0" stop-color="#0c0906" stop-opacity=".78"/><stop offset=".12" stop-color="#0c0906" stop-opacity=".3"/><stop offset=".4" stop-color="#0c0906" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".12"/><stop offset=".9" stop-color="#0c0906" stop-opacity=".16"/><stop offset="1" stop-color="#0c0906" stop-opacity=".6"/></linearGradient>
<clipPath id="k"><rect width="512" height="512" rx="${rx}"/></clipPath>
${Array.from({ length: N }, (_, i) => `<clipPath id="c${i}"><rect x="${i * W - 0.4}" width="${W + 0.8}" height="512"/></clipPath>`).join('')}
</defs>
<g clip-path="url(#k)">
<rect width="512" height="512" fill="url(#w)"/>
${Array.from({ length: N }, (_, i) => flute(i)).join('\n')}
</g>
</svg>
`;
fs.writeFileSync('public/icon.svg', art(112)); // (the browser tab: rounded; the PNG icons fill the square, the system cuts its own shape)
const b = await chromium.launch();
for (const [n, s, rx] of [['icon-512.png', 512, 0], ['icon-192.png', 192, 0], ['apple-touch-icon.png', 180, 0], ['icon-32.png', 32, 112]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<body style="margin:0;background:transparent">${art(rx).replace('<svg ', `<svg width="${s}" height="${s}" style="display:block" `)}</body>`); await p.screenshot({ path: 'public/' + n, omitBackground: !!rx }); await p.close();
}
await b.close();
