const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Backup = require('../electron/backup.cjs');
const Storage = require('../electron/storage.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-sto-'));
const put = (p, size = 10) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(size, 1)); };
const sparse = (p, size) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); fs.truncateSync(p, size); };
const NOW = new Date(2026, 11, 19, 12).getTime();
const old = (p, ms = 2 * 3_600_000) => { const t = new Date(NOW - ms); fs.utimesSync(p, t, t); };
const DATA = { version: 1, sessions: [{ game: 'genshin', start: 1, end: 2 }] };
const backupAt = (dir, day, kind = 'daily') => { const n = Backup.fileName(kind, new Date(2026, 11, day, 12).getTime()); fs.mkdirSync(path.join(dir, 'backups'), { recursive: true }); fs.writeFileSync(path.join(dir, 'backups', n), JSON.stringify({ format: 1, at: new Date(2026, 11, day, 12).getTime(), version: '', files: { 'atlas-data.json': DATA } })); return n; };
const kind = (r, k) => r.kinds.find((x) => x.key === k);
const listing = (dir) => fs.readdirSync(dir, { recursive: true }).sort().map((f) => { const s = fs.lstatSync(path.join(dir, f)); return `${f}:${s.isFile() ? s.size : 'd'}:${s.mtimeMs}`; });

// Directory links: a junction on Windows (no privilege needed), a normal symlink elsewhere.
const dirLink = (t, target, link) => { fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir'); return true; };
// File symlinks: skipped only on Windows without the symlink privilege, never elsewhere.
const fileLink = (t, target, link) => {
  try { fs.symlinkSync(target, link, 'file'); return true; } catch (err) {
    if (process.platform === 'win32' && (err.code === 'EPERM' || err.code === 'EACCES')) { t.skip('cannot create symlinks on Windows without privilege'); return false; }
    throw err;
  }
};

test('usage: each file lands in the right kind', async () => {
  const dir = tmp(); const pics = tmp();
  put(path.join(dir, 'atlas-data.json'), 100); put(path.join(dir, 'history.json'), 20); put(path.join(dir, 'scans.json'), 30);
  put(path.join(dir, 'banners.json'), 7); put(path.join(dir, 'Preferences'), 5);
  put(path.join(dir, 'Cache', 'a', 'b'), 1000); put(path.join(dir, 'GPUCache', 'x'), 500);
  put(path.join(dir, 'fresh.tmp'), 3); put(path.join(dir, 'old.tmp'), 40); old(path.join(dir, 'old.tmp'));
  put(path.join(dir, 'backups', 'atlas-backup-2026-12-01.json'), 200);
  put(path.join(dir, 'backups', 'x.tmp'), 60); old(path.join(dir, 'backups', 'x.tmp'));
  put(path.join(pics, 'Atlas', 'genshin', 's.png'), 5000); put(path.join(pics, 'Atlas', 'unknown-game', 's.png'), 9000);
  const r = await Storage.usage(dir, { pictures: pics, gameIds: ['genshin', 'hsr'], now: NOW });
  assert.deepEqual(r.kinds.map((k) => k.key), Storage.KINDS);
  assert.equal(kind(r, 'data').bytes, 150);
  assert.equal(kind(r, 'backups').bytes, 200 + 60); // leftover .tmp writes count as backups, not cache
  assert.equal(kind(r, 'cache').bytes, 1000 + 500);
  assert.equal(kind(r, 'shots').bytes, 5000);
  assert.equal(kind(r, 'other').bytes, 7 + 5 + 3 + 40);
  assert.equal(r.freeable, 1500);
  assert.equal(r.exact, true);
  assert.equal(r.total, 150 + 260 + 1500 + 5000 + 55);
  assert.equal(kind(r, 'cache').cleanable, true);
  assert.equal(kind(r, 'data').cleanable, false);
});

test('usage: empty folder counts 0 and a missing cache folder counts 0', async () => {
  const r = await Storage.usage(tmp(), { now: NOW });
  assert.ok(r.kinds.every((k) => k.bytes === 0));
  assert.equal(r.exact, true); assert.deepEqual(r.backups, []);
});

test('sizeOf: directory links count 0 and are not followed', async (t) => {
  const dir = tmp(); const target = tmp();
  put(path.join(target, 'big'), 5000); put(path.join(dir, 'real'), 10);
  dirLink(t, target, path.join(dir, 'link'));
  assert.deepEqual(await Storage.sizeOf(dir), { bytes: 10, files: 1 });
  assert.deepEqual(await Storage.sizeOf(path.join(dir, 'link')), { bytes: 0, files: 0 });
});

test('sizeOf: file symlinks count 0 and are not followed', async (t) => {
  const dir = tmp(); const target = tmp();
  put(path.join(target, 'big'), 5000); put(path.join(dir, 'real'), 10);
  if (!fileLink(t, path.join(target, 'big'), path.join(dir, 'flink'))) return;
  assert.deepEqual(await Storage.sizeOf(dir), { bytes: 10, files: 1 });
});

test('sizeOf: entry cap, depth cap, unreadable and missing', async () => {
  const dir = tmp();
  for (let i = 0; i < 5; i++) put(path.join(dir, `f${i}`), 1);
  assert.deepEqual(await Storage.sizeOf(dir, { max: 6 }), { bytes: 5, files: 5 });
  assert.equal(await Storage.sizeOf(dir, { max: 5 }), null);
  const deep = tmp(); put(path.join(deep, 'a', 'b', 'c', 'f'), 1);
  assert.equal(await Storage.sizeOf(deep, { depth: 2 }), null);
  assert.deepEqual(await Storage.sizeOf(deep, { depth: 4 }), { bytes: 1, files: 1 });
  assert.deepEqual(await Storage.sizeOf(path.join(dir, 'nope')), { bytes: 0, files: 0 });
  const io = { ...fs.promises, readdir: async () => { const e = new Error('no'); e.code = 'EACCES'; throw e; } };
  assert.equal(await Storage.sizeOf(dir, { io }), null);
});

test('usage: an unreadable kind gives null, exact false and a total of what is known', async () => {
  const dir = tmp();
  put(path.join(dir, 'atlas-data.json'), 100); put(path.join(dir, 'Cache', 'a'), 50);
  const io = { ...fs.promises, readdir: async (p, ...a) => { if (p.endsWith('Cache')) { const e = new Error('no'); e.code = 'EACCES'; throw e; } return fs.promises.readdir(p, ...a); } };
  const r = await Storage.usage(dir, { now: NOW, io });
  assert.equal(kind(r, 'cache').bytes, null);
  assert.equal(r.freeable, null);
  assert.equal(r.exact, false);
  assert.equal(r.total, 100);
});

test('usage: backups are listed newest first with kind, readable and kept', async () => {
  const dir = tmp();
  const a = backupAt(dir, 10); const b = backupAt(dir, 12, 'manual'); const c = backupAt(dir, 11, 'restore');
  fs.writeFileSync(path.join(dir, 'backups', 'atlas-backup-2026-12-13.json'), '{bad');
  fs.writeFileSync(path.join(dir, 'backups', 'notes.txt'), 'x');
  const r = await Storage.usage(dir, { now: NOW });
  assert.deepEqual(r.backups.map((x) => x.name), [b, c, a, 'atlas-backup-2026-12-13.json']);
  assert.deepEqual(r.backups.map((x) => x.kept), [true, true, false, false]);
  assert.equal(r.backups[3].readable, false);
  assert.ok(r.backups[0].bytes > 0);
  assert.ok(kind(r, 'backups').bytes >= r.backups.reduce((n, x) => n + x.bytes, 0));
});

test('clean: M19 frees 600 MB and leaves the backup and data untouched', async () => {
  const dir = tmp(); const pics = tmp();
  for (const f of ['atlas-data.json', 'history.json', 'scans.json']) put(path.join(dir, f), 50);
  const name = backupAt(dir, 10);
  put(path.join(pics, 'Atlas', 'genshin', 's.png'), 100);
  sparse(path.join(dir, 'Cache', 'a'), 200e6); sparse(path.join(dir, 'Code Cache', 'js', 'b'), 200e6); sparse(path.join(dir, 'GPUCache', 'c'), 200e6);
  const bFile = path.join(dir, 'backups', name);
  const before = { backup: fs.readFileSync(bFile), size: fs.statSync(bFile).size, list: listing(path.join(dir, 'backups')), pics: listing(pics), data: ['atlas-data.json', 'history.json', 'scans.json'].map((f) => fs.statSync(path.join(dir, f)).mtimeMs) };
  assert.equal((await Storage.usage(dir, { now: NOW })).freeable, 600e6);
  let calls = 0;
  const r = await Storage.clean(dir, { now: NOW, clearSession: async () => { calls++; } });
  assert.deepEqual(r, { ok: true, freed: 600e6 });
  assert.equal(calls, 1);
  assert.equal((await Storage.usage(dir, { now: NOW })).freeable, 0);
  assert.ok(fs.existsSync(path.join(dir, 'Cache')), 'cache folders themselves are kept');
  assert.deepEqual(fs.readFileSync(bFile), before.backup);
  assert.deepEqual(listing(path.join(dir, 'backups')), before.list);
  assert.deepEqual(listing(pics), before.pics);
  assert.deepEqual(['atlas-data.json', 'history.json', 'scans.json'].map((f) => fs.statSync(path.join(dir, f)).mtimeMs), before.data);
});

test('clean: symlinked cache folder skipped, empty cache frees 0', async (t) => {
  const dir = tmp(); const target = tmp();
  put(path.join(target, 'keep'), 1000);
  dirLink(t, target, path.join(dir, 'GPUCache'));
  put(path.join(dir, 'Cache', 'x'), 5);
  const r = await Storage.clean(dir, { now: NOW });
  assert.equal(r.freed, 5);
  assert.ok(fs.existsSync(path.join(target, 'keep')));
  assert.deepEqual(await Storage.clean(dir, { now: NOW }), { ok: true, freed: 0 });
});

test('clean: a linked data folder makes no readdir and no clearSession call (root checked first)', async (t) => {
  const real = tmp(); const parent = tmp(); const link = path.join(parent, 'data');
  put(path.join(real, 'Cache', 'x'), 50);
  dirLink(t, real, link);
  let readdirs = 0; let calls = 0;
  const io = { ...fs.promises, readdir: (...a) => { readdirs++; return fs.promises.readdir(...a); } };
  const r = await Storage.clean(link, { now: NOW, io, clearSession: async () => { calls++; } });
  assert.deepEqual(r, { ok: true, freed: 0 });
  assert.equal(readdirs, 0);
  assert.equal(calls, 0);
  assert.ok(fs.existsSync(path.join(real, 'Cache', 'x')));
});

test('clean never deletes leftovers of atomic writes of user data, however old (deviation from spec 163)', async () => {
  const dir = tmp();
  const left = ['atlas-data.json.tmp', 'history.json.tmp', 'scans.json.tmp', 'banners.json.tmp', path.join('backups', 'atlas-backup-2026-12-01.json.tmp'), path.join('backups', 'x.tmp')];
  for (const f of left) { put(path.join(dir, f), 10); old(path.join(dir, f), 48 * 3_600_000); }
  put(path.join(dir, 'Cache', 'x'), 5);
  const r = await Storage.clean(dir, { now: NOW });
  assert.equal(r.freed, 5);
  for (const f of left) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.equal(kind(await Storage.usage(dir, { now: NOW }), 'cache').bytes, 0);
});

test('clean: a failing clearSession does not stop the clean-up and an extra argument is ignored', async () => {
  const dir = tmp(); const other = tmp();
  put(path.join(dir, 'Cache', 'x'), 5); put(path.join(other, 'Cache', 'x'), 5);
  const r = await Storage.clean(dir, { now: NOW, clearSession: async () => { throw new Error('x'); } });
  assert.equal(r.freed, 5);
  assert.ok(fs.existsSync(path.join(other, 'Cache', 'x')));
});

test('clean: a locked file stays counted', async () => {
  const dir = tmp();
  put(path.join(dir, 'Cache', 'locked'), 5); put(path.join(dir, 'Cache', 'free'), 7);
  const io = { ...fs.promises, rm: async (p, o) => { if (p.endsWith('locked')) throw new Error('EBUSY'); return fs.promises.rm(p, o); } };
  const r = await Storage.clean(dir, { now: NOW, io });
  assert.equal(r.freed, 7);
  assert.ok(fs.existsSync(path.join(dir, 'Cache', 'locked')));
});

test('deleteBackup: removes an old backup', () => {
  const dir = tmp();
  backupAt(dir, 12); const oldOne = backupAt(dir, 5);
  assert.deepEqual(Storage.deleteBackup(dir, oldOne), { ok: true });
  assert.ok(!fs.existsSync(path.join(dir, 'backups', oldOne)));
});

test('deleteBackup: refuses bad input and changes nothing', () => {
  const dir = tmp();
  put(path.join(dir, 'atlas-data.json'), 5);
  backupAt(dir, 12); const keptRestore = backupAt(dir, 11, 'restore'); backupAt(dir, 5);
  const before = fs.readdirSync(dir, { recursive: true }).sort();
  const cases = [
    ['../atlas-data.json', 'name'], ['atlas-data.json', 'name'], [path.join(dir, 'atlas-data.json'), 'name'], [path.join(dir, 'backups', 'atlas-backup-2026-12-05.json'), 'name'],
    ['atlas-backup-2020-01-01.json', 'missing'], [keptRestore, 'kept'], [Backup.fileName('daily', new Date(2026, 11, 12, 12).getTime()), 'kept'],
    [null, 'name'], [42, 'name'], [{ toString: () => 'atlas-backup-2026-12-05.json' }, 'name'],
  ];
  for (const [input, reason] of cases) assert.deepEqual(Storage.deleteBackup(dir, input), { ok: false, reason }, String(input));
  assert.deepEqual(fs.readdirSync(dir, { recursive: true }).sort(), before);
});

test('deleteBackup: refuses a file symlink and leaves its target', (t) => {
  const dir = tmp();
  put(path.join(dir, 'atlas-data.json'), 5);
  backupAt(dir, 12); backupAt(dir, 11, 'restore'); backupAt(dir, 5);
  const outside = path.join(dir, 'outside.json'); fs.writeFileSync(outside, '{}');
  const linkName = Backup.fileName('manual', new Date(2026, 11, 3, 12).getTime());
  if (!fileLink(t, outside, path.join(dir, 'backups', linkName))) return;
  const before = fs.readdirSync(dir, { recursive: true }).sort();
  assert.deepEqual(Storage.deleteBackup(dir, linkName), { ok: false, reason: 'path' });
  assert.deepEqual(fs.readdirSync(dir, { recursive: true }).sort(), before);
  assert.ok(fs.existsSync(outside));
});

test('deleteBackup: refuses when backups is a symlink or missing', (t) => {
  const dir = tmp(); const real = tmp();
  put(path.join(real, 'atlas-backup-2026-12-05.json'), 5);
  assert.equal(Storage.deleteBackup(dir, 'atlas-backup-2026-12-05.json').ok, false);
  dirLink(t, real, path.join(dir, 'backups'));
  assert.deepEqual(Storage.deleteBackup(dir, 'atlas-backup-2026-12-05.json'), { ok: false, reason: 'path' });
  assert.ok(fs.existsSync(path.join(real, 'atlas-backup-2026-12-05.json')));
});

test('deleteBackup: with one readable backup it has no way to delete it', () => {
  const dir = tmp(); const n = backupAt(dir, 5);
  assert.deepEqual(Storage.deleteBackup(dir, n), { ok: false, reason: 'kept' });
});

// ---- Review: uncertain reads and "readable means restorable" ----
const failRead = (match, fn) => {
  const real = fs.readFileSync;
  fs.readFileSync = function (p, ...a) { if (typeof p === 'string' && match(p)) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return real.call(this, p, ...a); };
  try { return fn(); } finally { fs.readFileSync = real; }
};

test('deleteBackup: an EIO on the newest copy never lets the last restorable copy be deleted', () => {
  const dir = tmp();
  const oldOne = backupAt(dir, 5); const newest = backupAt(dir, 12);
  // the newest copy cannot be read right now (EIO): it is the one protected, so it must not be deletable
  const r = failRead((p) => p.endsWith(newest), () => Storage.deleteBackup(dir, newest));
  assert.deepEqual(r, { ok: false, reason: 'kept' });
  assert.ok(fs.existsSync(path.join(dir, 'backups', newest)));
  // and no other copy goes while protection cannot be proven
  assert.equal(failRead((p) => p.endsWith(newest), () => Storage.deleteBackup(dir, oldOne)).ok, false);
  assert.ok(fs.existsSync(path.join(dir, 'backups', oldOne)));
  // the folder itself being unreadable is just as uncertain
  const realDir = fs.readdirSync;
  fs.readdirSync = function (p, ...a) { if (String(p).endsWith('backups') && !a.length) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return realDir.call(this, p, ...a); };
  try { assert.equal(Storage.deleteBackup(dir, oldOne).ok, false); } finally { fs.readdirSync = realDir; }
  assert.deepEqual(Storage.deleteBackup(dir, oldOne), { ok: true });
});

test('usage: a copy that parses but fails inspect() (version: {}) is Unreadable', async () => {
  const dir = tmp();
  const good = backupAt(dir, 5);
  const bad = Backup.fileName('daily', new Date(2026, 11, 12, 12).getTime());
  fs.writeFileSync(path.join(dir, 'backups', bad), JSON.stringify({ format: 1, at: 1, version: '', files: { 'atlas-data.json': { ...DATA, version: {} } } }));
  const r = await Storage.usage(dir, { now: NOW });
  const row = (n) => r.backups.find((b) => b.name === n);
  assert.equal(row(bad).readable, false);
  assert.equal(row(good).readable, true);
  assert.equal(row(good).kept, true);
});

test('deleteBackup: refuses the only regular copy while a newer symlink exists', (t) => {
  const dir = tmp(); const outside = tmp();
  const real = backupAt(dir, 5);
  const target = path.join(outside, 'pack.json');
  fs.writeFileSync(target, JSON.stringify({ format: 1, at: new Date(2026, 11, 18, 12).getTime(), version: '', files: { 'atlas-data.json': DATA } }));
  const link = Backup.fileName('manual', new Date(2026, 11, 18, 12).getTime());
  try { fs.symlinkSync(target, path.join(dir, 'backups', link)); } catch (err) {
    if (process.platform === 'win32' && (err.code === 'EPERM' || err.code === 'EACCES')) return t.skip('cannot create symlinks on Windows without privilege');
    throw err;
  }
  assert.deepEqual(Storage.deleteBackup(dir, real), { ok: false, reason: 'kept' });
  assert.ok(fs.existsSync(path.join(dir, 'backups', real)));
  assert.deepEqual(Storage.deleteBackup(dir, link), { ok: false, reason: 'path' });
  assert.ok(fs.existsSync(target));
});

// ---- Review 3: the backups folder itself, and one snapshot for rows and protection ----
test('a symlinked backups folder is never listed, pruned, read or deleted from', async (t) => {
  const dir = tmp(); const outside = tmp();
  // 15 valid daily copies outside the intended folder
  for (let d = 1; d <= 15; d++) backupAt(outside, d);
  fs.renameSync(path.join(outside, 'backups'), path.join(outside, 'real'));
  if (!dirLink(t, path.join(outside, 'real'), path.join(dir, 'backups'))) return;
  const before = fs.readdirSync(path.join(outside, 'real')).sort();
  const r = await Storage.usage(dir, { now: NOW });
  assert.deepEqual(r.backups, []);
  assert.equal(kind(r, 'backups').bytes, 0);
  assert.equal(Backup.prune(dir), 0);
  assert.deepEqual(Backup.list(dir), []);
  assert.deepEqual(Backup.protectedState(dir).names, []);
  assert.equal(Backup.protectedState(dir).uncertain, true);
  assert.equal(Storage.deleteBackup(dir, before[0]).ok, false);
  assert.deepEqual(fs.readdirSync(path.join(outside, 'real')).sort(), before);
});

test('a symlinked data folder refuses everything too', async (t) => {
  const real = tmp(); const parent = tmp(); const dir = path.join(parent, 'data');
  const a = backupAt(real, 5); backupAt(real, 12);
  if (!dirLink(t, real, dir)) return;
  assert.deepEqual((await Storage.usage(dir, { now: NOW })).backups, []);
  assert.equal(Backup.prune(dir), 0);
  assert.equal(Storage.deleteBackup(dir, a).ok, false);
  assert.ok(fs.existsSync(path.join(real, 'backups', a)));
});

test('usage: rows and delete options come from one snapshot, also with alternating EIO', async () => {
  const dir = tmp();
  const only = backupAt(dir, 5);
  // the read fails every other time: the snapshot must be taken once
  const real = fs.readFileSync; let n = 0;
  fs.readFileSync = function (p, ...a) { if (typeof p === 'string' && p.endsWith(only) && n++ % 2 === 0) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return real.call(this, p, ...a); };
  let r;
  try { r = await Storage.usage(dir, { now: NOW }); } finally { fs.readFileSync = real; }
  const row = r.backups.find((b) => b.name === only);
  // never "readable but not kept" for the only valid copy, and never a delete option when uncertain
  assert.ok(!(row.readable && !row.kept), JSON.stringify(row));
  assert.equal(row.canDelete, false);
  // a clean read: readable and kept agree, still no delete option
  const r2 = await Storage.usage(dir, { now: NOW });
  assert.deepEqual([r2.backups[0].readable, r2.backups[0].kept, r2.backups[0].canDelete], [true, true, false]);
});

test('usage: one uncertain read removes every delete option', async () => {
  const dir = tmp();
  const oldOne = backupAt(dir, 5); const newest = backupAt(dir, 12);
  const real = fs.readFileSync;
  fs.readFileSync = function (p, ...a) { if (typeof p === 'string' && p.endsWith(newest)) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return real.call(this, p, ...a); };
  let r;
  try { r = await Storage.usage(dir, { now: NOW }); } finally { fs.readFileSync = real; }
  assert.ok(r.backups.every((b) => b.canDelete === false));
  assert.ok(r.backups.find((b) => b.name === oldOne));
});

// Codex 8e2cdb10: the data folder itself is checked before any cache is emptied.
test('clean: a linked data folder deletes nothing, not even in an ordinary cache folder behind it', async (t) => {
  const real = tmp(); const parent = tmp();
  put(path.join(real, 'Cache', 'external.txt'), 7);
  put(path.join(real, 'GPUCache', 'external2.txt'), 7);
  const link = path.join(parent, 'data');
  try { fs.symlinkSync(real, link, 'junction'); } catch (err) { if (process.platform === 'win32') return t.skip('cannot link'); throw err; }
  const r = await Storage.clean(link, { now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.freed, 0);
  assert.ok(fs.existsSync(path.join(real, 'Cache', 'external.txt')));
  assert.ok(fs.existsSync(path.join(real, 'GPUCache', 'external2.txt')));
});

test('clean: a linked cache folder keeps the external files, ordinary siblings are still emptied', async (t) => {
  const dir = tmp(); const outside = tmp();
  put(path.join(outside, 'external.txt'), 7);
  try { fs.symlinkSync(outside, path.join(dir, 'Code Cache'), 'junction'); } catch (err) { if (process.platform === 'win32') return t.skip('cannot link'); throw err; }
  put(path.join(dir, 'Cache', 'x'), 5);
  const r = await Storage.clean(dir, { now: NOW });
  assert.equal(r.freed, 5);
  assert.ok(fs.existsSync(path.join(outside, 'external.txt')));
  assert.ok(!fs.existsSync(path.join(dir, 'Cache', 'x')));
});
