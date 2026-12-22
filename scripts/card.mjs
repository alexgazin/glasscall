// node scripts/card.mjs  — the picture messengers show under a link to Glass (public/card.jpg, 1200x630): the lamp behind reeded glass of the app icon, the wordmark and one line. No room, no name (needs playwright).
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const f = (n) => fs.readFileSync(`public/fonts/${n}.woff2`).toString('base64'), W = 1200, H = 630, N = 18, FW = W / N, CX = 868, CY = 306, R = 196, DY = [0, 26, -12, 16, -18, 12, -26, 8, -8];
const flute = (i) => { const x = i * FW; return `<g clip-path="url(#c${i})"><g transform="translate(0 ${DY[i % 9]})"><circle cx="${CX}" cy="${CY}" r="${R + 90}" fill="url(#h)"/><circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#l)"/></g><rect x="${x}" width="${FW}" height="${H}" fill="url(#r)"/></g>`; };
const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a110a"/><stop offset=".5" stop-color="#2a1b0f"/><stop offset="1" stop-color="#100b06"/></linearGradient>
<radialGradient id="h"><stop offset=".62" stop-color="#c98a3e" stop-opacity=".46"/><stop offset="1" stop-color="#c98a3e" stop-opacity="0"/></radialGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".45" stop-color="#f1dfb8"/><stop offset=".8" stop-color="#e0b468"/><stop offset="1" stop-color="#b8742c"/></linearGradient>
<linearGradient id="r"><stop offset="0" stop-color="#0c0906" stop-opacity=".72"/><stop offset=".12" stop-color="#0c0906" stop-opacity=".28"/><stop offset=".4" stop-color="#0c0906" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".09"/><stop offset=".9" stop-color="#0c0906" stop-opacity=".14"/><stop offset="1" stop-color="#0c0906" stop-opacity=".55"/></linearGradient>
<linearGradient id="v"><stop offset="0" stop-color="#0c0906"/><stop offset=".34" stop-color="#0c0906" stop-opacity=".94"/><stop offset=".62" stop-color="#0c0906" stop-opacity="0"/></linearGradient>
${Array.from({ length: N }, (_, i) => `<clipPath id="c${i}"><rect x="${i * FW - 0.4}" width="${FW + 0.8}" height="${H}"/></clipPath>`).join('')}</defs>
<rect width="${W}" height="${H}" fill="url(#w)"/>${Array.from({ length: N }, (_, i) => flute(i)).join('')}<rect width="${W}" height="${H}" fill="url(#v)"/></svg>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
await p.setContent(`<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${f('noto-serif-display-latin-300')})}@font-face{font-family:O;src:url(data:font/woff2;base64,${f('onest-cyrillic-wght')});font-weight:100 900}
body{margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative;color:#f1ebde}svg{position:absolute;inset:0}div{position:absolute;left:84px;top:50%;translate:0 -54%}b{display:block;font:300 176px/1 N;letter-spacing:-.018em;margin-left:-6px}span{display:block;font:400 40px/1.35 O;color:#cac3b9;margin-top:26px}</style>${art}<div><b>Glass</b><span>Видеозвонок<br>для своих</span></div>`);
await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: 'public/card.jpg', type: 'jpeg', quality: 86 }); await b.close(); console.log(fs.statSync('public/card.jpg').size, 'bytes');
