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
})();
