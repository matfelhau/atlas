// Version recap (#105) og event history (#127): rene funksjoner i src/recap.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recapFor, recapVersions, eventShares } from '../src/recap.js';
import { versionsFrom } from '../src/versions.js';
import { parseDay } from '../src/time.js';

const game = { id: 'genshin', patches: { cycle: 42, known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] } };
const at = (day, h = 12) => { const d = new Date(parseDay(day)); d.setHours(h); return d.getTime(); };
const NOW = at('2026-12-18');
const HOUR = 3_600_000;
const [v70, v71, v72, v73] = versionsFrom(game, NOW);
const sess = (a, b) => ({ game: 'genshin', start: a, end: b });

test('recapVersions: finished versions newest first, current one left out', () => {
  assert.deepEqual(recapVersions(game, NOW).map((v) => v.name), ['7.2', '7.1', '7.0']);
});

test('recapVersions: open-ended and unnamed predicted versions', () => {
  const open = { id: 'x', patches: { known: [['1.0', '2026-01-01'], ['1.1', '2026-02-01']] } };
  assert.deepEqual(recapVersions(open, at('2026-03-01')).map((v) => v.name), ['1.0'], 'the last known version has no end');
  const later = recapVersions(game, at('2027-04-01'));
  assert.ok(later.some((v) => v.name === null), 'predicted versions are kept');
  assert.equal(later.find((v) => v.name === '7.3').end !== null, true);
});

test('recapVersions: a game without patches gives []', () => {
  assert.deepEqual(recapVersions({ id: 'x' }, NOW), []);
  assert.deepEqual(recapVersions(null, NOW), []);
});

test('a session across the version boundary counts in both versions', () => {
  const s = sess(v71.end - HOUR, v71.end + HOUR);
  const a = recapFor(v71, { sessions: [s] }, 'genshin');
  const b = recapFor(v72, { sessions: [s] }, 'genshin');
  assert.deepEqual([a.play.sessions, a.play.ms, a.play.days], [1, HOUR, 1]);
  assert.deepEqual([b.play.sessions, b.play.ms, b.play.days], [1, HOUR, 1]);
});

test('sessions of other games are ignored', () => {
  const r = recapFor(v71, { sessions: [{ game: 'hsr', start: v71.start + HOUR, end: v71.start + 2 * HOUR }] }, 'genshin');
  assert.equal(r.play.sessions, 0);
  assert.equal(r.empty, true);
});

test('journal tags are counted per session in the version', () => {
  const a = sess(v71.start + HOUR, v71.start + 2 * HOUR);
  const b = sess(v71.start + DAYS(1), v71.start + DAYS(1) + HOUR);
  const out = sess(v72.start + HOUR, v72.start + 2 * HOUR);
  const journal = {
    [`genshin:${a.start}`]: { tags: ['Story', 'Event'], note: '' },
    [`genshin:${b.start}`]: { tags: ['Story'], note: '' },
    [`genshin:${out.start}`]: { tags: ['Farming'], note: '' },
  };
  const r = recapFor(v71, { sessions: [a, b, out], journal }, 'genshin');
  assert.deepEqual(r.tags, [{ tag: 'Story', sessions: 2 }, { tag: 'Event', sessions: 1 }]);
});
function DAYS(n) { return n * 86_400_000; }

test('goals: done inside the version only, boundary day goes to the version containing doneAt', () => {
  const goals = { genshin: [
    { id: 'g1', title: 'Finish story', status: 'done', doneAt: v72.start },
    { id: 'g2', title: 'Last day', status: 'done', doneAt: v72.start - 1 },
    { id: 'g3', title: 'Still going', status: 'active' },
    { id: 'g4', title: 'Dropped', status: 'dropped', doneAt: v72.start + 5 },
    { id: 'g5', title: 'Done no date', status: 'done' },
  ] };
  assert.deepEqual(recapFor(v72, { goals }, 'genshin').goalsDone.map((g) => g.id), ['g1']);
  assert.deepEqual(recapFor(v71, { goals }, 'genshin').goalsDone.map((g) => g.id), ['g2']);
});

test('5-star log: the start day is in, the day the next version starts is out', () => {
  const log = [
    { date: '2026-09-23', name: 'Furina', pity: 80, banner: 'character' },
    { date: '2026-11-03', name: 'Navia', pity: 12, banner: 'character' },
    { date: '2026-11-04', name: 'Wriothesley', pity: 70, banner: 'character' },
    { date: '2026-09-22', name: 'Old', pity: 1, banner: 'weapon' },
  ];
  const r = recapFor(v71, { pulls: { genshin: { log } } }, 'genshin');
  assert.deepEqual(r.fiveStars.map((e) => e.name), ['Furina', 'Navia']);
  assert.equal(r.empty, false);
  assert.equal(recapFor(v72, { pulls: { genshin: { log } } }, 'genshin').fiveStars[0].name, 'Wriothesley');
});

const eventLog = { genshin: [
  { id: 'a', name: 'A', end: v71.start + 1000, reward: 420, claimed: true },
  { id: 'b', name: 'B', end: v71.start + 2000, reward: null, claimed: true },
  { id: 'c', name: 'C', end: v71.start + 3000, reward: 300, claimed: false },
  { id: 'd', name: 'D', end: v72.start, reward: 100, claimed: true },
  { id: 'e', name: 'E', end: v71.start - 1, reward: 100, claimed: true },
] };

test('events are placed by end; sums use known rewards only', () => {
  const r = recapFor(v71, { eventLog }, 'genshin').events;
  assert.deepEqual(r.list.map((e) => e.id), ['a', 'b', 'c']);
  assert.equal(r.total, 3);
  assert.equal(r.marked, 2);
  assert.equal(r.rewardClaimed, 420, 'unclaimed reward and unknown reward are left out');
  assert.equal(r.rewardUnknown, 1, 'claimed with no reward');
  assert.equal(recapFor(v72, { eventLog }, 'genshin').events.list[0].id, 'd');
});

test('an empty version gives zeros and empty: true', () => {
  const r = recapFor(v70, {}, 'genshin');
  assert.equal(r.empty, true);
  assert.deepEqual(r.play, { ms: 0, days: 0, sessions: 0 });
  assert.deepEqual(r.tags, []);
  assert.deepEqual(r.fiveStars, []);
  assert.deepEqual([r.events.total, r.events.marked, r.events.rewardClaimed, r.events.rewardUnknown], [0, 0, 0, 0]);
});

test('a version with only archived events is not empty; bad input does not throw', () => {
  assert.equal(recapFor(v71, { eventLog }, 'genshin').empty, false);
  const r = recapFor(v71, { sessions: null, journal: null, goals: { genshin: 'x' }, pulls: { genshin: { log: 3 } }, eventLog: { genshin: {} } }, 'genshin');
  assert.equal(r.empty, true);
});

test('an unnamed version keeps its dates', () => {
  const later = recapVersions(game, at('2027-04-01')).find((v) => v.name === null);
  assert.equal(recapFor(later, {}, 'genshin').version.name, null);
});

test('eventShares: only versions with events, newest first, capped', () => {
  const versions = recapVersions(game, NOW);
  assert.deepEqual(eventShares(versions, eventLog.genshin).map((s) => [s.version.name, s.marked, s.total]), [['7.2', 1, 1], ['7.1', 2, 3], ['7.0', 1, 1]]);
  assert.deepEqual(eventShares(versions, []), []);
  assert.deepEqual(eventShares(versions, undefined), []);
  const long = { id: 'x', patches: { cycle: 10, known: [['1', '2026-01-01']] } };
  const vs = recapVersions(long, at('2026-12-01'));
  const list = vs.map((v, i) => ({ id: `e${i}`, name: `E${i}`, end: v.start + 1000, reward: null, claimed: i % 2 === 0 }));
  assert.equal(eventShares(vs, list).length, 6, 'default limit 6');
  assert.equal(eventShares(vs, list, 2).length, 2);
});
