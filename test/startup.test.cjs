const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../electron/startup.cjs');
const settings = require('../electron/settings.cjs');
const Store = require('../electron/store.cjs');

test('login item args: minimised by default, plain launch only when turned off', () => {
  assert.deepEqual(S.loginItemArgs(true), ['--hidden']);
  assert.deepEqual(S.loginItemArgs(undefined), ['--hidden']);
  assert.deepEqual(S.loginItemArgs(false), []);
});

test('login item settings: Windows only, boolean only', () => {
  assert.deepEqual(S.loginItem(true, true, 'win32'), { openAtLogin: true, args: ['--hidden'] });
  assert.deepEqual(S.loginItem(false, false, 'win32'), { openAtLogin: false, args: [] });
  assert.equal(S.loginItem(true, true, 'linux'), null);
  assert.equal(S.loginItem(true, true, 'darwin'), null);
  assert.equal(S.loginItem('yes', true, 'win32'), null);
  assert.equal(S.loginSupported('win32'), true);
  assert.equal(S.loginSupported('linux'), false);
});

test('running chip: none, one, several', () => {
  const g = [{ id: 'a', name: 'Genshin Impact', short: 'Genshin' }, { id: 'b', name: 'Honkai: Star Rail' }, { id: 'c', name: 'ZZZ' }];
  assert.equal(S.runningChip([]), null);
  assert.equal(S.runningChip(undefined), null);
  assert.equal(S.runningChip([g[0]]), 'Genshin running');
  assert.equal(S.runningChip([g[1]]), 'Honkai: Star Rail running');
  assert.equal(S.runningChip([g[0], g[2]]), '2 games running');
  assert.equal(S.runningChip([null, {}]), null);
});

test('runningGames keeps known games once, ignores bad input', () => {
  const games = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(S.runningGames(['b', 'b', 'zzz'], games), [{ id: 'b' }]);
  assert.deepEqual(S.runningGames(null, games), []);
  assert.deepEqual(S.runningGames(['a'], undefined), []);
});

test('settings validation for the new keys', () => {
  assert.equal(settings.valid('startMinimised', false), true);
  assert.equal(settings.valid('startMinimised', 'no'), false);
  assert.equal(settings.valid('startWithWindows', true), true);
  assert.equal(settings.valid('startWithWindows', 1), false);
  assert.equal(settings.read({}).startMinimised, true);
  assert.equal(settings.read({ settings: { startMinimised: 'x' } }).startMinimised, true);
  // startWithWindows hører til operativsystemet og lagres aldri i filen
  assert.equal(settings.write({}, 'startWithWindows', true), false);
  assert.equal('startWithWindows' in settings.read({}), false);
});

test('startMinimised round-trips through the store file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-start-'));
  const a = new Store(dir);
  assert.equal(settings.write(a.data, 'startMinimised', false), true);
  a.flush();
  const b = new Store(dir);
  assert.equal(settings.read(b.data).startMinimised, false);
  fs.rmSync(dir, { recursive: true, force: true });
});
