import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  duration, hours, startOfDay, ago, stats, buckets, summary, rhythm, niceMax,
  groupByDay, dayBlocks, activeDays, cumulative, playedLast, DAY, HOUR,
} from '../src/time.js';

const MIN = 60_000;
const today = startOfDay(Date.now());
const s = (game, start, len) => ({ game, start, end: start + len });

test('duration formats minutes and hours', () => {
  assert.equal(duration(0), '0m');
  assert.equal(duration(45 * MIN), '45m');
  assert.equal(duration(60 * MIN), '1h');
  assert.equal(duration(90 * MIN), '1h 30m');
});

test('hours switches format at 1h and 10h', () => {
  assert.equal(hours(30 * MIN), '30m');
  assert.equal(hours(1.5 * HOUR), '1.5h');
  assert.equal(hours(12.4 * HOUR), '12h');
});

test('startOfDay returns local midnight', () => {
  const d = new Date(startOfDay(Date.now()));
  assert.deepEqual([d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()], [0, 0, 0, 0]);
});

test('ago names recent days', () => {
  assert.equal(ago(0), 'Never');
  assert.equal(ago(today + HOUR), 'Today');
  assert.equal(ago(today - 12 * HOUR), 'Yesterday');
  assert.equal(ago(today - 3 * DAY + HOUR), '3 days ago');
});

test('stats sums only the given game', () => {
  const list = [s('a', today - 30 * DAY, HOUR), s('a', today - DAY, 2 * HOUR), s('b', today - DAY, 5 * HOUR)];
  const r = stats(list, 'a');
  assert.equal(r.count, 2);
  assert.equal(r.total, 3 * HOUR);
  assert.equal(r.week, 2 * HOUR);
  assert.equal(r.longest, 2 * HOUR);
  assert.equal(r.avg, 1.5 * HOUR);
  assert.equal(stats([], 'a').avg, 0);
});

test('buckets has the right number of bars and splits sessions across days', () => {
  assert.equal(buckets([], '7d').length, 7);
  assert.equal(buckets([], '30d').length, 30);
  assert.equal(buckets([], '90d').length, 13);
  assert.ok(buckets([], 'all').length >= 6);

  const bars = buckets([s('a', today - HOUR, 2 * HOUR)], '7d');
  assert.equal(bars.at(-1).now, true);
  assert.equal(bars.at(-1).ms, HOUR);
  assert.equal(bars.at(-2).ms, HOUR);
  assert.equal(bars.reduce((n, b) => n + b.ms, 0), 2 * HOUR);
});

test('summary compares with the previous period', () => {
  const list = [s('a', today + MIN, HOUR), s('a', today - 10 * DAY, HOUR)];
  const bars = buckets(list, '7d');
  const r = summary(list, '7d', bars);
  assert.equal(r.total, HOUR);
  assert.equal(r.previous, HOUR);
  assert.equal(r.sessions, 1);
  assert.equal(summary(list, 'all', buckets(list, 'all')).previous, null);
});

test('rhythm puts time in a 7x24 grid', () => {
  const grid = rhythm([s('a', today + 10 * HOUR + 30 * MIN, HOUR)]);
  assert.equal(grid.length, 7);
  assert.ok(grid.every((row) => row.length === 24));
  const wd = (new Date(today).getDay() + 6) % 7;
  assert.equal(grid[wd][10], 30 * MIN);
  assert.equal(grid[wd][11], 30 * MIN);
});

test('niceMax rounds up to a readable axis', () => {
  assert.equal(niceMax(0), 0.5 * HOUR);
  assert.equal(niceMax(2.5 * HOUR), 3 * HOUR);
  assert.equal(niceMax(650 * HOUR), 700 * HOUR);
});

test('groupByDay groups newest first', () => {
  const g = groupByDay([s('a', today - DAY + HOUR, HOUR), s('a', today + HOUR, HOUR), s('a', today + 3 * HOUR, HOUR)]);
  assert.equal(g.length, 2);
  assert.equal(g[0].day, today);
  assert.equal(g[0].ms, 2 * HOUR);
  assert.equal(g[0].items[0].start, today + 3 * HOUR);
});

test('activeDays counts distinct days in range', () => {
  const list = [s('a', today - 2 * DAY + HOUR, HOUR), s('a', today + HOUR, HOUR), s('a', today + 2 * HOUR, HOUR)];
  assert.equal(activeDays(list, today - 7 * DAY, today + DAY), 2);
  assert.equal(activeDays(list, today, today + DAY), 1);
});

test('cumulative ends at the total play time', () => {
  assert.deepEqual(cumulative([]), []);
  const list = [s('a', today - 5 * DAY, HOUR), s('a', today - DAY, 2 * HOUR)];
  const pts = cumulative(list);
  assert.equal(pts.at(-1).v, 3 * HOUR);
  assert.ok(pts.every((p, i) => i === 0 || p.v >= pts[i - 1].v));
});

test('cumulative has one point per day, also for long histories', () => {
  const pts = cumulative([s('a', today - 400 * DAY, HOUR), s('a', today, HOUR)]);
  assert.equal(pts.length, 401);
  assert.equal(pts[1].v - pts[0].v, 0);
  assert.equal(pts.at(-1).v - pts.at(-2).v, HOUR);
});

test('dayBlocks places sessions on the 24h line and cuts them at midnight', () => {
  const day = startOfDay(Date.now());
  const [a, b] = dayBlocks(day, [
    { start: day + 6 * HOUR, end: day + 12 * HOUR },
    { start: day + 22 * HOUR, end: day + 26 * HOUR },
  ]);
  assert.equal(a.left, 0.25);
  assert.equal(a.width, 0.25);
  assert.equal(b.left, 22 / 24);
  assert.equal(b.left + b.width, 1);
});

test('playedLast counts every session in the window, also the first one ever', () => {
  // Bug: "Last 30d" på All time-kortet hoppet over den første økten når historikken startet inne i vinduet.
  const now = today + 20 * HOUR;
  const list = [s('a', today - 10 * DAY + HOUR, 24 * MIN), s('a', today - DAY + HOUR, HOUR)];
  assert.equal(playedLast(list, 30, now), HOUR + 24 * MIN);
  assert.equal(playedLast(list, 7, now), HOUR);
  assert.equal(playedLast([], 30, now), 0);
});

test('playedLast uses calendar days with today included and cuts sessions at the edge', () => {
  const now = today + 20 * HOUR;
  const start = new Date(today); start.setDate(start.getDate() - 6); // første dag i 7-dagersvinduet
  const list = [s('a', +start - HOUR, 2 * HOUR), s('a', +start - 3 * DAY, HOUR), s('a', today + HOUR, HOUR)];
  assert.equal(playedLast(list, 7, now), 2 * HOUR); // 1h inne i vinduet + 1h i dag
  assert.equal(playedLast(list, 1, now), HOUR);
});

test('playedLast matches the 30D summary total', () => {
  const now = Date.now();
  const list = [s('a', today - 29 * DAY + HOUR, HOUR), s('a', today - 30 * DAY + HOUR, HOUR), s('a', today - 2 * DAY, 3 * HOUR)];
  const bars = buckets(list, '30d');
  assert.equal(playedLast(list, 30, now), summary(list, '30d', bars).total);
});
