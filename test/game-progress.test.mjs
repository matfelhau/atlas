import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryRows, mapRows, kpis } from '../src/gameProgress.js';

const stamp = { at: 10, src: 'manual', conf: null };
const ach = { zen: { ...stamp, name: 'Zen', done: 62, total: 68 }, acts: { ...stamp, name: 'Acts', done: 44, total: 58 } };
const log = [{ day: '2026-12-04', done: 97 }, { day: '2026-12-18', done: 106 }];

test('sort by category and keep codex order including unknown and zero regions', () => {
  const rows = categoryRows({ ach });
  assert.deepEqual(rows.map(r => r.name), ['Acts', 'Zen']);
  assert.equal(rows[0].share, 76);
  assert.equal(rows[0].left, 14);
  const map = { z: { ...stamp, pct: 84, src: 'scan' }, a: { ...stamp, pct: 0 } };
  const regions = ['z', 'm', 'a'].map(id => ({ id, name: id }));
  assert.deepEqual(mapRows({ map }, regions).map(r => [r.pct, r.src]), [[84, 'scan'], [null, null], [0, 'manual']]);
});

test('KPIs distinguish missing information and compare the latest two days', () => {
  assert.deepEqual(kpis({ ach, log }, { minReward: 5 }), { done: 106, total: 126, categories: 2,
    left: 20, minPrimos: 100, newSince: { n: 9, day: '2026-12-04' }, lastAt: null });
  assert.equal(kpis({ ach }).minPrimos, null);
  assert.equal(kpis({ ach, log: log.slice(1) }).newSince, null);
  assert.equal(kpis({ ach }).newSince, null);
  assert.equal(kpis({ map: { a: { ...stamp, src: 'scan', pct: 4 } } }).lastAt, 10);
  assert.equal(kpis(null, { minReward: 5 }).minPrimos, null);
  assert.equal(kpis({ ach, log: [log[1], { day: '2026-12-19', done: 90 }] }).newSince.n, 0);
});

import { areaRows, areaKpis, nearlyDone } from '../src/gameProgress.js';

const kinds = [{ id: 'chests', label: 'Chests' }, { id: 'landmarks', label: 'Landmarks' }];
const area = (name, counts) => [name.toLowerCase().replace(/ /g, '-'), { name, counts, at: 5, src: 'manual' }];
const c = (done, total) => ({ done, total });
const areas = Object.fromEntries([
  area('Harbor', { chests: c(31, 40), landmarks: c(8, 12) }),
  area('Plaza', { chests: c(4, 4), landmarks: c(2, 2) }),
  area('Mystery', {}),
  area('Half', { chests: c(5, null), landmarks: c(1, 4) }),
  area('Tie', { chests: c(3, 4), landmarks: c(0, 5) }),
]);
const areaLog = [{ day: '2026-12-04', done: 100 }, { day: '2026-12-18', done: 120 }];

test('areaRows percent uses only known totals, Unknown sorts last, finished needs every kind', () => {
  const rows = areaRows({ areas }, kinds);
  assert.deepEqual(rows.map(r => [r.name, r.pct, r.finished]), [['Plaza', 100, true], ['Harbor', 75, false], ['Tie', 33, false], ['Half', 25, false], ['Mystery', null, false]]);
  const harbor = rows[1].cells;
  assert.deepEqual(harbor[0], { kind: 'chests', label: 'Chests', done: 31, total: 40, share: 78 });
  assert.deepEqual(rows[3].cells[0], { kind: 'chests', label: 'Chests', done: 5, total: null, share: null });
  assert.deepEqual(rows[4].cells[1], { kind: 'landmarks', label: 'Landmarks', done: null, total: null, share: null });
  assert.equal(areaRows({ areas: { x: area('X', { chests: c(4, 4) })[1] } }, kinds)[0].finished, false, 'a kind without a total is not finished');
  assert.deepEqual(areaRows(null, kinds), []);
});

test('areaRows ranks by the real ratio, not the rounded percent (149/150 ahead of 99/100)', () => {
  const k = [{ id: 'chests', label: 'Chests' }];
  const rows = areaRows({ areas: Object.fromEntries([area('Aaa', { chests: c(99, 100) }), area('Zzz', { chests: c(149, 150) })]) }, k);
  assert.deepEqual(rows.map(r => [r.name, r.pct]), [['Zzz', 99], ['Aaa', 99]]);
});

test('areaKpis sums, counts and compares the latest two days', () => {
  const one = { areas: Object.fromEntries([area('Harbor', { chests: c(31, 40), landmarks: c(8, 12) })]), areaLog };
  assert.deepEqual(areaKpis(one, kinds), { pct: 75, done: 39, total: 52, left: 13, knownDone: 39, unknownDone: 0, partial: false, areas: 1, started: 1, finished: 0, since: { n: 20, day: '2026-12-04' } });
  const k = areaKpis({ areas, areaLog: areaLog.slice(1) }, kinds);
  assert.equal(k.since, null);
  assert.equal(k.done, 54);
  assert.equal(k.started, 4);
  assert.equal(k.finished, 1);
  assert.equal(areaKpis({ areas, areaLog: [areaLog[1], { day: '2026-12-19', done: 90 }] }, kinds).since, null);
  assert.deepEqual(areaKpis({ areas, areaLog: [areaLog[0], { day: '2026-12-19', done: 100 }] }, kinds).since, { n: 0, day: '2026-12-04' });
  assert.deepEqual(areaKpis(null, kinds), { pct: null, done: null, total: 0, left: null, knownDone: 0, unknownDone: null, partial: false, areas: 0, started: 0, finished: 0, since: null });
  assert.equal(areaKpis({ areas: Object.fromEntries([area('Half', { chests: c(5, null) })]) }, kinds).pct, null);
});

test('areaKpis reports found with and without a known total separately and flags partial', () => {
  const k3 = [...kinds, { id: 'stories', label: 'Side stories' }];
  const k = areaKpis({ areas: Object.fromEntries([area('Harbor', { chests: c(2, 2), stories: c(4, null) })]) }, k3);
  assert.equal(k.pct, 100);
  assert.equal(k.left, 0);
  assert.equal(k.done, 6);
  assert.equal(k.knownDone, 2);
  assert.equal(k.unknownDone, 4);
  assert.equal(k.partial, true, 'landmarks has no numbers and side stories has no total');
  const all = areaKpis({ areas: Object.fromEntries([area('Plaza', { chests: c(2, 2), landmarks: c(1, 1) })]) }, kinds);
  assert.equal(all.partial, false);
  assert.equal(all.unknownDone, 0);
});

test('nearlyDone sorts by fewest left, then share, then name, and skips done and unknown counters', () => {
  const rows = nearlyDone({ areas }, kinds, 10);
  assert.deepEqual(rows.map(r => [r.name, r.kind, r.left]), [['Tie', 'chests', 1], ['Half', 'landmarks', 3], ['Harbor', 'landmarks', 4], ['Harbor', 'chests', 9], ['Tie', 'landmarks', 5]].sort((a, b) => a[2] - b[2]));
  assert.equal(nearlyDone({ areas }, kinds).length, 3);
  assert.equal(nearlyDone({ areas }, kinds, 1).length, 1);
  const tie = { areas: Object.fromEntries([area('Beta', { chests: c(1, 3) }), area('Alpha', { chests: c(1, 3) }), area('Gamma', { chests: c(2, 4) })]) };
  assert.deepEqual(nearlyDone(tie, kinds).map(r => r.name), ['Gamma', 'Alpha', 'Beta']);
  assert.deepEqual(nearlyDone(null, kinds), []);
});

test('nearlyDone ranks by exact ratio, not rounded share (149/150 before 99/100)', () => {
  const near = { areas: Object.fromEntries([area('Aaa', { chests: c(99, 100) }), area('Zzz', { chests: c(149, 150) })]) };
  const rows = nearlyDone(near, kinds);
  assert.deepEqual(rows.map(r => r.name), ['Zzz', 'Aaa']);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['kind', 'label', 'left', 'name', 'share', 'slug']);
});
