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

// setGames (spec 67): spill kan komme til, forsvinne eller få ny prosess mens appen kjører.
const one = (id, p) => ({ id, processes: [p] });
const MIN = 60_000;

test('setGames starts tracking a new game at the next tick', async () => {
  const store = fakeStore();
  const t = new Tracker(store, [one('a', 'A.exe')], () => {});
  t.list = async () => new Set(['a.exe', 'newgame.exe']);
  await t.tick();
  assert.deepEqual(Object.keys(store.data.active), ['a']);
  t.setGames([one('a', 'A.exe'), one('u-new', 'NewGame.exe')]);
  await t.tick();
  assert.deepEqual(Object.keys(store.data.active).sort(), ['a', 'u-new']);
});

test('setGames closes the open session of a removed game and leaves the others', () => {
  const now = Date.now();
  const store = fakeStore({ a: { start: now - 30 * MIN, seen: now - MIN }, b: { start: now - 30 * MIN, seen: now - MIN } });
  const t = new Tracker(store, [one('a', 'A.exe'), one('b', 'B.exe')], () => {});
  store.data.active = { a: { start: now - 30 * MIN, seen: now - MIN }, b: { start: now - 30 * MIN, seen: now - MIN } };
  store.data.sessions = [];
  t.running = new Set(['a', 'b']);
  t.setGames([one('a', 'A.exe')]);
  assert.deepEqual(Object.keys(store.data.active), ['a']);
  assert.deepEqual(store.data.sessions.map((s) => s.game), ['b']);
  assert.deepEqual([...t.running], ['a']);
});

test('setGames closes the open session when the process changed, and keeps it when it did not', () => {
  const now = Date.now();
  const store = fakeStore();
  const t = new Tracker(store, [one('a', 'A.exe'), one('b', 'B.exe')], () => {});
  store.data.active = { a: { start: now - 30 * MIN, seen: now - MIN }, b: { start: now - 30 * MIN, seen: now - MIN } };
  t.setGames([one('a', 'A2.exe'), one('b', 'b.EXE')]);
  assert.deepEqual(Object.keys(store.data.active), ['b']);
  assert.deepEqual(store.data.sessions.map((s) => s.game), ['a']);
});

test('setGames drops an open session under one minute like any other close', () => {
  const now = Date.now();
  const store = fakeStore();
  const t = new Tracker(store, [one('a', 'A.exe')], () => {});
  store.data.active = { a: { start: now - 5_000, seen: now } };
  t.setGames([]);
  assert.deepEqual(store.data.active, {});
  assert.deepEqual(store.data.sessions, []);
});

test('removing an active game ends its session at the exact removal time, never in the future', () => {
  const store = fakeStore();
  const t = new Tracker(store, games, () => {});
  const now = 10_000_000;
  store.data.active.genshin = { start: now - 120_000, seen: now - 2_000 };
  t.setGames(games.filter((g) => g.id !== 'genshin'), now);
  assert.deepEqual(store.data.sessions, [{ game: 'genshin', start: now - 120_000, end: now - 2_000 + Tracker.INTERVAL / 2 > now ? now : now - 2_000 + Tracker.INTERVAL / 2 }]);
  store.data.sessions.length = 0;
  store.data.active.hsr = { start: now - 120_000, seen: now };
  t.setGames(games.filter((g) => g.id !== 'genshin' && g.id !== 'hsr'), now);
  assert.deepEqual(store.data.sessions, [{ game: 'hsr', start: now - 120_000, end: now }]);
  store.data.sessions.length = 0;
  store.data.active.zzz = { start: now - 55_000, seen: now };
  t.setGames(games.filter((g) => !['genshin', 'hsr', 'zzz'].includes(g.id)), now);
  assert.deepEqual(store.data.sessions, [], '55 s is below the minimum');
});
