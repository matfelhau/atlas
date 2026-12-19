// Finn installerte spill (spec 68): rene funksjoner i src/installed.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rows, filterBySource, counts, selection, resultText, addLabel, markAdded } from '../src/installed.js';

const f = (key, source, processes, knownId = null) => ({ key, source, name: key, folder: 'D:\\L', processes, knownId });
const found = [f('a', 'steam', ['A.exe']), f('b', 'epic', ['Z.exe', 'B.exe']), f('c', 'steam', []), f('d', 'hoyoplay', ['G.exe'], 'genshin')];

test('rows: known, ready, needs-process and several candidates', () => {
  const r = rows(found);
  assert.deepEqual(r.map((x) => x.state), ['ready', 'ready', 'needs-process', 'known']);
  assert.deepEqual(r.map((x) => x.ticked), [true, true, false, false]);
  assert.deepEqual(r[1].processes, ['B.exe', 'Z.exe'], 'A to Z');
  assert.equal(r[1].process, 'B.exe', 'starts on the first candidate');
  assert.equal(r[0].template, 'playtime');
  assert.equal(r[3].ticked, false);
});
test('rows: picks change template, process and tick; bad values fall back', () => {
  const r = rows(found, { a: { template: 'gacha', ticked: false }, b: { process: 'Z.exe' }, c: { process: 'Mine.exe' }, d: { ticked: true } });
  assert.equal(r[0].template, 'gacha');
  assert.equal(r[0].ticked, false);
  assert.equal(r[1].process, 'Z.exe');
  assert.equal(r[2].state, 'ready', 'a typed process makes the row ready');
  assert.equal(r[2].ticked, false, 'but it stays unticked until the user ticks it');
  assert.equal(r[3].ticked, false, 'a known row can never be ticked');
  const bad = rows(found, { a: { template: 'nope' }, b: { process: 'Other.exe' }, c: { process: 'notexe', ticked: true } });
  assert.equal(bad[0].template, 'playtime');
  assert.equal(bad[1].process, 'B.exe');
  assert.equal(bad[2].state, 'needs-process');
  assert.equal(bad[2].ticked, false);
  assert.deepEqual(rows(null), []);
});
test('filterBySource and counts', () => {
  const r = rows(found);
  assert.equal(filterBySource(r, 'all').length, 4);
  assert.deepEqual(filterBySource(r, 'steam').map((x) => x.key), ['a', 'c']);
  assert.deepEqual(filterBySource(r, 'epic').map((x) => x.key), ['b']);
  assert.deepEqual(counts(r), { all: 4, steam: 2, epic: 1, hoyoplay: 1 });
  assert.deepEqual(counts([]), { all: 0, steam: 0, epic: 0, hoyoplay: 0 });
});
test('selection leaves out unticked and known rows and rows without a process', () => {
  const r = rows(found, { a: { template: 'life-sim' }, c: { ticked: true } });
  assert.deepEqual(selection(r), [{ key: 'a', template: 'life-sim', process: 'A.exe' }, { key: 'b', template: 'playtime', process: 'B.exe' }]);
  assert.deepEqual(selection(rows(found, { a: { ticked: false }, b: { ticked: false } })), []);
  assert.deepEqual(selection(rows(found, { c: { process: 'Mine.exe', ticked: true } })).map((x) => x.key), ['a', 'b', 'c']);
});
test('addLabel and resultText', () => {
  assert.equal(addLabel(0), 'Add 0 games');
  assert.equal(addLabel(1), 'Add 1 game');
  assert.equal(addLabel(2), 'Add 2 games');
  assert.equal(resultText({ added: ['x', 'y'], skipped: [] }), 'Added 2 games.');
  assert.equal(resultText({ added: ['x'], skipped: [] }), 'Added 1 game.');
  assert.equal(resultText({ added: ['x'], skipped: [{ key: 'k', error: 'process' }] }), 'Added 1 game. 1 could not be added.');
  assert.equal(resultText({ added: [], skipped: [{ key: 'k', error: 'taken' }, { key: 'j', error: 'taken' }] }), 'Added 0 games. 2 could not be added.');
  assert.match(resultText({ added: [], skipped: [{ key: 'k', error: 'limit' }] }), /You have 50 games\. Remove one to add another\./);
  assert.equal(resultText(null), 'Added 0 games.');
});
test('resultText counts every outcome when the limit cut the list', () => {
  const skipped = Array.from({ length: 11 }, (_, i) => ({ key: `1:f${i}`, error: 'limit' }));
  assert.equal(resultText({ added: new Array(50).fill('x'), addedKeys: [], skipped }), 'Added 50 games. 11 could not be added. You have 50 games. Remove one to add another.');
});
test('markAdded marks only the keys main reports as added', () => {
  const r = { added: ['u-a'], addedKeys: ['1:f1'], skipped: [{ key: '1:f2', error: 'limit' }, { key: '1:f3', error: 'process' }] };
  assert.deepEqual([...markAdded(new Set(['0:f9']), r)].sort(), ['0:f9', '1:f1']);
  assert.deepEqual([...markAdded(null, { added: [], skipped: [] })], []);
});
