const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanPlan, valid } = require('../electron/plan.cjs');

const talent = (o = {}) => ({ id: 'a', char: 'furina', kind: 'talent', slot: 0, from: 1, to: 6, ...o });
const level = (o = {}) => ({ id: 'b', char: 'furina', kind: 'level', from: 1, to: 20, ...o });

test('cleanPlan returns [] for non-arrays', () => {
  for (const v of [undefined, null, 'x', 5, {}]) assert.deepEqual(cleanPlan(v), []);
});

test('cleanPlan keeps valid items and drops items without id or char', () => {
  assert.deepEqual(cleanPlan([talent(), level()]), [talent(), level()]);
  assert.deepEqual(cleanPlan([null, 3, talent({ id: undefined }), talent({ id: 5 }), talent({ char: '' }), talent({ char: 7 }), talent({ char: undefined })]), []);
});

test('cleanPlan rejects invalid kind', () => {
  assert.deepEqual(cleanPlan([talent({ kind: 'weapon' }), level({ kind: undefined })]), []);
});

test('cleanPlan rejects talent slots outside 0-2', () => {
  assert.deepEqual(cleanPlan([talent({ slot: 3 }), talent({ slot: -1 }), talent({ slot: 1.5 }), talent({ slot: undefined }), talent({ slot: '1' })]), []);
  assert.equal(cleanPlan([0, 1, 2].map((slot) => talent({ slot }))).length, 3);
});

test('cleanPlan rejects to <= from and non-integer or too small values', () => {
  assert.deepEqual(cleanPlan([talent({ from: 5, to: 5 }), talent({ from: 6, to: 5 }), level({ from: 50, to: 40 }), talent({ from: 0 }), talent({ from: 1.5 }), talent({ to: '6' })]), []);
});

test('cleanPlan limits talents to 10 and levels to 90', () => {
  assert.deepEqual(cleanPlan([talent({ to: 11 }), level({ to: 91 })]), []);
  assert.equal(cleanPlan([talent({ to: 10 }), level({ to: 90 })]).length, 2);
});

test('cleanPlan truncates long id and char', () => {
  const [i] = cleanPlan([level({ id: 'x'.repeat(100), char: 'y'.repeat(100) })]);
  assert.equal(i.id.length, 40);
  assert.equal(i.char.length, 60);
});

test('cleanPlan keeps at most 100 items', () => {
  const many = Array.from({ length: 150 }, (_, n) => level({ id: String(n) }));
  const out = cleanPlan(many);
  assert.equal(out.length, 100);
  assert.equal(out[0].id, '0');
});

test('cleanPlan removes slot for level and unknown fields', () => {
  const [i] = cleanPlan([level({ slot: 2, extra: 'x' })]);
  assert.equal('slot' in i, false);
  assert.equal('extra' in i, false);
});

test('valid is the same rule the planner uses', () => {
  assert.equal(valid(talent()), true);
  assert.equal(valid(level({ to: 91 })), false);
  assert.equal(valid(null), false);
});

test('applyPlan stores a cleaned plan for a known game and keeps other games', () => {
  const all = { zzz: [level()] };
  const next = require('../electron/plan.cjs').applyPlan(all, ['genshin', 'zzz'], 'genshin', [talent(), { bad: 1 }]);
  assert.deepEqual(next, { zzz: [level()], genshin: [talent()] });
  assert.deepEqual(all, { zzz: [level()] }, 'input is not mutated');
  assert.deepEqual(require('../electron/plan.cjs').applyPlan(undefined, ['genshin'], 'genshin', []), { genshin: [] });
});

test('applyPlan ignores unknown gameId and non-array items', () => {
  const { applyPlan } = require('../electron/plan.cjs');
  assert.equal(applyPlan({}, ['genshin'], 'nope', [talent()]), null);
  assert.equal(applyPlan({}, ['genshin'], undefined, [talent()]), null);
  for (const v of [undefined, null, 'x', 5, {}]) assert.equal(applyPlan({}, ['genshin'], 'genshin', v), null);
});
