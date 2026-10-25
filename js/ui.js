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
})();
