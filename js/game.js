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

  /* ================= broadcast plumbing ================= */
  let txListeners = [];
  G.emitTx = function (k, m, x) {
    const hits = txListeners.filter(l => l.id === m.id && l.k === k && l.tok === G.token);
    txListeners = txListeners.filter(l => !(l.once && hits.includes(l)) && l.tok === G.token);
    for (const l of hits) { try { l.fn(x); } catch (e) { console.error(e); } }
  };
  G.onTx = (id, k, fn) => txListeners.push({ id, k, fn, tok: G.token });
  G.waitTx = (id, k) => new Promise((res, rej) => {
    const tok = G.token;
    txListeners.push({ id, k, fn: res, once: true, tok });
    G.until(() => G.token !== tok).catch(() => rej(CANCEL));
  });
  G.message = function (id, def) {
    const m = { id, station: def.station, call: def.call, indicator: def.sheet, groups: Cipher.encrypt(def.text, def.sheet), text: Cipher.clean(def.text), night: G.night };
    G.messages[id] = m;
    return m;
  };
  G.transmit = function (id) {
    const m = G.messages[id];
    const st = Stations[m.station];
    st.onEvent = G.emitTx;
    st.transmit(m);
  };
  G.repeat = async function (id, gap) {
    const tok = G.token;
    try {
      while (G.token === tok && !G.isRead(id)) {
        await G.waitTx(id, 'end');
        await G.sleep(gap);
        if (G.token !== tok || G.isRead(id)) break;
        G.transmit(id);
      }
    } catch (e) { /* night ended */ }
  };
  G.isRead = id => !!G.read[id];
  G.tunedTo = (f, tol) => A.radio.on && Math.abs(A.radio.freq - f) <= (tol == null ? 2 : tol);

  /* ================= narration ================= */
  G.objective = t => UI.objective(t);
  G.say = (lines, o) => UI.say(lines, o);
  G.caption = (t, o) => UI.caption(t, o);
  G.toast = (h, ms) => UI.toast(h, ms);
  G.unlock = function (id, o) {
    if (G.docs.includes(id)) return;
    G.docs.push(id);
    G.docsNew.add(id);
    if (!(o && o.silent)) UI.toast('Added to the folder: <b>' + U.esc(Story.docs[id].title) + '</b>', 3200);
  };
  G.onDocRead = function (id) {
    G.flags['seen_' + id] = true;
    if (id === 'vera_note') S.noteVisible = false; // it lives in the folder now
  };
  G._startNight = (n, name) => { fresh(); G.name = name || 'ALEKSEI VOLKOV'; G.first = G.name.split(' ')[0]; leaveTitle(); return startNight(n); };
})();
