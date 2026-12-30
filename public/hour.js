// The hour outside. The ground of the page is the sky over the reader's own window right now, one flat colour, worked out from the clock of the device; nothing is asked and nothing is sent.
// A classic script in the head: the colour is there before the first paint. window.Hour.of(tz) gives the same colours for somebody whose clock stands `tz` minutes ahead of UTC (it comes with their state), so a friend far away brings their own sky.
(function () {
  // The places where the sky rests: [kind, at, lightness, chroma, hue] in OKLCH. 'r' and 's' are hours from sunrise and sunset, 'n' is a part of the night (0 the sunset, 1 the sunrise).
  // Two halves that never blend into each other: a light sky with dark words, a deep sky with light words. Between two resting places with far hues the sky turns within a quarter of an hour, so nobody meets the grey or the violet that lies between them.
  var DAY = [['r', -0.6, 0.862, 0.082, 19], ['r', 0.3, 0.87, 0.08, 21], ['r', 0.301, 0.925, 0.085, 94], ['r', 1.5, 0.93, 0.07, 98], ['r', 1.501, 0.868, 0.074, 232], ['m', 0, 0.845, 0.088, 240], ['s', -1.6, 0.858, 0.088, 228], ['s', -1.599, 0.905, 0.1, 92], ['s', 0, 0.88, 0.125, 86]],
    NIGHT = [['s', 0, 0.39, 0.156, 8], ['s', 1.5, 0.355, 0.14, 4], ['s', 1.501, 0.33, 0.085, 238], ['n', 0.28, 0.295, 0.075, 241], ['n', 0.44, 0.215, 0.058, 250], ['n', 0.62, 0.195, 0.05, 256], ['r', -2.4, 0.25, 0.066, 244], ['r', -0.6, 0.365, 0.086, 236]];
  function lab(k) { var h = (k[4] * Math.PI) / 180; return [k[2], k[3] * Math.cos(h), k[3] * Math.sin(h)]; }
  function hex(c) {
    var l = Math.pow(c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2], 3), m = Math.pow(c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2], 3), s = Math.pow(c[0] - 0.0894841775 * c[1] - 1.291485548 * c[2], 3);
    return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(function (x) {
      x = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; return ('0' + Math.round(255 * Math.min(1, Math.max(0, x))).toString(16)).slice(-2);
    }).join('');
  }
  var ok = function (l, c, h) { return hex(lab([0, 0, l, c, h])); }, mix = function (a, b, k) { return a.map(function (x, i) { return x + (b[i] - x) * k; }); }, W = [0.985, 0, -0.006];
  // when the sun comes up and goes down: by the season, for the middle of the inhabited north (or south: told by which half of the year has summer time). A few minutes off, never an hour of the wrong colour in the middle of the day
  function sun(d, south) { var n = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, half = 6.1 + 2.05 * Math.cos(((n - 172) / 365.25) * 2 * Math.PI) * (south ? -1 : 1); return [12.5 - half, 12.5 + half]; }
  function sky(h, r, s) { // h: 0..24
    var light = h >= r - 0.6 && h < s; if (!light && h < 12) h += 24;
    var list = (light ? DAY : NIGHT).map(function (k) { return { t: k[0] === 'm' ? (r + s) / 2 : k[0] === 'n' ? s + (r + 24 - s) * k[1] : (k[0] === 'r' ? r + (light ? 0 : 24) : s) + k[1], k: k }; });
    var i = 0; while (i < list.length - 2 && h > list[i + 1].t) i++; var a = list[i], b = list[i + 1], q = Math.min(1, Math.max(0, (h - a.t) / (b.t - a.t || 1)));
    return { light: light, c: mix(lab(a.k), lab(b.k), q) };
  }
  function tokens(x) {
    var c = x.c, L = x.light, red = c[1] > 0.05, ink = L ? lab([0, 0, 0.245, 0.072, 266]) : mix(W, c, 0.05), deep = [c[0] - (L ? 0.1 : c[0] * 0.2), c[1] * (L ? 1.15 : 0.92), c[2] * (L ? 1.15 : 0.92)];
    return {
      '--onyx-0': hex(c), '--onyx-1': hex(L ? mix(c, W, 0.5) : deep), '--onyx-2': hex(L ? mix(c, W, 0.32) : mix(c, deep, 0.45)), '--onyx-3': hex(L ? mix(c, W, 0.66) : mix(c, W, 0.13)), '--onyx-4': hex(L ? mix(c, W, 0.92) : mix(c, W, 0.19)),
      '--ivory': hex(ink), '--ivory-2': hex(mix(ink, c, L ? 0.1 : 0.08)), '--stone': hex(mix(ink, c, L ? 0.17 : 0.105)), '--smoke': hex(mix(ink, c, 0.45)), '--line-field': hex(mix(ink, c, L ? 0.36 : 0.36)),
      // the lamp: in the dark the light of a bulb, pale and warm, with dark words; by day the ember of the same lamp, deep enough to be seen against the sky, with light words
      '--lamp': L ? ok(0.57, 0.19, 40) : ok(0.9, 0.086, 77), '--lamp-2': L ? ok(0.525, 0.175, 40) : ok(0.95, 0.05, 82), '--lamp-ink': L ? '#fffaf3' : ok(0.21, 0.04, 40), '--champagne': L ? ok(0.42, 0.135, 42) : ok(0.9, 0.086, 77), '--champagne-ink': L ? '#fffaf3' : ok(0.21, 0.04, 40),
      // the second key: a piece of the clear sky of the day in the dark (the pink of the morning on the raspberry of the dusk), nearer to night by day
      '--key-2': L ? ok(0.485, 0.125, 256) : red ? ok(0.79, 0.11, 12) : ok(0.79, 0.098, 234), '--key-2b': L ? ok(0.43, 0.12, 258) : red ? ok(0.85, 0.08, 12) : ok(0.86, 0.075, 232), '--key-2-ink': L ? '#ffffff' : hex([0.2, c[1] * 0.5, c[2] * 0.5]),
      '--off': hex(L ? lab([0, 0, 0.25, 0.07, 266]) : [0.115, c[1] * 0.35, c[2] * 0.35]), '--off-ink': hex(L ? mix(W, c, 0.2) : mix(ink, c, 0.12)), '--print': hex(L ? lab([0, 0, 0.27, 0.085, 266]) : c),
      '--champagne-tint': hex(L ? mix(c, W, 0.75) : mix(c, W, 0.19)), '--face': hex(L ? c : [0.62, c[1] * 1.15, c[2] * 1.15]), /* (behind a drawn face as large as its place: the sky of its person, in the dark a window that is lit, so that dark hair is seen) */ '--plate': L ? '#1d2c7c' : '#f0dcc4', /* (things in a drawing that touch the sky: a cord, the legs of a chair) */ '--curl': L ? '#1d2c7c' : red ? '#2a0a24' : '#9c382d', /* (hair is dark at every hour) */ '--dusk': hex(mix([0.95, 0.01, 0.035], c, L ? 0.5 : 0.42)), /* (the shade of a lamp that is out) */
      // seen and heard: the lamp by night; by day the yellow of a lamp that burns in daylight, on a dark foot (--lit-foot) that a light sky cannot swallow. The ember stays for the one key that leads on
      '--lit': L ? '#ffc23d' : ok(0.9, 0.086, 77), '--lit-2': L ? '#ffd06a' : ok(0.95, 0.05, 82), '--lit-ink': L ? '#14204a' : ok(0.21, 0.04, 40), '--lit-foot': L ? '#14204a' : 'transparent', '--rouge': L ? ok(0.485, 0.195, 16) : '#d8203a', '--rouge-up': L ? ok(0.53, 0.205, 17) : '#e2334a', /* (by day the lamp is an ember: the red of leaving goes over to crimson, so that the two are never taken for one another) */ '--rouge-text': L ? '#8f0d22' : '#ffd8d3', '--shade': hex([L ? 0.34 : 0.1, c[1] * 0.7, c[2] * 0.7])
    };
  }
  var south = (function () { var y = new Date().getFullYear(), a = -new Date(y, 0, 1).getTimezoneOffset(), b = -new Date(y, 6, 1).getTimezoneOffset(); return a > b; })();
  function at(ms, tz) { var d = new Date(ms + tz * 6e4), w = window.__hour, h = w != null ? (+w + (tz - mine()) / 60 + 48) % 24 : d.getUTCHours() + d.getUTCMinutes() / 60, u = sun(d, south); return { h: h, x: sky(h, u[0], u[1]) }; }
  var mine = function () { return -new Date().getTimezoneOffset(); }, memo = {};
  function of(tz) { var n = Math.floor(Date.now() / 3e5), k = tz + '|' + n + '|' + (window.__hour || ''); if (memo[k]) return memo[k]; var a = at(Date.now(), tz); return (memo[k] = { light: a.x.light, vars: tokens(a.x), hour: a.h }); }
  function put(el, o) { for (var k in o.vars) el.style.setProperty(k, o.vars[k]); el.style.colorScheme = o.light ? 'light' : 'dark'; el.setAttribute('data-sky', o.light ? 'light' : 'dark'); }
  function off(el) { if (!el.hasAttribute('data-sky')) return; for (var k in of(mine()).vars) el.style.removeProperty(k); el.style.colorScheme = ''; el.removeAttribute('data-sky'); }
  function paint() { var o = of(mine()), m = document.querySelector('meta[name="theme-color"]'); put(document.documentElement, o); if (m) m.content = o.vars['--onyx-0']; dispatchEvent(new Event('hour')); }
  window.Hour = { of: of, put: put, off: off, mine: mine, paint: paint, clock: function (tz) { var w = window.__hour, d = new Date(Date.now() + tz * 6e4), m = w != null ? Math.round((((+w + (tz - mine()) / 60 + 48) % 24) * 60)) + 19 : d.getUTCHours() * 60 + d.getUTCMinutes(); return ('0' + Math.floor(m / 60) % 24).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }, _sky: function (h, day) { var u = sun(day ? new Date(day) : new Date(), south), x = sky(h, u[0], u[1]), t = tokens(x); t.light = x.light; return t; } };
  paint(); setInterval(paint, 3e5); document.addEventListener('visibilitychange', function () { if (!document.hidden) paint(); });
})();
