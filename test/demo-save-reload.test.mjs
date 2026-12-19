// Codex on #281: in demo mode the window must show the same savings and pulls right after a save as after a reload.
// "Reload" = main's save path (electron/demo.cjs strip + apply) and then the demo merge (withDemoData) again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { savingsAfterSave, savingsAfterPulls } from '../src/savings.js';
import { pullsAfterSave } from '../src/pulls.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const { applySavings } = require('../electron/savings.cjs');
const { applyPulls } = require('../electron/pulls.cjs');
const games = require('../electron/games/index.cjs');
const NOW = new Date(2026, 11, 19, 12).getTime();

// What main stores and what a reload then shows, from an empty store.
const shown = (data) => {
  const dd = demo.withDemoData(data, true, NOW);
  return { savings: dd.savings || data.savings || {}, pulls: dd.pulls || data.pulls || {}, pullsDemo: dd.pulls ? ['genshin'] : [] };
};
const mainSaveSavings = (data, value) => ({ ...data, savings: applySavings(data.savings, games, 'genshin', demo.stripDemoSavings(value)) });
const mainSavePulls = (data, value) => ({ ...data, pulls: applyPulls(data.pulls, games, 'genshin', demo.stripDemoPulls(value, data.pulls?.genshin, 'genshin', true) || {}) });

test('editing Extra from 1 to 12 on the demo reserve: the reserve is gone at once, as after reload', () => {
  const before = shown({});
  assert.equal(before.savings.genshin.demoReserve, true, 'the demo shows its reserve');
  const value = { ...before.savings.genshin, extra: 12 };
  const live = savingsAfterSave(before.savings, games, 'genshin', value);
  const reload = shown(mainSaveSavings({}, value)).savings;
  assert.deepEqual(live.genshin, reload.genshin);
  assert.equal(live.genshin.reserve, undefined);
  assert.equal(live.genshin.extra, 12);
});

test('a reserve the user typed is kept the same live and after reload', () => {
  const before = shown({});
  const value = { ...before.savings.genshin, reserve: 90, demoReserve: false };
  const live = savingsAfterSave(before.savings, games, 'genshin', value);
  assert.equal(live.genshin.reserve, 90);
  assert.deepEqual(live.genshin, shown(mainSaveSavings({}, value)).savings.genshin);
});

test('wallet 120 over demo pulls: demo pity and guarantee are dropped live, as after reload', () => {
  const before = shown({});
  assert.deepEqual(before.pullsDemo, ['genshin']);
  const value = { ...before.pulls.genshin, wallet: { currency: 120 } };
  const live = pullsAfterSave(before.pulls, games, 'genshin', value, true);
  const stored = mainSavePulls({}, value);
  const reload = shown(stored);
  assert.deepEqual(live.genshin, reload.pulls.genshin);
  assert.deepEqual(reload.pullsDemo, [], 'a reload shows the personal row');
  assert.equal(live.genshin.guaranteed?.character, undefined, 'no demo guarantee survives');
  // Then reserve 90: savings also match, so the odds read the same pulls state before and after reload.
  const savings = savingsAfterPulls(before.savings, live, 'genshin');
  const withReserve = savingsAfterSave(savings, games, 'genshin', { ...(savings.genshin || {}), reserve: 90 });
  const afterReserve = shown(mainSaveSavings(stored, { ...(savings.genshin || {}), reserve: 90 }));
  assert.deepEqual(withReserve.genshin, afterReserve.savings.genshin);
  assert.deepEqual(live.genshin, afterReserve.pulls.genshin);
});

test('without demo on screen, pulls are saved as typed', () => {
  const pulls = { genshin: { wallet: { currency: 300 } } };
  const value = { wallet: { currency: 480 }, pity: { character: 12 } };
  assert.deepEqual(pullsAfterSave(pulls, games, 'genshin', value, false), applyPulls(pulls, games, 'genshin', value));
});
