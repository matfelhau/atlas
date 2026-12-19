const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Backup = require('../electron/backup.cjs');
const Store = require('../electron/store.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-bak-'));
const write = (dir, f, v) => fs.writeFileSync(path.join(dir, f), typeof v === 'string' ? v : JSON.stringify(v));
const read = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const files = (dir) => { try { return fs.readdirSync(path.join(dir, Backup.DIR)).sort(); } catch { return []; } };
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime(); // lokal tid, desember 2026
const DATA = { version: 1, sessions: [{ game: 'genshin', start: 1, end: 2 }], owned: { genshin: ['furina'] } };

test('fileName and parseName round-trip for every kind', () => {
  for (const kind of Object.keys(Backup.KEEP)) {
    const name = Backup.fileName(kind, at(18, 2, 5));
    assert.equal(Backup.parseName(name).kind, kind);
    assert.equal(Backup.parseName(name).day, '2026-12-18');
  }
  assert.equal(Backup.fileName('daily', at(18)), 'atlas-backup-2026-12-18.json');
  assert.equal(Backup.fileName('manual', at(18, 2, 5) + 40123), 'atlas-backup-2026-12-18-020540123-manual.json');
  assert.throws(() => Backup.fileName('weird', at(18)));
});

test('parseName rejects paths and other files', () => {
  for (const n of ['../atlas-backup-2026-12-18.json', 'atlas-data.json', 'atlas-backup-2026-12-18.json.tmp', 'atlas-backup-2026-12-18-0205-evil.json', '', null]) {
    assert.equal(Backup.parseName(n), null, String(n));
  }
});

test('dayKey uses the local date, also right around midnight', () => {
  assert.equal(Backup.dayKey(at(18, 23, 59)), '2026-12-18');
  assert.equal(Backup.dayKey(at(19, 0, 1)), '2026-12-19');
});

test('create: nothing to back up without a readable atlas-data.json', () => {
  const dir = tmp();
  assert.equal(Backup.create(dir, 'manual'), null);
  write(dir, 'atlas-data.json', '{broken');
  assert.equal(Backup.create(dir, 'manual'), null);
  assert.deepEqual(files(dir), []);
});

test('create: bundles the user files, skips missing and corrupt ones', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  write(dir, 'history.json', { chars: { furina: [] } });
  write(dir, 'scans.json', '{broken');
  write(dir, 'banners.json', { cache: true });
  const name = Backup.create(dir, 'daily', { at: at(18), version: '0.1.2' });
  const b = Backup.load(dir, name);
  assert.equal(b.version, '0.1.2');
  assert.deepEqual(Object.keys(b.files).sort(), ['atlas-data.json', 'history.json']);
  assert.deepEqual(b.files['atlas-data.json'], DATA);
  assert.ok(!files(dir).some((f) => f.endsWith('.tmp')));
});

test('same-minute manual backups and their before-restore copies can each be recovered', () => {
  const dir = tmp();
  const first = at(18, 10, 1) + 2000;
  const second = at(18, 10, 1) + 40000;
  const other = { ...DATA, sessions: [] };
  write(dir, 'atlas-data.json', DATA);
  const one = Backup.create(dir, 'manual', { at: first });
  write(dir, 'atlas-data.json', other);
  const two = Backup.create(dir, 'manual', { at: second });
  assert.notEqual(one, two);
  assert.deepEqual(Backup.list(dir).map((b) => b.name), [two, one]);
  assert.equal(Backup.restore(dir, one, { at: first + 60000 }), true);
  assert.deepEqual(read(dir, 'atlas-data.json'), DATA);
  assert.equal(Backup.restore(dir, two, { at: second + 60000 }), true);
  assert.deepEqual(read(dir, 'atlas-data.json'), other);
  const undo = Backup.list(dir).filter((b) => b.kind === 'restore');
  assert.deepEqual(undo.map((b) => Backup.load(dir, b.name).files['atlas-data.json']), [DATA, other]);
});

test('legacy minute filenames still restore alongside new backups', () => {
  const dir = tmp();
  const legacy = 'atlas-backup-2026-12-18-1001-manual.json';
  fs.mkdirSync(path.join(dir, Backup.DIR));
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'backup-format-1.json'), path.join(dir, Backup.DIR, legacy));
  write(dir, 'atlas-data.json', DATA);
  Backup.create(dir, 'manual', { at: at(18, 10, 1) + 40000 });
  assert.equal(Backup.restore(dir, legacy, { at: at(19) }), true);
  assert.equal(read(dir, 'atlas-data.json').sessions.length, 2);
});

test('even identical timestamps preserve the most recent restore points up to retention', () => {
  const dir = tmp();
  for (let i = 0; i < Backup.KEEP.update + 8; i++) {
    write(dir, 'atlas-data.json', DATA);
    Backup.create(dir, 'update', { at: at(18), version: String(i) });
  }
  assert.deepEqual(Backup.list(dir).map((b) => b.version), ['12', '11', '10', '9', '8']);
});

test('auto: one daily backup per day', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  assert.equal(Backup.auto(dir, { at: at(18, 1), version: '0.1.2' }).length, 1);
  assert.deepEqual(Backup.auto(dir, { at: at(18, 23), version: '0.1.2' }), []);
  assert.deepEqual(Backup.auto(dir, { at: at(19, 0, 5), version: '0.1.2' }), ['atlas-backup-2026-12-19.json']);
});

for (const code of ['EACCES', 'EIO']) {
  test(`auto: update pruning preserves today's copy after clock rollback and ${code}`, t => {
    const dir = tmp();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    write(dir, 'atlas-data.json', DATA);
    for (let d = 2; d <= 15; d++) Backup.create(dir, 'daily', { at: at(d), version: '1' });
    const file = d => path.join(dir, Backup.DIR, Backup.fileName('daily', at(d)));
    const readFile = fs.readFileSync;
    let blocked = file(2);
    t.mock.method(fs, 'readFileSync', (name, ...args) => {
      if (name === blocked) {
        blocked = null;
        throw Object.assign(new Error('Transient failure'), { code });
      }
      return readFile(name, ...args);
    });
    Backup.create(dir, 'daily', { at: at(1), version: '1' });
    const original = readFile(file(1));
    write(dir, 'atlas-data.json', { ...DATA, sessions: [] });
    blocked = file(1);
    assert.deepEqual(Backup.auto(dir, { at: at(1), version: '2' }), [Backup.fileName('update', at(1))]);
    assert.deepEqual(readFile(file(1)), original);
    assert.equal(Backup.list(dir).filter(b => b.kind === 'daily').length, 14);
  });

  test(`auto: keep today's original backup across ${code} and retry normally`, (t) => {
    const dir = tmp();
    write(dir, 'atlas-data.json', DATA);
    const [name] = Backup.auto(dir, { at: at(18, 1) });
    const target = path.join(dir, Backup.DIR, name);
    const original = fs.readFileSync(target);
    const current = { ...DATA, sessions: [] };
    write(dir, 'atlas-data.json', current);
    const readFile = fs.readFileSync;
    let failures = 0;
    const mock = t.mock.method(fs, 'readFileSync', (file, ...args) => {
      if (file === target && (code === 'EIO' || !failures)) {
        failures++;
        throw Object.assign(new Error('Simulated read failure'), { code });
      }
      return readFile(file, ...args);
    });
    const made = Backup.auto(dir, { at: at(18, 2) });
    mock.mock.restore();
    assert.ok(failures > 0);
    assert.deepEqual(fs.readFileSync(target), original);
    assert.deepEqual(made, []);
    assert.deepEqual(Backup.auto(dir, { at: at(18, 3) }), []);
    assert.deepEqual(Backup.load(dir, name).files['atlas-data.json'], DATA);
    const [next] = Backup.auto(dir, { at: at(19) });
    assert.deepEqual(Backup.load(dir, next).files['atlas-data.json'], current);
  });
}

test('auto: replace a daily backup with broken JSON', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const [name] = Backup.auto(dir, { at: at(18, 1) });
  write(path.join(dir, Backup.DIR), name, '{');
  assert.deepEqual(Backup.auto(dir, { at: at(18, 2) }), [name]);
  assert.deepEqual(Backup.load(dir, name).files['atlas-data.json'], DATA);
});

test('auto: a new Atlas version gets one "before update" backup, not one per start', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  Backup.auto(dir, { at: at(18, 1), version: '0.1.2' });
  const made = Backup.auto(dir, { at: at(18, 2), version: '0.1.3' });
  assert.equal(made.length, 1);
  assert.equal(Backup.parseName(made[0]).kind, 'update');
  assert.deepEqual(Backup.auto(dir, { at: at(18, 3), version: '0.1.3' }), []);
});

test('auto: nothing happens on a fresh install', () => {
  const dir = tmp();
  assert.deepEqual(Backup.auto(dir, { at: at(18), version: '0.1.2' }), []);
  assert.deepEqual(Backup.list(dir), []);
});

for (const [kind, limit] of Object.entries(Backup.KEEP)) {
  test(`create: a full ${kind} quota keeps the new copy after a clock rollback`, () => {
    const dir = tmp();
    write(dir, 'atlas-data.json', DATA);
    const future = Array.from({ length: limit }, (_, i) => Backup.create(dir, kind, { at: at(10 + i) }));
    const current = { ...DATA, sessions: [] };
    write(dir, 'atlas-data.json', current);
    const name = Backup.create(dir, kind, { at: at(1) });
    assert.deepEqual(Backup.load(dir, name)?.files['atlas-data.json'], current);
    assert.deepEqual(files(dir), [name, ...future.slice(1)].sort());
  });
}

test('create: an unreadable new copy cannot displace a readable backup or report success', (t) => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const existing = Array.from({ length: Backup.KEEP.restore }, (_, i) => Backup.create(dir, 'restore', { at: at(1 + i) }));
  const target = path.join(dir, Backup.DIR, Backup.fileName('restore', at(18)));
  const readFile = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    if (file === target) throw new Error('Simulated read failure');
    return readFile(file, ...args);
  });
  assert.throws(() => Backup.create(dir, 'restore', { at: at(18) }), /backup/i);
  assert.deepEqual(Backup.list(dir).map((b) => b.name).sort(), existing);
  Backup.create(dir, 'manual', { at: at(19) });
  assert.deepEqual(Backup.list(dir).filter(b => b.kind === 'restore').map(b => b.name).sort(), existing);
});

test('prune: newer broken restore files never count against the readable quota', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const existing = Array.from({ length: Backup.KEEP.restore }, (_, i) =>
    Backup.create(dir, 'restore', { at: at(1 + i) }));
  for (let i = 0; i < existing.length; i++) {
    write(dir, path.join(Backup.DIR, Backup.fileName('restore', at(10 + i))), '{broken');
  }
  Backup.create(dir, 'manual', { at: at(19) });
  for (const name of existing) assert.ok(Backup.load(dir, name));
  const fresh = Backup.create(dir, 'restore', { at: at(20) });
  assert.deepEqual(Backup.list(dir).filter(b => b.kind === 'restore').map(b => b.name).sort(),
    [...existing.slice(1), fresh].sort());
});

test('prune keeps the newest of each kind and never removes the other kinds', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  for (let d = 1; d <= 20; d++) Backup.create(dir, 'daily', { at: at(d) });
  for (let i = 0; i < 12; i++) Backup.create(dir, 'manual', { at: at(18, 10, i) });
  const all = Backup.list(dir);
  const daily = all.filter((b) => b.kind === 'daily').map((b) => b.day);
  assert.equal(daily.length, Backup.KEEP.daily);
  assert.equal(daily[0], '2026-12-20');
  assert.equal(daily.at(-1), '2026-12-07');
  assert.equal(all.filter((b) => b.kind === 'manual').length, Backup.KEEP.manual);
});

test('list: newest first, with session counts, skipping broken backups', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  Backup.create(dir, 'daily', { at: at(17) });
  Backup.create(dir, 'manual', { at: at(18, 9) });
  write(dir, path.join(Backup.DIR, 'atlas-backup-2026-12-19.json'), '{broken');
  write(dir, path.join(Backup.DIR, 'notes.txt'), 'hi');
  const l = Backup.list(dir);
  assert.deepEqual(l.map((b) => b.kind), ['manual', 'daily']);
  assert.equal(l[0].sessions, 1);
});

test('restore: writes the backup back and keeps a backup of what was there', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  write(dir, 'history.json', { chars: { a: [1] } });
  const name = Backup.create(dir, 'daily', { at: at(17) });
  write(dir, 'atlas-data.json', { version: 1, sessions: [] });
  write(dir, 'history.json', { chars: {} });
  assert.equal(Backup.restore(dir, name, { at: at(18) }), true);
  assert.deepEqual(read(dir, 'atlas-data.json'), DATA);
  assert.deepEqual(read(dir, 'history.json'), { chars: { a: [1] } });
  const before = Backup.list(dir).find((b) => b.kind === 'restore');
  assert.equal(before.sessions, 0);
  // ...og gjenopprettingen kan angres med den.
  assert.equal(Backup.restore(dir, before.name, { at: at(18, 13) }), true);
  assert.deepEqual(read(dir, 'atlas-data.json').sessions, []);
});

test('restore: leaves files that were not in the backup alone', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'daily', { at: at(17) });
  write(dir, 'scans.json', { chars: { furina: {} } });
  assert.equal(Backup.restore(dir, name, { at: at(18) }), true);
  assert.deepEqual(read(dir, 'scans.json'), { chars: { furina: {} } });
});

test('restore and load refuse unknown names and path tricks', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  assert.equal(Backup.restore(dir, '../atlas-data.json'), false);
  assert.equal(Backup.restore(dir, 'atlas-backup-2020-01-01.json'), false);
  assert.equal(Backup.load(dir, '/etc/passwd'), null);
});

test('valid: needs the current format and an atlas-data object', () => {
  assert.equal(Backup.valid({ format: 1, files: { 'atlas-data.json': {} } }), true);
  assert.equal(Backup.valid({ format: 2, files: { 'atlas-data.json': {} } }), false);
  assert.equal(Backup.valid({ format: 1, files: { 'atlas-data.json': [] } }), false);
  assert.equal(Backup.valid({ format: 1, files: {} }), false);
  assert.equal(Backup.valid(null), false);
});

test('a backup made today can still be restored by later versions (frozen format 1 fixture)', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, Backup.DIR));
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'backup-format-1.json'), path.join(dir, Backup.DIR, 'atlas-backup-2026-12-18.json'));
  assert.equal(Backup.restore(dir, 'atlas-backup-2026-12-18.json', { at: at(19) }), true);
  const s = new Store(dir);
  assert.equal(s.data.sessions.length, 2);
  assert.deepEqual(s.data.owned.genshin, ['furina']);
});

test('store: a corrupt data file is kept aside and the newest backup is loaded', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'daily', { at: at(17) });
  write(dir, 'atlas-data.json', '{half a fi');
  const s = new Store(dir);
  assert.equal(s.recovered, name);
  assert.deepEqual(s.data.sessions, DATA.sessions);
  const aside = fs.readdirSync(dir).filter((f) => f.startsWith('atlas-data.corrupt-'));
  assert.equal(aside.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, aside[0]), 'utf8'), '{half a fi');
});

test('store: a missing data file is a fresh start, not a recovery', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  Backup.create(dir, 'daily', { at: at(17) });
  fs.rmSync(path.join(dir, 'atlas-data.json'));
  const s = new Store(dir);
  assert.equal(s.recovered, null);
  assert.deepEqual(s.data.sessions, []);
});

test('store: cancel drops a planned write', async () => {
  const dir = tmp();
  const s = new Store(dir);
  s.data.sessions.push({ game: 'g', start: 1, end: 2 });
  s.save(10);
  s.cancel();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(!fs.existsSync(path.join(dir, 'atlas-data.json')));
});

test('restoreSafely: a broken backup stops nothing', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  fs.mkdirSync(path.join(dir, Backup.DIR));
  write(dir, path.join(Backup.DIR, 'atlas-backup-2026-12-17.json'), '{broken');
  const calls = [];
  const ok = Backup.restoreSafely(dir, 'atlas-backup-2026-12-17.json', { stop: () => calls.push('stop'), resume: () => calls.push('resume') });
  assert.equal(ok, false);
  assert.deepEqual(calls, []);
});

test('restoreSafely: stops, restores, and does not resume on success', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'daily', { at: at(17) });
  write(dir, 'atlas-data.json', { version: 1, sessions: [] });
  const calls = [];
  assert.equal(Backup.restoreSafely(dir, name, { at: at(18), stop: () => calls.push('stop'), resume: () => calls.push('resume') }), true);
  assert.deepEqual(calls, ['stop']);
  assert.deepEqual(read(dir, 'atlas-data.json'), DATA);
});

test('restoreSafely: resumes when the restore fails after stopping', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'daily', { at: at(17) });
  const calls = [];
  // stop() fjerner backupen, så selve gjenopprettingen feiler.
  const stop = () => { calls.push('stop'); fs.rmSync(path.join(dir, Backup.DIR, name)); };
  assert.equal(Backup.restoreSafely(dir, name, { at: at(18), stop, resume: () => calls.push('resume') }), false);
  assert.deepEqual(calls, ['stop', 'resume']);
  assert.deepEqual(read(dir, 'atlas-data.json'), DATA);
});
