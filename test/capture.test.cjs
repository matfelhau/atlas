const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanRect, fileName } = require('../electron/capture.cjs');

const bounds = { width: 860, height: 560 };

test('cleanRect rounds a valid rect', () => {
  assert.deepEqual(cleanRect({ x: 10.4, y: 20.6, width: 300.2, height: 200.5 }, bounds), { x: 10, y: 21, width: 300, height: 201 });
});
test('cleanRect clips a 1 px rounding overshoot', () => {
  assert.deepEqual(cleanRect({ x: 0, y: 0, width: 860.4, height: 560.4 }, bounds), { x: 0, y: 0, width: 860, height: 560 });
});
test('cleanRect rejects rects outside the bounds', () => {
  assert.equal(cleanRect({ x: 700, y: 0, width: 300, height: 100 }, bounds), null);
  assert.equal(cleanRect({ x: -5, y: 0, width: 100, height: 100 }, bounds), null);
  assert.equal(cleanRect({ x: 0, y: 0, width: 100, height: 900 }, bounds), null);
});
test('cleanRect rejects empty, negative and non-numeric sizes', () => {
  assert.equal(cleanRect({ x: 0, y: 0, width: -10, height: 100 }, bounds), null);
  assert.equal(cleanRect({ x: 0, y: 0, width: 0, height: 100 }, bounds), null);
  assert.equal(cleanRect({ x: 0, y: 0, width: '10', height: 10 }, bounds), null);
  assert.equal(cleanRect({ x: 0, y: 0, width: NaN, height: 10 }, bounds), null);
});
test('cleanRect rejects non-objects and bad bounds', () => {
  for (const v of [null, undefined, 5, 'x', []]) assert.equal(cleanRect(v, bounds), null);
  assert.equal(cleanRect({ x: 0, y: 0, width: 10, height: 10 }, null), null);
});
test('fileName for a known game and date', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  assert.equal(fileName('genshin', ['genshin', 'hsr'], now), 'atlas-genshin-characters-2026-12-08.png');
});
test('fileName for an unknown game or bad input is null', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  assert.equal(fileName('nope', ['genshin'], now), null);
  assert.equal(fileName(null, ['genshin'], now), null);
  assert.equal(fileName('genshin', ['genshin'], NaN), null);
});

const { fitRect } = require('../electron/capture.cjs');
test('fitRect keeps a rect that fits and clips one that sticks out (860x560)', () => {
  assert.deepEqual(fitRect({ x: 20, y: 80, width: 800, height: 400 }, bounds), { x: 20, y: 80, width: 800, height: 400, clipped: false });
  assert.deepEqual(fitRect({ x: 20, y: 80, width: 800, height: 900 }, bounds), { x: 20, y: 80, width: 800, height: 480, clipped: true });
  assert.deepEqual(fitRect({ x: 20, y: -40, width: 800, height: 300 }, bounds), { x: 20, y: 0, width: 800, height: 260, clipped: true });
  assert.deepEqual(fitRect({ x: 0, y: 0, width: 860.4, height: 560.4 }, bounds), { x: 0, y: 0, width: 860, height: 560, clipped: false });
});
test('fitRect rejects invalid or fully offscreen rects', () => {
  assert.equal(fitRect({ x: 0, y: 700, width: 100, height: 100 }, bounds), null);
  assert.equal(fitRect({ x: 900, y: 0, width: 100, height: 100 }, bounds), null);
  assert.equal(fitRect({ x: 0, y: 0, width: 0, height: 10 }, bounds), null);
  assert.equal(fitRect({ x: 0, y: 0, width: NaN, height: 10 }, bounds), null);
  assert.equal(fitRect(null, bounds), null);
  assert.equal(fitRect({ x: 0, y: 0, width: 10, height: 10 }, null), null);
});
