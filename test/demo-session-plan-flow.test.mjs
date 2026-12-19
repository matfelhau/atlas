// Busy day (spec 144), Codex on #280: suggest → start → save → reopen in demo mode must not keep the sample minutes 8/4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { suggest, start, todayPlan, progress } from '../src/sessionPlan.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const SessionPlan = require('../electron/sessionplan.cjs');

const reset = { hour: 4, utcOffset: 1 };
const game = { id: 'genshin', features: ['sessions'], checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }] } };
const games = [game];
const NOW = Date.UTC(2026, 11, 17, 18, 40);

// What main does on set-session-plan, then what the next launch shows.
const save = (stored, value) => SessionPlan.applySessionPlan(stored, games, 'genshin', demo.stripDemoSessionPlan(value, stored, 'genshin', true));
const reopen = (stored) => ({ ...stored, ...demo.withDemoData({ sessionPlan: stored }, true, NOW).sessionPlan });

test('starting the suggested sample plan saves the tasks without the sample minutes', () => {
  const shown = demo.withDemoData({}, true, NOW).sessionPlan.genshin;
  const s = suggest(game, shown, {}, NOW);
  assert.equal(s.source, 'template');
  assert.deepEqual(s.items.map((i) => i.minutes), [8, 4], 'the demo shows the sample minutes');
  const started = start(game, shown, s.items, {}, NOW);
  const stored = save({}, started);
  assert.ok(stored?.genshin, 'the started plan is saved');
  assert.equal(stored.genshin.template, undefined, 'sample template is not saved');
  const after = reopen(stored).genshin;
  const plan = todayPlan(game, after, NOW);
  assert.deepEqual(plan.items.map((i) => i.id), ['commissions', 'resin'], 'the tasks stay in today\'s plan');
  assert.deepEqual(plan.items.map((i) => i.minutes), [undefined, undefined], 'no sample minutes after reload');
  assert.equal(progress(game, plan, {}, NOW).minutes, null);
});

test('minutes the user typed themselves survive the same flow', () => {
  const shown = demo.withDemoData({}, true, NOW).sessionPlan.genshin;
  const items = suggest(game, shown, {}, NOW).items.map((i) => (i.id === 'resin' ? { ...i, minutes: 10 } : i));
  const stored = save({}, start(game, shown, items, {}, NOW));
  const plan = todayPlan(game, reopen(stored).genshin, NOW);
  assert.deepEqual(plan.items.map((i) => i.minutes), [8, 10], 'an edited list is the user\'s own: nothing is stripped');
  assert.deepEqual(stored.genshin.template.map((i) => i.minutes), [8, 10], 'an edited template is the user\'s own and kept');
});
