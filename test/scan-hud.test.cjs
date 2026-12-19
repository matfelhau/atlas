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

// Endgame result screen (idea 100): parseEndgame with a made-up config, so the real wording is not tested here.
const { parseEndgame } = require('../electron/scan/genshin-hud.cjs');
const CFG = {
  'Spiral Abyss': { label: 'Deepest Descent', depth: 'floor-chamber', starsMax: 36 },
  'Imaginarium Theater': { label: 'Imaginarium Theater', depth: 'act', starsMax: null },
};
const w = (text, conf) => ({ text, conf, box: { x: 0, y: 0, width: 10, height: 10 } });

test('endgame: Abyss stars and depth, with the lowest confidence of the words that hold the digits', () => {
  const text = 'Deepest Descent 12-3\nStars 36/36';
  assert.deepEqual(parseEndgame(text, [w('Deepest', 20), w('12-3', 91), w('36/36', 84)], CFG), { mode: 'Spiral Abyss', stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 84 });
  assert.equal(parseEndgame(text, [w('12-3', 91), w('36/36', 55)], CFG).conf, 55);
  assert.equal(parseEndgame(text, [w('12', 60), w('3', 90), w('36/36', 99)], CFG).conf, 60, 'a split depth is still found');
});

test('endgame: stars only and depth only are reads, no words gives conf null', () => {
  assert.deepEqual(parseEndgame('Deepest Descent 33/36', [], CFG), { mode: 'Spiral Abyss', stars: 33, starsMax: 36, depth: null, conf: null });
  assert.deepEqual(parseEndgame('Deepest Descent 11-2', [w('11-2', 77)], CFG), { mode: 'Spiral Abyss', stars: null, starsMax: null, depth: { floor: 11, chamber: 2 }, conf: 77 });
  assert.equal(parseEndgame('Deepest Descent 11-2', [w('Deepest', 10)], CFG).conf, null, 'words without the digits do not count');
  assert.equal(parseEndgame('Deepest Descent 11-2', [{ text: '11-2' }], CFG).conf, null, 'a word without conf does not count');
  assert.equal(parseEndgame('Deepest Descent 11-2', null, CFG).conf, null);
});

test('endgame: the label is required, and so is at least one value', () => {
  assert.equal(parseEndgame('Stars 36/36 12-3', [], CFG), null);
  assert.equal(parseEndgame('Deepest Descent', [], CFG), null);
  assert.equal(parseEndgame('', [], CFG), null);
  assert.equal(parseEndgame(null, [], CFG), null);
  assert.equal(parseEndgame('Deepest Descent 12-3', [], null), null);
  assert.equal(parseEndgame('Deepest Descent 12-3', [], {}), null);
  assert.equal(parseEndgame('deepest descent 12-3', [], CFG).depth.floor, 12, 'the label is not case sensitive');
});

test('endgame: values outside the limits are dropped as misreads', () => {
  assert.equal(parseEndgame('Deepest Descent 40/36', [], CFG), null, 'stars above the max');
  assert.equal(parseEndgame('Deepest Descent 30/40', [], CFG), null, 'another max is not our total');
  assert.equal(parseEndgame('Deepest Descent 13-1', [], CFG), null, 'floor 13');
  assert.equal(parseEndgame('Deepest Descent 0-1', [], CFG), null);
  assert.equal(parseEndgame('Deepest Descent 12-4', [], CFG), null, 'chamber 4');
  assert.deepEqual(parseEndgame('Deepest Descent 13-1 36/36', [], CFG).depth, null, 'a bad depth keeps the good stars');
  assert.equal(parseEndgame('Deepest Descent 13-1 36/36', [], CFG).stars, 36);
  assert.equal(parseEndgame('Imaginarium Theater Act 11', [], CFG), null, 'act 11');
  assert.equal(parseEndgame('Imaginarium Theater Act 0', [], CFG), null);
});

test('endgame: a Theater act is read with stars null, and stars are not read when starsMax is null', () => {
  assert.deepEqual(parseEndgame('Imaginarium Theater\nAct 8', [w('8', 88), w('Act', 12)], CFG), { mode: 'Imaginarium Theater', stars: null, starsMax: null, depth: { act: 8 }, conf: 88 });
  assert.equal(parseEndgame('Imaginarium Theater Act 8 12/36', [], CFG).stars, null);
  assert.equal(parseEndgame('Imaginarium Theater 12/36', [], CFG), null, 'no act and no readable stars');
});

test('endgame: the confidence is clamped to 0 to 100 and rounded', () => {
  assert.equal(parseEndgame('Deepest Descent 12-3', [w('12-3', 87.6)], CFG).conf, 88);
  assert.equal(parseEndgame('Deepest Descent 12-3', [w('12-3', 130)], CFG).conf, 100);
});

test('endgame: words that carry brackets or stray marks still count, so a low-confidence star count is never read as sure', () => {
  const text = 'Deepest Descent 11-2\nStars (33 / 36)';
  const words = [w('11-2', 95), w('(33', 15), w('/', 90), w('36)', 15)];
  assert.equal(parseEndgame(text, words, CFG).conf, 15, 'the 15 on the star digits wins over the 95 on the depth');
  const Log = require('../electron/endgame-log.cjs');
  const read = parseEndgame(text, words, CFG);
  const saved = Log.record({}, ['genshin'], 'genshin', { ...read, teams: {} }, 1766000000000);
  assert.equal(saved.status, 'unsure');
  assert.equal(saved.all.genshin.runs[0].sure, false);
});

test('endgame: a token that no word matches takes the lowest digit-word confidence, and no words still gives null', () => {
  const text = 'Deepest Descent 12-3';
  assert.equal(parseEndgame(text, [w('1', 30), w('2', 90), w('3', 90)], CFG).conf, 30);
  assert.equal(parseEndgame(text, [w('Deepest', 10), w('Descent', 10)], CFG).conf, null, 'no digit words at all');
  assert.equal(parseEndgame(text, [], CFG).conf, null);
});
