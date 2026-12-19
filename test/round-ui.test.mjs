// Daily round (spec 147): rows and text in src/round.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as U from '../src/round.js';
import { gameDay } from '../src/checklist.js';
import R from '../electron/round.cjs';

const reset = { hour: 4, utcOffset: 1 };
const game = (id, extra = {}) => ({ id, name: id.toUpperCase(), short: id, processes: [`${id}.exe`], checklist: { reset, daily: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `d${n}`, label: `Task ${n}` })), weekly: [] }, ...extra });
const NOW = new Date(2026, 11, 18, 21, 5).getTime();
const base = (extra = {}) => ({
  games: [game('genshin'), game('hsr'), game('zzz'), game('petit', { checklist: undefined })],
  shelf: { zzz: { status: 'break' } },
  sessions: [], pins: { favourites: [] }, checklist: { checks: {}, days: [] }, settings: { roundOrder: [], gamePaths: {} }, ...extra,
});

test('default order skips games on break and games without a checklist', () => {
  const ids = U.defaultOrder(base(), NOW);
  assert.ok(!ids.includes('zzz'), 'break');
  assert.ok(!ids.includes('petit'), 'no checklist');
  assert.ok(ids.includes('genshin') && ids.includes('hsr'));
});

test('roundOrder wins over the default and unknown ids are dropped', () => {
  const s = base({ settings: { roundOrder: ['zzz', 'nope', 'hsr', 'zzz', 'petit'], gamePaths: {} } });
  assert.deepEqual(U.order(s, NOW), ['zzz', 'hsr']);
});

test('idle rows show tasks left, a path flag and no tasks list', () => {
  const s = base({ settings: { roundOrder: ['genshin', 'hsr'], gamePaths: { genshin: 'C:\\g\\genshin.exe' } } });
  const rows = U.roundRows(s, NOW);
  assert.deepEqual(rows.map((r) => r.game.id), ['genshin', 'hsr']);
  assert.equal(rows[0].status, 'idle');
  assert.equal(rows[0].text, '7 tasks left');
  assert.equal(rows[0].pathKnown, true);
  assert.equal(rows[1].pathKnown, false);
  assert.deepEqual(rows[0].tasks, []);
  assert.equal(rows[0].canStart, false);
});

test('tasks left text: one task, none left', () => {
  const g = game('genshin', { checklist: { reset, daily: [{ id: 'd1', label: 'A' }], weekly: [] } });
  const s = base({ games: [g], settings: { roundOrder: ['genshin'], gamePaths: {} } });
  assert.equal(U.roundRows(s, NOW)[0].text, '1 task left');
  const done = { ...s, checklist: { checks: { genshin: { d1: gameDay(NOW, reset) } }, days: [] } };
  assert.equal(U.roundRows(done, NOW)[0].text, 'No tasks left');
});

test('the running game shows at most 5 open dailies, then a count of the rest', () => {
  const round = R.start(['genshin', 'hsr'], new Set(['genshin']), NOW);
  const s = base({ round, settings: { roundOrder: [], gamePaths: {} } });
  const [g, h] = U.roundRows(s, NOW);
  assert.equal(g.status, 'running');
  assert.equal(g.tasks.length, 5);
  assert.equal(g.more, 2);
  assert.equal(h.status, 'pending');
  assert.deepEqual([h.tasks.length, h.more], [0, 0], 'only the current game lists its tasks');
});

test('canStart needs a known path and an unfinished round; done rows show the clock and minutes', () => {
  let round = R.start(['genshin', 'hsr'], new Set(), NOW);
  const paths = { hsr: 'C:\\g\\hsr.exe' };
  let rows = U.roundRows(base({ round, settings: { roundOrder: [], gamePaths: paths } }), NOW);
  assert.equal(rows[0].canStart, false, 'no path');
  round = R.skip(round, NOW);
  rows = U.roundRows(base({ round, settings: { roundOrder: [], gamePaths: paths } }), NOW);
  assert.equal(rows[1].canStart, true);
  const doneRound = { ...round, games: [{ id: 'genshin', status: 'done', seenAt: NOW - 18 * 60e3, lastSeen: NOW, misses: 2 }, { id: 'hsr', status: 'pending', seenAt: null, lastSeen: null, misses: 0 }] };
  const allChecked = { checks: { genshin: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`d${n}`, gameDay(NOW, reset)])) }, days: [] };
  rows = U.roundRows(base({ round: doneRound, checklist: allChecked }), NOW);
  assert.equal(rows[0].text, 'Done 21:05 · 18m');
  assert.equal(rows[0].closed, false);
});

test('Maya M27: a game closed with tasks left reads "Closed · N left", not Done, and the round still moves on', () => {
  const round = { ...R.start(['genshin', 'hsr'], new Set(), NOW), games: [{ id: 'genshin', status: 'done', seenAt: NOW - 18 * 60e3, lastSeen: NOW, misses: 2 }, { id: 'hsr', status: 'current', seenAt: null, lastSeen: null, misses: 0 }] };
  const six = { checks: { genshin: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`d${n}`, gameDay(NOW, reset)])) }, days: [] };
  let rows = U.roundRows(base({ round, checklist: six }), NOW);
  assert.equal(rows[0].status, 'done');
  assert.equal(rows[0].closed, true);
  assert.equal(rows[0].text, 'Closed · 1 task left');
  assert.equal(rows[1].status, 'current', 'the next game is still next');
  rows = U.roundRows(base({ round }), NOW);
  assert.equal(rows[0].text, 'Closed · 7 tasks left');
  assert.deepEqual(rows[0].tasks, [], 'nothing is ticked or listed for a closed game');
});

test('a round from another day is ignored', () => {
  const round = R.start(['genshin'], new Set(), NOW - 2 * 86400e3);
  const rows = U.roundRows(base({ round, settings: { roundOrder: ['genshin', 'hsr'], gamePaths: {} } }), NOW);
  assert.deepEqual(rows.map((r) => r.status), ['idle', 'idle']);
});

test('summary sums only done games; the text reads as the spec says', () => {
  const round = { startedAt: NOW, day: 'x', endedAt: new Date(2026, 11, 18, 21, 40).getTime(), games: [
    { id: 'a', status: 'done', seenAt: 0, lastSeen: 30 * 60e3 }, { id: 'b', status: 'done', seenAt: 0, lastSeen: 22 * 60e3 },
    { id: 'c', status: 'skipped', seenAt: 0, lastSeen: 99 * 60e3 }] };
  assert.deepEqual(U.summary(round), { games: 2, ms: 52 * 60e3, endedAt: round.endedAt });
  assert.equal(U.summaryText(round), 'Round finished 21:40. 2 games, 52m played.');
  assert.equal(U.summaryText({ ...round, games: [round.games[0]] }), 'Round finished 21:40. 1 game, 30m played.');
  assert.equal(U.summary(null).games, 0);
});

test('clock and minutes helpers', () => {
  assert.equal(U.clock(new Date(2026, 11, 18, 7, 3).getTime()), '07:03');
  assert.equal(U.clock(NaN), '');
  assert.equal(U.minutes(18 * 60e3), '18m');
  assert.equal(U.minutes(0), '0m', 'no play time stays zero (Codex on #301)');
  assert.equal(U.minutes(20e3), '1m', 'any play time shows at least 1m');
  assert.equal(U.minutes(65 * 60e3), '1h 05m');
});

test('edit order: move and the list of included games first', () => {
  assert.deepEqual(U.moveId(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  const same = ['a', 'b'];
  assert.equal(U.moveId(same, 'a', -1), same);
  assert.equal(U.moveId(same, 'b', 1), same);
  assert.equal(U.moveId(same, 'x', 1), same);
  const list = U.editList(base(), ['hsr']);
  assert.deepEqual(list.map((e) => `${e.id}:${e.on}`), ['hsr:true', 'genshin:false', 'zzz:false']);
});

test('Codex on #301: skipping every game reports 0 games, 0m played', () => {
  let round = R.start(['genshin', 'hsr'], new Set(), NOW);
  round = R.skip(round, NOW + 30e3);
  round = R.skip(round, NOW + 60e3);
  assert.ok(round.endedAt);
  assert.equal(U.summaryText(round), `Round finished ${U.clock(round.endedAt)}. 0 games, 0m played.`);
});
