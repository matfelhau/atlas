const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanAttempt, cleanTargets, cleanLog, applyTarget } = require('../electron/endgame-log.cjs');

const teams = { a: ['a', 'b', 'b'], empty: [] };
const apply = (all, action, at = 10) => applyTarget(all, ['g'], 'g', action, at, teams);
const attempt = (won, slot = 'a') => ({ attempt: { id: 't10', slot, won, note: 'x'.repeat(121) } });

test('target actions preserve runs and other games, including colliding timestamps', () => {
  const runs = [{ raw: 42 }];
  const all = { g: { runs }, other: { runs: [1], targets: [] } };
  const a = apply(all, { add: '  Challenge ' });
  const b = apply(a, { add: 'Again' });
  assert.deepEqual(b.g.targets.map(t => [t.id, t.name]), [['t10', 'Challenge'], ['t11', 'Again']]);
  assert.equal(b.g.runs, runs);
  assert.deepEqual(b.other, all.other);
  assert.deepEqual(apply(b, { remove: 't11' }), a);
  assert.deepEqual(cleanLog(all).g, { runs, targets: [] });
  assert.deepEqual(all.g, { runs });
  for (const bad of [{ add: ' ' }, { remove: 't12' }, { undo: 't10' }, { add: 'X', undo: 't10' },
    attempt(false, 'missing'), attempt(false, 'constructor'), attempt('yes')]) assert.equal(apply(a, bad), null);
  assert.equal(applyTarget(a, ['g'], 'x', { add: 'x' }, 1, teams), null);
});

test('snapshot is independent, win locks attempts and undo reopens', () => {
  const a = apply({}, { add: 'Test' });
  const b = apply(a, attempt(false));
  const c = apply(b, attempt(true, 'empty'));
  const [fail, win] = c.g.targets[0].attempts;
  assert.deepEqual(fail, { at: 10, won: false, team: ['a','b',null,null], note: 'x'.repeat(120) });
  assert.notEqual(fail.team, teams.a);
  assert.deepEqual(win.team, [null,null,null,null]);
  assert.equal(apply(c, attempt(false)), null);
  assert.deepEqual(apply(c, { undo: 't10' }), b);
  assert.deepEqual(apply(b, { undo: 't10' }), a);
  assert.equal(apply(c, { remove: 't10' }).g.targets.length, 0);
  assert.deepEqual(cleanLog(JSON.parse(JSON.stringify(c))), c);
});

test('clock rollback cannot insert a win before a failure and break undo', () => {
  const failed = apply(apply({}, { add: 'Test' }), attempt(false), 3);
  assert.equal(apply(failed, attempt(true), 2), null);
  const won = apply(failed, attempt(true), 3);
  assert.deepEqual(won.g.targets[0].attempts.map(a => [a.at, a.won]), [[3, false], [3, true]]);
  assert.deepEqual(apply(won, { undo: 't10' }), failed);
});

test('cleaning and both caps', () => {
  const row = { id: 't10', name: 'X', attempts: [{ at: 2, won: true }, { won: false }, { at: 1, won: false }] };
  assert.equal(cleanAttempt({ at: -1, won: false }), null);
  const cleaned = cleanTargets([row, row, { ...row, id: 'bad' }]);
  assert.equal(cleaned.length, 1);
  assert.deepEqual(cleaned[0].attempts.map(a => a.at), [1, 2]);
  let state = {};
  for (let i = 0; i < 20; i++) state = apply(state, { add: 'Test' });
  assert.equal(apply(state, { add: 'Over' }), null);
  state.g.targets[0].attempts = Array(200).fill({ at: 5, won: false });
  assert.equal(apply(state, attempt(true)), null);
});
