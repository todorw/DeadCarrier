/* DEAD CARRIER — stations.js
 * What lives on the band. Each station is a generator of timed events (see audio.js).
 */
(function () {
  'use strict';
  const A = window.AudioEngine;

  const FREQ = {
    GHOST: 6370,
    MORSE: 3982,
    BUZZER: 4693,
    LULLABY: 5427,
    DIRECTORATE: 5431,
    ACTIVATION: 7709,
    POLITE: 8315,
    CHOIR: 9430
  };
  const BAND = { min: 3000, max: 9999 };

  /* ---- shared reading helpers ---- */
  function* digits(p, str, gap) {
    for (const ch of String(str)) {
      if (ch === ' ') { yield { t: 'wait', d: 0.25 }; continue; }
      yield { t: 'clip', name: p + ch, gap: gap == null ? 0.09 : gap, cap: ch };
    }
  }
  const wait = d => ({ t: 'wait', d });
  const mark = fn => ({ t: 'mark', fn });

  /* the lullaby — an original phrase for a music box with one bent tine */
  const BEAT = 0.5;
  const PHRASE = [[76, 1], [72, 1], [69, 1], [71, 1], [72, 0.5], [71, 0.5], [68, 1], [69, 1], [76, 1], ['74b', 1], [72, 2], [71, 1], [69, 3]];
  function* musicBox(slow) {
    const s = slow || 1;
    for (let i = 0; i < PHRASE.length; i++) {
      const [n, b] = PHRASE[i];
      if (i === PHRASE.length - 1) yield { t: 'buf', name: 'mb57', adv: 0, gain: 0.55 };
      yield { t: 'buf', name: 'mb' + n, adv: b * BEAT * s, gain: 0.9, rate: 1 + (Math.random() - 0.5) * 0.012 };
    }
  }
  function* coldTones() {
    yield { t: 'buf', name: 'dt1', adv: 0.5 };
    yield { t: 'buf', name: 'dt2', adv: 0.5 };
    yield { t: 'buf', name: 'dt3', adv: 1.4 };
  }

  /* a full encrypted transmission: call-up, group count, indicator, groups (each twice), end */
  function* readMessage(p, msg, ctl) {
    const emit = (k, x) => mark(() => ctl.onEvent && ctl.onEvent(k, msg, x));
    yield emit('start');
    if (p === 'd') { yield* coldTones(); yield wait(0.5); yield { t: 'clip', name: 'd_attention', gap: 0.7, cap: 'ATTENTION' }; }
    for (let i = 0; i < 3; i++) { yield* digits(p, msg.call, 0.05); yield wait(0.85); }
    yield wait(0.5);
    yield { t: 'clip', name: p + '_groups', gap: 0.3, cap: 'GROUPS' };
    yield* digits(p, String(msg.groups.length).padStart(2, '0'), 0.08);
    yield wait(1.6);
    yield emit('indicator');
    for (let r = 0; r < 2; r++) { yield* digits(p, msg.indicator, 0.08); yield wait(r ? 1.6 : 0.8); }
    for (let i = 0; i < msg.groups.length; i++) {
      yield emit('group', i);
      for (let r = 0; r < 2; r++) { yield* digits(p, msg.groups[i], 0.08); yield wait(r ? 1.35 : 0.7); }
    }
    yield { t: 'clip', name: p + '_end', gap: 0.9, cap: 'END' };
    if (p === 'z') yield { t: 'clip', name: 'z_goodnight', gap: 0.6, cap: 'GOOD NIGHT' };
    yield emit('end');
  }

  /* ---------------- controllers ---------------- */
  const S = {};

  S.lullaby = {
    mode: 'interval', // interval | silent | off
    callup: '371',
    queue: [],
    onEvent: null,
    transmit(msg) { this.queue.push(msg); this.station.run(lullabyProgram); },
    setMode(m) { this.mode = m; this.station.run(lullabyProgram); }
  };
  function* lullabyProgram() {
    const L = S.lullaby;
    while (true) {
      if (L.mode === 'off') { yield { t: 'carrier', on: false }; yield wait(1); continue; }
      yield { t: 'carrier', on: true };
      if (L.queue.length) { const m = L.queue.shift(); yield* readMessage('z', m, L); yield wait(3); continue; }
      if (L.mode === 'silent') { yield wait(0.5); continue; }
      yield* musicBox();
      yield wait(1.3);
      yield* musicBox();
      yield wait(2.2);
      if (L.callup) { for (let i = 0; i < 3; i++) { yield* digits('z', L.callup, 0.05); yield wait(0.9); } yield wait(2); }
    }
  }

  S.directorate = {
    mode: 'off', // off | interval | silent
    callup: '371',
    queue: [],
    onEvent: null,
    transmit(msg) { this.queue.push(msg); this.station.run(directorateProgram); },
    setMode(m) { this.mode = m; this.station.run(directorateProgram); }
  };
  function* directorateProgram() {
    const D = S.directorate;
    while (true) {
      if (D.mode === 'off' && !D.queue.length) { yield { t: 'carrier', on: false }; yield wait(1); continue; }
      yield { t: 'carrier', on: true };
      if (D.queue.length) {
        const m = D.queue.shift();
        if (m.activation) yield* readActivation(m, D); else yield* readMessage('d', m, D);
        yield wait(2.5);
        continue;
      }
      if (D.mode === 'silent') { yield wait(0.5); continue; }
      yield* coldTones();
      yield wait(2.2);
      yield* coldTones();
      yield wait(1.2);
      yield { t: 'clip', name: 'd_attention', gap: 0.8, cap: 'ATTENTION' };
      if (D.callup) { for (let i = 0; i < 3; i++) { yield* digits('d', D.callup, 0.05); yield wait(0.8); } }
      yield wait(3);
    }
  }
  /* the activation is not a message. It is not meant to be understood. */
  function* readActivation(m, D) {
    const emit = (k, x) => mark(() => D.onEvent && D.onEvent(k, m, x));
    yield emit('start');
    yield* coldTones();
    yield wait(0.4);
    yield { t: 'clip', name: 'd_attention', gap: 0.6, cap: 'ATTENTION' };
    yield { t: 'clip', name: 'd_attention', gap: 0.9, cap: 'ATTENTION' };
    for (let i = 0; i < 3; i++) { yield* digits('d', m.call, 0.05); yield wait(0.75); }
    yield wait(1.2);
    for (let i = 0; i < m.groups.length; i++) {
      yield emit('group', i);
      yield* digits('d', m.groups[i], 0.06);
      yield emit('groupEnd', i);
      yield wait(0.95);
    }
    yield wait(0.6);
    yield emit('wake');
    yield { t: 'clip', name: 'd_wakeup', gap: 1.2, cap: 'WAKE UP' };
    yield emit('end');
    D.mode = 'silent';
  }

  S.polite = { one: false };
  function* politeProgram() {
    while (true) {
      yield { t: 'buf', name: 'ch1', adv: 0.34 };
      yield { t: 'buf', name: 'ch2', adv: 0.34 };
      yield { t: 'buf', name: 'ch3', adv: 1.5 };
      yield { t: 'clip', name: S.polite.one ? 'd_onemsg' : 'd_nomsg', gap: 1.3, cap: S.polite.one ? 'THERE IS ONE MESSAGE FOR YOU TONIGHT.' : 'THERE ARE NO MESSAGES FOR YOU TONIGHT.' };
      yield { t: 'clip', name: 'd_thankyou', gap: 0.5, cap: 'THANK YOU FOR LISTENING.' };
      yield { t: 'clip', name: 'd_goodbye', gap: 0, cap: 'GOODBYE.' };
      yield wait(8);
    }
  }

  /* 6370 kHz: a second, older loop from the same transmitter. Slower. Still calling 370. */
  function* ghostProgram() {
    while (true) {
      yield* musicBox(1.4);
      yield wait(2.6);
      for (let i = 0; i < 2; i++) { yield* digits('z', '370', 0.14); yield wait(1.5); }
      yield wait(7);
    }
  }

  function* buzzerProgram() {
    while (true) yield { t: 'buf', name: 'buzz', gap: 0.55 + Math.random() * 0.9 };
  }

  const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
  function* morseText(txt) {
    const u = 0.066;
    for (const ch of txt) {
      if (ch === ' ') { yield wait(u * 4); continue; }
      const code = MORSE[ch];
      if (!code) continue;
      for (const s of code) yield { t: 'buf', name: s === '.' ? 'dit' : 'dah', gap: u };
      yield wait(u * 2);
    }
  }
  function* morseProgram() {
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    while (true) {
      yield* morseText('VVV VVV DE RMP RMP ');
      for (let g = 0; g < 6; g++) {
        let s = '';
        for (let i = 0; i < 5; i++) s += L[Math.floor(Math.random() * 26)];
        yield* morseText(s + ' ');
      }
      yield wait(3);
    }
  }

  /* a far-off broadcaster: four slow chords, a choir with no words */
  function buildChoir() {
    const ctx = A.ctx, sr = 16000;
    const chords = [[57, 64, 69, 72], [53, 60, 65, 69], [55, 62, 67, 71], [52, 59, 64, 68]];
    const formant = f => Math.exp(-Math.pow((f - 720) / 260, 2)) + 0.7 * Math.exp(-Math.pow((f - 1150) / 300, 2)) + 0.25 * Math.exp(-Math.pow((f - 2600) / 500, 2));
    chords.forEach((ch, ci) => {
      const dur = 5.2, n = Math.floor(dur * sr);
      const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
      for (const m of ch) {
        const f0 = 440 * Math.pow(2, (m - 69) / 12);
        const N = 1024, tab = new Float32Array(N);
        for (let h = 1; h * f0 < 3800; h++) { const w = formant(h * f0) / h * 1.6 + 0.02 / h; for (let i = 0; i < N; i++) tab[i] += w * Math.sin(2 * Math.PI * h * i / N); }
        for (let v = 0; v < 2; v++) {
          let ph = Math.random();
          const det = 1 + (v ? 0.0045 : -0.003);
          for (let i = 0; i < n; i++) {
            const t = i / sr;
            ph += f0 * det * (1 + 0.004 * Math.sin(2 * Math.PI * 5.1 * t + v)) / sr;
            ph -= Math.floor(ph);
            d[i] += tab[(ph * N) | 0] * 0.05;
          }
        }
      }
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] *= Math.min(1, t / 0.9, (dur - t) / 0.9); }
      A.BUF['choir' + ci] = b;
    });
  }
  function* choirProgram() {
    let i = 0;
    while (true) { yield { t: 'buf', name: 'choir' + (i % 4), adv: 4.3, gain: 0.9 }; i++; }
  }

  /* ---------------- setup ---------------- */
  S.setup = function (night) {
    A.clearStations();
    if (!A.BUF.choir0) buildChoir();
    S.lullaby.station = A.addStation('lullaby', FREQ.LULLABY, { strength: 1, qsb: 0.3 });
    S.lullaby.queue = []; S.lullaby.mode = 'interval'; S.lullaby.callup = '371';
    S.lullaby.station.run(lullabyProgram);

    S.directorate.station = A.addStation('directorate', FREQ.DIRECTORATE, { strength: 0.92, qsb: 0.25, carrier: false });
    S.directorate.queue = []; S.directorate.mode = 'off'; S.directorate.callup = '371';
    S.directorate.station.run(directorateProgram);

    A.addStation('buzzer', FREQ.BUZZER, { strength: 0.62, qsb: 0.5 }).run(buzzerProgram);
    A.addStation('morse', FREQ.MORSE, { strength: 0.45, qsb: 0.55 }).run(morseProgram);
    S.polite.one = night >= 4;
    A.addStation('polite', FREQ.POLITE, { strength: 0.6, qsb: 0.45 }).run(politeProgram);
    A.addStation('choir', FREQ.CHOIR, { strength: 0.42, qsb: 0.6 }).run(choirProgram);
    A.addStation('ghost', FREQ.GHOST, { strength: 0.32, qsb: 0.75 }).run(ghostProgram);
  };

  S.moveDirectorate = function (freq) { if (S.directorate.station) S.directorate.station.freq = freq; };

  window.Stations = S;
  window.FREQ = FREQ;
  window.BAND = BAND;
  S.musicBox = musicBox;
})();
