import { execFileSync } from 'node:child_process';
// helpers for test/annot.mjs and the screenshot script: a share that shows a page with large English words (a stand-in for a PDF in a window)
export const FAKE_SHARE = `(() => {
  const md = navigator.mediaDevices; if (!md) return;
  md.getDisplayMedia = async function () {
    const c = document.createElement('canvas'); c.width = window.__shareW || 1280; c.height = window.__shareH || 720; const g = c.getContext('2d'); let k = 0;
    const draw = () => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#1b1b1b'; g.textBaseline = 'alphabetic';
      const s = c.width / 1280; g.font = 'bold ' + 40 * s + 'px Georgia, serif'; g.fillText('Lesson 4 — Circle the word "horse"', 60 * s, 90 * s);
      g.font = 'bold ' + 120 * s + 'px Georgia, serif'; g.fillText('horse', 120 * s, 300 * s); g.fillText('apple', 640 * s, 300 * s); g.fillText('river', 120 * s, 520 * s); g.fillText('window', 640 * s, 520 * s);
      g.fillStyle = (k++ % 2) ? '#fbfaf6' : '#f4f2ea'; g.fillRect(c.width - 20, c.height - 20, 20, 20);
      if (window.__shareNoise) for (let i = 0; i < 400; i++) { g.fillStyle = 'hsl(' + ((Math.random() * 360) | 0) + ' 70% 50%)'; g.fillRect(Math.random() * c.width, Math.random() * c.height, 40, 40); } }; // (__shareNoise: a video playing in the window: the picture changes everywhere, all the time)
    draw(); const st = c.captureStream(20); const timer = (window.__shareTimer = setInterval((window.__shareDraw = draw), 100)); const tr = st.getVideoTracks()[0];
    const orig = tr.getSettings.bind(tr); tr.getSettings = () => ({ ...orig(), displaySurface: window.__surface || 'browser' });
    const stop = tr.stop.bind(tr); tr.stop = () => { clearInterval(timer); stop(); try { tr.dispatchEvent(new Event('ended')); } catch {} }; return st;
  };
})();`;
// a tab of an earlier version has its own page around its own code; the checks give the earlier code today's page, so what has left the page since then is put back: ctx = a browser context
// (and the drawn background, a file of its own that has left the project: the earlier code imports it)
const ambientOf = (() => { let t; return () => (t ??= execFileSync('git', ['show', execFileSync('git', ['log', '-1', '--diff-filter=D', '--format=%H', '--', 'public/ambient.js']).toString().trim() + '^:public/ambient.js'])); })();
export const oldAmbient = (r) => r.fulfill({ body: ambientOf(), contentType: 'text/javascript' });
export const oldMarkup = async (ctx) => { await ctx.route(/\/ambient\.js/, oldAmbient); await ctx.route(/\/r\/[^/]*$/, async (r) => { const q = await r.fetch(); return r.fulfill({ response: q, body: (await q.text()).replace('</body>', '<canvas id="ambient" hidden></canvas><button id="ambBtn" hidden></button><button id="ambToggle" role="switch" hidden></button></body>') }); }); };
