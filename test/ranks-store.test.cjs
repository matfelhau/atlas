const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanRanks, read, applyRank } = require('../electron/ranks.cjs');

const games = [
  { id: 'one', features: ['ranks'], ranks: { max: 3 } },
  { id: 'two', features: ['ranks'], ranks: { max: 6 } },
  { id: 'off', features: [] },
];
const entry = { rank: 3, at: 100, src: 'scan' };

test('cleanRanks retains zero and max, drops invalid records and strips extra fields', () => {
  const zero = { rank: 0, at: 0, src: 'manual' };
  assert.deepEqual(cleanRanks({
    a: { ...entry, extra: true }, b: zero, c: null, d: { ...entry, rank: 4 },
    e: { ...entry, rank: -1 }, f: { ...entry, rank: 1.5 }, g: { ...entry, rank: '2' },
    h: { ...entry, src: 'demo' }, i: { ...entry, at: -1 }, j: { ...entry, at: Infinity },
    '': entry, ['__proto__']: entry,
  }, 3), { a: entry, b: zero });
  for (const bad of [undefined, null, [entry], 'bad']) assert.deepEqual(cleanRanks(bad, 3), {});
});

test('read uses each game limit and ignores unknown and unsupported games', () => {
  const data = { a: entry, b: { ...entry, rank: 6 } };
  assert.deepEqual(read({ one: data, two: data, off: data, other: data }, games),
    { one: { a: entry }, two: data });
  assert.deepEqual(read(undefined, games), {});
});

test('manual edits survive reload, retain unowned characters and isolate other games', () => {
  const all = { one: { a: entry, b: entry }, two: { a: entry } };
  const next = applyRank(all, games, 'one', 'a', 0, ['a'], 101);
  assert.deepEqual(read(next, games), {
    one: { a: { rank: 0, src: 'manual', at: 101 }, b: entry }, two: { a: entry },
  });
  assert.deepEqual(applyRank(next, games, 'one', 'a', null, ['a'], 102),
    { one: { b: entry }, two: { a: entry } });
  assert.equal(next.one.a.rank, 0);
  assert.deepEqual(all.one.a, { rank: 3, at: 100, src: 'scan' });
  assert.equal(applyRank(undefined, games, 'one', 'a', 3, ['a'], 100).one.a.rank, 3);
});

test('rejects invalid writes, including demo characters absent from stored ownership', () => {
  for (const rank of [-1, 4, 0.5, '1', undefined, NaN])
    assert.equal(applyRank({}, games, 'one', 'a', rank, ['a'], 100), null);
  for (const id of ['off', 'other']) assert.equal(applyRank({}, games, id, 'a', 1, ['a'], 100), null);
  for (const owned of [undefined, [], ['b'], 'a'])
    for (const rank of [0, null]) assert.equal(applyRank({}, games, 'one', 'a', rank, owned, 100), null);
});
