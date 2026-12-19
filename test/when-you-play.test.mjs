import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unionStretches, heat, commonStart, typical, noteText, cellText, startText, shade } from '../src/whenYouPlay.js';

const MIN = 60_000, HOUR = 3_600_000;
const at = (d, h, m = 0) => new Date(2026, 5, d, h, m).getTime(); // juni 2026: 1. er mandag
const s = (start, end, game = 'g') => ({ game, start, end });
const sum = (g) => g.flat().reduce((a, b) => a + b, 0);

test('unionStretches joins overlapping and touching sessions, keeps separate ones, leaves input alone', () => {
  const input = [s(at(1, 20), at(1, 21), 'b'), s(at(1, 18), at(1, 19)), s(at(1, 18, 30), at(1, 19, 30), 'b'), s(at(1, 19, 30), at(1, 19, 45))];
  const copy = JSON.parse(JSON.stringify(input));
  assert.deepEqual(unionStretches(input), [{ start: at(1, 18), end: at(1, 19, 45) }, { start: at(1, 20), end: at(1, 21) }]);
  assert.deepEqual(input, copy);
  assert.deepEqual(unionStretches([]), []);
  assert.deepEqual(unionStretches(undefined), []);
  assert.deepEqual(unionStretches([null, s(5, 5), s(9, 3), { start: 'x', end: 1 }]), []);
  assert.deepEqual(unionStretches([s(0, 10), s(2, 4)]), [{ start: 0, end: 10 }]);
});

test('Maya M22: a minute counts once on Home, each game alone keeps its own', () => {
  const genshin = s(at(1, 19), at(1, 20), 'genshin'); // 18:00-20:00 med 18:00-19:00 borte, etter kuttet
  const hsr = s(at(1, 18, 30), at(1, 19, 30), 'hsr');
  const both = heat([genshin, hsr]);
  assert.equal(both.total, 90 * MIN);
  assert.equal(both.grid[0][18], 30 * MIN);
  assert.equal(both.grid[0][19], 60 * MIN);
  assert.equal(heat([genshin]).total, 60 * MIN);
  assert.equal(heat([genshin]).grid[0][19], 60 * MIN);
  assert.equal(heat([hsr]).total, 60 * MIN);
  assert.equal(heat([hsr]).grid[0][18], 30 * MIN);
  assert.equal(heat([hsr]).grid[0][19], 30 * MIN);
});

test('heat splits a session over hours and midnight, and cuts at from', () => {
  const a = heat([s(at(1, 20, 30), at(1, 21, 30))]);
  assert.equal(a.grid[0][20], 30 * MIN);
  assert.equal(a.grid[0][21], 30 * MIN);
  const b = heat([s(at(1, 23, 30), at(2, 0, 30))]); // man 23:30 til tir 00:30
  assert.equal(b.grid[0][23], 30 * MIN);
  assert.equal(b.grid[1][0], 30 * MIN);
  const c = heat([s(at(1, 20), at(1, 22))], at(1, 21));
  assert.equal(c.total, HOUR);
  assert.equal(c.grid[0][20], 0);
  assert.equal(c.grid[0][21], HOUR);
});

test('heat top day and busiest three hour window', () => {
  const h = heat([s(at(6, 20), at(6, 23)), s(at(1, 10), at(1, 11))]); // lørdag 20-23
  assert.equal(h.topDay, 5);
  assert.equal(h.topHour, 20);
  assert.equal(h.max, HOUR);
  assert.equal(h.total, 4 * HOUR);
  const wrap = heat([s(at(1, 23), at(2, 2))]); // vindu som går over midnatt
  assert.equal(wrap.topHour, 23);
});

test('heat with no sessions has null tops and zero total', () => {
  for (const x of [[], undefined]) {
    const h = heat(x);
    assert.equal(h.total, 0);
    assert.equal(h.max, 0);
    assert.equal(h.topDay, null);
    assert.equal(h.topHour, null);
    assert.equal(h.grid.length, 7);
    assert.ok(h.grid.every((r) => r.length === 24));
  }
  assert.equal(heat([s(at(1, 20), at(1, 21))], at(30, 0)).topDay, null);
  assert.equal(sum(heat([]).grid), 0);
});

const len = (day, hour, minutes) => s(at(day, hour), at(day, hour) + minutes * MIN);

test('commonStart: the most frequent cell wins', () => {
  const list = [len(1, 20, 60), len(8, 20, 60), len(15, 20, 60), len(2, 9, 60), len(9, 9, 60)];
  assert.deepEqual(commonStart(list), { day: 0, hour: 20, count: 3 });
});

test('commonStart: a tie goes to more play time in the cell', () => {
  const list = [len(1, 8, 30), len(8, 8, 30), len(2, 18, 60), len(9, 18, 60), len(3, 12, 30)];
  assert.deepEqual(commonStart(list), { day: 1, hour: 18, count: 2 });
});

test('commonStart: a tie in count and time goes to the earliest cell from Monday 00:00', () => {
  const list = [len(2, 18, 30), len(9, 18, 30), len(1, 8, 30), len(8, 8, 30), len(3, 12, 30)];
  assert.deepEqual(commonStart(list), { day: 0, hour: 8, count: 2 });
  assert.deepEqual(commonStart(list.reverse()), { day: 0, hour: 8, count: 2 });
});

test('commonStart: fewer than five stretches give null, stretches before from are not counted', () => {
  const four = [len(1, 20, 60), len(2, 20, 60), len(3, 20, 60), len(4, 20, 60)];
  assert.equal(commonStart(four), null);
  assert.equal(commonStart([]), null);
  assert.equal(commonStart(undefined), null);
  const six = [...four, len(5, 20, 60), len(6, 20, 60)];
  assert.notEqual(commonStart(six), null);
  assert.notEqual(commonStart(six, at(2, 0)), null); // fem igjen
  assert.equal(commonStart(six, at(3, 0)), null); // fire igjen
});

test('commonStart counts overlapping sessions of two games as one stretch', () => {
  const list = [len(1, 20, 60), { ...len(1, 20, 60), game: 'b' }, len(2, 20, 60), len(3, 20, 60), len(4, 20, 60)];
  assert.equal(commonStart(list), null); // fire strekk, ikke fem
});

test('typical: odd count gives the middle, even count the mean of the middle two, four give null', () => {
  assert.equal(typical([len(1, 20, 10), len(2, 20, 50), len(3, 20, 20), len(4, 20, 90), len(5, 20, 30)]), 30 * MIN);
  assert.equal(typical([len(1, 20, 10), len(2, 20, 50), len(3, 20, 20), len(4, 20, 90), len(5, 20, 30), len(6, 20, 40)]), 35 * MIN);
  assert.equal(typical([len(1, 20, 10), len(2, 20, 50), len(3, 20, 20), len(4, 20, 90)]), null);
  assert.equal(typical([]), null);
  assert.equal(typical(undefined), null);
});

test('typical only counts stretches that start inside the range', () => {
  const list = [len(1, 20, 600), len(2, 20, 10), len(3, 20, 20), len(4, 20, 30), len(5, 20, 40), len(6, 20, 50)];
  assert.equal(typical(list, at(2, 0)), 30 * MIN);
  assert.equal(typical(list, at(3, 0)), null);
});

test('text helpers', () => {
  assert.equal(noteText({ topDay: 5, topHour: 20 }), 'Mostly Saturdays, 20:00 to 23:00');
  assert.equal(noteText({ topDay: 0, topHour: 23 }), 'Mostly Mondays, 23:00 to 02:00');
  assert.equal(noteText({ topDay: null, topHour: null }), '');
  assert.equal(noteText(null), '');
  assert.equal(cellText(5, 20, 80 * MIN), 'Sat 20:00 to 21:00 \u00b7 1h 20m played');
  assert.equal(cellText(5, 20, 0), 'Sat 20:00 to 21:00 \u00b7 No play');
  assert.equal(cellText(0, 23, 0), 'Mon 23:00 to 00:00 \u00b7 No play');
  assert.equal(cellText(0, 9, 5 * MIN), 'Mon 09:00 to 10:00 \u00b7 5m played');
  assert.equal(startText({ day: 5, hour: 20, count: 3 }), 'Sat 20:00');
  assert.equal(startText(null), 'Unknown');
});

test('shade maps the busiest cell to 1 and keeps small cells visible', () => {
  assert.equal(shade(4, 4), 1);
  assert.ok(Math.abs(shade(1, 4) - (0.18 + 0.82 * 0.5)) < 1e-9);
  assert.ok(shade(1, 1000) > 0.18);
});
