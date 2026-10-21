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
})();
