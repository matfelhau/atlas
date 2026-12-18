// Session plan (113) og Routine time (125): src/sessionPlan.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggest, todayPlan, start, toggle, saveTemplate, itemDone, progress, playedMs, lastTime, routineMs, routineSeries, routineStats,
  planDay, playedText, totalText, compareText, avgText, parseMinutes, newId, weekdayName, dayTitle,
} from '../src/sessionPlan.js';

const reset = { hour: 4, utcOffset: 1 };
const game = { id: 'genshin', checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [{ id: 'bosses', label: 'Weekly bosses' }] } };
const bare = { id: 'bare' };
const M = 60e3;
// Torsdag 2026-12-17 19:40 i UTC+1.
const at = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 1, m);
const NOW = at(17, 19, 40);
const commissions = { id: 'commissions', label: 'Daily commissions', check: 'commissions' };
const resin = { id: 'resin', label: 'Spend resin', check: 'resin' };
const bosses = { id: 'bosses', label: 'Weekly bosses', check: 'bosses' };
const free = { id: 'map', label: 'Clear the map', minutes: 20 };
const plan = (day, items, startedAt, done = {}) => ({ day, startedAt, items, done });
const none = {};

test('suggest: template wins, then checklist dailies, then empty', () => {
  const v = { template: [free, { ...commissions, minutes: 15 }], plans: [] };
  const a = suggest(game, v, none, NOW);
  assert.equal(a.source, 'template');
  assert.deepEqual(a.items.map((i) => i.id), ['map', 'commissions']);
  const b = suggest(game, undefined, none, NOW);
  assert.equal(b.source, 'checklist');
  assert.deepEqual(b.items, [commissions, resin]);
  assert.equal(suggest(bare, undefined, none, NOW).source, 'empty');
  assert.deepEqual(suggest(bare, {}, none, NOW).items, []);
});

test('suggest: carried lists items not done in the previous plan', () => {
  const prev = plan('2026-12-16', [commissions, resin, free], at(16, 19));
  prev.done = { commissions: at(16, 19, 14), map: at(16, 20) };
  const v = { template: [commissions, resin, free], plans: [prev] };
  const checks = { genshin: { commissions: '2026-12-16' } };
  assert.deepEqual(suggest(game, v, checks, NOW).carried, ['resin']);
  // En plan fra i dag er ikke "forrige".
  const today = { template: v.template, plans: [plan('2026-12-17', [commissions], at(17, 19))] };
  assert.deepEqual(suggest(game, today, none, NOW).carried, []);
});

test('suggest: weekly items already done are marked skipped, the template keeps them', () => {
  const v = { template: [commissions, bosses], plans: [] };
  const s = suggest(game, v, { genshin: { bosses: '2026-12-14' } }, NOW);
  assert.deepEqual(s.skipped, ['bosses']);
  assert.deepEqual(s.items.map((i) => i.id), ['commissions', 'bosses']);
});

test('start: copies items, sets the template, skips done weeklies', () => {
  const checks = { genshin: { bosses: '2026-12-14' } };
  const list = [commissions, bosses, free];
  const v = start(game, undefined, list, checks, NOW);
  assert.deepEqual(v.template.map((i) => i.id), ['commissions', 'bosses', 'map']);
  const p = todayPlan(game, v, NOW);
  assert.deepEqual(p.items.map((i) => i.id), ['commissions', 'map']);
  assert.equal(p.startedAt, NOW);
  assert.deepEqual(p.done, {});
  // Neste uke er bossene tilbake.
  const next = start(game, v, list, {}, at(21, 19));
  assert.deepEqual(todayPlan(game, next, at(21, 19)).items.map((i) => i.id), ['commissions', 'bosses', 'map']);
});

test('start: one plan per day, the first startedAt stays', () => {
  const a = start(game, undefined, [commissions], none, NOW);
  const b = start(game, a, [commissions, resin], none, NOW + 5 * M);
  assert.equal(b, a);
  assert.equal(todayPlan(game, b, NOW + 5 * M).startedAt, NOW);
});

test('start: no items or bad time changes nothing, input is not mutated', () => {
  const v = { plans: [] };
  assert.equal(start(game, v, [], none, NOW), v);
  assert.equal(start(game, v, [commissions], none, NaN), v);
  const frozen = Object.freeze({ plans: Object.freeze([]) });
  assert.doesNotThrow(() => start(game, frozen, [commissions], none, NOW));
  // Bare ukentlige og allerede gjort: malen lagres, men ingen plan.
  const w = start(game, undefined, [bosses], { genshin: { bosses: '2026-12-14' } }, NOW);
  assert.equal(todayPlan(game, w, NOW), null);
  assert.deepEqual(w.template.map((i) => i.id), ['bosses']);
});

test('planDay: 03:59 server time is still yesterday, 04:00 is today', () => {
  assert.equal(planDay(game, Date.UTC(2026, 11, 17, 2, 59)), '2026-12-16');
  assert.equal(planDay(game, Date.UTC(2026, 11, 17, 3, 0)), '2026-12-17');
  assert.equal(planDay(game, NaN), null);
});

test('planDay: a game without a checklist uses the local day', () => {
  const t = new Date(2026, 11, 17, 3, 30).getTime();
  assert.equal(planDay(bare, t), '2026-12-17');
  assert.equal(planDay(bare, new Date(2026, 11, 17, 0, 0).getTime()), '2026-12-17');
  assert.equal(planDay(bare, new Date(2026, 11, 16, 23, 59).getTime()), '2026-12-16');
});

test('itemDone: free-text by done, linked by the checklist, linked ticked before the start counts', () => {
  const p = plan('2026-12-17', [commissions, free], at(17, 19), { map: at(17, 20) });
  assert.equal(itemDone(game, p, free, none, NOW), true);
  assert.equal(itemDone(game, { ...p, done: {} }, free, none, NOW), false);
  assert.equal(itemDone(game, p, commissions, none, NOW), false);
  assert.equal(itemDone(game, p, commissions, { genshin: { commissions: '2026-12-17' } }, NOW), true);
  assert.equal(itemDone(game, p, commissions, { genshin: { commissions: '2026-12-16' } }, NOW), false);
  assert.equal(itemDone(game, null, free, none, NOW), false);
});

test('itemDone: an old plan uses its stamp or the checklist of its own day; a removed checklist item is free text', () => {
  const p = plan('2026-12-16', [commissions, resin], at(16, 19), { resin: at(16, 20) });
  assert.equal(itemDone(game, p, resin, none, NOW), true);
  assert.equal(itemDone(game, p, commissions, none, NOW), false);
  assert.equal(itemDone(game, p, commissions, { genshin: { commissions: '2026-12-16' } }, NOW), true);
  const gone = { id: 'old', label: 'Old thing', check: 'old' };
  const q = plan('2026-12-17', [gone], at(17, 19), { old: at(17, 20) });
  assert.equal(itemDone(game, q, gone, none, NOW), true);
});

test('toggle: sets and removes a time, unknown id and linked items are no-ops, no mutation', () => {
  const v = start(game, undefined, [free, commissions], none, NOW);
  const json = JSON.stringify(v);
  const a = toggle(game, v, 'map', NOW + 10 * M);
  assert.equal(todayPlan(game, a, NOW).done.map, NOW + 10 * M);
  assert.equal(JSON.stringify(v), json);
  const b = toggle(game, a, 'map', NOW + 20 * M);
  assert.deepEqual(todayPlan(game, b, NOW).done, {});
  assert.equal(toggle(game, v, 'nope', NOW), v);
  assert.equal(toggle(game, v, 'commissions', NOW), v);
  assert.equal(toggle(game, undefined, 'map', NOW), undefined);
});

test('saveTemplate: stores the template, updates today and keeps ticks of items that stay', () => {
  let v = start(game, undefined, [free, commissions], none, NOW);
  v = toggle(game, v, 'map', NOW + M);
  const w = saveTemplate(game, v, [free, resin], NOW + 2 * M);
  assert.deepEqual(w.template.map((i) => i.id), ['map', 'resin']);
  const p = todayPlan(game, w, NOW);
  assert.deepEqual(p.items.map((i) => i.id), ['map', 'resin']);
  assert.equal(p.done.map, NOW + M);
  const dropped = saveTemplate(game, v, [resin], NOW);
  assert.deepEqual(todayPlan(game, dropped, NOW).done, {});
  // Ikke startet: bare malen.
  const only = saveTemplate(game, undefined, [free], NOW);
  assert.deepEqual(only, { template: [free], plans: [] });
  assert.equal('template' in saveTemplate(game, only, [], NOW), false);
  // Høyst 12 og ingen doble id-er.
  const many = Array.from({ length: 15 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }));
  assert.equal(saveTemplate(game, undefined, many, NOW).template.length, 12);
});

test('progress: minutes null when no item has minutes, noTime counts the rest', () => {
  const p = plan('2026-12-17', [commissions, { ...resin, minutes: 10 }, { ...free, minutes: 20 }], at(17, 19), { map: at(17, 20) });
  assert.deepEqual(progress(game, p, { genshin: { commissions: '2026-12-17' } }, NOW), { done: 2, total: 3, minutes: 30, noTime: 1 });
  const q = plan('2026-12-17', [commissions, resin], at(17, 19));
  assert.deepEqual(progress(game, q, none, NOW), { done: 0, total: 2, minutes: null, noTime: 2 });
  assert.deepEqual(progress(game, null, none, NOW), { done: 0, total: 0, minutes: null, noTime: 0 });
});

test('playedMs: clipped at startedAt and the day end, other games and demo sessions ignored', () => {
  const p = plan('2026-12-17', [commissions], at(17, 19));
  const sessions = [
    { game: 'genshin', start: at(17, 18), end: at(17, 20) }, // 60 min etter start
    { game: 'genshin', start: at(18, 3, 30), end: at(18, 4, 30) }, // 30 min før dagsslutt 04:00
    { game: 'genshin', start: at(17, 21), end: at(17, 22), demo: true },
    { game: 'hsr', start: at(17, 21), end: at(17, 22) },
    { game: 'genshin', start: at(16, 20), end: at(16, 21) },
  ];
  assert.equal(playedMs(game, p, sessions), 90 * M);
  assert.equal(playedMs(game, p, []), 0);
  assert.equal(playedMs(game, p, undefined), 0);
  assert.equal(playedMs(game, null, sessions), 0);
});

const prevPlan = (items, done = {}) => ({ plans: [plan('2026-12-16', items, at(16, 19), done)] });
const played = (min) => [{ game: 'genshin', start: at(16, 19), end: at(16, 19) + min * M }];

test('lastTime: null with no earlier plan, today does not count', () => {
  assert.equal(lastTime(game, undefined, [], none, NOW), null);
  assert.equal(lastTime(game, { plans: [plan('2026-12-17', [free], at(17, 19))] }, [], none, NOW), null);
});

test('lastTime: over, under and exactly on plan, names the item not done', () => {
  const items = [{ ...commissions, minutes: 15 }, { ...resin, minutes: 10 }, { ...free, minutes: 20 }, { id: 'x', label: 'Fish' }];
  const v = prevPlan(items, { commissions: at(16, 19, 14), resin: at(16, 19, 30), map: at(16, 20) });
  const over = lastTime(game, v, played(52), none, NOW);
  assert.deepEqual(over, { day: '2026-12-16', done: 3, total: 4, playedMs: 52 * M, minutes: 45, overMin: 7, notDone: ['Fish'] });
  assert.equal(playedText(over), 'Played 52 min. 7 min over plan.');
  assert.equal(playedText(lastTime(game, v, played(40), none, NOW)), 'Played 40 min. 5 min under plan.');
  assert.equal(playedText(lastTime(game, v, played(45), none, NOW)), 'Played 45 min. Right on plan.');
});

test('lastTime: no minutes drops the over/under part, no sessions says so', () => {
  const loose = { id: 'map', label: 'Clear the map' };
  const v = prevPlan([commissions, loose], { map: at(16, 20) });
  const lt = lastTime(game, v, played(30), none, NOW);
  assert.equal(lt.overMin, null);
  assert.equal(lt.minutes, null);
  assert.equal(playedText(lt), 'Played 30 min.');
  assert.deepEqual(lt.notDone, ['Daily commissions']);
  const none2 = lastTime(game, prevPlan([{ ...free, minutes: 20 }]), [], none, NOW);
  assert.equal(none2.overMin, null);
  assert.equal(playedText(none2), 'No play time recorded.');
});

// En dag med en daglig-plan der begge dailies er krysset av.
const day = (d, tick, items = [commissions, resin]) => plan(`2026-12-${String(d).padStart(2, '0')}`, items, at(d, 19), Object.fromEntries(items.map((i) => [i.id, tick])));
const sess = (d, h1, m1, h2, m2) => ({ game: 'genshin', start: at(d, h1, m1), end: at(d, h2, m2) });

test('routineMs: tick inside a session uses the session start', () => {
  const p = day(17, at(17, 19, 14));
  assert.equal(routineMs(game, p, [sess(17, 19, 0, 20, 0)]), 14 * M);
});

test('routineMs: tick 9 minutes after the end uses the session, 11 minutes after is unknown', () => {
  assert.equal(routineMs(game, day(17, at(17, 19, 39)), [sess(17, 19, 0, 19, 30)]), 39 * M);
  assert.equal(routineMs(game, day(17, at(17, 19, 41)), [sess(17, 19, 0, 19, 30)]), null);
  assert.equal(routineMs(game, day(17, at(17, 19, 40)), [sess(17, 19, 0, 19, 30)]), 40 * M, 'exactly 10 minutes');
});

test('routineMs: a daily without a time, no dailies, demo or other games give null', () => {
  const p = day(17, at(17, 19, 14));
  delete p.done.resin;
  assert.equal(routineMs(game, p, [sess(17, 19, 0, 20, 0)]), null);
  assert.equal(routineMs(game, plan('2026-12-17', [free, bosses], at(17, 19), { map: at(17, 19, 10), bosses: at(17, 19, 10) }), [sess(17, 19, 0, 20, 0)]), null);
  assert.equal(routineMs(game, day(17, at(17, 19, 14)), [{ ...sess(17, 19, 0, 20, 0), demo: true }, { ...sess(17, 19, 0, 20, 0), game: 'hsr' }]), null);
  assert.equal(routineMs(game, null, []), null);
});

test('routineMs: tick in the second session of the day uses that session start; the latest tick counts', () => {
  const p = day(17, at(17, 21, 20));
  p.done.commissions = at(17, 19, 10);
  assert.equal(routineMs(game, p, [sess(17, 19, 0, 19, 30), sess(17, 21, 0, 22, 0)]), 20 * M);
});

test('routineSeries: 14 entries oldest first, null for days without a plan', () => {
  const v = { plans: [day(17, at(17, 19, 14))] };
  const s = routineSeries(game, v, [sess(17, 19, 0, 20, 0)], NOW);
  assert.equal(s.length, 14);
  assert.equal(s[0].day, '2026-12-04');
  assert.equal(s[13].day, '2026-12-17');
  assert.equal(s[13].now, true);
  assert.equal(s[13].ms, 14 * M);
  assert.equal(s[13].title, 'Thu 17 Dec');
  assert.equal(s[13].tick, '17');
  assert.equal(s.slice(0, 13).every((d) => d.ms === null && !d.now), true);
  assert.equal(routineSeries(game, undefined, [], NOW, 3).length, 3);
  assert.deepEqual(routineSeries(game, undefined, [], NaN), []);
});

test('routineStats: 2 known days give all null', () => {
  const v = { plans: [day(16, at(16, 19, 10)), day(17, at(17, 19, 10))] };
  const s = [sess(16, 19, 0, 20, 0), sess(17, 19, 0, 20, 0)];
  assert.deepEqual(routineStats(game, v, s, NOW), { avg: null, prev: null, diffMin: null, slowest: null });
  assert.deepEqual(routineStats(game, undefined, [], NOW), { avg: null, prev: null, diffMin: null, slowest: null });
});

test('routineStats: 3 days give avg, no slowest without 2 days on one weekday', () => {
  const v = { plans: [day(15, at(15, 19, 10)), day(16, at(16, 19, 20)), day(17, at(17, 19, 30))] };
  const s = [15, 16, 17].map((d) => sess(d, 19, 0, 20, 0));
  const r = routineStats(game, v, s, NOW);
  assert.equal(r.avg, 20 * M);
  assert.equal(r.prev, null);
  assert.equal(r.diffMin, null);
  assert.equal(r.slowest, null);
});

test('routineStats: diffMin sign and slowest weekday (needs 2 days on one weekday)', () => {
  // Nå: dager i de siste 30 (3 desember til 17 desember). To torsdager (10 og 17) og en onsdag.
  const cur = [[10, 40], [17, 30], [9, 10]];
  // Før: 3 dager 30-59 dager tilbake (18 oktober til 3 november) med snitt 10 min.
  const old = [[Date.UTC(2026, 10, 10)], [Date.UTC(2026, 10, 12)], [Date.UTC(2026, 10, 14)]];
  const plans = cur.map(([d, m]) => day(d, at(d, 19, m)));
  const sessions = cur.map(([d]) => sess(d, 19, 0, 21, 0));
  // Gamle dager: 10, 12 og 14 november er 37, 35 og 33 dager før 17 desember.
  for (const [i, [t]] of old.entries()) {
    const d = new Date(t).getUTCDate();
    const start = Date.UTC(2026, 10, d, 18, 0);
    plans.push({ day: `2026-11-${d}`, startedAt: start, items: [commissions, resin], done: { commissions: start + 10 * M, resin: start + 10 * M } });
    sessions.push({ game: 'genshin', start, end: start + 3600e3 });
    assert.ok(i >= 0);
  }
  const r = routineStats(game, { plans }, sessions, NOW);
  assert.equal(Math.round(r.avg / M), 27);
  assert.equal(Math.round(r.prev / M), 10);
  assert.equal(r.diffMin, parseInt(String(Math.round((r.avg - r.prev) / M)), 10));
  assert.ok(r.diffMin > 0, 'slower');
  assert.equal(r.slowest, 4, 'Thursday: two known days, 35 min average');
  assert.equal(compareText(r.diffMin), `${r.diffMin} min slower`);
});

test('routineStats: faster than before gives a negative diff', () => {
  const plans = [], sessions = [];
  for (const d of [15, 16, 17]) { plans.push(day(d, at(d, 19, 5))); sessions.push(sess(d, 19, 0, 20, 0)); }
  for (const d of [10, 11, 12]) {
    const start = Date.UTC(2026, 10, d, 18, 0);
    plans.push({ day: `2026-11-${d}`, startedAt: start, items: [commissions, resin], done: { commissions: start + 25 * M, resin: start + 25 * M } });
    sessions.push({ game: 'genshin', start, end: start + 3600e3 });
  }
  const r = routineStats(game, { plans }, sessions, NOW);
  assert.equal(r.diffMin, -20);
  assert.equal(compareText(-20), '20 min faster');
});

test('text helpers', () => {
  assert.equal(compareText(0), 'No change');
  assert.equal(compareText(null), 'Unknown');
  assert.equal(avgText(null), 'Unknown');
  assert.equal(avgText(14 * M), '14 min');
  assert.equal(totalText({ minutes: 45, noTime: 0 }), 'About 45 min');
  assert.equal(totalText({ minutes: 45, noTime: 2 }), 'About 45 min, 2 without a time');
  assert.equal(totalText({ minutes: null, noTime: 2 }), '');
  assert.equal(weekdayName(4), 'Thursday');
  assert.equal(weekdayName(7), null);
  assert.equal(dayTitle('2026-12-17'), 'Thu 17 Dec');
  assert.equal(playedText(null), 'No play time recorded.');
});

test('parseMinutes and newId', () => {
  assert.equal(parseMinutes('15'), 15);
  assert.equal(parseMinutes(' 7.9 '), 7);
  assert.equal(parseMinutes('0'), undefined);
  assert.equal(parseMinutes('-3'), undefined);
  assert.equal(parseMinutes(''), undefined);
  assert.equal(parseMinutes('abc'), undefined);
  assert.equal(parseMinutes('9999'), 600);
  assert.equal(newId([], 'Clear the map!'), 'clear-the-map');
  assert.equal(newId([{ id: 'clear-the-map' }], 'Clear the map'), 'clear-the-map-2');
  assert.equal(newId([], '!!!'), 'item');
  assert.match(newId([], 'x'.repeat(100)), /^x{1,40}$/);
});
