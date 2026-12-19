// PR 281 (Codex): the reserve wishlist edits must never store the sample characters, even with two quick edits before the
// window gets the first state back. The window sends what the user did ({ add, remove }); main applies it to the STORED list.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../electron/demo.cjs');
const { applyWishDelta } = require('../electron/wishlist.cjs');

test('two quick edits on the sample list, then a reload: only the user\'s characters are stored', async () => {
  const { wishlistDelta } = await import('../src/wishlistSync.js');
  const store = { wishlist: {} };
  let shown = demo.withDemoLists(store, true).wishlist.genshin; // what the window shows: the sample list
  assert.ok(shown.length > 1);
  // The window's local copy changes at once; main has not answered yet, so the second edit starts from the first one.
  const edit = (next) => {
    const delta = wishlistDelta(shown, next);
    shown = next;
    store.wishlist.genshin = demo.saveWishlist(store, [{ id: 'genshin' }], 'genshin', delta); // main's set-wishlist
  };
  edit([...shown, 'furina']);
  edit([...shown, 'nahida']);
  assert.deepEqual(store.wishlist.genshin, ['furina', 'nahida']);
  const reloaded = JSON.parse(JSON.stringify(store));
  assert.deepEqual(reloaded.wishlist.genshin, ['furina', 'nahida']);
  for (const id of demo.WISHLIST) assert.equal(reloaded.wishlist.genshin.includes(id), false, id);
});

test('removing a sample character from the sample list stores nothing', async () => {
  const { wishlistDelta } = await import('../src/wishlistSync.js');
  const shown = demo.withDemoLists({}, true).wishlist.genshin;
  const stored = demo.saveWishlist({}, [{ id: 'genshin' }], 'genshin', wishlistDelta(shown, shown.slice(1)));
  assert.deepEqual(stored, []);
  assert.equal(demo.saveWishlist({}, [{ id: 'genshin' }], 'genshin', ['furina']), null, 'a whole list is not a delta');
  assert.equal(demo.saveWishlist({}, [{ id: 'genshin' }], 'nope', { add: ['a'] }), null);
});

test('applyWishDelta: remove first, keeps order, no duplicates, max 50, ignores bad input', () => {
  assert.deepEqual(applyWishDelta(['a', 'b'], { add: ['c', 'a'], remove: ['b'] }), ['a', 'c']);
  assert.deepEqual(applyWishDelta(['a'], null), ['a']);
  assert.deepEqual(applyWishDelta(['a'], { add: [1, 'b'], remove: 'x' }), ['a', 'b']);
  assert.equal(applyWishDelta([], { add: Array.from({ length: 60 }, (_, i) => `c${i}`) }).length, 50);
});

test('Codex (PR 281): picking from the sample list drops the sample characters in the window at once, same as main', async () => {
  const { wishlistAfterEdit } = await import('../src/wishlistSync.js');
  const shown = demo.withDemoLists({}, true).wishlist.genshin;
  const state = { wishlist: { genshin: shown, hsr: ['x'] }, wishlistDemo: ['genshin'] };
  const { state: next, delta } = wishlistAfterEdit(state, 'genshin', [...shown, 'furina']);
  assert.deepEqual(next.wishlist.genshin, ['furina'], 'no sample character left before the IPC reply');
  assert.deepEqual(next.wishlistDemo, []);
  assert.deepEqual(next.wishlist.hsr, ['x']);
  // Local result equals what main stores and sends back.
  assert.deepEqual(next.wishlist.genshin, demo.saveWishlist({}, [{ id: 'genshin' }], 'genshin', delta));
  // Own list: normal edit keeps the others.
  const own = wishlistAfterEdit({ wishlist: { genshin: ['a', 'b'] } }, 'genshin', ['b', 'c']);
  assert.deepEqual(own.state.wishlist.genshin, ['b', 'c']);
});
