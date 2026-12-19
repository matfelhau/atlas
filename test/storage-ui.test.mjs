import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesText, totalText, kindRows, backupRow, cleanLabel, cleanedText, canClean, backupsNote, summaryText, measuredText } from '../src/storage.js';

const MB = 1024 * 1024;
const kinds = (b) => ['data', 'backups', 'cache', 'shots', 'other'].map((key, i) => ({ key, bytes: b[i], files: 1, cleanable: key === 'cache' }));
const report = (b = [100 * MB, 100 * MB, 200 * MB, 600 * MB, 0], extra = {}) => ({ at: 1, total: b.reduce((n, v) => n + (v || 0), 0), exact: !b.includes(null), kinds: kinds(b), backups: [{}, {}], freeable: b[2], ...extra });

test('bytesText', () => {
  assert.equal(bytesText(null), 'Unknown');
  assert.equal(bytesText(0), '0 MB');
  assert.equal(bytesText(500_000), 'Less than 1 MB');
  assert.equal(bytesText(600 * MB), '600 MB');
  assert.equal(bytesText(999.6 * MB), '1.0 GB');
  assert.equal(bytesText(1.2 * 1024 * MB), '1.2 GB');
  assert.doesNotMatch(bytesText(1.2 * 1024 * MB), /\+/);
});

test('totalText exact and at least', () => {
  assert.equal(totalText(report()), '1000 MB'.replace('1000 MB', bytesText(1000 * MB)));
  assert.equal(totalText(report([MB * 10, null, 0, 0, 0])), 'At least 10 MB');
});

test('kindRows order, hints, pct and unknown', () => {
  const rows = kindRows(report());
  assert.deepEqual(rows.map((r) => r.key), ['data', 'backups', 'cache', 'shots', 'other']);
  assert.deepEqual(rows.map((r) => r.label), ['Your data', 'Backups', 'App cache', 'Automatic screenshots', 'Other files']);
  assert.equal(rows[1].hint, '2 copies. Listed below.');
  assert.equal(rows[2].hint, 'Safe to clear. Atlas makes it again.');
  assert.deepEqual(rows.map((r) => r.pct), [10, 10, 20, 60, 0]);
  const u = kindRows(report([MB, null, MB, MB, MB]));
  assert.equal(u[1].size, 'Unknown'); assert.equal(u[1].pct, 0); assert.equal(u[1].unknown, true);
  assert.equal(kindRows(report([0, 0, 0, 0, 0], { backups: [{}] }))[1].hint, '1 copy. Listed below.');
  assert.equal(backupsNote(report()), '2 copies · 100 MB');
});

test('backupRow readable, kept and unreadable', () => {
  const at = new Date(2026, 11, 18, 2, 15).getTime();
  const r = backupRow({ name: 'n', kind: 'daily', at, bytes: 3 * MB, readable: true, kept: false });
  assert.deepEqual(r, { title: '18 Dec 2026, 02:15 · Daily', size: '3 MB', canPreview: true, canDelete: true, chip: '' });
  const k = backupRow({ name: 'n', kind: 'restore', at, bytes: 3 * MB, readable: true, kept: true });
  assert.equal(k.chip, 'Kept'); assert.equal(k.canDelete, false); assert.match(k.title, /Before restore/);
  const u = backupRow({ name: 'atlas-backup-2026-12-13.json', kind: 'daily', at: 0, bytes: 9, readable: false, kept: false });
  assert.deepEqual(u, { title: 'atlas-backup-2026-12-13.json', size: 'Less than 1 MB', canPreview: false, canDelete: true, chip: 'Unreadable' });
});

test('cleanLabel, canClean, cleanedText, measuredText, summaryText', () => {
  assert.equal(cleanLabel(report()), 'Clean up 200 MB');
  assert.equal(cleanLabel(report([0, 0, 0, 0, 0])), 'Nothing to clean up');
  assert.equal(cleanLabel(report([0, 0, null, 0, 0])), 'Nothing to clean up');
  assert.equal(canClean(report([0, 0, null, 0, 0])), false);
  assert.equal(cleanedText(600 * MB, report([0, 0, 0, 0, 0])), 'Freed 600 MB.');
  assert.equal(cleanedText(100 * MB, report()), 'Freed 100 MB. 200 MB is in use by Atlas right now.');
  assert.equal(cleanedText(null, report()), 'Cache cleared.');
  assert.equal(measuredText(new Date(2026, 11, 18, 21, 14, 59).getTime()), 'Measured 21:14');
  assert.match(summaryText(), /clear cache/);
});

test('backupRow: canDelete false from main hides Delete even when not kept', () => {
  const r = backupRow({ name: 'n', kind: 'daily', at: 1, bytes: 3, readable: true, kept: false, canDelete: false });
  assert.equal(r.canDelete, false);
});
