import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionOptions, changesFor, build, KIND_LABEL } from '../src/patchChanges.js';

const SRC = 'https://www.hoyolab.com/article/1';
const ch = (char, kind, text = 't') => ({ char, kind, text });
const data = {
  updated: '2026-12-18',
  versions: {
    '7.3': { checked: true, source: SRC, changes: [ch('nahida', 'fix', 'b'), ch('furina', 'optimization', 'c'), ch('furina', 'adjustment', 'a'), ch('xiangling', 'adjustment', 'd'), ch('ghost', 'fix', 'x')] },
    '7.2': { checked: true, source: SRC, changes: [] },
    '7.1': { checked: false, source: null, changes: [ch('furina', 'fix')] },
    '7.0': { checked: true, source: SRC, changes: [ch('xiangling', 'fix')] },
  },
};
const chars = [{ id: 'furina', name: 'Furina' }, { id: 'nahida', name: 'Nahida' }, { id: 'xiangling', name: 'Xiangling' }];
const owned = ['furina', 'nahida'];

test('unknown for a missing version, an unchecked one and empty or missing data', () => {
  assert.equal(changesFor(data, '9.9', owned).state, 'unknown');
  assert.equal(changesFor(data, '7.1', owned).state, 'unknown');
  for (const d of [null, undefined, {}, { versions: null }, 'x', { updated: null, versions: {} }]) assert.equal(changesFor(d, '7.3', owned).state, 'unknown');
  assert.deepEqual(changesFor(data, '7.3', owned).rows.length, 3);
});

test('none for a checked version without changes, with the source', () => {
  const r = changesFor(data, '7.2', owned);
  assert.equal(r.state, 'none');
  assert.equal(r.source, SRC);
  assert.deepEqual(r.rows, []);
});

test('none-owned counts the changes for other characters', () => {
  const r = changesFor(data, '7.0', owned);
  assert.equal(r.state, 'none-owned');
  assert.equal(r.hidden, 1);
  assert.deepEqual(r.rows, []);
  assert.equal(changesFor(data, '7.0', [], false).state, 'none-owned');
});

test('list is filtered to owned characters, everyone with all = true', () => {
  const mine = changesFor(data, '7.3', owned, false, chars);
  assert.equal(mine.state, 'list');
  assert.deepEqual(mine.rows.map((r) => r.char), ['furina', 'furina', 'nahida']);
  assert.equal(mine.hidden, 1);
  const all = changesFor(data, '7.3', owned, true, chars);
  assert.deepEqual(all.rows.map((r) => r.char), ['furina', 'furina', 'nahida', 'xiangling']);
  assert.equal(all.source, SRC);
});

test('unknown character ids are skipped when the character list is given', () => {
  assert.equal(changesFor(data, '7.3', ['ghost'], true, chars).rows.some((r) => r.char === 'ghost'), false);
  assert.equal(changesFor(data, '7.3', ['ghost'], true).rows.some((r) => r.char === 'ghost'), true);
});

test('sort by name, then kind order, then file order', () => {
  const d = { versions: { '1.0': { checked: true, source: SRC, changes: [ch('b', 'fix', '1'), ch('a', 'optimization', '2'), ch('a', 'fix', '3'), ch('a', 'adjustment', '4'), ch('a', 'fix', '5')] } } };
  const names = [{ id: 'a', name: 'Zed' }, { id: 'b', name: 'Amy' }];
  assert.deepEqual(changesFor(d, '1.0', ['a', 'b'], false, names).rows.map((r) => r.text), ['1', '4', '3', '5', '2']);
});

test('bad data is cleaned instead of crashing', () => {
  const d = { versions: { '1.0': { checked: true, source: 'javascript:x', changes: [ch('a', 'fix')] }, '1.1': { checked: true, source: SRC, changes: [ch('a', 'buff'), { char: 'a', kind: 'fix', text: '' }, ch('a', 'fix', 'ok')] } } };
  assert.equal(changesFor(d, '1.0', ['a']).state, 'unknown');
  assert.deepEqual(changesFor(d, '1.1', ['a']).rows, [ch('a', 'fix', 'ok')]);
});

test('build handles a missing entry and labels exist', () => {
  assert.equal(build(undefined).state, 'unknown');
  assert.deepEqual(Object.keys(KIND_LABEL), ['adjustment', 'fix', 'optimization']);
});

const game = { patches: { known: [['7.8', '2026-01-01'], ['7.9', '2026-03-01'], ['7.10', '2026-05-01'], ['7.11', '2026-07-01'], ['7.12', '2026-09-01'], ['8.0', '2027-06-01'], ['8.1', '2027-08-01']] } };
const now = Date.parse('2026-12-18T12:00:00Z');

test('versionOptions: newest first, 7.10 above 7.9, at most four, future left out', () => {
  assert.deepEqual(versionOptions(game, null, now), ['7.12', '7.11', '7.10', '7.9']);
});

test('versionOptions merges file versions and skips unnamed ones', () => {
  assert.deepEqual(versionOptions(game, data, now), ['7.12', '7.11', '7.10', '7.9'].map((v) => v).slice(0, 4));
  assert.deepEqual(versionOptions({ patches: { known: [['7.1', '2026-01-01']] } }, data, now), ['7.3', '7.2', '7.1', '7.0']);
  const cyc = { patches: { cycle: 42, known: [['7.3', '2026-11-01']] } };
  assert.deepEqual(versionOptions(cyc, null, now), ['7.3']);
});

test('versionOptions with no game data or file gives nothing', () => {
  assert.deepEqual(versionOptions({}, null, now), []);
  assert.deepEqual(versionOptions(null, undefined, now), []);
  assert.deepEqual(versionOptions({ patches: { known: [['7.3', '2026-11-01']] } }, null, NaN), []);
});
