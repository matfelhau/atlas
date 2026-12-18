// Session plan: delt validering og lagring (electron/sessionplan.cjs), migrering og ny fixture.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../electron/sessionplan.cjs');
const { migrate, EMPTY } = require('../electron/migrate.cjs');
const Transfer = require('../electron/transfer.cjs');

const reset = { hour: 4, utcOffset: 1 };
const games = [{ id: 'genshin', checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }], weekly: [{ id: 'bosses', label: 'Weekly bosses' }] } }, { id: 'bare' }];
const T0 = Date.UTC(2026, 11, 17, 18, 40);
const plan = (day, extra = {}) => ({ day, startedAt: T0, items: [{ id: 'commissions', label: 'Daily commissions', check: 'commissions' }, { id: 'map', label: 'Map' }], done: {}, ...extra });

test('cleanItem rejects an empty label, minutes 0 and 601, a bad id', () => {
  assert.equal(S.cleanItem({ id: 'a', label: '   ' }), null);
  assert.equal(S.cleanItem({ id: 'a', label: 'x'.repeat(61) }), null);
  assert.equal(S.cleanItem({ id: 'a', label: 'A', minutes: 0 }), null);
  assert.equal(S.cleanItem({ id: 'a', label: 'A', minutes: 601 }), null);
  assert.equal(S.cleanItem({ id: 'a', label: 'A', minutes: 1.5 }), null);
  assert.equal(S.cleanItem({ id: 'A_b', label: 'A' }), null);
  assert.equal(S.cleanItem({ id: 'a--b', label: 'A' }), null);
  assert.equal(S.cleanItem({ id: 'a', label: 'A', check: 'b' }), null, 'a linked item uses the checklist id');
  assert.equal(S.cleanItem(null), null);
  assert.deepEqual(S.cleanItem({ id: 'a', label: ' A ', minutes: 600, extra: 1 }), { id: 'a', label: 'A', minutes: 600 });
  assert.deepEqual(S.cleanItem({ id: 'a', label: 'A', check: 'a', minutes: null }), { id: 'a', label: 'A', check: 'a' });
});

test('cleanSessionPlan drops duplicate days, bad plans, unknown done ids and early times', () => {
  const v = { plans: [plan('2026-12-17', { done: { map: T0 + 1, ghost: T0 + 1, commissions: T0 - 1 } }), plan('2026-12-17'), plan('2026-02-30'), plan('2026-12-16', { startedAt: 'x' }), plan('2026-12-15', { items: [] }), null] };
  const c = S.cleanSessionPlan(v);
  assert.equal(c.plans.length, 1);
  assert.deepEqual(c.plans[0].done, { map: T0 + 1 });
  assert.equal(S.cleanSessionPlan(null), null);
  assert.equal(S.cleanSessionPlan({ plans: [] }), null);
  assert.equal(S.cleanSessionPlan({ plans: 'x', template: [{ id: 'a', label: 'A' }] }).plans.length, 0);
});

test('cleanSessionPlan keeps the newest 120 plans sorted by day, and at most 12 items', () => {
  const plans = [];
  for (let i = 0; i < 130; i++) plans.push(plan(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));
  plans.reverse();
  const c = S.cleanSessionPlan({ plans });
  assert.equal(c.plans.length, 120);
  assert.equal(c.plans[0].day, '2026-01-11');
  assert.equal(c.plans.at(-1).day, '2026-05-10');
  const items = Array.from({ length: 15 }, (_, i) => ({ id: `i${i}`, label: `I${i}` }));
  assert.equal(S.cleanSessionPlan({ template: items, plans: [] }).template.length, 12);
  const dup = S.cleanSessionPlan({ template: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] });
  assert.equal(dup.template.length, 1);
});

test('applySessionPlan: unknown game gives null, empty value removes the game, input not mutated', () => {
  assert.equal(S.applySessionPlan({}, games, 'nope', { plans: [plan('2026-12-17')] }), null);
  assert.equal(S.applySessionPlan({}, games, 5, null), null);
  assert.equal(S.applySessionPlan({}, games, 'genshin', 'bad'), null);
  const all = Object.freeze({ genshin: { plans: [plan('2026-12-17')] }, bare: { template: [{ id: 'a', label: 'A' }], plans: [] } });
  const removed = S.applySessionPlan(all, games, 'genshin', null);
  assert.deepEqual(Object.keys(removed), ['bare']);
  assert.deepEqual(Object.keys(S.applySessionPlan(all, games, 'bare', { plans: [] })), ['genshin']);
  const set = S.applySessionPlan(undefined, games, 'bare', { template: [{ id: 'a', label: 'A' }], plans: [] });
  assert.equal(set.bare.template[0].label, 'A');
  assert.equal(Object.keys(all).length, 2);
});

test('applySessionPlan: an item linked to a checklist task the game no longer has becomes plain text', () => {
  const gone = { id: 'old', label: 'Old thing', check: 'old' };
  const r = S.applySessionPlan({}, games, 'genshin', { template: [gone, { id: 'commissions', label: 'D', check: 'commissions' }], plans: [] });
  assert.deepEqual(r.genshin.template[0], { id: 'old', label: 'Old thing' });
  assert.equal(r.genshin.template[1].check, 'commissions');
});

test('stampCheck: stamps when today plan links the item, removes on untick', () => {
  const all = { genshin: { plans: [plan('2026-12-17')] } };
  const now = T0 + 14 * 60e3;
  const a = S.stampCheck(all, games, 'genshin', 'commissions', true, now);
  assert.equal(a.genshin.plans[0].done.commissions, now);
  assert.equal(all.genshin.plans[0].done.commissions, undefined, 'input not mutated');
  const again = S.stampCheck(a, games, 'genshin', 'commissions', true, now + 1000);
  assert.equal(again, a, 'a second tick keeps the first time');
  const b = S.stampCheck(a, games, 'genshin', 'commissions', false, now + 5000);
  assert.deepEqual(b.genshin.plans[0].done, {});
  assert.equal(S.stampCheck(b, games, 'genshin', 'commissions', false, now), b);
});

test('stampCheck: unchanged with no plan today, another game, an unlinked item or bad input', () => {
  const all = { genshin: { plans: [plan('2026-12-16')] } };
  const now = T0 + 60e3;
  assert.equal(S.stampCheck(all, games, 'genshin', 'commissions', true, now), all, 'no plan today');
  const today = { genshin: { plans: [plan('2026-12-17')] } };
  assert.equal(S.stampCheck(today, games, 'bare', 'commissions', true, now), today);
  assert.equal(S.stampCheck(today, games, 'genshin', 'bosses', true, now), today, 'item not in the plan');
  assert.equal(S.stampCheck(today, games, 'genshin', 'map', true, now), today, 'free-text item has no check');
  assert.equal(S.stampCheck(today, games, 'genshin', 'commissions', 'yes', now), today);
  assert.equal(S.stampCheck(today, games, 'nope', 'commissions', true, now), today);
  assert.equal(S.stampCheck(undefined, games, 'genshin', 'commissions', true, now), undefined);
  // 03:59 server time hører til gårsdagens plan.
  assert.equal(S.stampCheck(today, games, 'genshin', 'commissions', true, Date.UTC(2026, 11, 17, 2, 59)), today);
});

test('dayRange follows the server reset, or the local calendar day', () => {
  assert.deepEqual(S.dayRange(games[0], '2026-12-17'), [Date.UTC(2026, 11, 17, 3), Date.UTC(2026, 11, 18, 3)]);
  const [f, t] = S.dayRange(games[1], '2026-12-17');
  assert.equal(f, new Date(2026, 11, 17).getTime());
  assert.equal(t, new Date(2026, 11, 18).getTime());
  assert.equal(S.dayRange(games[0], 'x'), null);
});

test('migrate: the new fixture loads and an old file gets sessionPlan {}', () => {
  const dir = path.join(__dirname, 'fixtures', 'data');
  const f = JSON.parse(fs.readFileSync(path.join(dir, '0.1.6-session-plan.json'), 'utf8'));
  const d = migrate(f);
  assert.equal(d.sessionPlan.genshin.plans.length, 1);
  assert.deepEqual(S.cleanSessionPlan(d.sessionPlan.genshin), d.sessionPlan.genshin, 'the fixture is already clean');
  assert.deepEqual(migrate(JSON.parse(fs.readFileSync(path.join(dir, '0.1.0-first.json'), 'utf8'))).sessionPlan, {});
  assert.deepEqual(migrate({ sessionPlan: [] }).sessionPlan, {});
  assert.deepEqual(EMPTY.sessionPlan, {});
});

test('export and import carry the session plan', () => {
  const data = { sessions: [], sessionPlan: { genshin: { plans: [plan('2026-12-17')] } } };
  const out = Transfer.buildExport({ data, builds: {}, settings: {}, version: '0.1.6', scope: 'all' });
  assert.ok(out.data.sessionPlan.genshin);
});
