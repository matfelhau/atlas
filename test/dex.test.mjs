// Collections (idea 70): src/dex.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rows, kpis, changes, hasValues } from '../src/dex.js';

const cats = [{ id: 'creatures', label: 'Creatures' }, { id: 'plants', label: 'Plants' }, { id: 'other', label: 'Other' }];
const at = (d, h = 12) => new Date(2026, 11, d, h, 0).getTime();
const e = (have, total, t, src = 'scan') => ({ have, total, at: t, conf: null, src });

test('rows follow config order and cover read, typed, total unknown and never set', () => {
  const dex = { cats: { plants: e(44, 50, at(18)), creatures: e(12, null, at(17), 'manual') }, log: [] };
  const r = rows(dex, cats);
  assert.deepEqual(r.map((x) => x.id), ['creatures', 'plants', 'other']);
  assert.deepEqual([r[0].have, r[0].total, r[0].share, r[0].src], [12, null, null, 'manual']);
  assert.deepEqual([r[1].have, r[1].total, r[1].share, r[1].at], [44, 50, 0.88, at(18)]);
  assert.deepEqual([r[2].have, r[2].total, r[2].share, r[2].at, r[2].src], [null, null, null, null, null]);
});

test('rows with nothing stored are all unknown, never 0', () => {
  for (const dex of [undefined, null, {}, { cats: {}, log: [] }]) assert.ok(rows(dex, cats).every((r) => r.have === null && r.share === null));
  assert.deepEqual(rows({}, undefined), []);
});

test('a zero have with a known total has share 0', () => {
  assert.equal(rows({ cats: { plants: e(0, 50, 1) } }, cats)[1].share, 0);
});

test('kpis sums only known totals and counts them', () => {
  const dex = { cats: { creatures: e(96, 160, at(18)), plants: e(44, 50, at(18)), other: e(12, null, at(18)) }, log: [] };
  const k = kpis(dex, cats);
  assert.deepEqual([k.have, k.total, k.counted, k.categories, k.pct], [140, 210, 2, 3, 67]);
});

test('kpis pct rounds and all unknown gives null', () => {
  assert.equal(kpis({ cats: { creatures: e(1, 3, 1) } }, cats).pct, 33);
  assert.equal(kpis({ cats: { creatures: e(2, 3, 1) } }, cats).pct, 67);
  const none = kpis({ cats: { creatures: e(5, null, 1) } }, cats);
  assert.deepEqual([none.have, none.total, none.counted, none.pct], [null, null, 0, null]);
  const empty = kpis(undefined, cats);
  assert.deepEqual([empty.have, empty.pct, empty.newSince, empty.lastAt], [null, null, null, null]);
});

test('lastAt is the newest value time', () => {
  assert.equal(kpis({ cats: { creatures: e(1, 3, at(16)), plants: e(1, 3, at(18, 19)) } }, cats).lastAt, at(18, 19));
});

test('newSince is null with an empty log', () => {
  assert.equal(kpis({ cats: { creatures: e(1, 3, 1) }, log: [] }, cats).newSince, null);
});

test('newSince sums the newest local day only', () => {
  const one = { cats: {}, log: [{ at: at(18, 9), cat: 'creatures', from: 92, to: 96 }, { at: at(18, 23), cat: 'plants', from: 40, to: 44 }] };
  assert.deepEqual(kpis(one, cats).newSince, { n: 8, day: new Date(2026, 11, 18).getTime() });
  const two = { cats: {}, log: [{ at: at(17), cat: 'creatures', from: 10, to: 20 }, ...one.log] };
  assert.equal(kpis(two, cats).newSince.n, 8, 'the older day is not counted');
  const midnight = { cats: {}, log: [{ at: new Date(2026, 11, 18, 0, 0).getTime(), cat: 'creatures', from: 1, to: 2 }, { at: new Date(2026, 11, 17, 23, 59).getTime(), cat: 'creatures', from: 0, to: 5 }] };
  assert.equal(kpis(midnight, cats).newSince.n, 1, 'day boundary at local midnight');
});

test('newSince ignores log rows of categories that are not in the config', () => {
  assert.equal(kpis({ cats: {}, log: [{ at: at(18), cat: 'gone', from: 1, to: 2 }] }, cats).newSince, null);
});

test('changes are newest first, labelled, and limited by max', () => {
  const log = Array.from({ length: 8 }, (_, i) => ({ at: at(10 + i), cat: i % 2 ? 'plants' : 'creatures', from: i, to: i + 1 }));
  const c = changes({ log }, cats);
  assert.equal(c.length, 6);
  assert.deepEqual([c[0].label, c[0].from, c[0].to, c[0].diff, c[0].at], ['Plants', 7, 8, 1, at(17)]);
  assert.equal(changes({ log }, cats, 2).length, 2);
  assert.equal(changes({ log }, cats, 20).length, 8);
});

test('changes report more and fewer through the sign of diff', () => {
  const c = changes({ log: [{ at: 1, cat: 'creatures', from: 96, to: 97 }, { at: 2, cat: 'creatures', from: 97, to: 96 }] }, cats);
  assert.deepEqual(c.map((x) => x.diff), [-1, 1]);
  assert.deepEqual(changes(undefined, cats), []);
  assert.deepEqual(changes({ log: [{ at: 1, cat: 'gone', from: 1, to: 2 }] }, cats), []);
});

test('hasValues', () => {
  assert.equal(hasValues({ cats: {} }), false);
  assert.equal(hasValues(undefined), false);
  assert.equal(hasValues({ cats: { plants: e(1, 2, 1) } }), true);
});
