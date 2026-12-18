// Bell filter groups (spec 126): electron/notifygroups.cjs. Spec 129 (checkin) joins these groups later; spec 104 (livestream) uses the existing version type.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../electron/notifygroups.cjs');
const N = require('../electron/notify.cjs');

test('the table is valid for every notification type: at most six filters, All first, each type in exactly one group', () => {
  assert.deepEqual(G.problems(N.TYPES), []);
  assert.deepEqual(G.ids(), ['all', 'play', 'resets', 'versions', 'scanner']);
  assert.ok(G.GROUPS.length <= G.MAX_FILTERS);
});

test('groups hold the types from the spec', () => {
  const by = Object.fromEntries(G.GROUPS.map(([id, , types]) => [id, types]));
  assert.equal(by.all, null);
  assert.deepEqual(by.play, ['session', 'stamina']);
  assert.deepEqual(by.resets, ['reset', 'cooldown', 'checkin']);
  assert.deepEqual(by.versions, ['wish', 'version', 'events']);
  assert.deepEqual(by.scanner, ['scan', 'check']);
  assert.deepEqual(G.GROUPS.map(([, label]) => label), ['All', 'Play', 'Resets', 'Versions', 'Scanner']);
});

test('groupOf finds the one group of a type, and null for an unknown one', () => {
  for (const t of N.TYPES) assert.ok(G.groupOf(t), `${t} has a group`);
  assert.equal(G.groupOf('cooldown'), 'resets');
  assert.equal(G.groupOf('reset'), 'resets');
  assert.equal(G.groupOf('stamina'), 'play');
  assert.equal(G.groupOf('events'), 'versions');
  assert.equal(G.groupOf('check'), 'scanner');
  assert.equal(G.groupOf('nope'), null);
  assert.equal(G.groupOf(undefined), null);
});

test('matches: All shows everything, a group only its types, an unknown filter acts like All', () => {
  for (const t of N.TYPES) assert.equal(G.matches('all', t), true);
  assert.equal(G.matches('resets', 'cooldown'), true);
  assert.equal(G.matches('resets', 'session'), false);
  assert.equal(G.matches('play', 'session'), true);
  assert.equal(G.matches('scanner', 'cooldown'), false);
  assert.equal(G.matches('nope', 'session'), true);
  assert.equal(G.matches(undefined, 'session'), true);
});

test('every type is in exactly one group, never in two filters', () => {
  for (const t of N.TYPES) assert.equal(G.GROUPS.filter(([, , l]) => l && l.includes(t)).length, 1, t);
});

test('problems reports a type in no group, a type in two groups, too many filters and a bad first filter', () => {
  const g = (...rows) => rows.map(([id, types]) => [id, id, types]);
  assert.match(G.problems(['a', 'b'], g(['all', null], ['x', ['a']]))[0], /type b is in 0 groups/);
  assert.match(G.problems(['a'], g(['all', null], ['x', ['a']], ['y', ['a']]))[0], /type a is in 2 groups/);
  const seven = g(['all', null], ['b', ['a']], ['c', []], ['d', []], ['e', []], ['f', []], ['g', []]);
  assert.ok(G.problems(['a'], seven).some((p) => /more than 6/.test(p)));
  assert.ok(G.problems(['a'], g(['x', ['a']])).some((p) => /first filter/.test(p)));
  assert.ok(G.problems(['a'], g(['all', null], ['x', ['a']], ['x', []])).some((p) => /unique/.test(p)));
  assert.ok(G.problems(['a'], []).length > 0);
});
