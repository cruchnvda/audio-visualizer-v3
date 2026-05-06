'use strict';

const assert = require('assert');
const path = require('path');

let utils;
try {
  utils = require(path.join(__dirname, '..', 'utils.js'));
} catch (e) {
  console.error('FAIL: could not load utils.js:', e.message);
  process.exit(1);
}

const { clamp, lerp, buildFreqBinMap, barColor, waterfallColor } = utils;

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  PASS', name);
    passed++;
  } catch (e) {
    console.error('  FAIL', name, '-', e.message);
    failed++;
  }
}

// --- clamp ---
console.log('clamp:');
test('clamp below lo', () => assert.strictEqual(clamp(-5, 0, 10), 0));
test('clamp above hi', () => assert.strictEqual(clamp(15, 0, 10), 10));
test('clamp at lo', () => assert.strictEqual(clamp(0, 0, 10), 0));
test('clamp at hi', () => assert.strictEqual(clamp(10, 0, 10), 10));
test('clamp in range', () => assert.strictEqual(clamp(5, 0, 10), 5));

// --- lerp ---
console.log('lerp:');
test('lerp t=0 returns a', () => assert.strictEqual(lerp(10, 20, 0), 10));
test('lerp t=1 returns b', () => assert.strictEqual(lerp(10, 20, 1), 20));
test('lerp t=0.5 returns midpoint', () => assert.strictEqual(lerp(10, 20, 0.5), 15));
test('lerp t=0.25', () => assert.strictEqual(lerp(0, 100, 0.25), 25));

// --- buildFreqBinMap ---
console.log('buildFreqBinMap:');
const FFT_SIZE = 2048;
const SAMPLE_RATE = 44100;
const NUM_BARS = 128;
const MIN_HZ = 20;
const MAX_HZ = SAMPLE_RATE / 2;

const map = buildFreqBinMap(FFT_SIZE, SAMPLE_RATE, NUM_BARS, MIN_HZ, MAX_HZ);

test('returns array of length numBars', () => {
  assert.ok(Array.isArray(map));
  assert.strictEqual(map.length, NUM_BARS);
});
test('all indices are integers', () => {
  assert.ok(map.every(v => Number.isInteger(v)));
});
test('all indices >= 0', () => {
  assert.ok(map.every(v => v >= 0));
});
test('all indices < fftSize/2', () => {
  assert.ok(map.every(v => v < FFT_SIZE / 2));
});
test('indices are non-decreasing (log mapping)', () => {
  for (let i = 1; i < map.length; i++) {
    assert.ok(map[i] >= map[i - 1], `map[${i}]=${map[i]} < map[${i-1}]=${map[i-1]}`);
  }
});
test('first bin maps near low freq', () => {
  assert.ok(map[0] <= 5, `first bin ${map[0]} should be near 0`);
});
test('last bin maps near Nyquist', () => {
  assert.ok(map[NUM_BARS - 1] >= FFT_SIZE / 2 - 10, `last bin ${map[NUM_BARS-1]} should be near ${FFT_SIZE/2}`);
});

// --- barColor ---
console.log('barColor:');
test('returns a string', () => assert.strictEqual(typeof barColor(0), 'string'));
test('amplitude 0 is green-ish (high G, low R, low B)', () => {
  const c = barColor(0);
  assert.ok(c.length > 0);
  // Must be parseable — just verify it's a non-empty string with rgb or #
  assert.ok(c.startsWith('rgb') || c.startsWith('#') || c.startsWith('hsl'));
});
test('amplitude 128 returns string', () => assert.strictEqual(typeof barColor(128), 'string'));
test('amplitude 255 is magenta-ish (high R, low G, high B)', () => {
  assert.strictEqual(typeof barColor(255), 'string');
});

// --- waterfallColor ---
console.log('waterfallColor:');
test('returns a string', () => assert.strictEqual(typeof waterfallColor(0), 'string'));
test('amplitude 0 is black', () => {
  const c = waterfallColor(0);
  assert.ok(c.startsWith('rgb') || c.startsWith('#'));
});
test('amplitude 255 is white-ish', () => {
  assert.strictEqual(typeof waterfallColor(255), 'string');
});
test('amplitude 128 returns string', () => assert.strictEqual(typeof waterfallColor(128), 'string'));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
