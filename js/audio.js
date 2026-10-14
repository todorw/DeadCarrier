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

  /* ---------- synthesized sound bank ---------- */
  function synthBank() {
    const R = 24000; // radio-band material doesn't need more

    // music box: cantilever tine partials (1 : 6.27 : 17.5) plus a little body
    const mb = (midi, cents) => {
      const f0 = midiF(midi) * Math.pow(2, (cents || 0) / 1200);
      const parts = [[1, 1, 1.6], [2.0, 0.08, 0.5], [3.0, 0.03, 0.3], [6.27, 0.24, 0.22], [9.9, 0.05, 0.08]];
      return makeBuf(2.4, (d, sr, n) => {
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          let v = 0;
          for (const p of parts) { const f = f0 * p[0]; if (f < sr / 2) v += p[1] * Math.exp(-t / p[2]) * Math.sin(2 * Math.PI * f * t); }
          v *= Math.min(1, t / 0.0015);
          v += (Math.random() * 2 - 1) * Math.exp(-t / 0.003) * 0.25;
          d[i] = v * 0.33;
        }
      }, R);
    };
    for (const m of [57, 64, 68, 69, 71, 72, 74, 76]) BUF['mb' + m] = mb(m, 0);
    BUF.mb74b = mb(74, -46); // the broken tine

    // buzzer
    BUF.buzz = makeBuf(1.05, (d, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const s = ((t * 113) % 1) * 2 - 1 + 0.5 * (((t * 226.6) % 1) * 2 - 1);
        const env = Math.min(1, t / 0.015) * Math.min(1, (1.05 - t) / 0.04);
        d[i] = s * 0.22 * env * (1 + 0.25 * Math.sin(2 * Math.PI * 21 * t));
      }
    }, R);

    // Directorate interval: three cold tones (B5, F#5, C5), a tritone that never resolves
    const tone = (f, dur, harsh) => makeBuf(dur, (d, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr, x = 2 * Math.PI * f * t;
        const env = Math.min(1, t / 0.012) * Math.min(1, (dur - t) / 0.06);
        d[i] = (Math.sin(x) + harsh * 0.3 * Math.sin(3 * x) + harsh * 0.12 * Math.sin(5 * x)) * 0.3 * env;
      }
    }, R);
    BUF.dt1 = tone(988, 0.42, 1); BUF.dt2 = tone(740, 0.42, 1); BUF.dt3 = tone(523, 0.8, 1);

    // chime (the polite station)
    const bell = f => makeBuf(1.6, (d, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        d[i] = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.01 * t) * Math.exp(-t * 3)) * Math.exp(-t * 2.2) * 0.3 * Math.min(1, t / 0.004);
      }
    }, R);
    BUF.ch1 = bell(784); BUF.ch2 = bell(988); BUF.ch3 = bell(1175);

    // morse
    const cw = dur => makeBuf(dur, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.sin(2 * Math.PI * 760 * t) * 0.28 * Math.min(1, t / 0.004, (dur - t) / 0.004); }
    }, R);
    BUF.dit = cw(0.066); BUF.dah = cw(0.198);

    // white noise loops
    BUF.noise = makeBuf(3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    BUF.crackle = makeBuf(6, (d, sr, n) => {
      for (let i = 0; i < n; i++) d[i] = 0;
      for (let k = 0; k < 70; k++) {
        const p = Math.floor(Math.random() * (n - 400)), amp = Math.pow(Math.random(), 3) * 0.9, len = 40 + Math.random() * 300;
        for (let j = 0; j < len; j++) d[p + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (len / 4));
      }
    });

    // ----- room / foley (full rate) -----
    const SR = ctx.sampleRate;
    BUF.click = makeBuf(0.05, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.0012) * 0.8 + Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t / 0.004) * 0.3 + Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t / 0.02) * 0.4; }
    }, SR);
    BUF.detent = makeBuf(0.02, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t / 0.0007) * 0.5 + Math.sin(2 * Math.PI * 3900 * t) * Math.exp(-t / 0.002) * 0.2; }
    }, SR);
    BUF.switch = makeBuf(0.12, (d, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr, t2 = t - 0.018;
        let v = (Math.random() * 2 - 1) * Math.exp(-t / 0.0015) + Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t / 0.03) * 0.6;
        if (t2 > 0) v += (Math.random() * 2 - 1) * Math.exp(-t2 / 0.001) * 0.6 + Math.sin(2 * Math.PI * 1900 * t2) * Math.exp(-t2 / 0.006) * 0.25;
        d[i] = v * 0.7;
      }
    }, SR);
    BUF.knock = makeBuf(0.35, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += ((Math.random() * 2 - 1) - lp) * 0.08;
        d[i] = (Math.sin(2 * Math.PI * 92 * t) * Math.exp(-t / 0.06) * 0.9 + Math.sin(2 * Math.PI * 210 * t) * Math.exp(-t / 0.03) * 0.4 + lp * Math.exp(-t / 0.02) * 2.2) * 0.8;
      }
    }, SR);
    BUF.step = makeBuf(0.3, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * 0.05; d[i] = (lp * 3 * Math.exp(-t / 0.04) + Math.sin(2 * Math.PI * 60 * t) * Math.exp(-t / 0.05) * 0.7) * 0.7; }
    }, SR);
    BUF.heart = makeBuf(0.7, (d, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr, t2 = t - 0.24;
        let v = Math.sin(2 * Math.PI * 48 * t) * Math.exp(-t / 0.07);
        if (t2 > 0) v += 0.7 * Math.sin(2 * Math.PI * 44 * t2) * Math.exp(-t2 / 0.09);
        d[i] = v * 0.9;
      }
    }, SR);
    const rustle = (dur, density) => makeBuf(dur, (d, sr, n) => {
      for (let i = 0; i < n; i++) d[i] = 0;
      const count = Math.floor(dur * density);
      for (let k = 0; k < count; k++) {
        const p = Math.floor(Math.random() * n), len = 30 + Math.random() * 500, amp = Math.random() * 0.5;
        for (let j = 0; j < len && p + j < n; j++) d[p + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (len / 3));
      }
      for (let i = 0; i < n; i++) d[i] *= Math.sin(Math.PI * i / n);
    }, SR);
    BUF.paper1 = rustle(0.35, 260); BUF.paper2 = rustle(0.55, 200); BUF.paper3 = rustle(0.25, 380);
    BUF.flip = makeBuf(0.32, (d, sr, n) => { for (let i = 0; i < n; i++) { const x = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) * Math.pow(1 - x, 0.6) * 0.5; } }, SR);
    BUF.pencil = makeBuf(0.11, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 55 * t)) * Math.sin(Math.PI * t / 0.11) * 0.35; }
    }, SR);
    BUF.slide = makeBuf(0.9, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr, x = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 17 * t)) * 0.35; }
    }, SR);
    BUF.stamp = makeBuf(0.25, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * 0.2; d[i] = (Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t / 0.05) + lp * Math.exp(-t / 0.015) * 1.5) * 0.9; }
    }, SR);
    BUF.type = makeBuf(0.07, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = ((Math.random() * 2 - 1) * Math.exp(-t / 0.002) * 0.7 + Math.sin(2 * Math.PI * 310 * t) * Math.exp(-t / 0.012) * 0.4) * 0.6; }
    }, SR);
    BUF.burn = makeBuf(2.4, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, x = i / n;
        lp += ((Math.random() * 2 - 1) - lp) * 0.03;
        let v = lp * 1.8 * Math.sin(Math.PI * Math.min(1, x * 1.4));
        if (Math.random() < 0.0016) v += (Math.random() * 2 - 1) * 1.2;
        d[i] = v * 0.5 * (1 - x * 0.6) + (t < 0.4 ? (Math.random() * 2 - 1) * 0.25 * Math.sin(Math.PI * t / 0.4) : 0);
      }
    }, SR);
    BUF.creak = makeBuf(1.1, (d, sr, n) => {
      // stick-slip impulse train through a resonator
      let y1 = 0, y2 = 0, next = 0;
      const f = 820 + Math.random() * 300, r = 0.995, w = 2 * Math.PI * f / sr, a1 = 2 * r * Math.cos(w), a2 = -r * r;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        let imp = 0;
        if (i >= next) { imp = (0.6 + Math.random() * 0.4) * Math.sin(Math.PI * x); next = i + Math.floor(sr / (35 + 50 * Math.sin(Math.PI * x) + Math.random() * 18)); }
        const y = imp + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
        d[i] = y * 0.05;
      }
    }, SR);
    BUF.pipe = makeBuf(1.6, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sin(2 * Math.PI * 233 * t) * 0.5 + Math.sin(2 * Math.PI * 587 * t) * 0.3 + Math.sin(2 * Math.PI * 1031 * t) * 0.15) * Math.exp(-t / 0.35) * Math.min(1, t / 0.002) * 0.5; }
    }, SR);
    BUF.rumble = makeBuf(5, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) { const x = i / n; lp += ((Math.random() * 2 - 1) - lp) * 0.006; d[i] = lp * 6 * Math.sin(Math.PI * x) * Math.sin(Math.PI * x); }
    }, SR);
    BUF.ring = makeBuf(1.0, (d, sr, n) => {
      for (let i = 0; i < n; i++) d[i] = 0;
      const step = Math.floor(sr / 22);
      for (let k = 0, p = 0; p < n; k++, p += step) {
        const f = k % 2 ? 1720 : 2060;
        for (let j = 0; j < sr * 0.3 && p + j < n; j++) {
          const t = j / sr;
          d[p + j] += (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 30)) * Math.exp(-t * 14) * 0.18;
        }
      }
      for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / (sr * 0.01), (n - i) / (sr * 0.03));
    }, SR);
    BUF.pickup = makeBuf(0.3, (d, sr, n) => {
      for (let i = 0; i < n; i++) { const t = i / sr, t2 = t - 0.11; let v = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t / 0.03) + (Math.random() * 2 - 1) * Math.exp(-t / 0.004); if (t2 > 0) v += 0.5 * (Math.random() * 2 - 1) * Math.exp(-t2 / 0.003); d[i] = v * 0.6; }
    }, SR);
    BUF.boom = makeBuf(4, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += ((Math.random() * 2 - 1) - lp) * 0.01;
        d[i] = (Math.sin(2 * Math.PI * (38 + 10 * Math.exp(-t * 3)) * t) * Math.exp(-t / 1.1) * 0.9 + lp * 3 * Math.exp(-t / 0.5) + (Math.sin(2 * Math.PI * 2637 * t) + Math.sin(2 * Math.PI * 2649 * t)) * 0.03 * Math.exp(-t / 1.8)) * Math.min(1, t / 0.004);
      }
    }, SR);
    BUF.swell = makeBuf(2.2, (d, sr, n) => {
      let lp = 0;
      for (let i = 0; i < n; i++) { const x = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.02 + 0.2 * x); d[i] = lp * Math.pow(x, 2.4) * 1.6; }
    }, SR);
  }

  function loadVoices() {
    const vd = window.VOICE_DATA;
    if (!vd) return;
    for (const k in vd.clips) {
      const bin = atob(vd.clips[k]);
      const n = bin.length >> 1;
      const b = ctx.createBuffer(1, n, vd.rate);
      const ch = b.getChannelData(0);
      for (let i = 0; i < n; i++) {
        let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
        if (v >= 32768) v -= 65536;
        ch[i] = v / 32768;
      }
      BUF[k] = b;
    }
  }

  function makeIR(sec, decay) {
    const sr = ctx.sampleRate, n = Math.floor(sec * sr);
    const b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.42 * x);
        d[i] = lp * Math.pow(1 - x, decay);
      }
    }
    return b;
  }

  /* ---------- graph ---------- */
  function buildGraph() {
    master = gain(0.9);
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.25;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.2;
    master.connect(comp); comp.connect(ctx.destination); comp.connect(analyser);
    A.analyser = analyser;

    reverb = ctx.createConvolver(); reverb.buffer = makeIR(1.4, 3.2);
    revSend = gain(1);
    revSend.connect(reverb); reverb.connect(gain(0.5)).connect(master);

    // receiver
    radioIn = gain(1);
    radioLP = biquad('lowpass', 3000, 0.9);
    const shaper = ctx.createWaveShaper(); shaper.curve = tanhCurve(2.2); shaper.oversample = '2x';
    radioSum = gain(1);
    chain(radioIn, biquad('highpass', 260, 0.7), radioLP, biquad('peaking', 1500, 1.1, 4), shaper, gain(0.8), radioSum);

    const nz = ctx.createBufferSource(); nz.buffer = BUF.noise; nz.loop = true;
    staticGain = gain(0);
    chain(nz, biquad('bandpass', 1400, 0.35), biquad('lowpass', 3400, 0.7), staticGain, radioSum);
    const cr = ctx.createBufferSource(); cr.buffer = BUF.crackle; cr.loop = true;
    crackleGain = gain(0);
    chain(cr, biquad('highpass', 700, 0.7), crackleGain, radioSum);
    nz.start(); cr.start();

    hetOsc = ctx.createOscillator(); hetOsc.frequency.value = 800;
    hetGain = gain(0);
    chain(hetOsc, hetGain, radioSum); hetOsc.start();

    volGain = gain(radio.vol);
    powerGain = gain(0);
    const spk = chain(radioSum, volGain, powerGain, biquad('lowshelf', 200, null, -9), biquad('highshelf', 4200, null, -10), biquad('peaking', 900, 0.8, 2));
    spk.connect(master);
    const rs = gain(0.09); spk.connect(rs); rs.connect(revSend);

    // transmit: the receiver goes deaf, the PA hums
    const h1 = ctx.createOscillator(); h1.frequency.value = 50; const h2 = ctx.createOscillator(); h2.frequency.value = 150; h2.type = 'triangle';
    txGain = gain(0);
    h1.connect(txGain); h2.connect(gain(0.4)).connect(txGain);
    txGain.connect(biquad('lowpass', 400, 0.7)).connect(master);
    h1.start(); h2.start();

    // tape deck
    tapeBus = gain(1);
    chain(tapeBus, biquad('highpass', 300, 0.7), biquad('lowpass', 2600, 0.8), gain(0.9), master);
    const tn = ctx.createBufferSource(); tn.buffer = BUF.noise; tn.loop = true;
    tapeHissGain = gain(0);
    chain(tn, biquad('highpass', 2500, 0.5), tapeHissGain, master); tn.start();

    // telephone earpiece
    const pshaper = ctx.createWaveShaper(); pshaper.curve = tanhCurve(3);
    phoneBus = gain(1);
    chain(phoneBus, biquad('highpass', 420, 0.8), biquad('lowpass', 2900, 1.2), pshaper, gain(0.55), master);

    // close: in the room, dry, too near
    closeBus = gain(0.8); closeBus.connect(master);
    const cs = gain(0.25); closeBus.connect(cs); cs.connect(revSend);

    // room tone
    roomBus = gain(1); roomGain = gain(0);
    chain(roomBus, roomGain, master);
    sfxBus = gain(1); sfxBus.connect(master);

    const hum = [[50, 0.005], [100, 0.0035], [150, 0.0018]];
    for (const [f, g] of hum) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(g)).connect(roomBus); o.start(); }
    const wn = ctx.createBufferSource(); wn.buffer = BUF.noise; wn.loop = true; wn.playbackRate.value = 0.7;
    windGain = gain(0.02);
    const wp = ctx.createStereoPanner(); wp.pan.value = -0.55;
    const wbp = biquad('bandpass', 380, 0.7);
    chain(wn, wbp, windGain, wp, roomBus); wn.start();
    A._wbp = wbp;

    // dread drone
    droneGain = gain(0);
    const dlp = biquad('lowpass', 160, 0.9);
    for (const f of [41.2, 41.7, 61.8]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(dlp); o.start(); }
    chain(dlp, droneGain, master);
  }

  /* ---------- stations ---------- */
  class Station {
    constructor(id, freq, opts) {
      const o = opts || {};
      this.id = id; this.freq = freq;
      this.strength = o.strength == null ? 1 : o.strength;
      this.carrier = o.carrier !== false;
      this.qsbDepth = o.qsb == null ? 0.35 : o.qsb;
      this.out = gain(1);
      this.sig = gain(0);
      this.out.connect(this.sig); this.sig.connect(radioIn);
      this.cursor = ctx.currentTime + 0.1;
      this.gen = null;
      this.marks = [];
      this.active = [];
      this.fade = 1; this.fadeTarget = 1; this.fadeT = 0;
      this.level = 0;
    }
    run(genFn) {
      this.cut();
      this.gen = genFn ? genFn.call(this) : null;
    }
    cut() {
      const now = ctx.currentTime;
      for (const a of this.active) {
        try { a.g.gain.setTargetAtTime(0, now, 0.015); a.src.stop(now + 0.08); } catch (e) { /* already stopped */ }
      }
      this.active = [];
      this.marks = [];
      this.cursor = now + 0.08;
    }
    schedule(ev) {
      const now = ctx.currentTime;
      const t = Math.max(this.cursor, now + 0.01);
      switch (ev.t) {
        case 'clip':
        case 'buf': {
          const b = BUF[ev.name];
          if (!b) { this.cursor = t + 0.3; return; }
          const rate = ev.rate || 1;
          const h = play(b, t, this.out, { gain: ev.gain == null ? 1 : ev.gain, rate });
          h.end = t + b.duration / rate;
          this.active.push(h);
          if (this.active.length > 60) this.active = this.active.filter(a => a.end > now);
          if (A.tape.rec && this.level > 0.1) A.tape.events.push({ rel: t - A.tape.t0, name: ev.name, rate, gain: (ev.gain == null ? 1 : ev.gain) * Math.min(1, this.level * 1.2) });
          if (ev.cap) this.marks.push({ t, fn: () => { if (A.onCaption && this.level > 0.25 && radio.on && !radio.tx) A.onCaption(ev.cap, this.id); } });
          this.cursor = t + (ev.adv != null ? ev.adv : b.duration / rate + (ev.gap || 0));
          return;
        }
        case 'wait': this.cursor = t + ev.d; return;
        case 'mark': this.marks.push({ t, fn: ev.fn }); this.marks.sort((a, b) => a.t - b.t); return;
        case 'carrier': this.marks.push({ t, fn: () => { this.carrier = ev.on; } }); return;
        default: this.cursor = t + 0.1;
      }
    }
  }

  A.addStation = function (id, freq, opts) {
    const s = new Station(id, freq, opts);
    stations[id] = s;
    return s;
  };
  A.removeStation = function (id) {
    const s = stations[id];
    if (!s) return;
    s.cut(); s.gen = null;
    try { s.sig.disconnect(); } catch (e) { /* ignore */ }
    delete stations[id];
  };
  A.clearStations = function () { for (const id of Object.keys(stations)) A.removeStation(id); };

  function tick() {
    if (!ctx) return;
    const now = ctx.currentTime, horizon = now + 0.35;
    for (const id in stations) {
      const st = stations[id];
      let guard = 0;
      while (st.gen && st.cursor < horizon && guard++ < 80) {
        const r = st.gen.next();
        if (r.done || !r.value) { st.gen = null; break; }
        st.schedule(r.value);
      }
      while (st.marks.length && st.marks[0].t <= now) {
        const m = st.marks.shift();
        try { m.fn(); } catch (e) { console.error(e); }
      }
    }
    tapeTick(now);
  }

  /* per-frame: tuning, fading, AGC, meter */
  const SIGMA = 1.45;
  A.update = function (dt) {
    if (!ctx) return;
    let tot = 0, best = null, bestDf = 99, bestLv = 0;
    for (const id in stations) {
      const st = stations[id];
      st.fadeT -= dt;
      if (st.fadeT <= 0) { st.fadeTarget = 1 - Math.random() * st.qsbDepth; st.fadeT = 0.8 + Math.random() * 2.6; }
      st.fade += (st.fadeTarget - st.fade) * Math.min(1, dt * 1.6);
      const df = radio.freq - st.freq;
      const w = Math.exp(-(df * df) / (2 * SIGMA * SIGMA));
      const lv = st.carrier ? st.strength * w * st.fade : 0;
      st.level = radio.on ? lv : 0;
      set(st.sig.gain, radio.on && !radio.tx ? lv : 0, 0.05);
      tot += lv;
      if (st.carrier && Math.abs(df) < Math.abs(bestDf) && w > 0.01) { best = st; bestDf = df; bestLv = lv; }
    }
    tot = Math.min(1, tot);
    const on = radio.on && !radio.tx;
    set(staticGain.gain, on ? 0.16 * (1 - 0.86 * tot) + 0.012 : 0, 0.06);
    set(crackleGain.gain, on ? 0.5 * (1 - 0.7 * tot) : 0, 0.1);
    const sharp = best ? Math.exp(-(bestDf * bestDf) / (2 * 0.75 * 0.75)) : 0;
    set(radioLP.frequency, 1100 + 2300 * sharp, 0.08);
    const adf = Math.abs(bestDf);
    const het = best && on ? bestLv * 0.03 * U.smooth(0.3, 1.2, adf) * (1 - U.smooth(3, 4.5, adf)) : 0;
    set(hetGain.gain, het, 0.05);
    if (best) set(hetOsc.frequency, 160 + adf * 420, 0.05);
    set(txGain.gain, radio.on && radio.tx ? 0.05 : 0, 0.05);
    A.best = { id: best ? best.id : null, df: bestDf, level: bestLv };
    const target = radio.tx ? 1 : (radio.on ? Math.min(1, tot * 1.05 + (Math.random() * 0.04)) : 0);
    A.meter += (target - A.meter) * Math.min(1, dt * 7);
  };

  A.setPower = function (on) {
    radio.on = !!on;
    if (!ctx) return;
    const now = ctx.currentTime;
    powerGain.gain.cancelScheduledValues(now);
    powerGain.gain.setValueAtTime(powerGain.gain.value, now);
    if (on) powerGain.gain.setTargetAtTime(1, now + 0.25, 0.35); // valves warming up
    else powerGain.gain.setTargetAtTime(0, now, 0.03);
  };
  A.setVolume = function (v) { radio.vol = U.clamp(v, 0, 1); if (volGain) set(volGain.gain, radio.vol * radio.vol * 1.2, 0.03); };
  A.setTx = function (on) { radio.tx = !!on; };
  A.setMaster = function (v) { if (master) set(master.gain, v * 0.95, 0.05); };
  A.setRoom = function (v) { if (roomGain) set(roomGain.gain, v, 0.8); };
  A.setTension = function (v) { if (droneGain) set(droneGain.gain, v * 0.13, 1.2); };

  /* ---------- tape recorder ---------- */
  A.tape = { rec: false, playing: false, events: [], t0: 0, len: 0, extra: null, onEnd: null, _end: 0 };
  A.tapeRecord = function () {
    A.tapeStop();
    A.tape.events = []; A.tape.t0 = ctx.currentTime; A.tape.rec = true; A.tape.len = 0;
  };
  A.tapeStop = function () {
    const T = A.tape;
    if (T.rec) { T.rec = false; T.len = ctx.currentTime - T.t0; }
    if (T.playing) {
      T.playing = false;
      for (const h of T.handles || []) { try { h.src.stop(); } catch (e) { /* ignore */ } }
      T.handles = [];
      set(tapeHissGain.gain, 0, 0.05);
    }
  };
  A.tapePlay = function () {
    const T = A.tape;
    A.tapeStop();
    if (!T.len) return false;
    const t0 = ctx.currentTime + 0.35;
    T.handles = [];
    for (const e of T.events) {
      const b = BUF[e.name]; if (!b) continue;
      T.handles.push(play(b, t0 + e.rel, tapeBus, { gain: e.gain * 0.9, rate: e.rate * (1 + (Math.random() - 0.5) * 0.008) }));
    }
    let end = t0 + T.len;
    if (T.extra) {
      for (const e of T.extra) {
        const b = BUF[e.name]; if (!b) continue;
        T.handles.push(play(b, end + e.rel, e.close ? closeBus : tapeBus, { gain: e.gain || 1, rate: e.rate || 1 }));
      }
      end += 4;
    }
    T._end = end;
    T.playing = true;
    set(tapeHissGain.gain, 0.012, 0.1);
    return true;
  };
  function tapeTick(now) {
    const T = A.tape;
    if (T.rec && now - T.t0 > 240) { T.rec = false; T.len = 240; }
    if (T.playing && now > T._end) {
      A.tapeStop();
      if (T.onEnd) T.onEnd();
    }
  }

  /* ---------- telephone ---------- */
  let ringTimer = null;
  A.ring = function (on) {
    clearTimeout(ringTimer); ringTimer = null;
    if (!on) return;
    const loop = () => {
      play(BUF.ring, ctx.currentTime, sfxBus, { gain: 0.55, pan: -0.45, wet: 0.35 });
      ringTimer = setTimeout(loop, 4000);
    };
    loop();
  };
  A.phoneSay = function (items) {
    // items: [{name, gap}] ; returns seconds
    let t = ctx.currentTime + 0.2;
    for (const it of items) {
      if (it.wait) { t += it.wait; continue; }
      const b = BUF[it.name]; if (!b) continue;
      play(b, t, phoneBus, { gain: it.gain || 1, rate: it.rate || 1 });
      t += it.adv != null ? it.adv : b.duration / (it.rate || 1) + (it.gap || 0);
    }
    return t - ctx.currentTime;
  };
  A.closeSay = function (name, opts) {
    const b = BUF[name]; if (!b) return 0;
    play(b, ctx.currentTime + 0.05, closeBus, opts || {});
    return b.duration;
  };

  /* ---------- foley ---------- */
  A.sfx = function (name, opts) {
    if (!ctx || !BUF[name]) return null;
    const o = Object.assign({}, opts || {});
    const when = ctx.currentTime + (o.delay || 0);
    return play(BUF[name], when, o.bus === 'room' ? roomBus : sfxBus, o);
  };
  A.paper = function (g) { A.sfx(U.pick(['paper1', 'paper2', 'paper3']), { gain: g || 0.5, bp: { f0: 2600, q: 0.6 }, rate: U.rand(0.9, 1.15) }); };
  A.pencil = function () { A.sfx('pencil', { gain: 0.32, bp: { f0: U.rand(3200, 4800), q: 0.9 }, rate: U.rand(0.85, 1.2) }); };
  A.flip = function () { A.sfx('flip', { gain: 0.45, bp: { f0: 700, f1: 3200, q: 0.7 }, rate: U.rand(0.9, 1.1) }); };
  A.detent = function () { A.sfx('detent', { gain: 0.35, rate: U.rand(0.92, 1.08), pan: 0.05 }); };
  A.knock = function (n, opts) {
    const o = opts || {};
    for (let i = 0; i < n; i++) A.sfx('knock', { gain: o.gain || 0.8, delay: (o.delay || 0) + i * (o.gap || 0.32) + Math.random() * 0.03, lp: o.lp || 1400, pan: o.pan == null ? 0.25 : o.pan, wet: 0.5, rate: U.rand(0.95, 1.05) });
  };
  A.steps = function (n, opts) {
    const o = opts || {};
    for (let i = 0; i < n; i++) A.sfx('step', { gain: (o.gain || 0.35) * (o.approach ? (0.4 + 0.6 * i / n) : 1), delay: (o.delay || 0) + i * (o.gap || 0.62), lp: o.lp || 380, pan: o.pan || 0.3, wet: 0.6 });
  };
  A.heartbeat = function (on, bpm) {
    clearInterval(A._hb); A._hb = null;
    if (!on) return;
    const beat = () => A.sfx('heart', { gain: 0.5, lp: 160 });
    beat();
    A._hb = setInterval(beat, 60000 / (bpm || 62));
  };
  A.stinger = function () {
    A.sfx('swell', { gain: 0.5, lp: 2400 });
    A.sfx('boom', { gain: 0.9, delay: 2.15, wet: 0.4 });
  };

  /* ---------- ambience ---------- */
  let ambTimer = null;
  function ambience() {
    const r = Math.random();
    if (r < 0.32) A.sfx('creak', { gain: U.rand(0.25, 0.5), pan: U.rand(-0.8, 0.8), wet: 0.6, bus: 'room', rate: U.rand(0.8, 1.2) });
    else if (r < 0.55) A.sfx('rumble', { gain: U.rand(0.08, 0.16), lp: 220, pan: -0.5, bus: 'room' });
    else if (r < 0.7) A.sfx('pipe', { gain: U.rand(0.05, 0.1), pan: U.rand(-0.6, 0.6), wet: 0.8, lp: 1200, bus: 'room', rate: U.rand(0.8, 1.1) });
    if (A._wbp) { set(A._wbp.frequency, U.rand(260, 620), 1.5); set(windGain.gain, U.rand(0.008, 0.05), 1.8); }
    ambTimer = setTimeout(ambience, U.rand(9000, 26000));
  }

  /* ---------- lifecycle ---------- */
  A.init = function () {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    A.ctx = ctx;
    synthBank();
    loadVoices();
    buildGraph();
    setInterval(tick, 25);
    ambTimer = setTimeout(ambience, 6000);
    A.ready = true;
  };
  A.resume = function () { if (ctx && ctx.state !== 'running') ctx.resume(); };
  A.now = () => (ctx ? ctx.currentTime : 0);
  A.clipLen = name => (BUF[name] ? BUF[name].duration : 0);

  window.AudioEngine = A;
})();
