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

test('restoring a backup cannot re-enable screen reading', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const settings = require('../electron/settings.cjs');
  const data = structuredClone(DATA);
  settings.write(data, 'scanner', true);
  write(dir, 'atlas-data.json', data);
  const name = Backup.create(dir, 'manual', { at: at(18) });
  assert.equal(settings.read(Backup.latest(dir).data).scanner, false);
  write(dir, 'atlas-data.json', DATA);
  assert.ok(Backup.restore(dir, name, { at: at(19) }));
  const result = read(dir, 'atlas-data.json');
  assert.equal(settings.read(result).scanner, false);
  assert.deepEqual(result.owned, DATA.owned);
});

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

// ---- Restore preview (idé 155) ----
const S = (game, start, end = start + 3600000) => ({ game, start, end });
const pack = (data, extra = {}, at0 = at(15, 4)) => ({ format: 1, at: at0, version: '0.1.3', files: { 'atlas-data.json': { version: 1, ...data }, ...extra } });
const cur = (data, builds = {}, history = { chars: {} }) => ({ data: { version: 1, sessions: [], ...data }, builds, history });
const nm = { nameOf: (id) => id.toUpperCase(), gameName: (id) => id === 'genshin' ? 'Genshin Impact' : id };

test('compare: two sessions after the backup are removed, newest first, with game start and end', () => {
  const b = pack({ sessions: [S('genshin', 100)] });
  const r = Backup.compare(b, cur({ sessions: [S('genshin', 100), S('genshin', 500, 900), S('hsr', 800, 1000)] }), nm);
  assert.equal(r.ok, true);
  assert.equal(r.groups.removed.sessions.count, 2);
  assert.deepEqual(r.groups.removed.sessions.rows, [{ game: 'hsr', start: 800, end: 1000 }, { game: 'genshin', start: 500, end: 900 }]);
  assert.equal(r.groups.added.sessions.count, 0);
  assert.equal(r.groups.replaced.sessions.count, 0);
  assert.equal(r.at, at(15, 4));
});

test('compare: a session only in the backup is added; same start with another end is replaced', () => {
  const b = pack({ sessions: [S('genshin', 100, 200), S('hsr', 300, 400)] });
  const r = Backup.compare(b, cur({ sessions: [S('genshin', 100, 150)] }), nm);
  assert.deepEqual(r.groups.added.sessions.rows, [{ game: 'hsr', start: 300, end: 400 }]);
  assert.deepEqual(r.groups.replaced.sessions.rows, [{ game: 'genshin', start: 100, end: 200 }]);
  assert.equal(r.groups.removed.sessions.count, 0);
});

const sess = (r) => ({ removed: r.groups.removed.sessions.rows, replaced: r.groups.replaced.sessions.rows, added: r.groups.added.sessions.rows });
const MIN = 60000;
const TEN = S('genshin', 1000, 1000 + 10 * MIN);
const TWENTY = S('genshin', 1000, 1000 + 20 * MIN);

test('compare: duplicate start in current data, only the longer in the backup, is never "matches" (either row order)', () => {
  const b = pack({ sessions: [TWENTY] });
  for (const rows of [[TEN, TWENTY], [TWENTY, TEN]]) {
    const r = Backup.compare(b, cur({ sessions: rows }), nm);
    assert.deepEqual(sess(r), { removed: [{ game: 'genshin', start: 1000, end: TEN.end }], replaced: [], added: [] });
  }
});

test('compare: identical duplicates on both sides match', () => {
  const b = pack({ sessions: [TEN, TEN] });
  const r = Backup.compare(b, cur({ sessions: [TEN, TEN] }), nm);
  assert.deepEqual(sess(r), { removed: [], replaced: [], added: [] });
});

test('compare: one identical copy in the backup against two in current removes one', () => {
  const r = Backup.compare(pack({ sessions: [TEN] }), cur({ sessions: [TEN, TEN] }), nm);
  assert.equal(r.groups.removed.sessions.count, 1);
  assert.equal(r.groups.added.sessions.count + r.groups.replaced.sessions.count, 0);
});

test('compare: duplicates in the backup only are added, in any order', () => {
  const b = pack({ sessions: [TEN, TWENTY] });
  for (const rows of [[TEN], [TWENTY]]) {
    const r = Backup.compare(b, cur({ sessions: rows }), nm);
    assert.equal(r.groups.added.sessions.count, 1);
    assert.equal(r.groups.removed.sessions.count + r.groups.replaced.sessions.count, 0);
  }
  const both = Backup.compare(pack({ sessions: [TWENTY, TEN] }), cur({ sessions: [] }), nm);
  assert.equal(both.groups.added.sessions.count, 2);
});

test('compare: leftover duplicates pair as replacement plus removal, independent of order', () => {
  const A = S('genshin', 1000, 5000);
  const B = S('genshin', 1000, 6000);
  const C = S('genshin', 1000, 7000);
  const b = pack({ sessions: [C] });
  const r1 = Backup.compare(b, cur({ sessions: [A, B] }), nm);
  const r2 = Backup.compare(b, cur({ sessions: [B, A] }), nm);
  assert.deepEqual(sess(r1), sess(r2));
  assert.equal(r1.groups.replaced.sessions.count, 1);
  assert.equal(r1.groups.removed.sessions.count, 1);
  assert.equal(r1.groups.added.sessions.count, 0);
});

test('compare: games only in current data are removed, games only in the backup are added', () => {
  const b = pack({ sessions: [S('hsr', 1)], owned: { zzz: ['anby'] } });
  const r = Backup.compare(b, cur({ sessions: [S('genshin', 1)], wishlist: { nte: [] } }), nm);
  assert.deepEqual(r.groups.removed.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
  assert.deepEqual(r.groups.added.games.rows.map((g) => g.id), ['hsr', 'zzz']);
});

test('compare: builds removed, added and replaced by character id', () => {
  const b = pack({}, { 'scans.json': { chars: { a: { lv: 1 }, b: { lv: 2 }, c: { lv: 9 } } } });
  const r = Backup.compare(b, cur({}, { a: { lv: 1 }, c: { lv: 8 }, d: { lv: 3 } }), nm);
  assert.deepEqual(r.groups.removed.builds.rows, [{ id: 'd', name: 'D' }]);
  assert.deepEqual(r.groups.added.builds.rows, [{ id: 'b', name: 'B' }]);
  assert.deepEqual(r.groups.replaced.builds.rows, [{ id: 'c', name: 'C' }]);
});

test('compare: scans.json absent gives untouched and no build rows', () => {
  const r = Backup.compare(pack({}), cur({}, { a: { lv: 1 } }), nm);
  assert.deepEqual(r.untouched, ['history.json', 'scans.json']);
  for (const g of Object.values(r.groups)) assert.deepEqual(g.builds, { count: 0, rows: [] });
});

test('compare: a changed wishlist is replaced with item counts; identical data gives three empty groups', () => {
  const b = pack({ wishlist: { genshin: ['a', 'b', 'c', 'd', 'e', 'f'] } }, { 'scans.json': {}, 'history.json': { chars: {} } });
  const r = Backup.compare(b, cur({ wishlist: { genshin: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } }), nm);
  assert.deepEqual(r.groups.replaced.sections.rows, [{ key: 'wishlist', from: 7, to: 6 }]);
  const same = Backup.compare(b, cur({ wishlist: { genshin: ['a', 'b', 'c', 'd', 'e', 'f'] }, visit: { last: 5 }, active: { genshin: 1 } }), nm);
  assert.equal(same.ok, true);
  assert.deepEqual(same.untouched, []);
  for (const g of Object.values(same.groups)) for (const k of Object.values(g)) assert.deepEqual(k, { count: 0, rows: [] });
});

test('compare: a section only in current data is removed, only in the backup is added', () => {
  const r = Backup.compare(pack({ goals: { genshin: [1] } }), cur({ notes: { x: 1 } }), nm);
  assert.deepEqual(r.groups.removed.sections.rows, [{ key: 'notes', from: 1, to: 0 }]);
  assert.deepEqual(r.groups.added.sections.rows, [{ key: 'goals', from: 0, to: 1 }]);
});

test('compare: max caps rows while count stays full', () => {
  const many = Array.from({ length: 8 }, (_, i) => S('genshin', 1000 + i));
  const r = Backup.compare(pack({}), cur({ sessions: many }), { ...nm, max: 5 });
  assert.equal(r.groups.removed.sessions.count, 8);
  assert.deepEqual(r.groups.removed.sessions.rows.map((x) => x.start), [1007, 1006, 1005, 1004, 1003]);
  assert.equal(Backup.compare(pack({}), cur({ sessions: many }), nm).groups.removed.sessions.rows.length, 5);
});

test('inspect: each unreadable case gives ok false with its reason', () => {
  const why = (b) => Backup.inspect(b).problems;
  assert.deepEqual(why({ ...pack({}), format: 2 }), [{ file: 'backup', reason: 'format' }]);
  assert.deepEqual(why({ format: 1, files: {} }), [{ file: 'atlas-data.json', reason: 'unreadable' }]);
  assert.deepEqual(why(pack({ sessions: {} })), [{ file: 'atlas-data.json', key: 'sessions', reason: 'type' }]);
  assert.deepEqual(why(pack({ sessions: [S('genshin', 1), { game: 'x' }, null] })), [{ file: 'atlas-data.json', key: 'sessions', count: 2, reason: 'sessions' }]);
  assert.deepEqual(why(pack({}, { 'scans.json': 'oops' })), [{ file: 'scans.json', reason: 'unreadable' }]);
  assert.deepEqual(why(pack({}, { 'history.json': [] })), [{ file: 'history.json', reason: 'unreadable' }]);
  assert.deepEqual(why(null), [{ file: 'backup', reason: 'unreadable' }]);
  assert.deepEqual(why({ error: 'unreadable' }), [{ file: 'backup', reason: 'unreadable' }]);
  assert.equal(Backup.inspect(pack({ sessions: [S('genshin', 1)] }, { 'scans.json': {} })).ok, true);
  const bad = Backup.compare({ ...pack({}), format: 2 }, cur({}), nm);
  assert.equal(bad.ok, false);
  assert.equal(bad.groups, undefined);
});

test('compare: a current part of the wrong type is unknown, never zero', () => {
  const r = Backup.compare(pack({ sessions: [S('genshin', 1)] }, { 'scans.json': { chars: { a: {} } } }), { data: { sessions: 'broken' }, builds: undefined, history: { chars: {} } }, nm);
  assert.equal(r.ok, true);
  assert.deepEqual(r.currentUnknown, ['atlas-data.json', 'scans.json']);
  for (const g of Object.values(r.groups)) for (const k of ['games', 'sessions', 'sections', 'builds']) assert.deepEqual(g[k], { count: null, rows: [] });
  const rec = Backup.compare(pack({}), { ...cur({}), recovered: 'atlas-backup-2026-12-14.json' }, nm);
  assert.deepEqual(rec.currentUnknown, ['atlas-data.json']);
  assert.equal(rec.groups.removed.sessions.count, null);
});

test('raw rejects bad names and unreadable files; raw and compare change nothing on disk', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'manual', { at: at(15, 4) });
  fs.writeFileSync(path.join(dir, Backup.DIR, 'atlas-backup-2026-12-01.json'), '{nope');
  assert.deepEqual(Backup.raw(dir, '../atlas-data.json'), { error: 'unreadable' });
  assert.deepEqual(Backup.raw(dir, 'atlas-backup-2026-12-01.json'), { error: 'unreadable' });
  assert.deepEqual(Backup.raw(dir, 'atlas-backup-2026-12-02.json'), { error: 'unreadable' });
  const snap = () => [dir, path.join(dir, Backup.DIR)].flatMap((d) => fs.readdirSync(d).sort().map((f) => [f, fs.statSync(path.join(d, f)).mtimeMs, fs.statSync(path.join(d, f)).isFile() ? fs.readFileSync(path.join(d, f), 'utf8') : '']));
  const before = snap();
  const r = Backup.compare(Backup.raw(dir, name), cur({ sessions: [S('genshin', 9)] }), nm);
  assert.equal(r.ok, true);
  assert.deepEqual(snap(), before);
});

test('restoreFlow: the old path asks first, the confirmed path skips the dialog; both make the restore backup', async () => {
  for (const confirmed of [false, true]) {
    const dir = tmp();
    write(dir, 'atlas-data.json', DATA);
    const name = Backup.create(dir, 'manual', { at: at(14) });
    write(dir, 'atlas-data.json', { ...DATA, owned: {} });
    let asked = 0;
    const ok = await Backup.restoreFlow(dir, name, { confirmed, confirm: async () => { asked++; return true; }, at: at(15) });
    assert.equal(ok, true);
    assert.equal(asked, confirmed ? 0 : 1);
    assert.deepEqual(read(dir, 'atlas-data.json').owned, { genshin: ['furina'] });
    assert.equal(files(dir).filter((f) => f.endsWith('-restore.json')).length, 1);
  }
});

test('restoreFlow: declining writes nothing; a confirmed but unreadable backup is refused', async () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'manual', { at: at(14) });
  write(dir, 'atlas-data.json', { ...DATA, owned: {} });
  assert.equal(await Backup.restoreFlow(dir, name, { confirm: async () => false }), false);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, {});
  assert.equal(files(dir).length, 1);
  const p = path.join(dir, Backup.DIR, name);
  const b = read(path.join(dir, Backup.DIR), name);
  b.files['atlas-data.json'].sessions = [{ game: 'x' }];
  fs.writeFileSync(p, JSON.stringify(b));
  assert.equal(await Backup.restoreFlow(dir, name, { confirmed: true }), false);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, {});
  assert.equal(files(dir).length, 1);
});

// ---- Codex review fixes (PR 302) ----
test('compare: a snapshot only in current history is reported, never "matches"', () => {
  const b = pack({}, { 'history.json': { chars: {} } });
  const r = Backup.compare(b, cur({}, {}, { chars: { furina: [{ at: 1, build: { level: 90 } }] } }), nm);
  assert.equal(r.groups.removed.sections.count, 1);
  assert.deepEqual(r.groups.removed.sections.rows, [{ key: 'buildHistory', from: 1, to: 0 }]);
  const same = Backup.compare(b, cur({}, {}, { chars: {} }), nm);
  assert.equal(same.groups.removed.sections.count + same.groups.added.sections.count + same.groups.replaced.sections.count, 0);
});

test('compare: changed history on both sides is replaced; history only in the backup is added', () => {
  const snap = (n) => ({ chars: { a: Array.from({ length: n }, (_, i) => ({ at: i })) } });
  const r = Backup.compare(pack({}, { 'history.json': snap(3) }), cur({}, {}, snap(1)), nm);
  assert.deepEqual(r.groups.replaced.sections.rows, [{ key: 'buildHistory', from: 1, to: 3 }]);
  const a = Backup.compare(pack({}, { 'history.json': snap(2) }), cur({}, {}, { chars: {} }), nm);
  assert.equal(a.groups.added.sections.count, 1);
});

test('restoreFlow: a format-1 package with a bad session row is refused on both paths, before stop or any write', async () => {
  for (const confirmed of [false, true]) {
    const dir = tmp();
    write(dir, 'atlas-data.json', DATA);
    const name = Backup.create(dir, 'manual', { at: at(14) });
    const b = read(path.join(dir, Backup.DIR), name);
    b.files['atlas-data.json'].sessions = [{}];
    fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
    write(dir, 'atlas-data.json', { ...DATA, owned: {} });
    let stopped = 0;
    const ok = await Backup.restoreFlow(dir, name, { confirmed, confirm: async () => true, stop: () => { stopped++; }, at: at(15) });
    assert.equal(ok, false);
    assert.equal(stopped, 0);
    assert.deepEqual(read(dir, 'atlas-data.json').owned, {});
    assert.equal(files(dir).length, 1);
  }
});

test('restoreSafely: an unreadable package stops nothing even when called directly', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'manual', { at: at(14) });
  const b = read(path.join(dir, Backup.DIR), name);
  b.files['atlas-data.json'].sessions = [{}];
  fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
  let stopped = 0;
  assert.equal(Backup.restoreSafely(dir, name, { stop: () => { stopped++; } }), false);
  assert.equal(stopped, 0);
});

test('compare: real Scanner.save() output, unchanged and level change', () => {
  const Scanner = require('../electron/scanner.cjs');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-scan-'));
  const file = path.join(tmp, 'scans.json');
  const s = Object.create(Scanner.prototype);
  s.file = file;
  s.save({ furina: { level: 80, updated: 1 } });
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  const same = Backup.compare(pack({}, { 'scans.json': saved }), cur({}, { furina: { level: 80, updated: 1 } }), nm);
  for (const g of Object.values(same.groups)) assert.deepEqual(g.builds, { count: 0, rows: [] });
  const lvl = Backup.compare(pack({}, { 'scans.json': saved }), cur({}, { furina: { level: 90, updated: 2 } }), nm);
  assert.deepEqual(lvl.groups.replaced.builds.rows.map((r) => r.id), ['furina']);
  assert.equal(lvl.groups.removed.builds.count, 0);
  assert.equal(lvl.groups.added.builds.count, 0);
});

test('inspect: a scans.json or history.json envelope with bad chars is unreadable', () => {
  const why = (b) => Backup.inspect(b).problems;
  assert.deepEqual(why(pack({}, { 'scans.json': { chars: 'bad' } })), [{ file: 'scans.json', reason: 'unreadable' }]);
  assert.deepEqual(why(pack({}, { 'history.json': { chars: [] } })), [{ file: 'history.json', reason: 'unreadable' }]);
  assert.equal(Backup.inspect(pack({}, { 'scans.json': { chars: {} } })).ok, true);
});

// ---- Codex review fixes (PR 302): confirmation is bound to what was previewed ----
const stalePrep = () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const name = Backup.create(dir, 'manual', { at: at(14) });
  const live = { data: { ...DATA, owned: {}, charNotes: {} }, builds: {}, history: { chars: {} } };
  const current = () => live;
  const shown = Backup.compare(Backup.raw(dir, name), live, nm);
  return { dir, name, live, current, shown };
};

test('compare: ok result carries a fingerprint that changes with the backup or the current data', () => {
  const { dir, name, live, shown } = stalePrep();
  assert.match(shown.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(Backup.compare(Backup.raw(dir, name), live, nm).fingerprint, shown.fingerprint);
  assert.notEqual(Backup.compare(Backup.raw(dir, name), { ...live, data: { ...live.data, charNotes: { a: 'x' } } }, nm).fingerprint, shown.fingerprint);
  assert.equal(Backup.compare({ format: 9 }, live, nm).fingerprint, undefined);
});

test('restoreFlow: an unchanged fingerprint still restores', async () => {
  const { dir, name, current, shown } = stalePrep();
  const ok = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm, at: at(15) });
  assert.equal(ok, true);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, { genshin: ['furina'] });
});

test('restoreFlow: a backup replaced under the same name after the preview is refused with a fresh preview', async () => {
  const { dir, name, current, shown } = stalePrep();
  const b = read(path.join(dir, Backup.DIR), name);
  b.files['atlas-data.json'].owned = { genshin: ['nahida'] };
  fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
  write(dir, 'atlas-data.json', { ...DATA, owned: {} });
  let stopped = 0;
  const r = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm, stop: () => { stopped++; }, at: at(15) });
  assert.equal(r.stale, true);
  assert.equal(r.preview.ok, true);
  assert.notEqual(r.preview.fingerprint, shown.fingerprint);
  assert.equal(stopped, 0);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, {});
  assert.equal(files(dir).length, 1);
  // confirming the new preview restores
  const again = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: r.preview.fingerprint, current, compareOpts: nm, at: at(16) });
  assert.equal(again, true);
});

test('restoreFlow: a local note added after the preview is refused with a fresh preview that shows it', async () => {
  const { dir, name, live, current, shown } = stalePrep();
  live.data = { ...live.data, charNotes: { genshin: { furina: 'my note' } } };
  const r = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm, at: at(15) });
  assert.equal(r.stale, true);
  assert.ok(r.preview.groups.removed.sections.rows.some((x) => x.key === 'charNotes'));
  assert.deepEqual(read(dir, 'atlas-data.json'), DATA);
  assert.equal(files(dir).length, 1);
});

test('restoreFlow: an invalid backup is still rejected on the fingerprint path', async () => {
  const { dir, name, current, shown } = stalePrep();
  const b = read(path.join(dir, Backup.DIR), name);
  b.files['atlas-data.json'].sessions = [{}];
  fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
  assert.equal(await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm }), false);
});

function swapInC(dir, name) {
  const b = read(path.join(dir, Backup.DIR), name);
  b.files['atlas-data.json'].owned = { genshin: ['nahida'] }; // valid backup C
  fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
}

test('restoreFlow: a stop callback that swaps in a valid backup C restores the verified A, never C', async () => {
  const { dir, name, current, shown } = stalePrep();
  const r = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm, stop: () => swapInC(dir, name), at: at(15) });
  assert.equal(r, true);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, { genshin: ['furina'] });
});

test('restoreFlow: the legacy confirm() path restores the verified package even if the file is swapped during the dialog and stop', async () => {
  const { dir, name } = stalePrep();
  const r = await Backup.restoreFlow(dir, name, { confirm: async () => { swapInC(dir, name); return true; }, stop: () => swapInC(dir, name), at: at(15) });
  assert.equal(r, true);
  assert.deepEqual(read(dir, 'atlas-data.json').owned, { genshin: ['furina'] });
});

test('compare: passes (Welkin) count as game data in both directions', () => {
  const welkin = { passes: { genshin: { welkin: { last: '2026-12-30', days: ['2026-12-14'] } } } };
  const removed = Backup.compare(pack({}), cur(welkin), nm);
  assert.deepEqual(removed.groups.removed.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
  assert.equal(removed.groups.added.games.count, 0);
  const added = Backup.compare(pack(welkin), cur({}), nm);
  assert.deepEqual(added.groups.added.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
  assert.equal(added.groups.removed.games.count, 0);
});

test('every store section is classed for restore preview: game-keyed, session-keyed, nested or other', () => {
  const { EMPTY } = require('../electron/migrate.cjs');
  const known = new Set([...Backup.GAME_SECTIONS, ...Backup.SESSION_SECTIONS, ...Object.keys(Backup.NESTED_SECTIONS), ...Backup.OTHER_SECTIONS]);
  const missing = Object.keys(EMPTY).filter((k) => !known.has(k));
  assert.deepEqual(missing, [], 'add new store keys to a list in electron/backup.cjs');
  const all = [...Backup.GAME_SECTIONS, ...Backup.SESSION_SECTIONS, ...Object.keys(Backup.NESTED_SECTIONS), ...Backup.OTHER_SECTIONS];
  assert.equal(new Set(all).size, all.length, 'no section is in two lists');
});

// Codex on #302: a game whose only data is one section (gallery, for example) must show as changed both ways.
const onlyGenshin = {
  ...Object.fromEntries(Backup.GAME_SECTIONS.map((k) => [k, { [k]: { genshin: { x: 1 } } }])),
  journal: { journal: { 'genshin:1765000000000': { text: 'note' } } },
  away: { away: { 'genshin:1765000000000': [{ from: 1, to: 2 }] } },
  checklist: { checklist: { checks: { genshin: { d1: '2026-12-18' } }, days: [] } },
};
for (const [section, data] of Object.entries(onlyGenshin)) {
  test(`compare: ${section} as the only game data counts as Genshin in both directions`, () => {
    const removed = Backup.compare(pack({}), cur(data), nm);
    assert.deepEqual(removed.groups.removed.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
    assert.equal(removed.groups.added.games.count, 0);
    const added = Backup.compare(pack(data), cur({}), nm);
    assert.deepEqual(added.groups.added.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
    assert.equal(added.groups.removed.games.count, 0);
  });
}

// Codex on #302: the Genshin double-drop counter from fixture 0.1.74 alone must count as an added or removed game.
test('compare: the 0.1.74 doubleDrops counter alone shows Genshin in both directions', () => {
  const fixture = require('./fixtures/data/0.1.74-double-drops.json');
  const data = { doubleDrops: fixture.doubleDrops };
  const removed = Backup.compare(pack({}), cur(data), nm);
  assert.deepEqual(removed.groups.removed.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
  const added = Backup.compare(pack(data), cur({}), nm);
  assert.deepEqual(added.groups.added.games.rows, [{ id: 'genshin', name: 'Genshin Impact' }]);
});

test('compare: checklist days and session keys never show up as games', () => {
  const data = { checklist: { checks: {}, days: ['2026-12-18'] }, journal: { 'genshin:1765000000000': { text: 'a' } } };
  const r = Backup.compare(pack({}), cur(data), nm);
  assert.deepEqual(r.groups.removed.games.rows.map((g) => g.id), ['genshin']);
});

// Codex on #302: resolutions is keyed by year, so a changed annual rule is a changed section and never a game.
test('compare: two changed annual rules in fixture 0.1.75 are a replaced section, never games', () => {
  const fixture = require('./fixtures/data/0.1.75-resolutions.json');
  const mine = JSON.parse(JSON.stringify(fixture.resolutions));
  const theirs = JSON.parse(JSON.stringify(fixture.resolutions));
  mine['2026'][0].n = 25;
  mine['2026'][1].goal = 'g-2';
  const r = Backup.compare(pack({ resolutions: theirs }), cur({ resolutions: mine }), nm);
  assert.equal(r.ok, true);
  for (const g of ['removed', 'added']) assert.equal(r.groups[g].games.count, 0);
  assert.equal(r.groups.replaced.games.count, 0);
  assert.deepEqual(r.groups.replaced.sections.rows, [{ key: 'resolutions', from: 2, to: 2 }]);
  const years = Backup.compare(pack({ resolutions: theirs }), cur({}), nm);
  assert.equal(years.groups.added.games.count, 0);
  assert.deepEqual(years.groups.added.sections.rows, [{ key: 'resolutions', from: 0, to: 2 }]);
});

// Codex on #302: a wrong top-level type (version: {}) must be refused before stop or any write, on both paths.
test('inspect and restoreFlow: version {} in atlas-data.json is refused before stop or any write', async () => {
  const bad = pack({ version: {} });
  const insp = Backup.inspect(bad);
  assert.equal(insp.ok, false);
  assert.deepEqual(insp.problems, [{ file: 'atlas-data.json', key: 'version', reason: 'type' }]);
  assert.equal(Backup.compare(bad, cur({}), nm).ok, false);
  for (const confirmed of [false, true]) {
    const dir = tmp();
    write(dir, 'atlas-data.json', DATA);
    const name = Backup.create(dir, 'manual', { at: at(14) });
    const b = read(path.join(dir, Backup.DIR), name);
    b.files['atlas-data.json'].version = {};
    fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(b));
    write(dir, 'atlas-data.json', { ...DATA, owned: {} });
    let stopped = 0;
    const ok = await Backup.restoreFlow(dir, name, { confirmed, confirm: async () => true, stop: () => { stopped++; }, at: at(15) });
    assert.equal(ok, false);
    assert.equal(stopped, 0);
    assert.deepEqual(read(dir, 'atlas-data.json').owned, {});
    assert.equal(files(dir).length, 1);
  }
});

// Review on #302: the tracker rewrites active.<game>.seen on every poll while a game runs. That must not make the
// confirmation stale, but a changed session row still must.
test('compare: fingerprint ignores active, visit and version but not sessions', () => {
  const { dir, name, live, shown } = stalePrep();
  const fp = (data) => Backup.compare(Backup.raw(dir, name), { ...live, data: { ...live.data, ...data } }, nm).fingerprint;
  assert.equal(fp({ active: { genshin: { start: 1, seen: 999 } } }), shown.fingerprint, 'active.seen changed');
  assert.equal(fp({ active: { genshin: { start: 1, seen: 1000 } }, visit: { genshin: 5 }, version: 99 }), shown.fingerprint);
  assert.notEqual(fp({ sessions: [...(live.data.sessions || []), { game: 'genshin', start: 1, end: 2 }] }), shown.fingerprint, 'new session row');
});

test('restoreFlow: a game polled between preview and confirm still restores', async () => {
  const { dir, name, live, shown } = stalePrep();
  let data = live.data;
  const current = () => ({ ...live, data });
  data = { ...live.data, active: { genshin: { start: 1, seen: 12345 } } };
  const r = await Backup.restoreFlow(dir, name, { confirmed: true, fingerprint: shown.fingerprint, current, compareOpts: nm, stop: () => {}, at: at(15) });
  assert.notEqual(r?.stale, true);
});

// ---- protectedNames (idé 163) ----
const packAt = (atMs) => ({ format: 1, at: atMs, version: '', files: { 'atlas-data.json': DATA } });
const putB = (dir, name, atMs) => { fs.mkdirSync(path.join(dir, Backup.DIR), { recursive: true }); fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify(packAt(atMs))); };

test('protectedNames: none, one, several kinds, unreadable newest', () => {
  const dir = tmp();
  assert.deepEqual(Backup.protectedNames(dir), []);
  putB(dir, Backup.fileName('daily', at(10)), at(10));
  assert.deepEqual(Backup.protectedNames(dir), [Backup.fileName('daily', at(10))]);
  putB(dir, Backup.fileName('restore', at(11)), at(11));
  putB(dir, Backup.fileName('manual', at(12)), at(12));
  assert.deepEqual(Backup.protectedNames(dir), [Backup.fileName('manual', at(12)), Backup.fileName('restore', at(11))]);
  // newest file is unreadable: the newest readable one is protected instead
  fs.writeFileSync(path.join(dir, Backup.DIR, Backup.fileName('manual', at(14))), '{broken');
  assert.equal(Backup.protectedNames(dir)[0], Backup.fileName('manual', at(12)));
  // newest backup is a restore copy: one name only
  putB(dir, Backup.fileName('restore', at(15)), at(15));
  assert.deepEqual(Backup.protectedNames(dir), [Backup.fileName('restore', at(15))]);
});

test('prune never removes a protected name, also when the clock is set back', () => {
  const dir = tmp();
  // A restore copy whose bundle time is the newest, but whose name sorts oldest (clock set back).
  const old = Backup.fileName('restore', at(1));
  putB(dir, old, at(28));
  for (let d = 2; d <= 8; d++) putB(dir, Backup.fileName('restore', at(d)), at(d));
  assert.equal(Backup.protectedNames(dir)[0], old);
  Backup.prune(dir);
  assert.ok(files(dir).includes(old));
  assert.equal(files(dir).filter((n) => n.includes('restore')).length, 5);
  // 20 daily backups: the newest readable and the newest restore copy stay
  const d2 = tmp();
  putB(d2, Backup.fileName('restore', at(1)), at(1));
  for (let d = 1; d <= 20; d++) Backup.create(d2, 'daily', { at: at(d) });
  const names = Backup.protectedNames(d2);
  for (const n of names) assert.ok(files(d2).includes(n));
  assert.ok(files(d2).includes(Backup.fileName('restore', at(1))));
});

test('rank-only game additions and removals appear in restore previews', () => {
  const ranks = { hsr: { 'march-7th': { rank: 0, at: 100, src: 'manual' } } };
  assert.equal(Backup.compare(pack({ ranks: [] }), cur({})).ok, false);
  assert.equal(Backup.compare(pack({ ranks }), cur({})).groups.added.games.count, 1);
  assert.equal(Backup.compare(pack({}), cur({ ranks })).groups.removed.games.count, 1);
});

// scanner-games: a backup whose only game content is scanned.hsr must list Star Rail, and restore must return it unchanged.
test('scanned is a game section; a backup with only scanned.hsr shows Star Rail in compare and the restore preview, and restores unchanged', async () => {
  assert.ok(Backup.GAME_SECTIONS.includes('scanned'));
  assert.ok(!Backup.OTHER_SECTIONS.includes('scanned'));
  const scanned = { hsr: { seele: { level: 80, levelMax: 80, stats: { crit_rate: 12.5 }, weapon: { name: 'In the Night', id: 20000, level: 70, rank: 1 }, at: 1765000000000 } } };
  const sr = { id: 'hsr', name: 'hsr' };
  const added = Backup.compare(pack({ scanned }), cur({}), nm);
  assert.deepEqual(added.groups.added.games.rows, [sr]);
  assert.equal(added.groups.removed.games.count, 0);
  const removed = Backup.compare(pack({}), cur({ scanned }), nm);
  assert.deepEqual(removed.groups.removed.games.rows, [sr]);
  assert.equal(removed.groups.added.games.count, 0);

  const dir = tmp();
  write(dir, 'atlas-data.json', { version: 1, sessions: [], scanned });
  const name = Backup.create(dir, 'manual', { at: at(14) });
  write(dir, 'atlas-data.json', { version: 1, sessions: [] });
  const preview = Backup.compare(Backup.raw(dir, name), cur({}), nm);
  assert.deepEqual(preview.groups.added.games.rows, [sr]);
  const ok = await Backup.restoreFlow(dir, name, { confirmed: true, at: at(15) });
  assert.equal(ok, true);
  assert.deepEqual(read(dir, 'atlas-data.json').scanned, scanned);
});

// ---- Only copies that inspect() accepts are protected or counted (idé 163 review) ----
const putBad = (dir, name, atMs) => { fs.mkdirSync(path.join(dir, Backup.DIR), { recursive: true }); fs.writeFileSync(path.join(dir, Backup.DIR, name), JSON.stringify({ format: 1, at: atMs, version: '', files: { 'atlas-data.json': { ...DATA, version: {} } } })); };

test('protectedNames skips a newer archive that passes valid() but fails inspect()', () => {
  const dir = tmp();
  putB(dir, Backup.fileName('daily', at(10)), at(10));
  putB(dir, Backup.fileName('restore', at(11)), at(11));
  putBad(dir, Backup.fileName('manual', at(12)), at(12));
  putBad(dir, Backup.fileName('restore', at(13)), at(13));
  assert.equal(Backup.inspect(JSON.parse(fs.readFileSync(path.join(dir, Backup.DIR, Backup.fileName('manual', at(12))), 'utf8'))).ok, false);
  assert.deepEqual(Backup.protectedNames(dir), [Backup.fileName('restore', at(11))]);
});

test('prune never deletes the last restorable copy when newer archives have version: {}', () => {
  const dir = tmp();
  putB(dir, Backup.fileName('daily', at(1)), at(1)); // the only restorable daily copy
  for (let d = 2; d <= 20; d++) putBad(dir, Backup.fileName('daily', at(d)), at(d));
  Backup.prune(dir);
  assert.ok(files(dir).includes(Backup.fileName('daily', at(1))));
  // Damaged copies do not use up the quota either: all restorable ones within KEEP survive.
  const d2 = tmp();
  for (let d = 1; d <= 14; d++) putB(d2, Backup.fileName('daily', at(d)), at(d));
  for (let d = 15; d <= 28; d++) putBad(d2, Backup.fileName('daily', at(d)), at(d));
  Backup.prune(d2);
  for (let d = 1; d <= 14; d++) assert.ok(files(d2).includes(Backup.fileName('daily', at(d))), String(d));
});

test('mode logs count as game data even without any recorded sessions', () => {
  const { modeRuns } = require('./fixtures/data/0.1.88-mode-runs.json');
  assert.equal(Backup.compare(pack({ modeRuns: [] }), cur({})).ok, false);
  assert.equal(Backup.compare(pack({ modeRuns }), cur({})).groups.added.games.count, 1);
  assert.equal(Backup.compare(pack({}), cur({ modeRuns })).groups.removed.games.count, 1);
});

// ---- Review: one validated read for protection and retention ----
test('prune postpones deletion under alternating read errors (oldest name, newest timestamp)', () => {
  const dir = tmp();
  const oldName = Backup.fileName('daily', at(1));
  putB(dir, oldName, at(28)); // oldest filename, newest internal time: protected
  for (let d = 2; d <= 15; d++) putB(dir, Backup.fileName('daily', at(d)), at(d));
  assert.equal(files(dir).length, 15);
  // every second read of the protected copy fails, like an alternating EIO
  const real = fs.readFileSync; let n = 0;
  fs.readFileSync = function (p, ...a) { if (typeof p === 'string' && p.endsWith(oldName) && n++ % 2 === 0) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return real.call(this, p, ...a); };
  try { assert.equal(Backup.prune(dir), 0); } finally { fs.readFileSync = real; }
  assert.equal(files(dir).length, 15);
  assert.equal(Backup.prune(dir), 1); // reads fine again: one over quota goes, never the protected one
  assert.ok(files(dir).includes(oldName));
  assert.equal(files(dir).length, 14);
});

test('protectedState is uncertain on a read error but not on missing or broken JSON', () => {
  const dir = tmp();
  const n = Backup.fileName('daily', at(3));
  putB(dir, n, at(3));
  fs.writeFileSync(path.join(dir, Backup.DIR, Backup.fileName('daily', at(4))), '{broken');
  assert.equal(Backup.protectedState(dir).uncertain, false);
  const real = fs.readFileSync;
  fs.readFileSync = function (p, ...a) { if (typeof p === 'string' && p.endsWith(n)) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return real.call(this, p, ...a); };
  try { assert.equal(Backup.protectedState(dir).uncertain, true); } finally { fs.readFileSync = real; }
});

// Codex 026aaa22: only regular files are backups. A symlink is never protected, never counted, never deleted.
const symlinkOrSkip = (t, target, link) => {
  try { fs.symlinkSync(target, link); return true; } catch (err) {
    if (process.platform === 'win32' && (err.code === 'EPERM' || err.code === 'EACCES')) { t.skip('cannot create symlinks on Windows without privilege'); return false; }
    throw err;
  }
};
const packText = (atMs) => JSON.stringify({ format: 1, at: atMs, version: '', files: { 'atlas-data.json': DATA } });

test('a symlinked backup is never protected, counted or pruned; the only regular copy is protected and survives', (t) => {
  const dir = tmp(); const outside = tmp();
  fs.mkdirSync(path.join(dir, Backup.DIR));
  const real = Backup.fileName('daily', at(10));
  fs.writeFileSync(path.join(dir, Backup.DIR, real), packText(at(10)));
  const target = path.join(outside, 'pack.json'); fs.writeFileSync(target, packText(at(18)));
  const link = Backup.fileName('daily', at(18));
  if (!symlinkOrSkip(t, target, path.join(dir, Backup.DIR, link))) return;
  assert.deepEqual(Backup.protectedNames(dir), [real]);
  assert.equal(Backup.protectedState(dir).uncertain, false);
  assert.equal(Backup.prune(dir), 0);
  assert.deepEqual(files(dir), [real, link].sort());
  assert.equal(fs.readFileSync(target, 'utf8'), packText(at(18)));
});

test('prune: a symlink does not use a retention slot, so the oldest regular copy is not removed', (t) => {
  const dir = tmp(); const outside = tmp();
  fs.mkdirSync(path.join(dir, Backup.DIR));
  const regular = [];
  for (let d = 1; d <= Backup.KEEP.manual; d++) {
    const n = Backup.fileName('manual', at(d)); regular.push(n);
    fs.writeFileSync(path.join(dir, Backup.DIR, n), packText(at(d)));
  }
  const target = path.join(outside, 'pack.json'); fs.writeFileSync(target, packText(at(20)));
  const link = Backup.fileName('manual', at(20));
  if (!symlinkOrSkip(t, target, path.join(dir, Backup.DIR, link))) return;
  assert.equal(Backup.prune(dir), 0);
  assert.deepEqual(files(dir), [...regular, link].sort());
  assert.ok(fs.lstatSync(path.join(dir, Backup.DIR, link)).isSymbolicLink());
});

// Codex 8e2cdb10: an unsafe backups folder (a link) is rejected before anything is read or written.
const snapshotTree = (root) => {
  const out = {};
  const walk = (p) => {
    for (const n of fs.readdirSync(p).sort()) {
      const f = path.join(p, n); const st = fs.lstatSync(f);
      if (st.isDirectory()) walk(f); else out[path.relative(root, f)] = { text: fs.readFileSync(f, 'utf8'), mtime: st.mtimeMs };
    }
  };
  walk(root);
  return out;
};

for (const kind of ['valid', 'invalid']) {
  test(`auto and create leave a linked backups folder untouched (${kind} daily file)`, (t) => {
    const dir = tmp(); const outside = tmp();
    write(dir, 'atlas-data.json', DATA);
    const daily = Backup.fileName('daily', at(10));
    fs.writeFileSync(path.join(outside, daily), kind === 'valid' ? packText(at(10)) : '{"format":1,"files":{"atlas-data.json":[]}}');
    if (!symlinkOrSkip(t, outside, path.join(dir, Backup.DIR))) return;
    const before = snapshotTree(outside);
    assert.equal(Backup.folderState(dir), 'unsafe');
    assert.deepEqual(Backup.auto(dir, { at: at(10), version: '2' }), []);
    assert.equal(Backup.create(dir, 'daily', { at: at(10) }), null);
    assert.equal(Backup.create(dir, 'update', { at: at(10) }), null);
    assert.equal(Backup.create(dir, 'restore', { at: at(10) }), null);
    assert.deepEqual(snapshotTree(outside), before);
  });
}

test('auto creates a missing backups folder as a real directory', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  assert.equal(Backup.auto(dir, { at: at(10) }).length, 1);
  assert.equal(fs.lstatSync(path.join(dir, Backup.DIR)).isDirectory(), true);
});

test('restore writes nothing when the safety backup cannot be made (linked backups folder)', (t) => {
  const dir = tmp(); const outside = tmp();
  write(dir, 'atlas-data.json', DATA);
  const before = fs.readFileSync(path.join(dir, 'atlas-data.json'), 'utf8');
  const other = { format: 1, at: at(1), version: '', files: { 'atlas-data.json': { version: 1, sessions: [], owned: {} } } };
  if (!symlinkOrSkip(t, outside, path.join(dir, Backup.DIR))) return;
  const outBefore = snapshotTree(outside);
  assert.equal(Backup.restore(dir, 'x', { pack: other, at: at(2) }), false);
  assert.equal(Backup.restoreSafely(dir, Backup.fileName('daily', at(1)), { pack: other, at: at(2) }), false);
  assert.equal(fs.readFileSync(path.join(dir, 'atlas-data.json'), 'utf8'), before);
  assert.deepEqual(snapshotTree(outside), outBefore);
});

test('restore writes nothing when the safety backup fails to write', () => {
  const dir = tmp();
  write(dir, 'atlas-data.json', DATA);
  const before = fs.readFileSync(path.join(dir, 'atlas-data.json'), 'utf8');
  const other = { format: 1, at: at(1), version: '', files: { 'atlas-data.json': { version: 1, sessions: [], owned: {} } } };
  const real = fs.writeFileSync;
  fs.writeFileSync = function (p, ...a) { if (String(p).includes(Backup.DIR)) throw new Error('disk full'); return real.call(this, p, ...a); };
  try { assert.equal(Backup.restoreSafely(dir, Backup.fileName('daily', at(1)), { pack: other, at: at(2) }), false); } finally { fs.writeFileSync = real; }
  assert.equal(fs.readFileSync(path.join(dir, 'atlas-data.json'), 'utf8'), before);
});

test('backupOutcome and failedAfter: only a made file clears a failure', () => {
  assert.equal(Backup.backupOutcome(['a'], false, false), 'made');
  assert.equal(Backup.backupOutcome([], true, false), 'failed');
  assert.equal(Backup.backupOutcome([], false, true), 'failed');
  assert.equal(Backup.backupOutcome([], false, false), 'none');
  assert.equal(Backup.failedAfter(false, 'failed'), true);
  assert.equal(Backup.failedAfter(true, 'none'), true);
  assert.equal(Backup.failedAfter(false, 'none'), false);
  assert.equal(Backup.failedAfter(true, 'made'), false);
});

test('blocked: no data or healthy data is not blocked, broken data is', () => {
  const dir = tmp();
  assert.equal(Backup.blocked(dir), false);
  write(dir, 'atlas-data.json', DATA);
  assert.equal(Backup.blocked(dir), false);
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), '{broken');
  assert.equal(Backup.blocked(dir), true);
  write(dir, 'atlas-data.json', { ...DATA, sessions: {} });
  assert.equal(Backup.blocked(dir), true);
  write(dir, 'atlas-data.json', DATA);
  const real = fs.readFileSync;
  fs.readFileSync = function (p, ...a) {
    if (String(p).endsWith('history.json')) throw Object.assign(new Error('EIO'), { code: 'EIO' });
    return real.call(this, p, ...a);
  };
  try { assert.equal(Backup.blocked(dir), true); } finally { fs.readFileSync = real; }
});

test('blocked: a linked backups folder is unsafe', (t) => {
  const dir = tmp();
  if (!symlinkOrSkip(t, tmp(), path.join(dir, Backup.DIR))) return;
  assert.equal(Backup.blocked(dir), true);
});
