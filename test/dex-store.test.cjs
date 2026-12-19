// Collections (idea 70): electron/dex.cjs, the shared store logic for set-dex and read-dex.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Dex = require('../electron/dex.cjs');

const game = { id: 'pp', collections: { categories: [{ id: 'creatures', label: 'Creatures' }, { id: 'plants', label: 'Plants' }] } };
const ids = ['creatures', 'plants'];
const read = (id, have, total, conf = 90) => ({ id, have, total, conf });
const T1 = 1_000;
const T2 = 2_000;

test('a sure new read is saved without a log row (first value)', () => {
  const r = Dex.applyRead({}, game, [read('creatures', 96, 160)], T1);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.saved, ['creatures']);
  assert.deepEqual(r.all.pp.cats.creatures, { have: 96, total: 160, at: T1, conf: 90, src: 'scan' });
  assert.deepEqual(r.all.pp.log, []);
});

test('a sure changed read is saved and logged', () => {
  const a = Dex.applyRead({}, game, [read('creatures', 96, 160)], T1).all;
  const r = Dex.applyRead(a, game, [read('creatures', 100, 160)], T2);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.pp.log, [{ at: T2, cat: 'creatures', from: 96, to: 100 }]);
});

test('a sure equal read refreshes at only', () => {
  const a = Dex.applyRead({}, game, [read('creatures', 96, 160)], T1).all;
  const r = Dex.applyRead(a, game, [read('creatures', 96, 160)], T2);
  assert.equal(r.status, 'unchanged');
  assert.deepEqual(r.saved, []);
  assert.equal(r.all.pp.cats.creatures.at, T2);
  assert.deepEqual(r.all.pp.log, []);
});

test('an unsure read changes nothing and returns the same object', () => {
  const a = Dex.applyRead({}, game, [read('creatures', 96, 160)], T1).all;
  const r = Dex.applyRead(a, game, [read('creatures', 99, 160, 69)], T2);
  assert.equal(r.status, 'unsure');
  assert.equal(r.all, a);
  assert.equal(Dex.applyRead(a, game, [read('creatures', 99, 160, 70)], T2).status, 'saved', '70 is sure');
});

test('a lower have than stored is ignored, the book never shrinks', () => {
  const a = Dex.applyRead({}, game, [read('creatures', 96, 160)], T1).all;
  const r = Dex.applyRead(a, game, [read('creatures', 90, 160)], T2);
  assert.equal(r.status, 'unsure');
  assert.equal(r.all, a);
});

test('have above total is ignored', () => {
  const r = Dex.applyRead({}, game, [read('creatures', 170, 160)], T1);
  assert.equal(r.status, 'unsure');
  assert.deepEqual(r.all, {});
});

test('a null conf counts as sure', () => {
  const r = Dex.applyRead({}, game, [read('plants', 44, 50, null)], T1);
  assert.equal(r.status, 'saved');
  assert.equal(r.all.pp.cats.plants.conf, null);
});

test('an unknown category is ignored and an empty or unknown read is none', () => {
  const r = Dex.applyRead({}, game, [read('weapons', 4, 9)], T1);
  assert.equal(r.status, 'none');
  assert.deepEqual(r.all, {});
  assert.equal(Dex.applyRead({}, game, [], T1).status, 'none');
  assert.equal(Dex.applyRead({}, { id: 'x' }, [read('creatures', 1, 2)], T1), null, 'a game without categories');
  assert.equal(Dex.applyRead({}, game, 'bad', T1), null);
});

test('status: saved wins over unchanged, unchanged over unsure', () => {
  const a = Dex.applyRead({}, game, [read('creatures', 96, 160), read('plants', 44, 50)], T1).all;
  const mixed = Dex.applyRead(a, game, [read('creatures', 96, 160), read('plants', 45, 50)], T2);
  assert.equal(mixed.status, 'saved');
  assert.deepEqual(mixed.saved, ['plants']);
  const two = Dex.applyRead(a, game, [read('creatures', 96, 160), read('plants', 40, 50)], T2);
  assert.equal(two.status, 'unchanged');
});

test('the log caps at 60 rows, newest last', () => {
  let all = Dex.applyRead({}, game, [read('creatures', 0, 9999)], 1).all;
  for (let i = 1; i <= 70; i++) all = Dex.applyRead(all, game, [read('creatures', i, 9999)], 1 + i).all;
  const log = all.pp.log;
  assert.equal(log.length, 60);
  assert.equal(log[59].to, 70);
  assert.equal(log[0].to, 11);
});

test('setCount saves a typed value with src manual, allows a lower value and logs a change', () => {
  const a = Dex.setCount({}, game, { cat: 'creatures', have: 96, total: 160 }, T1);
  assert.deepEqual(a.pp.cats.creatures, { have: 96, total: 160, at: T1, conf: null, src: 'manual' });
  assert.deepEqual(a.pp.log, [], 'the first value adds nothing');
  const b = Dex.setCount(a, game, { cat: 'creatures', have: 95, total: 160 }, T2);
  assert.deepEqual(b.pp.log, [{ at: T2, cat: 'creatures', from: 96, to: 95 }]);
  const same = Dex.setCount(b, game, { cat: 'creatures', have: 95, total: 170 }, T2 + 1);
  assert.equal(same.pp.log.length, 1, 'a changed total alone adds no row');
});

test('setCount allows an empty total and rejects bad numbers, unknown categories and unknown games', () => {
  assert.equal(Dex.setCount({}, game, { cat: 'plants', have: 12, total: null }, T1).pp.cats.plants.total, null);
  assert.equal(Dex.setCount({}, game, { cat: 'plants', have: 12 }, T1).pp.cats.plants.total, null);
  for (const v of [{ have: 60, total: 50 }, { have: -1, total: null }, { have: 1.5, total: null }, { have: 10000, total: null }, { have: 5, total: 0 }, { have: 5, total: 10000 }, { have: '5', total: null }, { have: 5, total: '9' }]) {
    assert.equal(Dex.setCount({}, game, { cat: 'plants', ...v }, T1), null, JSON.stringify(v));
  }
  assert.equal(Dex.setCount({}, game, { cat: 'nope', have: 1, total: null }, T1), null);
  assert.equal(Dex.setCount({}, { id: 'x' }, { cat: 'plants', have: 1, total: null }, T1), null);
  assert.equal(Dex.setCount({}, null, { cat: 'plants', have: 1, total: null }, T1), null);
  assert.equal(Dex.setCount({}, game, null, T1), null);
});

test('a later sure read replaces a typed value', () => {
  const a = Dex.setCount({}, game, { cat: 'plants', have: 40, total: 50 }, T1);
  const r = Dex.applyRead(a, game, [read('plants', 44, 50)], T2);
  assert.equal(r.all.pp.cats.plants.src, 'scan');
  assert.equal(r.all.pp.cats.plants.have, 44);
});

test('cleanDex drops unknown categories, bad rows and caps the log', () => {
  const good = { have: 3, total: 9, at: 5, conf: null, src: 'scan' };
  const out = Dex.cleanDex({
    cats: { creatures: good, plants: { ...good, have: 10 }, nope: good, other: 'x' },
    log: [{ at: 1, cat: 'creatures', from: 1, to: 2 }, { at: 2, cat: 'nope', from: 1, to: 2 }, { at: 3, cat: 'creatures', from: 2, to: 2 }, 'bad'],
  }, ids);
  assert.deepEqual(Object.keys(out.cats), ['creatures']);
  assert.equal(out.log.length, 1);
  const big = Dex.cleanDex({ cats: {}, log: Array.from({ length: 90 }, (_, i) => ({ at: i, cat: 'creatures', from: i, to: i + 1 })) }, ids);
  assert.equal(big.log.length, 60);
  assert.equal(big.log[59].at, 89);
  assert.deepEqual(Dex.cleanDex(null, ids), { cats: {}, log: [] });
  assert.deepEqual(Dex.cleanDex([], ids), { cats: {}, log: [] });
  assert.deepEqual(Dex.cleanDex({ cats: { creatures: good } }, undefined).cats, {});
});

test('cleanAll keeps only games with categories', () => {
  const all = Dex.cleanAll({ pp: { cats: { creatures: { have: 1, total: null, at: 1, conf: null, src: 'manual' } }, log: [] }, genshin: { cats: {}, log: [] } }, [game, { id: 'genshin' }]);
  assert.deepEqual(Object.keys(all), ['pp']);
  assert.deepEqual(Dex.cleanAll('x', [game]), {});
});

test('showsDemo is true only with demo on and nothing stored for the game', () => {
  assert.equal(Dex.showsDemo({}, game, false), false);
  assert.equal(Dex.showsDemo({}, game, true), true);
  const own = Dex.setCount({}, game, { cat: 'plants', have: 1, total: null }, T1);
  assert.equal(Dex.showsDemo(own, game, true), false);
});
