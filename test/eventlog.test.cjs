// Eventarkivet (#105 / #127): bare ferdige events, ingen duplikater, fryst etter at eventet er borte.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanEventLog, archiveEnded, MAX_PER_GAME } = require('../electron/eventlog.cjs');

const IDS = ['genshin', 'hsr'];
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const feed = [
  { id: 'a', name: 'Windtrace', end: NOW - DAY },
  { id: 'b', name: 'Still running', end: NOW + DAY },
  { id: 'c', name: 'Ley Line', end: NOW - 2 * DAY },
];

test('only ended events are archived, from the feed and from manual rows', () => {
  const user = { manual: [{ id: 'm-1', name: 'Check-in', end: NOW - 3 * DAY, reward: 60 }, { id: 'm-2', name: 'Later', end: NOW + DAY, reward: 10 }], claimed: ['a', 'm-1'], rewards: { a: 420 } };
  const out = archiveEnded({}, IDS, 'genshin', feed, user, NOW);
  assert.deepEqual(out.genshin.map((e) => e.id), ['m-1', 'c', 'a']);
  assert.deepEqual(out.genshin.find((e) => e.id === 'a'), { id: 'a', name: 'Windtrace', end: NOW - DAY, reward: 420, claimed: true });
  assert.equal(out.genshin.find((e) => e.id === 'c').reward, null, 'no entered reward stays unknown');
  assert.equal(out.genshin.find((e) => e.id === 'c').claimed, false);
  assert.equal(out.genshin.find((e) => e.id === 'm-1').reward, 60);
});

test('an event ending exactly now is archived', () => {
  const out = archiveEnded({}, IDS, 'genshin', [{ id: 'x', name: 'X', end: NOW }], {}, NOW);
  assert.equal(out.genshin.length, 1);
});

test('no duplicates by id, including a feed row that repeats a manual id', () => {
  const dup = [...feed, { id: 'a', name: 'Windtrace again', end: NOW - DAY }];
  const once = archiveEnded({}, IDS, 'genshin', dup, {}, NOW);
  assert.equal(once.genshin.filter((e) => e.id === 'a').length, 1);
  assert.equal(archiveEnded(once, IDS, 'genshin', dup, {}, NOW), null, 'running again changes nothing');
});

test('claimed and reward follow the user while the event is listed, and freeze when it is gone', () => {
  const first = archiveEnded({}, IDS, 'genshin', feed, {}, NOW);
  const ticked = archiveEnded(first, IDS, 'genshin', feed, { claimed: ['a'], rewards: { a: 300 } }, NOW);
  assert.deepEqual(ticked.genshin.find((e) => e.id === 'a'), { id: 'a', name: 'Windtrace', end: NOW - DAY, reward: 300, claimed: true });
  const gone = archiveEnded(ticked, IDS, 'genshin', [], {}, NOW + 10 * DAY);
  assert.equal(gone, null, 'no longer listed: kept as it was');
  const unticked = archiveEnded(ticked, IDS, 'genshin', feed, {}, NOW);
  assert.equal(unticked.genshin.find((e) => e.id === 'a').claimed, false, 'unticking while listed is followed');
});

test('other games are not touched', () => {
  const all = { hsr: [{ id: 'h', name: 'H', end: 5, reward: null, claimed: false }] };
  const out = archiveEnded(all, IDS, 'genshin', feed, {}, NOW);
  assert.deepEqual(out.hsr, all.hsr);
});

test('the cap of 300 per game drops the oldest end first', () => {
  const many = Array.from({ length: MAX_PER_GAME + 5 }, (_, i) => ({ id: `e${i}`, name: `E${i}`, end: 1000 + i }));
  const out = archiveEnded({}, IDS, 'genshin', many, {}, NOW);
  assert.equal(out.genshin.length, MAX_PER_GAME);
  assert.equal(out.genshin[0].id, 'e5');
  assert.equal(out.genshin.at(-1).id, `e${MAX_PER_GAME + 4}`);
});

test('unknown game, bad time and no change return null', () => {
  assert.equal(archiveEnded({}, IDS, 'nope', feed, {}, NOW), null);
  assert.equal(archiveEnded({}, IDS, 'genshin', feed, {}, NaN), null);
  assert.equal(archiveEnded({}, IDS, 'genshin', [{ id: 'b', name: 'B', end: NOW + 1 }], {}, NOW), null, 'nothing ended');
  assert.equal(archiveEnded({}, IDS, 'genshin', null, null, NOW), null, 'bad feed and bad user');
});

test('cleanEventLog drops invalid rows and fixes the shape', () => {
  assert.deepEqual(cleanEventLog(null), {});
  assert.deepEqual(cleanEventLog([]), {});
  assert.deepEqual(cleanEventLog('x'), {});
  const out = cleanEventLog({
    genshin: [
      { id: 'ok', name: '  Fine  ', end: 10.4, reward: 100, claimed: true },
      { id: 'ok', name: 'dup', end: 11 },
      { id: 'bad id!', name: 'x', end: 1 },
      { id: 'noname', name: '  ', end: 1 },
      { id: 'noend', name: 'x', end: 0 },
      { id: 'rew', name: 'R', end: 5, reward: -1, claimed: 'yes' },
      { id: 'big', name: 'B', end: 6, reward: 100001 },
      null, 3,
    ],
    hsr: 'nope',
    zzz: [],
  });
  assert.deepEqual(Object.keys(out), ['genshin']);
  assert.deepEqual(out.genshin, [
    { id: 'rew', name: 'R', end: 5, reward: null, claimed: false },
    { id: 'big', name: 'B', end: 6, reward: null, claimed: false },
    { id: 'ok', name: 'Fine', end: 10, reward: 100, claimed: true },
  ]);
  assert.equal(cleanEventLog({ genshin: [{ id: 'l', name: 'x'.repeat(200), end: 1 }] }).genshin[0].name.length, 80);
});

test('an event that only lives in stored deadlines is archived with its claimed flag (idé 136)', () => {
  const user = { claimed: ['gone'], rewards: { gone: 250 }, deadlines: { gone: { name: 'Lantern', end: NOW - 5 * DAY, claim: NOW + DAY } } };
  const out = archiveEnded({}, IDS, 'genshin', [], user, NOW);
  assert.deepEqual(out.genshin, [{ id: 'gone', name: 'Lantern', end: NOW - 5 * DAY, reward: 250, claimed: true }]);
  const before = archiveEnded({}, IDS, 'genshin', feed, { deadlines: user.deadlines, rewards: user.rewards }, NOW);
  const after = archiveEnded(before, IDS, 'genshin', [], user, NOW);
  assert.equal(after.genshin.find((e) => e.id === 'gone').claimed, true, 'claiming after the feed dropped it updates the archive');
});

test('archiving uses the passed-in now, not the system clock, for stored deadlines', () => {
  // A stored-only event whose last deadline is 31 days before NOW is dropped by the cleaner; 29 days is kept.
  const user = (end) => ({ deadlines: { z: { name: 'Gone from feed', end, left: 'no' } } });
  const kept = archiveEnded({}, IDS, 'genshin', [], user(NOW - 29 * DAY), NOW);
  assert.deepEqual(kept.genshin.map((e) => e.id), ['z']);
  assert.equal(archiveEnded({}, IDS, 'genshin', [], user(NOW - 31 * DAY), NOW), null);
});
