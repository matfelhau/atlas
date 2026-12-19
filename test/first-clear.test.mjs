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
