const { test } = require('node:test');
const assert = require('node:assert/strict');
const Tracker = require('../electron/tracker.cjs');
const games = require('../electron/games/index.cjs');

const fakeStore = (active = {}) => ({ data: { active, sessions: [] }, save() {}, flush() {} });

test('open sessions from a crash are closed at the last seen time', () => {
  const store = fakeStore({ genshin: { start: 1_000_000, seen: 1_000_000 + 30 * 60_000 } });
  new Tracker(store, games, () => {});
  assert.deepEqual(store.data.active, {});
  assert.deepEqual(store.data.sessions, [{ game: 'genshin', start: 1_000_000, end: 1_000_000 + 30 * 60_000 }]);
});

test('sessions shorter than a minute are dropped', () => {
  const store = fakeStore({ hsr: { start: 0, seen: 30_000 } });
  new Tracker(store, games, () => {});
  assert.deepEqual(store.data.sessions, []);
});

test('every game has an id, a name and at least one process', () => {
  const ids = new Set();
  for (const g of games) {
    assert.ok(g.id && g.name, `game ${JSON.stringify(g)} needs id and name`);
    assert.ok(Array.isArray(g.processes) && g.processes.length > 0, `${g.id} needs processes`);
    assert.ok(!ids.has(g.id), `duplicate id ${g.id}`);
    ids.add(g.id);
  }
});

test('the tracker keeps the last process list, so the app can see another Atlas running', async () => {
  const t = new Tracker(fakeStore(), games, () => {});
  assert.equal(t.names, null);
  t.list = async () => new Set(['atlas.exe', 'explorer.exe']);
  await t.tick();
  assert.ok(t.names.has('atlas.exe'));
  t.list = async () => null; // tasklist failed: keep what we knew
  await t.tick();
  assert.ok(t.names.has('atlas.exe'));
});

test('an unconfirmed Wuthering Waves process name attributes no play time', async () => {
  const store = fakeStore();
  const t = new Tracker(store, games, () => {});
  t.list = async () => new Set(['client-win64-shipping.exe']);
  await t.tick();
  assert.deepEqual(store.data.active, {});
  assert.deepEqual([...t.running], []);
  assert.deepEqual(store.data.sessions, []);
});
