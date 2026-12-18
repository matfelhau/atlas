import { test } from 'node:test';
import assert from 'node:assert/strict';
import lib from '../electron/errorlog.cjs';
import { errorLogText, logError } from '../src/errorlog.js';

const NOW = Date.UTC(2026, 11, 18, 12);

test('errorLogText: empty, counts, crashes and age', () => {
  assert.match(errorLogText([], NOW), /^No errors recorded/);
  assert.match(errorLogText(undefined, NOW), /^No errors recorded/);
  let l = lib.add([], lib.entry('render', 'boom', { where: '#/a' }, NOW - 1000));
  assert.equal(errorLogText(l, NOW), '1 error. Latest today: boom. Stored only on this PC.');
  l = lib.add(l, lib.entry('render', 'boom', { where: '#/a' }, NOW - 500));
  l = lib.add(l, lib.entry('crash', 'gone', {}, NOW - 2 * 864e5));
  assert.equal(errorLogText(l, NOW), '3 errors, 1 crash. Latest 2 days ago: gone. Stored only on this PC.');
});

test('logError: sends to window.atlas, never throws', () => {
  const sent = [];
  globalThis.window = { atlas: { logError: (...a) => { sent.push(a); return Promise.resolve(true); } } };
  assert.equal(logError('render', new Error('x'), '#/p'), true);
  assert.equal(sent[0][0], 'render');
  assert.equal(sent[0][1], 'x');
  assert.match(sent[0][2], /Error: x/);
  assert.equal(sent[0][3], '#/p');
  assert.equal(logError('promise', { reason: 'why' }, ''), true);
  assert.equal(sent[1][1], 'why');
  assert.equal(logError('renderer', '', ''), false);
  globalThis.window = { atlas: { logError: () => { throw new Error('ipc down'); } } };
  assert.equal(logError('render', 'y', ''), false);
  globalThis.window = {};
  assert.equal(logError('render', 'z', ''), true);
  delete globalThis.window;
});
