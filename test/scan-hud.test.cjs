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
  assert.deepEqual(parseEndgame(text, [w('Deepest', 20), w('12-3', 91), w('36/36', 84)], CFG), { mode: 'Spiral Abyss', score: null, cycles: null, stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 84 });
  assert.equal(parseEndgame(text, [w('12-3', 91), w('36/36', 55)], CFG).conf, 55);
  assert.equal(parseEndgame(text, [w('12', 60), w('3', 90), w('36/36', 99)], CFG).conf, 60, 'a split depth is still found');
});

test('endgame: stars only and depth only are reads, no words gives conf null', () => {
  assert.deepEqual(parseEndgame('Deepest Descent 33/36', [], CFG), { mode: 'Spiral Abyss', score: null, cycles: null, stars: 33, starsMax: 36, depth: null, conf: null });
  assert.deepEqual(parseEndgame('Deepest Descent 11-2', [w('11-2', 77)], CFG), { mode: 'Spiral Abyss', score: null, cycles: null, stars: null, starsMax: null, depth: { floor: 11, chamber: 2 }, conf: 77 });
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
  assert.deepEqual(parseEndgame('Imaginarium Theater\nAct 8', [w('8', 88), w('Act', 12)], CFG), { mode: 'Imaginarium Theater', score: null, cycles: null, stars: null, starsMax: null, depth: { act: 8 }, conf: 88 });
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
// --- Collections (idea 70): parseDexHome ---
const { parseDexHome } = require('../electron/scan/genshin-hud.cjs');
const DEX_CATS = [{ id: 'creatures', label: 'Creatures' }, { id: 'plants', label: 'Plants' }, { id: 'cooking', label: 'Cooking' }, { id: 'other', label: 'Other' }];

test('parseDexHome reads "96/160" on the label line', () => {
  assert.deepEqual(parseDexHome('Creatures 96/160\nPlants 44/50', [], DEX_CATS), [
    { id: 'creatures', have: 96, total: 160, conf: null },
    { id: 'plants', have: 44, total: 50, conf: null },
  ]);
});

test('parseDexHome reads "96 / 160" on the next line', () => {
  const r = parseDexHome('Creatures\n96 / 160\nPlants\n44/50', [], DEX_CATS);
  assert.deepEqual(r.map((x) => [x.id, x.have, x.total]), [['creatures', 96, 160], ['plants', 44, 50]]);
});

test('parseDexHome fixes misread digits like 9G/160 and l2/5O', () => {
  const r = parseDexHome('Creatures 9G/160\nPlants l2/5O', [], DEX_CATS);
  assert.deepEqual(r.map((x) => [x.id, x.have, x.total]), [['creatures', 96, 160], ['plants', 12, 50]]);
});

test('parseDexHome uses the lowest confidence of the count words', () => {
  const words = [{ text: 'Creatures', conf: 30 }, { text: '96', conf: 88 }, { text: '/', conf: 95 }, { text: '160', conf: 64 }];
  assert.equal(parseDexHome('Creatures 96/160', words, DEX_CATS)[0].conf, 64);
  assert.equal(parseDexHome('Creatures 96/160', [{ text: '96/160', conf: 81 }], DEX_CATS)[0].conf, 81);
});

test('parseDexHome never lets a count cross another category label', () => {
  const r = parseDexHome('Creatures\nPlants 44/50', [], DEX_CATS);
  assert.deepEqual(r.map((x) => [x.id, x.have, x.total]), [['plants', 44, 50]]);
  assert.equal(parseDexHome('Creatures Plants 44/50', [], DEX_CATS).some((x) => x.id === 'creatures'), false);
  assert.deepEqual(parseDexHome('Creatures 3/160\nPlants 44/50', [], DEX_CATS).map((x) => [x.id, x.have]), [['creatures', 3], ['plants', 44]]);
  assert.deepEqual(parseDexHome('Creatures\n3/160\nPlants 44/50', [], DEX_CATS).map((x) => [x.id, x.have]), [['creatures', 3], ['plants', 44]]);
});

test('parseDexHome skips a label with no count and an unknown label', () => {
  assert.deepEqual(parseDexHome('Creatures\nweird text\nPlants 44/50\nWeapons 3/9', [], DEX_CATS).map((x) => x.id), ['plants']);
});

test('parseDexHome skips impossible counts and returns [] for empty text', () => {
  assert.deepEqual(parseDexHome('Creatures 5/0\nPlants 99999/5', [], DEX_CATS), []);
  assert.deepEqual(parseDexHome('', [], DEX_CATS), []);
  assert.deepEqual(parseDexHome(null, null, DEX_CATS), []);
  assert.deepEqual(parseDexHome('Creatures 1/2', [], undefined), []);
});

// Codex on #308: one OCR line that holds two labels must not give either category the other's count.
for (const sep of [':', '/', ' | ', '|', ',', '', ' ']) {
  test(`parseDexHome rejects a count after two labels joined by ${JSON.stringify(sep)}`, () => {
    const words = [{ text: '44/50', conf: 98 }];
    const r = parseDexHome(`Creatures${sep}Plants 44/50`, words, DEX_CATS);
    assert.deepEqual(r, [], 'neither Creatures nor Plants takes 44/50');
    const two = parseDexHome(`Creatures 3/160\nCreatures${sep}Plants 44/50`, words, DEX_CATS);
    assert.deepEqual(two.map((x) => [x.id, x.have, x.total]), [['creatures', 3, 160]], 'Creatures keeps 3/160');
  });
}

test('parseDexHome rejects a next-line count when the label line also names another category', () => {
  assert.deepEqual(parseDexHome('Creatures:Plants\n44/50', [], DEX_CATS), []);
});

test('parseDexHome still reads a label that contains another label as a word', () => {
  const cats = [{ id: 'fish', label: 'Fish' }, { id: 'rare', label: 'Rare fish' }];
  assert.deepEqual(parseDexHome('Rare fish 4/20', [], cats).map((x) => [x.id, x.have]), [['rare', 4]]);
  assert.deepEqual(parseDexHome('Rare fish 4/20\nFish 9/30', [], cats).map((x) => [x.id, x.have]), [['fish', 9], ['rare', 4]]);
});

// Codex on #308: "44/50" at 15% confidence passed because punctuation tokens have conf null and wrapped words did not match.
const { UNSURE } = require('../electron/scan-confidence.cjs');
for (const [name, words] of [
  ['plain tokens with a null-conf slash', [{ text: '44', conf: 15 }, { text: '/', conf: null }, { text: '50', conf: 15 }]],
  ['one token wrapped in brackets', [{ text: '(44/50)', conf: 15 }]],
  ['a trailing comma', [{ text: '44/50,', conf: 15 }]],
  ['split at the slash', [{ text: '44/', conf: 15 }, { text: '50', conf: null }]],
  ['a slash glued to the total', [{ text: '44', conf: 15 }, { text: '/50', conf: null }]],
  ['a NaN slash', [{ text: '44', conf: 15 }, { text: '/', conf: NaN }, { text: '50', conf: 15 }]],
]) {
  test(`parseDexHome keeps low confidence (${name})`, () => {
    const r = parseDexHome('Plants 44/50', words, DEX_CATS);
    assert.equal(r.length, 1);
    assert.equal(r[0].conf, 15);
    const Dex = require('../electron/dex.cjs');
    const game = { id: 'pp', collections: { categories: DEX_CATS } };
    assert.ok(r[0].conf < UNSURE);
    assert.equal(Dex.applyRead({}, game, r, 1).status, 'unsure', 'a 15% read saves nothing');
  });
}

test('parseDexHome ignores punctuation-only tokens when the digits are sure', () => {
  const r = parseDexHome('Plants 44/50', [{ text: '44', conf: 90 }, { text: '/', conf: null }, { text: '50', conf: 85 }, { text: '|', conf: 5 }], DEX_CATS);
  assert.equal(r[0].conf, 85);
});

test('the Collections reader stays switched off', () => {
  assert.equal(require('../electron/games/petit-planet.cjs').collections.reader, false);
});

// Codex on #308 (93606e8): token boundaries and confidence, for all six categories.
const SIX = require('../electron/games/petit-planet.cjs').collections.categories;
const DexStore = require('../electron/dex.cjs');
for (const cat of SIX) {
  test(`parseDexHome ${cat.id}: "${cat.label}:44/50" at 15% is unsure, not a null conf`, () => {
    const r = parseDexHome(`${cat.label}:44/50`, [{ text: `${cat.label}:44/50`, conf: 15 }], SIX);
    assert.deepEqual(r.map((x) => [x.id, x.have, x.total, x.conf]), [[cat.id, 44, 50, 15]]);
    const split = parseDexHome(`${cat.label}:44/50`, [{ text: `${cat.label}:`, conf: 90 }, { text: '44/50', conf: 15 }], SIX);
    assert.equal(split[0].conf, 15);
    // a contributing word with no conf is unsure, never sure
    const noConf = parseDexHome(`${cat.label}:44/50`, [{ text: `${cat.label}:44/50` }], SIX);
    assert.ok(noConf[0].conf !== null && noConf[0].conf < 70);
    // a stored 3/160 is not overwritten by this read
    const game = { id: 'pp', collections: { categories: SIX } };
    const a = DexStore.applyRead({}, game, [{ id: cat.id, have: 3, total: 160, conf: 90 }], 1).all;
    const res = DexStore.applyRead(a, game, r, 2);
    assert.equal(res.status, 'unsure');
    assert.equal(res.all.pp.cats[cat.id].have, 3);
  });

  test(`parseDexHome ${cat.id}: "${cat.label} |44/50|" never turns pipes into 1`, () => {
    const r = parseDexHome(`${cat.label} |44/50|`, [{ text: '|44/50|', conf: 95 }], SIX);
    assert.deepEqual(r.map((x) => [x.id, x.have, x.total, x.conf]), [[cat.id, 44, 50, 95]]);
    const glued = parseDexHome(`${cat.label} |44/50|`, [{ text: '|44/', conf: 95 }, { text: '50|', conf: 40 }], SIX);
    assert.deepEqual(glued.map((x) => [x.have, x.total, x.conf]), [[44, 50, 40]]);
    assert.deepEqual(parseDexHome(`${cat.label} 9|/160`, [], SIX), [], 'a pipe inside the count is refused');
  });
}

// Codex on #308 (5fbfcc2f): a count fragmented by '|' or other noise is rejected, never truncated.
for (const cat of SIX) {
  test(`parseDexHome ${cat.id}: fragmented counts are rejected, clean shapes still read`, () => {
    for (const bad of ['4|4/50', '44/5|0', '4 4/50', '4 | 4/50', '44/5 | 0', '4|4 / 50']) {
      assert.deepEqual(parseDexHome(`${cat.label} ${bad}`, [], SIX), [], `"${bad}" same line`);
      assert.deepEqual(parseDexHome(`${cat.label}\n${bad}`, [], SIX), [], `"${bad}" next line`);
    }
    for (const ok of [`${cat.label} 44/50`, `${cat.label}:44/50`, `${cat.label} |44/50|`, `${cat.label}\n44 / 50`]) {
      assert.deepEqual(parseDexHome(ok, [], SIX).map((x) => [x.have, x.total]), [[44, 50]], ok);
    }
  });
}

// Codex on #308 (db4e1b56): a fraction followed by stray digits ("4/5 0", "4/5||0") is not a clean n/m token.
for (const cat of SIX) {
  test(`parseDexHome ${cat.id}: trailing stray digits are rejected and never overwrite a stored 3/160`, () => {
    const game = { id: 'pp', collections: { categories: SIX } };
    for (const bad of ['4/5 0', '4/5||0', '4/5 | | 0', '4/5  0', '4/5|0', '4/5 || 0']) {
      for (const text of [`${cat.label} ${bad}`, `${cat.label}\n${bad}`]) {
        const r = parseDexHome(text, [], SIX);
        assert.deepEqual(r, [], JSON.stringify(text));
        const stored = DexStore.applyRead({}, game, [{ id: cat.id, have: 3, total: 160, conf: 90 }], 1).all;
        const res = DexStore.applyRead(stored, game, r, 2);
        assert.equal(res.all.pp.cats[cat.id].have, 3, JSON.stringify(text));
        assert.equal(res.all.pp.cats[cat.id].total, 160, JSON.stringify(text));
      }
    }
    for (const ok of [`${cat.label} 4/5`, `${cat.label} 4/5 |`, `${cat.label} 4/5\nnext`, `${cat.label} |4/5|`]) {
      assert.deepEqual(parseDexHome(ok, [], SIX).map((x) => [x.have, x.total]), [[4, 5]], ok);
    }
  });
}

// Codex on #308 (d3b452a4): "4/5.0" and "4/5,0" parsed as 4/5. Any punctuation run followed by a digit is a fragment.
for (const cat of SIX) {
  test(`parseDexHome ${cat.id}: fraction followed by punctuation and a digit is rejected`, () => {
    const game = { id: 'pp', collections: { categories: SIX } };
    for (const bad of ['4/5.0', '4/5,0', '4/5. 0', '4/5;0', '4/5:0', '4/5-0', '4/5.|0', '4/5.5', '0.4/5', '0,4/5', '4.4/5']) {
      for (const text of [`${cat.label} ${bad}`, `${cat.label}\n${bad}`]) {
        const r = parseDexHome(text, [], SIX);
        assert.deepEqual(r, [], JSON.stringify(text));
        const stored = DexStore.applyRead({}, game, [{ id: cat.id, have: 3, total: 160, conf: 90 }], 1).all;
        const res = DexStore.applyRead(stored, game, r, 2);
        assert.equal(res.all.pp.cats[cat.id].have, 3, JSON.stringify(text));
        assert.equal(res.all.pp.cats[cat.id].total, 160, JSON.stringify(text));
      }
    }
    for (const ok of [`${cat.label} 4/5.`, `${cat.label} 4/5,`, `${cat.label} (4/5)`, `${cat.label} 4/5 .`]) {
      assert.deepEqual(parseDexHome(ok, [], SIX).map((x) => [x.have, x.total]), [[4, 5]], ok);
    }
  });
}
