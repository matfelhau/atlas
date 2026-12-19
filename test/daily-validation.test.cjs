const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Backup = require('../electron/backup.cjs');

const opts = { at: new Date(2026, 11, 18, 12).getTime(), version: '1' };
const name = Backup.fileName('daily', opts.at);
const current = { version: 1, sessions: [], notes: { today: 'current' } };

function setup(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-daily-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, Backup.DIR, name);
  fs.mkdirSync(path.dirname(target));
  fs.writeFileSync(target, JSON.stringify({ format: 1, ...opts, files }));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify(current));
  return { dir, target };
}

for (const [reason, files] of Object.entries({
  version: { 'atlas-data.json': { version: {} } },
  sessions: { 'atlas-data.json': { sessions: {} } },
  row: { 'atlas-data.json': { sessions: [{ game: 'hsr', start: 1 }] } },
  doubleDrops: { 'atlas-data.json': { doubleDrops: [] } },
  history: { 'atlas-data.json': {}, 'history.json': { chars: [] } },
  scans: { 'atlas-data.json': {}, 'scans.json': { chars: 'bad' } },
})) {
  test(`auto: replace today's listed but unrestorable copy once (${reason})`, t => {
    const { dir } = setup(t, files);
    assert.equal(Backup.list(dir)[0].name, name);
    assert.equal(Backup.inspect(Backup.raw(dir, name)).ok, false);
    assert.deepEqual(Backup.auto(dir, opts), [name]);
    const saved = Backup.raw(dir, name);
    assert.equal(Backup.inspect(saved).ok, true);
    assert.deepEqual(saved.files['atlas-data.json'], current);
    assert.deepEqual(Backup.auto(dir, opts), []);
  });
}

test('auto: preserve an older readable daily copy that omits newer keys', t => {
  const { dir, target } = setup(t, { 'atlas-data.json': { sessions: [] } });
  const before = fs.readFileSync(target);
  assert.deepEqual(Backup.auto(dir, opts), []);
  assert.deepEqual(fs.readFileSync(target), before);
});

test('auto: never replace a damaged copy with an unrestorable archive', t => {
  const { dir, target } = setup(t, { 'atlas-data.json': { version: {}, notes: { old: 'recoverable' } } });
  const before = fs.readFileSync(target);
  fs.writeFileSync(path.join(dir, 'scans.json'), JSON.stringify({ chars: [] }));
  assert.deepEqual(Backup.auto(dir, opts), []);
  assert.deepEqual(fs.readFileSync(target), before);
  fs.unlinkSync(target);
  assert.deepEqual(Backup.auto(dir, opts), []);
  assert.equal(fs.existsSync(target), false);
});

for (const [kind, limit] of Object.entries(Backup.KEEP)) {
  test(`prune: an unrestorable ${kind} copy never uses a slot, even when protected`, t => {
    const { dir, target } = setup(t, { 'atlas-data.json': { sessions: {} } });
    const broken = Backup.fileName(kind, opts.at);
    const folder = path.dirname(target);
    if (kind !== 'daily') fs.renameSync(target, path.join(folder, broken));
    const older = [];
    for (let day = 1; day <= limit; day++) {
      const at = new Date(2026, 11, day).getTime();
      const file = Backup.fileName(kind, at);
      fs.writeFileSync(path.join(folder, file), JSON.stringify(Backup.bundle(dir, { at })));
      older.push(file);
    }
    assert.equal(Backup.inspect(Backup.load(dir, broken)).ok, false);
    assert.equal(Backup.prune(dir, broken), 0);
    assert.equal(Backup.prune(dir), 0);
    Backup.create(dir, kind, { at: new Date(2026, 11, 19).getTime() });
    assert.equal(Backup.load(dir, older[0]), null);
    assert.ok(Backup.load(dir, older[1]));
    assert.ok(Backup.load(dir, broken));
  });
}

for (const code of ['EIO', 'EACCES']) {
  for (const file of Backup.FILES) {
    test(`auto: ${code} on ${file} preserves today's damaged copy until a complete retry`, t => {
      const { dir, target } = setup(t, {
        'atlas-data.json': { sessions: {} },
        'history.json': { chars: { old: [] } },
      });
      const before = fs.readFileSync(target);
      const source = path.join(dir, file);
      const expected = file === 'atlas-data.json' ? current : { chars: { synthetic: {} } };
      fs.writeFileSync(source, JSON.stringify(expected));
      const read = fs.readFileSync;
      const mock = t.mock.method(fs, 'readFileSync', (name, ...args) => {
        if (name === source) throw Object.assign(new Error('Transient read failure'), { code });
        return read(name, ...args);
      });
      assert.deepEqual(Backup.auto(dir, opts), []);
      assert.deepEqual(fs.readFileSync(target), before);
      fs.unlinkSync(target);
      assert.deepEqual(Backup.auto(dir, opts), []);
      assert.equal(fs.existsSync(target), false);
      mock.mock.restore();
      assert.deepEqual(Backup.auto(dir, opts), [name]);
      assert.deepEqual(Backup.load(dir, name).files[file], expected);
    });
  }
}

for (const file of ['history.json', 'scans.json']) {
  test('auto: keep recoverable ' + file + ' when another part is damaged', t => {
    const other = file === 'history.json' ? 'scans.json' : 'history.json';
    const section = { chars: { asta: [1] } };
    const { dir, target } = setup(t, { 'atlas-data.json': {}, [file]: section, [other]: { chars: [] } });
    const before = fs.readFileSync(target);
    const source = path.join(dir, file);
    fs.writeFileSync(source, '{');
    assert.deepEqual(Backup.auto(dir, opts), []);
    fs.unlinkSync(source);
    assert.deepEqual(Backup.auto(dir, opts), []);
    assert.deepEqual(fs.readFileSync(target), before);
    fs.writeFileSync(source, JSON.stringify(section));
    assert.deepEqual(Backup.auto(dir, opts), [name]);
    assert.deepEqual(Backup.raw(dir, name).files[file], section);
  });
}

for (const file of ['history.json', 'scans.json']) {
  test('auto: a valid empty ' + file + ' cannot erase recoverable entries', t => {
    const other = file === 'history.json' ? 'scans.json' : 'history.json';
    const section = { chars: { asta: [1] } };
    const { dir, target } = setup(t, { 'atlas-data.json': {}, [file]: section, [other]: { chars: [] } });
    const before = fs.readFileSync(target);
    for (const empty of [{}, { chars: {} }, { chars: { welt: [2] } }, { chars: { asta: [] } }]) {
      fs.writeFileSync(path.join(dir, file), JSON.stringify(empty));
      assert.equal(Backup.inspect(Backup.bundle(dir, opts)).ok, true);
      assert.deepEqual(Backup.auto(dir, opts), []);
      assert.deepEqual(fs.readFileSync(target), before);
    }
    fs.writeFileSync(path.join(dir, file), JSON.stringify({ chars: { ...section.chars, welt: [2] } }));
    assert.deepEqual(Backup.auto(dir, opts), [name]);
  });
}
