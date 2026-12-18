const { test } = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../electron/demo.cjs');
const Shelf = require('../electron/shelf.cjs');
const games = require('../electron/games/index.cjs');

test('demo shelf: shown only while the stored shelf is empty, never when demo is off', () => {
  assert.equal(demo.withDemoData({}, false).shelf, undefined);
  assert.ok(demo.withDemoData({}, true).shelf);
  assert.equal(demo.withDemoData({ shelf: { genshin: { status: 'side', at: 1 } } }, true).shelf, undefined);
});

test('demo shelf covers side, waiting, break and dropped and survives the cleaner', () => {
  const s = Shelf.cleanShelf(demo.withDemoData({}, true).shelf, games);
  assert.deepEqual(Object.values(s).map((e) => e.status).sort(), ['break', 'dropped', 'side', 'waiting']);
  assert.equal(s.genshin, undefined);
});
