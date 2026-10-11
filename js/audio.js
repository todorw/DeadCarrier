/* DEAD CARRIER — audio.js
 * Everything you hear is synthesized here at runtime with the Web Audio API, except the
 * voice clips (js/voice-data.js), which are run through a simulated shortwave receiver:
 * selectivity, AGC-quieted static, QSB fading, heterodyne whistle, a tired little speaker.
 */
(function () {
  'use strict';
  const A = {};
  let ctx = null;
  let master, comp, analyser;
  let radioIn, radioLP, radioSum, staticGain, crackleGain, hetOsc, hetGain, volGain, powerGain, txGain;
  let roomBus, sfxBus, reverb, revSend, phoneBus, closeBus, tapeBus, tapeHissGain, droneGain, windGain, roomGain;
  const BUF = {};
  const stations = {};
  const radio = { on: false, freq: 4312, vol: 0.75, tx: false };
  A.radio = radio;
  A.stations = stations;
  A.BUF = BUF;
  A.meter = 0;
  A.best = { id: null, df: 99, level: 0 };
  A.ready = false;
  A.onCaption = null;

  /* ---------- helpers ---------- */
  function biquad(type, f, q, g) {
    const b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f;
    if (q != null) b.Q.value = q;
    if (g != null) b.gain.value = g;
    return b;
  }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }
  function makeBuf(dur, fn, rate) {
    const sr = rate || ctx.sampleRate;
    const n = Math.max(1, Math.floor(dur * sr));
    const b = ctx.createBuffer(1, n, sr);
    fn(b.getChannelData(0), sr, n);
    return b;
  }
  function tanhCurve(k) {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }
  const midiF = m => 440 * Math.pow(2, (m - 69) / 12);
  const set = (param, v, tc) => param.setTargetAtTime(v, ctx.currentTime, tc || 0.04);

  function play(buf, when, dest, opts) {
    const o = opts || {};
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (o.rate) src.playbackRate.value = o.rate;
    if (o.loop) src.loop = true;
    let node = src;
    if (o.bp) {
      const f = biquad('bandpass', o.bp.f0, o.bp.q || 1);
      if (o.bp.f1) f.frequency.exponentialRampToValueAtTime(o.bp.f1, (when || ctx.currentTime) + buf.duration);
      node = node.connect(f);
    }
    if (o.lp) node = node.connect(biquad('lowpass', o.lp, 0.7));
    if (o.hp) node = node.connect(biquad('highpass', o.hp, 0.7));
    const g = gain(o.gain == null ? 1 : o.gain);
    node.connect(g);
    let out = g;
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(dest);
    if (o.wet && revSend) { const s = gain(o.wet); out.connect(s); s.connect(revSend); }
    src.start(when || ctx.currentTime);
    return { src, g };
  }
})();
