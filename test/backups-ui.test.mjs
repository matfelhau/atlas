import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Backup from '../electron/backup.cjs';
import { backupLabel, backupSummary } from '../src/backups.js';

const at = new Date(2026, 11, 18, 2, 5).getTime();

test('backupLabel: date, time, kind and sessions', () => {
  assert.equal(backupLabel({ at, kind: 'daily', sessions: 312 }), '18 Dec 2026, 02:05 · Daily · 312 sessions');
  assert.equal(backupLabel({ at, kind: 'update', sessions: 1 }), '18 Dec 2026, 02:05 · Before update · 1 session');
  assert.equal(backupLabel({ at, kind: 'restore' }), '18 Dec 2026, 02:05 · Before restore · 0 sessions');
});

test('list → backupLabel: invalid session fields are unknown, not empty', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-backup-count-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const session = { game: 'genshin', start: 1, end: 2 };
  const cases = [
    [{ sessions: null }, null, 'Sessions: Unknown'],
    [{ sessions: {} }, null, 'Sessions: Unknown'],
    [{}, 0, '0 sessions'],
    [{ sessions: [] }, 0, '0 sessions'],
    [{ sessions: [session] }, 1, '1 session'],
  ];
  for (const [i, [data]] of cases.entries()) {
    fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify(data));
    Backup.create(dir, 'manual', { at: at - i * 1000 });
  }
  const rows = Backup.list(dir);
  assert.deepEqual(rows.map(b => backupLabel(b).split(' · ').at(-1)), cases.map(([, , label]) => label));
  assert.deepEqual(rows.map(b => b.sessions), cases.map(([, count]) => count));
});

test('backupSummary: with and without backups, and after a recovery', () => {
  assert.match(backupSummary([]), /No backup yet\.$/);
  assert.match(backupSummary(), /No backup yet\./);
  assert.match(backupSummary([{ at, kind: 'daily', sessions: 3 }]), /Latest: 18 Dec 2026, 02:05\.$/);
  assert.match(backupSummary([{ at }], 'atlas-backup-2026-12-17.json'), /could not be read, so Atlas loaded the latest backup/);
});

import { sessionRow, sectionRow, problemText, sectionLabel } from '../src/backups.js';

test('sessionRow: game, day, start time and duration', () => {
  const start = new Date(2026, 11, 16, 21, 10).getTime();
  const row = { game: 'genshin', start, end: start + 100 * 60000 };
  assert.equal(sessionRow(row, [{ id: 'genshin', short: 'Genshin', name: 'Genshin Impact' }]), 'Genshin · Wed 16 Dec, 21:10 · 1h 40m');
  assert.equal(sessionRow(row, []), 'genshin · Wed 16 Dec, 21:10 · 1h 40m');
});

test('sectionRow: counts, one item, and null counts', () => {
  assert.equal(sectionRow({ key: 'wishlist', from: 7, to: 6 }), 'Wishlist · 7 items now, 6 in the backup');
  assert.equal(sectionRow({ key: 'wishlist', from: 1, to: 0 }), 'Wishlist · 1 item now, 0 in the backup');
  assert.equal(sectionRow({ key: 'wishlist', from: null, to: 3 }), 'Wishlist · differs');
  assert.equal(sectionRow({ key: 'wishlist', from: null, to: null }), 'Wishlist · differs');
});

test('unknown section keys fall back to the key', () => {
  assert.equal(sectionLabel('mystery'), 'mystery');
  assert.equal(sectionRow({ key: 'mystery', from: 2, to: 1 }), 'mystery · 2 items now, 1 in the backup');
});

test('problemText: every reason', () => {
  assert.equal(problemText({ file: 'atlas-data.json', reason: 'unreadable' }), 'atlas-data.json · Not readable');
  assert.equal(problemText({ file: 'backup', reason: 'format' }), 'backup · Unknown format');
  assert.equal(problemText({ file: 'atlas-data.json', key: 'sessions', reason: 'type' }), 'atlas-data.json · Wrong type: sessions');
  assert.equal(problemText({ file: 'atlas-data.json', key: 'sessions', count: 3, reason: 'sessions' }), 'atlas-data.json · Bad session rows: 3');
  assert.equal(problemText({ reason: 'unreadable' }), 'Not readable');
});

import { chooseBackup, pinBackup } from '../src/backups.js';

test('chooseBackup: the preview stays on the pinned backup after "Save current data first" adds a newer one', () => {
  const old = { name: 'atlas-backup-2026-12-18.json' };
  let list = [old];
  const pinned = pinBackup(list, '');
  assert.equal(pinned, old.name);
  list = [{ name: 'atlas-backup-2026-12-18-120000000-manual.json' }, old];
  assert.deepEqual(chooseBackup(list, pinned), { name: old.name, gone: false });
});

test('chooseBackup: a pinned backup removed by pruning is gone, never swapped for another', () => {
  const list = [{ name: 'atlas-backup-2026-12-18-120000000-manual.json' }];
  assert.deepEqual(chooseBackup(list, 'atlas-backup-2026-12-18.json'), { name: '', gone: true });
  assert.deepEqual(chooseBackup(list, ''), { name: list[0].name, gone: false });
  assert.deepEqual(chooseBackup([], ''), { name: '', gone: false });
});
