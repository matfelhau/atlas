// Grok queue in #467 (scripts/collab/grok-queue.mjs, docs/COLLAB.md §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, render, signed, MARKER } from '../scripts/collab/grok-queue.mjs';

const now = Date.parse('2026-12-20T12:00:00Z');
const pr = (number, extra = {}) => ({ number, title: 'x', labels: [], bodies: [], draft: false, merged_at: null, ...extra });

test('a comment only counts when it starts with the prefix', () => {
  assert.equal(signed(['  Grok QA: looks fine'], 'Grok QA:'), true);
  assert.equal(signed(['Claude: asked Grok QA: to look'], 'Grok QA:'), false);
  assert.equal(signed([null, undefined], 'Grok QA:'), false);
});

test('lists open, non-draft PRs that Grok has not reviewed', () => {
  const q = plan({ now, prs: [pr(5), pr(3), pr(4, { draft: true }), pr(6, { bodies: ['Grok QA: ok'] })] });
  assert.deepEqual(q.review, [3, 5]);
});

test('post-review only for recent merged codex-postreview PRs', () => {
  const merged = (n, at, labels = ['codex-postreview'], bodies = []) => pr(n, { merged_at: at, labels: labels.map((name) => ({ name })), bodies });
  const q = plan({ now, prs: [
    merged(10, '2026-12-19T00:00:00Z'),
    merged(11, '2026-12-10T00:00:00Z'), // too old
    merged(12, '2026-12-19T00:00:00Z', []), // not postreview
    merged(13, '2026-12-19T00:00:00Z', ['codex-postreview'], ['Grok QA: fine']),
  ] });
  assert.deepEqual(q.post, [10]);
  assert.deepEqual(q.review, []);
});

test('Ready specs without an architecture check, max 5, not spec-writing tasks', () => {
  const spec = (number, title = `Spec ${number}: x`, bodies = []) => ({ number, title, labels: [], bodies });
  const specs = [1, 2, 3, 4, 5, 6, 7].map((n) => spec(n));
  specs.push(spec(8, 'Specs 8 (write spec)'), spec(9, 'Spec 9: y', ['Grok architecture: ok']));
  assert.deepEqual(plan({ now, specs }).spec, [1, 2, 3, 4, 5]);
});

test('render keeps the marker and falls back to standing tasks when empty', () => {
  const full = render({ review: [1], post: [], spec: [] }, '2026-12-20T12:00:00Z');
  assert.ok(full.startsWith(MARKER));
  assert.match(full, /review open PRs: #1/);
  assert.doesNotMatch(full, /Nothing new/);
  const empty = render({ review: [], post: [], spec: [] }, '2026-12-20T12:00:00Z');
  assert.match(empty, /Nothing new/);
  assert.match(empty, /Grok research:/);
});

test('score counts triage labels, false alarms and time to fix', async () => {
  const { score, renderScore } = await import('../scripts/collab/grok-queue.mjs');
  const i = (labels, extra = {}) => ({ labels: ['from:grok', ...labels].map((name) => ({ name })), state: 'open', created_at: '2026-12-20T00:00:00Z', ...extra });
  const s = score([
    i(['grok:confirmed', 'grok:missed-by-review'], { state: 'closed', closed_at: '2026-12-21T00:00:00Z' }),
    i(['grok:confirmed'], { state: 'closed', closed_at: '2026-12-23T00:00:00Z' }),
    i(['grok:confirmed']),
    i(['grok:false-alarm']),
    i([]),
    { labels: [{ name: 'bug' }], state: 'open' }, // not Grok's
    { ...i([]), pull_request: {} }, // a PR, not a finding
  ]);
  assert.deepEqual(s, { total: 5, confirmed: 3, falseAlarm: 1, untriaged: 1, missed: 1, fixed: 2, medianDays: 1 });
  const text = renderScore(s);
  assert.match(text, /hit rate: 75 %/);
  assert.match(text, /median time to fix: 1 days/);
  assert.match(renderScore(score([])), /hit rate: n\/a/);
});
