import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daily, streak, records, milestone, week, patches, calendar, wrapped, dayKey, parseDay, startOfDay, HOUR,
} from '../src/time.js';

const today = startOfDay(Date.now());
// Lokal midnatt n dager før i dag (tåler sommertid)
const dayAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d.getTime(); };
const s = (game, start, len) => ({ game, start, end: start + len });

test('dayKey and parseDay round-trip in local time', () => {
  assert.equal(parseDay(dayKey(today + 5 * HOUR)), today);
  assert.equal(dayKey(new Date(2026, 0, 5, 23).getTime()), '2026-01-05');
});

test('daily splits sessions at midnight and per game', () => {
  const d = daily([s('a', dayAgo(1) + 23 * HOUR, 2 * HOUR), s('b', today + HOUR, HOUR)]);
  assert.equal(d.get(dayAgo(1)).ms, HOUR);
  assert.deepEqual(d.get(today).by, { a: HOUR, b: HOUR });
});

test('streak counts consecutive days and survives an unplayed today', () => {
  const list = [5, 4, 2, 1].map((n) => s('a', dayAgo(n) + 20 * HOUR, HOUR));
  const st = streak(list);
  assert.equal(st.current, 2);
  assert.equal(st.best, 2);
  assert.equal(st.playedToday, false);
  assert.equal(streak([...list, s('a', dayAgo(3) + 20 * HOUR, HOUR)]).best, 5);
  assert.equal(streak([s('a', dayAgo(3), HOUR)]).current, 0);
  assert.equal(streak([]).best, 0);
  // Ved lik lengde gjelder den siste rekken, så en pågående rekord vises som pågående.
  const tie = [9, 8, 1, 0].map((n) => s('a', dayAgo(n) + HOUR, HOUR));
  assert.equal(streak(tie).bestEnd, today);
  assert.equal(records(tie).bestStreak.ongoing, true);
});

test('records finds longest session, best day, best streak and next milestone', () => {
  const list = [s('a', dayAgo(3), 2 * HOUR), s('a', dayAgo(2), HOUR), s('b', dayAgo(2) + 3 * HOUR, 3 * HOUR)];
  const r = records(list);
  assert.equal(r.longest.game, 'b');
  assert.deepEqual(r.bestDay, { day: dayAgo(2), ms: 4 * HOUR });
  assert.deepEqual(r.bestStreak, { days: 2, end: dayAgo(2), ongoing: false });
  assert.equal(r.milestone.hours, 10);
  assert.equal(r.milestone.left, 4 * HOUR);
});

test('milestone steps past the table', () => {
  assert.equal(milestone(0).hours, 10);
  assert.equal(milestone(10 * HOUR).hours, 25);
  assert.equal(milestone(5200 * HOUR).hours, 6000);
});

test('week runs Monday to Sunday and marks today', () => {
  const w = week([s('a', today + HOUR, HOUR)]);
  assert.equal(w.length, 7);
  assert.equal(new Date(w[0].day).getDay(), 1);
  assert.equal(w.find((d) => d.now).ms, HOUR);
  assert.equal(week([s('a', today + HOUR, HOUR)], Date.now(), -1).some((d) => d.ms), false);
});

test('patches keeps known dates and projects expected ones', () => {
  const g = { id: 'g', patches: { cycle: 42, known: [['1.0', '2026-01-07'], ['1.1', '2026-02-18']] } };
  const p = patches(g, new Date(2026, 4, 1).getTime());
  assert.deepEqual(p.map((x) => dayKey(x.day)), ['2026-01-07', '2026-02-18', '2026-04-01']);
  assert.deepEqual(p.map((x) => x.expected), [false, false, true]);
  assert.deepEqual(patches({ id: 'x' }, Date.now()), []);
});

test('calendar covers the whole year in Monday-first weeks', () => {
  const weeks = calendar(2026);
  const daysIn = weeks.flat().filter((t) => t !== null);
  assert.equal(daysIn.length, 365);
  assert.equal(dayKey(daysIn[0]), '2026-01-01');
  assert.equal(weeks[0].indexOf(daysIn[0]), 3); // 1. januar 2026 er en torsdag
  assert.equal(dayKey(daysIn[daysIn.length - 1]), '2026-12-31');
});

test('wrapped clips sessions to the period and ranks games', () => {
  const from = dayAgo(10), to = dayAgo(0);
  const list = [s('a', from - HOUR, 2 * HOUR), s('b', dayAgo(5), 3 * HOUR), s('a', dayAgo(4), HOUR), s('a', today + HOUR, HOUR)];
  const w = wrapped(list, from, to);
  assert.equal(w.total, 5 * HOUR);
  assert.deepEqual(w.byGame.map((b) => b.game), ['b', 'a']);
  assert.equal(w.sessions, 3);
  assert.equal(w.daysPlayed, 3);
  assert.equal(w.streak, 2);
  assert.equal(w.first, from);
  assert.equal(wrapped([], from, to).total, 0);
});
