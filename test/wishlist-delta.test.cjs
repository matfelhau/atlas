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
    demo.saveWishlist(store, ['genshin'], 'genshin', shown, true, undefined, delta); // main's set-wishlist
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
  const data = {};
  assert.ok(demo.saveWishlist(data, ['genshin'], 'genshin', shown.slice(1), true, true, wishlistDelta(shown, shown.slice(1))));
  assert.deepEqual(data.wishlist.genshin, []);
  assert.equal(demo.saveWishlist({}, ['genshin'], 'nope', null, true, true, { add: ['a'] }), false);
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
  const state = { wishlist: { genshin: shown, hsr: ['x'] }, wishlistDemo: ['genshin'], wishDemo: { genshin: true } };
  const { state: next, delta } = wishlistAfterEdit(state, 'genshin', [...shown, 'furina']);
  assert.deepEqual(next.wishlist.genshin, ['furina'], 'no sample character left before the IPC reply');
  assert.deepEqual(next.wishlistDemo, []);
  assert.deepEqual(next.wishlist.hsr, ['x']);
  // Local result equals what main stores and sends back.
  const saved = {};
  demo.saveWishlist(saved, ['genshin'], 'genshin', [...shown, 'furina'], true, true, delta);
  assert.deepEqual(next.wishlist.genshin, saved.wishlist.genshin);
  // Own list: normal edit keeps the others.
  const own = wishlistAfterEdit({ wishlist: { genshin: ['a', 'b'] } }, 'genshin', ['b', 'c']);
  assert.deepEqual(own.state.wishlist.genshin, ['b', 'c']);
});

test('wishlistAfterEdit: multi-select add with the sample list shown gives the list main saves, in the same order (#323)', async () => {
  const { wishlistAfterEdit } = await import('../src/wishlistSync.js');
  const shown = demo.withDemoLists({}, true).wishlist.genshin;
  assert.ok(shown.includes('neuvillette'));
  const store = {};
  let state = { wishlist: { genshin: shown }, wishDemo: demo.wishDemo(store, true), wishlistDemo: ['genshin'] };
  // Pick furina and an already shown sample character (neuvillette), in that order, then a second quick edit before any reply.
  const picked = ['furina', 'neuvillette'];
  const e1 = wishlistAfterEdit(state, 'genshin', [...shown, 'furina'], picked);
  state = e1.state;
  const e2 = wishlistAfterEdit(state, 'genshin', [...state.wishlist.genshin, 'nahida'], ['nahida']);
  state = e2.state;
  for (const e of [e1, e2]) assert.ok(demo.saveWishlist(store, ['genshin'], 'genshin', null, true, e.shownDemo, e.delta));
  assert.deepEqual(store.wishlist.genshin, ['furina', 'neuvillette', 'nahida'], 'picked first, in pick order');
  assert.deepEqual(state.wishlist.genshin, store.wishlist.genshin, 'window list equals the saved list');
  assert.deepEqual(state.wishReal.genshin, store.wishlist.genshin);
  for (const id of shown) if (id !== 'neuvillette') assert.equal(state.wishlist.genshin.includes(id), false, id);
});

test('wishlistAfterEdit: reserve odds from the window list equal the odds from the list saved and reloaded', async () => {
  const { wishlistAfterEdit } = await import('../src/wishlistSync.js');
  const { reserveWishlist } = await import('../src/savings.js');
  const shown = demo.withDemoLists({}, true).wishlist.genshin;
  const store = {};
  const state = { wishlist: { genshin: shown }, wishDemo: demo.wishDemo(store, true), wishlistDemo: ['genshin'] };
  const e = wishlistAfterEdit(state, 'genshin', [...shown, 'furina', 'nahida'], ['nahida', 'furina']);
  demo.saveWishlist(store, ['genshin'], 'genshin', null, true, e.shownDemo, e.delta);
  const reloaded = demo.withDemoLists(JSON.parse(JSON.stringify(store)), true);
  assert.deepEqual(reloaded.wishlist.genshin, ['nahida', 'furina']);
  assert.deepEqual(demo.demoWishlistGames(store, true), ['hsr']);
  const settings = { reserve: 5 };
  const live = reserveWishlist(e.state.wishlist.genshin, e.state.wishlistDemo.includes('genshin'), false, settings);
  const after = reserveWishlist(reloaded.wishlist.genshin, demo.demoWishlistGames(store, true).includes('genshin'), false, settings);
  assert.deepEqual(live, after);
  assert.equal(live[0], 'nahida', 'first target is the first pick');
});

test('wishlistAfterEdit: an own list (no sample shown) follows applyDelta on the shown list, also past 50', async () => {
  const { wishlistAfterEdit } = await import('../src/wishlistSync.js');
  const own = Array.from({ length: 49 }, (_, i) => `c${i}`);
  const e = wishlistAfterEdit({ wishlist: { genshin: own } }, 'genshin', [...own, 'x', 'y'], ['y', 'x']);
  assert.equal(e.state.wishlist.genshin.length, 50);
  assert.equal(e.state.wishlist.genshin[49], 'y');
  assert.deepEqual(e.state.wishlist.genshin, applyWishDelta(own, e.delta));
});
