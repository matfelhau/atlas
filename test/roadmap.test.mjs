import test from 'node:test';
import assert from 'node:assert/strict';
import { roadmapWindow, lanes, goalMarks, nextVersions, quietStretches, pos } from '../src/roadmap.js';
import { parseDay } from '../src/time.js';
import { measure, series, pace, paceLabel } from '../src/goals.js';
import games from '../electron/games/index.cjs';
import demo from '../electron/demo.cjs';

const dec = d => +new Date(2026, 11, d);
const now = +new Date(2026, 11, 4, 16, 30);
const win = { from: dec(1), to: +new Date(2027, 5, 1) };
const game = (id, known, extra = {}) => ({ id, patches: { known, ...extra } });
const a = game('a', [['1.1', '2026-11-25'], ['1.2', '2026-12-10']], { cycle: 14, phase2: 7 });
const b = game('b', [['2', '2026-12-04'], ['3', '2026-12-06']]);
const hidden = game('c', [['9', '2026-12-05']], { cycle: 7 });
const noDates = { id: 'other' };
const shelf = { c: { status: 'dropped' } };
const list = [b, hidden, noDates, a];

test('six whole local months cross the year and clamp positions at both edges', () => {
  const range = roadmapWindow(now);
  assert.equal(range.from, win.from);
  assert.equal(range.to, win.to);
  assert.deepEqual(range.months.map(m => m.label), ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May']);
  assert.equal(range.months[2].t, +new Date(2027, 1, 1));
  assert.equal(pos(dec(0), range), 0);
  assert.equal(pos(range.to + 1, range), 1);
  assert.equal(pos(dec(11), { from: dec(1), to: dec(21) }), 0.5);
});

test('lanes clip ongoing versions, retain game order and stop projecting without a cycle', () => {
  const rows = lanes(list, shelf, [], win, now);
  assert.deepEqual(rows.map(r => r.game.id), ['b', 'a']);
  assert.deepEqual(rows[0].versions.map(v => v.version), ['2', '3']);
  assert.equal(rows[0].versions.at(-1).end, dec(7));
  const versions = rows[1].versions;
  assert.deepEqual(versions[0], { version: '1.1', day: dec(-5), start: win.from, end: dec(10), expected: false, current: true });
  assert.equal(versions[1].expected, false);
  assert.equal(versions[2].start, dec(24));
  assert.ok(versions.slice(2).every(v => v.version === null && v.expected && !v.current));
  assert.equal(versions.at(-1).end, win.to);
  assert.deepEqual(lanes([noDates, hidden], shelf, [], win, now), []);
});

test('lanes and deadlines agree with the local opening day shown in upcoming updates', () => {
  const games = [game('x', [['1', '2026-12-01'], ['2', '2026-12-23']], { open: '11:00 UTC+8' })];
  const [{ day }] = nextVersions(games, {}, [], win, now);
  const deadline = '2026-12-' + new Date(day).getDate();
  const goal = { deadline, status: 'active', created: dec(1), baseline: 0, target: 8, metric: { kind: 'owned' } };
  assert.equal(lanes(games, {}, [], win, now)[0].versions.at(-1).start, day);
  assert.equal(goalMarks({ x: [goal] }, games, () => ({}), win, now)[0].version, '2');
});

test('active deadlines use the shared pace and distinguish phase two, expected and missing dates', () => {
  const goal = (deadline, status = 'active') => ({
    id: deadline, deadline, status, created: dec(1), baseline: 0, target: 8, metric: { kind: 'owned' },
  });
  const goals = {
    a: [goal('2026-12-31'), goal('2026-12-17'), goal('2026-12-10'), goal('2026-12-01'), goal('2026-12-24'),
      goal('2026-12-07', 'done'), goal('2026-12-08', 'dropped'), goal(null), goal('2026-11-30'), goal('2027-06-01'), goal('2027-02-30')],
    other: [goal('2026-12-03')],
  };
  const ctx = { owned: ['one', 'two'] };
  const rows = goalMarks(goals, list, game => game.id === 'a' ? ctx : {}, win, now);
  assert.deepEqual(rows.map(r => [r.day, r.version, r.expected, r.phase2]), [
    [dec(1), '1.1', false, false], [dec(3), null, false, false], [dec(10), '1.2', false, false],
    [dec(17), '1.2', false, true], [dec(24), null, true, false], [dec(31), null, true, true],
  ]);
  for (const r of rows.filter(r => r.game.id === 'a')) {
    const p = pace(r.goal, measure(r.goal, ctx, now), series(r.goal, ctx, now), now);
    assert.deepEqual([r.state, r.label], [p.state, paceLabel(p)]);
  }
  assert.deepEqual(goalMarks({}, list, () => ({}), win, now), []);
});

test('next versions include today, skip dropped games and exclude the final boundary', () => {
  const next = nextVersions(list, shelf, [], win, now);
  assert.deepEqual(next.map(v => [v.game.id, v.version, v.days]), [['b', '2', 0], ['b', '3', 2], ['a', '1.2', 6]]);
  assert.equal(nextVersions(list, shelf, [], win, now, 4).at(-1).expected, true);
  assert.deepEqual(nextVersions([game('d', [['1', '2027-06-01']])], {}, [], win, now), []);
});

test('the seven-day quiet threshold counts calendar days across the March clock change', () => {
  const from = parseDay('2026-03-25');
  const range = { from, to: parseDay('2026-04-02') };
  const quiet = day => quietStretches([game('spring', [['1', '2026-03-24'], ['2', day]])], {}, [], range, from);
  assert.deepEqual(quiet('2026-04-01'), [{ from, to: parseDay('2026-03-31'), days: 7 }]);
  assert.deepEqual(quiet('2026-03-31'), []);
});

test('quiet stretches count whole free days including today and split on any phase or update', () => {
  const updates = game('x', [['1', '2026-12-10'], ['2', '2026-12-28']], { phase2: 8 });
  const range = { from: dec(1), to: dec(32) };
  const quiet = quietStretches([updates, hidden], shelf, [], range, now);
  assert.deepEqual(quiet, [{ from: dec(19), to: dec(27), days: 9 }, { from: dec(11), to: dec(17), days: 7 }]);
  assert.deepEqual(quietStretches([updates], {}, [], range, now, 1), quiet.slice(0, 1));
  assert.deepEqual(quietStretches([updates], {}, [], { ...range, to: dec(17) }, now), []);
  assert.deepEqual(quietStretches([updates], {}, [], range, dec(21)), [{ from: dec(21), to: dec(27), days: 7 }]);
});

test('local calendar differences remain whole days across daylight-saving changes', () => {
  const start = parseDay('2027-03-10');
  const range = roadmapWindow(start);
  const update = game('dst', [['1', '2027-04-01']]);
  assert.equal(nextVersions([update], {}, [], range, start)[0].days, 22);
  assert.deepEqual(quietStretches([update], {}, [], { ...range, to: parseDay('2027-04-02') }, start),
    [{ from: start, to: parseDay('2027-03-31'), days: 22 }]);
});

test('shipped demo shelf excludes NTE while the Petit Planet deadline remains', () => {
  const t = +new Date(2026, 11, 18, 12);
  const rows = lanes(games, demo.shelf(t), [], win, t);
  assert.ok(!rows.some(r => r.game.id === 'nte'));
  for (const id of ['genshin', 'hsr', 'zzz']) {
    const versions = rows.find(r => r.game.id === id).versions;
    assert.ok(versions.some(v => v.expected) && versions.some(v => !v.expected));
  }
  assert.ok(rows.find(r => r.game.id === 'petit-planet').versions.every(v => !v.expected));
  const marks = goalMarks({ 'petit-planet': demo.goals(t) }, games, () => ({}), win, t);
  assert.deepEqual(marks.map(m => m.goal.id), ['demo-hours']);
});
