// Tests for the shared Banner plan model (#186, also used by #188 and #173): synthetic curves plus the real configs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pairOf, pityKnown, pathWorst, lossStreak, carryRows, trackState, worstCase, coverage, hitSeries, bothWithin, strategies, targetName, pairPlan } from '../src/pullPlan.js';
import { chanceWithin } from '../src/odds.js';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const hsr = games.find((g) => g.id === 'hsr');
const zzz = { ...games.find((g) => g.id === 'zzz') };
zzz.pulls = { ...zzz.pulls, pair: { first: 'character', second: 'weapon' } }; // what #188 adds
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

// A small made-up curve: hard pity 5, soft from pull 3.
const cfg = { base: 0.1, softStart: 3, step: 0.3, hard: 5, featured: 0.5, guaranteeAfterLoss: true };
const cfg2 = { base: 0.2, softStart: 2, step: 0.2, hard: 4, featured: 0.75, guaranteeAfterLoss: true };
const synth = { id: 's', pulls: { rate: 100, pair: { first: 'a', second: 'b' }, banners: [
  { id: 'a', name: 'Alpha banner', hard: 5, soft: 3, guarantee: true },
  { id: 'b', name: 'Beta Engine banner', hard: 4, soft: 2, guarantee: true },
  { id: 'c', name: 'Third banner', hard: 4, soft: 2, guarantee: true, item: 'Test ticket' },
] } };
const rates = { a: cfg, b: cfg2 };
const known = { guaranteed: { a: true, b: true }, pity: { a: 1, b: 1 }, wallet: { items: 10 } };

test('pairOf: valid pair, missing pair, unknown ids, same id', () => {
  assert.deepEqual([pairOf(synth).first.id, pairOf(synth).second.id], ['a', 'b']);
  assert.equal(pairOf({ pulls: { banners: synth.pulls.banners } }), null);
  assert.equal(pairOf({ pulls: { ...synth.pulls, pair: { first: 'a', second: 'zz' } } }), null);
  assert.equal(pairOf({ pulls: { ...synth.pulls, pair: { first: 'a', second: 'a' } } }), null);
  assert.equal(pairOf(null), null);
  assert.equal(pairOf(hsr).first.name, 'Character banner');
});

test('pityKnown: stored number, logged pull with no number, neither', () => {
  assert.equal(pityKnown({ pity: { a: 12 } }, 'a'), true);
  assert.equal(pityKnown({ log: [{ banner: 'a' }] }, 'a'), true);
  assert.equal(pityKnown({ log: [{ banner: 'b' }], pity: { b: 3 } }, 'a'), false);
  assert.equal(pityKnown({}, 'a'), false);
  assert.equal(pityKnown(undefined, 'a'), false);
});

test('trackState: names, unknown pity is 0, guarantee known from flag or log, clamped pity', () => {
  const t = trackState(synth, { pity: { a: 2 }, guaranteed: { a: true } }, 'a', rates);
  assert.deepEqual([t.track, t.name, t.short, t.hard, t.soft, t.pity, t.pityKnown, t.guaranteed, t.cfg], ['a', 'Alpha banner', 'Alpha', 5, 3, 2, true, true, cfg]);
  const u = trackState(synth, {}, 'b', rates);
  assert.deepEqual([u.pity, u.pityKnown, u.guaranteed, u.short], [0, false, null, 'Beta Engine']);
  assert.equal(trackState(synth, { log: [{ banner: 'a' }] }, 'a', rates).guaranteed, false, 'a logged pull makes the guarantee known');
  assert.equal(trackState(synth, { guaranteed: {} , pity: {} }, 'a', rates).guaranteed, null);
  assert.equal(trackState(synth, { pity: { a: 99 } }, 'a').pity, 4, 'clamped to hard - 1');
  assert.equal(trackState(synth, {}, 'a').cfg, null);
  assert.equal(trackState(synth, {}, 'a').guaranteed, null, 'no curve: still unknown without a flag or log');
  assert.equal(trackState(synth, { guaranteed: { a: true } }, 'a').guaranteed, true);
  assert.equal(trackState(synth, {}, 'nope'), null);
  assert.equal(trackState(synth, {}, 'c').item, 'Test ticket');
  const noRule = { pulls: { banners: [{ id: 'x', name: 'X', hard: 10, soft: 5 }] } };
  assert.deepEqual([trackState(noRule, {}, 'x').guaranteed, trackState(noRule, {}, 'x').hasGuarantee], [false, false]);
});

test('worstCase: guaranteed, not guaranteed, unknown, no guarantee rule, clamped pity, path banner', () => {
  const t = (over) => ({ hard: 90, soft: 74, hasGuarantee: true, pity: 41, guaranteed: false, path: null, ...over });
  assert.deepEqual(worstCase(t()), { low: 139, high: 139 });
  assert.deepEqual(worstCase(t({ guaranteed: true })), { low: 49, high: 49 });
  assert.deepEqual(worstCase(t({ guaranteed: null })), { low: 49, high: 139 });
  assert.deepEqual(worstCase(t({ hasGuarantee: false, guaranteed: false })), { low: 49, high: 49 });
  assert.deepEqual(worstCase(t({ pity: 500, guaranteed: true })), { low: 1, high: 1 });
  assert.equal(worstCase(t({ path: { max: null } })), null);
  assert.deepEqual(worstCase(t({ path: { max: 2 }, hard: 80, pity: 44, points: 1 })), { low: 116, high: 116 });
  assert.equal(worstCase(null), null);
});

test('coverage: covered, short, depends, no budget, no worst case', () => {
  assert.deepEqual(coverage(150, { low: 139, high: 139 }), { status: 'covered', short: null });
  assert.deepEqual(coverage(139, { low: 139, high: 139 }), { status: 'covered', short: null });
  assert.deepEqual(coverage(150, { low: 196, high: 196 }), { status: 'short', short: { low: 46, high: 46 } });
  assert.deepEqual(coverage(112, { low: 49, high: 139 }), { status: 'depends', short: { low: 0, high: 27 } });
  assert.deepEqual(coverage(10, { low: 49, high: 139 }), { status: 'short', short: { low: 39, high: 129 } });
  assert.deepEqual(coverage(0, { low: 1, high: 1 }), { status: 'short', short: { low: 1, high: 1 } });
  assert.deepEqual(coverage(null, { low: 1, high: 1 }), { status: 'unknown', short: null });
  assert.deepEqual(coverage(10, null), { status: 'unknown', short: null });
});

test('hitSeries sums to chanceWithin, starts at 0, and is never negative', () => {
  for (const [pity, g] of [[0, false], [3, true], [4, false]]) {
    const h = hitSeries(12, pity, g, cfg);
    assert.equal(h[0], 0);
    assert.equal(h.length, 13);
    assert.ok(h.every((x) => x >= 0));
    near(h.reduce((a, b) => a + b, 0), chanceWithin(12, pity, g, cfg));
  }
  assert.deepEqual(hitSeries(0, 0, false, cfg), [0]);
});

test('bothWithin is symmetric, 0 with no pulls, 1 at hard pity with guarantees', () => {
  const a = { pity: 1, guaranteed: false, cfg };
  const b = { pity: 0, guaranteed: true, cfg: cfg2 };
  for (const n of [1, 3, 6, 9, 14]) near(bothWithin(n, a, b), bothWithin(n, b, a));
  assert.equal(bothWithin(0, a, b), 0);
  assert.equal(bothWithin(-3, a, b), 0);
  assert.equal(bothWithin(NaN, a, b), 0);
  near(bothWithin(2, { pity: 4, guaranteed: true, cfg }, { pity: 3, guaranteed: true, cfg: cfg2 }), 1);
  assert.ok(bothWithin(1, { pity: 4, guaranteed: true, cfg }, { pity: 3, guaranteed: true, cfg: cfg2 }) < 1e-12, 'one pull cannot give both');
  // never more than either single chance
  const n = 8;
  assert.ok(bothWithin(n, a, b) <= chanceWithin(n, a.pity, a.guaranteed, cfg) + 1e-12);
  assert.ok(bothWithin(n, a, b) <= chanceWithin(n, b.pity, b.guaranteed, cfg2) + 1e-12);
});

test('strategies: order, keys, odd even split, first.second === first.both, even both is the product', () => {
  const a = { pity: 1, guaranteed: false, cfg };
  const b = { pity: 2, guaranteed: true, cfg: cfg2 };
  const rows = strategies(7, a, b);
  assert.deepEqual(rows.map((r) => r.key), ['first', 'even', 'second']);
  assert.deepEqual(rows[1].pulls, [4, 3]);
  assert.deepEqual(rows[0].pulls, [7, 0]);
  assert.deepEqual(rows[2].pulls, [0, 7]);
  assert.equal(rows[0].second, rows[0].both);
  assert.equal(rows[2].first, rows[2].both);
  assert.equal(rows[0].both, rows[2].both);
  near(rows[1].both, chanceWithin(4, 1, false, cfg) * chanceWithin(3, 2, true, cfg2));
  near(rows[0].first, chanceWithin(7, 1, false, cfg));
  near(rows[2].second, chanceWithin(7, 2, true, cfg2));
  assert.deepEqual(strategies(6, a, b)[1].pulls, [3, 3]);
  const zero = strategies(0, a, b);
  assert.ok(zero.every((r) => r.first === 0 && r.second === 0 && r.both === 0));
  assert.deepEqual(strategies(null, a, b)[1].pulls, [0, 0]);
});

test('targetName: wishlist name, your target, your target light cone, your target W-Engine', () => {
  const first = { name: 'Character banner', short: 'Character' };
  assert.equal(targetName(first, 'Furina'), 'Furina');
  assert.equal(targetName(first), 'your target');
  assert.equal(targetName({ name: 'Light cone banner' }, null, true), 'your target light cone');
  assert.equal(targetName({ name: 'W-Engine banner' }, null, true), 'your target W-Engine');
  assert.equal(targetName({ name: 'Weapon banner' }, 'Mistsplitter', true), 'Mistsplitter');
});

test('pairPlan: no pair gives null, a pair banner with its own item is rejected', () => {
  assert.equal(pairPlan({ pulls: { banners: synth.pulls.banners } }, known), null);
  assert.equal(pairPlan(synth, known, { rates }) !== null, true);
  assert.equal(pairPlan({ pulls: { ...synth.pulls, pair: { first: 'a', second: 'c' } } }, known), null);
  assert.equal(pairPlan({ pulls: { ...synth.pulls, pair: { first: 'c', second: 'b' } } }, known), null);
});

test('pairPlan: no wallet gives budget null and chances null, never 0', () => {
  const p = pairPlan(synth, { pity: { a: 1 }, guaranteed: { a: true, b: true } }, { rates });
  assert.equal(p.have, null);
  assert.equal(p.budget, null);
  assert.equal(p.chances, null);
  assert.equal(p.left, null);
  assert.equal(p.alone.status, 'unknown');
  assert.equal(p.both.status, 'unknown');
  assert.deepEqual(p.alone.worst, { low: 4, high: 4 }, 'worst cases are still known');
});

test('pairPlan: no curve gives chances null with worst cases intact', () => {
  const p = pairPlan(synth, known, { rates: null });
  assert.equal(p.chances, null);
  assert.equal(p.budget, 10);
  assert.ok(p.alone.worst && p.both.worst);
  assert.equal(pairPlan(synth, known, { rates: { a: cfg } }).chances, null, 'one curve is not enough');
  assert.equal(pairPlan(synth, known, { rates: { b: cfg2 } }).chances, null);
});

const withPath = (max) => ({ pulls: { ...synth.pulls, banners: synth.pulls.banners.map((b) => (b.id === 'b' ? { ...b, path: { name: 'Route', points: 'Marks', max } } : b)) } });

test('pairPlan: a path banner has the first chance only, and adds the path worst case', () => {
  const p = pairPlan(withPath(2), { ...known, path: { b: { points: 1, name: 'Test item' } } }, { rates: { a: cfg } });
  assert.equal(p.chances.rows, undefined);
  near(p.chances.alone.low, chanceWithin(10, 1, true, cfg));
  assert.deepEqual(p.second.points, 1);
  assert.equal(p.second.target, 'Test item');
  assert.deepEqual(p.both.worst, { low: 11, high: 11 });
  assert.equal(pairPlan(withPath(2), known, { rates }).second.target, 'your chosen Beta Engine');
  assert.equal(pairPlan(withPath(2), { ...known, path: { b: { points: 3 } } }, { rates }).second.points, null, 'points above max are unknown');
});

test('pairPlan: path.max unknown leaves both unknown and the first banner intact; reserve applies', () => {
  const p = pairPlan(withPath(null), known, { rates });
  assert.equal(p.both.worst, null);
  assert.equal(p.both.status, 'unknown');
  assert.equal(p.alone.status, 'covered');
  assert.ok(p.chances.alone);
  assert.equal(pairPlan(withPath(null), { wallet: { items: 24 } }, { rates, reserve: 10 }).budget, 14);
});

test('pathWorst: known points, points at max, unknown points, no max', () => {
  const b = { hard: 80, path: { max: 2 } };
  assert.deepEqual(pathWorst(b, 44, 1), { low: 116, high: 116 });
  assert.deepEqual(pathWorst(b, 44, 2), { low: 36, high: 36 });
  for (const unknown of [null, undefined, -1, 3, 1.5]) {
    const w = pathWorst(b, 44, unknown);
    assert.deepEqual(w, { low: 36, high: 196 });
    assert.ok(w.low < w.high);
  }
  assert.deepEqual(pathWorst(b, 500, 2), { low: 1, high: 1 }, 'pity is clamped');
  assert.equal(pathWorst({ hard: 80, path: { max: null } }, 0, 0), null);
  assert.equal(pathWorst({ hard: 80 }, 0, 0), null);
});

test('lossStreak: newest first, back to the last win, entries without a result skipped', () => {
  const e = (won5050, date = '2026-01-01', banner = 'a') => ({ banner, won5050, date });
  assert.equal(lossStreak([e(true), e(false), e(false)], 'a'), 2);
  assert.equal(lossStreak([e(false), e(true)], 'a'), 0);
  assert.equal(lossStreak([e(true), e(false), e(null), e(false)], 'a'), 2);
  assert.equal(lossStreak([e(false), e(false, '2026-01-02', 'b')], 'a'), 1);
  assert.equal(lossStreak([e(false, '2026-02-01'), e(true, '2026-01-01')], 'a'), 1, 'by date, not by the order added');
  assert.equal(lossStreak([e(null)], 'a'), null, 'no result is not a 0');
  assert.equal(lossStreak([e(true, '2026-01-01', 'b')], 'a'), null);
  assert.equal(lossStreak([], 'a'), null);
  assert.equal(lossStreak(undefined, 'a'), null);
});

test('carryRows: true, false, null, a path banner without carry, a banner without either', () => {
  const rows = carryRows({ pulls: { banners: [
    { id: 'a', name: 'Alpha banner', guarantee: true, carry: { pity: true, guarantee: false, path: null } },
    { id: 'b', name: 'Beta banner', path: { points: 'Marks' } },
    { id: 'c', name: 'Third banner', guarantee: true },
  ] } });
  assert.deepEqual(rows.map((r) => [r.banner, r.what, r.label, r.carries]), [
    ['a', 'pity', 'Alpha banner pity', true], ['a', 'guarantee', 'Alpha banner guarantee', false],
    ['b', 'pity', 'Beta banner pity', null], ['b', 'path', 'Marks', null],
  ]);
  assert.deepEqual(carryRows(hsr), []);
  assert.deepEqual(carryRows(null), []);
});

test('pairPlan: the Star Rail numbers of the spec (150 pulls, pity 41 and 23)', () => {
  const v = { wallet: { currency: 24000, items: 0 }, pity: { character: 41, weapon: 23 }, guaranteed: { weapon: true }, log: [{ banner: 'character', won5050: true }] };
  const p = pairPlan(hsr, v);
  assert.equal(p.budget, 150);
  assert.deepEqual(p.alone.worst, { low: 139, high: 139 });
  assert.equal(p.alone.status, 'covered');
  assert.deepEqual(p.left, { low: 11, high: 11 });
  assert.deepEqual(p.both.worst, { low: 196, high: 196 });
  assert.deepEqual([p.both.status, p.both.short], ['short', { low: 46, high: 46 }]);
  assert.deepEqual(p.pityAssumed, []);
  assert.equal(p.chances, null, 'no rates passed');
});

test('pairPlan: unknown guarantee gives low < high on every number that depends on it', () => {
  const v = { wallet: { currency: 24000, items: 0 }, pity: { character: 41, weapon: 23 }, guaranteed: { weapon: true } };
  const p = pairPlan(hsr, v);
  assert.deepEqual(p.alone.worst, { low: 49, high: 139 });
  assert.deepEqual(p.left, { low: 11, high: 101 });
  assert.deepEqual(p.both.worst, { low: 106, high: 196 });
  const q = pairPlan(hsr, { ...v, wallet: { currency: 17920, items: 0 } });
  assert.equal(q.budget, 112);
  assert.deepEqual([q.alone.status, q.alone.short], ['depends', { low: 0, high: 27 }]);
});

test('pairPlan: ZZZ config with a pair (#188): 96 pulls, agent 58 guaranteed, W-Engine 31 unknown', () => {
  const v = { wallet: { currency: 15360, items: 0 }, pity: { character: 58, weapon: 31 }, guaranteed: { character: true } };
  const p = pairPlan(zzz, v);
  assert.equal(p.budget, 96);
  assert.deepEqual(p.alone.worst, { low: 32, high: 32 });
  assert.deepEqual(p.left, { low: 64, high: 64 });
  assert.deepEqual(p.both.worst, { low: 81, high: 161 });
  assert.equal(p.both.status, 'depends');
  assert.equal(p.both.short.high, 65);
  assert.equal(p.chances, null, 'no ZZZ curve yet');
  assert.equal(p.first.short, 'Agent');
  assert.equal(p.second.target, 'your target W-Engine');
});

test('pairPlan: a banner with item never changes the plan', () => {
  const base = pairPlan(synth, known, { rates });
  const other = pairPlan(synth, { ...known, pity: { ...known.pity, c: 3 }, guaranteed: { ...known.guaranteed, c: true } }, { rates });
  assert.deepEqual(other, base);
  assert.equal(other.have, 10);
  assert.equal(trackState(synth, { pity: { c: 3 } }, 'c').item, 'Test ticket');
});

test('pairPlan: a reserve lowers the budget, not the pulls you have; never below 0', () => {
  const p = pairPlan(synth, known, { rates, reserve: 4 });
  assert.deepEqual([p.have, p.budget, p.reserve], [10, 6, 4]);
  const over = pairPlan(synth, known, { rates, reserve: 40 });
  assert.deepEqual([over.have, over.budget, over.reserve], [10, 0, 40]);
  assert.equal(over.alone.status, 'short');
  assert.equal(pairPlan(synth, known, { rates }).reserve, 0);
  assert.equal(pairPlan(synth, { pity: {} }, { rates, reserve: 5 }).budget, null);
  const z = pairPlan(synth, known, { rates, reserve: 10 });
  assert.equal(z.budget, 0);
  assert.ok(z.chances.rows.every((r) => r.both.high === 0), 'no pulls, no chance');
});

test('pairPlan: pityAssumed names the banner whose pity is unknown, and counts it as 0', () => {
  const p = pairPlan(synth, { wallet: { items: 5 }, pity: { a: 2 }, guaranteed: { a: true, b: false } }, { rates });
  assert.deepEqual(p.pityAssumed, ['Beta Engine banner']);
  assert.equal(p.second.pity, 0);
  assert.deepEqual(pairPlan(synth, { wallet: { items: 5 } }, { rates }).pityAssumed, ['Alpha banner', 'Beta Engine banner']);
});

test('pairPlan: chances match the single-banner maths, ranges appear only with an unknown guarantee', () => {
  const p = pairPlan(synth, known, { rates });
  near(p.chances.alone.low, chanceWithin(10, 1, true, cfg));
  assert.equal(p.chances.alone.low, p.chances.alone.high);
  assert.deepEqual(p.chances.rows.map((r) => r.key), ['first', 'even', 'second']);
  const [r1, r2, r3] = p.chances.rows;
  assert.deepEqual(r1.second, r1.both);
  assert.deepEqual(r3.first, r3.both);
  assert.deepEqual(r1.both, r3.both);
  near(r2.both.low, chanceWithin(5, 1, true, cfg) * chanceWithin(5, 1, true, cfg2));
  const u = pairPlan(synth, { wallet: { items: 6 }, pity: { a: 1, b: 1 } }, { rates });
  for (const r of u.chances.rows) for (const k of ['first', 'second', 'both']) assert.ok(r[k].low <= r[k].high);
  assert.ok(u.chances.alone.low < u.chances.alone.high);
  assert.deepEqual(u.chances.rows[0].second, u.chances.rows[0].both);
  near(u.chances.alone.low, chanceWithin(6, 1, false, cfg));
  near(u.chances.alone.high, chanceWithin(6, 1, true, cfg));
  // only the second banner unknown: the first banner column is a single number
  const onlyB = pairPlan(synth, { wallet: { items: 6 }, pity: { a: 1, b: 1 }, guaranteed: { a: true } }, { rates });
  assert.equal(onlyB.chances.alone.low, onlyB.chances.alone.high);
  assert.equal(onlyB.chances.rows[2].second.low < onlyB.chances.rows[2].second.high, true);
});

test('pairPlan: target names use the wishlist for the first banner only', () => {
  const p = pairPlan(synth, known, { rates, wishName: 'Furina' });
  assert.equal(p.first.target, 'Furina');
  assert.equal(p.second.target, 'your target Beta Engine');
  assert.equal(pairPlan(synth, known, { rates }).first.target, 'your target');
});
