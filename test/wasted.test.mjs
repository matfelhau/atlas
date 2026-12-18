// Wasted resin (src/wasted.js): lost resin per server day from real readings only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intervals, lostByDay, monthTotal, usualDays, chartDays, coverage, domainRuns } from '../src/wasted.js';
import { serverDay } from '../src/upgrades.js';

const cfg = { max: 200, minutes: 8 };
const MIN = 60_000;
const H = 3_600_000;
const D = 24 * H;
// Server day resets 04:00 at UTC+1, which is 03:00 UTC.
const at = (iso) => Date.parse(iso + 'Z');
const r = (iso, value, src = 'scan') => ({ at: at(iso), value, src });
const now = at('2026-12-15T12:00:00');

test('120 at 10:00 and 200 at 22:00 loses 10 on that day', () => {
  const log = [r('2026-12-10T10:00:00', 120), r('2026-12-10T22:00:00', 200)];
  const [iv] = intervals(log, cfg, now);
  assert.equal(iv.start, at('2026-12-10T20:40:00'));
  assert.equal(iv.lost, 10);
  const by = lostByDay(log, cfg, now);
  assert.deepEqual(by.get(serverDay(at('2026-12-10T12:00:00'))), { lost: 10, known: true });
  assert.equal(by.size, 1);
});

test('B below the cap counts nothing and the day stays No reading', () => {
  const log = [r('2026-12-10T10:00:00', 120), r('2026-12-10T22:00:00', 150)];
  assert.deepEqual(intervals(log, cfg, now), []);
  assert.equal(lostByDay(log, cfg, now).size, 0);
});

test('a gap of 24 hours or more counts nothing, just under counts', () => {
  assert.deepEqual(intervals([r('2026-12-08T10:00:00', 120), r('2026-12-09T10:00:00', 200)], cfg, now), []);
  const log = [r('2026-12-08T10:00:00', 120), r('2026-12-09T09:59:00', 200)];
  assert.equal(intervals(log, cfg, now).length, 1);
  assert.equal(intervals(log, cfg, now)[0].lost, Math.floor((at('2026-12-09T09:59:00') - at('2026-12-08T20:40:00')) / (8 * MIN)));
});

test('B at the cap before regen could get there is not counted', () => {
  assert.deepEqual(intervals([r('2026-12-10T10:00:00', 120), r('2026-12-10T12:00:00', 200)], cfg, now), []);
  assert.deepEqual(intervals([r('2026-12-10T10:00:00', 120), r('2026-12-10T20:40:00', 200)], cfg, now), [], 'the cap exactly at B means nothing lost yet');
});

test('a reading at the cap followed by another at the cap counts from the first', () => {
  const [iv] = intervals([r('2026-12-10T10:00:00', 200), r('2026-12-10T12:00:00', 200)], cfg, now);
  assert.equal(iv.start, at('2026-12-10T10:00:00'));
  assert.equal(iv.lost, 15);
});

test('ticks split across the 04:00 reset land in two days', () => {
  // Cap at 02:40 UTC (03:40 server), reset 03:00 UTC. Read 200 at 04:00 UTC: 10 ticks, 2 before the reset and 8 after.
  const log = [r('2026-12-10T00:00:00', 180), r('2026-12-10T04:00:00', 200)];
  // 180 at 00:00 reaches the cap at 02:40; ticks at 02:48 and 02:56 are before 03:00, the rest after.
  const by = lostByDay(log, cfg, now);
  const d0 = serverDay(at('2026-12-10T02:00:00'));
  assert.deepEqual([by.get(d0).lost, by.get(d0 + 1).lost], [2, 8]);
  assert.equal(intervals(log, cfg, now)[0].lost, 10);
});

test('known days cover the whole counted interval, other days are not in the map', () => {
  const log = [r('2026-12-10T10:00:00', 60), r('2026-12-11T09:00:00', 200)];
  assert.equal(intervals(log, cfg, now)[0].lost, 32);
  const by = lostByDay(log, cfg, now);
  assert.deepEqual([...by.keys()].sort(), [serverDay(at('2026-12-10T10:00:00')), serverDay(at('2026-12-11T09:00:00'))].sort());
  assert.equal(by.get(serverDay(at('2026-12-10T10:00:00'))).lost, 0);
  assert.equal(by.get(serverDay(at('2026-12-10T10:00:00'))).known, true);
});

test('empty, unsorted, bad and future input', () => {
  assert.equal(lostByDay([], cfg, now).size, 0);
  assert.equal(lostByDay(undefined, cfg, now).size, 0);
  assert.deepEqual(intervals([r('2026-12-10T10:00:00', 120)], cfg, now), []);
  assert.deepEqual(intervals([r('2026-12-10T10:00:00', 120), r('2026-12-10T22:00:00', 200)], null, now), []);
  const shuffled = [r('2026-12-10T22:00:00', 200), r('2026-12-10T10:00:00', 120)];
  assert.equal(intervals(shuffled, cfg, now)[0].lost, 10);
  const future = [r('2026-12-10T10:00:00', 120), r('2026-12-16T22:00:00', 200)];
  assert.deepEqual(intervals(future, cfg, now), []);
});

const day = (iso) => serverDay(at(iso));
const lost = (list) => new Map(list.map(([iso, n]) => [day(iso), { lost: n, known: true }]));

test('month total stays in the server month', () => {
  const by = lost([['2026-11-30T12:00:00', 99], ['2026-12-01T01:00:00', 7], ['2026-12-01T12:00:00', 30], ['2026-12-14T12:00:00', 10]]);
  // 01:00 UTC on 1 Dec is still 30 Nov on the server (reset 03:00 UTC), so it belongs to November.
  assert.deepEqual(monthTotal(by, now), { lost: 40, known: 2 });
  assert.deepEqual(monthTotal(new Map(), now), { lost: 0, known: 0 });
  assert.deepEqual(monthTotal(lost([['2026-11-20T12:00:00', 5]]), now), { lost: 0, known: 0 });
});

test('domain runs are whole runs of 20', () => {
  assert.equal(domainRuns(340), 17);
  assert.equal(domainRuns(39), 1);
  assert.equal(domainRuns(19), 0);
  assert.equal(domainRuns(0), 0);
});

test('usual days need 3 days with loss, then the top two weekdays in week order', () => {
  const two = lost([['2026-12-01T12:00:00', 10], ['2026-12-02T12:00:00', 10]]);
  assert.deepEqual(usualDays(two, now), []);
  // 2026-12-01 is a Tuesday.
  const by = lost([['2026-12-01T12:00:00', 40], ['2026-12-02T12:00:00', 30], ['2026-12-03T12:00:00', 5], ['2026-12-08T12:00:00', 20]]);
  assert.deepEqual(usualDays(by, now), ['Tue', 'Wed']);
  const zero = lost([['2026-12-01T12:00:00', 0], ['2026-12-02T12:00:00', 0], ['2026-12-03T12:00:00', 0]]);
  assert.deepEqual(usualDays(zero, now), [], 'days with no loss do not count');
  const old = lost([['2026-08-01T12:00:00', 40], ['2026-08-02T12:00:00', 30], ['2026-08-03T12:00:00', 5]]);
  assert.deepEqual(usualDays(old, now), [], 'older than 90 days is ignored');
  const one = lost([['2026-12-01T12:00:00', 40], ['2026-12-08T12:00:00', 30], ['2026-12-09T12:00:00', 1]]);
  assert.deepEqual(usualDays(one, now), ['Tue', 'Wed']);
});

test('chart days: 30 days ending today, No reading is not zero', () => {
  const by = lost([['2026-12-14T12:00:00', 12], ['2026-12-13T12:00:00', 0]]);
  const days = chartDays(by, now);
  assert.equal(days.length, 30);
  assert.equal(days.at(-1).now, true);
  assert.equal(days.at(-1).date, '2026-12-15');
  assert.equal(days.at(-1).known, false);
  assert.equal(days.at(-1).text, 'Tue 15 Dec. No reading');
  const d14 = days.at(-2);
  assert.deepEqual([d14.lost, d14.known, d14.text], [12, true, 'Mon 14 Dec. About 12 lost']);
  assert.equal(days.at(-3).text, 'Sun 13 Dec. Nothing lost');
  assert.equal(coverage(days), 2);
  assert.equal(chartDays(new Map(), now).every((d) => !d.known), true);
  assert.equal(chartDays(by, now, 7).length, 7);
});
