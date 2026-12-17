// Cloudflare Realtime SFU client. One RTCPeerConnection to the SFU: we push 3 tracks (mic, cam, share-audio) and pull everyone else's.
// The API secret never reaches the browser: calls go through our server (/api/sfu/*).
export class Sfu {
  constructor({ peerId, ice, tune, tuneIn, onTrack, onState }) { this.peerId = peerId; this.ice = ice || []; this.tune = tune; this.tuneIn = tuneIn; this.onTrack = onTrack; this.onState = onState; this.midMap = new Map(); this.owners = new Map(); this.camMid = new Map(); this.layer = new Map(); this.senders = {}; this.chain = Promise.resolve(); this.closed = false; }
  async api(path, method, body) {
    const r = await fetch('/api/sfu' + path, { method, headers: { 'content-type': 'application/json', 'x-peer': this.peerId }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`sfu ${path} ${r.status} ${j.error || j.errorDescription || ''}`); return j;
  }
  queue(fn) { const run = this.chain.then(fn); this.chain = run.catch(() => {}); return run; } // renegotiations must not overlap
  async start() {
    const s = await this.api('/sessions/new', 'POST'); this.sessionId = s.sessionId;
    const mk = (ice) => new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 1 }), ice = this.ice.length ? this.ice : [{ urls: 'stun:stun.cloudflare.com:3478' }]; let pc;
    try { pc = mk(ice); } catch { pc = mk(ice.map((x) => ({ ...x, urls: [].concat(x.urls).filter((u) => !String(u).includes('?')) })).filter((x) => x.urls.length)); } // some WebKit builds throw on TURN URLs with "?transport=": go on without those
    this.pc = pc;
    pc.ontrack = (e) => { const who = this.midMap.get(e.transceiver.mid); if (who) this.onTrack(e, who); };
    pc.oniceconnectionstatechange = () => this.onState?.(pc.iceConnectionState);
    return this.sessionId;
  }
  // push: mic / cam / screen-share audio. A null track still reserves the m-line, so replaceTrack() later needs no renegotiation.
  publish({ audio, video, shareAudio }) {
    return this.queue(async () => {
      const pc = this.pc; const defs = [['mic', audio || 'audio'], ['cam', video || 'video'], ['share', shareAudio || 'audio']];
      // camera goes up as 3 simulcast layers (f = full, h = half, q = quarter resolution): every receiver picks the one that fits its tile and link
      const SIM = [{ rid: 'f', scaleResolutionDownBy: 1 }, { rid: 'h', scaleResolutionDownBy: 2 }, { rid: 'q', scaleResolutionDownBy: 4 }];
      const trs = defs.map(([n, src]) => { if (n === 'cam') { try { return pc.addTransceiver(src, { direction: 'sendonly', sendEncodings: SIM }); } catch { /* browser cannot simulcast: single stream */ } } return pc.addTransceiver(src, { direction: 'sendonly' }); });
      this.senders = { mic: trs[0].sender, cam: trs[1].sender, share: trs[2].sender };
      try { // CF speaks H.264 and VP8
        const caps = RTCRtpSender.getCapabilities('video'); const rank = (c) => (c.mimeType === 'video/H264' ? (/packetization-mode=1/.test(c.sdpFmtpLine || '') ? 0 : 1) : c.mimeType === 'video/VP8' ? 2 : /rtx|red|ulpfec/.test(c.mimeType) ? 3 : 9);
        trs[1].setCodecPreferences([...caps.codecs].filter((c) => rank(c) < 9).sort((a, b) => rank(a) - rank(b)));
      } catch {}
      // SDP tuning is a nicety (see tuneLocal / tuneRemote in app.js): whenever the browser refuses an edited text, the description goes in exactly as it was written
      const offer = await pc.createOffer(), raw = offer.sdp; try { if (this.tune) offer.sdp = this.tune(raw); } catch {}
      try { await pc.setLocalDescription(offer); } catch (e) { if (offer.sdp === raw) throw e; offer.sdp = raw; await pc.setLocalDescription(offer); }
      const res = await this.api(`/sessions/${this.sessionId}/tracks/new`, 'POST', { sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: defs.map(([n], i) => ({ location: 'local', mid: trs[i].mid, trackName: n })) });
      const bad = res.tracks?.find((t) => t.errorCode); if (bad) throw new Error('publish: ' + (bad.errorDescription || bad.errorCode));
      await this.setRemote(res.sessionDescription);
    });
  }
  // pull someone else's tracks (named mic / cam / share inside THEIR session). The SFU only has a track once the publisher is
  // connected and actually sending packets, so a track can come back as "not found" and must be retried by the caller.
  pull(remoteSession, owner, names, rid = 'h') {
    return this.queue(async () => {
      if (this.closed) return { ok: [], failed: names }; const ok = [], failed = [];
      const res = await this.api(`/sessions/${this.sessionId}/tracks/new`, 'POST', { tracks: names.map((n) => (n === 'cam' ? { location: 'remote', sessionId: remoteSession, trackName: n, simulcast: { preferredRid: rid, priorityOrdering: 'asciibetical', ridNotAvailable: 'asciibetical' } } : { location: 'remote', sessionId: remoteSession, trackName: n })) });
      const mids = []; res.tracks?.forEach((t, i) => { if (t.errorCode || t.mid === '' || t.mid == null) { failed.push(names[i]); return; } this.midMap.set(String(t.mid), { owner, name: names[i] }); mids.push(String(t.mid)); ok.push(names[i]); if (names[i] === 'cam') { this.camMid.set(owner, String(t.mid)); this.layer.set(owner, rid); } });
      if (mids.length) this.owners.set(owner, [...(this.owners.get(owner) || []), ...mids]);
      if (res.requiresImmediateRenegotiation && res.sessionDescription) await this.answer(res.sessionDescription);
      return { ok, failed };
    });
  }
  // switch which simulcast layer of someone's camera we receive (no renegotiation needed)
  setLayer(owner, rid) {
    const mid = this.camMid.get(owner); if (!mid || this.layer.get(owner) === rid || this.closed) return;
    this.layer.set(owner, rid);
    return this.queue(async () => { await this.api(`/sessions/${this.sessionId}/tracks/update`, 'PUT', { tracks: [{ mid, simulcast: { preferredRid: rid } }] }); }).catch(() => { this.layer.delete(owner); });
  }
  // Our encoders are set up from the description we RECEIVE, every time one arrives (each pull brings a new one that covers our own three lines too): always tuned the same way, so nothing restarts in between.
  async setRemote(d) { let sdp = d.sdp; try { if (this.tuneIn) sdp = this.tuneIn(d.sdp); } catch {} try { await this.pc.setRemoteDescription({ type: d.type, sdp }); } catch (e) { if (sdp === d.sdp) throw e; await this.pc.setRemoteDescription(d); } }
  async answer(offer) { const pc = this.pc; await this.setRemote(offer); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await this.api(`/sessions/${this.sessionId}/renegotiate`, 'PUT', { sessionDescription: { type: 'answer', sdp: a.sdp } }); }
  dropOwner(owner) {
    this.camMid.delete(owner); this.layer.delete(owner); const mids = this.owners.get(owner) || []; this.owners.delete(owner); mids.forEach((m) => this.midMap.delete(m)); if (!mids.length || this.closed) return;
    return this.queue(async () => { const res = await this.api(`/sessions/${this.sessionId}/tracks/close`, 'PUT', { tracks: mids.map((mid) => ({ mid })), force: true }); if (res.requiresImmediateRenegotiation && res.sessionDescription) await this.answer(res.sessionDescription); }).catch(() => {});
  }
  replace(kind, track) { return this.senders[kind]?.replaceTrack(track).catch(() => {}); }
  async setEncoding({ videoBps, fps, scale, audioBps }) {
    try {
      const v = this.senders.cam; if (v) {
        const p = v.getParameters(); if (!p.encodings?.length) p.encodings = [{}];
        if (p.encodings.length > 1) { const share = { f: 1, h: 0.4, q: 0.15 }, sc = { f: 1, h: 2, q: 4 }; p.encodings.forEach((e) => { const k = e.rid || 'f'; Object.assign(e, { maxBitrate: Math.round(videoBps * (share[k] ?? 0.3)), maxFramerate: k === 'q' ? Math.min(fps, 20) : fps, scaleResolutionDownBy: sc[k] ?? 1 }); }); }
        else Object.assign(p.encodings[0], { maxBitrate: Math.round(videoBps), maxFramerate: fps, scaleResolutionDownBy: scale, networkPriority: 'high' });
        p.degradationPreference = 'maintain-resolution'; await v.setParameters(p);
      }
      const a = this.senders.mic; if (a) { const p = a.getParameters(); if (!p.encodings?.length) p.encodings = [{}]; Object.assign(p.encodings[0], { maxBitrate: audioBps, priority: 'high' }); await a.setParameters(p); }
    } catch { /* before negotiation completes */ }
  }
  close() { this.closed = true; try { this.pc?.close(); } catch {} }
}
