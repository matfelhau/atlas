const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanWelcome, applyWelcome } = require('../electron/welcome.cjs');

const games = [{ id: 'genshin' }, { id: 'hsr' }];
const NOW = Date.parse('2026-12-18T12:00:00Z');

test('cleanWelcome keeps known games with past times', () => {
  assert.deepEqual(cleanWelcome({ genshin: 5, hsr: NOW }, games, NOW), { genshin: 5, hsr: NOW });
});

test('cleanWelcome drops unknown games, future times and non-numbers', () => {
  assert.deepEqual(cleanWelcome({ nope: 5 }, games, NOW), {});
  assert.deepEqual(cleanWelcome({ genshin: NOW + 1 }, games, NOW), {});
  for (const bad of ['x', null, NaN, Infinity, -1, [], {}]) assert.deepEqual(cleanWelcome({ genshin: bad }, games, NOW), {});
});

test('cleanWelcome of a bad object is empty', () => {
  for (const bad of [null, undefined, [], 'x', 3]) assert.deepEqual(cleanWelcome(bad, games, NOW), {});
});

test('applyWelcome stores the time and keeps other games', () => {
  assert.deepEqual(applyWelcome({ hsr: 4 }, games, 'genshin', 9, NOW), { hsr: 4, genshin: 9 });
  assert.deepEqual(applyWelcome(undefined, games, 'genshin', NOW, NOW), { genshin: NOW });
});

test('applyWelcome returns null for bad input', () => {
  assert.equal(applyWelcome({}, games, 'nope', 5, NOW), null);
  assert.equal(applyWelcome({}, games, 'genshin', 'x', NOW), null);
  assert.equal(applyWelcome({}, games, 'genshin', NOW + 1, NOW), null);
  assert.equal(applyWelcome({}, games, 'genshin', -5, NOW), null);
  assert.equal(applyWelcome({}, games, 7, 5, NOW), null);
});
