// Rosterhjelpere (src/roster.js): crit value, skannealder, rader og sortering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCritValue, scanAge, rosterRows, sortRows } from '../src/roster.js';

const DAY = 86_400_000;
const sub = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });

test('crit value sums 2 x CR + CD over all relic substats', () => {
  const relics = [
    { subs: [sub('CRITICAL', 10), sub('CRITICAL_HURT', 20), sub('ATTACK', 5)] },
    { main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 }, subs: [sub('CRITICAL_HURT', 7.8)] },
  ];
  assert.equal(buildCritValue({ relics }), 47.8);
  assert.equal(buildCritValue({}), 0);
  assert.equal(buildCritValue(null), 0);
});

test('scan age in whole days, null when never scanned', () => {
  const now = Date.UTC(2026, 11, 17, 12);
  assert.equal(scanAge({ scanned: now - 2.5 * DAY }, now), 2);
  assert.equal(scanAge({ scanned: now + DAY }, now), 0);
  assert.equal(scanAge({ scanned: null }, now), null);
  assert.equal(scanAge(undefined, now), null);
});

const chars = [
  { id: 'raiden', name: 'Raiden Shogun', element: 'Electro', rarity: 5, enka: 1 },
  { id: 'bennett', name: 'Bennett', element: 'Pyro', rarity: 4, enka: 2 },
  { id: 'xq', name: 'Xingqiu', element: 'Hydro', rarity: 4, enka: 3 },
];
const builds = {
  1: { level: 90, cons: 2, talents: [9, 10, 10], weapon: { name: 'Engulfing Lightning', refinement: 1 }, relics: [{ subs: [sub('CRITICAL', 10)] }], stats: { er: 250 }, scanned: 0 },
  2: { level: 80, cons: 6, relics: [], stats: {} },
};

test('rows only for characters with a build', () => {
  const rows = rosterRows(chars, builds, { now: 3 * DAY });
  assert.deepEqual(rows.map((r) => r.id), ['raiden', 'bennett']);
  assert.equal(rows[0].cv, 20);
  assert.equal(rows[0].weapon, 'Engulfing Lightning');
  assert.equal(rows[1].weapon, null);
  assert.equal(rows[1].age, null);
  assert.deepEqual(rosterRows(null, builds), []);
  assert.deepEqual(rosterRows(chars, null), []);
});

test('sorting by number, string and talents; empty values last; ties by name', () => {
  const rows = [
    { name: 'C', level: 80, cv: 100, er: null, talents: [1, 1, 1] },
    { name: 'A', level: 90, cv: 50, er: 120, talents: null },
    { name: 'B', level: 80, cv: 150, er: 200, talents: [9, 9, 9] },
  ];
  assert.deepEqual(sortRows(rows, 'level', 'desc').map((r) => r.name), ['A', 'B', 'C']);
  assert.deepEqual(sortRows(rows, 'cv', 'asc').map((r) => r.name), ['A', 'C', 'B']);
  assert.deepEqual(sortRows(rows, 'er', 'asc').map((r) => r.name), ['A', 'B', 'C']);
  assert.deepEqual(sortRows(rows, 'er', 'desc').map((r) => r.name), ['B', 'A', 'C']);
  assert.deepEqual(sortRows(rows, 'talents', 'desc').map((r) => r.name), ['B', 'C', 'A']);
  assert.deepEqual(sortRows(rows, 'name', 'desc').map((r) => r.name), ['C', 'B', 'A']);
  assert.equal(rows[0].name, 'C'); // originalen er urørt
});
