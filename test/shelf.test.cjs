const { test } = require('node:test');
const assert = require('node:assert/strict');
const { STATUSES, cleanShelf, applyShelf } = require('../electron/shelf.cjs');

const games = [{ id: 'genshin' }, { id: 'hsr' }];
const NOW = Date.parse('2026-12-18T12:00:00Z');

test('statuses are the five shelf statuses', () => assert.deepEqual(STATUSES, ['main', 'side', 'waiting', 'break', 'dropped']));

test('cleanShelf drops unknown games, unknown statuses and bad numbers', () => {
  const out = cleanShelf({
    genshin: { status: 'side', at: 5 },
    nope: { status: 'side', at: 5 },
    hsr: { status: 'paused', at: 5 },
  }, games);
  assert.deepEqual(out, { genshin: { status: 'side', at: 5 } });
  assert.deepEqual(cleanShelf({ genshin: { status: 'side', at: 'x' } }, games), {});
  assert.deepEqual(cleanShelf({ genshin: { status: 'side', at: -1 } }, games), {});
  assert.deepEqual(cleanShelf({ genshin: { status: 'side', at: 5, kept: 'x' } }, games), { genshin: { status: 'side', at: 5 } });
  for (const bad of [null, undefined, [], 'x', 3]) assert.deepEqual(cleanShelf(bad, games), {});
});

test('until is kept only for waiting and only as a date', () => {
  assert.equal(cleanShelf({ genshin: { status: 'waiting', at: 1, until: '2026-12-23' } }, games).genshin.until, '2026-12-23');
  assert.equal('until' in cleanShelf({ genshin: { status: 'break', at: 1, until: '2026-12-23' } }, games).genshin, false);
  assert.equal('until' in cleanShelf({ genshin: { status: 'waiting', at: 1, until: 'soon' } }, games).genshin, false);
  assert.equal('until' in cleanShelf({ genshin: { status: 'waiting', at: 1, until: '2026-13-40' } }, games).genshin, false);
});

test('applyShelf stores status with the time, and accepts game objects or ids', () => {
  assert.deepEqual(applyShelf({}, games, 'hsr', { status: 'side' }, NOW), { hsr: { status: 'side', at: NOW } });
  assert.deepEqual(applyShelf({}, ['hsr'], 'hsr', { status: 'dropped' }, NOW), { hsr: { status: 'dropped', at: NOW } });
  assert.deepEqual(applyShelf({ genshin: { status: 'side', at: 1 } }, games, 'hsr', { status: 'break' }, NOW), { genshin: { status: 'side', at: 1 }, hsr: { status: 'break', at: NOW } });
});

test('main without kept deletes the entry, main with kept keeps it', () => {
  assert.deepEqual(applyShelf({ hsr: { status: 'side', at: 1 } }, games, 'hsr', { status: 'main' }, NOW), {});
  assert.deepEqual(applyShelf({}, games, 'hsr', { status: 'main', kept: NOW }, NOW), { hsr: { status: 'main', at: NOW, kept: NOW } });
});

test('waiting keeps a valid until', () => {
  assert.equal(applyShelf({}, games, 'hsr', { status: 'waiting', until: '2026-12-23' }, NOW).hsr.until, '2026-12-23');
  assert.equal('until' in applyShelf({}, games, 'hsr', { status: 'waiting' }, NOW).hsr, false);
});

test('bad input returns null', () => {
  assert.equal(applyShelf({}, games, 'nope', { status: 'side' }, NOW), null);
  assert.equal(applyShelf({}, games, 'hsr', { status: 'paused' }, NOW), null);
  assert.equal(applyShelf({}, games, 'hsr', null, NOW), null);
  assert.equal(applyShelf({}, games, 'hsr', 'side', NOW), null);
  assert.equal(applyShelf({}, games, 'hsr', { status: 'side', kept: 'x' }, NOW), null);
  assert.equal(applyShelf({}, games, 'hsr', { status: 'side' }, NaN), null);
});
