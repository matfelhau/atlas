// Bag counts store (electron/bag.cjs, idea 99).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../electron/bag.cjs');

const IDS = ['genshin', 'hsr'];
const NOW = 1_800_000_000_000;
const item = (count, over = {}) => ({ count, at: 5, conf: 95, src: 'scan', ...over });
const store = (items = {}, held = {}) => ({ genshin: { items, held } });
const read = (count, conf = 95, id = '104342') => ({ id, count, conf });

test('a sure read of a new material is saved with src scan', () => {
  const r = B.applyRead({}, IDS, 'genshin', read(12), NOW);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.genshin.items['104342'], { count: 12, at: NOW, conf: 95, src: 'scan' });
});

test('a sure read with a changed count is saved', () => {
  const all = store({ 104342: item(12) });
  const r = B.applyRead(all, IDS, 'genshin', read(30, 90), NOW);
  assert.equal(r.status, 'saved');
  assert.equal(r.all.genshin.items['104342'].count, 30);
  assert.equal(all.genshin.items['104342'].count, 12, 'input is not changed');
});

test('a sure read equal to the stored count refreshes at and conf', () => {
  const r = B.applyRead(store({ 104342: item(12, { conf: 72 }) }), IDS, 'genshin', read(12, 99), NOW);
  assert.equal(r.status, 'unchanged');
  assert.deepEqual(r.all.genshin.items['104342'], { count: 12, at: NOW, conf: 99, src: 'scan' });
});

test('an unsure read equal to the stored count writes nothing', () => {
  const all = store({ 104342: item(12) });
  const r = B.applyRead(all, IDS, 'genshin', read(12, 40), NOW);
  assert.equal(r.status, 'unchanged');
  assert.equal(r.all, all, 'the same object comes back');
});

test('an unsure read that differs is held and the stored count stays', () => {
  const r = B.applyRead(store({ 104342: item(12) }), IDS, 'genshin', read(21, 69), NOW);
  assert.equal(r.status, 'held');
  assert.equal(r.all.genshin.items['104342'].count, 12);
  assert.deepEqual(r.all.genshin.held['104342'], { value: 21, conf: 69, at: NOW });
});

test('an unsure read with nothing stored is held', () => {
  const r = B.applyRead({}, IDS, 'genshin', read(8, 10), NOW);
  assert.equal(r.status, 'held');
  assert.deepEqual(r.all.genshin.items, {});
  assert.equal(r.all.genshin.held['104342'].value, 8);
});

test('70 is sure, 69 is not', () => {
  assert.equal(B.applyRead({}, IDS, 'genshin', read(5, 70), NOW).status, 'saved');
  assert.equal(B.applyRead({}, IDS, 'genshin', read(5, 69), NOW).status, 'held');
});

test('a sure read removes the held value of that material only', () => {
  const all = store({}, { 104342: { value: 21, conf: 50, at: 1 }, 104343: { value: 3, conf: 50, at: 1 } });
  const r = B.applyRead(all, IDS, 'genshin', read(21, 88), NOW);
  assert.deepEqual(Object.keys(r.all.genshin.held), ['104343']);
});

test('a read with no confidence (null) is sure and saved as null', () => {
  const r = B.applyRead({}, IDS, 'genshin', read(4, null), NOW);
  assert.equal(r.status, 'saved');
  assert.equal(r.all.genshin.items['104342'].conf, null);
});

test('bad reads and unknown games give null', () => {
  for (const bad of [read(-1), read(100000), read(1.5), read('3'), read(3, 101), read(3, 'x'), { id: 'abc', count: 3, conf: 90 }, { id: 5, count: 3, conf: 90 }, null]) {
    assert.equal(B.applyRead({}, IDS, 'genshin', bad, NOW), null);
  }
  assert.equal(B.applyRead({}, IDS, 'zzz', read(3), NOW), null);
  assert.equal(B.applyRead({}, null, 'genshin', read(3), NOW), null);
  assert.equal(B.applyRead({}, IDS, 'genshin', read(0), NOW).all.genshin.items['104342'].count, 0, '0 is a real count');
  assert.equal(B.applyRead({}, IDS, 'genshin', read(99999), NOW).status, 'saved');
});

test('setCount: an integer saves by hand and drops the held value', () => {
  const all = store({ 104342: item(12) }, { 104342: { value: 40, conf: 30, at: 1 } });
  const next = B.setCount(all, IDS, 'genshin', '104342', 30, NOW);
  assert.deepEqual(next.genshin.items['104342'], { count: 30, at: NOW, conf: null, src: 'manual' });
  assert.deepEqual(next.genshin.held, {});
  assert.equal(all.genshin.items['104342'].count, 12, 'input is not changed');
});

test('setCount: null removes the count and the held value, dismiss drops only the held value', () => {
  const all = store({ 104342: item(12) }, { 104342: { value: 40, conf: 30, at: 1 } });
  const gone = B.setCount(all, IDS, 'genshin', '104342', null, NOW);
  assert.deepEqual(gone.genshin, { items: {}, held: {} });
  const kept = B.setCount(all, IDS, 'genshin', '104342', 'dismiss', NOW);
  assert.equal(kept.genshin.items['104342'].count, 12);
  assert.deepEqual(kept.genshin.held, {});
});

test('setCount rejects out of range counts, odd values, bad ids and unknown games', () => {
  for (const v of [-1, 100000, 1.5, '12', 'remove', undefined, NaN]) assert.equal(B.setCount({}, IDS, 'genshin', '104342', v, NOW), null);
  assert.equal(B.setCount({}, IDS, 'genshin', 'x', 5, NOW), null);
  assert.equal(B.setCount({}, IDS, 'zzz', '104342', 5, NOW), null);
  assert.equal(B.setCount({}, IDS, 'genshin', '104342', 99999, NOW).genshin.items['104342'].count, 99999);
});

test('cleanBag drops invalid items and held values, and anything that is not an object', () => {
  assert.deepEqual(B.cleanBag(null), {});
  assert.deepEqual(B.cleanBag([]), {});
  assert.deepEqual(B.cleanBag({ genshin: 5 }), {});
  const c = B.cleanBag({ genshin: {
    items: { 1: item(3), x: item(3), 2: item(-1), 3: item(3, { src: 'ocr' }), 4: item(3, { conf: 101 }), 5: item(3, { at: -1 }), 6: null, 7: item(1.5), 8: item(100000) },
    held: { 1: { value: 4, conf: 50, at: 2 }, 2: { value: -4, conf: 50, at: 2 }, y: { value: 4, conf: 50, at: 2 } },
  } });
  assert.deepEqual(Object.keys(c.genshin.items), ['1']);
  assert.deepEqual(Object.keys(c.genshin.held), ['1']);
});

test('cleanBag caps a game at 600 items and 600 held values', () => {
  const items = {};
  const held = {};
  for (let i = 1; i <= 650; i++) { items[i] = item(i); held[i] = { value: i, conf: 10, at: 1 }; }
  const c = B.cleanBag({ genshin: { items, held } });
  assert.equal(Object.keys(c.genshin.items).length, B.MAX_ITEMS);
  assert.equal(Object.keys(c.genshin.held).length, B.MAX_ITEMS);
  assert.equal(B.MAX_ITEMS, 600);
  assert.equal(B.MAX_COUNT, 99999);
});

test('a full game refuses a new material but still updates a known one', () => {
  const items = {};
  for (let i = 1; i <= 600; i++) items[i] = item(i);
  const all = store(items);
  assert.equal(B.applyRead(all, IDS, 'genshin', read(5, 95, '9999'), NOW), null);
  assert.equal(B.applyRead(all, IDS, 'genshin', read(5, 95, '3'), NOW).status, 'saved');
  assert.equal(B.setCount(all, IDS, 'genshin', '9999', 5, NOW), null);
});

test('the store is per game', () => {
  const r = B.applyRead(store({ 104342: item(12) }), IDS, 'hsr', read(7), NOW);
  assert.equal(r.all.hsr.items['104342'].count, 7);
  assert.equal(r.all.genshin.items['104342'].count, 12);
});

test('showsDemo: demo on with no stored items means demo rows are shown, so set-bag must not save', () => {
  assert.equal(B.showsDemo({}, 'genshin', true), true);
  assert.equal(B.showsDemo(undefined, 'genshin', true), true);
  assert.equal(B.showsDemo({ genshin: { items: {}, held: { 104342: { value: 3, conf: 50, at: 1 } } } }, 'genshin', true), true);
  assert.equal(B.showsDemo({}, 'genshin', false), false);
  assert.equal(B.showsDemo(store({ 104342: item(12) }), 'genshin', true), false);
});

test('a real scanner read while demo is shown is saved and ends the demo layer', () => {
  const r = B.applyRead({}, IDS, 'genshin', read(9), NOW);
  assert.equal(r.status, 'saved');
  assert.equal(B.showsDemo(r.all, 'genshin', true), false);
  assert.equal(Object.keys(r.all.genshin.items).join(), '104342');
});

test('manual item counts work without the bag reader, including zero', () => {
  const next = B.setCount({}, IDS, 'genshin', '104319', 0, NOW);
  assert.deepEqual(next.genshin.items['104319'], { count: 0, at: NOW, conf: null, src: 'manual' });
});
