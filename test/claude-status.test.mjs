// Claude quota status for Codex (scripts/collab/claude-status.mjs, docs/COLLAB.md §9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorText, isQuotaError, stateOf, fromReview, transition, message, TITLE, BUDGET } from '../scripts/collab/claude-status.mjs';

test('recognises usage-limit errors and nothing else', () => {
  assert.equal(isQuotaError('Claude AI usage limit reached|1734540000'), true);
  assert.equal(isQuotaError('API Error: 429 rate_limit_error'), true);
  assert.equal(isQuotaError('Your credit balance is too low'), true);
  assert.equal(isQuotaError('TypeError: cannot read properties of undefined'), false);
  assert.equal(isQuotaError('Request 4290 failed'), false);
  assert.equal(isQuotaError(''), false);
  assert.equal(isQuotaError(undefined), false);
});

test('reads the state from the issue title', () => {
  assert.equal(stateOf(TITLE.up), 'up');
  assert.equal(stateOf(TITLE.down), 'down');
  assert.equal(stateOf('Claude status: down'), 'down');
  assert.equal(stateOf(''), 'up');
});

test('a review with a verdict means up, a quota failure means down, other failures say nothing', () => {
  assert.equal(fromReview('approve', ''), 'up');
  assert.equal(fromReview('request_changes', 'usage limit'), 'up');
  assert.equal(fromReview('', 'Claude AI usage limit reached'), 'down');
  assert.equal(fromReview(undefined, 'some other error'), null);
});

test('only changes the issue when the state changes', () => {
  assert.equal(transition('up', 'up'), null);
  assert.equal(transition('down', 'down'), null);
  assert.equal(transition('up', null), null);
  assert.deepEqual(transition('up', 'down'), { title: TITLE.down, state: 'down' });
  assert.deepEqual(transition('down', 'up'), { title: TITLE.up, state: 'up' });
});

test('messages tell Codex what to do', () => {
  assert.match(message('down', 'x'), /Claude is down\.\*\* x/);
  assert.match(message('down'), /§9/);
  assert.match(message('up'), /hand back/);
});

test('only the run result counts, not the diff or tool output', () => {
  const run = (result) => JSON.stringify([
    { type: 'user', message: { content: [{ type: 'tool_result', content: '+ mentions usage limit and 429 in the diff' }] } },
    result,
  ]);
  assert.equal(fromReview('', errorText(run({ type: 'result', subtype: 'success', result: 'done' }))), null);
  assert.equal(fromReview('', errorText(run({ type: 'result', subtype: 'error', is_error: true, result: 'Claude AI usage limit reached' }))), 'down');
  assert.equal(errorText('not json'), '');
  assert.equal(errorText(''), '');
});

test('a budget pause set by hand is not undone by a CI review that worked', () => {
  const budgetDown = TITLE.down + BUDGET;
  assert.deepEqual(transition(TITLE.up, 'down', true), { title: budgetDown, state: 'down' });
  assert.equal(transition(budgetDown, 'up'), null); // CI review worked: stays down
  assert.equal(transition(budgetDown, 'down'), null); // CI quota error: already down
  assert.deepEqual(transition(budgetDown, 'up', true), { title: TITLE.up, state: 'up' }); // set up by hand
  assert.deepEqual(transition(TITLE.down, 'down', true), { title: budgetDown, state: 'down' }); // CI down becomes a budget down
  assert.equal(transition(budgetDown, 'down', true), null);
  assert.equal(stateOf(budgetDown), 'down');
});
