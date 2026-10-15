/* DEAD CARRIER — scene.js
 * The flat: a kitchen table, a receiver, a lamp, a window onto Block 7.
 * Rendering = static albedo (drawn once) x dynamic light map (multiply) + emissive pass + film.
 */
(function () {
  'use strict';
  const W = 1920, H = 1080;
  const VPX = 960;
  const PANE = { x: 196, y: 66, w: 548, h: 428 };
  const RADIO = { x: 820, y: 360, w: 560, h: 232 };
  const DIAL = { cx: 980, cy: 520, r0: 70, r1: 97, a0: Math.PI * 1.11, a1: Math.PI * 1.89 };
  const NOTEPAD = { cx: 1065, cy: 880, w: 520, h: 340, rot: -0.035 };
  const PAD = { cx: 650, cy: 905, w: 180, h: 240, rot: 0.09 };
  const FOLDER = { cx: 335, cy: 850, w: 400, h: 270, rot: -0.12 };
  const CARD = { cx: 935, cy: 790, w: 232, h: 150, rot: 0.07 };
  const PHOTO = { cx: 470, cy: 1010, w: 170, h: 120, rot: -0.3 };

  const S = {
    lamp: 1, lampTarget: 1, glow: 0, radioOn: false, freq: 4312, meter: 0, vol: 0.75,
    clock: '02:46', blinds: 0, blindsTarget: 0, red: 0, redTarget: 0, figure: 0, figureTarget: 0,
    ringing: false, hover: null, noteVisible: false, photoVisible: false, tapeSpin: 0, tapeMoving: false, recLed: false,
    tx: false, txOpen: false, fade: 1, fadeTarget: 0, flicker: 0, notepadRows: [], greyPad: false, smoke: true, reduceFlicker: false
  };

  let canvas, ctx, albedo, light, lctx, ext, ectx, grain = [], grainI = 0, notepadLayer, notepadDirty = true;
  let snow = [];
  let smoke = [];
  let t0 = performance.now();
  let view = { s: 1, ox: 0, oy: 0, dx: 0, dy: 0 };

  /* ---------------- small drawing helpers ---------------- */
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function lin(g, x0, y0, x1, y1, stops) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    return gr;
  }
  function rad(g, x, y, r0, r1, stops) {
    const gr = g.createRadialGradient(x, y, r0, x, y, r1);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    return gr;
  }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function shrink(x, k) { return VPX + (x - VPX) * k; }
  function rotRect(o) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), hw = o.w / 2, hh = o.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [o.cx + x * c - y * s, o.cy + x * s + y * c]);
  }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function inPoly(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
    }
    return c;
  }
  /* cheap fractal value noise as a canvas */
  function fbm(w, h, seed, octs) {
    const c = mk(w, h), g = c.getContext('2d');
    const r = U.seeded(seed);
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const [cell, a] of octs) {
      const sw = Math.max(2, Math.ceil(w / cell)), sh = Math.max(2, Math.ceil(h / cell));
      const s = mk(sw, sh), sg = s.getContext('2d'), id = sg.createImageData(sw, sh);
      for (let i = 0; i < sw * sh; i++) { const v = r() * 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
      sg.putImageData(id, 0, 0);
      g.globalAlpha = a; g.drawImage(s, 0, 0, w, h);
    }
    g.globalAlpha = 1;
    return c;
  }
  function screw(g, x, y, r) {
    g.fillStyle = rad(g, x - r * 0.3, y - r * 0.3, 0, r * 1.3, [[0, '#8a8a88'], [1, '#2a2a2a']]);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.2); g.lineTo(x + r * 0.7, y + r * 0.2); g.stroke();
  }
  function knob(g, x, y, r, ang, big) {
    // shadow
    g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(x + r * 0.12, y + r * 0.2, r * 1.05, r * 1.02, 0, 0, Math.PI * 2); g.fill();
    // skirt
    g.fillStyle = rad(g, x - r * 0.3, y - r * 0.4, r * 0.1, r * 1.1, [[0, '#4a4a4a'], [0.7, '#1c1c1c'], [1, '#0c0c0c']]);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    // knurl
    const n = big ? 56 : 28;
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = big ? 1.4 : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ang;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86); g.lineTo(x + Math.cos(a) * r * 0.99, y + Math.sin(a) * r * 0.99); g.stroke();
    }
    // cap
    g.fillStyle = rad(g, x - r * 0.25, y - r * 0.35, 0, r * 0.85, [[0, '#5d5d5b'], [0.55, '#2b2b2b'], [1, '#141414']]);
    g.beginPath(); g.arc(x, y, r * 0.78, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r * 0.78, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
    // indicator
    g.strokeStyle = '#d8d2c4'; g.lineWidth = big ? 3 : 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + Math.cos(ang) * r * 0.35, y + Math.sin(ang) * r * 0.35); g.lineTo(x + Math.cos(ang) * r * 0.72, y + Math.sin(ang) * r * 0.72); g.stroke();
    g.lineCap = 'butt';
  }
})();
