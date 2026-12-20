// Spec 215: Start and Skip on a promoted game while a hidden game is the round's active one. The calls are run through the
// real main-side round logic and validators (electron/round.cjs), so this proves the IPC accepts them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '../electron/round.cjs';
import { todayList, roundActions } from '../src/home.js';

const reset = { hour: 4, utcOffset: 1 };
const game = (id) => ({ id, name: id, short: id, processes: [`${id}.exe`], checklist: { reset, daily: [{ id: 'd1', label: 'Task' }], weekly: [] } });
const NOW = new Date(2026, 11, 18, 21, 5).getTime();

// Same dispatch as ipcMain 'round' in main.cjs, using the shared validators.
function ipc(round, [action, id]) {
  if (action === 'launch') return { ok: R.canLaunch(round, id), round };
  if (action === 'skip') return R.canSkip(round, id) ? { ok: true, round: R.skip(round, NOW, id ?? undefined, new Set()) } : { ok: false, round };
  return { ok: false, round };
}

function setup() {
  const round = R.start(['hsr', 'genshin'], new Set(), NOW);
  delete round.launch;
  const state = { games: [game('hsr'), game('genshin')], shelf: { hsr: { status: 'break' } }, sessions: [], checklist: { checks: {}, days: [] }, settings: { roundOrder: ['hsr', 'genshin'], gamePaths: { genshin: 'C:\\g\\genshin.exe' } }, round };
  return { state, round };
}

test('Start on the promoted game is rejected by main without the blocker skip', () => {
  const { state, round } = setup();
  const d = todayList(state, {}, NOW);
  assert.deepEqual(d.round.blockers, ['hsr']);
  assert.equal(d.games[0].round.canStart, true);
  assert.equal(ipc(round, ['launch', 'genshin']).ok, false);
});

test('roundActions skips hidden blockers before Start, and main accepts every step', () => {
  const { state, round } = setup();
  const d = todayList(state, {}, NOW);
  const acts = roundActions('launch', 'genshin', d.round.blockers);
  assert.deepEqual(acts, [['skip', 'hsr'], ['launch', 'genshin']]);
  let r = round;
  for (const a of acts) { const x = ipc(r, a); assert.equal(x.ok, true, a.join(' ')); r = x.round; }
});

test('roundActions for Skip: blockers first, then the shown game', () => {
  const { state, round } = setup();
  const acts = roundActions('skip', 'genshin', todayList(state, {}, NOW).round.blockers);
  assert.deepEqual(acts, [['skip', 'hsr'], ['skip', 'genshin']]);
  let r = round;
  for (const a of acts) { const x = ipc(r, a); assert.equal(x.ok, true); r = x.round; }
});

test('without blockers the call is sent as is', () => {
  assert.deepEqual(roundActions('launch', 'genshin', []), [['launch', 'genshin']]);
});
