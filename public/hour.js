// The hour outside. The ground of the page is the sky over the reader's own window right now, one flat colour, worked out from the clock of the device; nothing is asked and nothing is sent.
// A classic script in the head: the colour is there before the first paint. window.Hour.of(tz) gives the same colours for somebody whose clock stands `tz` minutes ahead of UTC (it comes with their state), so a friend far away brings their own sky.
(function () {
  // [hours from sunrise or sunset, lightness, chroma, hue] in OKLCH. Two halves that never blend into each other: a light sky with dark words, a deep sky with light words
  var DAY = [['r', -0.6, 0.83, 0.052, 14], ['r', 0.8, 0.85, 0.05, 28], ['r', 2.6, 0.82, 0.082, 236], ['s', -2.2, 0.8, 0.095, 247], ['s', 0, 0.8, 0.075, 285]],
    NIGHT = [['s', 0, 0.368, 0.145, 4], ['s', 1.4, 0.34, 0.135, 342], ['s', 3.4, 0.29, 0.12, 316], ['s', 6.6, 0.255, 0.115, 277], ['r', -3.2, 0.26, 0.115, 268], ['r', -0.6, 0.36, 0.125, 292]];
  function lab(k) { var h = (k[4] * Math.PI) / 180; return [k[2], k[3] * Math.cos(h), k[3] * Math.sin(h)]; }
  function hex(c) {
    var l = Math.pow(c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2], 3), m = Math.pow(c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2], 3), s = Math.pow(c[0] - 0.0894841775 * c[1] - 1.291485548 * c[2], 3);
    return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(function (x) {
      x = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; return ('0' + Math.round(255 * Math.min(1, Math.max(0, x))).toString(16)).slice(-2);
    }).join('');
  }
  var mix = function (a, b, k) { return a.map(function (x, i) { return x + (b[i] - x) * k; }); }, W = [0.985, 0.004, 0.004], P = [0.24, 0.06, -0.08];
  // when the sun comes up and goes down: by the season, for the middle of the inhabited north (or south: told by which half of the year has summer time). A few minutes off, never an hour of the wrong colour in the middle of the day
  function sun(d, south) { var n = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, half = 6.1 + 2.05 * Math.cos(((n - 172) / 365.25) * 2 * Math.PI) * (south ? -1 : 1); return [12.5 - half, 12.5 + half]; }
  function sky(h, r, s) { // h: 0..24
    var light = h >= r - 0.6 && h < s, list = (light ? DAY : NIGHT).map(function (k) { return { t: (k[0] === 'r' ? r : s) + k[1], k: k }; }); if (!light) { if (h < 12) h += 24; list.forEach(function (x) { if (x.k[0] === 'r') x.t += 24; }); }
    var i = 0; while (i < list.length - 2 && h > list[i + 1].t) i++; var a = list[i], b = list[i + 1], q = Math.min(1, Math.max(0, (h - a.t) / (b.t - a.t || 1)));
    return { light: light, c: mix(lab(a.k), lab(b.k), q) };
  }
  function tokens(x) {
    var c = x.c, L = x.light, ink = L ? mix([0.27, c[1] * 1.1, c[2] * 1.1], P, 0.35) : mix(W, c, 0.05), n = Math.max(0.1, Math.hypot(c[1], c[2])) / Math.hypot(c[1], c[2]), a = c[1] * n, b = c[2] * n, deep = [c[0] - (L ? 0.1 : c[0] * 0.2), c[1] * (L ? 1.15 : 0.92), c[2] * (L ? 1.15 : 0.92)];
    return {
      '--onyx-0': hex(c), '--onyx-1': hex(L ? mix(c, W, 0.5) : deep), '--onyx-2': hex(L ? mix(c, W, 0.32) : mix(c, deep, 0.45)), '--onyx-3': hex(L ? mix(c, W, 0.62) : mix(c, W, 0.085)), '--onyx-4': hex(L ? mix(c, W, 0.86) : mix(c, W, 0.14)),
      '--ivory': hex(ink), '--ivory-2': hex(mix(ink, c, L ? 0.1 : 0.12)), '--stone': hex(mix(ink, c, L ? 0.17 : 0.19)), '--smoke': hex(mix(ink, c, 0.45)), '--line-field': hex(mix(ink, c, L ? 0.36 : 0.42)),
      '--champagne': L ? '#7d2c05' : '#ffc27d', '--champagne-ink': L ? '#fff4ea' : '#2c0f1a', '--lamp': L ? '#ff9a4d' : '#ffb35c', '--lamp-2': L ? '#ffb27a' : '#ffc787', '--lamp-ink': '#2c0f1a',
      '--off': hex(L ? [0.3, c[1] * 1.1, c[2] * 1.1] : [0.17, c[1] * 0.6, c[2] * 0.6]), '--off-ink': hex(L ? mix(W, c, 0.2) : mix(ink, c, 0.12)), '--print': hex(L ? [0.31, a * 1, b * 1] : c),
      '--champagne-tint': hex(L ? mix(c, W, 0.75) : mix(c, W, 0.14)), '--rouge-text': L ? '#8f0d22' : '#ffb1a6', '--shade': hex([L ? 0.34 : 0.12, c[1] * 0.7, c[2] * 0.7])
    };
  }
  var south = (function () { var y = new Date().getFullYear(), a = -new Date(y, 0, 1).getTimezoneOffset(), b = -new Date(y, 6, 1).getTimezoneOffset(); return a > b; })();
  function at(ms, tz) { var d = new Date(ms + tz * 6e4), w = window.__hour, h = tz === mine() && w != null ? +w : d.getUTCHours() + d.getUTCMinutes() / 60, u = sun(d, south); return { h: h, x: sky(h, u[0], u[1]) }; }
  var mine = function () { return -new Date().getTimezoneOffset(); }, memo = {};
  function of(tz) { var n = Math.floor(Date.now() / 3e5), k = tz + '|' + n + '|' + (window.__hour || ''); if (memo[k]) return memo[k]; var a = at(Date.now(), tz); return (memo[k] = { light: a.x.light, vars: tokens(a.x), hour: a.h }); }
  function put(el, o) { for (var k in o.vars) el.style.setProperty(k, o.vars[k]); el.style.colorScheme = o.light ? 'light' : 'dark'; el.setAttribute('data-sky', o.light ? 'light' : 'dark'); }
  function paint() { var o = of(mine()), m = document.querySelector('meta[name="theme-color"]'); put(document.documentElement, o); if (m) m.content = o.vars['--onyx-0']; }
  window.Hour = { of: of, put: put, mine: mine, paint: paint, clock: function (tz) { var d = new Date(Date.now() + tz * 6e4); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }, _sky: function (h) { var u = sun(new Date(), south); return tokens(sky(h, u[0], u[1])); } };
  paint(); setInterval(paint, 3e5); document.addEventListener('visibilitychange', function () { if (!document.hidden) paint(); });
})();
