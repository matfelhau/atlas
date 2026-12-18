// Resin counter, teapot and realm shop text (electron/scan-hud.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseHud, parseTeapot, parseShop } = require('../electron/scan-hud.cjs');

test('teapot: coins, cap and trust rank', () => {
  assert.deepEqual(parseTeapot('Realm Currency 2140/2400\nTrust Rank 8'), { coins: { value: 2140, cap: 2400 }, rank: 8 });
  assert.deepEqual(parseTeapot('Realm Currency: 2,140 / 2,400  Trust Rank: 10'), { coins: { value: 2140, cap: 2400 }, rank: 10 });
  assert.deepEqual(parseTeapot('realm currency 0/300'), { coins: { value: 0, cap: 300 }, rank: null });
});

test('teapot: missing rank gives null, bad coins give null', () => {
  assert.equal(parseTeapot('Realm Currency 2140/2400').rank, null);
  assert.equal(parseTeapot('Trust Rank 8'), null);
  assert.equal(parseTeapot('Realm Currency 3000/2400'), null, 'value above cap');
  assert.equal(parseTeapot('Realm Currency 5/0'), null, 'cap zero');
  assert.equal(parseTeapot('Realm Currency abc/def'), null);
  for (const v of ['', null, undefined, 12, 'lorem ipsum\n\n']) assert.equal(parseTeapot(v), null);
});

test('shop: names, quantity and sold out', () => {
  const rows = parseShop('Fresh Fish x10\nMystic Enhancement Ore × 5 Sold Out\nSealed Cabin Plan\nSold Out\nCrown of Insight x1');
  assert.deepEqual(rows, [
    { name: 'Fresh Fish', qty: 10, soldOut: false },
    { name: 'Mystic Enhancement Ore', qty: 5, soldOut: true },
    { name: 'Sealed Cabin Plan', qty: null, soldOut: true },
    { name: 'Crown of Insight', qty: 1, soldOut: false },
  ]);
});

test('shop: headers, numbers and garbage are skipped', () => {
  assert.deepEqual(parseShop('Realm Currency 2140/2400\nTrust Rank 8\n12\n!!\n'), []);
  assert.deepEqual(parseShop('Sold Out'), []);
  for (const v of ['', null, undefined, 7]) assert.deepEqual(parseShop(v), []);
});

test('shop: ordinary menu text without a quantity or Sold Out gives nothing', () => {
  assert.deepEqual(parseShop('Settings\nAudio Language\nDisplay Brightness\nPaimon Menu'), []);
  assert.deepEqual(parseShop('Fresh Fish\nCrown of Insight'), [], 'names alone are not anchors');
  assert.deepEqual(parseShop('Settings\nFresh Fish x10').map((i) => i.name), ['Fresh Fish'], 'only anchored lines are kept');
});

test('shop: at most 40 rows', () => {
  const text = Array.from({ length: 60 }, (_, i) => `Item number ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))} x1`).join('\n');
  assert.equal(parseShop(text).length, 40);
});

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
