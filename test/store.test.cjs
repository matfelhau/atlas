const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Store = require('../electron/store.cjs');
const settings = require('../electron/settings.cjs');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));

test('store starts empty and survives a flush and reload', () => {
  const dir = tmpDir();
  const a = new Store(dir);
  assert.deepEqual(a.data.sessions, []);
  a.data.sessions.push({ game: 'genshin', start: 1, end: 2 });
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(b.data.sessions, [{ game: 'genshin', start: 1, end: 2 }]);
  assert.ok(!fs.existsSync(path.join(dir, 'atlas-data.json.tmp')));
});

test('store falls back to empty data when the file is corrupt', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), '{not json');
  assert.deepEqual(new Store(dir).data.sessions, []);
});

test('settings fill in defaults and reject invalid values', () => {
  const data = {};
  assert.equal(settings.read(data).keepRunning, true);
  assert.equal(settings.write(data, 'paused', true), true);
  assert.equal(settings.read(data).paused, true);
  assert.equal(settings.write(data, 'paused', 'yes'), false);
  assert.equal(settings.write(data, 'unknown', true), false);
  assert.equal(settings.write(data, 'disabledGames', ['hsr']), true);
  assert.equal(settings.write(data, 'disabledGames', [1]), false);
  assert.deepEqual(settings.read(data).disabledGames, ['hsr']);
});

test('store has an empty wishlist, also for data files from before the wishlist', () => {
  const dir = tmpDir();
  assert.deepEqual(new Store(dir).data.wishlist, {});
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: { genshin: ['furina'] } }));
  const s = new Store(dir);
  assert.deepEqual(s.data.wishlist, {});
  s.data.wishlist.genshin = ['nahida'];
  s.flush();
  assert.deepEqual(new Store(dir).data.wishlist, { genshin: ['nahida'] });
});

test('store has an empty plan, also for data files from before the plan', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const s = new Store(dir);
  assert.deepEqual(s.data.plan, {});
  s.data.plan.genshin = [{ id: 'a', char: 'furina', kind: 'level', from: 1, to: 20 }];
  s.flush();
  assert.deepEqual(new Store(dir).data.plan, { genshin: [{ id: 'a', char: 'furina', kind: 'level', from: 1, to: 20 }] });
});

test('store has empty teams, also for data files from before the team builder', () => {
  const dir = tmpDir();
  assert.deepEqual(new Store(dir).data.teams, {});
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  assert.deepEqual(new Store(dir).data.teams, {});
});

test('store has an empty checklist, also for data files from before it, and it round-trips', () => {
  const dir = tmpDir();
  assert.deepEqual(new Store(dir).data.checklist, {});
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.checklist, {});
  s.data.checklist = { checks: { genshin: { resin: '2026-12-17' } }, days: ['2026-12-17'] };
  s.flush();
  assert.deepEqual(new Store(dir).data.checklist, { checks: { genshin: { resin: '2026-12-17' } }, days: ['2026-12-17'] });
});

test('store has an empty journal, also for data files from before it, and it round-trips', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.journal, {});
  s.data.journal['genshin:5'] = { tags: ['Story'], note: 'act 1' };
  s.flush();
  assert.deepEqual(new Store(dir).data.journal, { 'genshin:5': { tags: ['Story'], note: 'act 1' } });
});
