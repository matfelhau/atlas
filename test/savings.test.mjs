import { test } from 'node:test';
import assert from 'node:assert/strict';
import { incomeUntil, needFor, allocate, nextPatch, weekly, summary, daysBetween } from '../src/savings.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const MODEL = { income: [
  { id: 'daily', name: 'Daily', amount: 60, unit: 'currency', per: 'day' },
  { id: 'welkin', name: 'Welkin', amount: 90, unit: 'currency', per: 'day', toggle: 'welkin' },
  { id: 'abyss', name: 'Abyss', amount: 600, unit: 'currency', per: 'month', on: [1, 16] },
  { id: 'shop', name: 'Shop', amount: 5, unit: 'pull', per: 'month', on: [1] },
] };
const BANNER = { id: 'character', hard: 90, soft: 74, guarantee: true };

test('income across a month boundary counts days and monthly credits after from, up to and including to', () => {
  const r = incomeUntil(MODEL, {}, at(2026, 12, 28), at(2027, 1, 3));
  assert.equal(r.days, 6);
  const by = Object.fromEntries(r.lines.map((l) => [l.id, l.amount]));
  assert.equal(by.daily, 360);
  assert.equal(by.abyss, 600); // bare 1. januar
  assert.equal(by.shop, 5);
  assert.equal(by.welkin, undefined);
  assert.equal(r.currency, 960);
  assert.equal(r.pulls, 6 + 5);
});

test('income: credit day equal to from is not counted, to is; welkin and extra toggles', () => {
  const r = incomeUntil(MODEL, { welkin: true, extra: 10 }, at(2026, 12, 16), at(2026, 12, 17));
  const by = Object.fromEntries(r.lines.map((l) => [l.id, l.amount]));
  assert.equal(by.abyss, 0);
  assert.equal(by.welkin, 90);
  assert.equal(by.extra, 10);
  assert.equal(incomeUntil(MODEL, {}, at(2026, 12, 15), at(2026, 12, 16)).lines.find((l) => l.id === 'abyss').amount, 600);
});

test('income: DST week and to before from give sane values', () => {
  assert.equal(daysBetween(at(2026, 3, 25, 23), at(2026, 3, 30, 1)), 5);
  const r = incomeUntil(MODEL, {}, at(2026, 12, 20), at(2026, 12, 10));
  assert.equal(r.days, 0);
  assert.equal(r.pulls, 0);
  assert.equal(incomeUntil(null, null, 1, 2).pulls, 0);
});

test('needFor: guarantee and pity math', () => {
  assert.deepEqual(needFor(BANNER, 0, false), { best: 74, worst: 180 });
  assert.deepEqual(needFor(BANNER, 34, true), { best: 40, worst: 56 });
  assert.deepEqual(needFor(BANNER, 34, false), { best: 40, worst: 146 });
  assert.deepEqual(needFor(BANNER, 80, false), { best: 1, worst: 100 });
  assert.deepEqual(needFor(BANNER, NaN, false), { best: 74, worst: 180 });
  assert.deepEqual(needFor({ hard: 80, soft: 65 }, 10, true), { best: 55, worst: 70 }); // uten garantiregel
});

test('allocate: cumulative targets, first gets pity, the rest start fresh', () => {
  const t = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const r = allocate(t, BANNER, { pity: 34, guaranteed: true }, 142, 187);
  assert.deepEqual(r.map((x) => x.worstCum), [56, 236, 416]);
  assert.deepEqual(r.map((x) => x.bestCum), [40, 114, 188]);
  assert.deepEqual(r.map((x) => x.now), ['covered', 'maybe', 'short']);
  assert.deepEqual(r.map((x) => x.patch), ['covered', 'maybe', 'short']);
  assert.deepEqual(r.map((x) => x.short), [0, 49, 229]);
});

test('allocate: empty wishlist and no patch', () => {
  assert.deepEqual(allocate([], BANNER, {}, 10, null), []);
  assert.deepEqual(allocate(undefined, BANNER, {}, 10), []);
  const [x] = allocate([{ id: 'a', name: 'A' }], BANNER, {}, 100, null);
  assert.equal(x.patch, null);
  assert.equal(x.now, 'maybe');
  assert.equal(x.short, 80);
});

test('nextPatch: known, expected by cycle, and none', () => {
  const g = { id: 'x', patches: { cycle: 42, known: [['1.0', '2026-12-01'], ['1.1', '2027-01-12']] } };
  assert.deepEqual(nextPatch(g, at(2026, 12, 5)), { version: '1.1', day: at(2027, 1, 12, 0), expected: false });
  const e = nextPatch(g, at(2027, 1, 12));
  assert.equal(e.expected, true);
  assert.equal(e.day, at(2027, 2, 23, 0));
  assert.equal(nextPatch({ id: 'y' }, 0), null);
  assert.equal(nextPatch({ id: 'y', patches: { known: [['1', '2026-01-01']] } }, at(2026, 6, 1)), null);
});

test('weekly: starts today and ends on the goal day', () => {
  const w = weekly(MODEL, {}, 100, at(2026, 12, 20), at(2026, 12, 31));
  assert.equal(w[0].pulls, 100);
  assert.equal(w.length, 3);
  assert.equal(w[2].day, at(2026, 12, 31, 0));
  assert.deepEqual(weekly(MODEL, {}, 100, 5, 5), []);
});

test('summary: wallet, pity, patch projection; empty state; game without patches', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const now = at(2026, 12, 28);
  const s = summary(game, { wallet: { currency: 1600, items: 2 }, pity: { character: 34 }, guaranteed: { character: true } }, {}, ['a'], { a: 'Aya' }, now);
  assert.equal(s.have, 12);
  assert.equal(s.pity, 34);
  assert.equal(s.guaranteed, true);
  assert.equal(s.daysLeft, 6);
  assert.equal(s.byPatch, 12 + 11);
  assert.equal(s.targets[0].name, 'Aya');
  const e = summary(game, undefined, undefined, undefined, undefined, now);
  assert.equal(e.have, null);
  assert.deepEqual(e.targets, []);
  const n = summary({ ...game, patches: undefined }, {}, {}, ['a'], {}, now);
  assert.equal(n.patch, null);
  assert.equal(n.income, null);
  assert.equal(n.byPatch, null);
  assert.deepEqual(n.series, []);
  assert.equal(n.targets[0].name, 'a');
});

test('summary without a wallet is unknown, not 0, but income is still estimated', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const s = summary(game, undefined, {}, ['a', 'b'], { a: 'Aya' }, at(2026, 12, 28));
  assert.equal(s.have, null);
  assert.equal(s.byPatch, null);
  assert.deepEqual(s.series, []);
  assert.ok(s.income.pulls > 0);
  for (const t of s.targets) { assert.equal(t.now, 'unknown'); assert.equal(t.patch, 'unknown'); assert.equal(t.short, null); }
  const k = summary(game, { wallet: { currency: 0, items: 0 } }, {}, ['a'], {}, at(2026, 12, 28));
  assert.equal(k.have, 0);
  assert.equal(k.targets[0].now, 'short');
  assert.equal(k.series.length > 0, true);
});

test('incomeUntil skips lines whose id is an event id and lists them in skipped', () => {
  const plain = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3));
  assert.deepEqual(plain.skipped, []);
  const same = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3), 160, new Set());
  assert.equal(same.pulls, plain.pulls);
  const r = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3), 160, new Set(['daily', 'extra']));
  assert.deepEqual(r.skipped, ['daily', 'extra']);
  assert.equal(r.lines.some((l) => l.id === 'daily' || l.id === 'extra'), false);
  assert.ok(r.currency < plain.currency);
});

test('summary passes event ids on, so a reward is not counted twice', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const w = { wallet: { currency: 160 } };
  const a = summary(game, w, {}, [], {}, at(2026, 12, 28));
  const b = summary(game, w, {}, [], {}, at(2026, 12, 28), 160, [{ id: 'daily' }]);
  assert.ok(b.income.pulls < a.income.pulls);
  assert.deepEqual(b.income.skipped, ['daily']);
});
