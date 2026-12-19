// Resin counter, teapot and realm shop text (electron/scan/genshin-hud.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseHud, parseTeapot, parseShop } = require('../electron/scan/genshin-hud.cjs');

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

// Bag counts (idea 99): the name from the detail panel, the number under the selected cell.
const { parseBag } = require('../electron/scan/genshin-hud.cjs');
const MATS = [{ id: '104342', name: 'Guide to Freedom' }, { id: '104341', name: 'Teachings of Freedom' }];
const CELL = { x: 100, y: 100, width: 90, height: 110 }; // the lower third starts at y 173
const word = (text, x, y, conf = 93) => ({ text, conf, box: { x, y, width: 30, height: 14 } });

test('bag: name and the count in the lower third of the selected cell', () => {
  const words = [word('Lv.2', 110, 110), word('12', 130, 185)];
  assert.deepEqual(parseBag('Guide to Freedom\nCharacter Talent Material', words, CELL, MATS), { id: '104342', count: 12, conf: 93 });
});

test('bag: thousands separator and a leading x', () => {
  assert.equal(parseBag('Guide to Freedom', [word('1,236', 120, 190)], CELL, MATS).count, 1236);
  assert.equal(parseBag('Guide to Freedom', [word('x46', 120, 190)], CELL, MATS).count, 46);
});

test('bag: an unknown name gives null', () => {
  assert.equal(parseBag('Mystery Dust', [word('12', 130, 185)], CELL, MATS), null);
  assert.equal(parseBag('', [word('12', 130, 185)], CELL, MATS), null);
});

test('bag: no selected cell gives null', () => {
  assert.equal(parseBag('Guide to Freedom', [word('12', 130, 185)], null, MATS), null);
});

test('bag: no number in the cell gives null, numbers in the upper part or in other cells are ignored', () => {
  assert.equal(parseBag('Guide to Freedom', [word('Guide', 120, 190)], CELL, MATS), null);
  assert.equal(parseBag('Guide to Freedom', [word('12', 130, 120)], CELL, MATS), null, 'upper part of the cell');
  assert.equal(parseBag('Guide to Freedom', [word('12', 300, 185)], CELL, MATS), null, 'another cell');
  assert.equal(parseBag('Guide to Freedom', [], CELL, MATS), null);
  assert.equal(parseBag('Guide to Freedom', [word('123456', 120, 190)], CELL, MATS), null, 'over the count cap');
});

test('bag: a word with no conf gives conf null, and a bad box is skipped', () => {
  assert.deepEqual(parseBag('Guide to Freedom', [{ text: '7', box: { x: 130, y: 185, width: 20, height: 14 } }], CELL, MATS), { id: '104342', count: 7, conf: null });
  assert.equal(parseBag('Guide to Freedom', [{ text: '7' }, { text: '7', box: { x: 'a' } }], CELL, MATS), null);
});

// Daily commissions and Battle Pass (idea 101): text fixtures, since the wording is not checked on real screenshots yet.
const { parseCommissions, parsePass } = require('../electron/scan/genshin-hud.cjs');
const dw = (text, conf) => ({ text, conf, box: { x: 0, y: 0, width: 10, height: 10 } });

test('commissions: reads done and total next to the label, with the lowest conf of the digit words', () => {
  const words = [dw('Commission', 40), dw('3/4', 91), dw('Done', 30)];
  assert.deepEqual(parseCommissions('Daily Commission 3/4', words, 'Commission'), { done: 3, total: 4, conf: 91 });
  assert.deepEqual(parseCommissions('Commission\n0 / 4', [dw('0', 88), dw('4', 72)], 'Commission'), { done: 0, total: 4, conf: 72 });
});

test('commissions: the label is needed, and the match ignores case', () => {
  assert.equal(parseCommissions('Progress 3/4', [], 'Commission'), null);
  assert.equal(parseCommissions('3/4', [], 'Commission'), null);
  assert.equal(parseCommissions('commission 3/4', [], 'Commission').done, 3);
  assert.equal(parseCommissions('Commission 3/4', [], ''), null);
  assert.equal(parseCommissions('Commission 3/4', [], undefined), null);
});

test('commissions: impossible values are rejected', () => {
  assert.equal(parseCommissions('Commission 5/4', [], 'Commission'), null);
  assert.equal(parseCommissions('Commission 1/0', [], 'Commission'), null);
  assert.equal(parseCommissions('Commission 1/12', [], 'Commission'), null);
  assert.equal(parseCommissions(null, [], 'Commission'), null);
});

test('commissions: no words gives conf null', () => {
  assert.equal(parseCommissions('Commission 3/4', [], 'Commission').conf, null);
  assert.equal(parseCommissions('Commission 3/4', undefined, 'Commission').conf, null);
});

const PASS_TEXT = 'Battle Pass\nLv. 41\n612/1000\nThis week 1,640/10,000';
test('pass: level with both progress pairs and the lowest word confidence', () => {
  const words = [dw('Lv.', 20), dw('41', 90), dw('612/1000', 75), dw('1,640/10,000', 82)];
  assert.deepEqual(parsePass(PASS_TEXT, words, 'Battle Pass'), { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, conf: 75 });
  assert.equal(parsePass('Battle Pass Level 7', [], 'Battle Pass').level, 7);
});

test('pass: level only leaves the rest null', () => {
  assert.deepEqual(parsePass('Battle Pass Lv.41', [dw('Lv.41', 66)], 'Battle Pass'), { level: 41, xp: null, xpMax: null, week: null, weekMax: null, conf: 66 });
});

test('pass: a pair on a week line is the weekly one, even when it comes first', () => {
  const r = parsePass('Battle Pass Lv. 3\nThis week 20/100', [], 'Battle Pass');
  assert.deepEqual([r.xp, r.week, r.weekMax], [null, 20, 100]);
});

test('pass: no label, no level or an impossible level gives null', () => {
  assert.equal(parsePass('Lv. 41 612/1000', [], 'Battle Pass'), null);
  assert.equal(parsePass('Battle Pass 612/1000', [], 'Battle Pass'), null);
  assert.equal(parsePass('Battle Pass Lv. 0', [], 'Battle Pass'), null);
  assert.equal(parsePass('Battle Pass Lv. 100', [], 'Battle Pass'), null);
  assert.equal(parsePass('Battle Pass Lv. 5', [], ''), null);
});

test('pass: a pair above its maximum is skipped', () => {
  const r = parsePass('Battle Pass Lv. 5\n900/100', [], 'Battle Pass');
  assert.deepEqual([r.xp, r.xpMax], [null, null]);
});

test('pass: no words gives conf null', () => {
  assert.equal(parsePass(PASS_TEXT, [], 'Battle Pass').conf, null);
});
