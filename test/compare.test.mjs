// Sammenligning av builds (src/compare.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { diffBuilds, changes, snapshotsFor, canCompare, formatValue, formatDelta, snapDate } from '../src/compare.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const raiden = demo.BUILDS[10000052];
const clone = (o) => structuredClone(o);
const by = (rows, key) => rows.find((r) => r.key === key);
const opts = { element: 'Electro', weapons: { 13509: { name: 'Engulfing Lightning' }, 11 : { name: 'The Catch' } }, sets: { 15020: { name: 'Emblem' }, 15021: { name: 'Other' } } };

test('identical builds give no changes', () => {
  const rows = diffBuilds(raiden, clone(raiden), opts);
  assert.ok(rows.length > 8);
  assert.deepEqual(changes(rows), []);
  assert.ok(rows.every((r) => r.dir === 'same' && (r.delta === 0 || r.delta === null)));
});

test('stats get a signed delta and direction', () => {
  const old = clone(raiden);
  old.stats.hp = 18120;
  old.stats.er = 281;
  const rows = diffBuilds(old, raiden, opts);
  assert.deepEqual([by(rows, 'stat:hp').delta, by(rows, 'stat:hp').dir], [1760, 'up']);
  assert.deepEqual([by(rows, 'stat:er').delta, by(rows, 'stat:er').dir], [-12.6, 'down']);
  assert.equal(by(rows, 'stat:electro').label, 'Electro DMG');
  assert.equal(by(rows, 'stat:cr').fmt, 'pct');
});

test('level, cons and talents changes', () => {
  const old = clone(raiden);
  old.level = 80; old.cons = 0; old.skills = { 1: 9, 2: 8, 3: 10 };
  const rows = diffBuilds(old, raiden, opts);
  assert.equal(by(rows, 'level').delta, 10);
  assert.equal(by(rows, 'cons').delta, 2);
  assert.equal(by(rows, 'talent:1').delta, 2);
  assert.equal(by(rows, 'talent:0').dir, 'same');
});

test('weapon swap is a neutral change with names', () => {
  const old = clone(raiden);
  old.weapon = { id: 11, refinement: 5 };
  const w = by(diffBuilds(old, raiden, opts), 'weapon');
  assert.deepEqual([w.before, w.after, w.dir, w.delta], ['The Catch R5', 'Engulfing Lightning R1', 'changed', null]);
});

test('relic set and main stat changes', () => {
  const old = clone(raiden);
  old.relics.forEach((r) => { r.set = 15021; });
  old.relics[4].main = { prop: 'FIGHT_PROP_CRITICAL_HURT', value: 62.2 };
  const rows = diffBuilds(old, raiden, opts);
  assert.deepEqual([by(rows, 'set').before, by(rows, 'set').after, by(rows, 'set').dir], ['Other 4', 'Emblem 4', 'changed']);
  assert.deepEqual([by(rows, 'main:circlet').before, by(rows, 'main:circlet').after], ['CRIT DMG', 'CRIT Rate']);
  assert.equal(by(rows, 'main:sands').dir, 'same');
});

test('crit value change', () => {
  const old = clone(raiden);
  old.relics[0].subs = [];
  const cv = by(diffBuilds(old, raiden, opts), 'cv');
  assert.equal(cv.dir, 'up');
  assert.equal(cv.delta, Math.round((cv.after - cv.before) * 10) / 10);
});

test('null or bad input gives no rows', () => {
  assert.deepEqual(diffBuilds(null, raiden), []);
  assert.deepEqual(diffBuilds(raiden, undefined), []);
  assert.deepEqual(diffBuilds('x', 5), []);
  assert.deepEqual(diffBuilds(null, null), []);
});

test('missing fields never throw and are marked changed', () => {
  const scan = { level: 90, cons: 1, stats: { hp: 38041 }, talents: [3, 7, 6] };
  const rows = diffBuilds(scan, raiden, opts);
  assert.equal(by(rows, 'stat:hp').dir, 'down');
  assert.equal(by(rows, 'stat:atk').dir, 'changed');
  assert.equal(by(rows, 'stat:atk').delta, null);
  assert.equal(by(rows, 'weapon').before, null);
  assert.equal(by(rows, 'cv').dir, 'changed');
  assert.deepEqual(diffBuilds({}, {}), []);
});

test('snapshots are merged over ids and sorted newest first', () => {
  const h = { 1: [{ at: 10, build: {} }, { at: 30, build: {} }], 2: [{ at: 20, build: {} }, { at: 'x', build: {} }, null] };
  assert.deepEqual(snapshotsFor(h, [1, 2]).map((s) => s.at), [30, 20, 10]);
  assert.deepEqual(snapshotsFor(undefined, [1]), []);
  assert.deepEqual(snapshotsFor(h, undefined), []);
});

test('tab shows only with two snapshots or another built character', () => {
  assert.equal(canCompare([1], 0), false);
  assert.equal(canCompare([], 0), false);
  assert.equal(canCompare([1, 2], 0), true);
  assert.equal(canCompare([1], 2), true);
  assert.equal(canCompare(null, null), false);
});

test('formatting', () => {
  assert.equal(formatValue(19880, 'flat'), '19,880');
  assert.equal(formatValue(64.3, 'pct'), '64.3%');
  assert.equal(formatValue(2, 'cons'), 'C2');
  assert.equal(formatValue(null, 'pct'), '–');
  assert.equal(formatDelta(-12.6, 'pct'), '12.6%');
  assert.equal(formatDelta(-2, 'cons'), '2');
  assert.equal(formatDelta(null, 'pct'), '');
  assert.match(snapDate(Date.UTC(2026, 10, 3, 12)), /Nov 2026/);
});
