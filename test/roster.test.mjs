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

import { stale, ageText, setsText, buildsByChar } from '../src/roster.js';

test('stale flags scans older than 14 days, never null', () => {
  assert.equal(stale(14), false);
  assert.equal(stale(15), true);
  assert.equal(stale(0), false);
  assert.equal(stale(null), false);
  assert.equal(stale(undefined), false);
  assert.equal(stale(5, 3), true);
});

test('age text', () => {
  assert.equal(ageText(null), 'Never');
  assert.equal(ageText(0), 'Today');
  assert.equal(ageText(1), '1 day ago');
  assert.equal(ageText(13), '13 days ago');
  assert.equal(ageText(14), '2 weeks ago');
  assert.equal(ageText(59), '8 weeks ago');
  assert.equal(ageText(60), '2 months ago');
});

test('sets text from relics or scanned sets, empty when none', () => {
  const sets = { 1: { name: 'Golden Troupe' }, 2: { name: 'Emblem' } };
  const relics = [1, 1, 1, 1, 2].map((set) => ({ set }));
  assert.equal(setsText({ relics }, sets), 'Golden Troupe 4');
  assert.equal(setsText({ relics: [1, 1, 2, 2, 2].map((set) => ({ set })) }, sets), 'Emblem 2 + Golden Troupe 2');
  assert.equal(setsText({ relics: [], sets: [{ id: 2, pieces: 4 }] }, sets), 'Emblem 4');
  assert.equal(setsText({ relics: [{ set: 1 }] }, sets), '');
  assert.equal(setsText(null), '');
});

test('buildsByChar resolves builds through details, skipping characters without one', () => {
  const chars = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const det = { a: { enka: 1 }, b: { enka: 2, alt: [3] } };
  const builds = { chars: { 1: { level: 90 }, 3: { level: 80 } } };
  const out = buildsByChar(chars, builds, (c) => det[c.id]);
  assert.deepEqual(out, { a: { level: 90 }, b: { level: 80 } });
  assert.deepEqual(buildsByChar(null, builds, () => null), {});
});

test('rosterRows includes sets text', () => {
  const rows = rosterRows([{ id: 'a', name: 'A' }], { x: { relics: [{ set: 1 }, { set: 1 }], scanned: 1 } }, { enkaOf: () => 'x', sets: { 1: { name: 'S' } }, now: 2 });
  assert.equal(rows[0].sets, 'S 2');
});

test('unread level and constellation become null, read values are kept', () => {
  const row = (b) => rosterRows([{ id: 'a', name: 'A' }], { x: { relics: [], ...b } }, { enkaOf: () => 'x' })[0];
  assert.equal(row({ level: 1, cons: 0, cover: { attributes: false } }).level, null);
  assert.equal(row({ level: null, cover: { attributes: false } }).level, null);
  assert.equal(row({ level: 1, cover: { attributes: true } }).level, 1);
  assert.equal(row({ level: 1 }).level, 1);
  assert.equal(row({ level: 90, cover: { attributes: false } }).level, 90);
  assert.equal(row({ cons: 0, cover: { cons: false } }).cons, null);
  assert.equal(row({ cons: 0, cover: { cons: true } }).cons, 0);
  assert.equal(row({ cons: 3, cover: { cons: false } }).cons, 3);
  assert.equal(row({ cons: 0 }).cons, 0);
});
