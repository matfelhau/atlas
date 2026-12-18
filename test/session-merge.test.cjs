const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mergeSessions, gapMs, GAP_CHOICES, DEFAULT_GAP } = require('../electron/sessionmerge.cjs');
const Tracker = require('../electron/tracker.cjs');
const games = require('../electron/games/index.cjs');
const settings = require('../electron/settings.cjs');

const MIN = 60_000;
const s = (game, start, end) => ({ game, start: start * MIN, end: end * MIN });

test('pieces of one play day with short breaks become one session', () => {
  // 13 biter med 2–10 min pause, som Mathias' Genshin-dag
  const pieces = [];
  let t = 0;
  for (let i = 0; i < 13; i++) { pieces.push(s('genshin', t, t + 30)); t += 30 + (i % 5) * 2 + 2; }
  const out = mergeSessions(pieces, gapMs(15));
  assert.equal(out.length, 1);
  assert.equal(out[0].start, 0);
  assert.equal(out[0].end, pieces[12].end);
  assert.equal(out[0].parts, 13);
});

test('a break longer than the limit keeps sessions apart', () => {
  const out = mergeSessions([s('genshin', 0, 60), s('genshin', 76, 100)], gapMs(15));
  assert.equal(out.length, 2);
  assert.equal(mergeSessions([s('genshin', 0, 60), s('genshin', 75, 100)], gapMs(15)).length, 1, 'exactly the limit joins');
});

test('different games are never joined, even when interleaved', () => {
  const out = mergeSessions([s('genshin', 0, 30), s('hsr', 32, 50), s('genshin', 40, 80), s('hsr', 60, 90)], gapMs(15));
  assert.deepEqual(out.map((x) => [x.game, x.start / MIN, x.end / MIN]), [['genshin', 0, 80], ['hsr', 32, 90]]);
});

test('unsorted and overlapping input is handled and the input is not changed', () => {
  const input = [s('zzz', 40, 70), s('zzz', 0, 50)];
  const copy = JSON.parse(JSON.stringify(input));
  const out = mergeSessions(input, gapMs(5));
  assert.deepEqual(out.map((x) => [x.start / MIN, x.end / MIN]), [[0, 70]]);
  assert.deepEqual(input, copy);
});

test('gap 0 turns joining off but still sorts; bad rows are dropped', () => {
  const out = mergeSessions([s('genshin', 10, 20), null, { game: 'genshin', start: 'x', end: 3 }, s('genshin', 0, 9)], gapMs(0));
  assert.deepEqual(out.map((x) => x.start / MIN), [0, 10]);
  assert.deepEqual(mergeSessions(undefined, gapMs(15)), []);
});

test('gapMs falls back to the default for unknown values', () => {
  assert.equal(gapMs(30), 30 * MIN);
  assert.equal(gapMs(7), DEFAULT_GAP * MIN);
  assert.equal(gapMs(undefined), DEFAULT_GAP * MIN);
});

test('mergeGap setting: default 15, only the listed choices are valid', () => {
  assert.equal(settings.read({}).mergeGap, 15);
  for (const m of GAP_CHOICES) assert.ok(settings.valid('mergeGap', m));
  assert.ok(!settings.valid('mergeGap', 7));
  assert.ok(!settings.valid('mergeGap', '15'));
  const data = {};
  assert.ok(settings.write(data, 'mergeGap', 0));
  assert.equal(settings.read(data).mergeGap, 0);
});

// --- Tidsmålingen ---

function setup({ sessions = [], gap = 15 * MIN, skip = () => false } = {}) {
  const store = { data: { active: {}, sessions }, save() {}, flush() {} };
  const t = new Tracker(store, games, () => {}, skip, () => gap);
  let now = 10_000_000;
  let names = new Set(['genshinimpact.exe']);
  t.list = async () => names;
  const realNow = Date.now;
  const at = async (ms, list) => { now = ms; names = list; Date.now = () => now; try { await t.tick(); } finally { Date.now = realNow; } };
  return { store, t, at, start: now };
}

test('one missed process check does not end the session', async () => {
  const { store, at, start } = setup();
  const g = new Set(['genshinimpact.exe']);
  await at(start, g);
  await at(start + 20_000, new Set()); // tasklist bommet én gang (eller alt-tab)
  await at(start + 40_000, new Set());
  await at(start + 60_000, g);
  assert.deepEqual(store.data.sessions, []);
  assert.equal(store.data.active.genshin.start, start);
});

test('the session ends once the game has been gone for the grace time', async () => {
  const { store, at, start } = setup();
  const g = new Set(['genshinimpact.exe']);
  await at(start, g);
  await at(start + 10 * MIN, g);
  await at(start + 10 * MIN + Tracker.GRACE - 1, new Set());
  assert.ok(store.data.active.genshin, 'still open just before the grace time');
  await at(start + 10 * MIN + Tracker.GRACE, new Set());
  assert.equal(store.data.active.genshin, undefined);
  assert.deepEqual(store.data.sessions, [{ game: 'genshin', start, end: start + 10 * MIN + Tracker.INTERVAL / 2 }]);
});

test('pausing tracking ends the session at once (no grace)', async () => {
  let paused = false;
  const { store, at, start } = setup({ skip: () => paused });
  const g = new Set(['genshinimpact.exe']);
  await at(start, g);
  await at(start + 5 * MIN, g);
  paused = true;
  await at(start + 5 * MIN + 20_000, g);
  assert.equal(store.data.sessions.length, 1);
});

test('restarting the game shortly after continues the last session', async () => {
  const before = { game: 'genshin', start: 1_000_000, end: 10_000_000 - 10 * MIN };
  const other = { game: 'hsr', start: 2_000_000, end: 3_000_000 };
  const { store, at, start } = setup({ sessions: [before, other] });
  await at(start, new Set(['genshinimpact.exe']));
  assert.equal(store.data.active.genshin.start, before.start);
  assert.deepEqual(store.data.sessions, [other], 'the old piece is taken back, other games untouched');
});

test('a long break or merge set to Off starts a new session', async () => {
  const before = { game: 'genshin', start: 1_000_000, end: 10_000_000 - 20 * MIN };
  const a = setup({ sessions: [before] });
  await a.at(a.start, new Set(['genshinimpact.exe']));
  assert.equal(a.store.data.active.genshin.start, a.start);
  assert.equal(a.store.data.sessions.length, 1);

  const near = { game: 'genshin', start: 1_000_000, end: 10_000_000 - 1 * MIN };
  const b = setup({ sessions: [near], gap: 0 });
  await b.at(b.start, new Set(['genshinimpact.exe']));
  assert.equal(b.store.data.active.genshin.start, b.start);
});
