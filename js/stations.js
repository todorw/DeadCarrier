/* DEAD CARRIER — stations.js
 * What lives on the band. Each station is a generator of timed events (see audio.js).
 */
(function () {
  'use strict';
  const A = window.AudioEngine;

  const FREQ = {
    GHOST: 6370,
    MORSE: 3982,
    BUZZER: 4693,
    LULLABY: 5427,
    DIRECTORATE: 5431,
    ACTIVATION: 7709,
    POLITE: 8315,
    CHOIR: 9430
  };
  const BAND = { min: 3000, max: 9999 };
})();
