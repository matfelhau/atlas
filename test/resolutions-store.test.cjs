const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanResolution, applyResolutions } = require('../electron/goals.cjs');
const demo = require('../electron/demo.cjs');

const rule = { kind: 'rule', id: 'abc', rule: 'no-late', n: 0, game: null, created: 1 };
const goal = { kind: 'goal', id: 'def', game: 'a', goal: 'first', created: 2 };
const games = [{ id: 'a' }];

test('sample rules and links are only shown on empty demo data and never saved', () => {
  const now = +new Date(2026, 11, 12);
  const data = demo.withDemoData({}, true, now);
  const rows = data.resolutions[2026];
  assert.deepEqual(rows.map(r => r.rule || r.goal), ['no-late', 'max-hours-month', 'min-days-week', 'demo-days']);
  assert.ok(rows.every(r => cleanResolution(r) && r.created === +new Date(2026, 0, 1)));
  assert.ok(data.goals['petit-planet'].some(g => g.id === rows[3].goal));
  assert.deepEqual(demo.stripDemoResolutions([...rows, { ...rows[3], id: 'new-link' }, rule]), [rule]);
  assert.equal(demo.withDemoData({}, false, now).resolutions, undefined);
  assert.equal(demo.withDemoData({ resolutions: { 2024: [rule] } }, true, now).resolutions, undefined);
  assert.equal(demo.withDemoData({ sessions: [{ game: 'a', start: 1, end: 2 }] }, true, now).resolutions, undefined);
  assert.equal(demo.withDemoData({ goals: { 'petit-planet': [{ id: 'personal' }] } }, true, now).resolutions, undefined);
});

test('clean both resolution shapes and enforce exact integer boundaries', () => {
  for (const r of [rule, goal]) assert.deepEqual(cleanResolution({ ...r, extra: 1 }), r);
  for (const bad of [{ id: 'A' }, { id: 1 }, { created: 0 }, { rule: 'other' }, { n: 5 }, { n: 21 }, { game: '' }])
    assert.equal(cleanResolution({ ...rule, ...bad }), null);
  assert.equal(cleanResolution({ ...goal, game: null }), null);
  for (const [key, max] of [['max-hours-month', 744], ['min-hours-week', 168], ['min-days-week', 7]]) {
    for (const n of [0, 1.5, max + 1]) assert.equal(cleanResolution({ ...rule, rule: key, n }), null);
    for (const n of [1, max]) assert.ok(cleanResolution({ ...rule, rule: key, n }));
  }
});

test('completed years allow removal only, including after a stale page submits', () => {
  const initial = { 2025: [goal, rule] };
  assert.equal(applyResolutions({}, games, 2025, [rule], 2026), null);
  assert.equal(applyResolutions(initial, games, 2025, [{ ...rule, n: 1 }], 2026), null);
  assert.deepEqual(applyResolutions(initial, games, 2025, [rule], 2026), { 2025: [rule] });
});

test('year replacement is immutable and rejects invalid lists, games and years', () => {
  const original = { 2025: [goal] };
  const apply = (year, list) => applyResolutions(original, games, year, list, 2026);
  assert.deepEqual(apply(2025, []), {});
  assert.deepEqual(apply('2026', [goal, rule]), { ...original, 2026: [goal, rule] });
  assert.deepEqual(original, { 2025: [goal] });
  for (const year of ['26', '0000', '2026x', null, [2026]]) assert.equal(apply(year, []), null);
  const nine = Array.from({ length: 9 }, (_, i) => ({ ...rule, rule: 'max-hours-month', n: i + 1, id: 'r' + i }));
  assert.ok(apply(2026, nine.slice(0, 8)));
  for (const list of [nine, [rule, { ...rule, n: 1 }], [rule, { ...rule, id: 'alt' }], [{ ...goal, game: 'x' }], null])
    assert.equal(apply(2026, list), null);
});
