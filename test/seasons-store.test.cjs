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

test('reject edits if the profile changed after the form opened, in either direction', () => {
  const { seasonState } = require('../electron/seasons.cjs');
  const changes = seasonState();
  const personal = { 2026: edits };
  const store = { data: { seasons: personal, sessions: [] }, saves: 0, save() { this.saves++; } };
  const draft = { ...edits, names: { '2026-01-03': 'Sample only' } };
  const sample = changes.read(store.data, true);
  assert.equal(sample.seasonsDemo, true);
  assert.deepEqual(sample.seasons, {});
  assert.equal(changes.write(store, true, 2026, draft, sample.seasonsDemo), true);
  assert.equal(store.saves, 0);
  store.data.sessions.push({ game: 'x', start: 1, end: 2 });
  const real = changes.read(store.data, true);
  assert.equal(real.seasonsDemo, false);
  assert.equal(changes.write(store, true, 2026, draft, sample.seasonsDemo), false);
  assert.equal(changes.write(store, true, 2026, draft, undefined), false);
  assert.equal(store.data.seasons, personal);
  assert.equal(store.saves, 0);
  store.data.sessions = [];
  assert.equal(changes.write(store, true, 2026, edits, real.seasonsDemo), false);
  assert.deepEqual(changes.read(store.data, true).seasons[2026], draft);
  assert.equal(changes.write(store, false, 2026, draft, true), false);
  assert.equal(changes.write(store, false, 2026, {}, false), true);
  assert.equal(store.saves, 1);
  assert.deepEqual(store.data.seasons, {});
});
