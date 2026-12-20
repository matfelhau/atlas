// Weekly caps rows (src/weeklyCaps.js, spec 141) and their place in Reset lanes.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capRows, capText } from '../src/weeklyCaps.js';
import { lane } from '../src/lanes.js';
import { resetLabel } from '../src/checklist.js';

const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const NOW = at(2026, 12, 17, 12); // Thu; game week starts Mon 14 Dec 04:00 (UTC+1)
const WEEK = '2026-12-14';
const game = { id: 'g', name: 'G', checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'd', label: 'D' }], weekly: [{ id: 'hunt', label: 'Hunt' }] },
  weeklyCaps: [
    { id: 'a', name: 'A', max: null },
    { id: 'b', name: 'B', max: 3 },
    { id: 'c', name: 'C', max: null, checklist: 'hunt' },
    { id: 'd', name: 'D', max: null },
  ] };
const rd = (value, max = null, when = NOW) => ({ value, max, at: when, conf: 90 });
const store = (reads, week = WEEK) => ({ g: { week, reads } });
const by = (rows, id) => rows.find((r) => r.id === id);

test('unknown: nothing stored and nothing ticked', () => {
  const rows = capRows(game, {}, {}, NOW);
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b', 'c', 'd']);
  for (const r of rows) assert.deepEqual({ s: r.state, v: r.value, l: r.limit, p: r.pct }, { s: 'unknown', v: null, l: r.id === 'b' ? 3 : null, p: null });
  assert.equal(resetLabel(rows[0].resetAt), 'Mon 04:00');
});

test('part: a read from this game week', () => {
  const r = by(capRows(game, store({ b: rd(1, 3) }), {}, NOW), 'b');
  assert.deepEqual({ s: r.state, v: r.value, l: r.limit, p: r.pct }, { s: 'part', v: 1, l: 3, p: 33 });
});

test('done by a full read', () => {
  const r = by(capRows(game, store({ b: rd(3, 3) }), {}, NOW), 'b');
  assert.equal(r.state, 'done');
  assert.equal(r.pct, 100);
});

test('done by the linked checklist tick, and not done again once unticked or a week later', () => {
  const checks = { g: { hunt: WEEK } };
  const done = by(capRows(game, {}, checks, NOW), 'c');
  assert.deepEqual({ s: done.state, v: done.value, p: done.pct }, { s: 'done', v: null, p: null });
  assert.equal(by(capRows(game, {}, {}, NOW), 'c').state, 'unknown');
  assert.equal(by(capRows(game, {}, checks, at(2026, 12, 21, 5)), 'c').state, 'unknown');
  assert.equal(by(capRows(game, {}, { g: { other: WEEK } }, NOW), 'a').state, 'unknown', 'a cap without a link ignores ticks');
});

test('a link to a missing checklist item is ignored', () => {
  const g = { ...game, weeklyCaps: [{ id: 'x', name: 'X', max: null, checklist: 'gone' }] };
  assert.equal(capRows(g, {}, { g: { gone: WEEK } }, NOW)[0].state, 'unknown');
});

test('limit: the read max wins, then the config max, then unknown', () => {
  assert.equal(by(capRows(game, store({ b: rd(2, 5) }), {}, NOW), 'b').limit, 5);
  assert.equal(by(capRows(game, store({ b: rd(2, null) }), {}, NOW), 'b').limit, 3);
  const none = by(capRows(game, store({ a: rd(6000, null) }), {}, NOW), 'a');
  assert.deepEqual({ s: none.state, v: none.value, l: none.limit, p: none.pct }, { s: 'part', v: 6000, l: null, p: null });
});

test('a read from Sunday is shown on Monday 03:59 and not on Monday 04:00', () => {
  const sunday = at(2026, 12, 20, 20);
  const stored = store({ b: rd(1, 3, sunday) });
  assert.equal(by(capRows(game, stored, {}, at(2026, 12, 21, 3, 59)), 'b').state, 'part');
  assert.equal(by(capRows(game, stored, {}, at(2026, 12, 21, 4, 0)), 'b').state, 'unknown');
  assert.equal(by(capRows(game, stored, {}, at(2026, 12, 21, 4, 0)), 'b').value, null);
});

test('order is part, unknown, done, each in config order', () => {
  const rows = capRows(game, store({ a: rd(3, 3), d: rd(1, 9) }), { g: { hunt: WEEK } }, NOW);
  assert.deepEqual(rows.map((r) => `${r.id}:${r.state}`), ['d:part', 'b:unknown', 'a:done', 'c:done']);
});

test('a zero read is part with 0 percent, and a read above its limit is dropped by the cleaner', () => {
  const z = by(capRows(game, store({ b: rd(0, 3) }), {}, NOW), 'b');
  assert.deepEqual({ s: z.state, p: z.pct }, { s: 'part', p: 0 });
  assert.equal(by(capRows(game, store({ b: rd(9, 3) }), {}, NOW), 'b').state, 'unknown');
});

test('a game without weeklyCaps, a bad clock or a bad store gives []', () => {
  assert.deepEqual(capRows({ id: 'x', checklist: game.checklist }, {}, {}, NOW), []);
  assert.deepEqual(capRows(null, {}, {}, NOW), []);
  assert.deepEqual(capRows({ ...game, checklist: undefined }, {}, {}, NOW), []);
  assert.deepEqual(capRows(game, {}, {}, NaN), []);
  assert.equal(capRows(game, 'junk', null, NOW).length, 4);
  assert.equal(by(capRows(game, store({ b: { value: -4, max: 3, at: 1, conf: null } }), {}, NOW), 'b').state, 'unknown');
});

test('capText has three forms', () => {
  assert.equal(capText({ value: 6000, limit: 10000 }), '6,000 of 10,000');
  assert.equal(capText({ value: 6000, limit: null }), '6,000 of Unknown');
  assert.equal(capText({ value: 0, limit: 3 }), '0 of 3');
  assert.equal(capText({ value: null, limit: 3 }), '');
  assert.equal(capText(null), '');
});

test('lane() returns caps, and a lane with only caps is not empty', () => {
  const l = lane(game, { weeklyCaps: store({ b: rd(1, 3) }), checklist: { checks: {} } }, NOW);
  assert.equal(l.caps.length, 4);
  assert.equal(l.empty, false);
  const only = { id: 'o', name: 'O', checklist: { reset: game.checklist.reset }, weeklyCaps: game.weeklyCaps };
  assert.equal(lane(only, {}, NOW).daily, null);
  assert.equal(lane(only, {}, NOW).marks.length, 0);
  assert.equal(lane(only, {}, NOW).empty, false, 'caps alone keep the lane from being empty');
  assert.equal(lane({ ...only, weeklyCaps: undefined }, {}, NOW).empty, true);
  const bare = { id: 'bare', name: 'Bare', checklist: undefined, weeklyCaps: game.weeklyCaps };
  assert.equal(lane({ id: 'z', name: 'Z' }, {}, NOW).caps.length, 0);
  assert.equal(lane({ id: 'z', name: 'Z' }, {}, NOW).empty, true);
  assert.equal(lane(bare, {}, NOW).caps.length, 0);
});

test('boundary: a read 1 ms before reset is last week even when its stored week says the new week', () => {
  const RESET = at(2026, 12, 21, 4);
  const wrong = store({ b: rd(3, 3, RESET - 1), a: rd(5, null, RESET) }, '2026-12-21');
  const checks = {};
  const rows = capRows(game, wrong, checks, RESET);
  assert.equal(by(rows, 'b').state, 'unknown', 'Hunt-style 3/3 from 1 ms before reset is not Done');
  assert.equal(by(rows, 'b').value, null);
  assert.equal(by(rows, 'a').state, 'part', 'a read at the reset moment counts');
  assert.equal(by(capRows(game, store({ b: rd(3, 3, RESET - 1) }, WEEK), {}, RESET - 1), 'b').state, 'done', 'still done inside its own week');
});
