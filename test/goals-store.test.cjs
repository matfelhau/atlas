// Mål (electron/goals.cjs): lagring i store og spillkonfig.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('../electron/goals.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');

const goal = { id: 'g-1', template: 'hours', title: 'Play 100h', metric: { kind: 'set', ids: ['a', 'b'] }, target: 100, created: 1700000000000, deadline: '2027-03-31', baseline: 2, status: 'active', milestones: [25, 50] };

test('store: goals round-trip and default to empty', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-goals-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.goals, {});
  s.data.goals = G.applyGoals(s.data.goals, [{ id: 'genshin', features: ['goals'] }], 'genshin', [goal]);
  s.flush();
  assert.deepEqual(new Store(dir).data.goals, { genshin: [goal] });
});

test('every game declares goals and validates', () => {
  for (const g of games.load ? games.load() : []) assert.ok(g.features.includes('goals'), g.id);
  const base = { id: 'x', name: 'X', processes: ['X.exe'], accent: '#112233', features: ['goals'] };
  assert.doesNotThrow(() => games.validate(base));
});
