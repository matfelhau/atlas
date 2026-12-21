const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanNeed, cleanNeeds, applyNeed, MAX_SLOTS, MAX_CHARS } = require('../electron/teamcheck.cjs');
const Transfer = require('../electron/transfer.cjs');

test('cleanNeed keeps 100 to 999 with one decimal', () => {
  assert.equal(cleanNeed(100), 100);
  assert.equal(cleanNeed(999), 999);
  assert.equal(cleanNeed(199.54), 199.5);
  for (const v of [99.9, 999.1, 1000, '200', NaN, Infinity, null, undefined, {}]) assert.equal(cleanNeed(v), null, String(v));
});

test('cleanNeeds drops bad keys and values and caps slots and characters', () => {
  const raw = JSON.parse('{"abyssA":{"a":200,"b":"x","c":50,"d.e":200,"__proto__":200},"a.b":{"a":200},"a/b":{"a":200},"__proto__":{"a":200},"empty":{"a":1},"list":[1]}');
  raw.abyssA['x'.repeat(65)] = 200;
  assert.deepEqual(cleanNeeds(raw), { abyssA: { a: 200 } });
  for (const v of [null, undefined, 3, 'x', []]) assert.deepEqual(cleanNeeds(v), {});
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`s${i}`, Object.fromEntries(Array.from({ length: 20 }, (_, j) => [`c${j}`, 200]))]));
  const clean = cleanNeeds(many);
  assert.equal(Object.keys(clean).length, MAX_SLOTS);
  assert.equal(Object.keys(clean.s0).length, MAX_CHARS);
});

test('applyNeed adds, replaces and removes without touching the input', () => {
  const all = { hsr: { team1: { a: 120 } }, genshin: { abyssA: { a: 200 }, abyssB: { a: 300 } } };
  const before = structuredClone(all);
  const added = applyNeed(all, 'genshin', 'abyssA', 'b', 199.54);
  assert.deepEqual(added.genshin, { abyssA: { a: 200, b: 199.5 }, abyssB: { a: 300 } });
  assert.deepEqual(added.hsr, all.hsr);
  assert.equal(applyNeed(all, 'genshin', 'abyssA', 'a', 210).genshin.abyssA.a, 210);
  assert.deepEqual(applyNeed(all, 'genshin', 'abyssA', 'a', null).genshin, { abyssB: { a: 300 } });
  assert.deepEqual(applyNeed(undefined, 'genshin', 'abyssA', 'a', null), { genshin: {} });
  assert.deepEqual(all, before);
});

test('applyNeed refuses bad ids and values and full caps', () => {
  for (const [g, s, c, v] of [['', 'abyssA', 'a', 200], [5, 'abyssA', 'a', 200], ['genshin', 'a.b', 'a', 200], ['genshin', 'a/b', 'a', 200], ['genshin', '__proto__', 'a', 200],
    ['genshin', 'abyssA', 'x'.repeat(65), 200], ['genshin', 'abyssA', null, 200], ['genshin', 'abyssA', 'a', 'abc'], ['genshin', 'abyssA', 'a', undefined], ['genshin', 'abyssA', 'a', 50]]) {
    assert.equal(applyNeed({}, g, s, c, v), null, `${g} ${s} ${c} ${v}`);
  }
  const full = { genshin: { abyssA: Object.fromEntries(Array.from({ length: MAX_CHARS }, (_, i) => [`c${i}`, 200])) } };
  assert.equal(applyNeed(full, 'genshin', 'abyssA', 'new', 200), null);
  assert.equal(applyNeed(full, 'genshin', 'abyssA', 'c0', 300).genshin.abyssA.c0, 300);
  const slots = { genshin: Object.fromEntries(Array.from({ length: MAX_SLOTS }, (_, i) => [`s${i}`, { a: 200 }])) };
  assert.equal(applyNeed(slots, 'genshin', 'new', 'a', 200), null);
});

test('export and import carry team numbers, clean them and merge per character', () => {
  const data = { teamNeeds: { genshin: { abyssA: { a: 200 } } } };
  for (const scope of ['all', 'characters']) {
    assert.deepEqual(Transfer.buildExport({ data, builds: {}, settings: {}, scope }).data.teamNeeds, data.teamNeeds, scope);
  }
  const text = JSON.stringify({ format: Transfer.FORMAT, schema: 1, data: { teamNeeds: { genshin: { abyssA: { a: 300, b: 180, c: 'x' } } } } });
  const { file } = Transfer.parse(text);
  assert.deepEqual(file.data.teamNeeds, { genshin: { abyssA: { a: 300, b: 180 } } });
  assert.deepEqual(Transfer.merge(file, { data }, {}).data.teamNeeds, { genshin: { abyssA: { a: 200, b: 180 } } });
});
