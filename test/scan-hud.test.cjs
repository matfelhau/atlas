// Resin counter in the HUD text (electron/scan-hud.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseHud } = require('../electron/scan-hud.cjs');

test('Original Resin 143/200 gives 143', () => {
  assert.deepEqual(parseHud('Original Resin 143/200'), { resin: { value: 143, max: 200 } });
  assert.deepEqual(parseHud('Paimon\nOriginal Resin\n  8 / 200\n+'), { resin: { value: 8, max: 200 } });
  assert.deepEqual(parseHud('original resin: 0/200').resin.value, 0);
  assert.deepEqual(parseHud('Original Resin 200/200').resin.value, 200);
});

test('a small OCR slip in the label is tolerated', () => {
  assert.equal(parseHud('0riginal Res1n 143/200').resin, null, 'too far off');
  assert.equal(parseHud('Original Resin 143 / 200').resin.value, 143);
  assert.equal(parseHud('0riginal Resin 143/200').resin.value, 143);
});

test('a bare 143/200 without the label is ignored', () => {
  assert.deepEqual(parseHud('143/200'), { resin: null });
  assert.deepEqual(parseHud('Condensed Resin 3/5'), { resin: null });
});

test('a value above the cap or a different cap is ignored', () => {
  assert.equal(parseHud('Original Resin 201/200').resin, null);
  assert.equal(parseHud('Original Resin 999/200').resin, null);
  assert.equal(parseHud('Original Resin 143/160').resin, null);
});

test('OCR noise, empty and non-text input give null', () => {
  for (const t of ['', '   ', '#%$ ^& 12', 'Original Resin', 'Original Resin abc/200', null, undefined, 42]) assert.deepEqual(parseHud(t), { resin: null });
});

test('the first valid reading wins when text has a bad one first', () => {
  assert.equal(parseHud('Original Resin 250/200\nOriginal Resin 120/200').resin.value, 120);
});
