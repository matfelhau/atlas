import test from 'node:test';
import assert from 'node:assert/strict';
import { yearWeeks, weeklyTracks, milestones, monthAgo, heatLevel } from '../src/timeline.js';

const H = 3600_000;
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const sess = (game, start, hours) => ({ game, start, end: start + hours * H });

test('yearWeeks: weeks start Monday and cover the whole year', () => {
  const w = yearWeeks(2026); // 1. jan 2026 er torsdag
  assert.equal(w[0].from, at(2025, 12, 29, 0));
  assert.equal(new Date(w[0].from).getDay(), 1);
  assert.ok(w.at(-1).to > at(2026, 12, 31, 12));
  assert.ok(w.every((x, i) => i === 0 || x.from === w[i - 1].to));
  assert.deepEqual(yearWeeks(NaN), []);
  assert.deepEqual(yearWeeks(2026.5), []);
});

test('weeklyTracks: week 53 exists (2026 has 53 Monday-weeks) and receives Dec 28-31', () => {
  const w = yearWeeks(2026);
  assert.equal(w.length, 53);
  const r = weeklyTracks([sess('a', at(2026, 12, 30), 2)], 2026);
  assert.equal(r.tracks[0].weeks[52], 2 * H);
  assert.equal(r.tracks[0].total, 2 * H);
});

test('weeklyTracks: empty and bad input', () => {
  assert.deepEqual(weeklyTracks([], 2026).tracks, []);
  assert.equal(weeklyTracks([], 2026).weeks.length, 53);
  assert.deepEqual(weeklyTracks(null, 2026).tracks, []);
  assert.deepEqual(weeklyTracks([{ game: 'a', start: NaN, end: 5 }], 2026).tracks, []);
  assert.deepEqual(weeklyTracks([], 1).weeks, []);
});

test('weeklyTracks: sessions are clipped at local year boundaries', () => {
  const s = sess('a', at(2025, 12, 31, 22), 4); // 22:00 -> 02:00
  const y25 = weeklyTracks([s], 2025).tracks[0];
  const y26 = weeklyTracks([s], 2026).tracks[0];
  assert.equal(y25.total, 2 * H);
  assert.equal(y26.total, 2 * H);
  assert.equal(y26.weeks[0], 2 * H);
});

test('weeklyTracks: a session across Monday midnight is split between weeks', () => {
  const s = sess('a', at(2026, 3, 1, 23), 3); // sondag 23:00 -> mandag 02:00
  const t = weeklyTracks([s], 2026).tracks[0];
  const nonzero = t.weeks.map((ms, i) => [i, ms]).filter(([, ms]) => ms);
  assert.equal(nonzero.length, 2);
  assert.equal(nonzero[0][1], 1 * H);
  assert.equal(nonzero[1][1], 2 * H);
  assert.equal(nonzero[1][0], nonzero[0][0] + 1);
});

test('weeklyTracks: multiple games sorted by total, demo ignored with real data', () => {
  const r = weeklyTracks([sess('a', at(2026, 5, 4), 1), sess('b', at(2026, 5, 5), 3), { ...sess('c', at(2026, 5, 6), 9), demo: true }], 2026);
  assert.deepEqual(r.tracks.map((t) => t.game), ['b', 'a']);
  assert.equal(r.tracks[0].max, 3 * H);
  const demoOnly = weeklyTracks([{ ...sess('c', at(2026, 5, 6), 9), demo: true }], 2026);
  assert.equal(demoOnly.tracks.length, 1);
});

test('heatLevel: 0 when empty, 4 at the max', () => {
  assert.equal(heatLevel(0, 10), 0);
  assert.equal(heatLevel(5, 0), 0);
  assert.equal(heatLevel(10, 10), 4);
  assert.equal(heatLevel(1, 100), 1);
});

const games = [{ id: 'g', name: 'Genshin Impact', short: 'Genshin', patches: { known: [['5.0', '2026-03-10'], ['4.8', '2025-12-31'], ['x', 'bad']] } }];

test('milestones: all kinds, filtered to the year, sorted', () => {
  const state = {
    games,
    notes: { '2026-02-01': ' First note ', '2026-13-45': '', '2025-12-31': 'old', '2026-06-01': '   ' },
    achievements: [{ id: 'a1', title: 'Marathon', done: true, at: at(2026, 4, 2) }, { id: 'a2', title: 'Nope', done: false, at: at(2026, 4, 3) }, { id: 'a3', title: 'NoDate', done: true, at: null }],
    collection: [{ name: 'Furina', gameId: 'g', at: at(2026, 3, 10, 3), month: '2026-03' }, { name: 'Est', gameId: 'g', month: '2026-07' }, { name: 'Unknown', gameId: 'g', month: null }],
  };
  const m = milestones(state, 2026);
  assert.deepEqual(m.map((x) => x.label), ['First note', 'Genshin 5.0', 'Furina', 'Marathon', 'Est']);
  assert.equal(m.find((x) => x.label === 'Est').est, true);
  assert.deepEqual(m.map((x) => x.at), [...m.map((x) => x.at)].sort((a, b) => a - b));
  assert.deepEqual(milestones(state, 2025).map((x) => x.label), ['Genshin 4.8', 'old']);
});

test('milestones: empty and bad input', () => {
  assert.deepEqual(milestones({}, 2026), []);
  assert.deepEqual(milestones(undefined, 2026), []);
  assert.deepEqual(milestones({ games }, NaN), []);
  assert.deepEqual(milestones({ notes: { '2026-01-01': 5 } }, 2026), []);
});

test('monthAgo: 30 days back, played, note and milestones that day', () => {
  const now = at(2026, 12, 18);
  const state = {
    sessions: [sess('g', at(2026, 11, 18, 20), 2), sess('h', at(2026, 11, 18, 10), 1), sess('g', at(2026, 11, 19), 5)],
    notes: { '2026-11-18': 'Cleared floor 12' },
    games: [{ id: 'g', name: 'G', patches: { known: [['1', '2026-11-18']] } }],
  };
  const r = monthAgo(state, now);
  assert.equal(r.day, '2026-11-18');
  assert.deepEqual(r.played, [{ game: 'g', ms: 2 * H }, { game: 'h', ms: 1 * H }]);
  assert.equal(r.total, 3 * H);
  assert.equal(r.note, 'Cleared floor 12');
  assert.equal(r.milestones.length, 1);
});

test('monthAgo: on the 31st and across a leap day', () => {
  assert.equal(monthAgo({}, at(2026, 12, 31)).day, '2026-12-01');
  assert.equal(monthAgo({}, at(2026, 3, 31)).day, '2026-03-01');
  assert.equal(monthAgo({}, at(2024, 3, 30)).day, '2024-02-29'); // skuddag
  assert.equal(monthAgo({}, at(2026, 1, 15)).day, '2025-12-16'); // over årsskiftet
});

test('monthAgo: empty day, late-night now and bad input', () => {
  const r = monthAgo({}, at(2026, 12, 18, 23));
  assert.deepEqual(r.played, []);
  assert.equal(r.note, null);
  assert.equal(r.total, 0);
  assert.equal(monthAgo({}, NaN), null);
});

test('showMonthAgo: only on the current year', async () => {
  const { showMonthAgo } = await import('../src/timeline.js');
  const now = new Date(2026, 11, 18, 12).getTime();
  assert.equal(showMonthAgo(2026, now), true);
  assert.equal(showMonthAgo(2022, now), false);
  assert.equal(showMonthAgo(2027, now), false);
});
