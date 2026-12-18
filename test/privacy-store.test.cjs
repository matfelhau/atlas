const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const settings = require('../electron/settings.cjs');
const privacy = require('../electron/privacy.cjs');
const Store = require('../electron/store.cjs');

test('privacy defaults to nobody and old settings files get it', () => {
  assert.deepEqual(settings.read({}).privacy, privacy.defaultPrivacy());
  assert.deepEqual(settings.read({ settings: { paused: true } }).privacy, privacy.defaultPrivacy());
});

test('privacy round-trips through settings and the store file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-priv-'));
  const a = new Store(dir);
  const next = privacy.withLevel(privacy.defaultPrivacy(), 'status', 'friends');
  assert.equal(settings.write(a.data, 'privacy', next), true);
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(settings.read(b.data).privacy, next);
  assert.equal(settings.read(b.data).paused, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('settings reject invalid privacy and keep the old value', () => {
  const good = privacy.withLevel(privacy.defaultPrivacy(), 'uid', 'groups');
  const d = { settings: { privacy: good } };
  for (const bad of [null, [], 'friends', {}, { ...good, status: 'public' }, { ...good, extra: 'nobody' }, { status: 'friends' }]) assert.equal(settings.write(d, 'privacy', bad), false);
  assert.deepEqual(d.settings.privacy, good);
  assert.equal(settings.valid('privacy', good), true);
});

test('a corrupt saved privacy value falls back to nobody for all', () => {
  assert.deepEqual(settings.read({ settings: { privacy: { status: 'everyone' } } }).privacy, privacy.defaultPrivacy());
});
