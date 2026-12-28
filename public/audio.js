// Neural noise suppression (RNNoise, runs locally in an AudioWorklet). Keyboard, fans, street noise go away; voice stays.
let ctxP = null, wasmP = null, actx = null;
export const context = () => actx; // the app wakes it after an interruption (iOS: a phone call, Siri, the screen locked)
let tries = 0;
async function setup() {
  if (!ctxP) { const p = ctxP = (async () => {
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    actx = ctx;
    const mod = await import('/vendor/denoise/index.js' + (tries ? '?r=' + tries : ''));
    await ctx.audioWorklet.addModule('/vendor/denoise/workletProcessor.js');
    const wasmBinary = await mod.loadRnnoise({ url: '/vendor/denoise/rnnoise.wasm', simdUrl: '/vendor/denoise/rnnoise_simd.wasm' });
    return { ctx, mod, wasmBinary };
  })(); p.catch(() => { tries++; if (ctxP === p) { ctxP = null; try { actx?.close(); } catch {} actx = null; } }); } // (the files did not come: the next time the switch is pressed they are asked for again)
  return ctxP;
}
export async function denoise(rawTrack) {
  const { ctx, mod, wasmBinary } = await setup(); if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]); // (an iPhone may wait for a tap: until it runs the app sends the microphone itself)
  const node = new mod.RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary }); node.channelCount = 1; node.channelCountMode = 'explicit'; // (a browser hands every microphone over with two sides; the filter cleans one, and the empty other one made the voice half as loud over there: 6 dB)
  const src = ctx.createMediaStreamSource(new MediaStream([rawTrack])); const dst = ctx.createMediaStreamDestination();
  src.connect(node); node.connect(dst);
  const track = dst.stream.getAudioTracks()[0];
  return { track, stop() { try { src.disconnect(); node.disconnect(); node.destroy?.(); } catch {} track.stop(); } };
}
