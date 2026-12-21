import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PLAN } from '../src/games/genshin-plan.js';
import { capLevel, capNeed, queue, allocate, waiting, capKpis, capNotes } from '../src/capItem.js';

const id = '42';
const a = { enka: 12, talents: [{ name: 'Boost' }], cons: [null, null, { desc: 'Boost' }],
  costs: { talent: { lvl7: [], lvl8: [[42, 2]], lvl9: [[42, 1]] } } };
const details = { characters: { a, b: { costs: { talent: { lvl7: [] } } } } };
const step = { id: 'first', char: 'a', kind: 'talent', slot: 0, from: 6, to: 8 };
const ready = { ...step, id: 'second', from: 7 };
const plan = [step, { ...step, to: 7 }, { ...step, from: 4 }, ready];

test('configured material exists, levels and amounts follow cost data', () => {
  const data = createRequire(import.meta.url)('../src/data/genshin-details.json');
  assert.equal(data.materials[PLAN.capItem.id].name, PLAN.capItem.label);
  assert.equal(capLevel(details, 'a', id), 8);
  for (const char of ['b', 'missing']) assert.equal(capLevel(details, char, id), null);
  assert.equal(capNeed(step, details, id), 2);
  assert.equal(capNeed({ ...step, to: 9 }, details, id), 3);
  for (const item of [plan[1], { ...step, kind: 'level' }, { ...step, slot: 4 }]) assert.equal(capNeed(item, details, id), 0);
  assert.equal(capNeed(plan[2], details, id), null);
});

test('queue retains order and prices only the levels before the item', () => {
  const rows = queue(plan, details, id, (part, d) => {
    assert.equal(d, details);
    assert.deepEqual(part, plan[1]);
    return { resin: 40 };
  });
  assert.deepEqual(rows.map(r => [r.id, r.need, r.ready, r.before]), [['first', 2, false, 40], ['second', 2, true, 0]]);
  assert.equal(queue([step], details, id, () => ({ unknown: true }))[0].before, null);
});

test('allocation uses the remaining count once; a missing count has no verdict', () => {
  const rows = [{ need: 2 }, { need: 1 }];
  const check = have => allocate(rows, have).map(r => [r.state, r.short]);
  assert.deepEqual(check(null), [['none', 0], ['none', 0]]);
  assert.deepEqual(check(0), [['short', 2], ['short', 1]]);
  assert.deepEqual(check(1), [['short', 1], ['short', 1]]);
  assert.deepEqual(check(2), [['covered', 0], ['short', 1]]);
  assert.deepEqual(check(3), [['covered', 0], ['covered', 0]]);
});

test('waiting uses base levels, excludes unscanned characters and keeps a real zero', () => {
  const count = chars => waiting([{ id: 'a' }, { id: 'b' }], { chars }, details, id);
  assert.deepEqual(count({}), { talents: null, read: 0 });
  assert.deepEqual(count({ 12: { talents: [10, 7, 1], cons: 3 } }), { talents: 2, read: 1 });
  assert.deepEqual(count({ 12: { talents: [6, 8, 1] } }), { talents: 0, read: 1 });
});

test('totals distinguish missing, zero and surplus, notes explain omissions', () => {
  assert.deepEqual(capKpis([], details, id, null), { have: null, planned: 0, unknown: 0, toFind: null });
  const totals = capKpis(plan, details, id, 0);
  assert.deepEqual(totals, { have: 0, planned: 4, unknown: 1, toFind: 4 });
  assert.equal(capKpis(plan, details, id, 5).toFind, 0);
  assert.deepEqual(capNotes(totals, { read: 0 }), ['1 planned step has no cost data and is not counted.', 'No scanned builds yet, so waiting talents are not counted.']);
  assert.deepEqual(capNotes({ unknown: 2 }, { read: 2 }), ['2 planned steps have no cost data and are not counted.']);
  assert.deepEqual(capNotes({ unknown: 0 }, { read: 1 }), []);
});

test('missing talent reads stay unknown, partial reads and legacy skills retain known slots', async () => {
  const { baseLevels } = await import('../src/capItem.js');
  const char = { ...a, skillOrder: [11, 12, 13] };
  const builds = build => ({ chars: { 12: build } });
  for (const build of [{ level: 90 }, { talents: [0, null, 0] }, { skills: {} }]) {
    assert.equal(baseLevels(builds(build), char), null);
    assert.deepEqual(waiting([{ id: 'a' }], builds(build), details, id), { read: 0, talents: null });
  }
  assert.deepEqual(baseLevels(builds({ talents: [9, null, 6] }), char), [9, null, 6]);
  assert.deepEqual(baseLevels(builds({ skills: { 11: 9, 13: 6 } }), char), [9, null, 6]);
  assert.deepEqual(waiting([{ id: 'a' }], builds({ talents: [7, null, 6] }), details, id), { read: 1, talents: 1 });
});
