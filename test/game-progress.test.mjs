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
