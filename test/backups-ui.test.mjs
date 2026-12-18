import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupLabel, backupSummary } from '../src/backups.js';

const at = new Date(2026, 11, 18, 2, 5).getTime();

test('backupLabel: date, time, kind and sessions', () => {
  assert.equal(backupLabel({ at, kind: 'daily', sessions: 312 }), '18 Dec 2026, 02:05 · Daily · 312 sessions');
  assert.equal(backupLabel({ at, kind: 'update', sessions: 1 }), '18 Dec 2026, 02:05 · Before update · 1 session');
  assert.equal(backupLabel({ at, kind: 'restore' }), '18 Dec 2026, 02:05 · Before restore · 0 sessions');
});

test('backupSummary: with and without backups, and after a recovery', () => {
  assert.match(backupSummary([]), /No backup yet\.$/);
  assert.match(backupSummary(), /No backup yet\./);
  assert.match(backupSummary([{ at, kind: 'daily', sessions: 3 }]), /Latest: 18 Dec 2026, 02:05\.$/);
  assert.match(backupSummary([{ at }], 'atlas-backup-2026-12-17.json'), /could not be read, so Atlas loaded the latest backup/);
});
