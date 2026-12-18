import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, series, rate, progress, pace, paceLabel, milestoneList, chartModel, settle, canReopen, reopenGoal, summary, templatesFor, categoriesOf, deadlineFor, autoMilestones, defaultTarget, fromTemplate, newId, cleanGoal, cleanGoals, applyGoals, dayDiff } from '../src/goals.js';
import fs from 'node:fs';
import { GOALS } from '../src/games/genshin-goals.js';
import { menuFor } from '../src/workspace.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const CHARS = [...read('../src/data/genshin-characters.json'), { id: 'traveler', name: 'Traveler', element: null, rarity: 5 }]; // som i src/games/genshin.js
const MOD = { characters: CHARS, find: (id) => CHARS.find((c) => c.id === id), goals: GOALS, codex: read('../src/games/genshin-codex.json') };
const DAY = 86400000;
const HOUR = 3600000;
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const NOW = at(2026, 12, 18);
const sess = (daysAgo, hours = 1) => ({ game: 'g', start: NOW - daysAgo * DAY, end: NOW - daysAgo * DAY + hours * HOUR });
const goal = (o = {}) => ({ id: 'a', template: 'hours', title: 'T', metric: { kind: 'hours' }, target: 100, created: NOW - 60 * DAY, deadline: null, baseline: 0, status: 'active', milestones: [], ...o });
// En jevn serie: v enheter per dag de siste n dagene.
const steady = (perDay, n = 30) => Array.from({ length: n + 1 }, (_, i) => ({ t: NOW - (n - i) * DAY, v: i * perDay }));

test('pace: ahead of the deadline by a week or more', () => {
  const pts = steady(2); // 60 now, 40 left at 2/day = 20 days
  const p = pace(goal({ deadline: '2027-02-01' }), 60, pts, NOW);
  assert.equal(p.state, 'ahead');
  assert.equal(p.behindDays, 0);
  assert.ok(p.projected < at(2027, 1, 15));
});

test('pace: on track when projected inside the deadline but less than a week early', () => {
  const p = pace(goal({ deadline: '2027-01-10' }), 60, steady(2), NOW); // 20 days needed, 23 left
  assert.equal(p.state, 'on-track');
});

test('pace: behind counts the days past the deadline and the weekly need', () => {
  const g = goal({ deadline: '2026-12-28' }); // 10 days left, 40 to go at 2/day = 20 days
  const p = pace(g, 60, steady(2), NOW);
  assert.equal(p.state, 'behind');
  assert.equal(p.behindDays, 10);
  assert.equal(p.needPerWeek, 28);
  assert.equal(p.ratePerWeek, 14);
  assert.equal(p.catchUp, 14);
  assert.equal(paceLabel(p), 'Behind 10 days');
});

test('pace: deadline in the past and not done is overdue', () => {
  const p = pace(goal({ deadline: '2026-12-10' }), 60, steady(2), NOW);
  assert.equal(p.state, 'overdue');
  assert.equal(p.behindDays, 8);
  assert.equal(paceLabel(p), 'Past deadline by 8 days');
});

test('pace: deadline today still counts as a day left, and reaching the target wins over a past deadline', () => {
  const today = pace(goal({ deadline: '2026-12-18' }), 90, steady(10), NOW);
  assert.equal(today.daysLeft, 0);
  assert.equal(today.state, 'on-track');
  assert.equal(pace(goal({ deadline: '2020-01-01' }), 100, steady(1), NOW).state, 'done');
});

test('pace: no progress data gives no pace, never a guess', () => {
  assert.equal(pace(goal({ deadline: '2027-06-01' }), 0, [], NOW).state, 'no-data');
  assert.equal(pace(goal({ deadline: '2027-06-01' }), 5, [{ t: NOW, v: 5 }], NOW).state, 'no-data');
  const same = pace(goal({ deadline: '2027-06-01' }), 5, [{ t: NOW - HOUR, v: 5 }, { t: NOW, v: 5 }], NOW); // under en dag
  assert.equal(same.state, 'no-data');
  assert.equal(same.projected, null);
  assert.equal(rate(null, NOW), null);
});

test('pace: forecast with zero rate has no projected date and counts as behind', () => {
  const flat = steady(0);
  const p = pace(goal({ deadline: '2027-06-01' }), 20, flat, NOW);
  assert.equal(p.rate, 0);
  assert.equal(p.projected, null);
  assert.equal(p.state, 'behind');
  assert.equal(p.behindDays, null);
  assert.equal(paceLabel(p), 'Behind, no recent progress');
  assert.equal(pace(goal(), 20, flat, NOW).state, 'open');
  assert.equal(chartModel(goal(), 20, flat, p, NOW).projection.length, 0);
});

test('pace: open-ended goal still projects a date', () => {
  const p = pace(goal(), 60, steady(2), NOW);
  assert.equal(p.state, 'open');
  assert.equal(dayDiff(NOW, p.projected), 20);
});

test('rate only looks at the last 28 days', () => {
  const pts = [{ t: NOW - 100 * DAY, v: 0 }, { t: NOW - 28 * DAY, v: 50 }, { t: NOW, v: 56 }];
  assert.equal(rate(pts, NOW), 6 / 28);
});

test('progress: percent is capped, milestones include the target', () => {
  const p = progress(goal({ milestones: [25, 50] }), 40);
  assert.equal(p.pct, 0.4);
  assert.deepEqual(p.milestones, [{ value: 25, done: true }, { value: 50, done: false }, { value: 100, done: false }]);
  assert.equal(progress(goal(), 250).pct, 1);
  assert.equal(progress(goal(), 250).done, true);
  assert.equal(progress(goal(), -3).value, 0);
});

test('milestoneList gives dates only for unreached milestones and only with a rate', () => {
  const l = milestoneList(goal({ milestones: [50] }), 40, 2, NOW);
  assert.equal(l[0].eta, at(2026, 12, 23, 0));
  assert.equal(milestoneList(goal({ milestones: [50] }), 60, 2, NOW)[0].eta, null);
  assert.equal(milestoneList(goal({ milestones: [50] }), 40, 0, NOW)[0].eta, null);
  assert.equal(l[1].last, true);
});

test('measure: hours, days, streak, owned and set', () => {
  const list = [sess(0.2, 2), sess(1, 3), sess(10, 1)];
  const g = (kind, extra) => goal({ metric: { kind, ...extra }, created: NOW - 5 * DAY });
  assert.equal(measure(g('hours'), { sessions: list }, NOW), 6);
  assert.equal(measure(g('days'), { sessions: list }, NOW), 2, 'only days since the goal was made');
  assert.equal(measure(g('streak'), { sessions: list }, NOW), 2);
  assert.equal(measure(g('owned'), { owned: ['a', 'b', 'a'] }, NOW), 2);
  assert.equal(measure(g('set', { ids: ['a', 'x', 'c'] }), { owned: ['a', 'c', 'z'] }, NOW), 2);
  assert.equal(measure(g('hours'), {}, NOW), 0);
  assert.equal(measure(g('set', { ids: ['a'] }), {}, NOW), 0);
});

test('series: play time has real history, owned has start and now', () => {
  const list = [sess(20, 2), sess(3, 4)];
  const pts = series(goal(), { sessions: list }, NOW);
  assert.equal(pts[pts.length - 1].v, 6);
  assert.ok(pts.length > 5);
  assert.ok(pts.every((p, i) => i === 0 || p.t >= pts[i - 1].t));
  const o = series(goal({ metric: { kind: 'owned' }, baseline: 3, created: NOW - 10 * DAY }), { owned: ['a', 'b', 'c', 'd', 'e'] }, NOW);
  assert.deepEqual(o, [{ t: NOW - 10 * DAY, v: 3 }, { t: NOW, v: 5 }]);
  const days = series(goal({ metric: { kind: 'days' }, created: NOW - 5 * DAY }), { sessions: [sess(2), sess(1)] }, NOW);
  assert.equal(days[days.length - 1].v, 2);
  assert.equal(series(goal(), {}, NOW).length, 2, 'no sessions: a flat start and now');
});

test('series and pace end to end for owned: a roster that grew', () => {
  const g = goal({ metric: { kind: 'owned' }, baseline: 10, created: NOW - 30 * DAY, target: 40, deadline: '2027-03-31' });
  const ctx = { owned: Array.from({ length: 16 }, (_, i) => `c${i}`) };
  const v = measure(g, ctx, NOW);
  const p = pace(g, v, series(g, ctx, NOW), NOW);
  assert.equal(p.rate, 6 / 28);
  assert.equal(p.state, 'behind'); // 24 left at 0.214/day = 112 days, 103 days left
  assert.equal(p.behindDays, 9);
});

test('settle marks reached goals done once, leaves others and returns the same list when unchanged', () => {
  const goals = [goal({ id: 'a', target: 5 }), goal({ id: 'b', target: 500 }), goal({ id: 'c', target: 1, status: 'dropped' })];
  const ctx = { sessions: [sess(1, 10)] };
  const next = settle(goals, () => ctx, NOW);
  assert.equal(next[0].status, 'done');
  assert.equal(next[0].doneAt, NOW);
  assert.equal(next[1].status, 'active');
  assert.equal(next[2].status, 'dropped');
  assert.equal(settle(next, () => ctx, NOW), next);
  assert.equal(goals[0].status, 'active', 'input is not changed');
  assert.deepEqual(settle([], () => ctx, NOW), []);
  assert.equal(settle(undefined, () => ctx, NOW), undefined);
});

test('summary: counts, behind goals and the next deadline', () => {
  const goals = [
    goal({ id: 'a', target: 500, deadline: '2026-12-28' }),
    goal({ id: 'b', target: 500, deadline: '2027-06-01' }),
    goal({ id: 'c', target: 5, status: 'done' }),
    goal({ id: 'd', target: 500, deadline: '2026-12-01' }),
  ];
  const sessions = Array.from({ length: 10 }, (_, i) => sess(i + 1, 1));
  const s = summary(goals, () => ({ sessions }), NOW);
  assert.equal(s.active, 3);
  assert.equal(s.done, 1);
  assert.deepEqual(s.behind.map((g) => g.id), ['a', 'b', 'd']);
  assert.equal(s.next.id, 'a', 'an overdue goal is not the next deadline');
  assert.equal(summary([], () => ({}), NOW).next, null);
});

const genshin = { id: 'genshin', name: 'Genshin Impact', features: ['characters', 'codex', 'goals'] };

test('templates per game: only measurable ones, game-specific from the module', () => {
  const mod = MOD;
  const t = templatesFor(genshin, mod, ['characters', 'codex', 'goals']);
  const ids = t.map((x) => x.id);
  assert.ok(['hours', 'days', 'streak', 'owned', 'five-stars', 'element-pyro', 'region-mondstadt'].every((i) => ids.includes(i)));
  assert.ok(!ids.includes('explore'), 'exploration cannot be measured, so there is no such template');
  const five = t.find((x) => x.id === 'five-stars');
  assert.ok(five.metric.ids.length > 5);
  assert.ok(five.metric.ids.every((id) => mod.find(id)?.rarity === 5));
  assert.ok(!five.metric.ids.some((id) => /^(aether|lumine|traveler)/.test(id)));
  assert.ok(t.every((x) => x.label && !/null|undefined/.test(x.label + x.id)), 'a character without element makes no template');
  for (const x of t) assert.ok(cleanGoal(fromTemplate(x, { id: 'x', game: genshin, target: x.targets[0], now: NOW })), x.id);
  assert.deepEqual(categoriesOf(t).slice(0, 2), ['Play time', 'Characters']);
});

test('templates for a game without characters: play time only', () => {
  const hsr = { id: 'hsr', name: 'Honkai: Star Rail' };
  assert.deepEqual(templatesFor(hsr, null, ['goals']).map((x) => x.id), ['hours', 'days', 'streak']);
  assert.deepEqual(templatesFor(hsr, { characters: [] }, ['characters']).map((x) => x.id), ['hours', 'days', 'streak']);
  assert.deepEqual(templatesFor(hsr, undefined, undefined).map((x) => x.id), ['hours', 'days', 'streak']);
});

test('fromTemplate prefills baseline, milestones, title and deadline', () => {
  const hours = templatesFor(genshin, null, []).find((x) => x.id === 'hours');
  const ctx = { sessions: [{ game: 'genshin', start: NOW - 3 * DAY, end: NOW - 3 * DAY + 40 * HOUR }] };
  assert.equal(defaultTarget(hours, 40), 50);
  assert.equal(defaultTarget(hours, 5000), 1000);
  const g = fromTemplate(hours, { id: 'g-1', game: genshin, target: 100, deadline: deadlineFor('3m', NOW), ctx, now: NOW });
  assert.equal(g.title, 'Play 100h in Genshin Impact');
  assert.equal(g.baseline, 40);
  assert.deepEqual(g.milestones, [50, 75]);
  assert.equal(g.deadline, '2027-03-18');
  assert.equal(g.status, 'active');
  assert.equal(fromTemplate(hours, { id: 'g-1', game: genshin, target: 0, now: NOW }), null);
  assert.equal(fromTemplate(hours, { id: 'g-1', game: genshin, target: 10, title: '  Mine  ', now: NOW }).title, 'Mine');
});

test('template fill for a set: target is the set size, baseline the owned part', () => {
  const t = templatesFor(genshin, MOD, ['characters']).find((x) => x.id === 'region-mondstadt');
  const ids = t.metric.ids;
  const g = fromTemplate(t, { id: 'g-2', game: genshin, target: t.targets[0], ctx: { owned: ids.slice(0, 4) }, now: NOW });
  assert.equal(g.target, ids.length);
  assert.equal(g.baseline, 4);
  assert.equal(g.title, 'Collect Mondstadt');
});

test('deadlineFor and autoMilestones edge cases', () => {
  assert.equal(deadlineFor('none', NOW), null);
  assert.equal(deadlineFor('6m', NOW), '2027-06-18');
  assert.equal(deadlineFor('year', NOW), '2027-12-31', 'end of year within 30 days rolls to next year');
  assert.equal(deadlineFor('year', at(2026, 3, 1)), '2026-12-31');
  assert.deepEqual(autoMilestones(0, 100), [25, 50, 75]);
  assert.deepEqual(autoMilestones(60, 100), [75]);
  assert.deepEqual(autoMilestones(0, 3), []);
  assert.deepEqual(autoMilestones(100, 100), []);
});

test('invalid goals are rejected', () => {
  const ok = goal();
  assert.ok(cleanGoal(ok));
  const bad = [
    null, 'x', [], {}, { ...ok, id: '' }, { ...ok, id: 'A B' }, { ...ok, title: '' }, { ...ok, title: 'x'.repeat(81) }, { ...ok, template: 5 },
    { ...ok, metric: { kind: 'zzz' } }, { ...ok, metric: { kind: 'set', ids: [] } }, { ...ok, metric: { kind: 'set' } }, { ...ok, metric: { kind: 'set', ids: [5] } },
    { ...ok, target: 0 }, { ...ok, target: 1.5 }, { ...ok, target: 1e9 }, { ...ok, target: '5' }, { ...ok, created: 0 }, { ...ok, created: NaN },
    { ...ok, deadline: '2027-02-30' }, { ...ok, deadline: '31 Mar' }, { ...ok, deadline: 5 }, { ...ok, baseline: -1 }, { ...ok, baseline: NaN }, { ...ok, status: 'x' },
    { ...ok, milestones: [50, 40] }, { ...ok, milestones: [100] }, { ...ok, milestones: [0] }, { ...ok, milestones: 'x' }, { ...ok, milestones: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  for (const b of bad) assert.equal(cleanGoal(b), null, JSON.stringify(b));
  assert.equal(cleanGoals('x'), null);
  assert.equal(cleanGoals([ok, ok]), null, 'duplicate ids');
  assert.equal(cleanGoals([ok, { ...ok, id: 'b', target: 0 }]), null);
  assert.equal(cleanGoals(Array.from({ length: 31 }, (_, i) => ({ ...ok, id: `g${i}` }))), null);
  assert.deepEqual(cleanGoal({ ...ok, junk: 1, title: ' T ', deadline: undefined }), { ...ok, title: 'T', deadline: null });
  assert.equal(cleanGoal({ ...ok, status: 'done', doneAt: NOW }).doneAt, NOW);
});

test('newId avoids taken ids', () => {
  const a = newId([], NOW);
  assert.match(a, /^g-[a-z0-9]+$/);
  assert.notEqual(newId([{ id: a }], NOW), a);
  assert.ok(cleanGoal({ ...goal(), id: newId([{ id: a }, { id: `${a}-1` }], NOW) }));
});

test('applyGoals needs the goals feature and keeps other games', () => {
  const G = [{ id: 'genshin', features: ['goals'] }, { id: 'nogoals', features: [] }];
  const all = { hsr: [goal({ id: 'z' })] };
  const before = JSON.stringify(all);
  const r = applyGoals(all, G, 'genshin', [goal()]);
  assert.deepEqual(Object.keys(r), ['hsr', 'genshin']);
  assert.equal(JSON.stringify(all), before);
  assert.equal(applyGoals(all, G, 'nogoals', [goal()]), null);
  assert.equal(applyGoals(all, G, 'nope', []), null);
  assert.equal(applyGoals(all, G, 'genshin', [{ ...goal(), target: 0 }]), null);
  assert.deepEqual(applyGoals({ genshin: [goal()] }, G, 'genshin', []), {});
});

test('menu: Goals sits under Plan for gacha and life-sim, and hides without the feature', () => {
  const m = menuFor({ id: 'genshin', genre: 'gacha' }, ['plan', 'prep', 'goals']);
  const plan = m.flatMap((s) => s.items).find((i) => i.key === 'plan');
  assert.deepEqual(plan.views.map((v) => v.key), ['upgrades', 'sources', 'prep', 'goals']);
  assert.equal(plan.views[3].href, '#/game/genshin/plan/goals');
  const solo = menuFor({ id: 'hsr', genre: 'gacha' }, ['goals']).flatMap((s) => s.items).find((i) => i.key === 'plan');
  assert.equal(solo.view, 'goals');
  assert.equal(solo.views.length, 0, 'one view shows no tabs');
  const life = menuFor({ id: 'petit-planet', genre: 'life-sim' }, ['goals']).flatMap((s) => s.items).find((i) => i.key === 'plan');
  assert.equal(life.view, 'goals');
  assert.equal(menuFor({ id: 'x', genre: 'gacha' }, []).flatMap((s) => s.items).some((i) => i.key === 'plan'), false);
});

test('reopen: dropped goals reopen; a reached done goal stays done (settle would flip it back), a done goal below target reopens', () => {
  const ctx = { sessions: [sess(1, 10)] };
  const done = settle([goal({ id: 'a', target: 5 })], () => ctx, NOW)[0];
  const value = measure(done, ctx, NOW);
  assert.equal(canReopen(done, value), false);
  assert.equal(reopenGoal(done, value), done);
  const dropped = goal({ id: 'd', target: 5, status: 'dropped' });
  assert.equal(canReopen(dropped, value), true);
  const re = reopenGoal(dropped, value);
  assert.equal(re.status, 'active');
  // a reopened goal that is still reached would flip back; reopening only done goals whose value fell below the target avoids that
  assert.equal(settle([re], () => ctx, NOW)[0].status, 'done');
  assert.equal(canReopen(done, 2), true);
  const back = reopenGoal(done, 2);
  assert.equal(back.status, 'active');
  assert.equal('doneAt' in back, false);
  assert.equal(canReopen(goal({ id: 'x', target: 5 }), 0), false, 'active goals are not reopened');
});

test('streak goals bridge time off', () => {
  assert.equal(measure(goal({ metric: { kind: 'streak' } }), { sessions: [sess(2), sess(0)], breaks: { rest: ['2026-12-17'] } }, NOW), 2);
});
