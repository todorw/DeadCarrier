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
})();
