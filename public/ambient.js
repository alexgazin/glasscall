/* Glass — ambient.js
   «Свет сквозь рифлёное стекло»: a lamp-lit room seen through a pane of reeded glass.

   One WebGL1 program, one full-screen triangle, no textures, no framebuffers, no loops in the shader.
   - Backing store: about 320 000 samples whatever the screen (0.5–0.75 of the CSS size; the browser's
     upscale is the blur). `quality: 'eco'` halves it again and drops to 20 fps.
   - 30 fps at most; 60 only for the ~0.7 s while the pane glides between two scenes.
   - Time is a closed loop of 240 s: every orbit is a whole number of turns per loop, so nothing ever jumps,
     and a pause resumes from the frame it stopped on.
   - The loop does not exist while: the tab is hidden, the canvas is off screen, a call with live video is
     running (hold('call') also frees the GL context), the person prefers reduced motion (one still frame per
     scene), the person pressed pause, or nobody touched anything for 75 s (it eases to rest and wakes on input).
   - No WebGL, a failed compile or a lost context: the host gets the class `no-gl` and CSS shows a baked still.

   Usage (ES module, CSP script-src 'self'):
     import { createAmbient } from '/ambient.js';
     const amb = createAmbient(document.getElementById('ambient'));
     amb.scene({ pane: [.54, 0, 1, 1], focus: [.8, .4], calm: [0, 0, 0, 0], gain: 1, flute: 26, scale: 1 });
     amb.hold('call');     // first remote track arrived: stop, hide, free the context
     amb.release('call');  // back on a screen without live video
     amb.pause(); amb.resume();   // the visible «Движение света» switch
     amb.destroy();
*/

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;      // backing-store size, px
uniform float uPh;      // loop phase 0..1 (one loop = 240 s)
uniform vec4 uPane;     // the pane: x0, y0, x1, y1 in uv, y down
uniform vec2 uFocus;    // where the lamps hang, uv
uniform vec4 uCalm;     // a quiet ellipse for text: x, y, rx, ry (uv); rx 0 = none
uniform float uFlutes;  // flutes across the full width
uniform float uGain;    // 0..1 master level
uniform float uScale;   // size of the lamp group (1 on a laptop, about .5 on a phone)
const vec3 GROUND = vec3(0.0471, 0.0353, 0.0235);   // --onyx-0 #0c0906
const float TAU = 6.2831853;

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 lamp(vec2 q, vec2 c, vec2 r, vec3 k){ vec2 d = (q - c) / r; return k * exp(-dot(d, d)); }

// What stands behind the glass: a low amber haze, one champagne lamp, three smaller ones.
// Every orbit is a whole number of turns per loop (3..7 turns = 34..80 s); five times per loop somebody walks past.
vec3 behind(vec2 q, float asp){
  float a = TAU * uPh;
  vec2 F = vec2(uFocus.x * asp, uFocus.y);
  float w = vnoise(q * 1.7 + .8 * vec2(cos(a), sin(a)));
  q += (w - .5) * .10;
  q = F + (q - F) / uScale;
  vec3 c = lamp(q, F + vec2(.03 * sin(a * 5.), .10 + .03 * cos(a * 4.)), vec2(.42, .48), vec3(.80, .40, .13) * .25);
  c += lamp(q, F + vec2(.05 * sin(a * 7. + 1.3), -.02 + .04 * cos(a * 5. + 2.1)), vec2(.10, .145), vec3(1., .82, .56) * 1.12);
  c += lamp(q, F + vec2(-.23 + .04 * cos(a * 3.), .15 + .03 * sin(a * 5. + .7)), vec2(.05, .075), vec3(1., .74, .42) * .95);
  c += lamp(q, F + vec2(.20 + .03 * sin(a * 3. + 2.), .31 + .03 * cos(a * 4.)), vec2(.07, .10), vec3(.95, .52, .20) * .70);
  c += lamp(q, F + vec2(-.07 + .05 * cos(a * 4. + 3.), .47 + .02 * sin(a * 3.)), vec2(.035, .05), vec3(.90, .40, .14) * .60);
  float px = fract(uPh * 5.) * (asp + 1.4) - .7;
  float sh = (q.x - px) / .085;
  c *= 1. - .6 * exp(-sh * sh) * smoothstep(.02, .3, q.y);
  return c;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
  float asp = uRes.x / uRes.y;
  vec2 inP = step(uPane.xy, uv) * step(uv, uPane.zw);
  vec3 col = vec3(0.);
  if (inP.x * inP.y > .5) {
    // one flute = one cylinder lens: it shows a flipped, 1.6x wider slice of the room
    float xf = uv.x * uFlutes; float fi = floor(xf) + .5; float f = fract(xf) - .5;
    float bend = f * (1. + 2.4 * f * f);
    col.r = behind(vec2((fi - bend * 1.74) / uFlutes * asp, uv.y), asp).r;   // three samples a little apart: the spectral split at the seams
    col.g = behind(vec2((fi - bend * 1.60) / uFlutes * asp, uv.y), asp).g;
    col.b = behind(vec2((fi - bend * 1.46) / uFlutes * asp, uv.y), asp).b;
    float lum = dot(col, vec3(.3, .55, .15));
    float body = .88 + .12 * cos(f * TAU);                                   // the round body of a flute
    float groove = 1. - .34 * smoothstep(.42, .5, abs(f));                   // the seam between two flutes
    float glint = smoothstep(.41, .47, f) * (1. - smoothstep(.47, .5, f));   // light caught on one shoulder
    col = col * body * groove + glint * lum * vec3(1., .9, .74) * .5 + glint * .006;
    // the pane's own cut edge catches the light (only where the edge is inside the screen)
    float ex = min(abs(uv.x - uPane.x) + step(uPane.x, .001), abs(uv.x - uPane.z) + step(.999, uPane.z)) * uRes.x;
    float ey = min(abs(uv.y - uPane.y) + step(uPane.y, .001), abs(uv.y - uPane.w) + step(.999, uPane.w)) * uRes.y;
    col += (1. - smoothstep(0., 1.6, min(ex, ey))) * (.05 + lum * .9) * vec3(1., .88, .68);
  } else {
    // the wall: only a breath of spilled light; no lamps are evaluated here
    vec2 dd = max(max(uPane.xy - uv, uv - uPane.zw), 0.); dd.x *= asp;
    vec2 ds = (vec2(clamp(uv.x, uPane.x, uPane.z), clamp(uv.y, uPane.y, uPane.w)) - uFocus) * vec2(asp, 1.) / vec2(.5, .6);
    col = exp(-length(dd) * 9.) * .075 * exp(-dot(ds, ds)) * vec3(.95, .42, .14);
  }
  // the place under the words stays quiet, at every phase
  vec2 dc = (uv - uCalm.xy) / max(uCalm.zw, vec2(.0001));
  col *= 1. - .9 * exp(-dot(dc, dc) * 1.1) * step(.0001, uCalm.z);
  col *= uGain;
  col = 1. - exp(-col * 1.6);                                                // filmic shoulder: nothing clips to white
  vec3 o = GROUND + col * (1. - GROUND);
  o += (hash(gl_FragCoord.xy + 17.) - .5) * (.022 + .07 * dot(col, vec3(.33)));   // static film grain
  o += (hash(gl_FragCoord.xy * 1.7 + 3.) - .5) / 255.;                             // dither: dark ramps never band
  gl_FragColor = vec4(o, 1.);
}`;

const PERIOD = 240;            // seconds per loop
const DEFAULTS = { maxSamples: 320000, fps: 30, restAfter: 75000, quality: 'auto' };
const KEYS = ['pane', 'focus', 'calm'];

export function createAmbient(host, options) {
  const opt = Object.assign({}, DEFAULTS, options || {});
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const holds = new Set();                 // reasons the loop must not exist: 'user', 'call', 'hidden', 'offscreen', 'rest'
  let canvas = null, gl = null, prog = null, buf = null, U = {};
  let raf = 0, running = false, last = 0, settleUntil = 0, destroyed = false;
  let T = (Date.now() / 1000) % PERIOD;    // loop clock, seconds; advances only while drawing
  let speed = 1, speedTo = 1;              // eases to 0 when the light comes to rest
  let restTimer = 0, frames = 0, drawMs = 0;
  let cur = { pane: [0.54, 0, 1, 1], focus: [0.8, 0.4], calm: [0, 0, 0, 0], gain: 0, flute: 26, scale: 1 };
  let tgt = JSON.parse(JSON.stringify(cur));

  /* ── GL ── */
  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function onLost(e) { e.preventDefault(); gl = null; stopLoop(); host.classList.add('no-gl'); }
  function onRestored() { initGL(); sync(); }
  function initGL() {
    if (destroyed) return false;
    try {
      if (!canvas) {
        canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
        canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onRestored);
        host.appendChild(canvas);
      }
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('no webgl');
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(prog);
      buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      U = {}; ['uRes', 'uPh', 'uPane', 'uFocus', 'uCalm', 'uFlutes', 'uGain', 'uScale'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
      host.classList.remove('no-gl'); host.classList.add('gl');
      return true;
    } catch (err) { gl = null; host.classList.remove('gl'); host.classList.add('no-gl'); return false; }
  }
  /* free the context for the length of a call: a fresh canvas is cheaper and more reliable than restoreContext() */
  function freeGL() {
    stopLoop();
    if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); try { gl.deleteProgram(prog); gl.deleteBuffer(buf); } catch (e) {} if (ext) ext.loseContext(); }
    if (canvas) { canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored); canvas.remove(); }
    canvas = null; gl = null; prog = null; buf = null;
  }

  /* ── drawing ── */
  function eco() { return opt.quality === 'eco' || (opt.quality === 'auto' && navigator.connection && navigator.connection.saveData === true); }
  function resize() {
    const w = host.clientWidth || window.innerWidth, h = host.clientHeight || window.innerHeight;
    let k = Math.max(0.5, Math.min(0.75, Math.sqrt(opt.maxSamples / (w * h))));
    if (eco()) k = Math.min(k, 0.5);
    const bw = Math.max(2, Math.round(w * k)), bh = Math.max(2, Math.round(h * k));
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; gl.viewport(0, 0, bw, bh); }
    return k;
  }
  function draw() {
    if (!gl) return;
    const k = resize(), t0 = performance.now();
    const flutePx = Math.max(4, Math.round(cur.flute * k));        // a whole number of samples per flute: no moiré between flutes
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uPh, T / PERIOD);
    gl.uniform4f(U.uPane, cur.pane[0], cur.pane[1], cur.pane[2], cur.pane[3]);
    gl.uniform2f(U.uFocus, cur.focus[0], cur.focus[1]);
    gl.uniform4f(U.uCalm, cur.calm[0], cur.calm[1], cur.calm[2], cur.calm[3]);
    gl.uniform1f(U.uFlutes, canvas.width / flutePx);
    gl.uniform1f(U.uGain, cur.gain);
    gl.uniform1f(U.uScale, cur.scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frames++; drawMs += performance.now() - t0;
  }
  function snap() { KEYS.forEach((k) => { cur[k] = tgt[k].slice(); }); cur.gain = tgt.gain; cur.flute = tgt.flute; cur.scale = tgt.scale; }
  function approach(dt) {            // critically damped glide of the pane and lamps towards the scene's target
    const k = 1 - Math.exp(-dt * 4.2); let moving = false;
    KEYS.forEach((key) => { for (let i = 0; i < cur[key].length; i++) { const d = tgt[key][i] - cur[key][i]; if (Math.abs(d) > 0.0005) { cur[key][i] += d * k; moving = true; } else cur[key][i] = tgt[key][i]; } });
    const dg = tgt.gain - cur.gain;
    if (Math.abs(dg) > 0.002) { cur.gain += dg * (1 - Math.exp(-dt * 3)); moving = true; } else cur.gain = tgt.gain;
    cur.flute = tgt.flute; cur.scale = tgt.scale;
    return moving;
  }
  function tick(ts) {
    raf = requestAnimationFrame(tick);
    const gap = ts < settleUntil ? 0 : 1000 / (eco() ? 20 : opt.fps) - 1;
    if (ts - last < gap) return;
    const dt = Math.min(0.1, (ts - last) / 1000 || 0.016); last = ts;
    const moving = approach(dt);
    if (moving) settleUntil = ts + 120;
    speed += (speedTo - speed) * (1 - Math.exp(-dt * (speedTo > speed ? 3 : 1.4)));     // the light slows to rest, it never freezes mid-move
    if (Math.abs(speedTo - speed) < 0.004) speed = speedTo;
    T = (T + dt * speed) % PERIOD;
    draw();
    if (!moving && speed === 0) { holds.add('rest'); stopLoop(); return; }                 // came to rest
    if (!moving && !wanted()) stopLoop();                                                  // a fade finished: rest on the last frame
  }
  function startLoop() { if (!gl || running) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
  function stopLoop() { running = false; cancelAnimationFrame(raf); }
  function wanted() { return !!gl && !reduce.matches && tgt.gain > 0 && holds.size === 0; }
  function sync() {
    if (destroyed) return;
    if (holds.has('call')) { freeGL(); host.hidden = true; return; }
    host.hidden = false;
    if (!gl && !host.classList.contains('no-gl')) initGL();
    if (!gl) return;
    if (wanted()) { armRest(); startLoop(); }
    else if (!holds.has('hidden') && !holds.has('offscreen') && tgt.gain !== cur.gain && !reduce.matches) startLoop();   // let a fade finish
    else { stopLoop(); if (!holds.has('hidden')) { snap(); draw(); } }                    // one still frame
  }

  /* ── rest: nothing that moves for more than a minute beside content should move forever (WCAG 2.2.2) ── */
  function armRest() {
    clearTimeout(restTimer); if (!opt.restAfter) return;
    restTimer = setTimeout(() => { speedTo = 0; }, opt.restAfter);
  }
  function onInput() {
    if (destroyed) return;
    speedTo = 1;
    if (holds.delete('rest')) sync(); else if (running) armRest();
  }
  const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
  INPUTS.forEach((ev) => window.addEventListener(ev, onInput, { passive: true }));

  function onVis() { if (document.hidden) holds.add('hidden'); else holds.delete('hidden'); sync(); }
  document.addEventListener('visibilitychange', onVis);
  const onReduce = () => sync();
  if (reduce.addEventListener) reduce.addEventListener('change', onReduce);
  const onResize = () => { if (gl && !running && !holds.has('hidden')) draw(); };
  window.addEventListener('resize', onResize);
  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((es) => { const on = es[es.length - 1].isIntersecting; if (on) holds.delete('offscreen'); else holds.add('offscreen'); sync(); });
    io.observe(host);
  }

  if (document.hidden) holds.add('hidden');
  initGL();

  return {
    ok: () => !!gl,
    /* scene({ pane:[x0,y0,x1,y1], focus:[x,y], calm:[x,y,rx,ry], gain, flute, scale }, instant) */
    scene(s, instant) {
      Object.keys(s).forEach((k) => { tgt[k] = Array.isArray(s[k]) ? s[k].slice() : s[k]; });
      if (instant || reduce.matches) snap();
      settleUntil = performance.now() + 1400;
      sync();
      if (gl && !running && !holds.has('hidden')) draw();
    },
    hold(reason) { holds.add(reason || 'user'); sync(); },
    release(reason) { holds.delete(reason || 'user'); if (!reason || reason === 'user') speedTo = 1; sync(); },
    pause() { holds.add('user'); sync(); },
    resume() { holds.delete('user'); holds.delete('rest'); speedTo = 1; sync(); },
    paused: () => holds.has('user'),
    resting: () => holds.has('rest'),
    running: () => running,
    setQuality(q) { opt.quality = q; if (gl && !running) draw(); },
    /* one exact frame, for posters and tests: phase 0..1 */
    still(phase) { stopLoop(); if (!gl) initGL(); if (!gl) return; T = ((phase % 1) + 1) % 1 * PERIOD; snap(); draw(); },
    phase: () => T / PERIOD,
    canvas: () => canvas,
    stats: () => ({ w: canvas ? canvas.width : 0, h: canvas ? canvas.height : 0, frames, avgDrawMs: frames ? drawMs / frames : 0, running, holds: Array.from(holds), speed, gl: !!gl }),
    destroy() {
      destroyed = true; clearTimeout(restTimer); freeGL();
      INPUTS.forEach((ev) => window.removeEventListener(ev, onInput));
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', onResize);
      if (reduce.removeEventListener) reduce.removeEventListener('change', onReduce);
      if (io) io.disconnect();
      host.classList.remove('gl', 'no-gl');
    }
  };
}
