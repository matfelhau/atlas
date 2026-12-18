const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../electron/realm.cjs');

const NOW = Date.UTC(2026, 11, 18, 12, 0);
const coins = (o = {}) => ({ value: 2140, cap: 2400, rank: 8, at: NOW - 60_000, ...o });
const shop = (o = {}) => ({ week: '2026-12-14', items: [{ name: 'Fresh Fish', qty: 10, soldOut: false }], at: NOW - 60_000, ...o });

test('cleanRealm keeps valid coins and shop', () => {
  const out = R.cleanRealm({ genshin: { coins: coins(), shop: shop() } }, NOW);
  assert.deepEqual(out.genshin.coins, coins());
  assert.equal(out.genshin.shop.items[0].name, 'Fresh Fish');
});

test('cleanRealm rejects value above cap, negative, bad cap and bad types', () => {
  for (const bad of [coins({ value: 2401 }), coins({ value: -1 }), coins({ cap: 0 }), coins({ cap: -5 }), coins({ value: '10' }), coins({ value: 1.5 }), coins({ rank: 0 }), coins({ rank: 'x' }), coins({ at: 'now' }), null, [], 5]) {
    assert.deepEqual(R.cleanRealm({ genshin: { coins: bad } }, NOW), {}, JSON.stringify(bad));
  }
  assert.equal(R.applyCoins({}, 'genshin', { value: 3000, cap: 2400, rank: 8 }, NOW), null);
});

test('cleanRealm rejects a time more than 5 minutes in the future, accepts small skew', () => {
  assert.deepEqual(R.cleanRealm({ genshin: { coins: coins({ at: NOW + 6 * 60_000 }) } }, NOW), {});
  assert.equal(R.cleanRealm({ genshin: { coins: coins({ at: NOW + 4 * 60_000 }) } }, NOW).genshin.coins.value, 2140);
  assert.deepEqual(R.cleanRealm({ genshin: { coins: coins({ at: 0 }) } }, NOW), {});
});

test('cleanRealm rejects non-string item names, bad qty, and more than 40 items', () => {
  const items = (n) => Array.from({ length: n }, (_, i) => ({ name: `Item ${i}`, qty: 1, soldOut: false }));
  assert.equal(R.cleanRealm({ genshin: { shop: shop({ items: items(41) }) } }, NOW).genshin, undefined);
  assert.equal(R.cleanRealm({ genshin: { shop: shop({ items: items(40) }) } }, NOW).genshin.shop.items.length, 40);
  for (const bad of [[{ name: 5, qty: 1, soldOut: false }], [{ name: '', qty: 1, soldOut: false }], [{ name: 'A', qty: -1, soldOut: false }], [{ name: 'A', qty: 1, soldOut: 'no' }], [], 'x', null]) {
    assert.equal(R.cleanRealm({ genshin: { shop: shop({ items: bad }) } }, NOW).genshin, undefined, JSON.stringify(bad));
  }
  assert.equal(R.cleanRealm({ genshin: { shop: shop({ week: 'monday' }) } }, NOW).genshin, undefined);
});

test('a qty that is null is kept (the screen showed no number)', () => {
  const out = R.cleanRealm({ genshin: { shop: shop({ items: [{ name: 'Fresh Fish', qty: null, soldOut: true }] }) } }, NOW);
  assert.equal(out.genshin.shop.items[0].qty, null);
});

test('cleanRealm drops bad parts but keeps the good one, and non-objects give {}', () => {
  const out = R.cleanRealm({ genshin: { coins: coins({ value: 9999 }), shop: shop() }, hsr: 'x', '': { coins: coins() } }, NOW);
  assert.deepEqual(Object.keys(out), ['genshin']);
  assert.equal(out.genshin.coins, undefined);
  for (const v of [null, undefined, [], 'x', 3]) assert.deepEqual(R.cleanRealm(v, NOW), {});
});

test('applyCoins stamps the time, replaces the old reading, accepts a lower value, and does not change input', () => {
  const all = { genshin: { coins: coins({ value: 2400 }), shop: shop() } };
  const frozen = JSON.stringify(all);
  const next = R.applyCoins(all, 'genshin', { value: 120, cap: 2400, rank: null }, NOW);
  assert.equal(next.genshin.coins.value, 120);
  assert.equal(next.genshin.coins.rank, null);
  assert.equal(next.genshin.coins.at, NOW);
  assert.equal(next.genshin.shop.items.length, 1, 'the shop stays');
  assert.equal(JSON.stringify(all), frozen);
  assert.equal(R.applyCoins(all, '', { value: 1, cap: 2 }, NOW), null);
  assert.equal(R.applyCoins(all, 'genshin', null, NOW), null);
});

test('applyShop replaces a previous week completely', () => {
  const all = { genshin: { coins: coins(), shop: shop({ week: '2026-12-07', items: [{ name: 'Old item', qty: 1, soldOut: true }] }) } };
  const next = R.applyShop(all, 'genshin', [{ name: 'Fresh Fish', qty: 10, soldOut: false }], '2026-12-14', NOW);
  assert.equal(next.genshin.shop.week, '2026-12-14');
  assert.deepEqual(next.genshin.shop.items.map((i) => i.name), ['Fresh Fish']);
  assert.equal(next.genshin.coins.value, 2140);
  assert.equal(R.applyShop(all, 'genshin', [], '2026-12-14', NOW), null, 'an empty list is not a scan');
  assert.equal(R.applyShop(all, 'genshin', [{ name: 'A', qty: 1, soldOut: false }], null, NOW), null, 'no week');
  assert.equal(R.applyShop({}, 'hsr', [{ name: 'A', qty: 1, soldOut: false }], '2026-12-14', NOW).hsr.shop.items.length, 1);
});
