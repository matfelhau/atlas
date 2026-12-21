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

// Tracking rules (spec 206): idle stretches and paused sessions.
const { INTERVAL } = Tracker;
const setup = ({ idleSeconds = () => 0, skip = () => false, store = fakeStore() } = {}) => {
  const clock = { t: 10_000_000 };
  const t = new Tracker(store, [one('a', 'A.exe')], () => {}, (id) => skip(id), () => idleSeconds());
  t.now = () => clock.t;
  t.list = async () => new Set(['a.exe']);
  return { t, store, clock };
};
const tickFor = async (ctx, minutes, idle) => {
  const end = ctx.clock.t + minutes * MIN;
  while (ctx.clock.t < end) { ctx.clock.t += INTERVAL; if (idle) idle.now = ctx.clock.t; await ctx.t.tick(); }
};

test('an 8 minute idle is saved as one stretch starting at the last input', async () => {
  const state = { lastInput: 0 };
  const ctx = setup({ idleSeconds: () => (ctx.clock.t - state.lastInput) / 1000 });
  state.lastInput = ctx.clock.t; // input right at the start
  await ctx.t.tick();
  const start = ctx.store.data.active.a.start;
  state.lastInput = start + 5 * MIN; // last input 5 minutes in
  await tickFor(ctx, 14); // 8 minutes with no input, ticks until 14 minutes after the start
  state.lastInput = ctx.clock.t; // input returns
  await tickFor(ctx, 1);
  ctx.t.close('a', ctx.clock.t);
  const s = ctx.store.data.sessions[0];
  const stretches = ctx.store.data.idle[`a:${s.start}`];
  assert.equal(stretches.length, 1);
  assert.equal(stretches[0].from, start + 5 * MIN);
  assert.ok(stretches[0].to - stretches[0].from >= 8 * MIN && stretches[0].to - stretches[0].from <= 10 * MIN, 'about 8 to 10 minutes');
  assert.ok(stretches[0].to <= s.end);
});

test('a 3 minute idle saves nothing', async () => {
  const state = { lastInput: 0 };
  const ctx = setup({ idleSeconds: () => (ctx.clock.t - state.lastInput) / 1000 });
  state.lastInput = ctx.clock.t;
  await ctx.t.tick();
  state.lastInput = ctx.clock.t + 2 * MIN;
  await tickFor(ctx, 5);
  state.lastInput = ctx.clock.t;
  await tickFor(ctx, 2);
  ctx.t.close('a', ctx.clock.t);
  assert.equal(ctx.store.data.sessions.length, 1);
  assert.equal(ctx.store.data.idle, undefined, 'no idle key written without stretches');
});

test('an idle stretch still open at close ends at the session end', async () => {
  const ctx = setup({ idleSeconds: () => 30 * 60 }); // idle since long before the session
  await ctx.t.tick();
  const start = ctx.store.data.active.a.start;
  assert.equal(ctx.store.data.active.a.idleFrom, start, 'not before the session start');
  await tickFor(ctx, 12);
  const end = ctx.clock.t;
  ctx.t.close('a', end);
  const stretches = ctx.store.data.idle[`a:${start}`];
  assert.deepEqual(stretches, [{ from: start, to: end }]);
});

test('a session dropped for being under a minute saves no idle', async () => {
  const ctx = setup({ idleSeconds: () => 30 * 60 });
  await ctx.t.tick();
  ctx.t.close('a', ctx.clock.t + 30_000);
  assert.deepEqual(ctx.store.data.sessions, []);
  assert.equal(ctx.store.data.idle, undefined);
});

test('a broken idle reader never stops tracking', async () => {
  const ctx = setup({ idleSeconds: () => { throw new Error('no power monitor'); } });
  await ctx.t.tick();
  await tickFor(ctx, 3);
  assert.ok(ctx.store.data.active.a);
  assert.equal(ctx.store.data.active.a.idleFrom, undefined);
});

test('a session closed by a pause has paused: true, one closed by the grace period has not', async () => {
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  await tickFor(ctx, 10);
  flag.paused = true;
  await ctx.t.tick();
  assert.equal(ctx.store.data.sessions.length, 1);
  assert.equal(ctx.store.data.sessions[0].paused, true);
  // grace: the game disappears without a pause
  flag.paused = false;
  await tickFor(ctx, 5);
  ctx.t.list = async () => new Set();
  await tickFor(ctx, 4);
  assert.equal(ctx.store.data.sessions.length, 2);
  assert.equal('paused' in ctx.store.data.sessions[1], false);
});

test('M42: 20 minutes of play, a pause with the game still open, 5 more minutes: two sessions, 25 minutes, also after a restart', async () => {
  const { mergeSessions, gapMs } = require('../electron/sessionmerge.cjs');
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  await tickFor(ctx, 20);
  flag.paused = true;
  await ctx.t.tick(); // closes the session at the pause
  await tickFor(ctx, 10);
  // Atlas is restarted during the pause: a new Tracker on the same store, still paused
  const again = new Tracker(ctx.store, [one('a', 'A.exe')], () => {}, () => flag.paused);
  again.now = () => ctx.clock.t;
  again.list = async () => new Set(['a.exe']);
  ctx.t = again;
  await tickFor(ctx, 10);
  assert.equal(ctx.store.data.sessions.length, 1, 'nothing recorded while paused');
  flag.paused = false;
  await ctx.t.tick();
  await tickFor(ctx, 5);
  ctx.t.stop();
  const stored = ctx.store.data.sessions;
  assert.equal(stored.length, 2);
  assert.equal(stored[0].paused, true);
  for (const gap of [15, 60]) {
    const shown = mergeSessions(stored, gapMs(gap));
    assert.equal(shown.length, 2, `Join short breaks at ${gap} min keeps the pause out`);
    const total = shown.reduce((n, s) => n + s.end - s.start, 0);
    assert.ok(total >= 24.5 * MIN && total <= 25.5 * MIN, `total ${total / MIN} min`);
  }
});

test('closing at restart, stop or a removed game never marks a session paused', () => {
  const store = fakeStore({ a: { start: 0, seen: 5 * MIN } });
  new Tracker(store, [one('a', 'A.exe')], () => {});
  assert.equal('paused' in store.data.sessions[0], false);
});

// Review fixes for PR 492: pause end time and malformed saved idle data.
test('a pause saves the session at the real pause time, never later than now', async () => {
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  const t0 = ctx.clock.t;
  await ctx.t.tick(); // start at t0
  ctx.clock.t = t0 + 55_000;
  await ctx.t.tick(); // seen = t0 + 55s
  ctx.clock.t = t0 + 60_000;
  flag.paused = true;
  await ctx.t.tick(); // pause noticed 5 s after the last sighting
  assert.deepEqual(ctx.store.data.sessions, [{ game: 'a', start: t0, end: t0 + 60_000, paused: true }]);
});

test('a malformed saved idle list (an object) does not crash restore, pause or close', async () => {
  for (const bad of [{}, 'x', 5, null, true]) {
    const store = fakeStore({ a: { start: 1_000_000, seen: 1_000_000 + 10 * MIN, idle: bad, idleFrom: 'x' } });
    assert.doesNotThrow(() => new Tracker(store, [one('a', 'A.exe')], () => {}), `restore with idle=${JSON.stringify(bad)}`);
    assert.deepEqual(store.data.active, {});
    assert.equal(store.data.sessions.length, 1);
    assert.deepEqual(store.data.idle || {}, {});
  }
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused, idleSeconds: () => 0 });
  await tickFor(ctx, 5);
  ctx.store.data.active.a.idle = {};
  await tickFor(ctx, 1); // trackIdle with a bad list and an open stretch
  ctx.store.data.active.a.idle = {};
  ctx.store.data.active.a.idleFrom = ctx.clock.t - 10 * MIN;
  await tickFor(ctx, 1);
  ctx.store.data.active.a.idle = {};
  flag.paused = true;
  await ctx.t.tick();
  assert.equal(ctx.store.data.sessions.length, 1);
});

test('a restored idle list keeps its valid stretches and drops junk entries', () => {
  const store = fakeStore({ a: { start: 0, seen: 30 * MIN, idle: [{ from: 5 * MIN, to: 15 * MIN }, null, { from: 'x' }, 7] } });
  store.data.idle = {};
  new Tracker(store, [one('a', 'A.exe')], () => {});
  assert.deepEqual(Object.values(store.data.idle), [[{ from: 5 * MIN, to: 15 * MIN }]]);
});

// Review fixes for PR 492, round 2.
test('readings at 0, 20 and 40 s and a pause at 60 s: the session ends at the pause (60 s) and is kept', async () => {
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  const t0 = ctx.clock.t;
  for (const s of [0, 20, 40]) { ctx.clock.t = t0 + s * 1000; await ctx.t.tick(); }
  ctx.clock.t = t0 + 60_000;
  flag.paused = true;
  await ctx.t.tick();
  assert.deepEqual(ctx.store.data.sessions, [{ game: 'a', start: t0, end: t0 + 60_000, paused: true }]);
});

test('a pause survives a failed process read and a restart: 20 min + pause + 5 min stay two sessions', async () => {
  const { mergeSessions, gapMs } = require('../electron/sessionmerge.cjs');
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  await tickFor(ctx, 20);
  flag.paused = true;
  ctx.t.list = async () => null; // tasklist fails during the pause
  await tickFor(ctx, 10);
  assert.equal(ctx.store.data.sessions.length, 1);
  assert.equal(ctx.store.data.sessions[0].paused, true);
  const again = new Tracker(ctx.store, [one('a', 'A.exe')], () => {}, () => flag.paused);
  again.now = () => ctx.clock.t;
  again.list = async () => new Set(['a.exe']);
  ctx.t = again;
  flag.paused = false;
  await tickFor(ctx, 5);
  ctx.t.stop();
  const stored = ctx.store.data.sessions;
  assert.equal(stored.length, 2);
  assert.equal(mergeSessions(stored, gapMs(15)).length, 2);
});

test('a restart while still paused marks the open session paused even before any tick', () => {
  const store = fakeStore({ a: { start: 0, seen: 5 * MIN } });
  new Tracker(store, [one('a', 'A.exe')], () => {}, () => true);
  assert.equal(store.data.sessions[0].paused, true);
});

// Review fix for PR 492: a pause arriving while a process-list read is still pending must still close the session.
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test('a pause tick during a pending process read still keeps the 60 s session, and the late read does not reopen it', async () => {
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  const t0 = ctx.clock.t;
  await ctx.t.tick(); // t0
  ctx.clock.t = t0 + 20_000; await ctx.t.tick();
  ctx.clock.t = t0 + 40_000; await ctx.t.tick();
  // the next read is slow (100 ms) and still pending when the pause arrives
  const slow = deferred();
  ctx.t.list = () => slow.promise;
  ctx.clock.t = t0 + 55_000;
  const inFlight = ctx.t.tick();
  ctx.clock.t = t0 + 60_000;
  flag.paused = true;
  await ctx.t.tick(); // pause tick while busy
  assert.deepEqual(ctx.store.data.sessions, [{ game: 'a', start: t0, end: t0 + 60_000, paused: true }]);
  assert.equal(ctx.store.data.active.a, undefined);
  slow.resolve(new Set(['a.exe']));
  await inFlight;
  assert.deepEqual(ctx.store.data.sessions, [{ game: 'a', start: t0, end: t0 + 60_000, paused: true }]);
  assert.equal(ctx.store.data.active.a, undefined, 'the late read does not reopen a paused game');
});

test('a pause during a pending read that then fails, a restart and 5 more minutes: two sessions, 25 minutes', async () => {
  const { mergeSessions, gapMs } = require('../electron/sessionmerge.cjs');
  const flag = { paused: false };
  const ctx = setup({ skip: () => flag.paused });
  await tickFor(ctx, 20);
  const slow = deferred();
  ctx.t.list = () => slow.promise;
  ctx.clock.t += INTERVAL;
  const inFlight = ctx.t.tick();
  flag.paused = true;
  await ctx.t.tick(); // pause tick while busy
  slow.reject(new Error('tasklist failed'));
  await inFlight.catch(() => {});
  assert.equal(ctx.store.data.sessions.length, 1);
  assert.equal(ctx.store.data.sessions[0].paused, true);
  // restart, still paused
  const again = new Tracker(ctx.store, [one('a', 'A.exe')], () => {}, () => flag.paused);
  again.now = () => ctx.clock.t;
  again.list = async () => new Set(['a.exe']);
  ctx.t = again;
  await tickFor(ctx, 1);
  flag.paused = false;
  await ctx.t.tick();
  await tickFor(ctx, 5);
  ctx.t.stop();
  const stored = ctx.store.data.sessions;
  assert.equal(stored.length, 2);
  const shown = mergeSessions(stored, gapMs(60));
  assert.equal(shown.length, 2);
  const total = shown.reduce((n, s) => n + s.end - s.start, 0);
  assert.ok(total >= 24.5 * MIN && total <= 26 * MIN, `total ${total / MIN} min`);
});
