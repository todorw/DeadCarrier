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

  /* ================= notebook ================= */
  function blankPage(title) { return { title: title || '', date: '', cells: new Array(95).fill(''), locked: false, sheet: null, result: null, note: '' }; }
  function resetNotebook() {
    const d = Story.nights[G.night];
    G.np = { pages: [blankPage(d.date.split(' ').slice(0, 2).join(' ').toLowerCase())], cur: 0, cursor: 0 };
    G.np.pages[0].date = 'NIGHT ' + G.night;
  }
  function page() { return G.np.pages[G.np.cur]; }
  function pageGroups(p) { const g = []; for (let i = 0; i < 18; i++) g.push(p.cells.slice(5 + i * 5, 10 + i * 5).map(c => c || '?').join('')); return g; }
  function syncSceneNotepad() {
    const p = G.np.pages.find(pp => pp.cells.some(Boolean)) || page();
    const rows = [];
    const ind = p.cells.slice(0, 5).join('');
    if (ind) rows.push('№ ' + ind);
    const gs = pageGroups(p).map(g => g.replace(/\?/g, ' ').trimEnd());
    let last = gs.length - 1; while (last >= 0 && !gs[last].trim()) last--;
    for (let i = 0; i <= last; i += 4) rows.push(gs.slice(i, Math.min(i + 4, last + 1)).join('  '));
    Scene.setNotepad(rows);
  }
  G.typeDigit = function (d) {
    let p = page();
    if (p.locked) {
      // never lose a digit while she's reading: jump to a clean page
      let i = G.np.pages.findIndex(pp => !pp.locked && !pp.cells.some(Boolean));
      if (i < 0) { G.np.pages.push(blankPage('p. ' + (G.np.pages.length + 1))); G.np.pages[G.np.pages.length - 1].date = 'NIGHT ' + G.night; i = G.np.pages.length - 1; }
      G.np.cur = i; G.np.cursor = 0; p = page();
      UI.toast('That page is already written. Turned to a clean one.', 2200);
    }
    p.cells[G.np.cursor] = d;
    G.np.cursor = Math.min(94, G.np.cursor + 1);
    A.pencil();
    afterEdit();
  };
  G.backspace = function () {
    const p = page(); if (p.locked) return;
    if (G.np.cursor === 94 && p.cells[94]) p.cells[94] = '';
    else { G.np.cursor = Math.max(0, G.np.cursor - 1); p.cells[G.np.cursor] = ''; }
    A.sfx('pencil', { gain: 0.12, bp: { f0: 1600, q: 0.6 }, rate: 0.6 });
    afterEdit();
  };
  G.del = function () { const p = page(); if (p.locked) return; p.cells[G.np.cursor] = ''; afterEdit(); };
  G.tabGroup = function (dir) { const slot = Math.floor(G.np.cursor / 5); G.np.cursor = U.clamp((slot + dir) * 5, 0, 90); UI.NP.render(); };
  G.moveCursor = function (d) { G.np.cursor = U.clamp(G.np.cursor + d, 0, 94); UI.NP.render(); };
  function afterEdit() {
    const p = page();
    if (p.sheet) evaluate(p);
    UI.NP.render();
    syncSceneNotepad();
    if (UI.view === 'decode') UI.Pad.render();
  }
  G.npAction = function (act, btn) {
    A.paper(0.35);
    const np = G.np;
    if (act === 'prev') { np.cur = Math.max(0, np.cur - 1); np.cursor = 0; }
    if (act === 'next') { np.cur = Math.min(np.pages.length - 1, np.cur + 1); np.cursor = 0; }
    if (act === 'new') {
      if (np.pages.length >= 8) { UI.toast('The notebook is nearly full.'); return; }
      np.pages.push(blankPage('p. ' + (np.pages.length + 1))); np.pages[np.pages.length - 1].date = 'NIGHT ' + G.night; np.cur = np.pages.length - 1; np.cursor = 0;
    }
    if (act === 'erase') {
      const p = page();
      if (p.locked) { UI.toast('You can\'t bring yourself to erase it.'); return; }
      if (btn.dataset.armed) { p.cells.fill(''); p.sheet = null; p.result = null; np.cursor = 0; delete btn.dataset.armed; btn.textContent = 'ERASE PAGE'; syncSceneNotepad(); }
      else { btn.dataset.armed = '1'; btn.textContent = 'SURE?'; setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'ERASE PAGE'; }, 2200); }
    }
    UI.NP.render();
    if (UI.view === 'decode') UI.Pad.render();
  };
  G.autoNewPage = function () {
    if (!page().cells.some(Boolean)) return;
    const empty = G.np.pages.findIndex(p => !p.cells.some(Boolean) && !p.locked);
    if (empty >= 0) G.np.cur = empty;
    else { G.np.pages.push(blankPage('p. ' + (G.np.pages.length + 1))); G.np.pages[G.np.pages.length - 1].date = 'NIGHT ' + G.night; G.np.cur = G.np.pages.length - 1; }
    G.np.cursor = 0;
    UI.NP.render();
    UI.toast('New page in the notebook.', 2000);
  };
  G.sleepPage = function (id, title) {
    const m = G.messages[id];
    const p = blankPage(title);
    p.locked = true; p.note = '(I don\'t remember writing this)'; p.date = 'NIGHT ' + (G.night - 1);
    const digits = (m.indicator + m.groups.join('')).split('');
    digits.forEach((d, i) => { p.cells[i] = d; });
    G.np.pages.unshift(p);
    G.np.cur = 0;
    syncSceneNotepad();
  };

  /* ================= the pad ================= */
  const range = (a, n) => Array.from({ length: n }, (_, i) => String(a + i));
  G.padSeries = function () {
    const s = [{ id: '402', sheets: range(40211, 26) }];
    if (G.flags.greyPad) s.push({ id: '77', sheets: range(77101, 12) });
    return s;
  };
  G.sheetState = id => TORN.has(id) ? 'torn' : G.burned[id] ? 'burned' : 'ok';
  function firstUsable(series) { const i = series.sheets.findIndex(id => G.sheetState(id) === 'ok'); return i < 0 ? 0 : i; }
  G.padStep = function (d) {
    const ser = G.padSeries().find(s => s.id === G.pad.series);
    G.pad.idx[ser.id] = U.clamp((G.pad.idx[ser.id] || 0) + d, 0, ser.sheets.length - 1);
    A.flip();
    UI.Pad.render();
  };
  G.padGoto = function (v) {
    for (const ser of G.padSeries()) {
      const i = ser.sheets.indexOf(v);
      if (i >= 0) { G.pad.series = ser.id; G.pad.idx[ser.id] = i; A.flip(); UI.Pad.render(); return; }
    }
    const grey = v.startsWith('77');
    UI.toast(grey && !G.flags.greyPad ? 'There is no sheet ' + v + ' in the red pad.' : 'No sheet ' + v + ' in this pad.', 2600);
  };
  function curSheet() { const ser = G.padSeries().find(s => s.id === G.pad.series); return ser.sheets[G.pad.idx[ser.id] || 0]; }
  G.laySheet = function () {
    const id = curSheet();
    if (G.sheetState(id) !== 'ok') return;
    const p = page();
    p.sheet = id;
    A.paper(0.6);
    evaluate(p, true);
    UI.NP.render(); UI.Pad.render();
  };
  G.burnSheet = async function () {
    const id = curSheet(), p = page();
    if (!(p.sheet === id && p.result && p.result.ok)) return;
    A.sfx('burn', { gain: 0.7 });
    await UI.Pad.burn();
    G.burned[id] = true;
    G.flags['burned_' + id] = true;
    UI.Pad.render();
    UI.toast('Sheet ' + id + ' is ash.', 2000);
  };

  function evaluate(p, fresh) {
    const sheet = p.sheet;
    const typed = pageGroups(p);
    const msg = Object.values(G.messages).find(m => m.indicator === sheet && !m.activation);
    let count;
    if (msg) count = msg.groups.length;
    else { count = 0; typed.forEach((g, i) => { if (/\d/.test(g)) count = i + 1; }); }
    const groups = typed.slice(0, Math.max(1, count));
    if (!groups.some(g => /\d/.test(g))) { p.result = { html: '', verdict: 'Nothing written on this page yet.' }; return; }
    const dec = Cipher.decrypt(groups, sheet);
    const garb = U.esc(dec.text).replace(/·/g, '<span class="bad">·</span>');
    if (!msg) { p.result = { html: garb, verdict: 'Nothing resolves. This isn\'t the sheet these numbers were made with.' }; return; }
    let wrong = 0;
    msg.groups.forEach((g, i) => { for (let j = 0; j < 5; j++) if (typed[i][j] !== g[j]) wrong++; });
    const total = msg.groups.length * 5;
    const ind = p.cells.slice(0, 5).join('');
    const indNote = ind && ind !== sheet ? ' (Your first group says ' + ind + ', not ' + sheet + '.)' : '';
    if (wrong <= 3) {
      const was = p.result && p.result.ok;
      p.result = { ok: true, html: U.esc(msg.text), verdict: wrong ? 'A few digits are off, but it reads.' : 'It reads cleanly.' };
      if (!was) onRead(msg, p);
    } else if (wrong > total * 0.55) {
      p.result = { html: garb, verdict: 'It barely resolves. Most of the groups are missing or wrong — catch the next repeat, or use the tape.' + indNote };
    } else {
      p.result = { html: garb, verdict: 'Parts of it read. Some groups are wrong — compare them with the next repeat, or play the tape back.' + indNote };
    }
  }
  function onRead(msg, p) {
    if (G.read[msg.id]) return;
    G.read[msg.id] = true;
    A.sfx('stamp', { gain: 0.35 });
    const freq = msg.station === 'lullaby' ? FREQ.LULLABY : (msg.id === 'n3D' ? FREQ.DIRECTORATE : '');
    G.log.push({ head: 'NIGHT ' + G.night + ' · ' + (msg.id === 'n2s' ? '04:12 · (in my sleep)' : U.fmtTime(G.clock.t)) + ' · ' + freq + ' kHz · SHEET ' + msg.indicator, text: msg.text });
    // typewriter reveal
    const full = p.result.html;
    let n = 0;
    p.result.html = '';
    const iv = setInterval(() => {
      n += 1;
      p.result.html = U.esc(msg.text.slice(0, n));
      if (n % 2 === 0) A.sfx('type', { gain: 0.18, rate: U.rand(0.9, 1.1) });
      UI.NP.render();
      if (n >= msg.text.length) { clearInterval(iv); p.result.html = full; UI.NP.render(); UI.Pad.render(); }
    }, 55);
    UI.toast('Decoded. Logged in the folder.', 2600);
  }

  /* ================= telephone ================= */
  let phone = null;
  G.phoneCall = function (o) {
    return new Promise(res => {
      const tok = G.token;
      setTimeout(() => {
        if (tok !== G.token) { res(false); return; }
        phone = { onAnswer: o.onAnswer, res, rings: 0 };
        S.ringing = true; A.ring(true);
        phone.iv = setInterval(() => {
          if (!phone) return;
          phone.rings++;
          if (phone.rings >= (o.rings || 8) || tok !== G.token) { const p = phone; G.phoneStop(); p.res(false); }
        }, 4000);
      }, (o.delay || 0) * 1000);
    });
  };
  G.phoneStop = function () {
    if (phone) clearInterval(phone.iv);
    phone = null; S.ringing = false; A.ring(false);
  };
  async function answerPhone() {
    const p = phone;
    G.phoneStop();
    A.sfx('pickup', { gain: 0.7, pan: -0.3 });
    try { await p.onAnswer(); } catch (e) { /* ignore */ }
    p.res(true);
  }

  /* ================= receiver ================= */
  let lastDetent = 0;
  G.setFreq = function (f) {
    const nf = U.clamp(Math.round(f), BAND.min, BAND.max);
    if (nf === A.radio.freq) return;
    A.radio.freq = nf; S.freq = nf;
    const now = performance.now();
    if (now - lastDetent > 28) { A.detent(); lastDetent = now; }
  };
  G.setVolume = function (v) { A.setVolume(U.clamp(v, 0, 1)); S.vol = A.radio.vol; };
  G.togglePower = function () {
    S.radioOn = !S.radioOn;
    A.setPower(S.radioOn);
    A.sfx('switch', { gain: 0.6 });
    if (!S.radioOn && A.radio.tx) G.setTx(false);
  };
  G.plateClick = async function () {
    if (S.txOpen) { UI.toast('Hold <kbd>Space</kbd>, or press and hold the red key, to transmit.', 3000); return; }
    if (!G.flags.plateKnown) {
      await UI.caption('THE SCREWS ARE PAINTED OVER. VERA\'S TAPE SAYS *DO NOT ANSWER.*', { small: true });
      return;
    }
    for (let i = 0; i < 4; i++) A.sfx('detent', { gain: 0.7, delay: i * 0.4, rate: 0.55 });
    A.sfx('click', { gain: 0.5, delay: 1.8 });
    await U.wait(2000);
    S.txOpen = true; G.flags.txOpen = true;
    $('#ptt-hint').classList.remove('hidden');
    $('#howto-tx').classList.remove('hidden');
    await UI.caption('UNDER THE PLATE: A SWITCH, A LAMP, AND A *RED KEY.*', { small: true });
  };
  let txWarn = null;
  G.setTx = function (on) {
    if (on && (!S.txOpen || A.radio.tx)) return;
    if (on && !S.radioOn) { UI.toast('The receiver is off.'); return; }
    if (!on && !A.radio.tx) return;
    A.setTx(on); S.tx = on;
    A.sfx('switch', { gain: 0.5, rate: on ? 0.7 : 0.9 });
    clearTimeout(txWarn);
    if (on && !(G.finale && G.finale.active) && !G.flags['txWarned' + G.night]) {
      txWarn = setTimeout(async () => {
        if (!A.radio.tx) return;
        G.flags['txWarned' + G.night] = true;
        A.knock(3, { gain: 0.9 });
        await U.wait(1400);
        UI.say(['SOMEONE ON THE LANDING.', 'THEY HEARD *THAT.*'], { small: true });
      }, 2600);
    }
  };
  G.tape = function (cmd) {
    if (cmd === 'rec') { A.tapeRecord(); UI.deck('rec'); UI.toast('Recording what the receiver hears.', 1800); }
    if (cmd === 'stop') { A.tapeStop(); UI.deck('stop'); }
    if (cmd === 'play') {
      if (!A.tapePlay()) { UI.toast('The tape is blank. Press REC while she reads.', 2400); UI.deck('stop'); return; }
      UI.deck('play');
      A.tape.onEnd = () => UI.deck('stop');
    }
  };

  /* ================= desk interactions ================= */
  G.toggleLamp = function () {
    if (G.sleepWait) {
      S.lampTarget = 0;
      A.sfx('switch', { gain: 0.55, pan: 0.5 });
      const r = G.sleepWait; G.sleepWait = null; r();
      return;
    }
    S.lampTarget = S.lampTarget ? 0 : 1;
    A.sfx('switch', { gain: 0.55, pan: 0.5 });
  };
  G.waitSleep = function (text) {
    G.objective(text || 'Turn off the lamp and sleep.');
    G.flags.canSleep = true;
    return new Promise(res => { G.sleepWait = res; });
  };
  G.toggleBlinds = function () {
    S.blindsTarget = S.blindsTarget > 0.5 ? 0 : 1;
    A.sfx('paper2', { gain: 0.5, bp: { f0: 900, q: 0.5 }, rate: 0.7, pan: -0.5 });
    A.sfx('click', { gain: 0.3, pan: -0.5, delay: 0.4 });
    $('#blinds-btn').textContent = S.blindsTarget > 0.5 ? 'LOWER THE BLINDS' : 'RAISE THE BLINDS';
  };
  async function interact(id) {
    switch (id) {
      case 'radio': case 'recorder': case 'notepad':
        A.sfx('click', { gain: 0.15 });
        G.openView('listen'); break;
      case 'pad': A.flip(); G.openView('decode'); break;
      case 'folder': A.paper(0.5); G.openView('dossier'); break;
      case 'card': A.paper(0.5); G.unlock('vera_note', { silent: true }); G.openView('dossier', 'vera_note'); break;
      case 'photo': if (G.hooks.photo) G.hooks.photo(); break;
      case 'phone':
        if (phone) { answerPhone(); break; }
        if (G.hooks.phone) { G.hooks.phone(); break; }
        A.sfx('pickup', { gain: 0.5, pan: -0.3 });
        await UI.caption('THE LINE HUMS. NOBODY THERE.', { small: true });
        break;
      case 'window': G.openView('window'); if (G.hooks.window) G.hooks.window(); break;
      case 'lamp': G.toggleLamp(); break;
      case 'clock': UI.caption(U.fmtTime(G.clock.t) + '.', { small: true, hold: 1000 }); break;
      case 'calendar': UI.say(['DECEMBER 1991. VERA CROSSED OUT EVERY DAY UP TO THE 25TH.', 'THE 26TH IS CIRCLED. IN *RED.*'], { small: true }); break;
      case 'mug': UI.caption('COLD. I MADE IT AT MIDNIGHT.', { small: true }); break;
    }
  }

  G.openView = function (v, arg) { UI.open(v, arg); if (v === 'decode' && !G.flags.decodeHint) { G.flags.decodeHint = true; UI.toast('Flip to the sheet your first group names. Then <b>lay it under the page</b>.', 6000); } };
  G.closeView = function () {
    if (UI.view === 'pause') { resume(); return; }
    UI.close();
  };

  /* ================= settings ================= */
  G.setSetting = function (k, v) {
    G.settings[k] = v;
    U.store.set(SET_KEY, G.settings);
    applySettings();
  };
  function applySettings() {
    A.setMaster(G.settings.volume);
    S.reduceFlicker = !!G.settings.reduceFlicker;
    A.onCaption = G.settings.digitCaps ? (txt, id) => { if (/^\d$/.test(txt) && (UI.view === 'listen' || UI.view === 'desk')) UI.digitCaption(txt); } : null;
  }

  /* ================= nights ================= */
  async function startNight(n, opts) {
    G.token++;
    G.night = n;
    G.hooks = {};
    G.finale = null; G.finaleTick = null;
    G.sleepWait = null;
    G.phoneStop();
    UI.clearCaptions();
    resetNotebook();
    G.pad = { series: '402', idx: { 402: 0, 77: 0 } };
    G.pad.idx[402] = firstUsable(G.padSeries()[0]);
    const def = Story.nights[n];
    // stage
    Stations.setup(n);
    S.radioOn = false; A.setPower(false); A.setTx(false); S.tx = false;
    S.txOpen = !!G.flags.txOpen && n >= 4; if (!S.txOpen) G.flags.txOpen = false;
    $('#ptt-hint').classList.toggle('hidden', !S.txOpen);
    S.lampTarget = 1; S.lamp = 1; S.ringing = false; S.photoVisible = false; S.greyPad = !!G.flags.greyPad; S.noteVisible = false;
    S.flickerOn = false;
    A.setTension(0); A.heartbeat(false);
    A.tapeStop(); A.tape.len = 0; A.tape.events = []; A.tape.extra = n === 4 ? [{ rel: 1.4, name: 'z_goodnight', close: true, gain: 0.55 }] : null;
    UI.deck('stop');
    G.setFreq(n === 1 ? 4312 : A.radio.freq || 4312);
    G.clock = { t: def.start, running: true, hold: false, rate: 1 / 3, cap: n === 4 ? 6 * 60 : 4 * 60 + 50 };
    syncSceneNotepad();
    save();
    // night card
    UI.open('desk');
    UI.hud(false);
    UI.Fall.show(false);
    $('#howto-tx').classList.toggle('hidden', !S.txOpen);
    S.fadeTarget = 1; S.fade = 1;
    await showNightCard(n, def);
    UI.hud(true, n, def.date);
    A.setRoom(1);
    S.fadeTarget = 0;
    G.inNight = true;
    const tok = G.token;
    def.run(G).catch(e => { if (e !== CANCEL) console.error(e); });
    // the easter egg: whoever wanders the band finds her still calling Vera
    if (!G.flags.ghostHeard) {
      G.once(() => G.tunedTo(FREQ.GHOST, 1.5) && A.stations.ghost && A.stations.ghost.level > 0.2 && UI.view === 'listen', async () => {
        G.flags.ghostHeard = true;
        await U.wait(6000);
        if (!G.tunedTo(FREQ.GHOST, 2)) return;
        UI.say(['ANOTHER MUSIC BOX. SLOWER.', 'SHE IS CALLING *370.*', 'SHE IS STILL CALLING VERA.'], { small: true });
      });
    }
    return tok;
  }
  G.endNight = async function () {
    G.objective('');
    G.inNight = false;
    UI.open('desk');
    await U.wait(800);
    S.fadeTarget = 1;
    A.setRoom(0.2);
    await U.wait(2600);
    S.radioOn = false; A.setPower(false);
    A.clearStations();
    G.token++;
    if (G.night >= 4) return;
    await startNight(G.night + 1);
  };
  async function showNightCard(n, def) {
    const card = $('#night-card');
    card.innerHTML = '';
    card.append(U.el('div', 'tag-red', 'NIGHT ' + String(n).padStart(2, '0')),
      U.el('div', 'big cond', U.esc(def.date)),
      U.el('div', 'tape', 'FLAT 9-14 · ' + U.fmtTime(def.start)),
      U.el('div', 'mono dim', ['', 'Liberty Prospekt 6, ninth floor.', 'The second night.', 'Nobody to tell.', 'The last night.'][n]));
    $('#s-card').classList.remove('hidden');
    A.sfx('type', { gain: 0.3 });
    await U.wait(4200);
    $('#s-card').classList.add('hidden');
  }

  /* ================= endings ================= */
  G.finish = async function (id, lines, title, sub) {
    G.inNight = false;
    G.token++;
    UI.open('desk'); UI.hud(false); UI.clearCaptions();
    A.clearStations(); A.setRoom(0); A.setTension(0); A.heartbeat(false); G.phoneStop();
    $('#ptt-hint').classList.add('hidden');
    const seen = new Set(U.store.get(END_KEY, [])); seen.add(id); U.store.set(END_KEY, [...seen]);
    U.store.del(SAVE_KEY);
    $('#s-end').classList.remove('hidden');
    $('#end-final').classList.add('hidden');
    UI.Fall.show(true);
    // a faint carrier under the epilogue
    Stations.setup(5); Stations.lullaby.setMode('off');
    A.setPower(true); G.setFreq(6000); A.setVolume(0.35);
    await U.wait(1200);
    $('#end-kinetic').classList.remove('hidden');
    await UI.kinetic('#end-kinetic', lines, { wordMs: 120 });
    $('#end-kinetic').innerHTML = '';
    $('#end-kinetic').classList.add('hidden');
    A.setPower(false);
    const f = $('#end-final');
    f.innerHTML = '';
    f.append(U.el('div', 'tag-red', 'ENDING ' + seen.size + ' OF 3'), U.el('div', 'big cond', U.esc(title)), U.el('div', 'tape', U.esc(sub)));
    const thanks = U.el('div', 'mono dim', 'THANK YOU FOR LISTENING. GOODBYE.');
    const btn = U.el('button', 'btn', 'RETURN TO TITLE');
    btn.onclick = () => { $('#s-end').classList.add('hidden'); showTitle(); };
    f.append(thanks, btn);
    f.classList.remove('hidden');
  };

  /* ================= save ================= */
  function save() {
    U.store.set(SAVE_KEY, { night: G.night, name: G.name, first: G.first, flags: { answered: G.flags.answered, greyPad: G.flags.greyPad, phoneOpened: G.flags.phoneOpened, plateKnown: G.flags.plateKnown }, docs: G.docs, log: G.log, burned: G.burned, read: G.read });
  }
  function load(s) {
    G.name = s.name; G.first = s.first; G.flags = Object.assign({}, s.flags);
    G.docs = s.docs || []; G.docsNew = new Set(); G.log = s.log || []; G.burned = s.burned || {}; G.read = s.read || {};
    G.messages = {};
  }
  function fresh() {
    G.flags = {}; G.docs = []; G.docsNew = new Set(); G.log = []; G.burned = {}; G.read = {}; G.messages = {};
  }

  /* ================= main loop ================= */
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!G.paused) {
      G.realTime += dt;
      if (G.inNight && G.clock.running && !G.clock.hold) {
        const rate = G.clock.t >= 3 * 60 && G.clock.rate === 1 / 3 ? 1 / 6 : G.clock.rate;
        G.clock.t = Math.min(G.clock.cap, G.clock.t + dt * rate);
      }
      A.update(dt);
      if (G.finaleTick) G.finaleTick(dt);
      pumpWaiters();
    }
    S.freq = A.radio.freq; S.meter = A.meter; S.vol = A.radio.vol; S.tx = A.radio.tx;
    S.clock = U.fmtTime(G.clock.t);
    S.tapeMoving = A.tape.rec || A.tape.playing; S.recLed = A.tape.rec;
    Scene.frame(now);
    requestAnimationFrame(loop);
  }

  /* ================= input ================= */
  const canvas = $('#scene');
  canvas.addEventListener('pointermove', e => {
    if (UI.view !== 'desk' || !G.inNight) { S.hover = null; UI.tip(null); canvas.style.cursor = 'default'; return; }
    const h = Scene.hit(e.clientX, e.clientY);
    S.hover = h ? h.id : null;
    canvas.style.cursor = h ? 'pointer' : 'default';
    UI.tip(h ? (h.id === 'phone' && phone ? 'TELEPHONE · ANSWER' : h.label) : null, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => { S.hover = null; UI.tip(null); });
  canvas.addEventListener('click', e => {
    if (UI.view !== 'desk' || !G.inNight) return;
    const h = Scene.hit(e.clientX, e.clientY);
    if (h) { UI.tip(null); interact(h.id); }
  });

  window.addEventListener('keydown', e => {
    if (!G.inNight && UI.view !== 'pause') return;
    const v = UI.view;
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (e.key === 'Escape') { e.preventDefault(); if (v === 'desk') pause(); else G.closeView(); return; }
    if (e.code === 'Space' && !typing) {
      e.preventDefault();
      if (!e.repeat && S.txOpen && (v === 'desk' || v === 'listen')) G.setTx(true);
      return;
    }
    if (typing) return;
    if (v === 'listen' || v === 'decode') {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); G.typeDigit(e.key); return; }
      if (e.key === 'Backspace') { e.preventDefault(); G.backspace(); return; }
      if (e.key === 'Delete') { e.preventDefault(); G.del(); return; }
      if (e.key === 'Tab') { e.preventDefault(); G.tabGroup(e.shiftKey ? -1 : 1); return; }
    }
    if (v === 'listen') {
      const big = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') { e.preventDefault(); G.setFreq(A.radio.freq - big); }
      if (e.key === 'ArrowRight') { e.preventDefault(); G.setFreq(A.radio.freq + big); }
      if (e.key === 'ArrowUp') { e.preventDefault(); G.setFreq(A.radio.freq + 100); }
      if (e.key === 'ArrowDown') { e.preventDefault(); G.setFreq(A.radio.freq - 100); }
    }
    if (v === 'decode') {
      if (e.key === 'ArrowLeft') { e.preventDefault(); G.moveCursor(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); G.moveCursor(1); }
      if (e.key === 'ArrowUp') { e.preventDefault(); G.moveCursor(-30); }
      if (e.key === 'ArrowDown') { e.preventDefault(); G.moveCursor(30); }
      if (e.key === 'PageUp') { e.preventDefault(); G.padStep(-1); }
      if (e.key === 'PageDown') { e.preventDefault(); G.padStep(1); }
    }
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { if (G.inNight) e.preventDefault(); G.setTx(false); } });
  // buttons shouldn't keep focus: Space is the transmit key, not "click again"
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && G.inNight) b.blur(); });
  window.addEventListener('blur', () => G.setTx(false));

  function pause() {
    G.paused = true;
    UI.open('pause');
    if (A.ctx) A.ctx.suspend();
  }
  function resume() {
    G.paused = false;
    UI.close();
    A.resume();
  }
  $('#resume').onclick = resume;
  $('#quit').onclick = () => { G.paused = false; A.resume(); G.token++; G.inNight = false; G.phoneStop(); A.clearStations(); A.setPower(false); S.radioOn = false; UI.close(); UI.hud(false); UI.clearCaptions(); showTitle(); };

  /* ================= screens ================= */
  function showTitle() {
    G.inNight = false;
    UI.open('desk'); UI.hud(false); UI.objective('');
    document.body.classList.add('panel-open');
    S.fadeTarget = 0.35;
    // the band, faintly, behind the title
    Stations.setup(1);
    Stations.directorate.setMode('off');
    S.radioOn = true; A.setPower(true); A.setVolume(0.5); G.setFreq(5425);
    A.setRoom(0.6);
    UI.Fall.show(true);
    const s = U.store.get(SAVE_KEY, null);
    const menu = $('#title-menu');
    menu.innerHTML = '';
    const begin = U.el('button', 'btn big', s ? 'BEGIN AGAIN' : 'BEGIN');
    begin.onclick = () => { A.sfx('switch', { gain: 0.4 }); beginNew(); };
    menu.appendChild(begin);
    if (s) {
      const cont = U.el('button', 'btn big', 'CONTINUE · NIGHT ' + s.night);
      cont.onclick = () => { A.sfx('switch', { gain: 0.4 }); leaveTitle(); load(s); startNight(s.night); };
      menu.insertBefore(cont, begin);
    }
    const set = U.el('button', 'btn ghost', 'SETTINGS');
    set.onclick = () => { const b = $('#settings-title'); b.classList.toggle('hidden'); UI.Settings.render('#settings-title'); };
    menu.appendChild(set);
    const ends = U.store.get(END_KEY, []);
    $('#endings-seen').textContent = ends.length ? 'ENDINGS FOUND: ' + ends.length + ' / 3' : '';
    $('#s-title').classList.remove('hidden');
  }
  function leaveTitle() {
    $('#s-title').classList.add('hidden');
    UI.Fall.show(false);
    $('#settings-title').classList.add('hidden');
    document.body.classList.remove('panel-open');
    A.setPower(false); S.radioOn = false;
    A.clearStations();
  }
  async function beginNew() {
    leaveTitle();
    fresh();
    S.fadeTarget = 1;
    UI._skip = false;
    $('#s-intro').classList.remove('hidden');
    UI.Fall.show(true);
    // static and a far voice under the intro
    Stations.setup(1);
    S.radioOn = true; A.setPower(true); A.setVolume(0.55); G.setFreq(5430);
    await UI.kinetic('#kinetic', [
      { wait: 600 },
      { t: 'EVERY NIGHT, SOMEWHERE ON THE SHORTWAVE BAND,', hold: 600 },
      { t: 'A VOICE READS *NUMBERS.*', hold: 1500 },
      { t: 'NO NAME. NO MUSIC. NO EXPLANATION.', hold: 1300 },
      { t: 'ONLY THE PERSON IT IS MEANT FOR', hold: 400 },
      { t: '*KNOWS* WHAT THEY MEAN.', hold: 1800 },
      { tags: [{ t: '26 DECEMBER 1991', c: 'tag-red' }], hold: 900 },
      { t: 'THE SOVIET UNION CEASED TO EXIST.', hold: 1500 },
      { t: 'ITS STATIONS WERE SWITCHED OFF.', hold: 1300 },
      { t: 'ALL BUT *ONE.*', hold: 2200 }
    ], { wordMs: 150 });
    $('#s-intro').classList.add('hidden');
    UI.Fall.show(false);
    A.setPower(false); S.radioOn = false; A.clearStations();
    await lease();
    await startNight(1);
  }
  $('#skip-intro').onclick = () => { UI._skip = true; };

  function lease() {
    return new Promise(res => {
      const box = $('#lease');
      box.innerHTML =
        '<h3>ДОГОВОР НАЙМА · TENANCY AGREEMENT No. 1149</h3>' +
        '<div class="meta">HOUSING COMMITTEE, OKTYABRSKY DISTRICT · 13 JANUARY 1992</div>' +
        '<p>Flat 9-14, Block 6, Liberty Prospekt (formerly Lenin Prospekt), ninth floor. One room, kitchen, shared bath. Furnished: table, chair, lamp, radio receiver (fixed).</p>' +
        '<p>Previous tenant: SOKOLOVA V. I. Vacated 26.12.1991.</p>' +
        '<p>Allocation made directly by Department 4. No waiting list applies.</p>' +
        '<div class="sign-row"><span>Tenant, full name:</span><input id="lease-name" maxlength="28" autocomplete="off" spellcheck="false" placeholder="sign here"></div>' +
        '<div class="sign-row"><button class="btn" id="lease-sign">SIGN</button><span class="mono tiny" id="lease-err"></span></div>' +
        '<span class="stamp issued">ВЫДАНО · ISSUED</span>';
      $('#s-lease').classList.remove('hidden');
      const inp = $('#lease-name');
      setTimeout(() => inp.focus(), 300);
      inp.addEventListener('input', () => A.sfx('pencil', { gain: 0.25, bp: { f0: 3800, q: 0.8 } }));
      const sign = async () => {
        const raw = inp.value.trim();
        const clean = Cipher.clean(raw).replace(/[0-9]/g, '').trim();
        if (clean.replace(/\s/g, '').length < 2) { $('#lease-err').textContent = 'The clerk taps the line. A name, please.'; return; }
        G.name = clean.slice(0, 24);
        G.first = (clean.split(' ')[0] || clean).slice(0, 10);
        $('#lease-sign').disabled = true; inp.disabled = true;
        A.sfx('stamp', { gain: 0.9 });
        box.querySelector('.stamp.issued').classList.add('on');
        await U.wait(1700);
        $('#s-lease').classList.add('hidden');
        res();
      };
      $('#lease-sign').onclick = sign;
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') sign(); });
    });
  }

  /* ================= boot ================= */
  $('#click-start').onclick = async () => {
    $('#click-start').disabled = true;
    A.init(); A.resume();
    try {
      const sample = 'AБВ НЕ ОТВЕЧАТЬ ДЕКАБРЬ кГц 0123456789';
      await Promise.all(['600 12px "IBM Plex Mono"', '500 12px "IBM Plex Mono"', '700 12px "IBM Plex Mono"', '600 20px Caveat', '500 20px Caveat', '400 16px "Special Elite"', '700 20px "Barlow Condensed"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f, sample)));
      await document.fonts.ready;
    } catch (e) { /* fall back to system fonts */ }
    Scene.init(canvas);
    UI.NP.build();
    applySettings();
    A.setVolume(0.75);
    requestAnimationFrame(loop);
    $('#s-click').classList.add('hidden');
    showTitle();
  };
})();
