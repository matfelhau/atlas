import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rows, kpis, hoursToFinish, addable, defaultStatus } from '../src/played.js';

const H = 3_600_000;
const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const ses = (game, start, hrs) => ({ game, start, end: start + hrs * H });
const g = (id, name = id) => ({ id, name, icon: `${id}.png` });
const NOW = at(2026, 12, 18, 12);
const entry = (status, o = {}) => ({ status, finishedOn: null, rating: null, at: 1, ...o });

test('defaultStatus: Backlog with no sessions, Playing with sessions', () => {
  assert.equal(defaultStatus([], 'zzz'), 'backlog');
  assert.equal(defaultStatus([ses('hsr', 0, 1)], 'zzz'), 'backlog');
  assert.equal(defaultStatus([ses('zzz', 0, 1)], 'zzz'), 'playing');
});

test('hoursToFinish: before, on and after the finish day', () => {
  const s = [ses('zzz', at(2026, 5, 1, 10), 2), ses('zzz', at(2026, 5, 2, 10), 3), ses('zzz', at(2026, 5, 3, 10), 4), ses('hsr', at(2026, 5, 1, 10), 9)];
  assert.equal(hoursToFinish(s, 'zzz', '2026-05-02'), 5 * H);
  assert.equal(hoursToFinish(s, 'zzz', '2026-05-01'), 2 * H);
  assert.equal(hoursToFinish(s, 'zzz', '2026-05-03'), 9 * H);
});

test('hoursToFinish: a session across midnight on the finish day counts only up to midnight', () => {
  const s = [ses('zzz', at(2026, 5, 2, 22), 4)];
  assert.equal(hoursToFinish(s, 'zzz', '2026-05-02'), 2 * H);
  assert.equal(hoursToFinish(s, 'zzz', '2026-05-01'), null, 'a session that starts after the day is out');
});

test('hoursToFinish: no sessions, or no finish day, gives null', () => {
  assert.equal(hoursToFinish([], 'zzz', '2026-05-02'), null);
  assert.equal(hoursToFinish([ses('hsr', 0, 1)], 'zzz', '2026-05-02'), null);
  assert.equal(hoursToFinish([ses('zzz', 0, 1)], 'zzz', null), null);
});

const state = () => ({
  games: [g('a', 'Alpha'), g('b', 'Beta'), g('c', 'Gamma'), g('d', 'Delta'), g('e', 'Echo'), g('f', 'Foxtrot'), g('h', 'Hotel')],
  sessions: [ses('a', at(2026, 12, 1), 2), ses('b', at(2026, 12, 10), 3), ses('c', at(2026, 3, 1), 5), ses('d', at(2026, 6, 1), 6), ses('h', at(2026, 6, 1), 6)],
  played: {
    a: entry('playing'), b: entry('playing'),
    c: entry('finished', { finishedOn: '2026-03-02' }), d: entry('finished', { finishedOn: '2026-07-01' }),
    e: entry('backlog'), f: entry('backlog'), gone: entry('playing'),
  },
});

test('rows: Playing by last played, Finished by newest finish day, Backlog by name; missing games are left out', () => {
  const list = rows(state(), NOW);
  assert.deepEqual(list.map((r) => r.game.id), ['b', 'a', 'd', 'c', 'e', 'f']);
  assert.equal(list.some((r) => r.game.id === 'gone'), false);
  assert.equal(list.some((r) => r.game.id === 'h'), false, 'not in the log');
});

test('rows: Playing uses total time, Backlog without sessions is 0, finished with none is null', () => {
  const s = state();
  s.played.x = undefined;
  s.games.push(g('i', 'India'));
  s.played.i = entry('finished', { finishedOn: '2026-01-01' });
  const by = Object.fromEntries(rows(s, NOW).map((r) => [r.game.id, r]));
  assert.equal(by.b.ms, 3 * H);
  assert.equal(by.e.ms, 0);
  assert.equal(by.i.ms, null);
  assert.equal(by.e.last, 0);
  assert.equal(by.b.last, at(2026, 12, 10) + 3 * H);
});

test('rows: a Finished row counts time only up to the finish day', () => {
  const s = state();
  s.sessions.push(ses('c', at(2026, 4, 1), 10));
  const c = rows(s, NOW).find((r) => r.game.id === 'c');
  assert.equal(c.ms, 5 * H);
});

test('kpis: finished this year and last year, playing and backlog counts', () => {
  const s = state();
  s.played.c.finishedOn = '2025-03-02';
  const list = rows(s, NOW);
  const k = kpis(list, s.sessions, NOW);
  assert.equal(k.finished, 1);
  assert.equal(k.playing, 2);
  assert.equal(k.backlog, 2);
});

test('kpis: average skips unknown hours, and is null with none', () => {
  const s = state();
  s.games.push(g('i', 'India'));
  s.played.i = entry('finished', { finishedOn: '2026-01-01' });
  const k = kpis(rows(s, NOW), s.sessions, NOW);
  assert.equal(k.finished, 3);
  assert.equal(k.finishedMs, 11 * H);
  assert.equal(k.average, 5.5 * H);
  const none = kpis(rows({ ...s, played: { i: s.played.i } }, NOW), s.sessions, NOW);
  assert.equal(none.average, null);
  assert.equal(none.finishedMs, 0);
  assert.equal(kpis([], [], NOW).average, null);
});

test('kpis: share of all play time, with and without tracked time', () => {
  const s = state();
  const k = kpis(rows(s, NOW), s.sessions, NOW);
  assert.equal(k.share, Math.round((16 / 22) * 100));
  assert.equal(kpis(rows(s, NOW), [], NOW).share, null);
  assert.equal(kpis([], s.sessions, NOW).share, 0);
});

test('addable: all, some and none left', () => {
  const games = [g('a'), g('b')];
  assert.deepEqual(addable(games, {}).map((x) => x.id), ['a', 'b']);
  assert.deepEqual(addable(games, undefined).map((x) => x.id), ['a', 'b']);
  assert.deepEqual(addable(games, { a: {} }).map((x) => x.id), ['b']);
  assert.deepEqual(addable(games, { a: {}, b: {} }), []);
});
