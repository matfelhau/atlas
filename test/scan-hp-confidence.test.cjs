// #404: synthetic OCR words only. Exercise the review decision without starting a scanner.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Genshin = require('../electron/scan/genshin.cjs');
const Scanner = require('../electron/scanner.cjs');
const { applyScan, readStats } = require('../electron/scan-parse.cjs');
const { fieldInfo } = require('../electron/scan-confidence.cjs');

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

test('both groups contribute, including the first, and clear groups can be saved', () => {
  const read = (conf) => checkHp([{ text: '38', conf }, { text: '041', conf: 95 }]);
  assert.deepEqual(read(12), { parsed: 38041, review: [{ field: 'stat.hp', value: 38041, conf: 12 }], hp: 700 });
  assert.deepEqual(read(99), { parsed: 38041, review: [], hp: 38041 });
});

test('keep the source of the chosen HP across passes, apart from adjacent stats', () => {
  const ctx = { data: { names: {} }, char: { id: 'test' } };
  const patch = Genshin.parse('attributes', ['Max HP 1 234,5\nATK 1235', 'Max HP 9999\nDEF 234'], ctx);
  assert.deepEqual(patch.stats, { hp: 1235, atk: 1235, def: 234 });
  const box = { x: 3, y: 4, width: 11, height: 6 };
  const info = fieldInfo(patch, [{ text: '1', conf: 91 }, { text: '234,5', conf: 12, box },
    { text: 'ATK', conf: 90 }, { text: '1235', conf: 98 }, { text: 'DEF', conf: 95 }, { text: '234', conf: 2 }]);
  assert.deepEqual(info['stat.hp'], { conf: 12, box });
  assert.equal(info['stat.atk'].conf, 98);
});

test('never group across rows or match a different stat that rounds to the same integer', () => {
  const patch = Genshin.parseAttributes('Max HP 1235\nATK 456\nCRIT Rate 12.5%');
  assert.deepEqual(patch.stats, { hp: 1235, atk: 456, cr: 12.5 });
  assert.equal(fieldInfo(patch, [{ text: '1235', conf: 94 }, { text: '1234.5', conf: 9 }])['stat.hp'].conf, 94);
  assert.equal(Genshin.readStats('Max HP 38\n041').hp, 38);
});

test('group matching skips malformed and unrelated words and accepts a single OCR box', () => {
  const patch = Genshin.parseAttributes('Max HP 38 041');
  const words = [null, { text: 38, conf: 2 }, { text: '38', conf: 3 }, { text: 'DEF', conf: 94 },
    { text: '041', conf: 4 }, { text: '38 041', conf: 96 }];
  assert.equal(fieldInfo(patch, words)['stat.hp'].conf, 96);
  assert.equal(readStats('Max HP 38 041', [['Max HP', 'hp', true]]).hp, 38, 'other layouts keep the original parser');
  assert.equal(Genshin.readStats('ATK 38 041').atk, 38);
});
