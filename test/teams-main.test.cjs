const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanTeams, sanitizeForGame } = require('../electron/teams.cjs');

const games = [{ id: 'genshin' }];
const good = { abyssA: ['a', 'b', null, 'c'], theater: ['x'] };

test('set-teams: unknown game and non-object input save nothing', () => {
  assert.equal(sanitizeForGame(games, 'nope', good), null);
  for (const bad of [null, undefined, 'x', 5, [], [['a']]]) assert.equal(sanitizeForGame(games, 'genshin', bad), null, JSON.stringify(bad));
  assert.ok(sanitizeForGame(games, 'genshin', good));
});

test('set-teams: exactly 4 slots, duplicates and over-long or non-string ids removed', () => {
  const t = sanitizeForGame(games, 'genshin', { a: ['k', 'k', 'x'.repeat(65), 7, 'z', 'extra'], b: 'nope', c: ['y'.repeat(64)] });
  assert.deepEqual(t.a, ['k', null, null, null]);
  assert.deepEqual(t.b, [null, null, null, null]);
  assert.equal(t.c[0].length, 64);
  assert.ok(Object.values(t).every((l) => l.length === 4));
});

test('set-teams: bad slot names are dropped and the number of slots is capped', () => {
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`s${i}`, ['a']]));
  assert.equal(Object.keys(sanitizeForGame(games, 'genshin', { ...many, '__proto__x': ['a'], 'bad key': ['a'], '1x': ['a'] })).length, 8);
  assert.deepEqual(Object.keys(sanitizeForGame(games, 'genshin', { 'bad key': ['a'], '1x': ['a'], ok: ['a'] })), ['ok']);
});

test('cleanTeams with explicit keys fills missing slots and honours the known set', () => {
  assert.deepEqual(cleanTeams(null, ['p']), { p: [null, null, null, null] });
  assert.deepEqual(cleanTeams({ p: ['a', 'b'] }, ['p', 'q'], new Set(['b'])), { p: [null, 'b', null, null], q: [null, null, null, null] });
});
