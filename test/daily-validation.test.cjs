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
