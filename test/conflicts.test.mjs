// Conflict marker for open PRs (scripts/collab/conflicts.mjs, docs/COLLAB.md §13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changes, LABEL } from '../scripts/collab/conflicts.mjs';

const pr = (number, mergeable_state, labels = []) => ({ number, mergeable_state, labels });

test('marks newly conflicting PRs once', () => {
  assert.deepEqual(changes([pr(1, 'dirty'), pr(2, 'dirty', [LABEL]), pr(3, 'clean')]), { add: [1], remove: [] });
});

test('unmarks PRs that merge cleanly again, also when only behind or with red checks', () => {
  assert.deepEqual(changes([pr(1, 'clean', [LABEL]), pr(2, 'unstable', [LABEL]), pr(3, 'behind', [LABEL])]), { add: [], remove: [1, 2, 3] });
});

test('leaves PRs alone while GitHub has not decided yet', () => {
  assert.deepEqual(changes([pr(1, 'unknown', [LABEL]), pr(2, 'unknown')]), { add: [], remove: [] });
  assert.deepEqual(changes([]), { add: [], remove: [] });
});
