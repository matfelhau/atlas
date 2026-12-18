import test from 'node:test';
import assert from 'node:assert/strict';
import { statusOf, storyRows, toggle, kpis, missing, SHOWS } from '../src/story.js';

const chars = ['Ben', 'Ana', 'Dan', 'Cy', 'Eve'].map(name => ({ id: name, name }));
const quests = ['Ana', 'Ben', 'Dan', 'Cy', 'Ben'].map((char, i) => ({ char, id: String(i), parts: 2, kind: i === 4 ? 'hangout' : 'story' }));
const entry = (done, locked = false) => ({ done, locked, at: 3, src: 'manual' });
const story = { 0: entry(2), 1: entry(1), 2: entry(2, true) };

test('part chips jump to a count or undo the last one, lock overrides done', () => {
  assert.deepEqual([toggle(0, 2), toggle(2, 2), toggle(3, 1)], [2, 1, 1]);
  assert.deepEqual([entry(2, true), entry(2), entry(1), undefined].map(e => statusOf(quests[0], e)), ['locked', 'done', 'started', 'none']);
});

test('sort within status by name, filter, keep multiple quests per character', () => {
  const rows = show => storyRows(quests, story, chars, show);
  assert.deepEqual(SHOWS, ['all', 'open', 'done', 'story', 'hangout']);
  assert.deepEqual(SHOWS.map(s => rows(s).map(r => r.id).join('')), ['14320', '1432', '0', '1320', '4']);
  assert.deepEqual(kpis(rows()), { done: 1, total: 5, locked: 1, started: 1 });
  assert.equal(missing(quests, chars), 1);
  assert.equal(missing([], chars), 5);
  assert.deepEqual(storyRows([], null, chars), []);
});
