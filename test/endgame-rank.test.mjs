import test from 'node:test';
import assert from 'node:assert/strict';
import { bestRun, scoreText, changeText } from '../src/endgameRank.js';

// Synthetic ordering, deliberately not alphabetical.
const ranks = Object.freeze(['Z', 'A', 'B']);
const run = fields => Object.freeze({ sure: true, stars: null, rank: null, score: null, depth: null, at: 1, ...fields });
function wins(a, b, order = ranks) {
  assert.equal(bestRun(Object.freeze([a, b]), order), a);
  assert.equal(bestRun(Object.freeze([b, a]), order), a);
}

test('stars, configured rank, score, depth and time break ties in that order', () => {
  wins(run({ stars: 2 }), run({ stars: 1, rank: 'Z', score: 50, at: 2 }));
  wins(run({ rank: 'Z' }), run({ rank: 'A', score: 50, at: 2 }));
  wins(run({ score: 21 }), run({ score: 20, depth: { stage: 9 }, at: 2 }));
  wins(run({ depth: { stage: 2 } }), run({ depth: { stage: 1 }, at: 2 }));
  wins(run({ score: 10, at: 2 }), run({ score: 10 }));
});

test('zero beats missing, unlisted ranks do not outrank known ones and there is no default rank order', () => {
  wins(run({ stars: 0 }), run({ rank: 'Z', at: 2 }));
  wins(run({ rank: 'B' }), run({ score: 30, at: 2 }));
  wins(run({ rank: 'B' }), run({ rank: '?', score: 30, at: 2 }));
  wins(run({ score: 0 }), run({ depth: { stage: 2 }, at: 2 }));
  wins(run({ depth: { act: 1 } }), run({ at: 2 }));
  const later = run({ rank: 'B', at: 2 });
  assert.equal(bestRun([run({ rank: 'Z' }), later]), later);
  assert.equal(bestRun([]), null);
});

test('legacy depths compare by floor then chamber, or act', () => {
  wins(run({ depth: { floor: 2, chamber: 1 } }), run({ depth: { floor: 1, chamber: 3 }, at: 2 }));
  wins(run({ depth: { floor: 2, chamber: 2 } }), run({ depth: { floor: 2, chamber: 1 }, at: 2 }));
  wins(run({ depth: { act: 2 } }), run({ depth: { act: 1 }, at: 2 }));
});

test('a sure run wins and an unsure-only group keeps the newest for review (spec 100)', () => {
  const unsure = run({ sure: false, stars: 5, rank: 'Z', score: 50, at: 2 });
  wins(run({ score: 0 }), unsure);
  wins(run({ sure: false, score: 0, at: 3 }), unsure);
});

test('scores and changes use English grouping and distinguish zero from missing', () => {
  assert.equal(scoreText(38420), '38,420');
  assert.equal(scoreText(0), '0');
  assert.equal(scoreText(99999999), '99,999,999');
  assert.equal(changeText(2150), '2,150 more than last cycle');
  assert.equal(changeText(-2150), '2,150 less than last cycle');
  assert.equal(changeText(0), 'Same as last cycle');
  for (const value of [null, undefined, NaN, Infinity, '0', 0.5, 100000000]) {
    assert.equal(scoreText(value), 'Unknown');
    assert.equal(changeText(value), '');
  }
  assert.equal(scoreText(-1), 'Unknown');
});
