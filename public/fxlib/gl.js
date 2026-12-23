// WebGL2 helper for the face effects: (1) mesh warp of the camera frame, (2) optional skin/stylise post pass, (3) whole-frame comic pass.
// The canvas is later copied into the 2D pipeline canvas with drawImage (GPU -> GPU copy).
const VS_MESH = `#version 300 es
in vec2 a_pos; in vec2 a_uv; uniform vec2 u_res; out vec2 v_uv;
void main(){ v_uv = a_uv; gl_Position = vec4(a_pos.x / u_res.x * 2. - 1., 1. - a_pos.y / u_res.y * 2., 0., 1.); }`;
const FS_MESH = `#version 300 es
precision highp float; in vec2 v_uv; uniform sampler2D u_tex; out vec4 o;
void main(){ o = vec4(texture(u_tex, v_uv).rgb, 1.); }`;
const VS_FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// Post pass: restyle the skin inside a mask (flat colour / cartoon shading / stone / smoothing) and draw ink outlines around the head.
const FS_SKIN = `#version 300 es
precision highp float; uniform sampler2D u_a; uniform sampler2D u_m; uniform vec2 u_res; uniform vec3 u_col; uniform vec4 u_head; uniform vec4 u_p; uniform vec4 u_q; uniform vec3 u_ref; uniform vec4 u_box; uniform float u_time; out vec4 o;
// u_p: x=flat colour mix, y=shade strength, z=posterize levels, w=smoothing radius px   u_q: x=ink strength, y=ink width px, z=desaturate, w=grain
vec3 A(vec2 t){ return texture(u_a, vec2(t.x, 1. - t.y)).rgb; }
float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 px = gl_FragCoord.xy; vec2 t = vec2(px.x, u_res.y - px.y) / u_res; vec2 ipx = 1. / u_res;
  vec3 c = A(t); float m = texture(u_m, t).a; vec3 outc = c;
  if (u_ref.z > 0.) { // neck/ears: whatever inside the box has the same chroma as the reference skin pixel joins the mask
    vec2 pp = t * u_res; vec2 bx = smoothstep(u_box.xy - 6., u_box.xy + 6., pp) * (1. - smoothstep(u_box.zw - 6., u_box.zw + 6., pp));
    vec3 rf = A(u_ref.xy / u_res); vec2 cc = c.rg / (c.r + c.g + c.b + .01), cr = rf.rg / (rf.r + rf.g + rf.b + .01);
    float sim = 1. - smoothstep(u_ref.z * .5, u_ref.z, length(cc - cr)); float lm = smoothstep(.12, .25, L(c)); m = max(m, sim * bx.x * bx.y * lm);
  }
  if (m > .003) {
    vec3 cs = c; float sr = u_p.w;
    if (sr > .5) { vec3 s = c; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s += A(t + vec2(cos(a), sin(a)) * sr * ipx); } cs = s / 9.; }
    float big = max(u_head.z * .12, 4.); float lb = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; lb += L(A(t + vec2(cos(a), sin(a)) * big * ipx)); } lb /= 8.;
    float lum = L(cs); float d = clamp((lum - lb) * 3.2, -1., 1.);
    float sh = 1. + u_p.y * d; if (u_p.z > .5) sh = floor(sh * u_p.z + .5) / u_p.z;
    vec3 base = mix(cs, vec3(lum), u_q.z);
    vec3 st = mix(base, u_col * sh, u_p.x);
    st += (hash(floor(px / 1.5) + floor(u_time * 24.)) - .5) * u_q.w;
    outc = mix(c, st, m);
  }
  if (u_q.x > .001 && m > .55) {
    float w = u_q.y; float g0 = L(A(t + vec2(-w, -w) * ipx)), g1 = L(A(t + vec2(0., -w) * ipx)), g2 = L(A(t + vec2(w, -w) * ipx)), g3 = L(A(t + vec2(-w, 0.) * ipx)), g5 = L(A(t + vec2(w, 0.) * ipx)), g6 = L(A(t + vec2(-w, w) * ipx)), g7 = L(A(t + vec2(0., w) * ipx)), g8 = L(A(t + vec2(w, w) * ipx));
    float gx = (g2 + 2. * g5 + g8) - (g0 + 2. * g3 + g6), gy = (g6 + 2. * g7 + g8) - (g0 + 2. * g1 + g2); float e = length(vec2(gx, gy));
    vec2 hv = (t * u_res - u_head.xy) / u_head.zw; float reg = 1. - smoothstep(.85, 1., length(hv));
    float inner = smoothstep(.6, .95, m); outc = mix(outc, vec3(.06, .04, .03), smoothstep(u_head.w * 0. + .85, 1.7, e) * reg * inner * u_q.x);
  }
  o = vec4(outc, 1.);
}`;

// Whole-frame comic-book look: edge-aware smoothing, colour bands, halftone shadows, ink lines.
const FS_COMIC = `#version 300 es
precision highp float; uniform sampler2D u_a; uniform vec2 u_res; uniform float u_k; out vec4 o;
vec3 A(vec2 t){ return texture(u_a, t).rgb; }
float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1e-10; return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c){ vec4 K = vec4(1., 2./3., 1./3., 3.); vec3 p = abs(fract(c.xxx + K.xyz) * 6. - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0., 1.), c.y); }
void main(){
  vec2 px = gl_FragCoord.xy; vec2 t = vec2(px.x, u_res.y - px.y) / u_res; vec2 ip = 1. / u_res * u_k;
  vec3 c0 = A(t); float l0 = L(c0);
  // bilateral-ish smoothing: neighbours count only if their luminance is close
  vec3 acc = c0; float ws = 1.;
  for (int i = 0; i < 12; i++) { float a = float(i) * .5236 + float(i / 6) * .26; float r = (i < 6 ? 2.2 : 4.2); vec3 s = A(t + vec2(cos(a), sin(a)) * r * ip); float w = exp(-abs(L(s) - l0) * 14.); acc += s * w; ws += w; }
  vec3 c = acc / ws;
  vec3 h = rgb2hsv(c); float v = h.z; float lv = 5.; float vq = floor(v * lv + .5) / lv; h.z = mix(v, vq, .85); h.y = clamp(h.y * 1.35 + .05, 0., 1.); h.z = clamp(h.z * 1.05, 0., 1.); vec3 col = hsv2rgb(h);
  // halftone dots in the shadows
  float dark = 1. - smoothstep(.12, .46, v); vec2 g = (px * .70710678) * mat2(1., -1., 1., 1.) / (3.4 * u_k); vec2 f = fract(g) - .5; float dotr = length(f); float dots = smoothstep(.34 * dark + .02, .30 * dark, dotr) * step(.02, dark); col = mix(col, col * .35, dots * .55);
  // ink
  float w = 1.1 * u_k; float g0 = L(A(t + vec2(-w, -w) / u_res)), g1 = L(A(t + vec2(0., -w) / u_res)), g2 = L(A(t + vec2(w, -w) / u_res)), g3 = L(A(t + vec2(-w, 0.) / u_res)), g5 = L(A(t + vec2(w, 0.) / u_res)), g6 = L(A(t + vec2(-w, w) / u_res)), g7 = L(A(t + vec2(0., w) / u_res)), g8 = L(A(t + vec2(w, w) / u_res));
  float gx = (g2 + 2. * g5 + g8) - (g0 + 2. * g3 + g6), gy = (g6 + 2. * g7 + g8) - (g0 + 2. * g1 + g2); float e = length(vec2(gx, gy));
  col = mix(col, vec3(.05, .04, .08), smoothstep(.42, .9, e));
  o = vec4(col, 1.);
}`;

function compile(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export function createGL() {
  const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 16;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const R = { canvas, gl, lost: false, w: 0, h: 0 };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); R.lost = true; });
  const mesh = compile(gl, VS_MESH, FS_MESH), skin = compile(gl, VS_FULL, FS_SKIN), comic = compile(gl, VS_FULL, FS_COMIC);
  const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tSrc = tex(), tMask = tex(), tMid = tex(); const fbo = gl.createFramebuffer();
  const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ubo = gl.createBuffer(), ibo = gl.createBuffer(); let idxKey = '', idxN = 0;
  const emptyVao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); const aPos = gl.getAttribLocation(mesh.p, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, ubo); const aUv = gl.getAttribLocation(mesh.p, 'a_uv'); gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  let midW = 0, midH = 0;
  R.size = (w, h) => { if (R.w === w && R.h === h) return; R.w = canvas.width = w; R.h = canvas.height = h; };
  R.upload = (src) => { gl.bindTexture(gl.TEXTURE_2D, tSrc); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };
  R.uploadMask = (c) => { gl.bindTexture(gl.TEXTURE_2D, tMask); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); };
  const ensureMid = () => { if (midW === R.w && midH === R.h) return; midW = R.w; midH = R.h; gl.bindTexture(gl.TEXTURE_2D, tMid); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, midW, midH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tMid, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
  R.src = tSrc; R.midTex = tMid; R.mid = () => { ensureMid(); return fbo; }; // (for the moulded faces, mold.js)
  // pass 1: base quad + warped patch  (mesh = {pos, uv, nx, ny}); target: fbo (toFbo) or canvas
  R.warp = (mesh_, toFbo, srcTex = tSrc) => {
    const w = R.w, h = R.h; if (toFbo) { ensureMid(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h); gl.useProgram(mesh.p); gl.uniform2f(mesh.u.u_res, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(mesh.u.u_tex, 0);
    gl.bindVertexArray(vao);
    const quadP = new Float32Array([0, 0, w, 0, 0, h, w, h]), quadU = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, quadP, gl.STREAM_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, ubo); gl.bufferData(gl.ARRAY_BUFFER, quadU, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (mesh_) {
      const { nx, ny } = mesh_; const key = nx + 'x' + ny;
      if (key !== idxKey) { idxKey = key; const ix = new Uint16Array(nx * ny * 6); let k = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; ix[k++] = a; ix[k++] = b; ix[k++] = c; ix[k++] = b; ix[k++] = d; ix[k++] = c; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); idxN = ix.length; }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, mesh_.pos, gl.STREAM_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, ubo); gl.bufferData(gl.ARRAY_BUFFER, mesh_.uv, gl.STREAM_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.drawElements(gl.TRIANGLES, idxN, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  };
  // pass 2: skin restyle + ink (reads the fbo texture)
  R.skin = (o) => {
    // everything outside the head box is a plain copy of the warped frame; the (expensive) skin shader runs only inside the box
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, R.w, R.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sc = o.scissor; if (sc) { gl.enable(gl.SCISSOR_TEST); const x0 = Math.max(0, Math.floor(sc[0])), y0 = Math.max(0, Math.floor(sc[1])), x1 = Math.min(R.w, Math.ceil(sc[2])), y1 = Math.min(R.h, Math.ceil(sc[3])); gl.scissor(x0, R.h - y1, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); }
    gl.viewport(0, 0, R.w, R.h); gl.useProgram(skin.p); gl.bindVertexArray(emptyVao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tMid); gl.uniform1i(skin.u.u_a, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tMask); gl.uniform1i(skin.u.u_m, 1);
    gl.uniform2f(skin.u.u_res, R.w, R.h); gl.uniform3fv(skin.u.u_col, o.col || [0, 0, 0]); gl.uniform4fv(skin.u.u_head, o.head || [0, 0, 1, 1]);
    gl.uniform4f(skin.u.u_p, o.mix ?? 0, o.shade ?? 0, o.levels ?? 0, o.smooth ?? 0); gl.uniform4f(skin.u.u_q, o.ink ?? 0, o.inkw ?? 1.5, o.gray ?? 0, o.grain ?? 0); gl.uniform1f(skin.u.u_time, o.time || 0); gl.uniform3fv(skin.u.u_ref, o.ref || [0, 0, 0]); gl.uniform4fv(skin.u.u_box, o.box || [0, 0, 0, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0); gl.disable(gl.SCISSOR_TEST);
  };
  // whole-frame comic pass directly from the camera frame
  R.comic = (k) => {
    ensureMid(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, R.w, R.h); gl.useProgram(comic.p); gl.bindVertexArray(emptyVao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tSrc); gl.uniform1i(comic.u.u_a, 0); gl.uniform2f(comic.u.u_res, R.w, R.h); gl.uniform1f(comic.u.u_k, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  R.dispose = () => { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} };
  return R;
}
