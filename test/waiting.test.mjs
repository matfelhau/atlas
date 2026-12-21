// The Today signal (spec 167, shared with 168): src/waiting.js on top of the real doNow and checklist status.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitingByGame } from '../src/waiting.js';
import { doNow } from '../src/doNow.js';
import { applyCheck, overview } from '../src/checklist.js';

const reset = { hour: 4, utcOffset: 1 };
const game = (id, extra = {}) => ({ id, name: `Game ${id}`, short: id.toUpperCase(), checklist: { reset, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'Weekly boss', day: 1 }] }, ...extra });
const SUN = new Date(2026, 11, 20, 22).getTime(); // weekly resets Monday 04:00
const base = (o = {}) => ({ games: [game('genshin'), game('hsr')], checklist: { checks: {}, days: [] }, plan: {}, events: {}, eventFeed: {}, sessions: [], ...o });
// Any tick makes the app "not first run".
const ticked = (state, gameId, ids) => ({ ...state, checklist: ids.reduce((c, id) => applyCheck(c, state.games, gameId, id, true, SUN), state.checklist) });

test('rows are grouped per game in doNow order', () => {
  const state = ticked(base(), 'genshin', ['a']);
  const w = waitingByGame(state, {}, SUN);
  assert.equal(w.hidden, false);
  const rows = doNow(state, {}, SUN, Infinity).rows;
  for (const id of ['genshin', 'hsr']) assert.deepEqual(w.games[id].rows, rows.filter((r) => r.game === id));
});

test('dailyLeft is the open daily count of the one status source', () => {
  const state = ticked(base(), 'genshin', ['a']);
  const w = waitingByGame(state, {}, SUN);
  for (const row of overview(state.games, state.checklist, SUN).rows) {
    assert.equal(w.games[row.game.id].dailyLeft, row.daily.filter((i) => !i.done).length);
  }
});

test('one status (M36): every daily ticked, only a weekly row, no checklist, and the other game is unchanged', () => {
  const before = waitingByGame(ticked(base(), 'genshin', ['w']), {}, SUN);
  const after = waitingByGame(ticked(base(), 'genshin', ['w', 'a', 'b']), {}, SUN);
  assert.equal(after.games.genshin, undefined);
  assert.deepEqual(after.games.hsr, before.games.hsr);
  assert.equal(waitingByGame(ticked(base(), 'genshin', ['a', 'b']), {}, SUN).games.genshin.dailyLeft, null);
  const none = base({ games: [game('genshin'), { id: 'x', name: 'X' }] });
  assert.equal(waitingByGame(ticked(none, 'genshin', ['a']), {}, SUN).games.x, undefined);
});

test('first run, rest day, shelved game, sample pass and bad input give no entry', () => {
  assert.deepEqual(waitingByGame(base(), {}, SUN), { hidden: true, games: {} });
  assert.deepEqual(waitingByGame(undefined, {}, SUN), { hidden: true, games: {} });
  const sample = base({ passes: { genshin: { welkin: { last: '2027-01-01', days: [] } } }, passesDemo: ['genshin'] });
  assert.deepEqual(waitingByGame(sample, {}, SUN).games, {});
  assert.deepEqual(waitingByGame(ticked(base({ breaks: { rest: ['2026-12-20'] } }), 'genshin', ['a']), {}, SUN).games, {});
  const shelved = waitingByGame(ticked(base({ shelf: { hsr: { status: 'dropped', at: SUN - 1 } } }), 'genshin', ['a']), {}, SUN);
  assert.deepEqual(Object.keys(shelved.games), ['genshin']);
});

test('the day boundary: a tick no longer counts after the reset', () => {
  const state = ticked(base(), 'genshin', ['a', 'b', 'w']);
  assert.equal(waitingByGame(state, {}, new Date(2026, 11, 21, 3, 59).getTime()).games.genshin, undefined);
  assert.equal(waitingByGame(state, {}, new Date(2026, 11, 21, 4, 0).getTime()).games.genshin.dailyLeft, 2);
});
