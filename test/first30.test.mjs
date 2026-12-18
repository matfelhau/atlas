process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstDay, curve, summary, ahead, milestones, defaultGame } from '../src/first30.js';

const H = 3_600_000;
const at = (iso) => new Date(iso).getTime();
// Local (Oslo) times, winter: UTC+1.
const D = (day, hh = 12, mm = 0) => new Date(2026, 10, day, hh, mm).getTime(); // November 2026
const play = (game, day, hh, hours) => ({ game, start: D(day, hh), end: D(day, hh) + hours * H });
const now = (day) => D(day, 20);

test('firstDay: earliest session at local midnight, null without sessions', () => {
  assert.equal(firstDay([], 'a'), null);
  assert.equal(firstDay([play('b', 1, 10, 1)], 'a'), null);
  assert.equal(firstDay([play('a', 5, 15, 1), play('a', 3, 23, 1), play('a', 4, 1, 1)], 'a'), D(3, 0));
  assert.equal(firstDay([{ game: 'a', start: D(3, 0, 30), end: D(3, 1) }], 'a'), D(3, 0));
});

test('firstDay ignores broken sessions', () => {
  assert.equal(firstDay([{ game: 'a', start: NaN, end: 1 }, { game: 'a', start: 5, end: 5 }], 'a'), null);
  assert.equal(firstDay(null, 'a'), null);
});

test('curve: one session, then two on one day', () => {
  assert.deepEqual(curve([play('a', 1, 10, 2)], 'a', now(1)), [{ day: 1, ms: 2 * H }]);
  assert.deepEqual(curve([play('a', 1, 10, 2), play('a', 1, 15, 1)], 'a', now(1)), [{ day: 1, ms: 3 * H }]);
  assert.deepEqual(curve([play('a', 1, 10, 2)], 'a', now(3)), [{ day: 1, ms: 2 * H }, { day: 2, ms: 2 * H }, { day: 3, ms: 2 * H }]);
  assert.deepEqual(curve([], 'a', now(3)), []);
});

test('curve: a session across midnight is split per day', () => {
  const s = { game: 'a', start: D(1, 23), end: D(2, 2) };
  assert.deepEqual(curve([s], 'a', now(2)), [{ day: 1, ms: H }, { day: 2, ms: 3 * H }]);
});

test('curve: stops at today inside 30 days, 30 points after, later sessions ignored', () => {
  const s = [play('a', 1, 10, 1), { game: 'a', start: D(1, 10) + 40 * 24 * H, end: D(1, 10) + 40 * 24 * H + H }];
  assert.equal(curve(s, 'a', now(12)).length, 12);
  const c = curve(s, 'a', now(1) + 60 * 24 * H);
  assert.equal(c.length, 30);
  assert.equal(c[29].ms, H);
});

test('curve: custom number of days and a daylight saving change keep whole days', () => {
  assert.equal(curve([play('a', 1, 10, 1)], 'a', now(20), 7).length, 7);
  // 25 Oct 2026 is 25 hours long in Oslo
  const s = [{ game: 'a', start: new Date(2026, 9, 24, 12).getTime(), end: new Date(2026, 9, 24, 13).getTime() }];
  assert.equal(curve(s, 'a', new Date(2026, 9, 26, 8).getTime()).length, 3);
});

test('summary: day number on day 1, 12, 30 and 45, and the done flag', () => {
  const s = [play('a', 1, 10, 1)];
  const day = (n) => D(1, 20) + (n - 1) * 24 * H;
  assert.equal(summary(s, 'a', day(1)).day, 1);
  assert.equal(summary(s, 'a', day(12)).day, 12);
  assert.equal(summary(s, 'a', day(30)).day, 30);
  assert.equal(summary(s, 'a', day(30)).done, false);
  assert.equal(summary(s, 'a', day(45)).day, 30);
  assert.equal(summary(s, 'a', day(45)).done, true);
  assert.equal(summary([], 'a', day(1)), null);
});

test('summary: per day, days played and longest gap', () => {
  const s = [play('a', 1, 10, 2), play('a', 2, 10, 2)];
  const r = summary(s, 'a', now(4));
  assert.equal(r.total, 4 * H);
  assert.equal(r.perDay, H);
  assert.equal(r.played, 2);
  assert.equal(r.longestGap, 2);
  assert.equal(summary(s, 'a', now(2)).longestGap, 0);
  const g3 = summary([play('a', 1, 10, 1), play('a', 5, 10, 1), play('a', 6, 10, 1)], 'a', now(6));
  assert.equal(g3.longestGap, 3);
  assert.equal(g3.played, 3);
});

test('summary: pace is null on day 6, a value on day 7, the real total on day 30', () => {
  const s = [play('a', 1, 10, 7)];
  assert.equal(summary(s, 'a', now(6)).pace, null);
  assert.equal(summary(s, 'a', now(7)).pace, 7 * H / 7 * 30);
  assert.equal(summary(s, 'a', now(29)).pace, 7 * H / 29 * 30);
  assert.equal(summary(s, 'a', now(30)).pace, 7 * H);
  assert.equal(summary(s, 'a', now(40)).pace, 7 * H);
});

test('ahead: ahead, behind, equal and null without another game', () => {
  const games = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  // a starts on day 10 and has played 3 hours by its day 2; b has 5 hours in its first two days
  const base = [play('b', 1, 10, 3), play('b', 2, 10, 2), play('b', 3, 10, 9)];
  const a = [play('a', 10, 10, 2), play('a', 11, 10, 3)];
  let r = ahead([...base, ...a], games, 'a', now(11));
  assert.equal(r.game.id, 'b');
  assert.equal(r.diff, 0);
  r = ahead([...base, ...a, play('a', 11, 14, 2)], games, 'a', now(11));
  assert.equal(r.diff, 2 * H);
  r = ahead([...base, { game: 'a', start: D(10, 10), end: D(10, 10) + H }], games, 'a', now(11));
  assert.equal(r.diff, -4 * H);
  assert.equal(ahead(a, games, 'a', now(11)), null);
  assert.equal(ahead([], games, 'a', now(11)), null);
});

test('ahead picks the other game with the highest total at the same day number', () => {
  const games = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const s = [play('a', 10, 10, 1), play('b', 1, 10, 2), play('c', 1, 10, 4)];
  assert.equal(ahead(s, games, 'a', now(10)).game.id, 'c');
});

const ms = (s, g, n) => Object.fromEntries(milestones(s, g, now(n)).map((m) => [m.id, m.day]));

test('milestones: a game with sessions reaches the first session on day 1', () => {
  assert.equal(ms([play('a', 1, 10, 1)], 'a', 1).first, 1);
  assert.deepEqual(milestones([], 'a', now(1)).map((m) => m.day), [null, null, null, null, null]);
  assert.deepEqual(milestones([play('a', 1, 10, 1)], 'a', now(1)).map((m) => m.label), ['First session', 'First 5 hours in a week', 'Played 7 days in a row', 'First 10 sessions', 'First 20 hours']);
});

test('milestones: 5 hours in a week reached and not reached', () => {
  assert.equal(ms([play('a', 1, 10, 3), play('a', 3, 10, 2)], 'a', 5).week5, 3);
  assert.equal(ms([play('a', 1, 10, 2), play('a', 3, 10, 2)], 'a', 5).week5, null);
});

test('milestones: 5 hours spread over 8 days does not count', () => {
  const s = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => play('a', d, 10, 0.625));
  assert.equal(ms(s, 'a', 8).week5, null);
  assert.equal(ms([...s, play('a', 8, 14, 0.7)], 'a', 8).week5, 8);
});

test('milestones: 7 days in a row, broken at 6 days', () => {
  const six = [1, 2, 3, 4, 5, 6].map((d) => play('a', d, 10, 1));
  assert.equal(ms(six, 'a', 10).streak7, null);
  assert.equal(ms([...six, play('a', 7, 10, 1)], 'a', 10).streak7, 7);
  const broken = [1, 2, 3, 5, 6, 7].map((d) => play('a', d, 10, 1));
  assert.equal(ms(broken, 'a', 10).streak7, null);
});

test('milestones: first 10 sessions', () => {
  const nine = Array.from({ length: 9 }, (_, i) => play('a', 1 + i, 10, 0.5));
  assert.equal(ms(nine, 'a', 12).sessions10, null);
  assert.equal(ms([...nine, play('a', 11, 10, 0.5)], 'a', 12).sessions10, 11);
  const sameDay = Array.from({ length: 10 }, (_, i) => play('a', 1, 8 + i, 0.5));
  assert.equal(ms(sameDay, 'a', 2).sessions10, 1);
});

test('milestones: first 20 hours', () => {
  assert.equal(ms([play('a', 1, 10, 19)], 'a', 5).hours20, null);
  assert.equal(ms([play('a', 1, 10, 10), play('a', 3, 10, 10)], 'a', 5).hours20, 3);
});

test('milestones: reached after day 30 is null', () => {
  const late = Array.from({ length: 10 }, (_, i) => play('a', i === 0 ? 1 : 1, 8 + i, 0.1));
  const s = [...late.slice(0, 9), { game: 'a', start: D(1, 10) + 30 * 24 * H, end: D(1, 10) + 30 * 24 * H + 25 * H }];
  const r = Object.fromEntries(milestones(s, 'a', D(1) + 60 * 24 * H).map((m) => [m.id, m.day]));
  assert.equal(r.sessions10, null);
  assert.equal(r.hours20, null);
  assert.equal(r.week5, null);
  assert.equal(r.first, 1);
});

test('defaultGame: newest first session wins, null without sessions', () => {
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(defaultGame([play('a', 1, 10, 1), play('b', 5, 10, 1), play('b', 2, 10, 1)], games), 'b');
  assert.equal(defaultGame([play('a', 9, 10, 1), play('b', 5, 10, 1)], games), 'a');
  assert.equal(defaultGame([], games), null);
  assert.equal(defaultGame([play('x', 1, 10, 1)], games), null);
});

test('defaultGame: time zone day boundary (Europe/Oslo)', () => {
  const games = [{ id: 'a' }, { id: 'b' }];
  // 23:30 UTC on 17 Dec is 00:30 on 18 Dec in Oslo, so a's day 1 is 18 Dec; b starts 23:00 UTC on 17 Dec too
  const a = { game: 'a', start: at('2026-12-17T23:30:00Z'), end: at('2026-12-18T00:30:00Z') };
  const b = { game: 'b', start: at('2026-12-17T22:30:00Z'), end: at('2026-12-17T23:00:00Z') };
  assert.equal(firstDay([a], 'a'), new Date(2026, 11, 18).getTime());
  assert.equal(firstDay([b], 'b'), new Date(2026, 11, 17).getTime());
  assert.equal(defaultGame([a, b], games), 'a');
  assert.equal(summary([b], 'b', at('2026-12-18T00:10:00Z')).day, 2);
});
