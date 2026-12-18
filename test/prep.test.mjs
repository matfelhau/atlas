import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepSummary, farmStrip } from '../src/prep.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const GAME = {
  id: 'g', pulls: { rate: 160, item: 'Wish', currency: 'Gems', banners: [{ id: 'c', name: 'Char', hard: 90, soft: 74, guarantee: true }] },
  savings: { income: [{ id: 'daily', name: 'Daily', amount: 60, unit: 'currency', per: 'day' }] },
  patches: { cycle: 42, known: [['7.4', '2027-01-27']] },
};
// Boktype som bare åpner mandag og torsdag; nivåoppgaver kan alltid gjøres.
const MOD = {
  characters: [{ id: 'a', name: 'Alice' }],
  find: (id) => ({ id, name: id === 'a' ? 'Alice' : id }),
  plan: { unit: 'resin', source: 'domain', openAllDay: 0, notCounted: 'mora and weapon materials', perDay: 160, weekdays: [], stepCost: (i) => ({ resin: i.cost, days: i.days || null }) },
};
const item = (id, cost, days) => ({ id, char: 'a', kind: 'level', from: 1, to: 2, cost, days });
// valid() krever ekte plan-felt; stepCost her leser cost/days fra oppgaven.
const state = (o = {}) => ({ game: GAME, pulls: { wallet: { currency: 16000 } }, wishlist: ['a'], plan: [item('p1', 320)], ...o });

test('no patch date gives an empty summary', () => {
  assert.deepEqual(prepSummary({ ...state(), game: { ...GAME, patches: undefined } }, MOD, at(2026, 12, 20)), { patch: null });
  assert.deepEqual(prepSummary(null, MOD, 1), { patch: null });
});

test('empty plan and empty wishlist are flagged, not invented', () => {
  const p = prepSummary(state({ plan: [], wishlist: [] }), MOD, at(2026, 12, 20));
  assert.equal(p.resin.need, 0);
  assert.equal(p.resin.enough, true);
  assert.deepEqual(p.farm, []);
  assert.deepEqual(p.pulls.targets, []);
  const ids = p.checklist.map((c) => c.id);
  assert.ok(ids.includes('wishlist') && ids.includes('plan') && ids.includes('other'));
});

test('patch tomorrow: one day of resin, one strip day', () => {
  const p = prepSummary(state({ plan: [item('p1', 100)] }), MOD, at(2027, 1, 26));
  assert.equal(p.daysLeft, 1);
  assert.equal(p.resin.available, 160);
  assert.equal(p.resin.enough, true);
  assert.equal(p.strip.length, 1);
  const q = prepSummary(state({ plan: [item('p1', 200)] }), MOD, at(2027, 1, 26));
  assert.equal(q.resin.short, 40);
  assert.ok(q.checklist.some((c) => c.id === 'resin'));
});

test('on patch day the next patch is a later one', () => {
  const p = prepSummary(state(), MOD, at(2027, 1, 27));
  assert.notEqual(p.patch, null); // neste patch etter i dag er en senere en (ingen kjent) -> estimert syklus
  assert.ok(p.daysLeft > 0);
});

test('day strip across a week: Monday/Thursday domain plus Sunday', () => {
  // 2027-01-24 er søndag; patch 27. januar gir 24 (søn), 25 (man), 26 (tir).
  const items = [item('b', 60, [1, 4])];
  const strip = farmStrip(items, [{ resin: 60, days: [1, 4] }], at(2027, 1, 24, 22), at(2027, 1, 27), 0);
  assert.deepEqual(strip.map((d) => d.weekday), [0, 1, 2]);
  assert.deepEqual(strip.map((d) => d.any), [true, true, false]);
  // Hele uken fra mandag: man, tor og søn åpne.
  const week = farmStrip(items, [{ resin: 60, days: [1, 4] }], at(2027, 1, 18), at(2027, 1, 25), 0);
  assert.deepEqual(week.filter((d) => d.any).map((d) => d.weekday), [1, 4, 0]);
});

test('items without weekdays or resin never light the strip; a closed domain is flagged', () => {
  assert.deepEqual(farmStrip([item('x', 40)], [{ resin: 40, days: null }], at(2027, 1, 20), at(2027, 1, 23)).map((d) => d.any), [false, false, false]);
  // 25. og 26. januar er mandag og tirsdag; domene kun onsdag/fredag (3/5): aldri åpent.
  const p = prepSummary(state({ plan: [item('c', 60, [3, 5])] }), MOD, at(2027, 1, 25));
  assert.equal(p.farm[0].openDays, 0);
  assert.ok(p.checklist.some((c) => c.id === 'days-c'));
});

test('enough vs short pulls', () => {
  const enough = prepSummary(state({ pulls: { wallet: { currency: 160 * 200 } } }), MOD, at(2026, 12, 20));
  assert.equal(enough.pulls.short, 0);
  assert.ok(!enough.checklist.some((c) => c.id === 'pulls'));
  const poor = prepSummary(state({ pulls: { wallet: { currency: 0 } } }), MOD, at(2026, 12, 20));
  assert.ok(poor.pulls.short > 0);
  assert.ok(poor.checklist.some((c) => c.id === 'pulls'));
});

test('module without plan config gives no resin or strip', () => {
  const p = prepSummary(state(), { ...MOD, plan: undefined }, at(2026, 12, 20));
  assert.equal(p.resin.need, 0);
  assert.deepEqual(p.strip, []);
});

test('a game without Genshin terms gets neither resin, domain nor Sunday rules', () => {
  const other = { ...MOD, plan: { unit: 'stamina', perDay: 100, weekdays: [], stepCost: (i) => ({ resin: i.cost, days: i.days || null }) } };
  const p = prepSummary(state({ plan: [item('c', 60, [3, 5]), item('big', 5000)] }), other, at(2027, 1, 25));
  const text = p.checklist.map((c) => c.text).join(' ');
  assert.ok(!/resin|domain|mora|weapon|artifact/i.test(text));
  assert.ok(p.checklist.some((c) => c.id === 'resin' && /stamina short/.test(c.text)));
  assert.ok(!p.checklist.some((c) => c.id === 'other'));
  const empty = prepSummary(state({ plan: [] }), other, at(2027, 1, 25));
  assert.ok(!/resin|domain/i.test(empty.checklist.map((c) => c.text).join(' ')));
});

test('the all-open weekday comes from the module, not from Sunday', () => {
  const items = [item('c', 60, [3])];
  const costs = [{ resin: 60, days: [3] }];
  const from = at(2027, 1, 24), to = at(2027, 1, 31); // Sun 24 .. Sat 30
  assert.equal(farmStrip(items, costs, from, to).filter((d) => d.any).length, 1); // only Wednesday
  assert.equal(farmStrip(items, costs, from, to, 0).filter((d) => d.any).length, 2); // Sunday and Wednesday
  assert.equal(farmStrip(items, costs, from, to, 6).find((d) => d.weekday === 0).any, false);
  const withSun = { ...MOD, plan: { ...MOD.plan, openAllDay: 0, source: 'domain' } };
  const p = prepSummary(state({ plan: [item('c', 60, [3])] }), withSun, at(2027, 1, 24));
  assert.equal(p.strip.find((d) => d.weekday === 0).any, true);
});

test('the Genshin plan module supplies the prep terms', async () => {
  const { PLAN } = await import('../src/games/genshin-plan.js');
  assert.equal(PLAN.openAllDay, 0);
  assert.equal(PLAN.source, 'domain');
  assert.ok(PLAN.farmLabel && PLAN.notCounted);
  const p = prepSummary(state({ plan: [item('x', 9999)] }), { ...MOD, plan: { ...MOD.plan, ...PLAN, stepCost: MOD.plan.stepCost } }, at(2027, 1, 25));
  assert.ok(p.checklist.some((c) => c.id === 'other' && /mora/.test(c.text)));
});
