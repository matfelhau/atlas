// Cross-review gate between Claude and Codex (scripts/collab/crossreview.mjs, docs/COLLAB.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, marker, codexVerdict, checksState, isSmall, needsCrossReview, headTime, SINCE, BIG_WAIT_H } from '../scripts/collab/crossreview.mjs';

const HEAD = '2026-12-18T10:00:00Z';
const at = (h) => new Date(Date.parse(HEAD) + h * 3600e3).toISOString();
const green = [
  { id: 1, name: 'Build and test', status: 'completed', conclusion: 'success' },
  { id: 2, name: 'QA (click-through, first run, performance, screenshots)', status: 'completed', conclusion: 'success' },
  { id: 3, name: 'Claude review', status: 'completed', conclusion: 'success' },
  { id: 4, name: 'Windows QA', status: 'completed', conclusion: 'success' },
];
const base = (over = {}) => ({
  pr: { additions: 40, deletions: 10, draft: false, mergeable_state: 'clean', head: { ref: 'claude/x' }, created_at: SINCE },
  labels: ['needs-review'],
  files: ['src/week.js', 'test/week.test.mjs'],
  runs: green,
  items: [],
  headAt: HEAD,
  now: at(1),
  ...over,
});
const codex = (over) => ({ kind: 'review', login: 'chatgpt-codex-connector[bot]', association: 'NONE', at: at(0.5), ...over });

test('marker reads explicit verdict lines', () => {
  assert.equal(marker('Codex review: approve'), 'approve');
  assert.equal(marker('**Codex review:** request changes\nmore'), 'request_changes');
  assert.equal(marker('Some text\nCodex review: Approved'), 'approve');
  assert.equal(marker('codex review is coming'), null);
  assert.equal(marker(''), null);
  assert.equal(marker(undefined), null);
});

test('PRs without the label, drafts, hold and .github changes are skipped', () => {
  assert.equal(decide(base({ labels: [], pr: { ...base().pr, head: { ref: 'codex/x' } } })).action, 'skip');
  assert.equal(decide(base({ pr: { ...base().pr, draft: true } })).action, 'skip');
  assert.equal(decide(base({ labels: ['needs-review', 'hold'] })).action, 'skip');
  assert.equal(decide(base({ files: ['.github/workflows/pr.yml'] })).action, 'skip');
});

test('waits while checks are missing, running or red', () => {
  assert.equal(checksState([]), 'pending');
  assert.equal(checksState(green.slice(0, 2)), 'pending');
  assert.equal(checksState([...green.slice(0, 2), { id: 3, name: 'Claude review', status: 'in_progress' }]), 'pending');
  assert.equal(checksState([...green, { id: 9, name: 'Claude review', status: 'completed', conclusion: 'failure' }]), 'failure');
  assert.equal(checksState(green), 'success');
  const items = [codex({ state: 'APPROVED' })];
  assert.deepEqual(decide(base({ runs: green.slice(0, 1), items })).action, 'wait');
});

test('a re-run that passes replaces an older failure', () => {
  assert.equal(checksState([{ id: 1, name: 'Claude review', status: 'completed', conclusion: 'failure' }, ...green.map((r) => ({ ...r, id: r.id + 10 }))]), 'success');
});

test('Codex approval merges, changes requested waits', () => {
  assert.equal(decide(base({ items: [codex({ state: 'APPROVED' })] })).action, 'merge');
  assert.equal(decide(base({ items: [codex({ state: 'COMMENTED', body: "Codex Review: Didn't find any major issues." })] })).action, 'merge');
  assert.equal(decide(base({ items: [{ kind: 'reaction', login: 'chatgpt-codex-connector[bot]', content: '+1', at: at(0.2) }] })).action, 'merge');
  assert.equal(decide(base({ items: [codex({ state: 'CHANGES_REQUESTED' })] })).action, 'wait');
  assert.equal(decide(base({ items: [codex({ state: 'COMMENTED', body: 'P1: this drops data' })] })).action, 'wait');
});

test('the newest verdict wins', () => {
  const items = [codex({ state: 'COMMENTED', body: 'P1: bug', at: at(0.2) }), codex({ state: 'COMMENTED', body: 'Codex review: approve', at: at(0.6) })];
  assert.equal(codexVerdict(items, HEAD), 'approve');
  assert.equal(codexVerdict([...items].reverse(), HEAD), 'approve');
});

test('verdicts on an older commit do not count', () => {
  const items = [codex({ state: 'APPROVED', at: at(-1) })];
  assert.equal(codexVerdict(items, HEAD), null);
  assert.equal(decide(base({ items, pr: { ...base().pr, additions: 500 } })).action, 'wait');
});

test('only Codex or trusted accounts can give a verdict', () => {
  const stranger = { kind: 'comment', login: 'someone', association: 'NONE', body: 'Codex review: approve', at: at(0.5) };
  assert.equal(codexVerdict([stranger], HEAD), null);
  assert.equal(codexVerdict([{ ...stranger, association: 'OWNER' }], HEAD), 'approve');
  // A plain approval from a non-Codex account is not a Codex review.
  assert.equal(codexVerdict([{ kind: 'review', login: 'someone', association: 'OWNER', state: 'APPROVED', at: at(0.5) }], HEAD), null);
});

test('small PRs merge on green checks and are marked for review after merge', () => {
  const d = decide(base({ now: at(0.1) }));
  assert.equal(d.action, 'merge');
  assert.equal(d.postReview, true);
  // An explicit Codex request still stops it.
  assert.equal(decide(base({ items: [codex({ state: 'CHANGES_REQUESTED' })] })).action, 'wait');
  // And red checks still stop it.
  assert.equal(decide(base({ runs: green.slice(0, 2) })).action, 'wait');
});

test('big or sensitive PRs never merge without Codex, and get blocked once after the long wait', () => {
  const big = base({ pr: { ...base().pr, additions: 500 }, now: at(7) });
  assert.equal(decide(big).action, 'wait');
  assert.equal(decide({ ...big, now: at(BIG_WAIT_H) }).action, 'block');
  assert.equal(decide({ ...big, now: at(BIG_WAIT_H + 5), labels: ['needs-review', 'blocked'] }).action, 'wait');
  assert.equal(decide({ ...big, labels: ['needs-review', 'blocked'], items: [codex({ state: 'APPROVED' })] }).action, 'merge');
  assert.equal(isSmall({ additions: 5, deletions: 0 }, ['electron/migrate.cjs']), false);
  assert.equal(isSmall({ additions: 5, deletions: 0 }, Array.from({ length: 9 }, (_, i) => `src/x${i}.js`)), false);
  assert.equal(isSmall({ additions: 150, deletions: 50 }, ['src/a.js']), true);
});

test('merge conflicts wait even when Codex approved', () => {
  assert.equal(decide(base({ pr: { ...base().pr, mergeable_state: 'dirty' }, items: [codex({ state: 'APPROVED' })] })).action, 'wait');
});

test('claude/ PRs need cross-review even without the label; older PRs and codex/ PRs do not', () => {
  assert.equal(needsCrossReview({ head: { ref: 'claude/a' }, created_at: SINCE }, []), true);
  assert.equal(needsCrossReview({ head: { ref: 'claude/a' }, created_at: '2026-12-18T09:00:00Z' }, []), false);
  assert.equal(needsCrossReview({ head: { ref: 'claude/a' }, created_at: '2026-12-18T09:00:00Z' }, ['needs-review']), true);
  assert.equal(needsCrossReview({ head: { ref: 'codex/a' }, created_at: SINCE }, []), false);
  assert.equal(decide(base({ labels: [] })).action, 'merge');
});

test('a blocked small PR is never merged without Codex', () => {
  assert.equal(decide(base({ labels: ['needs-review', 'blocked'], now: at(16) })).action, 'wait');
});

test('the wait starts when the head reached the PR, not at the commit date', () => {
  const runs = [{ started_at: at(7) }, { started_at: at(7.2) }, {}];
  assert.equal(headTime(runs, HEAD), at(7));
  assert.equal(headTime([], HEAD), HEAD);
  // Committed at 10:00, pushed at 17:00: 24 h after the commit is not 24 h of waiting for a big PR.
  const big = { ...base().pr, additions: 500 };
  assert.equal(decide(base({ pr: big, headAt: headTime(runs, HEAD), now: at(BIG_WAIT_H + 1) })).action, 'wait');
  // A Codex approval of the previous head (before the push) does not count for the new one.
  assert.equal(codexVerdict([codex({ state: 'APPROVED', at: at(6) })], headTime(runs, HEAD)), null);
});

test('Windows must independently pass before cross-review can merge', () => {
  const linuxOnly = green.filter(r => r.name !== 'Windows QA');
  assert.equal(checksState(linuxOnly), 'pending');
  for (const [status, conclusion, expected] of [['queued', null, 'pending'], ['completed', 'failure', 'failure'], ['completed', 'cancelled', 'failure']]) {
    const runs = [...linuxOnly, { id: 10, name: 'Windows QA', status, conclusion }];
    assert.equal(checksState(runs), expected);
    assert.equal(decide(base({ runs, items: [codex({ state: 'APPROVED' })] })).action, 'wait');
  }
});
