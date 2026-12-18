import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateNotice, MAX_NOTES } from '../src/update.js';

test('shows the notice when an update is downloaded and ready', () => {
  const n = updateNotice({ status: 'ready', version: '0.1.4' }, null);
  assert.equal(n.version, '0.1.4');
  assert.match(n.text, /A new update is available\. Atlas 0\.1\.4 is ready to install\./);
});

test('stays hidden while checking, downloading, current, off or failed', () => {
  for (const status of ['off', 'idle', 'checking', 'downloading', 'current', 'error']) {
    assert.equal(updateNotice({ status, version: '0.1.4' }, null), null, status);
  }
});

test('stays hidden with no update state or no version', () => {
  assert.equal(updateNotice(undefined, null), null);
  assert.equal(updateNotice(null, null), null);
  assert.equal(updateNotice({ status: 'ready', version: null }, null), null);
});

test('a dismissed version stays hidden, a newer one shows again', () => {
  assert.equal(updateNotice({ status: 'ready', version: '0.1.4' }, '0.1.4'), null);
  assert.equal(updateNotice({ status: 'ready', version: '0.1.5' }, '0.1.4').version, '0.1.5');
});

test('works for preview versions', () => {
  assert.equal(updateNotice({ status: 'ready', version: '0.1.3-preview.30' }, null).version, '0.1.3-preview.30');
});

test('carries the release notes, trimmed and capped', () => {
  const notes = Array.from({ length: MAX_NOTES + 2 }, (_, i) => ` Item ${i} `);
  const n = updateNotice({ status: 'ready', version: '0.1.4', notes: [...notes, '', 5, null] }, null);
  assert.equal(n.notes.length, MAX_NOTES);
  assert.equal(n.notes[0], 'Item 0');
  assert.equal(n.more, 2);
});

test('no notes gives an empty list, so the What\'s new button stays hidden', () => {
  assert.deepEqual(updateNotice({ status: 'ready', version: '0.1.4' }, null).notes, []);
  assert.equal(updateNotice({ status: 'ready', version: '0.1.4', notes: 'nope' }, null).more, 0);
});
