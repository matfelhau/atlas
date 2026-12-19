import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanRanks, rankOf, rankRows, filterRows, rankStats, closest, step } from '../src/ranks.js';

const words = { short: 'S', max: 4 };
const characters = ['Zed', 'Amy', 'Bo', 'Cal', 'Dot', 'Eli'].map(name => ({ name, id: name.toLowerCase() }));
const owned = ['zed', 'amy', 'bo', 'cal', 'dot'];
const stored = cleanRanks(Object.fromEntries(['zed', 'amy', 'bo', 'cal', 'eli'].map((id, i) =>
  [id, { rank: [2, 2, 4, 3, 4][i], src: 'manual', at: 123 }])), words.max);
const builds = { cal: { cons: 0 } };
const rows = rankRows(characters, owned, builds, stored, words);
const ids = list => list.map(row => row.id);

test('build zero beats stored, missing cons falls back, missing rank stays unknown', () => {
  assert.deepEqual(rankOf('cal', builds, stored), { rank: 0, source: 'build' });
  assert.deepEqual(rankOf('cal', { cal: { cons: null } }, stored), { rank: 3, source: 'manual' });
  assert.deepEqual(rankOf('dot'), { rank: null, source: null });
});

test('owned rows sort by rank then name with unknown last and use game words', () => {
  assert.deepEqual(ids(rows), ['bo', 'amy', 'zed', 'cal', 'dot']);
  assert.deepEqual(rows.map(r => r.text), ['Maxed', 'Next S3 needs 1 copy', 'Next S3 needs 1 copy', 'Next S1 needs 1 copy', 'Unknown']);
  assert.deepEqual(rows.map(r => r.maxed), [true, false, false, false, false]);
  assert.deepEqual(rankRows(characters, [], builds, stored, words), []);
});

test('only all includes unknown, copies includes maxed', () => {
  assert.deepEqual(filterRows(rows, 'all'), rows);
  assert.deepEqual(ids(filterRows(rows, 'copies')), ['bo', 'amy', 'zed']);
  assert.deepEqual(ids(filterRows(rows, 'zero')), ['cal']);
});

test('stats count exclusive groups and sum known ranks', () => {
  assert.deepEqual(rankStats(rows, 4), { total: 8, zero: 1, some: 2, maxed: 1, unknown: 1 });
});

test('closest sorts independently, skips zero, unknown and max, limits to three by default', () => {
  const input = [...rows].reverse().concat({ id: 'f', name: 'F', rank: 3 }, { id: 'g', name: 'G', rank: 1 });
  assert.deepEqual(closest(input, 4), [
    { id: 'f', name: 'F', left: 1 }, { id: 'amy', name: 'Amy', left: 2 }, { id: 'zed', name: 'Zed', left: 2 },
  ]);
  assert.deepEqual(ids(closest(input, 4, 1)), ['f']);
  assert.deepEqual(closest([rows[0], rows[3], rows[4]], 4), []);
});

test('step starts at zero and rejects disabled steps and invalid directions', () => {
  assert.equal(step(null, 1, 4), 0);
  assert.equal(step(null, -1, 4), null);
  assert.equal(step(0, -1, 4), null);
  assert.equal(step(0, 1, 4), 1);
  assert.equal(step(4, 1, 4), null);
  assert.equal(step(4, -1, 4), 3);
  assert.equal(step(1, 2, 4), null);
});
