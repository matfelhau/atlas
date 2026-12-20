// Pages without data (docs/specs/224.md): the pure helpers.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valueState, reasonLine, seenText, bigUnknown, REASON, DASH, DASH_LABEL } from '../src/missing.js';

test('a number or a non-empty string is a value, 0 included', () => {
  assert.deepEqual(valueState({ value: 12 }), { kind: 'value', text: '12', note: '', action: false });
  assert.equal(valueState({ value: 0 }).kind, 'value');
  assert.equal(valueState({ value: 0 }).text, '0');
  assert.equal(valueState({ value: '3/4' }).kind, 'value');
});

test('missing values: null, undefined, NaN, Infinity, empty string, wrong type', () => {
  for (const value of [null, undefined, NaN, Infinity, '', {}, [], true]) assert.equal(valueState({ value }).kind, 'add', String(value));
  assert.equal(valueState().kind, 'add');
  assert.equal(valueState({ value: null }).text, DASH);
});

test('why picks the missing kind; an unknown why is add; only add has an action', () => {
  for (const why of ['add', 'history', 'reader']) {
    const s = valueState({ value: null, why });
    assert.equal(s.kind, why);
    assert.equal(s.note, REASON[why]);
    assert.equal(s.action, why === 'add');
  }
  assert.equal(valueState({ value: null, why: 'nope' }).kind, 'add');
  assert.equal(valueState({ value: null, why: undefined }).kind, 'add');
});

test('a last known number is seen, a real value wins over it, and 0 can be last', () => {
  const at = new Date(2026, 11, 18, 10).getTime();
  assert.deepEqual(valueState({ value: null, last: { value: 40, at } }), { kind: 'seen', text: '40', note: '', action: false, at });
  assert.equal(valueState({ value: 41, last: { value: 40, at } }).kind, 'value');
  assert.equal(valueState({ value: null, last: { value: 0, at } }).kind, 'seen');
  assert.equal(valueState({ value: null, last: { value: null, at }, why: 'history' }).kind, 'history');
});

test('reasonLine: none, one, two in fixed order, the same twice once', () => {
  const s = (why) => valueState({ value: null, why });
  assert.equal(reasonLine([]), '');
  assert.equal(reasonLine(), '');
  assert.equal(reasonLine([valueState({ value: 1 })]), '');
  assert.equal(reasonLine([s('history')]), 'No recorded sessions.');
  assert.equal(reasonLine([s('reader'), s('add')]), 'Not recorded. Automatic reading not available.');
  assert.equal(reasonLine([s('add'), s('add')]), 'Not recorded.');
  assert.equal(reasonLine([s('reader'), s('history'), s('add')]), 'Not recorded. No recorded sessions. Automatic reading not available.');
});

test('seenText gives the date, with the year only when it is another year', () => {
  const now = new Date(2026, 11, 20).getTime();
  assert.equal(seenText(new Date(2026, 11, 18, 23, 59).getTime(), now), 'Last seen 18 Dec');
  assert.equal(seenText(new Date(2025, 11, 31).getTime(), now), 'Last seen 31 Dec 2025');
});

test('bigUnknown finds Unknown in big and stat-value, also nested, and nothing else', () => {
  assert.deepEqual(bigUnknown('<div class="big muted">Unknown</div>'), ['Unknown']);
  assert.deepEqual(bigUnknown('<div class="big"><span class="muted">Unknown</span></div>'), ['Unknown']);
  assert.deepEqual(bigUnknown('<b class="stat-value">Unknown</b>'), ['Unknown']);
  assert.deepEqual(bigUnknown('<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—</span></div>'), []);
  assert.deepEqual(bigUnknown('<span class="chip">Unknown owner</span><div class="big">12</div><p class="muted">Unknown</p>'), []);
  assert.equal(DASH_LABEL, 'Unknown');
});
