// Det delte tekstlaget i electron/scan-parse.cjs, med et oppdiktet skjema (ingen spilldata).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readLevel, readStats, readProp, parseScan, applyScan } = require('../electron/scan-parse.cjs');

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
