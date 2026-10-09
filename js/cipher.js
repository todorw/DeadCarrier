/* DEAD CARRIER — cipher.js
 * Straddling checkerboard + one-time pad, the same scheme Cold War "illegals" used.
 *
 *        0  1  2  3  4  5  6  7  8  9
 *        A  T  ·  O  N  E  ·  S  I  R      <- "AT ONE SIR": the 8 commonest letters get one digit
 *    2   B  C  D  F  G  H  J  K  L  M
 *    6   P  Q  U  V  W  X  Y  Z  _  /      <- 68 = space, 69 = figures shift (digits written doubled)
 *
 * Encryption: plaintext digit + key digit (mod 10, no carry). Decryption: subtract, never borrow.
 */
(function (root) {
  'use strict';

  const TOP = { A: '0', T: '1', O: '3', N: '4', E: '5', S: '7', I: '8', R: '9' };
  const ROW2 = 'BCDFGHJKLM';
  const ROW6 = 'PQUVWXYZ';
  const SPACE = '68', FIG = '69';

  const ENC = {};
  for (const k in TOP) ENC[k] = TOP[k];
  for (let i = 0; i < ROW2.length; i++) ENC[ROW2[i]] = '2' + i;
  for (let i = 0; i < ROW6.length; i++) ENC[ROW6[i]] = '6' + i;
  const DEC1 = {};
  for (const k in TOP) DEC1[TOP[k]] = k;

  const BOARD = {
    top: ['A', 'T', '', 'O', 'N', 'E', '', 'S', 'I', 'R'],
    row2: ROW2.split(''),
    row6: ROW6.split('').concat(['␣', '/'])
  };

  function clean(text) {
    return String(text)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[Đđ]/g, 'D').replace(/[Łł]/g, 'L').replace(/ß/g, 'SS')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* text -> digit string (not padded) */
  function encodeText(text) {
    const t = clean(text);
    let out = '';
    let fig = false;
    for (const ch of t) {
      if (/[0-9]/.test(ch)) {
        if (!fig) { out += FIG; fig = true; }
        out += ch + ch;
        continue;
      }
      if (fig) { out += FIG; fig = false; }
      out += ch === ' ' ? SPACE : ENC[ch];
    }
    if (fig) out += FIG;
    return out;
  }

  /* pad to a multiple of 5 with spaces (68); k pairs where (len + 2k) % 5 == 0 */
  function pad(digits) {
    let d = digits;
    let guard = 0;
    while (d.length % 5 !== 0 && guard++ < 5) d += SPACE;
    return d;
  }

  /* digit string -> { text, spans: [[start,end) per output char] } — garbles naturally on bad input */
  function decodeDigits(ds) {
    let text = '';
    const spans = [];
    let i = 0, fig = false;
    while (i < ds.length) {
      const a = ds[i];
      if (a === '?' ) { text += '·'; spans.push([i, i + 1]); i++; continue; }
      if (fig) {
        const pair = ds.substr(i, 2);
        if (pair === FIG) { fig = false; i += 2; continue; }
        if (pair.length === 2 && pair[0] === pair[1]) { text += pair[0]; spans.push([i, i + 2]); i += 2; continue; }
        text += '·'; spans.push([i, i + 2]); i += 2; continue;
      }
      if (a === '2' || a === '6') {
        const b = ds[i + 1];
        if (b === undefined) { i++; continue; }
        if (b === '?') { text += '·'; spans.push([i, i + 2]); i += 2; continue; }
        if (a === '2') { text += ROW2[+b]; spans.push([i, i + 2]); i += 2; continue; }
        if (b === '8') { text += ' '; spans.push([i, i + 2]); i += 2; continue; }
        if (b === '9') { fig = true; i += 2; continue; }
        text += ROW6[+b]; spans.push([i, i + 2]); i += 2; continue;
      }
      text += DEC1[a] || '·';
      spans.push([i, i + 1]);
      i++;
    }
    return { text: text.replace(/\s+$/, ''), spans };
  }

  /* --- deterministic one-time pad sheets --- */
  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const sheetCache = {};
  function sheet(id, groups) {
    const n = groups || 60;
    const key = id + ':' + n;
    if (sheetCache[key]) return sheetCache[key];
    const r = rng(hash('KOLYBEL/' + id));
    const g = [];
    for (let i = 0; i < n; i++) {
      let s = '';
      for (let j = 0; j < 5; j++) s += Math.floor(r() * 10);
      g.push(s);
    }
    sheetCache[key] = g;
    return g;
  }

  function addDigits(a, b) { let s = ''; for (let i = 0; i < a.length; i++) s += (+a[i] + +b[i]) % 10; return s; }
  function subDigits(a, b) {
    let s = '';
    for (let i = 0; i < a.length; i++) {
      if (!/[0-9]/.test(a[i]) || !/[0-9]/.test(b[i])) { s += '?'; continue; }
      s += (+a[i] - +b[i] + 10) % 10;
    }
    return s;
  }
  function toGroups(d) { const g = []; for (let i = 0; i < d.length; i += 5) g.push(d.substr(i, 5)); return g; }

  /* text + sheet id -> cipher groups (indicator excluded) */
  function encrypt(text, sheetId) {
    const plain = toGroups(pad(encodeText(text)));
    const keys = sheet(sheetId);
    if (plain.length > keys.length) throw new Error('message longer than pad sheet');
    return plain.map((g, i) => addDigits(g, keys[i]));
  }

  /* cipher groups (strings, may contain '?' or be short) + sheet id -> { digits, text, spans } */
  function decrypt(groups, sheetId) {
    const keys = sheet(sheetId);
    const digits = groups.map((g, i) => subDigits((g + '?????').slice(0, 5), keys[i] || '00000')).join('');
    const d = decodeDigits(digits);
    return { digits, text: d.text, spans: d.spans };
  }

  const api = { BOARD, clean, encodeText, pad, decodeDigits, sheet, encrypt, decrypt, toGroups, subDigits };
  root.Cipher = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
