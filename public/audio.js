// What stands between the microphone and the others, when it is needed: neural noise suppression (RNNoise, runs locally in an AudioWorklet: keyboard, fans, street noise go away, the voice stays) and the echo guard (echo-worklet.js: what the loudspeakers of this device give back into its microphone).
let actx = null, rnP = null, egP = null, tries = 0;
export const context = () => actx; // the app wakes it after an interruption (iOS: a phone call, Siri, the screen locked)
const base = () => { if (!actx || actx.state === 'closed') { actx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); rnP = egP = null; } return actx; };
function rnnoise(ctx) {
  if (!rnP) { const p = rnP = (async () => {
    const mod = await import('/vendor/denoise/index.js' + (tries ? '?r=' + tries : ''));
    await ctx.audioWorklet.addModule('/vendor/denoise/workletProcessor.js');
    const wasmBinary = await mod.loadRnnoise({ url: '/vendor/denoise/rnnoise.wasm', simdUrl: '/vendor/denoise/rnnoise_simd.wasm' });
    return { mod, wasmBinary };
  })(); p.catch(() => { tries++; if (rnP === p) rnP = null; }); } // (the files did not come: the next time the switch is pressed they are asked for again)
  return rnP;
}
function guardFile(ctx) { if (!egP) { const p = egP = ctx.audioWorklet.addModule('/echo-worklet.js?v=1'); p.catch(() => { if (egP === p) egP = null; }); } return egP; }
const awake = async (ctx) => { if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]); }; // (an iPhone may wait for a tap: until it runs the app sends the microphone itself)
// Everything the others say here, as one sound for the guard: which tracks are heard right now is told by the app every second
let bus = null; const heard = new Map();
export function far(tracks) {
  if (!bus || bus.context !== actx) return; for (const [tr, n] of heard) if (!tracks.includes(tr) || tr.readyState === 'ended') { try { n.disconnect(); } catch {} heard.delete(tr); }
  for (const tr of tracks) if (tr.readyState === 'live' && !heard.has(tr)) { try { const n = actx.createMediaStreamSource(new MediaStream([tr])); n.connect(bus); heard.set(tr, n); } catch {} }
}
function guardNode(ctx, known, cut, tell) {
  if (!bus || bus.context !== ctx) { for (const n of heard.values()) { try { n.disconnect(); } catch {} } heard.clear(); bus = ctx.createGain(); bus.channelCount = 1; bus.channelCountMode = 'explicit'; }
  const n = new AudioWorkletNode(ctx, 'echo-guard', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { cut, lag: known?.raw, c: known?.c } }); n.port.onmessage = (e) => tell(e.data); bus.connect(n, 0, 1);
  return { n, off() { try { n.port.postMessage('stop'); bus.disconnect(n, 0, 1); n.disconnect(); } catch {} } };
}
const mono = (ctx, tr) => { const src = ctx.createMediaStreamSource(new MediaStream([tr])), one = ctx.createGain(); one.channelCount = 1; one.channelCountMode = 'explicit'; src.connect(one); return { src, one }; };
// Only listens: does the microphone give back what the others say? Nothing of it is on the way of the voice
export async function watch(rawTrack, known, tell) {
  const ctx = base(); await guardFile(ctx); await awake(ctx); const g = guardNode(ctx, known, false, tell), { src, one } = mono(ctx, rawTrack), nil = ctx.createGain(); nil.gain.value = 0; one.connect(g.n, 0, 0); g.n.connect(nil); nil.connect(ctx.destination);
  return () => { try { src.disconnect(); one.disconnect(); nil.disconnect(); } catch {} g.off(); };
}
// The way of the voice: microphone -> (noise filter) -> (echo guard) -> out
export async function pipe(rawTrack, { noise, echo, tell }) {
  const ctx = base(), rn = noise ? await rnnoise(ctx) : null; if (echo) await guardFile(ctx); await awake(ctx);
  const { src, one } = mono(ctx, rawTrack), dst = ctx.createMediaStreamDestination(); let node = null, g = null, last = one;
  if (rn) { node = new rn.mod.RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary: rn.wasmBinary }); node.channelCount = 1; node.channelCountMode = 'explicit'; last.connect(node); last = node; } // (a browser hands every microphone over with two sides; the filter cleans one, and the empty other one made the voice half as loud over there: 6 dB)
  if (echo) { g = guardNode(ctx, echo, true, tell); last.connect(g.n, 0, 0); last = g.n; }
  last.connect(dst); const track = dst.stream.getAudioTracks()[0];
  return { track, stop() { try { src.disconnect(); one.disconnect(); node?.disconnect(); node?.destroy?.(); } catch {} g?.off(); track.stop(); } };
}
