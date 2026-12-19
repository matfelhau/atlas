import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggle, pickRange, bulkState, applyOwned, applyWish, buildsText, resultText, EXPORT_MAX } from '../src/multiselect.js';

test('toggle adds and removes and returns a new array', () => {
  const a = ['x'];
  assert.deepEqual(toggle(a, 'y'), ['x', 'y']);
  assert.deepEqual(toggle(a, 'x'), []);
  assert.deepEqual(a, ['x']);
});

test('pickRange works in both directions and keeps the old picks', () => {
  const list = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(pickRange(['a'], list, 'a', 'c'), ['a', 'b', 'c']);
  assert.deepEqual(pickRange(['e'], list, 'd', 'b'), ['e', 'b', 'c', 'd']);
  assert.deepEqual(pickRange([], list, 'c', 'c'), ['c']);
});

test('pickRange with an unknown start toggles the target', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(pickRange([], list, 'zz', 'b'), ['b']);
  assert.deepEqual(pickRange(['b'], list, 'zz', 'b'), []);
});

test('bulkState: empty, all owned, mixed, all wished', () => {
  assert.deepEqual(bulkState([], ['a'], ['a']), { allOwned: false, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], ['a', 'b', 'c'], []), { allOwned: true, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], ['a'], ['a']), { allOwned: false, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], [], ['a', 'b']), { allOwned: false, allWished: true });
});

test('applyOwned adds only the missing ids', () => {
  const r = applyOwned(['a'], ['a', 'b', 'c']);
  assert.deepEqual(r, { ids: ['a', 'b', 'c'], added: ['b', 'c'], removed: [] });
});

test('applyOwned removes all when all are owned', () => {
  const r = applyOwned(['a', 'b', 'z'], ['a', 'b']);
  assert.deepEqual(r, { ids: ['z'], added: [], removed: ['a', 'b'] });
  assert.deepEqual(applyOwned(['a'], []), { ids: ['a'], added: [], removed: [] });
});

test('applyWish skips owned and already wished, in order', () => {
  const r = applyWish(['w'], ['o', 'w', 'n1', 'n2'], ['o']);
  assert.deepEqual(r.ids, ['w', 'n1', 'n2']);
  assert.deepEqual(r.added, ['n1', 'n2']);
  assert.deepEqual(r.skipped, ['o']);
  assert.equal(r.full, false);
});

test('applyWish stops at the limit with full true', () => {
  const wish = Array.from({ length: 49 }, (_, i) => `w${i}`);
  const r = applyWish(wish, ['a', 'b', 'c'], []);
  assert.equal(r.ids.length, 50);
  assert.deepEqual(r.added, ['a']);
  assert.equal(r.full, true);
  assert.equal(applyWish(wish, ['a'], []).full, false);
  assert.equal(applyWish(Array.from({ length: 50 }, (_, i) => `w${i}`), ['a'], []).full, true);
  assert.equal(applyWish([], ['a', 'b', 'c'], [], 2).ids.length, 2);
});

test('applyWish removes all when all are wished', () => {
  const r = applyWish(['a', 'b', 'c'], ['a', 'b'], []);
  assert.deepEqual(r.ids, ['c']);
  assert.deepEqual(r.removed, ['a', 'b']);
  assert.deepEqual(r.added, []);
});

test('buildsText: full build, no weapon, no build', () => {
  const chars = [{ id: 'f', name: 'Furina' }, { id: 'n', name: 'Navia' }, { id: 'x', name: 'Xiangling' }];
  const rows = [
    { id: 'f', level: 90, cons: 2, talents: [9, 9, 10], weapon: 'Splendor of Tranquil Waters', refinement: 1 },
    { id: 'n', level: 80, cons: 0, talents: null, weapon: null, refinement: null },
  ];
  assert.equal(buildsText(['f', 'n', 'x'], chars, rows), [
    'Furina: Lv. 90, C2, talents 9/9/10, Splendor of Tranquil Waters R1',
    'Navia: Lv. 80, C0',
    'Xiangling: Unknown',
  ].join('\n'));
  assert.equal(buildsText([], chars, rows), '');
});

test('resultText gives every line', () => {
  assert.equal(resultText('wish', { added: ['a', 'b'], skipped: [], full: false }), '2 added to wishlist');
  assert.equal(resultText('wish', { added: ['a'], skipped: ['b'], full: false }), '1 added to wishlist. 1 already owned.');
  assert.equal(resultText('wish', { added: [], skipped: [], full: true }), 'Wishlist is full (50). 0 added.');
  assert.equal(resultText('unwish', { removed: ['a', 'b', 'c'] }), '3 removed from wishlist');
  assert.equal(resultText('owned', { added: ['a'] }), '1 marked as owned');
  assert.equal(resultText('unowned', { removed: ['a', 'b'] }), '2 marked as not owned');
  assert.equal(resultText('builds'), 'Builds copied');
  assert.equal(resultText('nope'), '');
  assert.equal(EXPORT_MAX, 40);
});

test('startState: select and the scan modes open the grid with an empty search', async () => {
  const { startState } = await import('../src/multiselect.js');
  assert.deepEqual(startState('select'), { query: '', mode: null, selecting: true });
  assert.deepEqual(startState('scan-status'), { query: '', mode: 'scan', selecting: false });
  assert.deepEqual(startState('friendship'), { query: '', mode: 'friendship', selecting: false });
  assert.deepEqual(startState('Furina'), { query: 'Furina', mode: null, selecting: false });
  assert.deepEqual(startState(), { query: '', mode: null, selecting: false });
  assert.deepEqual(startState(5), { query: '', mode: null, selecting: false });
});
