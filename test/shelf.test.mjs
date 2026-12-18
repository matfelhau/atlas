import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { effective, columns, suggestion, railGames, filterComing, waitingUntil } from '../src/shelf.js';
import { statusLines } from '../src/home.js';

const require = createRequire(import.meta.url);
const all = require('../electron/games/index.cjs');
const DAY = 86_400_000;
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const g = (id) => ({ id, name: id.toUpperCase() });
const games = [g('a'), g('b'), g('c'), g('d')];
const sess = (game, daysAgo, len = 3_600_000) => ({ game, start: NOW - daysAgo * DAY - len, end: NOW - daysAgo * DAY });
const st = (shelf, sessions = []) => ({ games, shelf, sessions });
const ids = (list) => list.map((x) => x.id);

test('no entry is Main', () => assert.equal(effective(undefined, games[0], [], NOW), 'main'));
test('unknown status is Main', () => assert.equal(effective({ status: 'x', at: 1 }, games[0], [], NOW), 'main'));

test('waiting: before, on and after until; no date stays', () => {
  const e = (until) => ({ status: 'waiting', at: 1, until });
  assert.equal(effective(e('2026-12-19'), games[0], [], NOW), 'waiting');
  assert.equal(effective(e('2026-12-18'), games[0], [], NOW), 'main');
  assert.equal(effective(e('2026-12-17'), games[0], [], NOW), 'main');
  assert.equal(effective(e(undefined), games[0], [], NOW), 'waiting');
});

test('break: older session stays, newer session returns to Main', () => {
  const e = { status: 'break', at: NOW - 5 * DAY };
  assert.equal(effective(e, games[0], [sess('a', 6)], NOW), 'break');
  assert.equal(effective(e, games[0], [{ game: 'a', start: NOW - DAY, end: NOW - DAY + 1000 }], NOW), 'main');
  assert.equal(effective(e, games[0], [sess('b', 1)], NOW), 'break', 'other game does not count');
});

test('dropped, side and main never change by themselves', () => {
  const s = [sess('a', 0)];
  assert.equal(effective({ status: 'dropped', at: 1 }, games[0], s, NOW), 'dropped');
  assert.equal(effective({ status: 'side', at: 1 }, games[0], s, NOW), 'side');
  assert.equal(effective({ status: 'main', at: 1 }, games[0], s, NOW), 'main');
});

test('suggestion at 13 and 14 days; none without sessions', () => {
  assert.equal(suggestion(st({}, [sess('a', 13)]), NOW), null);
  const s = suggestion(st({}, [sess('a', 14)]), NOW);
  assert.equal(s.game.id, 'a');
  assert.equal(s.days, 14);
  assert.equal(suggestion(st({}), NOW), null);
});

test('suggestion: first game in order, only Main or Side, one at a time', () => {
  const sessions = [sess('a', 30), sess('b', 20), sess('c', 40)];
  assert.equal(suggestion(st({ a: { status: 'break', at: NOW - DAY } }, sessions), NOW).game.id, 'b');
  assert.equal(suggestion(st({ a: { status: 'side', at: 1 } }, sessions), NOW).game.id, 'a');
  assert.equal(suggestion(st({ a: { status: 'dropped', at: 1 }, b: { status: 'waiting', at: 1 }, c: { status: 'break', at: NOW - DAY } }, sessions), NOW), null);
});

test('kept newer than the last session hides the suggestion, older does not', () => {
  const sessions = [sess('a', 20)];
  assert.equal(suggestion(st({ a: { status: 'main', at: 1, kept: NOW - DAY } }, sessions), NOW), null);
  assert.equal(suggestion(st({ a: { status: 'main', at: 1, kept: NOW - 25 * DAY } }, sessions), NOW).game.id, 'a');
});

test('rail: Main first, then favourite order; Side shown; others hidden', () => {
  const shelf = { a: { status: 'side', at: 1 }, c: { status: 'break', at: 1 }, d: { status: 'dropped', at: 1 } };
  assert.deepEqual(ids(railGames(games, shelf, [], [], [], null, NOW)), ['b', 'a']);
  assert.deepEqual(ids(railGames(games, {}, [], ['c', 'a'], [], null, NOW)), ['c', 'a', 'b', 'd']);
  assert.deepEqual(ids(railGames(games, { a: { status: 'side', at: 1 } }, [], ['a'], [], null, NOW)), ['b', 'c', 'd', 'a']);
});

test('rail: running game and open game are always shown', () => {
  const shelf = { c: { status: 'break', at: 1 }, d: { status: 'dropped', at: 1 } };
  assert.deepEqual(ids(railGames(games, shelf, [], [], ['c'], null, NOW)), ['a', 'b', 'c']);
  assert.deepEqual(ids(railGames(games, shelf, [], [], [], 'd', NOW)), ['a', 'b', 'd']);
});

test('filterComing per status', () => {
  const ev = ['a', 'b', 'c', 'd'].flatMap((game) => ['update', 'reset', 'banner-end', 'banner'].map((kind) => ({ game, kind })));
  const shelf = { b: { status: 'side', at: 1 }, c: { status: 'waiting', at: 1 }, d: { status: 'dropped', at: 1 } };
  const out = filterComing(ev, games, shelf, [], NOW);
  assert.equal(out.filter((e) => e.game === 'a').length, 4);
  assert.deepEqual(out.filter((e) => e.game === 'b').map((e) => e.kind), ['reset', 'banner-end']);
  assert.equal(out.some((e) => e.game === 'c' || e.game === 'd'), false);
  assert.deepEqual(filterComing([], games, shelf, [], NOW), []);
});

test('clear and faded: every status with and without play in 7 days', () => {
  for (const [status, clearIdle] of [['main', true], ['side', true], ['waiting', false], ['break', false], ['dropped', false]]) {
    const entry = status === 'main' ? undefined : { status, at: NOW - DAY, ...(status === 'waiting' ? { until: '2027-01-10' } : {}) };
    const idle = columns(st({ a: entry }, [sess('a', 10)]), NOW);
    assert.equal(idle.find((c) => c.status === status).games.find((x) => x.game.id === 'a').clear, clearIdle, `${status} idle`);
  }
  // Played in the last 7 days: Waiting is clear. Dropped stays dropped but is clear. A break with a newer session is Main.
  const w = columns(st({ a: { status: 'waiting', at: 1, until: '2027-01-10' } }, [sess('a', 2)]), NOW);
  assert.equal(w.find((c) => c.status === 'waiting').games[0].clear, true);
  const d = columns(st({ a: { status: 'dropped', at: 1 } }, [sess('a', 2)]), NOW);
  assert.equal(d.find((c) => c.status === 'dropped').games[0].clear, true);
});

test('columns: five groups, all Main with no shelf, card lines', () => {
  const c = columns(st(undefined, [sess('a', 2), sess('b', 10)]), NOW);
  assert.deepEqual(c.map((x) => x.status), ['main', 'side', 'waiting', 'break', 'dropped']);
  assert.equal(c[0].games.length, 4);
  assert.match(c[0].games[0].line1, /last 7 days$/);
  assert.match(c[0].games[0].line2, /^Last played /);
  assert.match(c[0].games[1].line1, /^Last played /);
  assert.equal(c[0].games[2].line1, 'Never played');
});

test('columns: waiting with and without date, dropped date', () => {
  const c = columns(st({ a: { status: 'waiting', at: 1 }, b: { status: 'waiting', at: 1, until: '2027-01-10' }, c: { status: 'dropped', at: NOW - DAY } }), NOW);
  const w = c.find((x) => x.status === 'waiting').games;
  assert.equal(w[0].line1, 'Date unknown');
  assert.match(w[1].line1, /^Update on 10 Jan$/);
  assert.match(c.find((x) => x.status === 'dropped').games[0].line1, /^Dropped 17 Dec$/);
});

test('columns: empty games and missing state', () => {
  assert.deepEqual(columns({ games: [] }, NOW).map((x) => x.games.length), [0, 0, 0, 0, 0]);
  assert.equal(columns(null, NOW).length, 5);
  assert.equal(suggestion(null, NOW), null);
});

test('waitingUntil gives a date for a game with known patches, null without', () => {
  const hsr = all.find((x) => x.id === 'hsr');
  assert.match(waitingUntil(hsr, NOW), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(waitingUntil({ id: 'x' }, NOW), null);
});

test('statusLines skips games that are not Main or Side', () => {
  const state = { games, sessions: [], shelf: { b: { status: 'break', at: 1 }, c: { status: 'dropped', at: 1 }, d: { status: 'side', at: 1 } }, stamina: {}, checklist: {} };
  assert.deepEqual(statusLines(state, NOW).map((l) => l.game.id), ['a', 'd']);
});
