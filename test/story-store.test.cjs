const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanStory, setQuest, applyRead } = require('../electron/story.cjs');
const quests = [{ id: 'a', parts: 2 }, { id: 'b', parts: 3 }];
const row = { done: 1, locked: false, src: 'manual', at: 15 };
const data = { g: { a: row }, other: {} };
const set = (patch, game = 'g') => setQuest(data, ['g'], game, quests, { id: 'a', done: 1, locked: false, ...patch }, 20);

test('manual story updates preserve counts, other games and the input', () => {
  assert.deepEqual(set({ locked: true }).g.a, { ...row, locked: true, at: 20 });
  assert.deepEqual(set({ done: 0 }), { g: {}, other: {} });
  assert.equal(set({ id: 'b', done: 3 }).g.b.done, 3);
  assert.equal(data.g.a.at, 15);
  for (const patch of [{ id: 'x' }, { done: -1 }, { done: 3 }, { done: 0.5 }, { locked: 'true' }]) assert.equal(set(patch), null);
  assert.equal(set({}, 'unknown'), null);
});

test('cleanStory clamps excess counts, discards invalid entries and unknown quests', () => {
  assert.deepEqual(cleanStory({ x: row, a: { ...row, done: 7 }, b: null }, quests), { a: { ...row, done: 2 } });
  for (const bad of [{ done: -1 }, { locked: 1 }, { at: NaN }, { done: 0 }, { src: 'demo' }]) {
    assert.deepEqual(cleanStory({ a: { ...row, ...bad } }, quests), {});
  }
  assert.deepEqual(cleanStory(null, quests), {});
});

test('only confident increases update progress', () => {
  const read = (done, conf) => applyRead(data, ['g'], 'g', quests, { id: 'a', done, conf }, 25);
  assert.deepEqual(read(2, 70).all.g.a, { done: 2, locked: false, at: 25, src: 'scan' });
  for (const args of [[2, 69], [0, 99], [1, 80], [2, NaN]]) assert.equal(read(...args).all, data);
  assert.equal(read(3, 100), null);
});
