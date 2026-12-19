import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyBars, firstMonths, periods, shares, moved, playMonths, deltaChip, byMonth } from '../src/shift.js';

const H = 3_600_000;
const games = [{ id: 'a', name: 'Alpha', short: 'Al' }, { id: 'b', name: 'Beta' }, { id: 'c', name: 'Gamma' }];
const at = (y, m, d, h = 0) => new Date(y, m, d, h).getTime();
const s = (game, start, hrs) => ({ game, start, end: start + hrs * H });
const now = at(2026, 2, 15, 12); // 15 March 2026

test('a session inside one month lands in that month', () => {
  const bars = monthlyBars([s('a', at(2026, 0, 10, 10), 2)], games, 2026, now);
  assert.equal(bars.length, 12);
  assert.equal(bars[0].ms, 2 * H);
  assert.deepEqual(bars[0].by, { a: 2 * H });
  assert.equal(bars[1].ms, 0);
});

test('a session across a month end is split by time', () => {
  const bars = monthlyBars([s('a', at(2026, 0, 31, 22), 5)], games, 2026, now);
  assert.equal(bars[0].ms, 2 * H);
  assert.equal(bars[1].ms, 3 * H);
});

test('a session across New Year only counts its part in the chosen year', () => {
  const list = [s('a', at(2025, 11, 31, 23), 3)];
  assert.equal(monthlyBars(list, games, 2025, now)[11].ms, 1 * H);
  assert.equal(monthlyBars(list, games, 2026, now)[0].ms, 2 * H);
});

test('sessions of an unknown game and bad sessions are ignored', () => {
  const list = [s('zzz', at(2026, 0, 5, 10), 2), { game: 'a', start: NaN, end: 5 }, { game: 'a', start: 10, end: 5 }, null];
  assert.equal(monthlyBars(list, games, 2026, now).every((b) => b.ms === 0), true);
  assert.deepEqual(firstMonths(list, games), {});
  assert.equal(byMonth(list, games).size, 0);
});

test('future months are future with zero time, and the current month is now', () => {
  const bars = monthlyBars([], games, 2026, now);
  assert.deepEqual(bars.map((b) => b.future), [false, false, false, true, true, true, true, true, true, true, true, true]);
  assert.equal(bars[2].now, true);
  assert.equal(bars.filter((b) => b.now).length, 1);
  assert.equal(monthlyBars([], games, 2025, now).some((b) => b.future || b.now), false);
  assert.equal(monthlyBars([], games, 2027, now).every((b) => b.future), true);
  assert.equal(bars[0].tick, 'Jan');
  assert.equal(bars[0].title, 'January');
});

test('empty sessions give 12 empty bars and empty rows', () => {
  const bars = monthlyBars([], games, 2026, now);
  assert.equal(bars.length, 12);
  assert.equal(bars.every((b) => b.ms === 0 && b.note === ''), true);
  assert.deepEqual(shares([], games, periods(2026, now)), []);
  assert.equal(playMonths([], games), 0);
});

test('firstMonths gives the earliest month per game and nothing without sessions', () => {
  const list = [s('a', at(2026, 2, 3, 10), 1), s('a', at(2025, 10, 3, 10), 1), s('b', at(2026, 1, 1, 10), 1)];
  assert.deepEqual(firstMonths(list, games), { a: '2025-11', b: '2026-02' });
});

test('the first session month gets a note in the bar', () => {
  const bars = monthlyBars([s('a', at(2026, 1, 3, 10), 1), s('b', at(2026, 1, 4, 10), 1), s('a', at(2026, 2, 3, 10), 1)], games, 2026, now);
  assert.equal(bars[1].note, 'Al first session. Beta first session');
  assert.equal(bars[2].note, '');
});

test('periods for the current year in March crosses into last year', () => {
  const p = periods(2026, now);
  assert.equal(p.now.label, 'Jan to Mar');
  assert.equal(p.before.label, 'Oct to Dec');
  assert.equal(p.before.from, at(2025, 9, 1));
  assert.equal(p.before.to, at(2026, 0, 1));
  assert.equal(p.now.to, at(2026, 3, 1));
});

test('periods for a past year is Oct to Dec against Jul to Sep', () => {
  const p = periods(2025, now);
  assert.equal(p.now.label, 'Oct to Dec');
  assert.equal(p.before.label, 'Jul to Sep');
  assert.equal(p.now.to, at(2026, 0, 1));
  assert.equal(periods(2027, now).now.label, 'Oct to Dec');
});

const ps = periods(2026, now); // now Jan to Mar, before Oct to Dec
const sample = [
  s('a', at(2025, 10, 5, 10), 6), s('b', at(2025, 10, 6, 10), 4), // before: a 60, b 40
  s('a', at(2026, 0, 5, 10), 3), s('b', at(2026, 1, 6, 10), 3), s('c', at(2026, 2, 6, 10), 4), // now: a 30, b 30, c 40
];

test('shares sum to about 100 and carry delta and isNew', () => {
  const rows = shares(sample, games, ps);
  assert.equal(rows.length, 3);
  for (const k of ['before', 'now']) {
    const sum = rows.reduce((a, r) => a + (r[k] || 0), 0);
    assert.ok(sum >= 99 && sum <= 101, `${k} ${sum}`);
  }
  const [a, b, c] = rows;
  assert.deepEqual([a.before, a.now, a.delta, a.isNew], [60, 30, -30, false]);
  assert.deepEqual([b.before, b.now, b.delta], [40, 30, -10]);
  assert.deepEqual([c.before, c.now, c.delta, c.isNew], [0, 40, null, true]);
});

test('delta chips: up, down and under one point', () => {
  assert.deepEqual(deltaChip({ delta: 12, isNew: false }), { text: '12 points up' });
  assert.deepEqual(deltaChip({ delta: -3, isNew: false }), { text: '3 points down' });
  assert.deepEqual(deltaChip({ delta: 0, isNew: false }), { text: 'No change' });
  assert.deepEqual(deltaChip({ delta: null, isNew: true }), { text: 'New', strong: true });
  assert.equal(deltaChip({ delta: null, isNew: false }), null);
});

test('a period with no play is null and has no delta', () => {
  const rows = shares([s('a', at(2026, 0, 5, 10), 3)], games, ps);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].before, null);
  assert.equal(rows[0].now, 100);
  assert.equal(rows[0].delta, null);
  assert.equal(rows[0].isNew, false);
  const only = shares([s('a', at(2025, 10, 5, 10), 3)], games, ps);
  assert.equal(only[0].now, null);
});

test('games with no time in either period are left out', () => {
  const rows = shares([s('a', at(2026, 0, 5, 10), 3), s('b', at(2024, 0, 5, 10), 3)], games, ps);
  assert.deepEqual(rows.map((r) => r.game.id), ['a']);
});

test('sessions are clipped to the period', () => {
  const rows = shares([s('a', at(2025, 11, 31, 23), 2), s('b', at(2026, 0, 1, 0), 1)], games, ps);
  const a = rows.find((r) => r.game.id === 'a');
  assert.equal(a.before, 100);
  assert.equal(a.now, 50);
});

test('moved: sorted by absolute change, capped at three, nothing under 5 points', () => {
  const g = (id) => ({ id, name: id });
  const rows = [
    { game: g('w'), before: 50, now: 52, delta: 2, isNew: false },
    { game: g('x'), before: 10, now: 20, delta: 10, isNew: false },
    { game: g('y'), before: 40, now: 20, delta: -20, isNew: false },
    { game: g('z'), before: 0, now: 8, delta: null, isNew: true },
    { game: g('v'), before: 30, now: 20, delta: -10, isNew: false },
    { game: g('u'), before: null, now: 50, delta: null, isNew: false },
  ];
  const out = moved(rows);
  assert.deepEqual(out.map((o) => o.game.id), ['y', 'x', 'v']); // tie x/v by game order
  assert.equal(out[0].text, 'y went from 40% to 20% of your play time.');
  assert.deepEqual(moved(rows, 5).map((o) => o.game.id), ['y', 'x', 'v', 'z']);
  assert.equal(moved(rows, 5)[3].text, 'z is new. It took 8% of your play time.');
  assert.deepEqual(moved([rows[0]]), []);
  assert.deepEqual(moved([]), []);
});

test('playMonths counts months with play', () => {
  assert.equal(playMonths([s('a', at(2026, 0, 5, 10), 1), s('b', at(2026, 0, 6, 10), 1)], games), 1);
  assert.equal(playMonths([s('a', at(2026, 0, 5, 10), 1), s('b', at(2026, 1, 6, 10), 1)], games), 2);
});
