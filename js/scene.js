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

  /* ---------------- static albedo ---------------- */
  function buildAlbedo() {
    albedo = mk(W, H);
    const g = albedo.getContext('2d');

    // wall
    g.fillStyle = '#3d3b37'; g.fillRect(0, 0, W, 610);
    const wn = fbm(480, 160, 11, [[40, 0.6], [12, 0.3], [3, 0.25]]);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.55; g.drawImage(wn, 0, 0, W, 610);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // faded wallpaper: thin vertical stripes with a small diamond motif
    g.globalAlpha = 0.05;
    for (let x = 0; x < W; x += 46) { g.fillStyle = '#c9c2b0'; g.fillRect(x, 0, 2, 610); for (let y = 20; y < 610; y += 60) { g.beginPath(); g.moveTo(x + 23, y - 6); g.lineTo(x + 29, y); g.lineTo(x + 23, y + 6); g.lineTo(x + 17, y); g.fill(); } }
    g.globalAlpha = 1;
    // damp stains
    const r = U.seeded(7);
    for (let i = 0; i < 14; i++) {
      const x = r() * W, y = r() * 520, s = 40 + r() * 190;
      g.fillStyle = rad(g, x, y, 0, s, [[0, 'rgba(40,30,18,.22)'], [0.7, 'rgba(40,30,18,.08)'], [1, 'rgba(40,30,18,0)']]);
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    // water streaks below the sill
    for (let i = 0; i < 18; i++) {
      const x = 180 + r() * 600, y0 = 530, len = 30 + r() * 70;
      g.strokeStyle = 'rgba(25,20,14,' + (0.08 + r() * 0.12) + ')'; g.lineWidth = 1 + r() * 3;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (r() - 0.5) * 6, y0 + len); g.stroke();
    }
    // junction shadow
    g.fillStyle = lin(g, 0, 540, 0, 606, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]); g.fillRect(0, 540, W, 70);

    // calendar (December 1991, never turned)
    drawCalendar(g);

    // window frame
    g.fillStyle = '#7d7b75'; g.fillRect(170, 40, 600, 480);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(170, 40, 600, 6);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.strokeRect(184, 54, 572, 452);
    // chipped paint
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(60,50,40,' + (0.2 + r() * 0.4) + ')'; const x = 170 + r() * 600, y = 40 + r() * 480; g.fillRect(x, y, 2 + r() * 8, 1 + r() * 4); }
    // pane hole
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.fillRect(PANE.x, PANE.y, PANE.w, PANE.h);
    g.globalCompositeOperation = 'source-over';
    // mullion + transom (backlit: dark)
    g.fillStyle = '#1b1b1c';
    g.fillRect(462, PANE.y, 16, PANE.h);
    g.fillRect(PANE.x, 188, PANE.w, 14);
    g.fillStyle = 'rgba(160,170,180,.10)'; g.fillRect(462, PANE.y, 2, PANE.h); g.fillRect(PANE.x, 188, PANE.w, 2);
    // latch
    g.fillStyle = '#2a2a2a'; g.fillRect(452, 330, 36, 10);
    // sill
    g.fillStyle = '#8a8780'; g.fillRect(150, 494, 640, 26);
    g.fillStyle = '#5e5c57'; g.fillRect(146, 518, 648, 12);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(146, 530, 648, 10);
    // a dead plant on the sill
    g.fillStyle = '#2d2622'; poly(g, [[640, 494], [700, 494], [692, 462], [648, 462]]); g.fill();
    g.strokeStyle = '#1b1712'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(670, 462); g.quadraticCurveTo(670 + (r() - 0.5) * 60, 430, 670 + (r() - 0.5) * 70, 400 + r() * 30); g.stroke(); }

    // antenna wire to the transom
    g.strokeStyle = 'rgba(20,20,20,.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(838, 340); g.quadraticCurveTo(780, 200, 744, 120); g.stroke();
    g.fillStyle = '#c8c0a8'; g.fillRect(740, 116, 8, 8);

    // desk
    poly(g, [[30, 604], [1890, 604], [2400, 1080], [-480, 1080]]);
    g.fillStyle = '#3f352d'; g.fill();
    g.save(); g.clip();
    const dn = fbm(300, 220, 23, [[30, 0.5], [8, 0.3], [2, 0.2]]);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.5; g.drawImage(dn, 0, 604, W, 476);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let i = 0; i < 160; i++) {
      const u = r();
      const x0 = shrink(-480 + u * 2880, 1) , xb = VPX + (x0 - VPX) * 0.38;
      g.strokeStyle = (r() < 0.5 ? 'rgba(20,14,10,' : 'rgba(110,95,80,') + (0.04 + r() * 0.08) + ')';
      g.lineWidth = 0.6 + r() * 1.6;
      g.beginPath(); g.moveTo(xb, 604);
      g.bezierCurveTo(U.lerp(xb, x0, 0.33) + (r() - 0.5) * 20, 760, U.lerp(xb, x0, 0.66) + (r() - 0.5) * 30, 920, x0, 1080);
      g.stroke();
    }
    // scratches + rings from glasses
    for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(150,135,115,' + (0.05 + r() * 0.08) + ')'; g.lineWidth = 0.7; const x = r() * W, y = 640 + r() * 420; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 80, y + (r() - 0.5) * 12); g.stroke(); }
    g.strokeStyle = 'rgba(20,12,8,.18)'; g.lineWidth = 3; g.beginPath(); g.ellipse(1420, 1000, 60, 20, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(150,135,115,.25)'; g.fillRect(30, 603, 1860, 2);

    // contact shadows
    const shadow = (cx, cy, rx, ry, a) => { g.fillStyle = rad(g, 0, 0, 0, 1, [[0, 'rgba(0,0,0,' + a + ')'], [1, 'rgba(0,0,0,0)']]); g.save(); g.translate(cx, cy); g.scale(rx, ry); g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
    shadow(1100, 600, 330, 40, 0.75);
    shadow(450, 690, 150, 26, 0.7);
    shadow(710, 596, 90, 14, 0.6);
    shadow(1495, 644, 120, 18, 0.6);
    shadow(1665, 700, 120, 30, 0.7);
    shadow(1505, 965, 75, 22, 0.55);

    drawPhone(g);
    drawClock(g);
    drawRadio(g);
    drawRecorder(g);
    drawAshtray(g);
    drawFolder(g);
    drawPad(g);
    drawNotepad(g);
    drawMug(g);
    drawLamp(g);
  }

  function drawCalendar(g) {
    g.save();
    g.translate(885, 104); g.rotate(0.02);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-58, 8, 130, 196);
    g.fillStyle = '#b9b2a2'; g.fillRect(-64, 0, 128, 190);
    g.fillStyle = '#8f2a22'; g.fillRect(-64, 0, 128, 26);
    g.fillStyle = '#e9e2d0'; g.font = '600 13px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    g.fillText('ДЕКАБРЬ 1991', 0, 18);
    g.fillStyle = '#2b2622'; g.font = '500 9px "IBM Plex Mono", monospace';
    const days = ['П', 'В', 'С', 'Ч', 'П', 'С', 'В'];
    days.forEach((d, i) => g.fillText(d, -51 + i * 17, 42));
    let day = 1;
    for (let row = 0; row < 6 && day <= 31; row++) {
      for (let col = 0; col < 7 && day <= 31; col++) {
        if (row === 0 && col < 6) continue; // 1 Dec 1991 was a Sunday
        const x = -51 + col * 17, y = 60 + row * 22;
        g.fillStyle = '#2b2622'; g.fillText(String(day), x, y);
        if (day < 26) { g.strokeStyle = 'rgba(40,36,34,.75)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 6, y - 8); g.lineTo(x + 6, y + 2); g.stroke(); }
        if (day === 26) { g.strokeStyle = '#b3201a'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y - 3, 9, 8, 0, 0, Math.PI * 2); g.stroke(); }
        day++;
      }
    }
    g.restore();
    g.fillStyle = '#222'; g.beginPath(); g.arc(885, 100, 3, 0, Math.PI * 2); g.fill();
  }

  function drawRadio(g) {
    const { x, y, w, h } = RADIO;
    // top face
    poly(g, [[x, y], [x + w, y], [shrink(x + w, 0.975), y - 24], [shrink(x, 0.975), y - 24]]);
    g.fillStyle = lin(g, 0, y - 24, 0, y, [[0, '#1d1e1f'], [1, '#2b2c2e']]); g.fill();
    // ventilation slots on top
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const sx = x + 330 + i * 11; g.beginPath(); g.moveTo(sx, y - 6); g.lineTo(sx + 2, y - 18); g.stroke(); }
    // body
    g.fillStyle = lin(g, 0, y, 0, y + h, [[0, '#2d2e30'], [1, '#202122']]); g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, w, 2);
    // faceplate
    rr(g, x + 14, y + 12, w - 28, h - 26, 6);
    g.fillStyle = lin(g, x, y, x + w, y + h, [[0, '#353638'], [1, '#28292b']]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.stroke();
    const fn = fbm(140, 60, 31, [[10, 0.5], [3, 0.4]]);
    g.save(); rr(g, x + 14, y + 12, w - 28, h - 26, 6); g.clip();
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.35; g.drawImage(fn, x, y, w, h); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    screw(g, x + 26, y + 24, 5); screw(g, x + w - 26, y + 24, 5); screw(g, x + 26, y + h - 26, 5); screw(g, x + w - 26, y + h - 26, 5);
    // feet
    g.fillStyle = '#0d0d0d'; g.fillRect(x + 20, y + h, 40, 6); g.fillRect(x + w - 60, y + h, 40, 6);

    // model plate
    g.fillStyle = '#bdb6a5'; g.font = '600 12px "IBM Plex Mono", monospace'; g.textAlign = 'left';
    g.fillText('ИВОЛГА', 1004, 388);
    g.fillStyle = '#8c8578'; g.font = '500 10px "IBM Plex Mono", monospace'; g.fillText('Р-417 · КВ', 1060, 388);

    // dial window bezel (glass drawn dark; glow is emissive)
    g.fillStyle = '#121213';
    g.beginPath(); g.arc(DIAL.cx, DIAL.cy, DIAL.r1 + 6, DIAL.a0 - 0.04, DIAL.a1 + 0.04); g.arc(DIAL.cx, DIAL.cy, DIAL.r0 - 6, DIAL.a1 + 0.04, DIAL.a0 - 0.04, true); g.closePath(); g.fill();
    g.fillStyle = '#2a1110';
    g.beginPath(); g.arc(DIAL.cx, DIAL.cy, DIAL.r1, DIAL.a0, DIAL.a1); g.arc(DIAL.cx, DIAL.cy, DIAL.r0, DIAL.a1, DIAL.a0, true); g.closePath(); g.fill();
    g.fillStyle = '#9b9486'; g.font = '500 9px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    g.fillText('НАСТРОЙКА', DIAL.cx, DIAL.cy + 66);

    // S-meter housing
    rr(g, 1068, 392, 124, 62, 4); g.fillStyle = '#111'; g.fill();
    rr(g, 1072, 396, 116, 54, 3); g.fillStyle = '#6b665c'; g.fill();
    // counter housing
    rr(g, 1068, 468, 124, 38, 4); g.fillStyle = '#0e0e0e'; g.fill();
    g.fillStyle = '#9b9486'; g.font = '500 9px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText('кГц', 1196, 492);

    // small knobs + labels
    g.fillStyle = '#9b9486'; g.textAlign = 'center'; g.font = '500 8px "IBM Plex Mono", monospace';
    g.fillText('ТОЧНО', 1100, 578); g.fillText('ГРОМК.', 1160, 578);
    // power switch plate
    rr(g, 852, 528, 34, 46, 3); g.fillStyle = '#1a1a1a'; g.fill();
    g.fillStyle = '#9b9486'; g.fillText('СЕТЬ', 869, 586);
    // jewel socket
    g.fillStyle = '#151515'; g.beginPath(); g.arc(869, 508, 9, 0, Math.PI * 2); g.fill();

    // TX plate with Vera's tape
    drawTxPlate(g, false);

    // speaker grille
    rr(g, 1214, 388, 148, 190, 5); g.fillStyle = '#1c1d1e'; g.fill();
    for (let i = 0; i < 15; i++) {
      const yy = 400 + i * 12;
      g.fillStyle = '#060606'; rr(g, 1226, yy, 124, 6, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(1228, yy + 6, 120, 1);
    }
  }
  function drawTxPlate(g, open) {
    if (!open) {
      rr(g, 836, 386, 100, 58, 3); g.fillStyle = '#3e3f41'; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.stroke();
      for (const [sx, sy] of [[844, 394], [928, 394], [844, 436], [928, 436]]) screw(g, sx, sy, 3.2);
      g.save(); g.translate(886, 416); g.rotate(-0.05);
      g.fillStyle = '#d4c9a8'; g.fillRect(-40, -10, 80, 20);
      g.fillStyle = '#2b2622'; g.font = '600 15px "Caveat", cursive'; g.textAlign = 'center';
      const tw = g.measureText('НЕ ОТВЕЧАТЬ').width;
      if (tw > 74) { g.save(); g.scale(74 / tw, 1); g.fillText('НЕ ОТВЕЧАТЬ', 0, 5); g.restore(); } else g.fillText('НЕ ОТВЕЧАТЬ', 0, 5);
      g.restore();
    } else {
      rr(g, 836, 386, 100, 58, 3); g.fillStyle = '#0b0b0b'; g.fill();
      g.fillStyle = '#5a5a58'; g.fillRect(848, 398, 20, 34);
      g.fillStyle = '#c9c1ad'; g.font = '600 8px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('ПРД', 906, 400);
      g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(906, 420, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7d1610'; g.beginPath(); g.arc(906, 420, 10, 0, Math.PI * 2); g.fill();
    }
  }

  function drawClock(g) {
    const x = 640, y = 538, w = 140, h = 56;
    poly(g, [[x, y], [x + w, y], [shrink(x + w, 0.985), y - 10], [shrink(x, 0.985), y - 10]]); g.fillStyle = '#1e1e1f'; g.fill();
    rr(g, x, y, w, h, 5); g.fillStyle = lin(g, 0, y, 0, y + h, [[0, '#2a2a2b'], [1, '#1a1a1a']]); g.fill();
    rr(g, x + 12, y + 10, w - 24, h - 22, 3); g.fillStyle = '#140707'; g.fill();
    g.fillStyle = '#7b756a'; g.font = '500 7px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText('ЭЛЕКТРОНИКА', x + 14, y + h - 3);
  }

  function drawPhone(g) {
    // body (dark bakelite)
    poly(g, [[335, 690], [565, 690], [540, 598], [360, 598]]);
    g.fillStyle = lin(g, 0, 598, 0, 690, [[0, '#262627'], [1, '#121212']]); g.fill();
    poly(g, [[360, 598], [540, 598], [528, 584], [372, 584]]); g.fillStyle = '#1e1e1f'; g.fill();
    // dial
    g.save(); g.translate(450, 646); g.scale(1, 0.62);
    g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8f897c'; g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#121212';
    for (let i = 0; i < 10; i++) { const a = -Math.PI * 0.35 + i * 0.52; g.beginPath(); g.arc(Math.cos(a) * 36, Math.sin(a) * 36, 8.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#d9d2c2'; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
    g.restore();
    // cord
    g.strokeStyle = '#0e0e0e'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(335, 660);
    for (let i = 0; i < 18; i++) g.quadraticCurveTo(320 - i * 6, 670 + (i % 2 ? -10 : 10), 314 - i * 6.5, 676 + i * 3);
    g.stroke();
  }
  function drawHandset(g, dx, dy) {
    g.save(); g.translate(dx, dy);
    g.fillStyle = '#151516';
    g.beginPath(); g.ellipse(368, 578, 34, 16, -0.08, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(532, 576, 34, 16, 0.08, 0, Math.PI * 2); g.fill();
    rr(g, 372, 562, 160, 18, 9); g.fill();
    g.fillStyle = 'rgba(190,200,215,.10)'; rr(g, 380, 563, 140, 3, 2); g.fill();
    g.restore();
  }

  function drawRecorder(g) {
    const x = 1402, y = 548, w = 186, h = 92;
    poly(g, [[x, y], [x + w, y], [shrink(x + w, 0.98), y - 16], [shrink(x, 0.98), y - 16]]); g.fillStyle = '#3a3a39'; g.fill();
    // piano keys on top edge
    for (let i = 0; i < 6; i++) { const kx = shrink(x + 14 + i * 26, 0.99); g.fillStyle = i === 0 ? '#5b1d18' : '#202020'; rr(g, kx, y - 13, 22, 9, 2); g.fill(); }
    rr(g, x, y, w, h, 6); g.fillStyle = lin(g, 0, y, 0, y + h, [[0, '#4a4a48'], [1, '#2c2c2b']]); g.fill();
    rr(g, x + 26, y + 16, 104, 56, 4); g.fillStyle = '#0c0c0c'; g.fill();
    g.fillStyle = '#6d6a62'; rr(g, x + 32, y + 22, 92, 44, 3); g.fill();
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(x + 56, y + 44, 12, 0, Math.PI * 2); g.arc(x + 100, y + 44, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9b9486'; g.font = '500 8px "IBM Plex Mono", monospace'; g.textAlign = 'left'; g.fillText('ЭЛЕКТРОНИКА-302', x + 26, y + 86);
    for (let i = 0; i < 6; i++) { g.fillStyle = '#151515'; g.fillRect(x + 142, y + 18 + i * 9, 32, 4); }
  }

  function drawAshtray(g) {
    g.save(); g.translate(1310, 700);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(6, 8, 58, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5d6264'; g.beginPath(); g.ellipse(0, 0, 54, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#25282a'; g.beginPath(); g.ellipse(0, -2, 40, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(220,230,235,.15)'; g.beginPath(); g.ellipse(-12, -8, 30, 4, 0, 0, Math.PI * 2); g.fill();
    // cigarette
    g.rotate(-0.25);
    g.fillStyle = '#d9d3c4'; g.fillRect(-10, -6, 54, 5);
    g.fillStyle = '#b8955c'; g.fillRect(-10, -6, 14, 5);
    g.fillStyle = '#4b4743'; g.fillRect(44, -6, 6, 5);
    g.restore();
    g.fillStyle = 'rgba(120,120,115,.5)'; for (let i = 0; i < 6; i++) g.fillRect(1290 + i * 5, 698 + (i % 2) * 2, 3, 2);
  }

  function drawFolder(g) {
    g.save(); g.translate(FOLDER.cx, FOLDER.cy); g.rotate(FOLDER.rot);
    const w = FOLDER.w, h = FOLDER.h;
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-w / 2 + 8, -h / 2 + 10, w, h);
    // papers sticking out
    g.fillStyle = '#d6cfbd'; g.save(); g.rotate(0.03); g.fillRect(-w / 2 + 12, -h / 2 - 10, w - 30, h); g.restore();
    g.fillStyle = '#cbc3ae'; g.save(); g.rotate(-0.025); g.fillRect(-w / 2 + 20, -h / 2 - 4, w - 50, h); g.restore();
    g.fillStyle = '#a58d63'; g.fillRect(-w / 2, -h / 2, w, h);
    const fn = fbm(100, 70, 51, [[12, 0.5], [3, 0.4]]);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.4; g.drawImage(fn, -w / 2, -h / 2, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#3b2e1e'; g.font = '700 22px "IBM Plex Mono", monospace'; g.textAlign = 'left';
    g.fillText('ДЕЛО №', -w / 2 + 34, -h / 2 + 56);
    g.strokeStyle = '#3b2e1e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-w / 2 + 130, -h / 2 + 58); g.lineTo(w / 2 - 40, -h / 2 + 58); g.stroke();
    g.font = '500 13px "IBM Plex Mono", monospace';
    g.fillText('НАЧАТО ________', -w / 2 + 34, -h / 2 + 100); g.fillText('ОКОНЧЕНО ______', -w / 2 + 34, -h / 2 + 124);
    g.font = '600 26px "Caveat", cursive'; g.fillStyle = '#26303f'; g.fillText('В. Соколова', -w / 2 + 160, -h / 2 + 50);
    // tie
    g.strokeStyle = '#6e1c16'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2 - 6, 0); g.quadraticCurveTo(w / 2 + 40, 30, w / 2 + 20, 70); g.stroke();
    g.restore();
  }

  function drawPad(g) {
    g.save(); g.translate(PAD.cx, PAD.cy); g.rotate(PAD.rot);
    const w = PAD.w, h = PAD.h;
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
    g.fillStyle = '#e8e0cb'; g.fillRect(-w / 2 + 4, -h / 2 + 4, w - 2, h - 2);
    g.fillStyle = '#5c1c17'; g.fillRect(-w / 2, -h / 2, w, h);
    const fn = fbm(60, 80, 61, [[8, 0.5], [2, 0.4]]);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.5; g.drawImage(fn, -w / 2, -h / 2, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#d8cfb6'; g.fillRect(-w / 2 + 26, -h / 2 + 40, w - 52, 44);
    g.fillStyle = '#2a1512'; g.font = '700 22px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('402', 0, -h / 2 + 72);
    g.fillStyle = '#c7a98a'; g.font = '500 10px "IBM Plex Mono", monospace'; g.fillText('СЕРИЯ', 0, -h / 2 + 32);
    g.fillText('ЭКЗ. № 2', 0, h / 2 - 22);
    g.restore();
  }

  function drawNotepad(g) {
    g.save(); g.translate(NOTEPAD.cx, NOTEPAD.cy); g.rotate(NOTEPAD.rot);
    const w = NOTEPAD.w, h = NOTEPAD.h;
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-w / 2 + 8, -h / 2 + 12, w, h);
    g.fillStyle = '#d9d2c0'; g.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
    g.fillStyle = '#ebe5d4'; g.fillRect(-w / 2, -h / 2, w, h);
    // squared paper
    g.strokeStyle = 'rgba(90,120,150,.22)'; g.lineWidth = 1;
    for (let x = -w / 2 + 10; x < w / 2; x += 16) { g.beginPath(); g.moveTo(x, -h / 2 + 26); g.lineTo(x, h / 2); g.stroke(); }
    for (let y = -h / 2 + 26; y < h / 2; y += 16) { g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke(); }
    g.strokeStyle = 'rgba(180,60,50,.35)'; g.beginPath(); g.moveTo(w / 2 - 50, -h / 2 + 26); g.lineTo(w / 2 - 50, h / 2); g.stroke();
    // spiral
    for (let x = -w / 2 + 20; x < w / 2 - 10; x += 22) {
      g.fillStyle = '#151515'; g.beginPath(); g.arc(x, -h / 2 + 12, 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#9a9a98'; g.lineWidth = 2.2; g.beginPath(); g.arc(x, -h / 2 + 6, 7, Math.PI * 0.15, Math.PI * 0.95); g.stroke();
    }
    g.restore();
    // pencil (red)
    g.save(); g.translate(1338, 860); g.rotate(1.43 + 0.08);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-130, 6, 260, 10);
    g.fillStyle = '#8f1d16'; g.fillRect(-120, -5, 230, 11);
    g.fillStyle = '#b52a20'; g.fillRect(-120, -5, 230, 3);
    g.fillStyle = '#d8c6a0'; poly(g, [[110, -5], [134, 0], [110, 6]]); g.fill();
    g.fillStyle = '#2a2a2a'; poly(g, [[126, -2], [134, 0], [126, 3]]); g.fill();
    g.restore();
  }

  function drawMug(g) {
    const cx = 1505, top = 868, r = 52, hgt = 92;
    g.fillStyle = lin(g, cx - r, 0, cx + r, 0, [[0, '#9c9a94'], [0.35, '#e9e6de'], [0.7, '#cfccc4'], [1, '#7e7c77']]);
    g.beginPath(); g.moveTo(cx - r, top); g.lineTo(cx - r, top + hgt); g.ellipse(cx, top + hgt, r, 15, 0, Math.PI, 0, true); g.lineTo(cx + r, top); g.closePath(); g.fill();
    // handle
    g.strokeStyle = '#bdbab2'; g.lineWidth = 10; g.beginPath(); g.ellipse(cx + r + 14, top + 44, 18, 26, 0, -Math.PI / 2, Math.PI / 2); g.stroke();
    // rim + tea
    g.fillStyle = '#1c1c1c'; g.beginPath(); g.ellipse(cx, top, r, 15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e1d10'; g.beginPath(); g.ellipse(cx, top + 4, r - 5, 11, 0, 0, Math.PI * 2); g.fill();
    // chip in the enamel
    g.fillStyle = '#3a3836'; g.beginPath(); g.ellipse(cx - 30, top + 6, 5, 3, 0.4, 0, Math.PI * 2); g.fill();
    // a red star, half worn off
    g.fillStyle = 'rgba(150,30,22,.55)'; star(g, cx + 6, top + 50, 13);
  }
  function star(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    g.closePath(); g.fill();
  }

  function drawLamp(g) {
    // base
    g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(1665, 690, 98, 28, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = lin(g, 1570, 0, 1760, 0, [[0, '#1a1a1a'], [0.4, '#3a3a3a'], [1, '#121212']]);
    g.beginPath(); g.ellipse(1665, 682, 94, 25, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222'; g.beginPath(); g.ellipse(1665, 672, 26, 10, 0, 0, Math.PI * 2); g.fill();
    // arms
    g.lineCap = 'round';
    g.strokeStyle = '#141414'; g.lineWidth = 12;
    g.beginPath(); g.moveTo(1665, 670); g.lineTo(1748, 420); g.lineTo(1588, 288); g.stroke();
    g.strokeStyle = 'rgba(200,190,170,.18)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(1660, 668); g.lineTo(1743, 418); g.lineTo(1585, 284); g.stroke();
    // springs
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 2;
    for (let i = 0; i < 16; i++) { const t = i / 16, x = U.lerp(1680, 1755, t), y = U.lerp(640, 450, t); g.beginPath(); g.ellipse(x, y, 5, 2.5, -1.2, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#1f1f1f'; g.beginPath(); g.arc(1748, 420, 11, 0, Math.PI * 2); g.fill();
    g.lineCap = 'butt';
    // shade: truncated cone opening down-left
    g.save(); g.translate(1520, 318); g.rotate(-0.42);
    g.fillStyle = lin(g, -90, 0, 90, 0, [[0, '#0b0b0b'], [0.45, '#2c2c2c'], [0.7, '#3b3b3b'], [1, '#101010']]);
    g.beginPath(); g.moveTo(-28, -66); g.lineTo(28, -66); g.lineTo(92, 30); g.lineTo(-92, 30); g.closePath(); g.fill();
    g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(0, -66, 28, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#131313'; g.beginPath(); g.ellipse(0, 30, 92, 24, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  /* ---------------- window exterior (Block 7) ---------------- */
  const EXT = { small: null, big: null, wins: [] };
  function buildExteriorLayers() {
    // the windows of Block 7 are decided once, so both resolutions agree
    const r = U.seeded(4711);
    EXT.wins = [];
    for (let row = 0; row < 18; row++) {
      for (let col = 0; col < 7; col++) {
        const x = 178 + col * 32, y = -15 + row * 26;
        const red = row === 9 && col === 2;
        const roll = r();
        const type = red ? 'red' : roll < 0.09 ? 'warm' : roll < 0.115 ? 'tv' : roll < 0.14 ? 'dim' : 'dark';
        EXT.wins.push({ x, y, w: 20, h: 14, type, curtain: r(), lamp: r(), bal: r() < 0.25, ph: r() * 6 });
      }
    }
    EXT.small = makeExtSet(1);
    EXT.big = makeExtSet(3);
    for (let i = 0; i < 140; i++) snow.push({ x: Math.random() * PANE.w, y: Math.random() * PANE.h, s: 0.6 + Math.random() * 1.8, v: 14 + Math.random() * 26, d: Math.random() * 6 });
  }
  function makeExtSet(k) {
    const r = U.seeded(97);
    const set = {};
    // far blocks
    set.far = mk(PANE.w * k, PANE.h * k);
    let g = set.far.getContext('2d'); g.scale(k, k);
    for (let i = 0; i < 9; i++) {
      const x = r() * PANE.w - 40, w = 50 + r() * 120, top = 230 + r() * 70;
      g.fillStyle = 'rgb(' + (17 + i) + ',' + (19 + i) + ',' + (22 + i) + ')'; g.fillRect(x, top, w, PANE.h - top);
      for (let y = top + 6; y < PANE.h; y += 9) for (let xx = x + 4; xx < x + w - 4; xx += 8) if (r() < 0.07) { g.fillStyle = 'rgba(200,180,140,' + (0.25 + r() * 0.3) + ')'; g.fillRect(xx, y, 3, 2); }
    }
    // tower body: concrete panels, floor seams, balconies (windows are drawn live)
    set.tower = mk(PANE.w * k, PANE.h * k);
    g = set.tower.getContext('2d'); g.scale(k, k);
    const tx = 168, tw = 236;
    g.fillStyle = '#131416'; g.fillRect(tx, 0, tw, PANE.h);
    g.fillStyle = '#0c0d0e'; g.fillRect(tx + tw, 0, 34, PANE.h);
    const tn = fbm(120 * k, 200 * k, 99, [[16, 0.5], [5, 0.35], [2, 0.3]]);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.35; g.drawImage(tn, tx, 0, tw + 34, PANE.h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let row = 0; row < 18; row++) {
      const y = -20 + row * 26;
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(tx, y + 22, tw + 34, 1.2);
      g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(tx, y + 23.2, tw, 0.6);
      for (let c = 1; c < 4; c++) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(tx + c * 59, y, 0.7, 26); }
      for (let col = 0; col < 7; col++) if (r() < 0.18) { g.fillStyle = 'rgba(40,28,18,.25)'; g.fillRect(tx + 14 + col * 32 + r() * 10, y + 19, 0.8, 6 + r() * 10); }
    }
    for (const wn of EXT.wins) if (wn.bal) {
      g.fillStyle = 'rgba(8,9,10,.9)'; g.fillRect(wn.x - 3, wn.y + 13, 26, 1.2);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(wn.x - 3 + i * 3.25, wn.y + 13); g.lineTo(wn.x - 3 + i * 3.25, wn.y + 19); g.stroke(); }
      g.fillRect(wn.x - 3, wn.y + 19, 26, 0.8);
    }
    // tree
    set.tree = mk(PANE.w * k, PANE.h * k);
    g = set.tree.getContext('2d'); g.scale(k, k);
    const rt = U.seeded(311);
    g.strokeStyle = '#050506'; g.lineCap = 'round';
    const branch = (x, y, a, len, wdt, depth) => {
      if (depth <= 0 || len < 4) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.lineWidth = wdt; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (rt() - 0.5) * len * 0.3, (y + y2) / 2, x2, y2); g.stroke();
      const n = 2 + (rt() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(x2, y2, a + (rt() - 0.5) * 1.1, len * (0.62 + rt() * 0.18), wdt * 0.66, depth - 1);
    };
    branch(70, PANE.h + 30, -Math.PI / 2 + 0.12, 120, 16, 8);
    branch(520, PANE.h + 40, -Math.PI / 2 - 0.25, 90, 11, 7);
    return set;
  }

  function drawWindow(g, wn, t, big) {
    const { x, y, w, h } = wn;
    if (wn.type === 'dark') {
      g.fillStyle = lin(g, x, y, x + w, y + h, [[0, '#101216'], [0.5, '#08090b'], [1, '#060607']]); g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + w * 0.62, y, 0.8, h);
    } else if (wn.type === 'red') {
      if (S.red < 0.01) { g.fillStyle = '#07080a'; g.fillRect(x, y, w, h); return; }
      const fl = S.reduceFlicker ? 1 : (0.93 + 0.07 * Math.sin(t * 13.1) * Math.sin(t * 3.7));
      const a = S.red * fl;
      // a red-shaded lamp low on the right; the room falls off into dark
      g.fillStyle = '#060303'; g.fillRect(x, y, w, h);
      g.fillStyle = rad(g, x + w * 0.72, y + h * 0.8, 0, w * 0.95, [[0, 'rgba(255,70,40,' + a + ')'], [0.35, 'rgba(230,30,18,' + 0.85 * a + ')'], [1, 'rgba(90,6,3,' + 0.7 * a + ')']]);
      g.fillRect(x, y, w, h);
      // curtain, half drawn, on the left
      g.fillStyle = 'rgba(40,4,2,' + 0.75 * a + ')'; g.fillRect(x, y, w * 0.22, h);
      g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 1; i < 4; i++) g.fillRect(x + i * w * 0.055, y, 0.35, h);
      // the figure: standing just right of the curtain, backlit. Head and shoulders, no more.
      if (S.figure > 0.01) {
        if (big) g.filter = 'blur(1.2px)';
        g.fillStyle = 'rgba(6,1,1,' + (0.92 * S.figure) + ')';
        const fx = x + w * 0.4, fy = y + h * 0.36;
        g.beginPath(); g.ellipse(fx, fy, 1.55, 2.0, 0.05, 0, Math.PI * 2); g.fill();
        g.beginPath();
        g.moveTo(fx - 0.7, fy + 1.6); g.lineTo(fx + 0.7, fy + 1.6);
        g.bezierCurveTo(fx + 1.4, fy + 2.6, fx + 3.6, fy + 2.8, fx + 4.0, fy + 4.4);
        g.lineTo(fx + 4.4, y + h); g.lineTo(fx - 4.2, y + h);
        g.lineTo(fx - 3.8, fy + 4.4);
        g.bezierCurveTo(fx - 3.4, fy + 2.8, fx - 1.3, fy + 2.6, fx - 0.7, fy + 1.6);
        g.fill();
        g.filter = 'none';
      }
      // frame: transom + mullion, dark against the glow
      g.fillStyle = 'rgba(8,2,1,.9)'; g.fillRect(x + w * 0.62, y, 0.9, h); g.fillRect(x + w * 0.62, y + h * 0.3, w * 0.38, 0.8);
      g.fillStyle = 'rgba(255,200,180,' + 0.06 * a + ')'; g.fillRect(x + 1, y + 1, w * 0.35, 1.2);
      // halo on the glass and the fog
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = rad(g, x + w * 0.6, y + h * 0.6, 0, 46, [[0, 'rgba(255,40,24,' + 0.28 * S.red + ')'], [1, 'rgba(255,40,24,0)']]);
      g.fillRect(x - 46, y - 46, w + 92, h + 92);
      g.globalCompositeOperation = 'source-over';
    } else {
      let col;
      if (wn.type === 'tv') col = [95 + 40 * Math.abs(Math.sin(t * 7.3 + wn.ph) * Math.sin(t * 2.1)), 115, 150];
      else if (wn.type === 'dim') col = [70, 66, 58];
      else col = [150 + wn.lamp * 40, 132 + wn.lamp * 30, 100];
      const [cr, cg, cb] = col;
      g.fillStyle = '#0b0b0b'; g.fillRect(x, y, w, h);
      g.fillStyle = rad(g, x + w * (0.3 + wn.lamp * 0.4), y + h * 0.75, 0, w * 0.9, [[0, 'rgba(' + (cr | 0) + ',' + cg + ',' + cb + ',.85)'], [1, 'rgba(' + ((cr * 0.35) | 0) + ',' + ((cg * 0.35) | 0) + ',' + ((cb * 0.35) | 0) + ',.8)']]);
      g.fillRect(x, y, w, h);
      if (wn.curtain < 0.6) { g.fillStyle = 'rgba(30,24,18,.55)'; g.fillRect(x, y, w * (0.15 + wn.curtain * 0.3), h); g.fillRect(x + w * (0.85 - wn.curtain * 0.2), y, w * (0.15 + wn.curtain * 0.2), h); }
      g.fillStyle = 'rgba(10,10,10,.85)'; g.fillRect(x + w * 0.62, y, 0.8, h); g.fillRect(x + w * 0.62, y + h * 0.3, w * 0.38, 0.7);
    }
  }

  function drawExterior(g, w, h, t, dt, big) {
    const set = big ? EXT.big : EXT.small;
    const sx = w / PANE.w, sy = h / PANE.h;
    g.save(); g.scale(sx, sy);
    g.fillStyle = lin(g, 0, 0, 0, PANE.h, [[0, '#0b0d10'], [0.55, '#1a1d21'], [1, '#2e3135']]);
    g.fillRect(0, 0, PANE.w, PANE.h);
    g.drawImage(set.far, 0, 0, PANE.w, PANE.h);
    g.fillStyle = 'rgba(70,75,82,.28)'; g.fillRect(0, 220, PANE.w, PANE.h - 220);
    g.drawImage(set.tower, 0, 0, PANE.w, PANE.h);
    for (const wn of EXT.wins) if (wn.y + wn.h > 0 && wn.y < PANE.h) drawWindow(g, wn, t, big);
    // fog bands
    for (let i = 0; i < 3; i++) {
      const y = 260 + i * 50 + Math.sin(t * 0.07 + i) * 12;
      g.fillStyle = lin(g, 0, y - 60, 0, y + 60, [[0, 'rgba(85,90,96,0)'], [0.5, 'rgba(85,90,96,.16)'], [1, 'rgba(85,90,96,0)']]);
      g.fillRect(0, y - 60, PANE.w, 120);
    }
    // street lamp
    g.fillStyle = rad(g, 470, 412, 0, 150, [[0, 'rgba(225,215,195,.45)'], [0.3, 'rgba(200,190,170,.14)'], [1, 'rgba(200,190,170,0)']]);
    g.fillRect(320, 260, 300, 300);
    g.fillStyle = 'rgba(255,248,230,.9)'; g.beginPath(); g.ellipse(470, 404, 7, 3, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(set.tree, 0, 0, PANE.w, PANE.h);
    // snow (advanced only by the desk renderer, so it never falls twice as fast)
    for (const f of snow) {
      if (!big) {
        f.y += f.v * dt; f.x += Math.sin(t * 0.8 + f.d) * 6 * dt;
        if (f.y > PANE.h) { f.y = -4; f.x = Math.random() * PANE.w; }
      }
      const near = Math.max(0, 1 - Math.hypot(f.x - 470, f.y - 404) / 170);
      g.fillStyle = 'rgba(230,230,235,' + (0.22 + near * 0.6) + ')';
      const sz = f.s * (big ? 0.6 : 1);
      g.fillRect(f.x, f.y, sz, sz);
    }
    g.restore();
  }

  /* ---------------- per-frame lighting ---------------- */
  function drawLight(t) {
    const g = lctx;
    g.setTransform(0.5, 0, 0, 0.5, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgb(19,20,24)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const ell = (x, y, rx, ry, col, a) => {
      if (a <= 0.002) return;
      g.save(); g.translate(x, y); g.scale(rx, ry);
      g.fillStyle = rad(g, 0, 0, 0, 1, [[0, 'rgba(' + col + ',' + a + ')'], [0.45, 'rgba(' + col + ',' + (a * 0.55) + ')'], [1, 'rgba(' + col + ',0)']]);
      g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    };
    const win = 0.55 + 0.45 * S.blinds;
    ell(470, 300, 520, 420, '120,135,155', 0.22 * win);
    ell(470, 640, 520, 160, '110,125,145', 0.42 * win);
    ell(440, 610, 220, 90, '120,135,155', 0.25 * win);
    ell(1100, 470, 380, 170, '80,86,98', 0.3);
    const L = S.lamp * (1 - S.flicker);
    ell(1110, 880, 640, 330, '255,236,205', 0.95 * L);
    ell(1150, 900, 330, 170, '255,244,225', 0.55 * L);
    ell(1520, 380, 300, 260, '200,185,160', 0.35 * L);
    ell(1180, 470, 430, 230, '190,178,160', 0.62 * L);
    ell(1650, 690, 220, 80, '255,235,200', 0.4 * L);
    ell(470, 630, 260, 110, '200,190,170', 0.12 * L);
    const gl = S.glow * (S.reduceFlicker ? 1 : (0.95 + 0.05 * Math.sin(t * 9.7)));
    ell(DIAL.cx, DIAL.cy - 10, 210, 150, '255,60,40', 0.55 * gl);
    ell(DIAL.cx + 20, 650, 330, 90, '255,50,35', 0.55 * gl);
    ell(1130, 430, 120, 70, '255,90,60', 0.25 * gl);
    ell(710, 600, 140, 50, '255,40,30', 0.35);
    if (S.tx) ell(900, 430, 200, 120, '255,30,20', 0.5);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#fff'; g.fillRect(PANE.x, PANE.y, PANE.w, PANE.h);
  }

  /* ---------------- dynamic layers ---------------- */
  function freqAngle(f) { return U.lerp(DIAL.a0 + 0.04, DIAL.a1 - 0.04, (f - BAND.min) / (BAND.max - BAND.min)); }

  function drawDynamicAlbedo(g, t) {
    // blinds
    const open = S.blinds;
    const bunch = 6 + 24 * open;
    const rail = PANE.y + bunch + (1 - open) * (PANE.h - bunch);
    for (let y = PANE.y; y < PANE.y + bunch; y += 3) { g.fillStyle = '#1a1b1d'; g.fillRect(PANE.x - 4, y, PANE.w + 8, 2.4); }
    for (let y = PANE.y + bunch; y < rail - 4; y += 9) {
      g.fillStyle = '#1d1e20'; g.fillRect(PANE.x - 4, y, PANE.w + 8, 7);
      g.fillStyle = 'rgba(160,170,185,.12)'; g.fillRect(PANE.x - 4, y, PANE.w + 8, 1);
    }
    g.fillStyle = '#151515'; g.fillRect(PANE.x - 6, rail - 3, PANE.w + 12, 6);
    g.strokeStyle = 'rgba(200,200,200,.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(PANE.x + 60, PANE.y); g.lineTo(PANE.x + 60, rail + 70); g.stroke();
    g.fillStyle = '#2a2a2a'; g.fillRect(PANE.x + 57, rail + 68, 6, 12);
    // handset (shakes when ringing)
    let dx = 0, dy = 0;
    if (S.ringing && (t % 4) < 1) { dx = Math.sin(t * 90) * 1.6; dy = Math.cos(t * 70) * 1.2; }
    drawHandset(g, dx, dy);
    // tuning knob + small knobs (rotate with freq)
    knob(g, DIAL.cx, DIAL.cy + 4, 42, S.freq / 37, true);
    knob(g, 1100, 548, 16, S.freq / 3, false);
    knob(g, 1160, 548, 16, -2.4 + S.vol * 4.8, false);
    // power toggle
    g.fillStyle = '#9a958a'; rr(g, 864, S.radioOn ? 536 : 548, 10, 18, 3); g.fill();
    if (S.txOpen) drawTxPlate(g, true);
    // counter drums
    g.font = '600 22px "IBM Plex Mono", monospace'; g.textAlign = 'center';
    const fs = String(Math.round(S.freq)).padStart(4, '0');
    for (let i = 0; i < 4; i++) { g.fillStyle = '#1b1b1b'; g.fillRect(1074 + i * 29, 472, 24, 30); g.fillStyle = '#d8d1c0'; g.fillText(fs[i], 1086 + i * 29, 496); }
    // notepad scribbles + Vera's card
    if (notepadDirty) buildNotepadLayer();
    g.drawImage(notepadLayer, 0, 0);
    if (S.noteVisible) drawCard(g);
    if (S.photoVisible) drawFloorPhoto(g);
    if (S.greyPad) drawGreyPad(g);
    // tape reels
    if (S.tapeMoving) S.tapeSpin += 0.12;
    for (const cx of [1458, 1502]) {
      g.save(); g.translate(cx, 592); g.rotate(S.tapeSpin);
      g.strokeStyle = '#8a857a'; g.lineWidth = 2;
      for (let k = 0; k < 3; k++) { g.rotate(Math.PI * 2 / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(9, 0); g.stroke(); }
      g.restore();
    }
  }
  function drawCard(g) {
    const c = CARD;
    g.save(); g.translate(c.cx, c.cy); g.rotate(c.rot);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-c.w / 2 + 5, -c.h / 2 + 7, c.w, c.h);
    g.fillStyle = '#efe8d4'; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    g.strokeStyle = 'rgba(180,70,60,.4)'; g.beginPath(); g.moveTo(-c.w / 2, -c.h / 2 + 24); g.lineTo(c.w / 2, -c.h / 2 + 24); g.stroke();
    g.strokeStyle = 'rgba(90,120,150,.3)';
    for (let y = -c.h / 2 + 40; y < c.h / 2; y += 16) { g.beginPath(); g.moveTo(-c.w / 2, y); g.lineTo(c.w / 2, y); g.stroke(); }
    g.fillStyle = '#26303f'; g.font = '600 17px "Caveat", cursive'; g.textAlign = 'left';
    const lines = ['To whoever gets this flat —', 'The receiver stays. 5427.', 'She reads at three. Write it', 'all down. Never answer.'];
    lines.forEach((l, i) => g.fillText(l, -c.w / 2 + 12, -c.h / 2 + 18 + i * 30 + (i ? 6 : 0)));
    g.restore();
  }
  function drawFloorPhoto(g) {
    const c = PHOTO;
    g.save(); g.translate(c.cx, c.cy); g.rotate(c.rot);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-c.w / 2 + 5, -c.h / 2 + 6, c.w, c.h);
    g.fillStyle = '#ddd6c6'; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    g.fillStyle = '#3d3b37'; g.fillRect(-c.w / 2 + 8, -c.h / 2 + 8, c.w - 16, c.h - 26);
    g.fillStyle = 'rgba(200,195,185,.35)';
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-c.w / 2 + 20 + i * 16, -c.h / 2 + 30 + row * 26, 5, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  function drawGreyPad(g) {
    g.save(); g.translate(560, 700); g.rotate(-0.2);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-60, -76, 126, 160);
    g.fillStyle = '#5d6064'; g.fillRect(-66, -82, 124, 156);
    g.fillStyle = '#c8c2b4'; g.fillRect(-40, -50, 72, 30);
    g.fillStyle = '#222'; g.font = '700 16px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('77', -4, -29);
    g.restore();
  }

  function buildNotepadLayer() {
    if (!notepadLayer) notepadLayer = mk(W, H);
    const g = notepadLayer.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.save(); g.translate(NOTEPAD.cx, NOTEPAD.cy); g.rotate(NOTEPAD.rot);
    g.fillStyle = 'rgba(55,55,60,.85)'; g.font = '500 21px "Caveat", cursive'; g.textAlign = 'left';
    const rows = S.notepadRows.slice(0, 9);
    rows.forEach((row, i) => g.fillText(row, -NOTEPAD.w / 2 + 18, -NOTEPAD.h / 2 + 56 + i * 32));
    g.restore();
    notepadDirty = false;
  }

  function drawEmissive(g, t) {
    g.globalCompositeOperation = 'lighter';
    // dial glow
    const gl = S.glow;
    if (gl > 0.01) {
      const fl = S.reduceFlicker ? 1 : (0.96 + 0.04 * Math.sin(t * 11.3) * Math.sin(t * 2.3));
      g.save();
      g.beginPath(); g.arc(DIAL.cx, DIAL.cy, DIAL.r1, DIAL.a0, DIAL.a1); g.arc(DIAL.cx, DIAL.cy, DIAL.r0, DIAL.a1, DIAL.a0, true); g.closePath();
      g.fillStyle = rad(g, DIAL.cx, DIAL.cy - 80, 10, 120, [[0, 'rgba(255,120,95,' + gl * fl + ')'], [0.6, 'rgba(255,45,30,' + 0.9 * gl * fl + ')'], [1, 'rgba(170,20,10,' + 0.8 * gl + ')']]);
      g.fill();
      g.restore();
      // bloom
      g.fillStyle = rad(g, DIAL.cx, DIAL.cy - 62, 0, 150, [[0, 'rgba(255,50,30,' + 0.28 * gl + ')'], [1, 'rgba(255,50,30,0)']]);
      g.fillRect(DIAL.cx - 160, DIAL.cy - 220, 320, 300);
      // S-meter backlight
      g.fillStyle = 'rgba(255,90,50,' + 0.35 * gl + ')'; g.fillRect(1072, 396, 116, 54);
      // jewel
      g.fillStyle = rad(g, 869, 508, 0, 16, [[0, 'rgba(255,70,40,' + gl + ')'], [1, 'rgba(255,40,20,0)']]);
      g.fillRect(849, 488, 40, 40);
    }
    // clock digits
    const fl2 = S.reduceFlicker ? 1 : (0.94 + 0.06 * Math.sin(t * 50));
    g.fillStyle = 'rgba(255,40,24,' + 0.95 * fl2 + ')';
    seg(g, S.clock, 658, 553, 20, 26);
    g.fillStyle = rad(g, 710, 566, 0, 70, [[0, 'rgba(255,40,24,.18)'], [1, 'rgba(255,40,24,0)']]); g.fillRect(640, 500, 140, 140);
    if (S.recLed) { g.fillStyle = rad(g, 1572, 560, 0, 10, [[0, 'rgba(255,50,30,1)'], [1, 'rgba(255,50,30,0)']]); g.fillRect(1560, 548, 24, 24); }
    if (S.tx) { g.fillStyle = rad(g, 900, 422, 0, 30, [[0, 'rgba(255,60,30,1)'], [1, 'rgba(255,40,20,0)']]); g.fillRect(860, 382, 80, 80); }
    // lamp bulb + haze cone
    const L = S.lamp * (1 - S.flicker);
    if (L > 0.01) {
      g.save(); g.translate(1520, 318); g.rotate(-0.42);
      g.fillStyle = rad(g, 0, 28, 0, 90, [[0, 'rgba(255,250,235,' + L + ')'], [0.6, 'rgba(255,230,190,' + 0.7 * L + ')'], [1, 'rgba(255,220,180,0)']]);
      g.beginPath(); g.ellipse(0, 30, 88, 22, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      g.fillStyle = rad(g, 1500, 345, 0, 190, [[0, 'rgba(255,240,215,' + 0.2 * L + ')'], [1, 'rgba(255,240,215,0)']]);
      g.fillRect(1300, 150, 400, 400);
      // volumetric cone (pre-blurred)
      if (!coneLayer) buildCone();
      g.globalAlpha = L; g.drawImage(coneLayer, 0, 0); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
    // dial ticks + pointer (dark, over the glow)
    if (gl > 0.01) {
      g.strokeStyle = 'rgba(30,6,4,' + (0.55 + 0.4 * gl) + ')'; g.lineWidth = 1.4;
      for (let f = 3000; f <= 10000; f += 250) {
        const a = freqAngle(f), big = f % 1000 === 0;
        g.beginPath(); g.moveTo(DIAL.cx + Math.cos(a) * (DIAL.r1 - (big ? 12 : 6)), DIAL.cy + Math.sin(a) * (DIAL.r1 - (big ? 12 : 6))); g.lineTo(DIAL.cx + Math.cos(a) * (DIAL.r1 - 1), DIAL.cy + Math.sin(a) * (DIAL.r1 - 1)); g.stroke();
      }
      g.fillStyle = 'rgba(30,6,4,.8)'; g.font = '600 9px "IBM Plex Mono", monospace'; g.textAlign = 'center';
      for (let m = 3; m <= 10; m++) { const a = freqAngle(m * 1000); g.fillText(String(m), DIAL.cx + Math.cos(a) * (DIAL.r0 + 6), DIAL.cy + Math.sin(a) * (DIAL.r0 + 6) + 3); }
      const a = freqAngle(S.freq);
      g.strokeStyle = 'rgba(20,4,2,.95)'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(DIAL.cx + Math.cos(a) * (DIAL.r0 - 4), DIAL.cy + Math.sin(a) * (DIAL.r0 - 4)); g.lineTo(DIAL.cx + Math.cos(a) * (DIAL.r1 + 3), DIAL.cy + Math.sin(a) * (DIAL.r1 + 3)); g.stroke();
    }
    // S-meter scale + needle
    g.strokeStyle = 'rgba(20,10,8,.8)'; g.lineWidth = 1;
    for (let i = 0; i <= 9; i++) { const a = Math.PI * (1.2 + i * 0.6 / 9); g.beginPath(); g.moveTo(1130 + Math.cos(a) * 40, 452 + Math.sin(a) * 40); g.lineTo(1130 + Math.cos(a) * 46, 452 + Math.sin(a) * 46); g.stroke(); }
    const ma = Math.PI * (1.2 + 0.6 * U.clamp(S.meter, 0, 1));
    g.strokeStyle = '#120807'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(1130, 450); g.lineTo(1130 + Math.cos(ma) * 48, 450 + Math.sin(ma) * 48); g.stroke();
  }

  let coneLayer = null;
  function buildCone() {
    coneLayer = mk(W, H);
    const g = coneLayer.getContext('2d');
    g.filter = 'blur(28px)';
    g.beginPath(); g.moveTo(1430, 352); g.lineTo(1560, 300); g.lineTo(1430, 960); g.lineTo(860, 920); g.closePath();
    g.fillStyle = lin(g, 1500, 330, 1100, 920, [[0, 'rgba(255,240,215,.085)'], [0.6, 'rgba(255,240,215,.03)'], [1, 'rgba(255,240,215,0)']]);
    g.fill();
    g.filter = 'none';
  }

  /* seven-segment clock */
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function seg(g, str, x, y, w, h) {
    let cx = x;
    for (const ch of str) {
      if (ch === ':') { g.fillRect(cx + 2, y + h * 0.28, 3, 3); g.fillRect(cx + 2, y + h * 0.68, 3, 3); cx += 9; continue; }
      const on = SEG[ch] || '';
      const t = 3, sk = 2;
      const H = { a: [cx + t + sk, y, w - 2 * t, t], g: [cx + t + sk / 2, y + h / 2 - t / 2, w - 2 * t, t], d: [cx + t, y + h - t, w - 2 * t, t] };
      const V = { f: [cx + sk, y + t, t, h / 2 - t], b: [cx + w - t + sk, y + t, t, h / 2 - t], e: [cx, y + h / 2, t, h / 2 - t], c: [cx + w - t, y + h / 2, t, h / 2 - t] };
      for (const s of 'abcdefg') {
        const r2 = H[s] || V[s];
        g.globalAlpha = on.includes(s) ? 1 : 0.07;
        g.fillRect(r2[0], r2[1], r2[2], r2[3]);
      }
      g.globalAlpha = 1;
      cx += w + 6;
    }
  }

  /* cigarette smoke, only visible where the lamp is */
  function drawSmoke(g, t, dt) {
    if (!S.smoke) return;
    if (smoke.length < 46 && Math.random() < dt * 14) smoke.push({ x: 1345, y: 688, vx: U.rand(-4, 4), vy: U.rand(-26, -18), r: U.rand(5, 9), life: 0, max: U.rand(5, 8), ph: Math.random() * 6 });
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.life += dt;
      if (p.life > p.max) { smoke.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(t * 0.9 + p.ph + p.y * 0.02) * 10) * dt; p.y += p.vy * dt; p.r += dt * 7;
      const a = Math.sin(Math.PI * p.life / p.max) * 0.05 * (0.35 + 0.65 * S.lamp);
      g.fillStyle = rad(g, p.x, p.y, 0, p.r, [[0, 'rgba(210,205,195,' + a + ')'], [1, 'rgba(210,205,195,0)']]);
      g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    g.restore();
  }

  function buildGrain() {
    for (let k = 0; k < 6; k++) {
      const c = mk(256, 256), g = c.getContext('2d'), id = g.createImageData(256, 256);
      for (let i = 0; i < 256 * 256; i++) { const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 120; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
      g.putImageData(id, 0, 0);
      grain.push(c);
    }
  }
  function film(g, t, w, h, strength) {
    // vignette
    g.fillStyle = rad(g, w / 2, h * 0.52, Math.min(w, h) * 0.32, Math.max(w, h) * 0.78, [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,.92)']]);
    g.fillRect(0, 0, w, h);
    // grain
    grainI = (grainI + 1) % grain.length;
    const pat = g.createPattern(grain[grainI], 'repeat');
    g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = strength == null ? 0.16 : strength;
    g.translate(Math.random() * 256, Math.random() * 256); g.fillStyle = pat; g.fillRect(-256, -256, w + 512, h + 512);
    g.restore();
  }

  /* ---------------- hit regions ---------------- */
  const HITS = [
    { id: 'radio', label: 'RECEIVER  Р-417', pts: () => [[820, 336], [1380, 336], [1380, 598], [820, 598]] },
    { id: 'card', label: 'NOTE', pts: () => rotRect(CARD), when: () => S.noteVisible },
    { id: 'notepad', label: 'NOTEBOOK', pts: () => rotRect(NOTEPAD) },
    { id: 'pad', label: 'ONE-TIME PAD', pts: () => rotRect(PAD) },
    { id: 'photo', label: 'PHOTOGRAPH', pts: () => rotRect(PHOTO), when: () => S.photoVisible },
    { id: 'folder', label: 'FOLDER  «В. СОКОЛОВА»', pts: () => rotRect(FOLDER) },
    { id: 'phone', label: 'TELEPHONE', pts: () => [[325, 556], [575, 556], [575, 700], [325, 700]] },
    { id: 'window', label: 'WINDOW', pts: () => [[170, 40], [770, 40], [770, 520], [170, 520]] },
    { id: 'recorder', label: 'TAPE RECORDER', pts: () => [[1398, 528], [1592, 528], [1592, 644], [1398, 644]] },
    { id: 'clock', label: 'CLOCK', pts: () => [[636, 524], [784, 524], [784, 596], [636, 596]] },
    { id: 'calendar', label: 'CALENDAR', pts: () => [[818, 96], [952, 96], [952, 300], [818, 300]] },
    { id: 'mug', label: 'TEA', pts: () => [[1448, 846], [1580, 846], [1580, 980], [1448, 980]] },
    { id: 'lamp', label: 'LAMP', pts: () => [[1410, 240], [1770, 240], [1770, 720], [1600, 720], [1600, 520], [1410, 400]] }
  ];

  /* ---------------- public ---------------- */
  const Scene = {
    S, W, H, PANE,
    init(cv) {
      canvas = cv; ctx = canvas.getContext('2d');
      light = mk(W / 2, H / 2); lctx = light.getContext('2d');
      ext = mk(PANE.w, PANE.h); ectx = ext.getContext('2d');
      buildGrain();
      buildExteriorLayers();
      buildAlbedo();
      Scene.resize();
      window.addEventListener('resize', Scene.resize);
    },
    rebuild() { buildAlbedo(); notepadDirty = true; },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = window.innerWidth, ch = window.innerHeight;
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
      const s = Math.max(cw / W, ch / H) * 1.0;
      const s2 = Math.min(cw / W, ch / H);
      view.s = U.lerp(s2, s, 0.55) * dpr;
      view.ox = (canvas.width - W * view.s) / 2;
      view.oy = (canvas.height - H * view.s) / 2;
      view.dpr = dpr;
    },
    setNotepad(rows) { S.notepadRows = rows; notepadDirty = true; },
    toScene(cx, cy) {
      const x = (cx * view.dpr - view.ox - view.dx) / view.s, y = (cy * view.dpr - view.oy - view.dy) / view.s;
      return [x, y];
    },
    hit(cx, cy) {
      const [x, y] = Scene.toScene(cx, cy);
      for (const h of HITS) { if (h.when && !h.when()) continue; if (inPoly(x, y, h.pts())) return h; }
      return null;
    },
    frame(now) {
      const t = (now - t0) / 1000;
      const dt = Math.min(0.05, (now - (Scene._last || now)) / 1000); Scene._last = now;
      S.lamp += (S.lampTarget - S.lamp) * Math.min(1, dt * 9);
      S.glow += ((S.radioOn ? 1 : 0) - S.glow) * Math.min(1, dt * (S.radioOn ? 1.4 : 6));
      S.blinds += (S.blindsTarget - S.blinds) * Math.min(1, dt * 3);
      S.red += (S.redTarget - S.red) * Math.min(1, dt * 1.5);
      S.figure += (S.figureTarget - S.figure) * Math.min(1, dt * 0.8);
      S.fade += (S.fadeTarget - S.fade) * Math.min(1, dt * 1.6);
      if (!S.reduceFlicker && S.flickerOn) S.flicker = Math.random() < 0.08 ? U.rand(0.3, 0.9) : S.flicker * 0.7; else S.flicker *= 0.8;

      drawExterior(ectx, PANE.w, PANE.h, t, dt);
      drawLight(t);

      const g = ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
      view.dx = Math.sin(t * 0.13) * 5 * view.dpr; view.dy = Math.sin(t * 0.09 + 1) * 4 * view.dpr;
      g.setTransform(view.s, 0, 0, view.s, view.ox + view.dx, view.oy + view.dy);
      g.drawImage(ext, PANE.x, PANE.y);
      g.drawImage(albedo, 0, 0);
      drawDynamicAlbedo(g, t);
      g.globalCompositeOperation = 'multiply';
      g.drawImage(light, 0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      drawEmissive(g, t);
      drawSmoke(g, t, dt);
      // hover outline
      if (S.hover) {
        const h = HITS.find(x => x.id === S.hover);
        if (h) {
          poly(g, h.pts());
          g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,245,230,.035)'; g.fill(); g.globalCompositeOperation = 'source-over';
          g.strokeStyle = 'rgba(236,228,212,.28)'; g.lineWidth = 1.5; g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]);
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      film(g, t, canvas.width, canvas.height);
      if (S.fade > 0.002) { g.fillStyle = 'rgba(0,0,0,' + S.fade + ')'; g.fillRect(0, 0, canvas.width, canvas.height); }
    },
    drawExterior(g, w, h, t, dt) { drawExterior(g, w, h, t, dt, true); },
    film,
    knob, screw, rr, rad, lin, seg, mk, fbm, star
  };
  window.Scene = Scene;
})();
