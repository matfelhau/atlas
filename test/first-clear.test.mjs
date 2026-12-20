import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCleared, summary, changedText, attemptTitle, slotChoices } from '../src/firstClear.js';

const row = (day, won, team) => ({ at: new Date(2026, 11, day, 12).getTime(), won, team });
const fail = row(16, false, ['a','b',null,null]);
const win = row(17, true, ['b','c']);
const sum = (...attempts) => summary({ attempts });

test('only the first win and earlier local dates count', () => {
  assert.deepEqual(sum(), { attempts: 0, days: 0, fail: null, win: null, changed: null });
  assert.equal(isCleared({ attempts: [fail] }), false);
  assert.equal(isCleared({ attempts: [win] }), true);
  assert.equal(sum(fail).fail, fail);
  assert.equal(sum(win).fail, null);
  assert.deepEqual(sum(row(15,false,[]),fail,fail,win,fail), {
    attempts: 4, days: 3, fail, win, changed: { in: ['c'], out: ['a'] },
  });
  assert.deepEqual(sum(fail,row(17,true,['b','a'])).changed, { in: [], out: [] });
  assert.equal(sum(fail,row(17,true,[null])).changed, null);
});

test('comparison copy, dates and slot titles', () => {
  const name = id => id.toUpperCase();
  assert.equal(changedText(null,name), 'Unknown. One of the two attempts has no saved team.');
  assert.equal(changedText({ in: [], out: [] },name), 'Same four characters as the last failed attempt.');
  assert.equal(changedText(sum(fail,win).changed,name), 'In: C. Out: A.');
  assert.equal(changedText({ in: ['a','b'], out: ['c','d'] },name), 'In: A, B. Out: C, D.');
  assert.equal(attemptTitle(6,fail), 'Attempt 6 · 16 Dec');
  assert.deepEqual(slotChoices({ groups: [{ title: 'Pair', slots: [{ key:'a',title:'One' },{ key:'b',title:'Two' }] },
    { title:'Solo', slots:[{ key:'c' }] }] }), [{key:'a',label:'Pair: One'},{key:'b',label:'Pair: Two'},{key:'c',label:'Solo'}]);
});

test('target edits are local for samples, first add starts clean, and sample teams never enter attempts', async () => {
  const { createTargetSync } = await import('../src/firstClear.js');
  const game = { id: 'test', firstClearSlots: ['one'] };
  const sample = { id: 't0', name: 'Demo', attempts: [win] };
  let state = { games: [game], endgameLog: { test: { runs: [], targets: [sample] } },
    endgameTargetsDemo: ['test'], teams: { test: { one: ['demo'] } }, sampleTeams: { test: true } };
  const writes = [];
  const sync = createTargetSync((id, value) => { writes.push(value); return true; }, fn => { state = fn(state); });
  assert.ok(await sync(state, 'test', { undo: 't0' }));
  assert.deepEqual(writes, []);
  assert.ok(await sync(state, 'test', { add: 'Personal' }));
  assert.deepEqual(state.endgameTargetsDemo, []);
  assert.deepEqual(state.endgameLog.test.targets.map(t => t.name), ['Personal']);
  // A reply alone cannot make the local clock's ID safe to edit.
  const pending = state.endgameLog.test.targets[0];
  assert.equal(await sync(state, 'test', { remove: pending.id }), false);
  state.endgameLog.test.targets = [{ id: 't100', name: pending.name, attempts: [] }];
  const attempt = { id: 't100', won: false, slot: 'one', note: 'Try' };
  assert.ok(await sync(state, 'test', { attempt }));
  assert.deepEqual(state.endgameLog.test.targets[0].attempts[0].team, [null,null,null,null]);
  assert.deepEqual(writes, [{ add: 'Personal' }, { attempt }]);
});

test('refusal reverts the optimistic target without undoing a concurrent run', async () => {
  const { createTargetSync } = await import('../src/firstClear.js');
  let state = { games: [{ id: 'test', firstClearSlots: ['one'] }], endgameLog: { test: { targets: [], runs: [] } } };
  let resolve;
  const sync = createTargetSync(() => new Promise(done => { resolve = done; }), fn => { state = fn(state); });
  const pending = sync(state, 'test', { add: 'Personal' });
  assert.equal(state.endgameLog.test.targets.length, 1);
  assert.equal(await sync(state, 'test', { add: 'Double' }), false);
  state = { ...state, endgameLog: { test: { ...state.endgameLog.test, runs: [{ at: 5 }] } } };
  resolve(false);
  assert.equal(await pending, false);
  assert.deepEqual(state.endgameLog.test, { targets: [], runs: [{ at: 5 }] });
});
