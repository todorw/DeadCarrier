/* DEAD CARRIER — game.js : state, loop, input, flow */
(function () {
  'use strict';
  const $ = U.$;
  const A = window.AudioEngine;
  const S = Scene.S;
  const CANCEL = { cancelled: true };
  const TORN = new Set(['40211', '40212', '40213', '40214', '40215', '40216', '77101', '77102', '77103']);
  const SAVE_KEY = 'deadcarrier.save', SET_KEY = 'deadcarrier.settings', END_KEY = 'deadcarrier.endings';

  const G = {
    name: '', first: '',
    night: 1, token: 0, flags: {}, hooks: {},
    docs: [], docsNew: new Set(), dossierSel: null, log: [],
    np: null, pad: { series: '402', idx: { 402: 0, 77: 0 } },
    messages: {}, read: {}, burned: {},
    clock: { t: 0, running: false, hold: false, rate: 1 / 3, cap: 4 * 60 + 50 },
    realTime: 0, paused: false, inNight: false,
    settings: Object.assign({ volume: 0.85, digitCaps: false, reduceFlicker: false }, U.store.get(SET_KEY, {})),
    finale: null, finaleTick: null
  };
  window.G = G;

  /* ================= waiting primitives ================= */
  let waiters = [];
  G.until = function (fn) {
    const tok = G.token;
    return new Promise((res, rej) => {
      try { if (fn()) { res(); return; } } catch (e) { /* not ready */ }
      waiters.push({ fn, res, rej, tok });
    });
  };
  function pumpWaiters() {
    const keep = [];
    for (const w of waiters) {
      if (w.tok !== G.token) { w.rej(CANCEL); continue; }
      let ok = false;
      try { ok = w.fn(); } catch (e) { ok = false; }
      if (ok) w.res(); else keep.push(w);
    }
    waiters = keep;
  }
  G.sleep = sec => { const t = G.realTime + sec; return G.until(() => G.realTime >= t); };
  G.sleepUntil = (sec, fn) => { const t = G.realTime + sec; return G.until(() => G.realTime >= t || fn()); };
  G.at = min => G.until(() => G.clock.t >= min);
  G.once = function (cond, fn) { G.until(cond).then(() => fn()).catch(() => {}); };
  G.setClock = m => { G.clock.t = m; };
  G.skipTo = async function (m) {
    S.fadeTarget = 1;
    await U.wait(1600);
    G.clock.t = m;
    await U.wait(700);
    S.fadeTarget = 0;
    await UI.caption(U.fmtTime(m) + '.', { small: true, hold: 1200 });
  };
})();
