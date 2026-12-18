import test from 'node:test';
import assert from 'node:assert/strict';
import { weeklyMain, boundaries, chapters, rename, split, merge } from '../src/seasons.js';
import { dayKey } from '../src/time.js';
import demo from '../electron/demo.cjs';

const H = 3600000;
const jan = d => +new Date(2026, 0, d);
const play = (game, day, hours = 1) => ({ game, start: jan(day) + H, end: jan(day) + H * (1 + hours) });
const sessions = [play('b', 2, 2), play('a', 3), play('a', 5), play('b', 5), play('a', 12), play('a', 26)];
const weeks = weeklyMain(sessions, 2026, ['a', 'b']);
const options = { games: [{ id: 'a' }, { id: 'b' }], now: jan(28) };

test('tie goes to last main, then game order, empty weeks have none', () => {
  assert.deepEqual(weeks.slice(0, 5).map(w => w.main), ['b', 'b', 'a', null, 'a']);
  assert.equal(weeklyMain(sessions.slice(2), 2026, ['a', 'b'])[1].main, 'a');
});

test('a switch needs two played weeks, skipping gaps and ignoring stale edits', () => {
  const days = w => boundaries(w, { splits: ['2026-01-01', '2026-01-07'], merges: ['2026-01-05'] });
  assert.equal(days(weeks.slice(0, 4)).length, 1);
  assert.equal(days(weeklyMain([...sessions, play('b', 19)], 2026)).length, 1);
  assert.equal(days(weeks)[1].day, '2026-01-12');
  const run = Array.from({ length: 10 }, (_, i) => play(i < 6 ? 'g' : 'h', 5 + i * 7));
  assert.deepEqual(boundaries(weeklyMain(run, 2026), { splits: ['2026-01-05'] }).map(x => x.day), ['2026-01-05', '2026-02-16']);
});

test('chapters clip dates, time, goals and offered Mondays to the displayed interval', () => {
  const goals = { a: [{ status: 'done', doneAt: jan(4) }, { status: 'active', doneAt: jan(4) }, { status: 'done', doneAt: jan(12) }] };
  const [one, two] = chapters(sessions, 2026, { ...options, goals });
  assert.deepEqual([one.key, one.from, one.to, one.ms, one.days, one.main, one.share, one.goalsDone, one.canMerge],
    ['2026-01-02', jan(2), jan(12) - 1, H * 5, 3, 'b', 60, 1, false]);
  assert.deepEqual([two.name, two.open, two.to, two.goalsDone, two.splitDays], ['Chapter 2', true, options.now, 1, ['2026-01-19', '2026-01-26']]);
  assert.equal(dayKey(chapters(sessions, 2026, { now: jan(370) }).at(-1).to), '2026-12-31');
  assert.deepEqual(chapters([], 2026), []);
});

test('split and merge keep the earlier name and remove the later one without mutating input', () => {
  const list = edits => chapters(sessions, 2026, { ...options, edits });
  const saved = rename({}, '2026-01-02', '  Start ');
  const edits = rename(split(saved, '2026-01-05'), '2026-01-05', 'Short');
  assert.equal(list(edits).length, 3);
  assert.deepEqual(merge(edits, list(edits)[1], list(edits)), saved);
  assert.equal(list(edits)[1].name, 'Short');
  const joined = merge(saved, list(saved)[1], list(saved));
  assert.deepEqual(list(joined).map(c => c.name), ['Start']);
  assert.equal(list(split(joined, '2026-01-12')).length, 2);
  assert.equal(list(rename(saved, '2026-01-02', ' '))[0].name, 'Chapter 1');
  assert.equal(list(saved).length, 2);
});

test('local midnight clips a session crossing New Year, demo never augments real time', () => {
  const [c] = chapters([{ game: 'a', start: jan(1) - H, end: jan(1) + H }, { ...play('b', 4), demo: true }], 2026, options);
  assert.equal(c.ms, H);
  assert.equal(c.days, 1);
});

test('goals follow the same source as the session history', () => {
  const goals = { a: [{ status: 'done', doneAt: jan(4), id: 'demo-days' }, { status: 'done', doneAt: jan(4), id: 'mine' }] };
  assert.equal(chapters(sessions, 2026, { ...options, goals })[0].goalsDone, 1);
  assert.equal(chapters(sessions.map(s => ({ ...s, demo: true })), 2026, { ...options, goals })[0].goalsDone, 1);
});

test('a session crossing local Monday midnight is split across both chapters', () => {
  const from = +new Date(2026, 2, 29, 23);
  const to = +new Date(2026, 2, 30, 1);
  const [a, b] = chapters([{ game: 'x', start: from, end: to }], 2026, { now: to, edits: split({}, '2026-03-30') });
  assert.equal(a.ms, H);
  assert.equal(b.ms, H);
  assert.equal(a.days + b.days, 2);
});

test('demo includes a sustained switch in its recent history', () => {
  const data = demo();
  const year = new Date().getFullYear();
  assert.ok([year - 1, year].some(y => chapters(data, y).length > 1));
});
