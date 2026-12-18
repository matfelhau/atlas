const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanSeasons, applySeasons } = require('../electron/seasons.cjs');
const { migrate } = require('../electron/migrate.cjs');
const edits = { names: { '2026-01-03': 'Start' }, splits: ['2026-01-05'], merges: ['2026-01-12'] };

test('store validates days, year, sizes, duplicates and name length', () => {
  assert.deepEqual(cleanSeasons(edits), edits);
  for (const bad of [null, [], { splits: ['2026-02-30'] }, { merges: ['2025-01-01'] },
    { splits: [...edits.splits, ...edits.splits] }, { names: { '2026-01-03': 'x'.repeat(41) } },
    { names: { '2026-01-03': '  ' } }, { splits: Array.from({ length: 53 }, (_, i) => new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10)) }]) {
    assert.equal(cleanSeasons(bad, 2026), null);
  }
  assert.equal(applySeasons({}, 'oops', edits), null);
  assert.equal(applySeasons({}, 2025, edits), null);
  assert.deepEqual(applySeasons({ 2026: edits }, 2026, {}), {});
  assert.deepEqual(migrate({}).seasons, {});
  assert.deepEqual(migrate({ seasons: { 2026: edits } }).seasons, { 2026: edits });
});
