// Ren logikk for Spending (idé 112): beløp, måneder, nøkkeltall, budsjett og endringer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/spending.js';

const NOW = new Date(2026, 11, 18, 12).getTime(); // 18 Dec 2026, lokal tid
const e = (id, date, amount, extra = {}) => ({ id, date, type: 'other', name: 'X', amount, ...extra });

test('parseAmount: 59, 59.5 and 59,50 pass; empty, text, negatives, zero and 3 decimals do not', () => {
  assert.equal(S.parseAmount('59'), 5900);
  assert.equal(S.parseAmount('59.5'), 5950);
  assert.equal(S.parseAmount('59,50'), 5950);
  assert.equal(S.parseAmount(' 0.05 '), 5);
  for (const bad of ['', '  ', 'abc', '-5', '0', '0.00', '1.234', '1,2,3', '5kr', null, undefined]) assert.equal(S.parseAmount(bad), null, String(bad));
  assert.equal(S.parseAmount('1000000'), 100000000);
  assert.equal(S.parseAmount('1000001'), null);
});

test('money: no decimals when zero, symbols per currency', () => {
  assert.equal(S.money(5900, 'NOK'), 'kr 59');
  assert.equal(S.money(5950, 'NOK'), 'kr 59.50');
  assert.equal(S.money(1898, 'SEK'), 'kr 18.98');
  assert.equal(S.money(5900, 'EUR'), '€59');
  assert.equal(S.money(5905, 'USD'), '$59.05');
  assert.equal(S.money(0, 'GBP'), '£0');
  assert.equal(S.money(500, 'CHF'), 'CHF 5');
  assert.equal(S.money(500), 'kr 5');
});

test('amountText round trips what parseAmount reads', () => {
  for (const m of [5900, 5950, 5, 100000000]) assert.equal(S.parseAmount(S.amountText(m)), m);
  assert.equal(S.amountText(5950), '59.50');
});

test('monthKey: date strings never move with the time zone; timestamps use the local month', () => {
  assert.equal(S.monthKey('2026-12-31'), '2026-12');
  assert.equal(S.monthKey('2026-01-01'), '2026-01');
  assert.equal(S.monthKey(new Date(2026, 0, 31, 23, 59).getTime()), '2026-01');
});

test('monthTotals: 12 keys oldest first, empty months are 0, last day of month stays', () => {
  const log = [e('a', '2026-12-18', 5900), e('b', '2026-11-30', 100), e('c', '2025-12-31', 700), e('d', '2025-11-30', 900)];
  const m = S.monthTotals(log, NOW);
  assert.equal(m.length, 12);
  assert.equal(m[0].key, '2026-01');
  assert.equal(m[11].key, '2026-12');
  assert.equal(m[11].total, 5900);
  assert.equal(m[10].total, 100, 'purchase on 30 Nov stays in November');
  assert.equal(m[5].total, 0);
  assert.ok(m[11].now && m.slice(0, 11).every((x) => !x.now));
  assert.equal(m[11].title, 'December 2026');
  assert.equal(m[0].tick, 'Jan');
  assert.equal(m.reduce((a, x) => a + x.total, 0), 6000, 'Dec 2025 and earlier are outside the window');
});

test('monthTotals: year change, January now reaches back to February', () => {
  const jan = new Date(2027, 0, 5).getTime();
  const m = S.monthTotals([e('a', '2026-02-01', 100), e('b', '2026-01-31', 200), e('c', '2027-01-01', 300)], jan);
  assert.equal(m[0].key, '2026-02');
  assert.equal(m[11].key, '2027-01');
  assert.deepEqual([m[0].total, m[11].total], [100, 300]);
  assert.equal(m[10].key, '2026-12');
  assert.equal(S.monthTotals([], NOW, 1).length, 1);
});

test('kpis: month, version and year sums; version is null without versions', () => {
  const log = [e('a', '2026-12-18', 5900), e('b', '2026-12-01', 100), e('c', '2026-11-20', 1000), e('d', '2026-01-02', 50), e('f', '2025-12-31', 7)];
  const versions = [{ start: new Date(2026, 10, 4).getTime(), end: new Date(2026, 11, 16).getTime(), now: false }, { start: new Date(2026, 11, 16).getTime(), end: new Date(2027, 0, 27).getTime(), now: true }];
  const k = S.kpis(log, versions, NOW);
  assert.equal(k.month, 6000);
  assert.equal(k.year, 7050);
  assert.equal(k.version, 5900, 'only purchases inside the current version');
  assert.equal(S.kpis(log, [], NOW).version, null);
  assert.equal(S.kpis([], versions, NOW).version, 0);
});

test('kpis: a purchase on the version start date counts in the new version, the day before does not', () => {
  const versions = [{ start: new Date(2026, 11, 16).getTime(), end: null, now: true }];
  const k = S.kpis([e('a', '2026-12-16', 100), e('b', '2026-12-15', 40)], versions, NOW);
  assert.equal(k.version, 100);
});

test('kpis().perPull: only entries with pulls count, none gives null', () => {
  assert.equal(S.kpis([e('a', '2026-12-01', 5900)], [], NOW).perPull, null);
  const k = S.kpis([e('a', '2026-12-01', 94900, { pulls: 50 }), e('b', '2026-12-02', 5900)], [], NOW);
  assert.deepEqual(k.perPull, { minor: 94900, pulls: 50, purchases: 1 });
  assert.equal(S.money(S.perPullMinor(k.perPull), 'NOK'), 'kr 18.98');
});

test('byType: sorted, zero types left out, unknown type counted as Other, old months ignored', () => {
  const log = [e('a', '2026-12-01', 100, { type: 'pass' }), e('b', '2026-12-02', 500, { type: 'top-up' }), e('c', '2026-11-02', 200, { type: 'mystery' }), e('d', '2026-10-02', 50, { type: 'other' }), e('f', '2024-01-01', 9999, { type: 'bundle' })];
  const t = S.byType(log, NOW);
  assert.deepEqual(t.map((x) => [x.type, x.label, x.total]), [['top-up', 'Top-up', 500], ['other', 'Other', 250], ['pass', 'Monthly pass', 100]]);
  assert.deepEqual(S.byType([], NOW), []);
});

test('byGame: unknown game ids ignored, empty games left out, largest first, one game still returned', () => {
  const games = [{ id: 'genshin' }, { id: 'hsr' }, { id: 'zzz' }];
  const all = { genshin: { log: [e('a', '2026-12-01', 100)] }, hsr: { log: [e('b', '2026-12-01', 300)] }, ghost: { log: [e('c', '2026-12-01', 9999)] }, zzz: { log: [e('d', '2020-01-01', 5)] } };
  assert.deepEqual(S.byGame(all, games, NOW).map((g) => [g.game.id, g.total]), [['hsr', 300], ['genshin', 100]]);
  assert.equal(S.byGame({ genshin: all.genshin }, games, NOW).length, 1);
  assert.deepEqual(S.byGame(undefined, games, NOW), []);
  assert.deepEqual(S.byGame(all, null, NOW), []);
});

test('budgetStatus: null without budget; under, exactly at and over the limit; share is capped at 1', () => {
  const log = [e('a', '2026-12-05', 28800), e('b', '2026-11-05', 99999)];
  assert.equal(S.budgetStatus(log, undefined, NOW), null);
  assert.equal(S.budgetStatus(log, 0, NOW), null);
  assert.deepEqual(S.budgetStatus(log, 40000, NOW), { spent: 28800, budget: 40000, left: 11200, over: 0, share: 0.72 });
  assert.deepEqual(S.budgetStatus(log, 28800, NOW), { spent: 28800, budget: 28800, left: 0, over: 0, share: 1 });
  const over = S.budgetStatus([e('a', '2026-12-05', 45000)], 40000, NOW);
  assert.deepEqual([over.over, over.left, over.share], [5000, 0, 1]);
  assert.equal(S.money(over.over, 'NOK'), 'kr 50');
  assert.equal(S.budgetStatus([], 40000, NOW).share, 0);
});

test('addEntry, updateEntry, removeEntry never mutate; unknown id is a no-op', () => {
  const v = { budget: 100, log: [e('aaaaaa', '2026-12-01', 100)] };
  const frozen = JSON.stringify(v);
  const added = S.addEntry(v, e('bbbbbb', '2026-12-02', 200));
  assert.equal(added.log.length, 2);
  assert.equal(added.budget, 100);
  assert.equal(S.addEntry(undefined, e('bbbbbb', '2026-12-02', 200)).log.length, 1);
  const upd = S.updateEntry(v, 'aaaaaa', e('zzzzzz', '2026-12-03', 999));
  assert.deepEqual(upd.log[0], e('aaaaaa', '2026-12-03', 999), 'keeps the original id');
  assert.deepEqual(S.updateEntry(v, 'nope00', e('x', '2026-12-03', 1)), v);
  assert.deepEqual(S.removeEntry(v, 'aaaaaa').log, []);
  assert.deepEqual(S.removeEntry(v, 'nope00'), v);
  assert.deepEqual(S.removeEntry(undefined, 'x'), { log: [] });
  assert.equal(JSON.stringify(v), frozen);
});

test('setBudget sets and removes; atCap at 500', () => {
  assert.equal(S.setBudget({ log: [] }, 40000).budget, 40000);
  for (const none of [0, null, -5, 1.5]) assert.equal('budget' in S.setBudget({ budget: 5, log: [] }, none), false);
  assert.equal(S.atCap({ log: Array(499).fill(1) }), false);
  assert.equal(S.atCap({ log: Array(500).fill(1) }), true);
  assert.equal(S.atCap(undefined), false);
});

test('fromForm: errors in the spec wording, trims, drops empty optional fields', () => {
  const ok = { date: '2026-12-18', name: '  Welkin ', type: 'pass', amount: '59', pulls: '', note: ' ' };
  assert.deepEqual(S.fromForm(ok, NOW, 'abcdef12').entry, { id: 'abcdef12', date: '2026-12-18', type: 'pass', name: 'Welkin', amount: 5900 });
  assert.equal(S.fromForm({ ...ok, date: '2026-12-19' }, NOW, 'abcdef12').error, 'Date cannot be in the future.');
  assert.equal(S.fromForm({ ...ok, date: '2026-12-18' }, NOW, 'abcdef12').error, null, 'today is fine');
  assert.equal(S.fromForm({ ...ok, date: '2026-02-30' }, NOW, 'abcdef12').error, 'Enter a valid date.');
  assert.equal(S.fromForm({ ...ok, name: ' ' }, NOW, 'abcdef12').error, 'Give the purchase a name.');
  for (const amount of ['', '0', '-1', 'x', '1.234']) assert.equal(S.fromForm({ ...ok, amount }, NOW, 'abcdef12').error, 'Enter an amount above 0.', amount);
  assert.equal(S.fromForm({ ...ok, pulls: '50', note: 'hi' }, NOW, 'abcdef12').entry.pulls, 50);
  for (const pulls of ['0', '2001', '1.5', 'x']) assert.ok(S.fromForm({ ...ok, pulls }, NOW, 'abcdef12').error, pulls);
  assert.equal(S.fromForm({ ...ok, type: 'weird' }, NOW, 'abcdef12').entry.type, 'other');
  assert.equal(S.fromForm({ ...ok, id: 'x' }, NOW, 'BAD').entry, null, 'bad id never saves');
});

test('niceTop and axisLabel', () => {
  assert.equal(S.niceTop(0), 10000);
  assert.equal(S.niceTop(5900), 10000);
  assert.equal(S.niceTop(10900), 20000);
  assert.equal(S.niceTop(21000), 25000);
  assert.equal(S.niceTop(45000), 50000);
  assert.equal(S.axisLabel(50000), '500');
  assert.equal(S.axisLabel(250000), '2.5k');
  assert.equal(S.axisLabel(5000), '50');
});

test('dateLabel: year only when it is not this year', () => {
  assert.equal(S.dateLabel('2026-12-12', NOW), '12 Dec');
  assert.equal(S.dateLabel('2025-12-12', NOW), '12 Dec 2025');
  assert.equal(S.dateLabel('2026-01-01', NOW), '1 Jan');
});

test('newId makes valid ids', () => {
  for (let i = 0; i < 20; i++) assert.match(S.newId(), /^[a-z0-9]{6,16}$/);
});
