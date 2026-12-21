import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodStats, lateNights, better, monthRange, monthsWithPlay } from '../src/comparestats.js';

const H = 3_600_000;
const at = (y, m, d, h = 0, min = 0) => new Date(y, m, d, h, min).getTime();
const ses = (game, start, hrs) => ({ game, start, end: start + hrs * H });

test('empty and bad input give zeros', () => {
  const z = periodStats([], {});
  assert.deepEqual(z, { count: 0, total: 0, days: 0, avg: 0, longest: 0, late: 0, perDay: 0 });
  assert.equal(periodStats(null).count, 0);
  assert.equal(periodStats([{ game: 'a', start: 5, end: 5 }, null]).count, 0);
});

test('game filter and totals', () => {
  const s = [ses('a', at(2026, 5, 1, 10), 2), ses('a', at(2026, 5, 1, 20), 1), ses('b', at(2026, 5, 2, 10), 5)];
  const r = periodStats(s, { game: 'a' });
  assert.equal(r.count, 2);
  assert.equal(r.total, 3 * H);
  assert.equal(r.days, 1);
  assert.equal(r.avg, 1.5 * H);
  assert.equal(r.longest, 2 * H);
});

test('month boundaries are local time and sessions are clipped', () => {
  const { from, to } = monthRange(2026, 5); // juni
  assert.equal(from, at(2026, 5, 1));
  assert.equal(to, at(2026, 6, 1));
  const s = [
    ses('a', at(2026, 4, 31, 23), 2), // mai -> juni, 1 t i juni
    ses('a', at(2026, 5, 30, 23), 3), // juni -> juli, 1 t i juni
    ses('a', at(2026, 6, 1, 0), 1),   // starter nøyaktig på grensen: ikke i juni
  ];
  const r = periodStats(s, { from, to });
  assert.equal(r.count, 2);
  assert.equal(r.total, 2 * H);
  assert.equal(r.days, 2);
});

test('late night edge at 23:00', () => {
  assert.equal(lateNights([ses('a', at(2026, 5, 1, 22, 59), 1)]), 0);
  assert.equal(lateNights([ses('a', at(2026, 5, 1, 23, 0), 1)]), 1);
  assert.equal(lateNights([ses('a', at(2026, 5, 1, 23, 59), 1)]), 1);
  // After midnight is still a late night, until 05:00 (a session started 00:16 showed as 0 late nights).
  assert.equal(lateNights([ses('a', at(2026, 5, 2, 0, 0), 1)]), 1);
  assert.equal(lateNights([ses('a', at(2026, 5, 2, 0, 16), 1)]), 1);
  assert.equal(lateNights([ses('a', at(2026, 5, 2, 4, 59), 1)]), 1);
  assert.equal(lateNights([ses('a', at(2026, 5, 2, 5, 0), 1)]), 0);
  assert.equal(lateNights([ses('a', at(2026, 5, 2, 12, 0), 1)]), 0);
});

test('better picks higher, lower for late nights, ties and empty give null', () => {
  const a = { count: 2, total: 10, late: 3, days: 4 };
  const b = { count: 1, total: 5, late: 0, days: 4 };
  assert.equal(better(a, b, 'total'), 'a');
  assert.equal(better(b, a, 'total'), 'b');
  assert.equal(better(a, b, 'late'), 'b');
  assert.equal(better(a, b, 'days'), null);
  assert.equal(better(a, { count: 0, total: 0, late: 0 }, 'late'), null);
  assert.equal(better(a, b, 'missing'), null);
});

test('monthsWithPlay lists months newest first', () => {
  const m = monthsWithPlay([ses('a', at(2026, 0, 5, 10), 1), ses('a', at(2026, 2, 5, 10), 1), ses('a', at(2026, 2, 9, 10), 1)]);
  assert.deepEqual(m.map((x) => [x.year, x.m]), [[2026, 2], [2026, 0]]);
});

test('periodRange covers n calendar days incl. today, all is unbounded', async () => {
  const { periodRange } = await import('../src/comparestats.js');
  const now = at(2026, 5, 10, 15);
  assert.equal(periodRange('7d', now).from, at(2026, 5, 4));
  assert.equal(periodRange('all', now).from, undefined);
});

test('periodRange 1y starts at periodFrom and ends just after now', async () => {
  const { periodRange } = await import('../src/comparestats.js');
  const { periodFrom } = await import('../src/time.js');
  const now = at(2026, 2, 31, 15);
  const r = periodRange('1y', now);
  assert.equal(r.from, periodFrom('1y', now));
  assert.equal(r.from, at(2025, 3, 1));
  assert.equal(r.to, now + 1);
});

test('late nights follow the real start across a month boundary (Codex on #616)', () => {
  const nov = monthRange(2026, 10), dec = monthRange(2026, 11);
  // 22:30 on 30 Nov to 00:16 on 1 Dec: not late in November, and the cut to 00:00 must not make it late in December.
  const early = [{ game: 'a', start: at(2026, 10, 30, 22, 30), end: at(2026, 11, 1, 0, 16) }];
  assert.equal(periodStats(early, nov).late, 0);
  assert.equal(periodStats(early, dec).late, 0);
  assert.equal(periodStats(early, dec).count, 1, 'the play time after midnight still counts in December');
  // 23:30 on 30 Nov to 00:30 on 1 Dec: one late night, in November only.
  const late = [{ game: 'a', start: at(2026, 10, 30, 23, 30), end: at(2026, 11, 1, 0, 30) }];
  assert.equal(periodStats(late, nov).late, 1);
  assert.equal(periodStats(late, dec).late, 0);
  assert.equal(periodStats(late, {}).late, 1);
  // Started 00:16 on 1 Dec: late in December.
  assert.equal(periodStats([ses('a', at(2026, 11, 1, 0, 16), 1)], dec).late, 1);
});
