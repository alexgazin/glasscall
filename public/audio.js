// Neural noise suppression (RNNoise, runs locally in an AudioWorklet). Keyboard, fans, street noise go away; voice stays.
let ctxP = null, wasmP = null, actx = null;
export const context = () => actx; // the app wakes it after an interruption (iOS: a phone call, Siri, the screen locked)
async function setup() {
  if (!ctxP) ctxP = (async () => {
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    actx = ctx;
    const mod = await import('/vendor/denoise/index.js');
    await ctx.audioWorklet.addModule('/vendor/denoise/workletProcessor.js');
    const wasmBinary = await mod.loadRnnoise({ url: '/vendor/denoise/rnnoise.wasm', simdUrl: '/vendor/denoise/rnnoise_simd.wasm' });
    return { ctx, mod, wasmBinary };
  })();
  return ctxP;
}
export async function denoise(rawTrack) {
  const { ctx, mod, wasmBinary } = await setup(); if (ctx.state === 'suspended') await ctx.resume();
  const node = new mod.RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary });
  const src = ctx.createMediaStreamSource(new MediaStream([rawTrack])); const dst = ctx.createMediaStreamDestination();
  src.connect(node); node.connect(dst);
  const track = dst.stream.getAudioTracks()[0];
  return { track, stop() { try { src.disconnect(); node.disconnect(); node.destroy?.(); } catch {} track.stop(); } };
}
