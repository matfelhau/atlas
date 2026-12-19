// Det delte tekstlaget i electron/scan-parse.cjs, med et oppdiktet skjema (ingen spilldata).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readLevel, readStats, readProp, parsePiece, parseEquip, parseScan, applyScan } = require('../electron/scan-parse.cjs');
const Conf = require('../electron/scan-confidence.cjs');

const LABELS = [['Zed', 'zed', false], ['Zed Rate', 'rate', false], ['Flat Zed', 'flat', true]];
const PROPS = [{ id: 'zed', label: 'Zed', percent: 'zed-percent' }, { id: 'rate', label: 'Zed Rate' }];

test('readLevel reads both labels, a misread slash, and refuses a level above the maximum', () => {
  assert.deepEqual(readLevel('Level 90/90'), { level: 90, max: 90 });
  assert.deepEqual(readLevel('Lv. 80/80'), { level: 80, max: 80 });
  assert.deepEqual(readLevel('Lv 80 7/80'), { level: 80, max: 80 }, 'a stray "7" read next to the slash');
  assert.equal(readLevel('Rank 5/9', /Rank/), null, 'the maximum needs at least two digits');
  assert.deepEqual(readLevel('Rank 50/90', /Rank/), { level: 50, max: 90 });
  assert.equal(readLevel('Level 91/90'), null);
  assert.equal(readLevel('nothing here'), null);
  assert.equal(readLevel(''), null);
});

test('readStats takes the longest label first, skips lines by pattern and rounds flat values', () => {
  const t = 'Zed Rate 45.2%\nZed 1,234.6\nFlat Zed 99.5\nZed junk';
  assert.deepEqual(readStats(t, LABELS), { rate: 45.2, zed: 1234.6, flat: 100 });
  assert.deepEqual(readStats('Zed 5\nZed Rate +3', LABELS, /\+\s*\d/), { zed: 5 });
  assert.deepEqual(readStats('', LABELS), {});
  assert.deepEqual(readStats('Zed 5\nZed 9', LABELS), { zed: 5 }, 'the first reading of a stat wins');
});

test('readProp reads flat and percent values and maps a percent to the percent id when there is one', () => {
  assert.deepEqual(readProp('Zed 4,780', PROPS), { prop: 'zed', value: 4780 });
  assert.deepEqual(readProp('Zed+10.5%', PROPS), { prop: 'zed-percent', value: 10.5 });
  assert.deepEqual(readProp('Zed Rate 55.1%', PROPS), { prop: 'rate', value: 55.1 }, 'no percent id: the id stays');
  assert.equal(readProp('Unknown 5', PROPS), null);
  assert.equal(readProp('Zed', PROPS), null);
});

test('parseScan asks the layout in order and reports the stage that failed', () => {
  const layout = {
    WORDS: [],
    anchor: (head) => (/hero/i.test(head) ? { id: 'h', name: 'Hero', extra: 7 } : null),
    detect: (text, ctx) => (text.includes('ok') ? (ctx.char.id === 'h' ? 'main' : null) : null),
    parse: (screen, passes, ctx) => (passes[1] === 'good' ? { v: ctx.pixels.n } : null),
  };
  assert.deepEqual(parseScan({ head: 'x', passes: [] }, {}, layout), { error: 'Not a character screen' });
  assert.deepEqual(parseScan({ head: 'Hero', passes: ['no'] }, {}, layout), { char: 'h', error: 'Nothing to read on this screen' });
  assert.deepEqual(parseScan({ head: 'Hero', passes: ['ok', 'bad'] }, {}, layout), { screen: 'main', char: 'h', error: 'Could not read this screen' });
  assert.deepEqual(parseScan({ head: 'Hero', passes: ['ok', 'good'], n: 3 }, {}, layout), { screen: 'main', char: 'h', extra: 7, patch: { v: 3 } });
});

test('applyScan orders parts by the slots it is given', () => {
  const a = applyScan(undefined, { relic: { slot: 'b' } }, 1, ['a', 'b']);
  const b = applyScan(a, { relic: { slot: 'a' } }, 2, ['a', 'b']);
  assert.deepEqual(b.relics.map((r) => r.slot), ['a', 'b']);
  assert.equal(b.updated, 2);
});

// A made-up schema: one slot "Alpha", a flat stat "Zed" with a percent twin, another flat stat without one.
const SCHEMA = {
  maxLevel: 15, sets: ['Test Set', { name: 'Other Set' }],
  slots: [{ id: 'alpha', label: 'Alpha' }, { id: 'beta', label: 'Betaville' }],
  props: [{ id: 'zed', label: 'Zed', percent: false }, { id: 'zed-percent', label: 'Zed Percent', percent: true }, { id: 'yar', label: 'Yar', percent: false }, { id: 'quux', label: 'Quux', percent: true, sub: false }],
};
const WORDS = { pieceLevel: /^\+(\d+)$/, set: /^Set: (.+)$/ };

test('parsePiece reads a full piece: slot, main stat, substats, level and the set from the schema', () => {
  const text = 'Alpha\nZed 4,780\nTest Set\n+12\nZed 5%\nYar 10\nZed Percent 3.5%';
  assert.deepEqual(parsePiece(text, SCHEMA, WORDS), {
    slot: 'alpha', set: 'Test Set', level: 12, rarity: null, main: { prop: 'zed', value: 4780 },
    subs: [{ prop: 'zed-percent', value: 5, rolls: null }, { prop: 'yar', value: 10, rolls: null }],
  });
});

test('parsePiece gives null without a slot or without a main stat', () => {
  assert.equal(parsePiece('Zed 4,780\nYar 3', SCHEMA, WORDS), null);
  assert.equal(parsePiece('Alpha\n+12\nNothing here\nMore text', SCHEMA, WORDS), null);
  assert.equal(parsePiece('', SCHEMA, WORDS), null);
  assert.equal(parsePiece('Alpha\nZed 1', null, WORDS), null);
  assert.equal(parsePiece('Alpha\nZed 1', { slots: [] }, WORDS), null);
});

test('parsePiece keeps four substats, never repeats the main stat and ignores a stat that cannot be a substat', () => {
  const five = 'Alpha\nYar 9\nZed 1\nZed Percent 2%\nYar 8\nQuux 4%\nZed 3\nZed Percent 6%';
  const p = parsePiece(five, SCHEMA, WORDS);
  assert.deepEqual(p.subs.map((s) => s.prop), ['zed', 'zed-percent'], 'duplicates and a main-stat repeat are dropped, quux is not a substat');
  const many = parsePiece('Alpha\nQuux 5%\nZed 1\nZed Percent 2%\nYar 3\nZed 4\nYar 5\nZed Percent 6%', SCHEMA, WORDS);
  assert.deepEqual(many.main, { prop: 'quux', value: 5 });
  assert.equal(many.subs.length, 3, 'only three different stats are left');
  const schema = { ...SCHEMA, props: [...SCHEMA.props, { id: 'a', label: 'Aaa' }, { id: 'b', label: 'Bbb' }] };
  assert.equal(parsePiece('Alpha\nZed 1\nYar 2\nAaa 3\nBbb 4\nZed Percent 5%\nQuux 6', schema, WORDS).subs.length, 4, 'at most four');
});

test('parsePiece maps a percent on a flat stat to its percent stat, or drops the line when there is none', () => {
  const p = parsePiece('Alpha\nZed 5%\nYar 7%\nYar 8', SCHEMA, WORDS);
  assert.deepEqual(p.main, { prop: 'zed-percent', value: 5 });
  assert.deepEqual(p.subs, [{ prop: 'yar', value: 8, rolls: null }], 'Yar has no percent twin, so "Yar 7%" is dropped');
});

test('parsePiece set and level: the schema decides, then the layout words; a null word gives a null field', () => {
  assert.equal(parsePiece('Alpha\nZed 1\nOther Set', SCHEMA, {}).set, 'Other Set');
  assert.equal(parsePiece('Alpha\nZed 1\nunknown thing', SCHEMA, {}).set, null, 'an unknown set is null');
  assert.equal(parsePiece('Alpha\nZed 1\nSet: Seen On Screen', { ...SCHEMA, sets: [] }, WORDS).set, 'Seen On Screen');
  assert.equal(parsePiece('Alpha\nZed 1\nSet: ', { ...SCHEMA, sets: [] }, WORDS).set, null);
  assert.equal(parsePiece(`Alpha\nZed 1\nSet: ${'x'.repeat(61)}`, { ...SCHEMA, sets: [] }, WORDS).set, null, 'longer than 60 characters');
  assert.equal(parsePiece('Alpha\nZed 1\n+12', SCHEMA, {}).level, null, 'no level word');
  assert.equal(parsePiece('Alpha\nZed 1\n+12', SCHEMA, { pieceLevel: null }).level, null);
  assert.equal(parsePiece('Alpha\nZed 1\n+16', SCHEMA, WORDS).level, null, 'above the schema maximum');
  assert.equal(parsePiece('Alpha\nZed 1\n+0', SCHEMA, WORDS).level, 0);
  assert.equal(parsePiece('Betavile\nZed 1', SCHEMA, {}).slot, 'beta', 'a small OCR slip in a long slot label');
});

test('parseEquip matches the name against the list, or keeps the name as read with no id', () => {
  const list = [{ id: 7, name: 'Made-up Cone' }, { id: 8, name: 'Other Thing' }];
  const words = { level: /Lv\.?/, rank: /Rank (\d)/ };
  assert.deepEqual(parseEquip('Made-up Cone\nLv. 70/80\nRank 2', list, words), { name: 'Made-up Cone', id: 7, level: 70, rank: 2 });
  assert.deepEqual(parseEquip('Made-up Cone\nLv. 70/80\nRank 2', null, words), { name: 'Made-up Cone', id: null, level: 70, rank: 2 });
  assert.deepEqual(parseEquip('Madeup Kone\nLv. 70/80', list, words), { name: 'Made-up Cone', id: 7, level: 70, rank: null }, 'a small OCR slip still matches');
  assert.deepEqual(parseEquip('Unknown Blade\nLv. 5/20', list, words), { name: 'Unknown Blade', id: null, level: 5, rank: null }, 'no match keeps the name as read');
  assert.deepEqual(parseEquip('Made-up Cone', [], words), { name: 'Made-up Cone', id: null, level: null, rank: null });
  assert.equal(parseEquip('', list, words), null);
  assert.equal(parseEquip('12\n--', list, words), null, 'no readable name');
  assert.equal(parseEquip('x'.repeat(100), null, {}).name.length, 60);
});

test('parseEquip: a null rank word or level word gives null fields, and a rank outside 1 to 9 is refused', () => {
  const t = 'Made-up Cone\nLv. 70/80\nRank 2';
  assert.deepEqual(parseEquip(t, null, { level: /Lv\.?/, rank: null }), { name: 'Made-up Cone', id: null, level: 70, rank: null });
  assert.deepEqual(parseEquip(t, null, { level: null, rank: /Rank (\d)/ }), { name: 'Made-up Cone', id: null, level: null, rank: 2 });
  assert.equal(parseEquip('Made-up Cone\nRank 0', null, { rank: /Rank (\d)/ }).rank, null);
  assert.equal(parseEquip('Made-up Cone\nLv. 101/120', null, { level: /Lv\.?/ }).level, null);
  assert.deepEqual(parseEquip(t, null), { name: 'Made-up Cone', id: null, level: null, rank: null });
});

test('lowest gives the lowest confidence among the words holding the digits, or null', () => {
  const words = [{ text: '90', conf: 91.4 }, { text: '4,780', conf: 62.6 }, { text: '5%', conf: 40 }, { text: 'Zed', conf: 5 }, { text: '12', conf: 'x' }];
  assert.equal(Conf.lowest(words, [90, 4780]), 63);
  assert.equal(Conf.lowest(words, [90]), 91);
  assert.equal(Conf.lowest(words, [90, 5, null, 'x']), 40);
  assert.equal(Conf.lowest(words, [12]), null, 'a word without a number as confidence does not count');
  assert.equal(Conf.lowest(words, [777]), null, 'no word shows the digits');
  assert.equal(Conf.lowest([], [1]), null);
  assert.equal(Conf.lowest(undefined, [1]), null);
  assert.equal(Conf.lowest(words, []), null);
  assert.equal(Conf.lowest(words), null);
});

test('parseEquip never takes a level or rank line as the name, so a complete weapon is not overwritten by one', () => {
  const words = { level: /Level/, rank: /Rank (\d)/ };
  const list = [{ id: 7, name: 'Made-up Cone' }];
  assert.equal(parseEquip('Level 30/60\nRank 2', list, words), null);
  assert.equal(parseEquip('Level 30/60\nRank 2', null, {}), null, 'also with no layout words');
  assert.deepEqual(parseEquip('Level 30/60\nMade-up Cone\nRank 2', list, words), { name: 'Made-up Cone', id: 7, level: 30, rank: 2 });
  assert.deepEqual(parseEquip('30/60\nUnknown Blade', null, {}), { name: 'Unknown Blade', id: null, level: null, rank: null });
});

test('parseEquip: a catalogue name with a number wins over the word+digits filter, and a stat line is never a name', () => {
  const list = [{ id: 3, name: 'Alpha 2' }];
  const words = { level: /Lv\.?/, rank: /Rank (\d)/ };
  assert.deepEqual(parseEquip('Alpha 2\nLv. 10/20', list, words), { name: 'Alpha 2', id: 3, level: 10, rank: null });
  assert.equal(parseEquip('ATK 705\nLv. 10/20', list, words), null, 'ATK 705 is a stat line');
  assert.equal(parseEquip('ATK 705\nCone Of Dawn', null, words).name, 'Cone Of Dawn');
});

test('readStats and readProp: decimal comma and point agree, thousands groups stay whole numbers', () => {
  assert.deepEqual(readStats('Zed Rate 5,0%', LABELS), { rate: 5 });
  assert.deepEqual(readStats('Zed Rate 5.0%', LABELS), { rate: 5 });
  assert.deepEqual(readStats('Zed Rate 45,2%', LABELS), { rate: 45.2 });
  assert.deepEqual(readStats('Zed Rate 45.2%', LABELS), { rate: 45.2 });
  assert.deepEqual(readStats('Flat Zed 38,041', LABELS), { flat: 38041 });
  assert.deepEqual(readStats('Flat Zed 38.041', LABELS), { flat: 38041 });
  assert.equal(readProp('Zed Rate 5,0%', PROPS).value, 5);
  assert.equal(readProp('Zed+45,2%', PROPS).value, 45.2);
  assert.equal(readProp('Zed 4,780', PROPS).value, 4780);
  assert.equal(readProp('Zed 4.780', PROPS).value, 4780);
  assert.equal(readProp('Zed 5,0%', PROPS).value, 5);
});
