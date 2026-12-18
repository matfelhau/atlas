import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needByMaterial, rows as bagRows } from '../src/bag.js';
import { groupBySource } from '../src/sharedFarming.js';
import { stepCost } from '../src/upgrades.js';
import { bookConversions, surplusRows, surplusState, surplusText } from '../src/surplus.js';

const now = +new Date(2026, 11, 18, 12);
const day = 86400000;
const materials = {
  1: { name: 'Teachings of Freedom' }, 2: { name: 'Guide to Freedom' }, 3: { name: 'Philosophies of Freedom' },
  4: { name: 'Teachings of Ballad' }, 5: { name: 'Guide to Ballad' }, 6: { name: 'Philosophies of Ballad' },
  7: { name: 'Crystal Chunk' },
};
const cost = n => ({ costs: { talent: { lvl2: [[1, n]] } } });
const details = { materials, characters: { a: cost(9), b: cost(17) } };
const queue = ['a','b'].map(char => ({ char, kind: 'talent', slot: 0, from: 1, to: 2 }));
const item = (count, at = now) => ({ count, at, src: 'manual', conf: null });
const rows = (items, needs = {}, held = {}) => surplusRows({ items, held }, needs, materials, bookConversions(materials), now);

test('pair adjacent book tiers within each series, never across gaps', () => {
  assert.deepEqual(bookConversions(materials), [[1,2],[2,3],[4,5],[5,6]].map(([a,b]) => ({ from: String(a), to: String(b), ratio: 3 })));
  const { 2: missing, ...partial } = materials;
  assert.deepEqual(bookConversions(partial).map(c => c.from), ['4','5']);
  assert.deepEqual(bookConversions({ 2: missing, 3: materials[3] }), [{ from: '2', to: '3', ratio: 3 }]);
  assert.deepEqual(bookConversions({ 7: materials[7] }), []);
  assert.deepEqual(bookConversions({}), []);
});

test('subtract every active step without changing the bag, needs or farming totals', () => {
  const bag = { items: { 1: item(86) } };
  const needs = needByMaterial(queue, details);
  const before = structuredClone({ bag, needs, materials, queue, rows: bagRows(bag, needs, details), groups: groupBySource(queue, details, now) });
  const [row] = surplusRows(bag, needs, materials, bookConversions(materials), now);
  assert.deepEqual(row, { id: '1', name: 'Teachings of Freedom', have: 86, need: 26, left: 60,
    to: '2', toName: 'Guide to Freedom', ratio: 3, crafts: 20, toShort: 0, state: 'optional', at: now, reason: null });
  assert.deepEqual(surplusText(row), { have: '60 of 86', action: 'Can make 20 Guide to Freedom', chip: 'Optional' });
  assert.deepEqual({ bag, needs, materials, queue, rows: bagRows(bag, needs, details), groups: groupBySource(queue, details, now) }, before);
  assert.deepEqual(rows({ 1: item(28), 3: item(100), 7: item(50) }, needs), []);
  assert.deepEqual(rows({}, needs, { 1: { value: 90 } }), []);
});

test('floor crafts, never chain conversions, use saved target counts only', () => {
  const [a, b] = rows({ 1: item(20), 2: item(5) });
  assert.deepEqual([a.crafts, b.crafts], [6, 1]);
  assert.equal(surplusText(b).have, '5');
  const [needed] = rows({ 1: item(9), 2: item(2) }, { 2: 7 });
  assert.equal(needed.toShort, 5);
  assert.equal(surplusText(needed).chip, 'Needed');
  assert.equal(rows({ 1: item(9) }, { 2: 7 })[0].toShort, 7);
});

test('held and stale override need, with a strict fourteen-day boundary', () => {
  const cutoff = now - 14 * day;
  assert.equal(rows({ 1: item(9, cutoff) }, { 2: 1 })[0].state, 'needed');
  const [old] = rows({ 1: item(9, cutoff - 1) }, { 2: 1 });
  assert.equal(old.reason, 'old');
  assert.deepEqual(surplusText(old), { have: '9', action: 'Count is from 4 Dec.', chip: 'Scan again' });
  const [held] = rows({ 1: item(9, cutoff - 1) }, { 2: 1 }, { 1: { value: 99 } });
  assert.equal(held.reason, 'held');
  assert.deepEqual(surplusText(held), { have: '9', action: 'Count is unsure.', chip: 'Scan again' });
});

test('sort needs by shortfall, optional by crafts, rescans last, ties by material name', () => {
  const items = { 1: item(60), 2: item(20), 4: item(9), 5: item(10) };
  const ids = (needs, held) => rows(items, needs, held).map(r => r.id);
  assert.deepEqual(ids({ 3: 4, 6: 9 }, { 4: { value: 2 } }), ['5','2','1','4']);
  assert.deepEqual(ids({}), ['1','2','5','4']);
  assert.deepEqual(ids({ 3: 4, 6: 4 }), ['5','2','1','4']);
});

test('unknown cost suppresses suggestions only for valid steps', () => {
  assert.equal(surplusState([], details, stepCost), 'ok');
  assert.equal(surplusState([null, {}, ...queue], details, stepCost), 'ok');
  assert.equal(surplusState([...queue, { ...queue[0], char: 'unread' }], details, stepCost), 'unknown');
});
