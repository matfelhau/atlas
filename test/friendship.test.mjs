import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendshipRows, closest, MAX_FRIENDSHIP } from '../src/friendship.js';

const chars = [
  { id: 'a', name: 'Amber', rarity: 4, enka: 1 },
  { id: 'b', name: 'Bennett', rarity: 4, enka: 2 },
  { id: 'c', name: 'Citlali', rarity: 5, enka: 3 },
  { id: 'd', name: 'Diluc', rarity: 5, enka: 4 },
  { id: 'e', name: 'Eula', rarity: 5, enka: 5 },
  { id: 'f', name: 'Faruzan', rarity: 4, enka: 6 },
];
const read = (n) => ({ friendship: n, cover: { friendship: true } });
const opts = { enkaOf: (c) => c.enka };
const all = chars.map((c) => c.id);

test('level 9 is close with 1 to go, level 10 is done, level 3 is rest', () => {
  const rows = friendshipRows(chars, all, { chars: { 1: read(9), 2: read(10), 3: read(3) } }, {}, opts);
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.deepEqual([by.a.level, by.a.togo, by.a.group], [9, 1, 'close']);
  assert.deepEqual([by.b.level, by.b.togo, by.b.group], [10, 0, 'done']);
  assert.deepEqual([by.c.level, by.c.togo, by.c.group], [3, 7, 'rest']);
  assert.equal(MAX_FRIENDSHIP, 10);
});

test('a default friendship value without cover.friendship is unknown', () => {
  const rows = friendshipRows(chars, ['a', 'b'], { chars: { 1: { friendship: 5, cover: {} }, 2: { friendship: 0, cover: { friendship: false } } } }, {}, opts);
  for (const r of rows) assert.deepEqual([r.level, r.togo, r.group], [null, null, 'unknown']);
  assert.equal(friendshipRows(chars, ['c'], { chars: {} }, {}, opts)[0].group, 'unknown');
});

test('level 0 is a real, read level', () => {
  const [r] = friendshipRows(chars, ['a'], { chars: { 1: read(0) } }, {}, opts);
  assert.deepEqual([r.level, r.togo, r.group], [0, 10, 'rest']);
});

test('out of range levels are not trusted', () => {
  const [r] = friendshipRows(chars, ['a'], { chars: { 1: read(11) } }, {}, opts);
  assert.equal(r.group, 'unknown');
});

test('sort: close, rest, done, unknown; ties by team, rarity, name', () => {
  const builds = { chars: { 1: read(9), 2: read(9), 3: read(9), 4: read(5), 5: read(10) } };
  const rows = friendshipRows(chars, all, builds, { main: ['b', null, null, null] }, opts);
  assert.deepEqual(rows.map((r) => r.id), ['b', 'c', 'a', 'd', 'e', 'f']);
  assert.equal(rows[0].inTeam, true);
  assert.equal(rows[1].inTeam, false);
});

test('level beats team: a lower level never jumps ahead', () => {
  const builds = { chars: { 1: read(8), 2: read(9) } };
  const rows = friendshipRows(chars, ['a', 'b'], builds, { main: ['a'] }, opts);
  assert.deepEqual(rows.map((r) => r.id), ['b', 'a']);
});

test('closest returns only levels 8 and 9, at most 3', () => {
  const builds = { chars: { 1: read(9), 2: read(8), 3: read(9), 4: read(8), 5: read(7), 6: read(10) } };
  const rows = friendshipRows(chars, all, builds, {}, opts);
  const top = closest(rows);
  assert.equal(top.length, 3);
  assert.ok(top.every((r) => r.level === 8 || r.level === 9));
  assert.equal(closest(rows, 10).length, 4);
  assert.deepEqual(closest(friendshipRows(chars, ['e', 'f'], { chars: { 5: read(7), 6: read(10) } }, {}, opts)), []);
  assert.deepEqual(closest([]), []);
});

test('unowned characters are excluded; empty input gives []', () => {
  const builds = { chars: { 1: read(9), 2: read(9) } };
  assert.deepEqual(friendshipRows(chars, ['a'], builds, {}, opts).map((r) => r.id), ['a']);
  assert.deepEqual(friendshipRows(chars, [], builds, {}, opts), []);
  assert.deepEqual(friendshipRows([], ['a'], builds, {}, opts), []);
  assert.deepEqual(friendshipRows(chars, ['a'], undefined, undefined, opts), []);
});

test('demo builds give no rows', () => {
  assert.deepEqual(friendshipRows(chars, ['a'], { demo: true, chars: { 1: read(9) } }, {}, opts), []);
});
