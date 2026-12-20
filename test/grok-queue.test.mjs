// Grok queue in #467 (scripts/collab/grok-queue.mjs, docs/COLLAB.md §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, render, signed, score, renderScore, ownComment, mergedSince, BOT, MARKER } from '../scripts/collab/grok-queue.mjs';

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
  // Excluded ones get the lowest numbers, so only the filters can keep them off the list.
  const specs = [spec(1, 'Spec 1: x (write spec)'), spec(2, 'Spec 2: y', ['Grok architecture: ok']),
    { ...spec(3), labels: [{ name: 'blocked' }] }, { ...spec(4), labels: [{ name: 'hold' }] }];
  specs.push(...[10, 11, 12, 13, 14, 15, 16].map((n) => spec(n)));
  assert.deepEqual(plan({ now, specs }).spec, [10, 11, 12, 13, 14]);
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
  const i = (labels, extra = {}) => ({ labels: ['from:grok', ...labels].map((name) => ({ name })), state: 'open', created_at: '2026-12-20T00:00:00Z', ...extra });
  const s = score([
    i(['grok:confirmed', 'grok:missed-by-review'], { state: 'closed', state_reason: 'completed', closed_at: '2026-12-21T00:00:00Z' }),
    i(['grok:confirmed'], { state: 'closed', state_reason: 'completed', closed_at: '2026-12-23T00:00:00Z' }),
    i(['grok:confirmed'], { state: 'closed', state_reason: 'not_planned', closed_at: '2026-12-20T01:00:00Z' }),
    i(['grok:confirmed']),
    i(['grok:false-alarm']),
    i([]),
    { labels: [{ name: 'bug' }], state: 'open' }, // not Grok's
    { ...i([]), pull_request: {} }, // a PR, not a finding
    i(['grok:confirmed'], { state: 'closed', state_reason: 'completed', created_at: undefined, closed_at: '2026-12-22T00:00:00Z' }), // bad date: counted, not timed
  ]);
  // not_planned is not a fix; median of 1 and 3 days is 2.
  assert.deepEqual(s, { total: 7, confirmed: 5, falseAlarm: 1, untriaged: 1, missed: 1, fixed: 3, medianDays: 2 });
  const text = renderScore(s);
  assert.match(text, /hit rate: 83 %/);
  assert.match(text, /median time to fix: 2 days/);
  assert.match(renderScore(score([])), /hit rate: n\/a/);
});

test('only the bot\'s own marker comment is edited', async () => {
  const fake = { id: 1, user: { login: 'matfelhau' }, body: `${MARKER} copied` };
  const real = { id: 2, user: { login: BOT }, body: `${MARKER}\nqueue` };
  assert.equal(ownComment([fake, real]).id, 2);
  assert.equal(ownComment([fake]), undefined);
});

test('merged PRs are paged through the whole window, not just the first 50', async () => {
  const since = Date.parse('2026-12-17T00:00:00Z');
  const pr = (n, merged, updated) => ({ number: n, merged_at: merged, updated_at: updated });
  const recent = '2026-12-19T00:00:00Z';
  const page1 = Array.from({ length: 100 }, (_, k) => pr(k, k % 2 ? recent : null, recent));
  const page2 = [pr(200, recent, recent), pr(201, '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z')];
  const asked = [];
  const got = mergedSince((p) => (asked.push(p), p === 1 ? page1 : p === 2 ? page2 : []), since);
  assert.equal(got.length, 51);
  assert.ok(got.some((x) => x.number === 200));
  assert.deepEqual(asked, [1, 2]);
});

test('conflicting labels count once, and missed-by-review alone counts as untriaged', () => {
  const i = (labels) => ({ labels: ['from:grok', ...labels].map((name) => ({ name })), state: 'open', created_at: '2026-12-20T00:00:00Z' });
  const s = score([i(['grok:confirmed', 'grok:false-alarm']), i(['grok:missed-by-review'])]);
  // false-alarm wins over confirmed; an issue with only missed-by-review is not triaged yet.
  assert.deepEqual({ c: s.confirmed, f: s.falseAlarm, u: s.untriaged, m: s.missed }, { c: 0, f: 1, u: 1, m: 0 });
  assert.equal(s.confirmed + s.falseAlarm + s.untriaged, s.total);
});

test('render includes the score block when given', () => {
  const text = render({ review: [], post: [], spec: [] }, '2026-12-20T12:00:00Z', score([]));
  assert.match(text, /Grok score/);
});
