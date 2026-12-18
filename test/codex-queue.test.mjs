// Codex queue refill (scripts/collab/codex-queue.mjs, docs/COLLAB.md §10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, isCodexTask, isFreeSpec } from '../scripts/collab/codex-queue.mjs';

const issue = (number, title, labels = []) => ({ number, title, labels: labels.map((name) => ({ name })), state: 'open' });
const codex = (n) => issue(n, `Spec ${n}: x`, ['owner:codex']);
const free = (n) => issue(n, `Spec ${n}: x`, ['enhancement']);

test('counts only real Codex tasks', () => {
  assert.equal(isCodexTask(codex(1)), true);
  assert.equal(isCodexTask(issue(2, 'Fix a bug', ['owner:codex', 'bug'])), true);
  assert.equal(isCodexTask(issue(210, 'Codex: next tasks', ['owner:codex'])), false);
  assert.equal(isCodexTask(issue(198, 'Wave G', ['owner:codex', 'blocked'])), false);
  assert.equal(isCodexTask(issue(256, 'Idea round 13 and handover', ['owner:codex'])), false);
  assert.equal(isCodexTask(issue(3, 'Spec 3', ['owner:claude'])), false);
});

test('free specs are unowned "Spec" issues, not spec-writing tasks or PRs', () => {
  assert.equal(isFreeSpec(free(5)), true);
  assert.equal(isFreeSpec(issue(6, 'Specs 1, 2 (write spec)', [])), false);
  assert.equal(isFreeSpec(issue(7, 'Spec 7: x (write spec)', [])), false);
  assert.equal(isFreeSpec(codex(8)), false);
  assert.equal(isFreeSpec(issue(9, 'Claude status', ['claude-status'])), false);
  assert.equal(isFreeSpec({ ...free(10), pull_request: {} }), false);
});

test('fills up to the target, oldest first, keeping two free specs for Claude', () => {
  const issues = [codex(1), codex(2), free(30), free(20), free(40), free(50)];
  const r = plan(issues, 4, 2);
  assert.deepEqual(r.take, [20, 30]);
  assert.equal(r.have, 2);
  assert.equal(r.low, false);
});

test('does nothing when the queue is full', () => {
  const issues = Array.from({ length: 10 }, (_, i) => codex(i + 1)).concat([free(50), free(60), free(70)]);
  assert.deepEqual(plan(issues).take, []);
});

test('reports low when there are not enough free specs', () => {
  const r = plan([codex(1), free(5), free(6), free(7)], 10, 2);
  assert.deepEqual(r.take, [5]);
  assert.equal(r.low, true);
  assert.deepEqual(plan([], 10, 2), { have: 0, free: 0, take: [], low: true });
});
