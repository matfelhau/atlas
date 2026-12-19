// #404: synthetic OCR words only. Exercise the review decision without starting a scanner.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Genshin = require('../electron/scan/genshin.cjs');
const Scanner = require('../electron/scanner.cjs');
const { applyScan } = require('../electron/scan-parse.cjs');

function checkHp(words) {
  const before = { stats: { hp: 700 } };
  const text = 'Max HP ' + words.map((w) => w.text).join(' ');
  const result = { char: 'test', patch: Genshin.parseAttributes(text) };
  const parsed = result.patch.stats.hp;
  const { held, emptied } = Scanner.prototype.screen.call(
    { cropOf: () => null }, result, { passes: [] }, words, before,
  );
  const after = emptied ? before : applyScan(before, result.patch, 1);
  return {
    parsed,
    review: held.map(({ field, value, conf }) => ({ field, value, conf })),
    hp: after.stats.hp,
  };
}

test('Max HP 38 041 uses both groups and holds the reading when the second group is uncertain', () => {
  assert.deepEqual(checkHp([{ text: '38', conf: 96 }, { text: '041', conf: 10 }]), {
    parsed: 38041, review: [{ field: 'stat.hp', value: 38041, conf: 10 }], hp: 700,
  });
});

test('Max HP 1234.5 keeps the low confidence of the original number after rounding', () => {
  assert.deepEqual(checkHp([{ text: '1234.5', conf: 10 }]), {
    parsed: 1235, review: [{ field: 'stat.hp', value: 1235, conf: 10 }], hp: 700,
  });
});

test('Max HP 1,235 at high confidence updates HP without review', () => {
  assert.deepEqual(checkHp([{ text: '1,235', conf: 96 }]), {
    parsed: 1235, review: [], hp: 1235,
  });
});
