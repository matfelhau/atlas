const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Store = require('../electron/store.cjs');

function lockedStore(t, code, failures) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-lock-'));
  const store = new Store(dir);
  t.after(() => {
    store.cancel();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  store.flush();
  const before = fs.readFileSync(store.file, 'utf8');
  store.data.sessions.push({ game: 'genshin', start: 1, end: 10 });
  const rename = fs.renameSync;
  let calls = 0;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === store.file) {
      assert.equal(fs.readFileSync(to, 'utf8'), before);
      if (++calls <= failures) throw Object.assign(new Error('rename failed'), { code });
    }
    return rename(from, to);
  });
  return { store, before, calls: () => calls };
}

for (const code of ['EPERM', 'EBUSY']) {
  test(`flush commits before returning after a transient ${code}`, t => {
    const { store, calls } = lockedStore(t, code, 1);
    store.save();
    store.flush();
    assert.equal(calls(), 2);
    assert.equal(store.timer, null);
    assert.deepEqual(new Store(path.dirname(store.file)).data.sessions, store.data.sessions);
    assert.ok(!fs.existsSync(store.file + '.tmp'));
  });
}

for (const code of ['EPERM', 'EIO']) {
  test(`persistent ${code} leaves the original intact and propagates without a pending save`, t => {
    const { store, before, calls } = lockedStore(t, code, Infinity);
    store.save();
    assert.throws(() => store.flush(), { code });
    assert.equal(store.timer, null);
    assert.equal(fs.readFileSync(store.file, 'utf8'), before);
    if (code === 'EIO') assert.equal(calls(), 1);
    else assert.ok(calls() > 1 && calls() <= 4);
  });
}

test('scheduled save commits the latest changes once and leaves no delayed write', t => {
  const { store, calls } = lockedStore(t, 'EBUSY', 2);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  store.save(10);
  store.data.sessions[0].end = 20;
  t.mock.timers.tick(10);
  assert.equal(calls(), 3);
  assert.equal(JSON.parse(fs.readFileSync(store.file, 'utf8')).sessions[0].end, 20);
  const restored = JSON.stringify({ sessions: [] });
  fs.writeFileSync(store.file, restored);
  t.mock.timers.tick(5000);
  assert.equal(fs.readFileSync(store.file, 'utf8'), restored);
});
