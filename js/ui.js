/* DEAD CARRIER — ui.js : captions, panels, the receiver close-up, notebook, pad, folder, window, screens */
(function () {
  'use strict';
  const $ = U.$, el = U.el;
  const A = window.AudioEngine;
  const UI = {};
  const G = () => window.G;

  /* ================= captions / hud ================= */
  const capQ = [];
  let capBusy = false;
  function words(text) {
    // *word* -> red
    return String(text).split(/\s+/).filter(Boolean).map(w => ({ w: w.replace(/\*/g, ''), red: w.includes('*') }));
  }
  UI.caption = function (text, opts) {
    return new Promise(res => { capQ.push({ text, opts: opts || {}, res }); pump(); });
  };
  UI.clearCaptions = function () {
    capQ.length = 0;
    $('#captions').innerHTML = '';
    capBusy = false;
  };
  async function pump() {
    if (capBusy || !capQ.length) return;
    capBusy = true;
    const { text, opts, res } = capQ.shift();
    const box = $('#captions');
    const d = el('div', 'cap' + (opts.small ? ' small' : ''));
    if (opts.sub) d.appendChild(el('span', 'sub', U.esc(opts.sub)));
    const ws = words(text);
    const spans = ws.map(o => { const s = el('span', 'w' + (o.red ? ' r' : ''), U.esc(o.w)); d.appendChild(s); return s; });
    box.innerHTML = ''; box.appendChild(d);
    requestAnimationFrame(() => d.classList.add('show'));
    const per = opts.instant ? 0 : (opts.wordMs || 140);
    for (const s of spans) { s.classList.add('on'); if (per) await U.wait(per); }
    const hold = opts.hold != null ? opts.hold : Math.max(1600, 900 + ws.length * 260);
    await U.wait(hold);
    d.classList.remove('show');
    await U.wait(450);
    if (d.parentNode) d.remove();
    capBusy = false;
    res();
    pump();
  }
  UI.say = async function (lines, opts) { for (const l of lines) await UI.caption(l, opts); };

  UI.objective = function (text) { $('#objective').textContent = text || ''; };
  UI.hud = function (show, night, date) {
    $('#hud').classList.toggle('hidden', !show);
    if (night != null) $('#hud-night').textContent = 'NIGHT ' + String(night).padStart(2, '0');
    if (date) $('#hud-date').textContent = date;
  };
  UI.toast = function (html, ms, cls) {
    const t = el('div', 't ' + (cls || 'tape small'), html);
    $('#toast').appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 500); }, ms || 2600);
  };
  UI.tip = function (label, x, y) {
    const t = $('#tip');
    if (!label) { t.classList.add('hidden'); return; }
    t.textContent = label; t.classList.remove('hidden');
    t.style.left = x + 'px'; t.style.top = y + 'px';
  };
  let dcTimer = null;
  UI.digitCaption = function (txt) {
    const d = $('#digitcap');
    d.classList.remove('hidden');
    const cur = d.textContent.length > 26 ? '' : d.textContent;
    d.textContent = (cur + ' ' + txt).trim();
    clearTimeout(dcTimer);
    dcTimer = setTimeout(() => { d.textContent = ''; d.classList.add('hidden'); }, 2200);
  };

  /* ================= views ================= */
  UI.view = 'desk';
  const VIEWS = { listen: '#v-listen', decode: '#v-decode', dossier: '#v-dossier', window: '#v-window', pause: '#v-pause' };
  UI.open = function (v, arg) {
    for (const k in VIEWS) $(VIEWS[k]).classList.add('hidden');
    UI.view = v;
    if (v === 'desk') { document.body.classList.remove('panel-open'); return; }
    document.body.classList.add('panel-open');
    $(VIEWS[v]).classList.remove('hidden');
    UI.tip(null);
    if (v === 'listen') { $('#np-slot-listen').appendChild(NP.el); NP.setMode('listen'); Radio.start(); }
    if (v === 'decode') { $('#np-slot-decode').appendChild(NP.el); NP.setMode('decode'); Pad.render(); }
    if (v === 'dossier') Dossier.render(arg);
    if (v === 'window') Win.start();
    if (v === 'pause') Settings.render('#settings-pause');
    NP.render();
  };
  UI.close = function () { UI.open('desk'); };
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) { A.sfx('click', { gain: 0.2 }); G().closeView(); } });

  /* ================= receiver close-up ================= */
  const Radio = {};
  UI.Radio = Radio;
  const RC = { cx: 520, cy: 352, r0: 172, r1: 240, a0: Math.PI * 1.11, a1: Math.PI * 1.89, kx: 520, ky: 392, kr: 104, fx: 860, fy: 430, fr: 50, vx: 1000, vy: 430, vr: 50 };
  let rcv, rg, rFace, drag = null, rRunning = false;
  function fAngle(f) { return U.lerp(RC.a0 + 0.04, RC.a1 - 0.04, (f - BAND.min) / (BAND.max - BAND.min)); }
  function angleF(a) { return BAND.min + (a - RC.a0 - 0.04) / (RC.a1 - RC.a0 - 0.08) * (BAND.max - BAND.min); }
  function buildFace() {
    rFace = Scene.mk(1400, 560);
    const g = rFace.getContext('2d');
    const { rr, rad, lin, screw, fbm } = Scene;
    g.fillStyle = '#121213'; g.fillRect(0, 0, 1400, 560);
    rr(g, 8, 8, 1384, 544, 14); g.fillStyle = lin(g, 0, 0, 1400, 560, [[0, '#38393b'], [1, '#232425']]); g.fill();
    const n = fbm(350, 140, 41, [[20, 0.5], [6, 0.35], [2, 0.3]]);
    g.save(); rr(g, 8, 8, 1384, 544, 14); g.clip(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.4; g.drawImage(n, 0, 0, 1400, 560); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // wear
    const r = U.seeded(5);
    for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(255,255,255,' + (0.02 + r() * 0.05) + ')'; g.lineWidth = 0.8; const x = r() * 1400, y = r() * 560; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 6); g.stroke(); }
    for (const [x, y] of [[34, 34], [1366, 34], [34, 526], [1366, 526]]) screw(g, x, y, 9);
    // dial bezel
    g.fillStyle = '#0d0d0e';
    g.beginPath(); g.arc(RC.cx, RC.cy, RC.r1 + 12, RC.a0 - 0.05, RC.a1 + 0.05); g.arc(RC.cx, RC.cy, RC.r0 - 12, RC.a1 + 0.05, RC.a0 - 0.05, true); g.closePath(); g.fill();
    g.fillStyle = '#26100e';
    g.beginPath(); g.arc(RC.cx, RC.cy, RC.r1, RC.a0, RC.a1); g.arc(RC.cx, RC.cy, RC.r0, RC.a1, RC.a0, true); g.closePath(); g.fill();
    // labels
    g.fillStyle = '#a49d8f'; g.font = '600 15px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    g.fillText('НАСТРОЙКА', RC.kx, 530);
    g.fillText('ТОЧНО', RC.fx, 506); g.fillText('ГРОМКОСТЬ', RC.vx, 506);
    g.fillText('СЕТЬ', 110, 420);
    g.font = '700 22px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillStyle = '#c9c1ae'; g.fillText('ИВОЛГА', 806, 352);
    g.font = '500 14px "IBM Plex Mono", monospace'; g.fillStyle = '#8f897c'; g.fillText('Р-417 · КВ · 3–10 МГц', 908, 352);
    // meter housing
    rr(g, 798, 52, 254, 156, 6); g.fillStyle = '#0b0b0b'; g.fill();
    rr(g, 806, 60, 238, 140, 4); g.fillStyle = '#7c766a'; g.fill();
    // counter housing
    rr(g, 798, 236, 254, 80, 6); g.fillStyle = '#0b0b0b'; g.fill();
    g.fillStyle = '#a49d8f'; g.font = '600 13px "IBM Plex Mono", monospace'; g.fillText('кГц', 1010, 304);
    // power switch plate + jewel socket
    rr(g, 80, 320, 60, 80, 6); g.fillStyle = '#161616'; g.fill();
    g.fillStyle = '#0e0e0e'; g.beginPath(); g.arc(110, 284, 18, 0, Math.PI * 2); g.fill();
    // speaker
    rr(g, 1082, 48, 286, 468, 10); g.fillStyle = '#19191a'; g.fill();
    for (let i = 0; i < 30; i++) { const y = 64 + i * 15; g.fillStyle = '#050505'; rr(g, 1100, y, 250, 8, 4); g.fill(); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(1104, y + 8, 242, 1); }
  }
  function drawPlate(g, open, tx) {
    const { rr, screw, rad } = Scene;
    if (!open) {
      rr(g, 46, 56, 236, 150, 6); g.fillStyle = '#434446'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.stroke();
      for (const [x, y] of [[62, 72], [266, 72], [62, 190], [266, 190]]) screw(g, x, y, 7);
      g.save(); g.translate(164, 132); g.rotate(-0.05);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-92, -22, 190, 50);
      g.fillStyle = '#d4c9a8'; g.fillRect(-96, -26, 190, 48);
      g.fillStyle = '#25211d'; g.font = '600 34px "Caveat", cursive'; g.textAlign = 'center'; g.fillText('НЕ ОТВЕЧАТЬ', -1, 10);
      g.restore();
    } else {
      rr(g, 46, 56, 236, 150, 6); g.fillStyle = '#080808'; g.fill();
      g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#b8b09e'; g.font = '600 13px "IBM Plex Mono", monospace'; g.textAlign = 'center';
      g.fillText('ПРД', 104, 84); g.fillText('KEY', 210, 84);
      // wiring
      g.strokeStyle = '#6b1e18'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 190); g.bezierCurveTo(90, 150, 140, 200, 180, 170); g.stroke();
      g.strokeStyle = '#8a8a7a'; g.beginPath(); g.moveTo(70, 196); g.bezierCurveTo(120, 170, 160, 210, 250, 186); g.stroke();
      // tx lamp
      g.fillStyle = tx ? '#ff3b20' : '#3a0d09'; g.beginPath(); g.arc(104, 130, 16, 0, Math.PI * 2); g.fill();
      if (tx) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rad(g, 104, 130, 0, 60, [[0, 'rgba(255,60,30,.8)'], [1, 'rgba(255,60,30,0)']]); g.fillRect(44, 70, 120, 120); g.globalCompositeOperation = 'source-over'; }
      // key
      g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(210, 138, 44, 0, Math.PI * 2); g.fill();
      g.fillStyle = rad(g, 200, tx ? 140 : 126, 4, 40, [[0, tx ? '#ff5a40' : '#c2261c'], [1, tx ? '#a3170e' : '#5e0f0a']]);
      g.beginPath(); g.arc(210, tx ? 140 : 136, 36, 0, Math.PI * 2); g.fill();
    }
  }
  function drawRadio(t) {
    const g = rg, S = Scene.S, st = G();
    g.drawImage(rFace, 0, 0);
    const on = S.glow;
    // dial glow
    if (on > 0.01) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.arc(RC.cx, RC.cy, RC.r1, RC.a0, RC.a1); g.arc(RC.cx, RC.cy, RC.r0, RC.a1, RC.a0, true); g.closePath();
      const fl = S.reduceFlicker ? 1 : 0.96 + 0.04 * Math.sin(t * 11);
      g.fillStyle = Scene.rad(g, RC.cx, RC.cy - 200, 20, 260, [[0, 'rgba(255,130,100,' + on * fl + ')'], [0.55, 'rgba(255,50,32,' + on * fl + ')'], [1, 'rgba(160,18,10,' + on * 0.9 + ')']]);
      g.fill();
      g.fillStyle = Scene.rad(g, RC.cx, RC.cy - 160, 0, 330, [[0, 'rgba(255,50,30,' + 0.22 * on + ')'], [1, 'rgba(255,50,30,0)']]);
      g.fillRect(RC.cx - 360, 0, 720, 560);
      g.fillStyle = 'rgba(255,90,50,' + 0.4 * on + ')'; g.fillRect(806, 60, 238, 140);
      g.fillStyle = Scene.rad(g, 110, 284, 0, 40, [[0, 'rgba(255,70,40,' + on + ')'], [1, 'rgba(255,50,20,0)']]); g.fillRect(60, 234, 100, 100);
      g.restore();
      // ticks + numbers
      g.strokeStyle = 'rgba(28,5,3,.85)'; g.fillStyle = 'rgba(28,5,3,.9)';
      for (let f = 3000; f <= 10000; f += 100) {
        const a = fAngle(f), big = f % 1000 === 0, mid = f % 500 === 0;
        const l = big ? 26 : mid ? 16 : 8;
        g.lineWidth = big ? 2.4 : 1.2;
        g.beginPath(); g.moveTo(RC.cx + Math.cos(a) * (RC.r1 - l), RC.cy + Math.sin(a) * (RC.r1 - l)); g.lineTo(RC.cx + Math.cos(a) * (RC.r1 - 2), RC.cy + Math.sin(a) * (RC.r1 - 2)); g.stroke();
      }
      g.font = '700 20px "IBM Plex Mono", monospace'; g.textAlign = 'center';
      for (let m = 3; m <= 10; m++) { const a = fAngle(m * 1000); g.fillText(String(m), RC.cx + Math.cos(a) * (RC.r0 + 22), RC.cy + Math.sin(a) * (RC.r0 + 22) + 7); }
      g.font = '600 11px "IBM Plex Mono", monospace'; g.fillText('МГц', RC.cx, RC.cy - RC.r0 + 44);
      // pointer
      const a = fAngle(S.freq);
      g.strokeStyle = 'rgba(15,3,2,.95)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(RC.cx + Math.cos(a) * (RC.r0 - 8), RC.cy + Math.sin(a) * (RC.r0 - 8)); g.lineTo(RC.cx + Math.cos(a) * (RC.r1 + 8), RC.cy + Math.sin(a) * (RC.r1 + 8)); g.stroke();
    }
    // meter
    g.strokeStyle = 'rgba(25,10,8,.85)'; g.fillStyle = 'rgba(25,10,8,.85)'; g.lineWidth = 2;
    const P = { x: 925, y: 214 };
    g.beginPath(); g.arc(P.x, P.y, 118, Math.PI * 1.24, Math.PI * 1.76); g.stroke();
    const lab = ['1', '3', '5', '7', '9', '+20', '+40'];
    g.font = '600 13px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.24 + 0.52 * i / 6);
      g.beginPath(); g.moveTo(P.x + Math.cos(a) * 118, P.y + Math.sin(a) * 118); g.lineTo(P.x + Math.cos(a) * 128, P.y + Math.sin(a) * 128); g.stroke();
      g.fillStyle = i >= 5 ? 'rgba(140,20,12,.9)' : 'rgba(25,10,8,.85)';
      g.fillText(lab[i], P.x + Math.cos(a) * 142, P.y + Math.sin(a) * 142 + 5);
    }
    g.fillStyle = 'rgba(25,10,8,.7)'; g.font = '700 16px "IBM Plex Mono", monospace'; g.fillText('S', P.x, P.y - 40);
    const ma = Math.PI * (1.24 + 0.52 * U.clamp(S.meter, 0, 1.05));
    g.strokeStyle = '#140705'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(P.x + Math.cos(ma) * 134, P.y + Math.sin(ma) * 134); g.stroke();
    // counter
    const fs = String(Math.round(S.freq)).padStart(4, '0');
    g.font = '600 46px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    for (let i = 0; i < 4; i++) {
      const x = 812 + i * 48;
      g.fillStyle = Scene.lin(g, 0, 246, 0, 306, [[0, '#060606'], [0.5, '#262626'], [1, '#060606']]); g.fillRect(x, 246, 42, 60);
      g.fillStyle = on > 0.05 ? '#efe6d2' : '#7d776b'; g.fillText(fs[i], x + 21, 293);
    }
    // knobs
    Scene.knob(g, RC.kx, RC.ky, RC.kr, S.freq / 37, true);
    Scene.knob(g, RC.fx, RC.fy, RC.fr, S.freq / 3, false);
    Scene.knob(g, RC.vx, RC.vy, RC.vr, -2.4 + S.vol * 4.8, false);
    // power toggle
    g.fillStyle = '#0a0a0a'; Scene.rr(g, 100, 336, 20, 48, 6); g.fill();
    g.fillStyle = Scene.lin(g, 96, 0, 124, 0, [[0, '#6e6a62'], [0.5, '#c9c3b6'], [1, '#6e6a62']]);
    Scene.rr(g, 98, S.radioOn ? 326 : 358, 24, 34, 8); g.fill();
    g.fillStyle = '#a49d8f'; g.font = '600 11px "IBM Plex Mono", monospace'; g.fillText('ВКЛ', 110, 316); g.fillText('ВЫКЛ', 110, 412 - 0);
    drawPlate(g, S.txOpen, S.tx);
    // film
    Scene.film(g, t, 1400, 560, 0.1);
  }
  Radio.start = function () {
    if (!rcv) {
      rcv = $('#radio'); rg = rcv.getContext('2d');
      buildFace();
      rcv.addEventListener('pointerdown', rDown);
      window.addEventListener('pointermove', rMove);
      window.addEventListener('pointerup', rUp);
      rcv.addEventListener('wheel', rWheel, { passive: false });
    }
    if (!rRunning) { rRunning = true; requestAnimationFrame(rLoop); }
  };
  function rLoop(now) {
    if (UI.view !== 'listen') { rRunning = false; return; }
    drawRadio(now / 1000);
    requestAnimationFrame(rLoop);
  }
  function rPos(e) {
    const b = rcv.getBoundingClientRect();
    const s = Math.min(b.width / 1400, b.height / 560);
    const ox = (b.width - 1400 * s) / 2, oy = (b.height - 560 * s) / 2;
    return [(e.clientX - b.left - ox) / s, (e.clientY - b.top - oy) / s];
  }
  function region(x, y) {
    const d = (cx, cy) => Math.hypot(x - cx, y - cy);
    if (x > 46 && x < 282 && y > 56 && y < 206) {
      if (Scene.S.txOpen && d(210, 138) < 46) return 'key';
      return 'plate';
    }
    if (x > 76 && x < 146 && y > 300 && y < 420) return 'power';
    if (d(RC.kx, RC.ky) < RC.kr + 6) return 'tune';
    if (d(RC.fx, RC.fy) < RC.fr + 8) return 'fine';
    if (d(RC.vx, RC.vy) < RC.vr + 8) return 'vol';
    const dd = d(RC.cx, RC.cy), a = Math.atan2(y - RC.cy, x - RC.cx) + (y < RC.cy ? 0 : 0);
    const aa = a < 0 ? a + Math.PI * 2 : a;
    if (dd > RC.r0 - 14 && dd < RC.r1 + 14 && aa > RC.a0 && aa < RC.a1) return 'scale';
    return null;
  }
  function rDown(e) {
    const [x, y] = rPos(e);
    const r = region(x, y);
    if (!r) return;
    e.preventDefault();
    if (r === 'power') { G().togglePower(); return; }
    if (r === 'plate') { G().plateClick(); return; }
    if (r === 'key') { G().setTx(true); drag = { r: 'key' }; return; }
    if (r === 'scale') { drag = { r }; scaleSet(x, y); return; }
    const c = r === 'tune' ? [RC.kx, RC.ky] : r === 'fine' ? [RC.fx, RC.fy] : [RC.vx, RC.vy];
    drag = { r, c, a: Math.atan2(y - c[1], x - c[0]), acc: 0 };
    rcv.style.cursor = 'grabbing';
  }
  function scaleSet(x, y) {
    let a = Math.atan2(y - RC.cy, x - RC.cx); if (a < 0) a += Math.PI * 2;
    G().setFreq(Math.round(angleF(U.clamp(a, RC.a0, RC.a1)) / 10) * 10);
  }
  function rMove(e) {
    if (!rcv) return;
    const [x, y] = rPos(e);
    if (!drag) {
      const r = region(x, y);
      rcv.style.cursor = r === 'tune' || r === 'fine' || r === 'vol' ? 'grab' : r ? 'pointer' : 'default';
      return;
    }
    if (drag.r === 'scale') { scaleSet(x, y); return; }
    if (drag.r === 'key') return;
    const a = Math.atan2(y - drag.c[1], x - drag.c[0]);
    let da = a - drag.a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
    drag.a = a;
    if (drag.r === 'vol') { G().setVolume(Scene.S.vol + da / 4.8); return; }
    const speed = Math.abs(da);
    const k = drag.r === 'fine' ? 3 : (speed > 0.12 ? 120 : speed > 0.05 ? 45 : 16);
    drag.acc += da * k;
    const step = drag.acc > 0 ? Math.floor(drag.acc) : Math.ceil(drag.acc);
    if (step) { drag.acc -= step; G().setFreq(Scene.S.freq + step); }
  }
  function rUp() {
    if (drag && drag.r === 'key') G().setTx(false);
    drag = null;
    if (rcv) rcv.style.cursor = 'grab';
  }
  function rWheel(e) {
    e.preventDefault();
    const [x, y] = rPos(e);
    const r = region(x, y);
    const dir = e.deltaY > 0 ? -1 : 1;
    if (r === 'vol') G().setVolume(Scene.S.vol + dir * 0.05);
    else if (r === 'tune') G().setFreq(Scene.S.freq + dir * 5);
    else if (r === 'scale') G().setFreq(Scene.S.freq + dir * 50);
    else G().setFreq(Scene.S.freq + dir);
  }

  /* tape deck buttons */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tape]');
    if (!b) return;
    A.sfx('switch', { gain: 0.35, pan: 0.3 });
    G().tape(b.dataset.tape);
  });
  UI.deck = function (state) {
    const s = $('#deck-state');
    s.textContent = state.toUpperCase(); s.classList.toggle('rec', state === 'rec');
    $('.deck-win').classList.toggle('spin', state !== 'stop');
  };

  /* ================= notebook ================= */
  const NP = { el: null, mode: 'listen' };
  UI.NP = NP;
  NP.build = function () {
    const n = el('div', 'notepad');
    n.innerHTML = '<div class="np-top"><span class="np-title"></span><span class="np-date"></span></div>' +
      '<div class="np-indrow"><label>ИНД. / SHEET</label><div class="np-ind"></div><span class="np-note"></span></div>' +
      '<div class="np-grid"></div>' +
      '<div class="np-out"><div class="label">PLAIN TEXT</div><div class="text"></div><div class="verdict"></div></div>' +
      '<div class="np-bar"><button data-np="prev">◀</button><span class="np-pg"></span><button data-np="next">▶</button><span class="sp"></span><button data-np="new">NEW PAGE</button><button data-np="erase">ERASE PAGE</button></div>';
    NP.el = n;
    const mkGroup = (slot, label) => {
      const g = el('div', 'grp');
      if (label) g.appendChild(el('span', 'n', label));
      const row = el('div', 'row'), k = el('div', 'row k'), p = el('div', 'row p');
      for (let i = 0; i < 5; i++) {
        const c = el('span', 'c'); c.dataset.i = slot * 5 + i; row.appendChild(c);
        k.appendChild(el('span', 'c')); p.appendChild(el('span', 'c'));
      }
      g.append(row, k, p);
      return g;
    };
    n.querySelector('.np-ind').appendChild(mkGroup(0, ''));
    const grid = n.querySelector('.np-grid');
    for (let i = 1; i <= 18; i++) grid.appendChild(mkGroup(i, String(i)));
    n.addEventListener('pointerdown', e => {
      const c = e.target.closest('.c[data-i]');
      if (c) { G().np.cursor = +c.dataset.i; NP.render(); }
    });
    n.addEventListener('click', e => {
      const b = e.target.closest('[data-np]');
      if (!b) return;
      G().npAction(b.dataset.np, b);
    });
    return n;
  };
  NP.setMode = function (m) { NP.mode = m; };
  NP.render = function () {
    const st = G(); if (!st || !NP.el) return;
    const np = st.np, page = np.pages[np.cur];
    const n = NP.el;
    n.classList.toggle('locked', !!page.locked);
    n.classList.toggle('laid', !!page.sheet && NP.mode === 'decode');
    n.querySelector('.np-title').textContent = page.title || '';
    n.querySelector('.np-date').textContent = page.date || '';
    n.querySelector('.np-pg').textContent = 'PAGE ' + (np.cur + 1) + ' / ' + np.pages.length;
    n.querySelector('.np-note').textContent = page.note || '';
    const cells = n.querySelectorAll('.c[data-i]');
    cells.forEach(c => {
      const i = +c.dataset.i;
      const v = page.cells[i] || '';
      if (c.textContent !== v) { c.textContent = v; if (v) { c.classList.remove('wrote'); void c.offsetWidth; c.classList.add('wrote'); } }
      c.classList.toggle('cur', i === np.cursor && !page.locked);
    });
    // worksheet rows
    if (page.sheet && NP.mode === 'decode') {
      const keys = Cipher.sheet(page.sheet);
      const groups = n.querySelectorAll('.np-grid .grp');
      groups.forEach((g, gi) => {
        const kc = g.querySelectorAll('.k .c'), pc = g.querySelectorAll('.p .c');
        const cg = page.cells.slice(5 + gi * 5, 10 + gi * 5);
        const key = keys[gi] || '';
        const has = cg.some(Boolean);
        for (let j = 0; j < 5; j++) {
          kc[j].textContent = has ? key[j] : '';
          pc[j].textContent = has ? (cg[j] ? String((+cg[j] - +key[j] + 10) % 10) : '·') : '';
        }
      });
      const out = n.querySelector('.np-out');
      const r = page.result || {};
      out.querySelector('.text').innerHTML = r.html || '';
      out.querySelector('.verdict').textContent = r.verdict || '';
    }
    const cur = n.querySelector('.c.cur');
    if (cur && NP.mode && n.scrollHeight > n.clientHeight) cur.scrollIntoView({ block: 'nearest' });
  };

  /* ================= one-time pad ================= */
  const Pad = {};
  UI.Pad = Pad;
  Pad.render = function () {
    const st = G();
    const tabs = $('#pv-tabs');
    tabs.innerHTML = '';
    for (const s of st.padSeries()) {
      const b = el('button', 's' + s.id + (st.pad.series === s.id ? ' on' : ''), 'СЕРИЯ ' + s.id);
      b.onclick = () => { st.pad.series = s.id; A.flip(); Pad.render(); };
      tabs.appendChild(b);
    }
    const ser = st.padSeries().find(s => s.id === st.pad.series);
    const id = ser.sheets[st.pad.idx[ser.id] || 0];
    const sh = $('#pv-sheet');
    sh.className = 'pv-sheet' + (ser.id === '77' ? ' grey' : '');
    const state = st.sheetState(id);
    let html = '<div class="pv-head"><span>' + (ser.id === '77' ? 'СЕРИЯ 77 · ДИРЕКЦИЯ' : 'СЕРИЯ 402 · ЭКЗ. 2') + '</span><span class="num">' + id + '</span></div><div class="pv-body">';
    const keys = Cipher.sheet(id);
    for (let i = 0; i < 60; i++) html += '<span>' + keys[i] + '</span>';
    html += '</div>';
    if (state === 'torn') html += '<div class="pv-torn"><div class="stub"></div>SHEET ' + id + ' · TORN OUT<span class="tiny">used, and destroyed, before you came</span></div>';
    if (state === 'burned') html += '<div class="pv-burned">SHEET ' + id + ' · BURNED</div>';
    sh.innerHTML = html;
    $('#pv-goto').value = '';
    $('#pv-goto').placeholder = id;
    const page = st.np.pages[st.np.cur];
    $('#pv-lay').disabled = state !== 'ok';
    $('#pv-lay').textContent = page.sheet === id ? 'SHEET ' + id + ' IS UNDER THIS PAGE' : 'LAY SHEET ' + id + ' UNDER THE PAGE';
    $('#pv-burn').classList.toggle('hidden', !(page.sheet === id && page.result && page.result.ok && state === 'ok'));
    if (!$('#board').firstChild) Pad.board();
  };
  Pad.board = function () {
    const B = Cipher.BOARD;
    let h = '<table><tr><th></th>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => '<th>' + i + '</th>').join('') + '</tr>';
    h += '<tr><th></th>' + B.top.map(c => '<td>' + (c || '') + '</td>').join('') + '</tr>';
    h += '<tr><th>2</th>' + B.row2.map(c => '<td>' + c + '</td>').join('') + '</tr>';
    h += '<tr><th>6</th>' + B.row6.map(c => '<td>' + c + '</td>').join('') + '</tr></table>';
    $('#board').innerHTML = h;
  };
  Pad.burn = function () {
    const sh = $('#pv-sheet');
    sh.classList.add('burning');
    return U.wait(2300).then(() => sh.classList.remove('burning'));
  };
  $('#pv-prev').onclick = () => G().padStep(-1);
  $('#pv-next').onclick = () => G().padStep(1);
  $('#pv-lay').onclick = () => G().laySheet();
  $('#pv-burn').onclick = () => G().burnSheet();
  $('#pv-goto').addEventListener('input', e => {
    const v = e.target.value.replace(/\D/g, '');
    e.target.value = v;
    if (v.length === 5) G().padGoto(v);
  });
  $('#to-decode').onclick = () => { A.paper(0.4); G().openView('decode'); };

  /* ================= dossier ================= */
  const Dossier = {};
  UI.Dossier = Dossier;
  Dossier.render = function (sel) {
    const st = G();
    const list = $('#ds-list');
    list.innerHTML = '';
    const docs = st.docs;
    if (sel) st.dossierSel = sel;
    if (!st.dossierSel || (st.dossierSel !== 'log' && !docs.includes(st.dossierSel))) st.dossierSel = docs[docs.length - 1] || 'log';
    list.appendChild(el('div', 'head', 'В. СОКОЛОВА · FOLDER'));
    for (const id of docs) {
      const d = Story.docs[id];
      const b = el('button', st.dossierSel === id ? 'on' : '', U.esc(d.title) + (st.docsNew.has(id) ? '<span class="new">NEW</span>' : ''));
      b.onclick = () => { st.dossierSel = id; A.paper(0.35); Dossier.render(); };
      list.appendChild(b);
    }
    list.appendChild(el('div', 'head', 'YOUR NOTES'));
    const lb = el('button', st.dossierSel === 'log' ? 'on' : '', 'Decoded messages (' + st.log.length + ')');
    lb.onclick = () => { st.dossierSel = 'log'; A.paper(0.3); Dossier.render(); };
    list.appendChild(lb);
    const doc = $('#ds-doc');
    doc.innerHTML = '';
    if (st.dossierSel === 'log') {
      const d = el('div', 'doc log');
      d.innerHTML = '<div class="meta">MESSAGES YOU HAVE DECODED</div>' + (st.log.length ? st.log.map(e => '<div class="entry"><div class="h">' + U.esc(e.head) + '</div><div class="t">' + U.esc(e.text) + '</div></div>').join('') : '<p class="dim">Nothing yet.</p>');
      doc.appendChild(d);
    } else {
      const d = Story.docs[st.dossierSel];
      const node = d.render(st);
      doc.appendChild(node);
      st.docsNew.delete(st.dossierSel);
      st.onDocRead(st.dossierSel);
    }
  };

  /* ================= window ================= */
  const Win = {};
  UI.Win = Win;
  let wcv, wg, wRun = false, wLast = 0;
  Win.start = function () {
    if (!wcv) { wcv = $('#wincv'); wg = wcv.getContext('2d'); }
    $('#blinds-btn').textContent = Scene.S.blindsTarget > 0.5 ? 'LOWER THE BLINDS' : 'RAISE THE BLINDS';
    if (!wRun) { wRun = true; wLast = performance.now(); requestAnimationFrame(wLoop); }
  };
  function wLoop(now) {
    if (UI.view !== 'window') { wRun = false; return; }
    const dt = Math.min(0.05, (now - wLast) / 1000); wLast = now;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (wcv.width !== W || wcv.height !== H) { wcv.width = W; wcv.height = H; }
    const g = wg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const P = Scene.PANE;
    const s = Math.max(W / P.w, H / P.h) * 1.08;
    const ox = (W - P.w * s) / 2, oy = (H - P.h * s) / 2 - H * 0.03;
    g.save(); g.translate(ox, oy);
    // zoom toward the red window a little
    Scene.drawExterior(g, P.w * s, P.h * s, now / 1000, 0);
    g.restore();
    // frame silhouettes
    g.fillStyle = '#0b0b0c';
    g.fillRect(ox + (462 - P.x) * s, 0, 16 * s, H);
    g.fillRect(0, oy + (188 - P.y) * s, W, 14 * s);
    // blinds
    const open = Scene.S.blinds;
    const rail = (1 - open) * H;
    for (let y = 0; y < rail; y += 26 * dpr) {
      g.fillStyle = Scene.lin(g, 0, y, 0, y + 19 * dpr, [[0, '#1c1d20'], [0.6, '#111214'], [1, '#08090a']]); g.fillRect(0, y, W, 19 * dpr);
      g.fillStyle = 'rgba(170,180,195,.10)'; g.fillRect(0, y, W, 1.5 * dpr);
    }
    if (open > 0.02) { g.fillStyle = '#0d0d0e'; g.fillRect(0, 0, W, 30 * dpr * open); }
    // glass reflections + the room behind you, faint
    g.fillStyle = 'rgba(255,230,200,' + (0.025 * Scene.S.lamp) + ')'; g.fillRect(0, 0, W, H);
    Scene.film(g, now / 1000, W, H, 0.18);
    requestAnimationFrame(wLoop);
  }
  $('#blinds-btn').onclick = () => G().toggleBlinds();

  /* ================= settings ================= */
  const Settings = {};
  UI.Settings = Settings;
  Settings.render = function (sel) {
    const st = G(), box = $(sel);
    box.innerHTML = '';
    const vol = el('label', '', 'VOLUME <input type="range" min="0" max="1" step="0.01">');
    const v = vol.querySelector('input'); v.value = st.settings.volume;
    v.oninput = () => st.setSetting('volume', +v.value);
    const caps = el('label', '', '<input type="checkbox"> SHOW SPOKEN DIGITS (hearing assist, makes it easier)');
    const c = caps.querySelector('input'); c.checked = st.settings.digitCaps;
    c.onchange = () => st.setSetting('digitCaps', c.checked);
    const fl = el('label', '', '<input type="checkbox"> REDUCE FLICKER');
    const f = fl.querySelector('input'); f.checked = st.settings.reduceFlicker;
    f.onchange = () => st.setSetting('reduceFlicker', f.checked);
    box.append(vol, caps, fl);
  };

  /* ================= waterfall (spectrogram strip) ================= */
  const Fall = {};
  UI.Fall = Fall;
  let fcv, fg, fRun = false, fData;
  Fall.show = function (on) {
    if (!fcv) { fcv = $('#waterfall'); fg = fcv.getContext('2d'); }
    fcv.classList.toggle('hidden', !on);
    if (on && !fRun) { fRun = true; requestAnimationFrame(fLoop); }
  };
  function fLoop() {
    if (fcv.classList.contains('hidden')) { fRun = false; return; }
    const an = A.analyser;
    const W = Math.round(fcv.clientWidth), H = Math.round(fcv.clientHeight);
    if (fcv.width !== W || fcv.height !== H) { fcv.width = W; fcv.height = H; }
    if (an) {
      if (!fData) fData = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(fData);
      const step = 3;
      fg.globalCompositeOperation = 'copy';
      fg.drawImage(fcv, -step, 0);
      fg.globalCompositeOperation = 'source-over';
      fg.clearRect(W - step, 0, step, H);
      const bins = Math.floor(fData.length * 0.42);
      for (let y = 0; y < H; y += 2) {
        const b = Math.floor((1 - y / H) * bins);
        const e = Math.pow(fData[b] / 255, 2.4);
        if (e < 0.015) continue;
        const gg = Math.max(0, e - 0.6) * 500;
        fg.fillStyle = 'rgba(255,' + (gg * 0.6 | 0) + ',' + (gg * 0.5 | 0) + ',' + Math.min(1, e * 1.7).toFixed(3) + ')';
        fg.fillRect(W - step, y, step, 2);
      }
      fg.globalCompositeOperation = 'destination-out';
      fg.fillStyle = 'rgba(0,0,0,.025)'; fg.fillRect(0, 0, W, H);
      fg.globalCompositeOperation = 'source-over';
    }
    requestAnimationFrame(fLoop);
  }

  /* ================= kinetic text screens ================= */
  UI.kinetic = async function (container, lines, opts) {
    const o = opts || {};
    const box = typeof container === 'string' ? $(container) : container;
    box.innerHTML = '';
    for (const L of lines) {
      if (UI._skip) break;
      if (L.clear) { box.innerHTML = ''; continue; }
      if (L.wait) { await U.wait(L.wait); continue; }
      if (L.tags) {
        const t = el('div', 'tags');
        for (const tg of L.tags) t.appendChild(el('span', tg.c, U.esc(tg.t)));
        box.appendChild(t);
        A.sfx('type', { gain: 0.25 });
        await U.wait(L.hold || 700);
        continue;
      }
      if (L.stamp) {
        const s = el('span', 'stamp', U.esc(L.stamp)); box.appendChild(s);
        A.sfx('stamp', { gain: 0.6 });
        await U.wait(L.hold || 1200);
        continue;
      }
      const line = el('div', 'line');
      const ws = words(L.t);
      const spans = ws.map(w => { const s = el('span', 'w' + (w.red ? ' r' : ''), U.esc(w.w)); line.appendChild(s); return s; });
      box.appendChild(line);
      for (const s of spans) { s.classList.add('on'); if (o.tick) A.sfx('detent', { gain: 0.08 }); await U.wait(L.wordMs || o.wordMs || 170); }
      await U.wait(L.hold != null ? L.hold : 1400);
      if (L.keep !== true) { line.style.transition = 'opacity .5s'; line.style.opacity = '0'; await U.wait(500); line.remove(); }
    }
  };

  /* ================= class photograph (procedural) ================= */
  UI.classPhoto = function () {
    const W = 1200, H = 800, IN = 34;
    const { lin, rad, mk, fbm } = Scene;
    const r = U.seeded(1968);
    // 1. the scene in the print (gets softened and toned afterwards)
    const p = mk(W, H), g = p.getContext('2d');
    g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#8f8b84'], [0.62, '#a19c94'], [0.63, '#6f6b65'], [1, '#55524d']]);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { // tall dormitory windows, blown out
      const x = 60 + i * 200;
      g.fillStyle = '#d8d4cc'; g.fillRect(x, 40, 110, 230);
      g.fillStyle = '#9c978f'; g.fillRect(x + 52, 40, 6, 230); g.fillRect(x, 120, 110, 5);
    }
    g.fillStyle = 'rgba(40,38,35,.35)'; g.fillRect(0, 290, W, 6);
    const kids = [];
    const rows = [{ y: 312, n: 12, s: 0.8 }, { y: 420, n: 12, s: 0.9 }, { y: 538, n: 11, s: 1.0 }];
    rows.forEach((row, ri) => {
      for (let i = 0; i < row.n; i++) {
        const x = 110 + (i + (row.n === 11 ? 0.5 : 0)) * (900 / 11) + (r() - 0.5) * 10;
        kids.push({ x, y: row.y + (r() - 0.5) * 8, s: row.s * (0.92 + r() * 0.14), ri, i, cloth: 30 + r() * 34, skin: 150 + r() * 26, hair: 24 + r() * 36, girl: r() < 0.5, collar: r() < 0.7, tilt: (r() - 0.5) * 0.12 });
      }
    });
    for (const k of kids) {
      const { x, y, s } = k;
      // body + shoulders
      const c = k.cloth | 0;
      g.fillStyle = 'rgb(' + c + ',' + c + ',' + c + ')';
      g.beginPath();
      g.moveTo(x - 44 * s, y + 170 * s);
      g.bezierCurveTo(x - 46 * s, y + 70 * s, x - 36 * s, y + 46 * s, x - 10 * s, y + 38 * s);
      g.lineTo(x + 10 * s, y + 38 * s);
      g.bezierCurveTo(x + 36 * s, y + 46 * s, x + 46 * s, y + 70 * s, x + 44 * s, y + 170 * s);
      g.fill();
      if (k.collar) { g.fillStyle = '#c4bfb5'; g.beginPath(); g.moveTo(x - 15 * s, y + 38 * s); g.lineTo(x, y + 58 * s); g.lineTo(x + 15 * s, y + 38 * s); g.lineTo(x + 6 * s, y + 36 * s); g.lineTo(x, y + 44 * s); g.lineTo(x - 6 * s, y + 36 * s); g.fill(); }
      // neck + head
      const sk = k.skin | 0;
      g.fillStyle = 'rgb(' + (sk - 20) + ',' + (sk - 20) + ',' + (sk - 20) + ')'; g.fillRect(x - 7 * s, y + 18 * s, 14 * s, 22 * s);
      g.save(); g.translate(x, y); g.rotate(k.tilt);
      g.fillStyle = rad(g, -4 * s, -4 * s, 2 * s, 28 * s, [[0, 'rgb(' + sk + ',' + sk + ',' + sk + ')'], [1, 'rgb(' + (sk - 45) + ',' + (sk - 45) + ',' + (sk - 45) + ')']]);
      g.beginPath(); g.ellipse(0, 0, 20 * s, 25 * s, 0, 0, Math.PI * 2); g.fill();
      // features: just shadows, the way an old print loses them
      g.fillStyle = 'rgba(30,28,26,.5)';
      g.beginPath(); g.ellipse(-7 * s, -1 * s, 3.2 * s, 2.2 * s, 0, 0, Math.PI * 2); g.ellipse(7 * s, -1 * s, 3.2 * s, 2.2 * s, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(40,36,34,.3)'; g.fillRect(-5 * s, 11 * s, 10 * s, 1.6 * s);
      // hair
      const hc = k.hair | 0;
      g.fillStyle = 'rgb(' + hc + ',' + hc + ',' + hc + ')';
      g.beginPath(); g.ellipse(0, -10 * s, 21.5 * s, 17 * s, 0, Math.PI * 1.02, Math.PI * 1.98); g.fill();
      g.fillRect(-21 * s, -12 * s, 5 * s, 14 * s); g.fillRect(16 * s, -12 * s, 5 * s, 14 * s);
      if (k.girl) { // a white bow
        g.fillStyle = '#dcd8d0';
        g.beginPath(); g.ellipse(-11 * s, -27 * s, 12 * s, 8 * s, -0.4, 0, Math.PI * 2); g.ellipse(11 * s, -27 * s, 12 * s, 8 * s, 0.4, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    // the governess at the end of the row
    g.fillStyle = '#2b2927';
    g.beginPath(); g.moveTo(1060, 800); g.bezierCurveTo(1058, 420, 1070, 360, 1102, 352); g.lineTo(1138, 352); g.bezierCurveTo(1170, 360, 1180, 420, 1178, 800); g.fill();
    g.fillStyle = '#c4bfb5'; g.beginPath(); g.moveTo(1104, 352); g.lineTo(1120, 372); g.lineTo(1136, 352); g.fill();
    g.fillStyle = rad(g, 1114, 304, 4, 36, [[0, '#a8a39b'], [1, '#6d6964']]);
    g.beginPath(); g.ellipse(1120, 310, 25, 31, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e2c29'; g.beginPath(); g.ellipse(1120, 296, 27, 20, 0, Math.PI * 1.03, Math.PI * 1.97); g.fill();
    g.beginPath(); g.arc(1120, 274, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(30,28,26,.5)'; g.fillRect(1108, 306, 7, 3); g.fillRect(1126, 306, 7, 3);

    // 2. print it: soft focus, monochrome, a little sepia
    const c = mk(W, H), o = c.getContext('2d');
    o.fillStyle = '#e7e1d3'; o.fillRect(0, 0, W, H);
    o.save();
    o.beginPath(); o.rect(IN, IN, W - IN * 2, H - IN * 2 - 44); o.clip();
    o.filter = 'blur(1.4px) grayscale(1) sepia(.32) contrast(1.06) brightness(.97)';
    o.drawImage(p, 0, 0);
    o.filter = 'none';
    const n = fbm(300, 200, 71, [[30, 0.5], [6, 0.4], [2, 0.5]]);
    o.globalCompositeOperation = 'overlay'; o.globalAlpha = 0.45; o.drawImage(n, 0, 0, W, H);
    o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
    o.fillStyle = rad(o, W / 2, H / 2 - 20, H * 0.3, W * 0.62, [[0, 'rgba(40,30,20,0)'], [1, 'rgba(40,30,20,.55)']]);
    o.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { o.fillStyle = r() < 0.6 ? 'rgba(240,235,225,' + (0.2 + r() * 0.5) + ')' : 'rgba(20,16,12,' + (0.2 + r() * 0.4) + ')'; o.fillRect(IN + r() * (W - IN * 2), IN + r() * (H - IN * 2), 1 + r() * 2, 1 + r() * 2); }
    o.strokeStyle = 'rgba(245,240,230,.35)'; o.lineWidth = 2; o.beginPath(); o.moveTo(IN, 250); o.bezierCurveTo(400, 236, 760, 262, W - IN, 244); o.stroke();
    o.restore();
    // 3. caption strip and the red pencil, which are on the paper, not in the photograph
    o.fillStyle = '#2b2622'; o.font = '500 20px "IBM Plex Mono", monospace'; o.textAlign = 'left';
    o.fillText('ИНТЕРНАТ № 4 · ПЕРВОМАЙСК-17 · 1968', IN + 6, H - 42);
    o.textAlign = 'right'; o.fillText('ГРУППА «КОЛЫБЕЛЬ»', W - IN - 6, H - 42);
    const t = kids.find(k => k.ri === 1 && k.i === 6);
    o.strokeStyle = 'rgba(178,28,20,.9)'; o.lineWidth = 4; o.lineCap = 'round';
    o.beginPath(); o.ellipse(t.x + 2, t.y + 4, 40, 48, 0.2, 0.35, Math.PI * 2.15); o.stroke();
    o.fillStyle = 'rgba(178,28,20,.95)'; o.font = '600 42px "Caveat", cursive'; o.textAlign = 'center';
    o.fillText('371', t.x + 64, t.y - 46);
    return c;
  };

  window.UI = UI;
})();
