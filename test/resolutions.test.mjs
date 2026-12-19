import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthState, yearRow, goalRow, titleOf, review, carryOver, newRule, resolutionModel } from '../src/resolutions.js';
import demo from '../electron/demo.cjs';

const at = (month, day = 1, hour = 0, min = 0) => +new Date(2026, month, day, hour, min);
const session = (start, end, game = 'a') => ({ start, end, game });
const rule = (rule, n, created = at(0)) => ({ kind: 'rule', id: 'a', rule, game: null, n, created });
const max = rule('max-hours-month', 20);
const state = (r, sessions, now = at(1)) => monthState(r, sessions, 2026, 0, now);

const sample = { ...session(at(0, 1), at(0, 3), 'genshin'), demo: true };
const planet = { id: 'petit-planet', name: 'Petit Planet' };
function snapshot(data, enabled) {
  const stored = { sessions: [], games: [planet], ...data };
  return { ...stored, ...demo.activity(stored, enabled, [sample]), ...demo.withDemoData(stored, enabled, at(11)) };
}

test('toggling demo cannot change a personal verdict, linked hours or year totals', () => {
  const goal = { ...demo.goals(at(0, 16))[0], id: 'personal', created: at(0) };
  const link = { kind: 'goal', id: 'link', game: 'genshin', goal: goal.id, created: at(0) };
  const data = { goals: { genshin: [goal] }, resolutions: { 2026: [max, link] } };
  const model = enabled => resolutionModel(snapshot(data, enabled), 2026, assert.fail, at(11));
  const on = model(true), off = model(false);
  assert.equal(on.rows[0].months[0], 'kept');
  assert.deepEqual(on.rows, off.rows);
  assert.deepEqual(on.review, off.review);
  const own = session(at(0, 3), at(0, 3, 2), 'genshin');
  const mixed = resolutionModel({ ...data, sessions: [sample, own] }, 2026, assert.fail, at(11));
  assert.equal(mixed.review.hours, 2);
  assert.equal(mixed.rows[1].value, 2);
});

test('sample characters cannot advance a personal collection goal', () => {
  const goal = { ...demo.goals(at(0, 16))[0], id: 'personal', metric: { kind: 'owned' } };
  const link = { kind: 'goal', id: 'link', game: 'genshin', goal: goal.id, created: at(0) };
  const data = { goals: { genshin: [goal] }, resolutions: { 2026: [link] } };
  const value = stored => resolutionModel(snapshot(stored, true), 2026, assert.fail, at(11)).rows[0].value;
  assert.equal(value(data), 0);
  assert.equal(value({ ...data, owned: { genshin: ['one'] } }), 1);
});

test('demo goals are neither offered nor accepted as personal links', () => {
  const data = snapshot({ resolutions: { 2026: [max] } }, true);
  const model = resolutionModel(data, 2026, assert.fail, at(11));
  assert.deepEqual(model.links, []);
  assert.equal(model.link({ game: planet.id, goal: 'demo-hours' }), false);
});

test('demo rules still measure sample sessions until the first personal entry', () => {
  const data = snapshot({}, true);
  const model = resolutionModel(data, 2026, (year, list) => {
    assert.equal(list.length, 1);
    assert.equal(list[0].n, 20);
    assert.doesNotMatch(list[0].id, /^demo-/);
  }, at(11));
  assert.equal(model.rows[1].months[0], 'missed');
  assert.equal(model.review.hours, 48);
  assert.equal(model.rows[3].goal.id, 'demo-days');
  assert.equal(model.add(max), true);
});

test('monthly limit clips sessions and ignores the future, other games and earlier months', () => {
  const sessions = [session(at(0, 0, 22), at(0, 1, 20))];
  assert.equal(state(max, sessions), 'kept');
  assert.equal(state(max, sessions, at(0, 20)), 'open');
  sessions.push(session(at(0, 2), at(0, 2, 1), 'b'));
  assert.equal(state(max, sessions), 'missed');
  assert.equal(state(max, sessions, at(0, 3)), 'missed');
  assert.equal(state({ ...max, game: 'a' }, sessions), 'kept');
  assert.equal(state({ ...max, created: at(1) }, sessions), 'none');
  assert.equal(state(max, sessions, at(-1)), 'none');
});

for (const kind of ['min-days-week', 'min-hours-week']) {
  test(kind + ' counts completed Monday weeks in their starting month', () => {
    const r = rule(kind, 2, at(0, 20));
    const sessions = [session(at(0, 31, 23), at(1, 1, 1))];
    assert.equal(state(r, [], at(1, 1, 23)), 'none');
    assert.equal(state(r, sessions, at(1, 2)), 'kept');
    assert.equal(state(r, [], at(1, 2)), 'missed');
    const earlier = { ...r, created: at(0, 19, 14) };
    assert.equal(state(earlier, [], at(0, 26)), 'missed');
    assert.equal(state(earlier, [session(at(0, 20, 23), at(0, 21, 1))], at(0, 26)), 'open');
  });
}

test('both occurrences of 02:30 count on the Oslo clock rollback, but 05:00 does not', t => {
  const original = process.env.TZ;
  t.after(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
  process.env.TZ = 'Europe/Oslo';
  for (const [time, expected] of [['00:30', 'missed'], ['01:30', 'missed'], ['04:00', 'kept']]) {
    const start = Date.parse('2026-10-25T' + time + 'Z');
    assert.equal(monthState(rule('no-late', 2), [session(start, start + 60000)], 2026, 9, at(10, 2)), expected);
  }
});

test('late windows are half open, including nights that span months', () => {
  const r = rule('no-late', 1);
  assert.equal(state(r, [session(at(0, 2, 0, 30), at(0, 2, 1))]), 'kept');
  assert.equal(state(r, [session(at(0, 2, 0, 30), at(0, 2, 1, 30))]), 'missed');
  assert.equal(state(r, [session(at(0, 2, 5), at(0, 2, 6))], at(0, 5)), 'open');
  assert.equal(state(rule('no-late', 23), [session(at(1), at(1, 1, 2))], at(1, 2)), 'missed');
  assert.equal(state(rule('no-late', 23), [session(at(0, 3, 22), at(0, 4, 2))]), 'missed');
});

test('only decided months count toward three quarters and the longest missed run', () => {
  const sessions = [0,1,2,5].map(m => session(at(m), at(m, 2)));
  const row = yearRow(max, sessions, 2026, at(12));
  assert.equal(row.kept, 8);
  assert.equal(row.counted, 12);
  assert.equal(row.verdict, 'missed');
  assert.equal(yearRow(max, sessions.slice(0, 3), 2026, at(12)).verdict, 'kept');
  assert.equal(yearRow(max, [], 2026, at(0, 2)).verdict, null);
  assert.equal(review([row], [], 2026, at(10)).show, false);
  assert.equal(review([row], [], 2026, at(11)).show, true);
  assert.deepEqual(review([row], sessions, 2026, at(12)), {
    show: true, kept: 0, total: 1, hours: 96, daysPlayed: 4, toughest: { from: 0, to: 2, missed: 3 },
  });
});

test('linked goal uses existing progress and requires completion inside year', () => {
  const link = { game: 'a', goal: 'g' };
  const goal = { id: 'g', metric: { kind: 'days' }, target: 2, created: at(0), status: 'done', doneAt: at(1) };
  const row = g => goalRow(link, { a: [g] }, () => ({ sessions: [session(at(0), at(0, 2))] }), 2026, at(12));
  assert.equal(row(goal).pct, 0.5);
  assert.equal(row(goal).verdict, 'kept');
  assert.equal(row({ ...goal, doneAt: at(12) }).verdict, 'missed');
  assert.equal(row({ ...goal, status: 'active' }).verdict, 'missed');
  assert.equal(row({ ...goal, id: 'other' }).goal, null);
});

test('new rules and carry over respect limit, duplicates and goal links', () => {
  const late = rule('no-late', 23);
  assert.equal(newRule([max], max, at(1)), null);
  assert.equal(newRule([], { ...max, n: 0 }, at(1)), null);
  assert.equal(newRule([], late, at(1)).created, at(1));
  assert.deepEqual(carryOver([max, late, { kind: 'goal' }], [{ ...max, id: 'x' }], 2026), [late]);
  assert.deepEqual(carryOver([max], Array(8).fill(late), 2026), []);
});

test('carrying sample rules keeps them identifiable and malformed years do not break the model', () => {
  const sample = { ...max, id: 'demo-max' };
  const model = resolutionModel({ resolutions: { 2026: [sample], 2027: {}, bad: [] } }, 2026,
    (year, list) => assert.match(list[0].id, /^demo-/), at(11));
  assert.deepEqual(model.years, [2026]);
  model.carry(sample);
});

test('titles with and without game', () => {
  for (const [r, all, one] of [
    [max, 'Keep play time under 20h a month', 'Keep Atlas under 20h a month'],
    [rule('min-days-week', 3), 'Play 3 days every week', 'Play Atlas 3 days every week'],
    [rule('min-hours-week', 4), 'Play 4h every week', 'Play 4h of Atlas every week'],
    [rule('no-late', 1), 'No sessions after 01:00', 'No Atlas sessions after 01:00'],
  ]) {
    assert.equal(titleOf(r, []), all);
    assert.equal(titleOf({ ...r, game: 'a' }, [{ id: 'a', name: 'Atlas' }]), one);
  }
});

test('carry over can reach the current year but cannot rewrite a completed year', () => {
  const old = { ...max, created: +new Date(2024, 0, 1) };
  const writes = [];
  for (const year of [2024, 2025]) {
    const state = { resolutions: { [year]: [old] } };
    const model = resolutionModel(state, year, y => writes.push(y), at(11));
    model.carry(old);
  }
  assert.deepEqual(writes, [2026]);
});

test('carry over creates a fresh January rule and disables it once added', () => {
  const first = { ...max, created: at(0, 2) };
  const state = { sessions: [], games: [], resolutions: { 2026: [first] } };
  const writes = [];
  const save = (year, list) => writes.push([year, list]);
  const model = resolutionModel(state, 2026, save, at(11));
  model.carry(first);
  assert.equal(writes[0][0], 2027);
  const [copy] = writes[0][1];
  assert.equal(copy.created, at(12));
  assert.notEqual(copy.id, first.id);
  state.resolutions[2027] = [copy];
  resolutionModel(state, 2026, save, at(11)).carry(first);
  assert.equal(writes.length, 1);
  resolutionModel(state, 2026, save, at(12)).add({ ...max, n: 10 });
  assert.equal(writes.length, 1);
  assert.deepEqual(state.resolutions[2026], [first]);
});
