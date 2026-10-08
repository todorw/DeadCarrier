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
})(typeof window !== 'undefined' ? window : globalThis);
