import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMonth, monthKey, shiftMonth, monthReport, sentences, monthRange } from '../src/report.js';

const H = 3_600_000;
const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const s = (game, a, b, extra = {}) => ({ game, start: a, end: b, ...extra });
const NOW = at(2026, 12, 20, 12);

test('parseMonth / shiftMonth / monthKey', () => {
  assert.equal(parseMonth('2026-12').days, 31);
  assert.equal(parseMonth('2028-02').days, 29);
  for (const bad of ['2026-13', '2026-00', '26-01', '', null, undefined, 'abc', 2026]) assert.equal(parseMonth(bad), null);
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('nope', 1), null);
  assert.equal(monthKey(at(2026, 3, 31, 23)), '2026-03');
});

test('invalid input gives null report and no sentences', () => {
  assert.equal(monthReport([], 'x'), null);
  assert.deepEqual(sentences(null), []);
  const r = monthReport([null, {}, { game: 'a', start: 'x', end: 5 }, s('a', 10, 5)], '2026-12', NOW);
  assert.equal(r.total, 0);
  assert.equal(monthReport('nope', '2026-12', NOW).total, 0);
});

test('empty month', () => {
  const r = monthReport([], '2026-12', NOW);
  assert.equal(r.total, 0);
  assert.equal(r.sessions, 0);
  assert.equal(r.longest, null);
  assert.equal(r.avgPerPlayedDay, 0);
  assert.equal(r.cmp, null);
  assert.equal(r.perDay.length, 31);
  assert.deepEqual(sentences(r), ['No play time was recorded in December 2026.']);
});

test('sessions crossing the month boundary and midnight are split', () => {
  const list = [s('a', at(2026, 11, 30, 23), at(2026, 12, 1, 2)), s('a', at(2026, 12, 31, 22), at(2027, 1, 1, 1))];
  const dec = monthReport(list, '2026-12', at(2027, 1, 5));
  assert.equal(dec.total, 2 * H + 2 * H);
  assert.equal(dec.sessions, 2);
  assert.equal(dec.perDay[0].ms, 2 * H);
  assert.equal(dec.perDay[30].ms, 2 * H);
  assert.equal(dec.longest.ms, 2 * H);
  const nov = monthReport(list, '2026-11', at(2027, 1, 5));
  assert.equal(nov.total, H);
  const jan = monthReport(list, '2027-01', at(2027, 1, 5));
  assert.equal(jan.total, H);
});

test('key numbers, per game and averages', () => {
  const list = [s('a', at(2026, 12, 2, 10), at(2026, 12, 2, 13)), s('b', at(2026, 12, 2, 20), at(2026, 12, 2, 21)), s('a', at(2026, 12, 5, 10), at(2026, 12, 5, 12))];
  const r = monthReport(list, '2026-12', NOW);
  assert.equal(r.total, 6 * H);
  assert.equal(r.sessions, 3);
  assert.equal(r.daysPlayed, 2);
  assert.equal(r.longest.ms, 3 * H);
  assert.equal(r.longest.game, 'a');
  assert.equal(r.avgPerPlayedDay, 3 * H);
  assert.equal(r.elapsed, 20);
  assert.equal(r.avgPerDay, (6 * H) / 20);
  assert.deepEqual(r.byGame, [{ game: 'a', ms: 5 * H }, { game: 'b', ms: H }]);
});

test('previous-month comparison uses the same number of days', () => {
  const list = [
    s('a', at(2026, 11, 3, 10), at(2026, 11, 3, 14)), // 4h inside first 20 days
    s('a', at(2026, 11, 25, 10), at(2026, 11, 25, 20)), // after day 20: ignored for a running month
    s('a', at(2026, 12, 3, 10), at(2026, 12, 3, 16)), // 6h
  ];
  const r = monthReport(list, '2026-12', NOW);
  assert.equal(r.cmp.days, 20);
  assert.equal(r.cmp.previous, 4 * H);
  assert.equal(r.cmp.current, 6 * H);
  assert.equal(r.cmp.delta, 0.5);
  assert.equal(r.prevTotal, 14 * H);
  assert.equal(r.perDay[2].prev, 4 * H);
  // finished month: whole months
  const nov = monthReport(list, '2026-11', NOW);
  assert.equal(nov.cmp, null); // no October play
  const dec = monthReport(list, '2026-12', at(2027, 1, 3));
  assert.equal(dec.cmp.days, 30); // November has 30 days
  assert.equal(dec.cmp.previous, 14 * H);
});

test('no comparison for a future month or when the previous month is empty', () => {
  assert.equal(monthReport([s('a', at(2026, 12, 3, 10), at(2026, 12, 3, 11))], '2026-12', NOW).cmp, null);
  assert.equal(monthReport([], '2027-03', NOW).elapsed, 0);
});

test('demo sessions only count when there is no real data', () => {
  const demo = s('a', at(2026, 12, 3, 10), at(2026, 12, 3, 12), { demo: true });
  const real = s('a', at(2026, 12, 4, 10), at(2026, 12, 4, 11));
  assert.equal(monthReport([demo], '2026-12', NOW).total, 2 * H);
  assert.equal(monthReport([demo, real], '2026-12', NOW).total, H);
});

test('sentences only restate the numbers', () => {
  const list = [
    s('a', at(2026, 11, 3, 10), at(2026, 11, 3, 14)),
    s('a', at(2026, 12, 3, 10), at(2026, 12, 3, 16)),
    s('b', at(2026, 12, 6, 10), at(2026, 12, 6, 12)),
  ];
  const out = sentences(monthReport(list, '2026-12', NOW), { a: 'Alpha', b: 'Beta' });
  assert.equal(out[0], 'You played 8h in 2 sessions on 2 of 20 days.');
  assert.ok(out.includes('On the days you played, you averaged 4h.'));
  assert.ok(out.includes('Your longest session was 6h on 3 December in Alpha.'));
  assert.ok(out.includes('Alpha made up 75% of your play time.'));
  assert.ok(out.includes('That is 100% more than November, counting the first 20 days of each.'));
  // single game: no share sentence; singular wording
  const one = sentences(monthReport([s('a', at(2026, 12, 1, 10), at(2026, 12, 1, 11))], '2026-12', at(2026, 12, 1, 15)));
  assert.equal(one[0], 'You played 1h in 1 session on 1 of 1 day.');
  assert.ok(!one.some((x) => x.includes('made up')));
});

test('monthRange runs from the first session to the current month', () => {
  assert.deepEqual(monthRange([], NOW), ['2026-12']);
  assert.deepEqual(monthRange([s('a', at(2026, 10, 3), at(2026, 10, 4))], NOW), ['2026-10', '2026-11', '2026-12']);
});
