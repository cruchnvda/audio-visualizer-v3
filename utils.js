/* global self */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AudioUtils = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MIN_HZ = 20;

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * Build a log-spaced mapping from bar index → FFT bin index.
   * Returns an Int32Array of length numBars.
   */
  function buildFreqBinMap(fftSize, sampleRate, numBars, minHz, maxHz) {
    const halfBins = fftSize / 2;
    const hzPerBin = sampleRate / fftSize;
    const logMin = Math.log(minHz);
    const logMax = Math.log(maxHz);
    const result = new Array(numBars);
    for (let i = 0; i < numBars; i++) {
      const t = i / (numBars - 1);
      const hz = Math.exp(logMin + t * (logMax - logMin));
      result[i] = clamp(Math.round(hz / hzPerBin), 0, halfBins - 1);
    }
    return result;
  }

  /**
   * Map amplitude 0–255 to a CSS rgb() string.
   * Gradient: green → yellow → red → magenta
   */
  function barColor(amp) {
    amp = clamp(amp, 0, 255);
    let r, g, b;
    if (amp < 85) {
      // green → yellow
      const t = amp / 85;
      r = Math.round(lerp(0, 255, t));
      g = 200;
      b = 0;
    } else if (amp < 170) {
      // yellow → red
      const t = (amp - 85) / 85;
      r = 255;
      g = Math.round(lerp(200, 0, t));
      b = 0;
    } else {
      // red → magenta
      const t = (amp - 170) / 85;
      r = 255;
      g = 0;
      b = Math.round(lerp(0, 255, t));
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /**
   * Map amplitude 0–255 to a CSS rgb() string.
   * Gradient: black → blue → cyan → green → yellow → red → white
   */
  function waterfallColor(amp) {
    amp = clamp(amp, 0, 255);
    let r, g, b;
    const seg = 255 / 6;
    if (amp < seg) {
      // black → blue
      const t = amp / seg;
      r = 0; g = 0; b = Math.round(lerp(0, 255, t));
    } else if (amp < seg * 2) {
      // blue → cyan
      const t = (amp - seg) / seg;
      r = 0; g = Math.round(lerp(0, 255, t)); b = 255;
    } else if (amp < seg * 3) {
      // cyan → green
      const t = (amp - seg * 2) / seg;
      r = 0; g = 255; b = Math.round(lerp(255, 0, t));
    } else if (amp < seg * 4) {
      // green → yellow
      const t = (amp - seg * 3) / seg;
      r = Math.round(lerp(0, 255, t)); g = 255; b = 0;
    } else if (amp < seg * 5) {
      // yellow → red
      const t = (amp - seg * 4) / seg;
      r = 255; g = Math.round(lerp(255, 0, t)); b = 0;
    } else {
      // red → white
      const t = (amp - seg * 5) / seg;
      r = 255; g = Math.round(lerp(0, 255, t)); b = Math.round(lerp(0, 255, t));
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  return { clamp, lerp, buildFreqBinMap, barColor, waterfallColor };
}));
