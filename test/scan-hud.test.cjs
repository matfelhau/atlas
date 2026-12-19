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

// --- Artifact inventory and domain entry (ideas 96 and 123) ---
const { parseDomainEntry } = require('../electron/scan/genshin-hud.cjs');
const { parseInventoryPiece } = require('../electron/scan/genshin.cjs');
const Scanner = require('../electron/scanner.cjs');
const invData = require('../electron/scan/genshin.cjs').namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
const PIECE = 'Gilded Corsage\nFlower of Life\nHP\n4,780\n+20\n• CRIT Rate+10.5%\n• CRIT DMG+14.0%\n• ATK+5.8%\n• Energy Recharge+6.5%\nEmblem of Severed Fate:';

test('parseInventoryPiece reads the piece and has no wearer without an Equipped line', () => {
  const r = parseInventoryPiece(PIECE, invData);
  assert.equal(r.relic.slot, 'flower');
  assert.deepEqual(r.relic.main, { prop: 'FIGHT_PROP_HP', value: 4780 });
  assert.equal(r.relic.level, 20);
  assert.equal(r.char, null);
});

test('parseInventoryPiece matches "Equipped: {name}" against the characters', () => {
  const r = parseInventoryPiece(`${PIECE}\nEquipped: Mualani`, invData);
  assert.equal(r.char, 'mualani');
  assert.equal(parseInventoryPiece(`${PIECE}\nequipped : mualani`, invData).char, 'mualani');
  assert.equal(parseInventoryPiece(`${PIECE}\nEquipped: Someone Unlisted`, invData).char, null);
  assert.equal(parseInventoryPiece(`${PIECE}\nEquipped:`, invData).char, null);
  // An unmatched name is not the same as no Equipped line: only the second means confirmed unused.
  assert.equal(parseInventoryPiece(`${PIECE}\nEquipped: Someone Unlisted`, invData).unknownOwner, true);
  assert.equal(parseInventoryPiece(`${PIECE}\nEquipped:`, invData).unknownOwner, true);
  assert.equal(parseInventoryPiece(PIECE, invData).unknownOwner, false);
  assert.equal(parseInventoryPiece(`${PIECE}\nEquipped: Mualani`, invData).unknownOwner, false);
});

test('parseInventoryPiece gives null for text that is not an artifact', () => {
  for (const t of ['', null, undefined, 'Original Resin 143/200', 'Mualani\nLv. 90/90', 'Flower of Life']) assert.equal(parseInventoryPiece(t, invData), null);
  assert.equal(parseInventoryPiece(PIECE, null).relic.set, null);
});

test('parseDomainEntry reads the name after the Domain label, on the same line or the next', () => {
  assert.deepEqual(parseDomainEntry('Domain\nMidsummer Courtyard\nRecommended Level 90'), { name: 'Midsummer Courtyard' });
  assert.deepEqual(parseDomainEntry('Artifact Domain\nRidge Watch'), { name: 'Ridge Watch' });
  assert.deepEqual(parseDomainEntry('Domain: Domain of Guyun'), { name: 'Domain of Guyun' });
  assert.deepEqual(parseDomainEntry('Domain - Hidden Palace\r\nStart'), { name: 'Hidden Palace' });
});

test('parseDomainEntry gives null without the label, without a name or with a junk name', () => {
  for (const t of ['', null, 'Midsummer Courtyard', 'Domain of Guyun', 'Domain', 'Domain\n', 'Domain\n12', 'Domain\nDomain', 'Domain\n' + 'x'.repeat(61)]) assert.equal(parseDomainEntry(t), null, String(t));
});
