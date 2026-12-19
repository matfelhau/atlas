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

// ---- recordScan: the scanner read a rank off a character screen ----
const { recordScan } = require('../electron/ranks.cjs');
const SGAMES = [{ id: 'one', features: ['ranks'], ranks: { max: 6 }, characters: ['ann', 'bob'] }, { id: 'off', features: [], characters: ['ann'] }, { id: 'nolist', features: ['ranks'], ranks: { max: 6 } }];

test('recordScan saves a rank with src scan when there is no entry', () => {
  const all = {};
  const r = recordScan(all, SGAMES, 'one', 'ann', 2, 95, 500);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all, { one: { ann: { rank: 2, at: 500, src: 'scan' } } });
  assert.deepEqual(all, {});
  assert.equal(recordScan(all, SGAMES, 'one', 'ann', 0, null, 500).all.one.ann.rank, 0, 'rank 0 is a rank');
});

test('recordScan over a scan entry: a new rank is saved, the same rank is unchanged, an unsure different rank is not stored', () => {
  const all = { one: { ann: { rank: 2, at: 100, src: 'scan' } } };
  assert.deepEqual(recordScan(all, SGAMES, 'one', 'ann', 1, 95, 500).all.one.ann, { rank: 1, at: 500, src: 'scan' }, 'a lower scan can replace a scan');
  const same = recordScan(all, SGAMES, 'one', 'ann', 2, 95, 500);
  assert.deepEqual([same.status, same.all === all], ['unchanged', true]);
  assert.equal(recordScan(all, SGAMES, 'one', 'ann', 2, 5, 500).status, 'unchanged', 'unsure but equal');
  const unsure = recordScan(all, SGAMES, 'one', 'ann', 3, 69, 500);
  assert.deepEqual([unsure.status, unsure.all === all], ['unsure', true]);
  assert.equal(recordScan(all, SGAMES, 'one', 'ann', 3, 70, 500).status, 'saved');
});

test('recordScan over a manual rank: at or above is saved as a scan, below is unsure and stores nothing', () => {
  const all = { one: { ann: { rank: 3, at: 100, src: 'manual' } } };
  assert.deepEqual(recordScan(all, SGAMES, 'one', 'ann', 4, 95, 500).all.one.ann, { rank: 4, at: 500, src: 'scan' });
  assert.deepEqual(recordScan(all, SGAMES, 'one', 'ann', 3, 95, 500).all.one.ann, { rank: 3, at: 500, src: 'scan' }, 'equal counts as at or above');
  const below = recordScan(all, SGAMES, 'one', 'ann', 2, 99, 500);
  assert.deepEqual([below.status, below.all === all], ['unsure', true]);
});

test('recordScan keeps the other characters and games, and refuses a rank above max, an unknown game, character or a game without ranks', () => {
  const all = { one: { bob: { rank: 1, at: 1, src: 'manual' } } };
  assert.deepEqual(Object.keys(recordScan(all, SGAMES, 'one', 'ann', 1, 90, 5).all.one).sort(), ['ann', 'bob']);
  for (const [game, char, rank, now] of [['one', 'ann', 7, 5], ['one', 'ann', -1, 5], ['one', 'ann', 1.5, 5], ['one', 'zed', 1, 5], ['one', '', 1, 5], ['nope', 'ann', 1, 5], ['off', 'ann', 1, 5], ['nolist', 'ann', 1, 5], ['one', 'ann', 1, -1], ['one', 'ann', 1, NaN]]) {
    assert.equal(recordScan(all, SGAMES, game, char, rank, 90, now), null, `${game} ${char} ${rank} ${now}`);
  }
  assert.equal(recordScan(all, null, 'one', 'ann', 1, 90, 5), null);
  assert.equal(recordScan(all, SGAMES, 'one', 'ann', 6, 90, 5).status, 'saved', 'max is allowed');
});

test('recordScan: a first reading under UNSURE is not saved, at or above it is', () => {
  const low = recordScan({}, SGAMES, 'one', 'ann', 2, 10, 500);
  assert.deepEqual([low.status, low.all], ['unsure', {}]);
  assert.equal(recordScan({}, SGAMES, 'one', 'ann', 2, 69, 500).status, 'unsure');
  assert.equal(recordScan({}, SGAMES, 'one', 'ann', 2, 70, 500).status, 'saved');
  assert.equal(recordScan({}, SGAMES, 'one', 'ann', 2, null, 500).status, 'saved');
});

test('recordScan: an unsure reading equal to a manual rank leaves the manual entry untouched', () => {
  const all = { one: { ann: { rank: 3, at: 100, src: 'manual' } } };
  const r = recordScan(all, SGAMES, 'one', 'ann', 3, 10, 500);
  assert.equal(r.status, 'unsure');
  assert.deepEqual(r.all.one.ann, { rank: 3, at: 100, src: 'manual' }, 'source and time stay manual');
  assert.equal(recordScan(all, SGAMES, 'one', 'ann', 3, 95, 500).status, 'saved', 'a sure equal reading still saves');
});
