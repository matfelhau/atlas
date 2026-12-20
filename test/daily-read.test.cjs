// Daily commissions and Battle Pass reads (idea 101): electron/daily-read.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../electron/daily-read.cjs');
const Checklist = require('../electron/checklist.cjs');

const IDS = ['genshin', 'hsr'];
const RESET = { hour: 4, utcOffset: 1 };
const NOW = Date.UTC(2026, 11, 18, 12, 0); // Friday 12:00 UTC
const ago = (ms) => NOW - ms;
const read = (done, conf = 93) => ({ done, total: 4, conf });
const PASS = { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, conf: 90 };
const games = [{ id: 'genshin', checklist: { reset: RESET, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [] } }];

test('a sure commissions read is saved with the time and confidence', () => {
  const r = D.applyRead({}, IDS, 'genshin', 'commissions', read(3), NOW);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.genshin.commissions, { done: 3, total: 4, at: NOW, conf: 93 });
  assert.deepEqual(r.all.genshin.held, {});
  assert.equal(r.all.genshin.pass, null);
});

test('a null confidence counts as sure', () => {
  const r = D.applyRead({}, IDS, 'genshin', 'commissions', read(3, null), NOW);
  assert.equal(r.status, 'saved');
  assert.equal(r.all.genshin.commissions.conf, null);
});

test('an equal read is unchanged and refreshes the time and confidence', () => {
  const first = D.applyRead({}, IDS, 'genshin', 'commissions', read(3, 80), ago(60e3)).all;
  const r = D.applyRead(first, IDS, 'genshin', 'commissions', read(3, 95), NOW);
  assert.equal(r.status, 'unchanged');
  assert.deepEqual(r.all.genshin.commissions, { done: 3, total: 4, at: NOW, conf: 95 });
});

test('an unsure read goes to held and leaves the stored read alone', () => {
  const first = D.applyRead({}, IDS, 'genshin', 'commissions', read(3), ago(60e3)).all;
  const r = D.applyRead(first, IDS, 'genshin', 'commissions', read(4, 50), NOW);
  assert.equal(r.status, 'unsure');
  assert.deepEqual(r.all.genshin.commissions, first.genshin.commissions);
  assert.deepEqual(r.all.genshin.held.commissions, { done: 4, total: 4, at: NOW, conf: 50 });
});

test('an unsure read with nothing stored is held and stores nothing', () => {
  const r = D.applyRead({}, IDS, 'genshin', 'pass', { ...PASS, conf: 69 }, NOW);
  assert.equal(r.status, 'unsure');
  assert.equal(r.all.genshin.pass, null);
  assert.equal(r.all.genshin.held.pass.level, 41);
});

test('an unsure read equal to the stored read is unchanged and writes nothing', () => {
  const first = D.applyRead({}, IDS, 'genshin', 'commissions', read(3), ago(60e3)).all;
  const r = D.applyRead(first, IDS, 'genshin', 'commissions', read(3, 40), NOW);
  assert.equal(r.status, 'unchanged');
  assert.equal(r.all, first, 'same object');
});

test('conf 70 is sure and 69 is unsure', () => {
  assert.equal(D.applyRead({}, IDS, 'genshin', 'commissions', read(1, 70), NOW).status, 'saved');
  assert.equal(D.applyRead({}, IDS, 'genshin', 'commissions', read(1, 69), NOW).status, 'unsure');
});

test('a later sure read drops the held read of that kind only', () => {
  let all = D.applyRead({}, IDS, 'genshin', 'commissions', read(2, 40), ago(5e3)).all;
  all = D.applyRead(all, IDS, 'genshin', 'pass', { ...PASS, conf: 40 }, ago(4e3)).all;
  all = D.applyRead(all, IDS, 'genshin', 'commissions', read(2), NOW).all;
  assert.equal(all.genshin.held.commissions, undefined);
  assert.equal(all.genshin.held.pass.level, 41);
});

test('pass reads keep unread parts as null', () => {
  const r = D.applyRead({}, IDS, 'genshin', 'pass', { level: 41, conf: null }, NOW);
  assert.deepEqual(r.all.genshin.pass, { level: 41, xp: null, xpMax: null, week: null, weekMax: null, at: NOW, conf: null });
});

test('resolveHeld true moves the held read to the stored one, false drops it', () => {
  const all = D.applyRead(D.applyRead({}, IDS, 'genshin', 'commissions', read(2), ago(9e3)).all, IDS, 'genshin', 'commissions', read(4, 50), NOW).all;
  const use = D.resolveHeld(all, IDS, 'genshin', 'commissions', true);
  assert.deepEqual(use.genshin.commissions, { done: 4, total: 4, at: NOW, conf: 50 });
  assert.deepEqual(use.genshin.held, {});
  const drop = D.resolveHeld(all, IDS, 'genshin', 'commissions', false);
  assert.equal(drop.genshin.commissions.done, 2);
  assert.deepEqual(drop.genshin.held, {});
});

test('resolveHeld gives null for nothing held, an unknown game or kind, or a non-boolean', () => {
  const all = D.applyRead({}, IDS, 'genshin', 'commissions', read(4, 50), NOW).all;
  assert.equal(D.resolveHeld(all, IDS, 'genshin', 'pass', true), null);
  assert.equal(D.resolveHeld(all, IDS, 'zzz', 'commissions', true), null);
  assert.equal(D.resolveHeld(all, IDS, 'genshin', 'nope', true), null);
  assert.equal(D.resolveHeld(all, IDS, 'genshin', 'commissions', 'yes'), null);
  assert.equal(D.resolveHeld({}, IDS, 'genshin', 'commissions', false), null);
});

test('invalid values are rejected', () => {
  const bad = (kind, r) => assert.equal(D.applyRead({}, IDS, 'genshin', kind, r, NOW), null, JSON.stringify(r));
  bad('commissions', { done: 5, total: 4, conf: 90 });
  bad('commissions', { done: 0, total: 0, conf: 90 });
  bad('commissions', { done: 1, total: 10, conf: 90 });
  bad('commissions', { done: -1, total: 4, conf: 90 });
  bad('commissions', { done: 1.5, total: 4, conf: 90 });
  bad('commissions', { done: 1, total: 4, conf: 101 });
  bad('commissions', null);
  bad('pass', { ...PASS, level: 0 });
  bad('pass', { ...PASS, level: 100 });
  bad('pass', { ...PASS, xp: -1 });
  bad('pass', { ...PASS, week: 1000000 });
  bad('pass', { ...PASS, xp: 'a' });
});

test('an unknown game, kind or time gives null', () => {
  assert.equal(D.applyRead({}, IDS, 'zzz', 'commissions', read(3), NOW), null);
  assert.equal(D.applyRead({}, IDS, 'genshin', 'commission', read(3), NOW), null);
  assert.equal(D.applyRead({}, IDS, 'genshin', 'commissions', read(3), 'now'), null);
  assert.equal(D.applyRead({}, null, 'genshin', 'commissions', read(3), NOW), null);
});

test('fresh: a commissions read counts one minute before the reset and not one minute after', () => {
  const reset = Date.UTC(2026, 11, 19, 3, 0); // 04:00 at UTC+1
  const at = reset - 5 * 3600e3;
  assert.equal(D.fresh({ at }, 'commissions', RESET, reset - 60e3).commissions, true);
  assert.equal(D.fresh({ at }, 'commissions', RESET, reset + 60e3).commissions, false);
});

test('fresh: a read made after the reset belongs to the new day', () => {
  const reset = Date.UTC(2026, 11, 19, 3, 0);
  assert.equal(D.fresh({ at: reset + 60e3 }, 'commissions', RESET, reset + 3600e3).commissions, true);
  assert.equal(D.fresh({ at: reset - 60e3 }, 'commissions', RESET, reset + 3600e3).commissions, false);
});

test('fresh: pass week numbers hold until the Monday reset', () => {
  const monday = Date.UTC(2026, 11, 21, 3, 0); // Monday 04:00 at UTC+1
  const at = monday - 2 * 3600e3; // Sunday night
  assert.equal(D.fresh({ at }, 'pass', RESET, monday - 60e3).week, true);
  assert.equal(D.fresh({ at }, 'pass', RESET, monday + 60e3).week, false);
  assert.equal(D.fresh({ at: monday + 1000 }, 'pass', RESET, monday + 6 * 86400e3).week, true);
});

test('fresh: no read or a bad reset is not fresh', () => {
  assert.equal(D.fresh(null, 'commissions', RESET, NOW).commissions, false);
  assert.equal(D.fresh({ at: NOW }, 'commissions', null, NOW).commissions, false);
  assert.equal(D.fresh(null, 'pass', RESET, NOW).week, false);
});

test('allDone is true only when done equals total', () => {
  assert.equal(D.allDone({ done: 4, total: 4 }), true);
  assert.equal(D.allDone({ done: 3, total: 4 }), false);
  assert.equal(D.allDone({ done: 0, total: 0 }), false);
  assert.equal(D.allDone(null), false);
});

test('cleanDaily keeps good reads and drops bad shapes', () => {
  const good = D.applyRead({}, IDS, 'genshin', 'commissions', read(3), NOW).all;
  assert.deepEqual(D.cleanDaily(good), good);
  assert.deepEqual(D.cleanDaily(null), {});
  assert.deepEqual(D.cleanDaily([]), {});
  assert.deepEqual(D.cleanDaily({ genshin: 5 }), {});
  const messy = D.cleanDaily({ genshin: { commissions: { done: 9, total: 4, at: 1, conf: 1 }, pass: { level: 0, at: 1 }, held: { commissions: { done: 1, total: 4, at: 'x' }, pass: { level: 5, at: 2, conf: 'a' } } }, '': { commissions: null } });
  assert.deepEqual(messy, { genshin: { commissions: null, pass: null, held: {} } });
});

test('tick: a full read from today ticks the checklist item', () => {
  const next = D.tick({}, games, 'genshin', 'commissions', { done: 4, total: 4, at: ago(60e3) }, NOW);
  assert.equal(Checklist.isDone(Checklist.items(games[0])[0], next.checks, NOW), true);
});

test('tick: a lower read never unticks', () => {
  const ticked = D.tick({}, games, 'genshin', 'commissions', { done: 4, total: 4, at: ago(120e3) }, NOW);
  const after = D.tick(ticked, games, 'genshin', 'commissions', { done: 3, total: 4, at: ago(60e3) }, NOW);
  assert.equal(after, ticked);
  assert.equal(Checklist.isDone(Checklist.items(games[0])[0], after.checks, NOW), true);
});

test('tick: a full read from yesterday does not tick', () => {
  const checklist = {};
  assert.equal(D.tick(checklist, games, 'genshin', 'commissions', { done: 4, total: 4, at: NOW - 2 * 86400e3 }, NOW), checklist);
});

test('tick: no check id, an unknown game or no checklist changes nothing', () => {
  const checklist = {};
  const full = { done: 4, total: 4, at: NOW };
  assert.equal(D.tick(checklist, games, 'genshin', undefined, full, NOW), checklist);
  assert.equal(D.tick(checklist, games, 'zzz', 'commissions', full, NOW), checklist);
  assert.equal(D.tick(checklist, [{ id: 'genshin' }], 'genshin', 'commissions', full, NOW), checklist);
  assert.equal(D.tick(checklist, games, 'genshin', 'nope', full, NOW), checklist);
});

// Codex finding af8c9e3e (spec 101)
test('after the reset an unsure read equal to yesterday\'s is held for confirmation, not dropped as unchanged', () => {
  const yesterday = NOW - 24 * 3600e3;
  const first = D.applyRead({}, IDS, 'genshin', 'commissions', read(4), yesterday).all;
  const r = D.applyRead(first, IDS, 'genshin', 'commissions', read(4, 45), NOW, RESET);
  assert.equal(r.status, 'unsure');
  assert.deepEqual(r.all.genshin.held.commissions, { done: 4, total: 4, at: NOW, conf: 45 });
  assert.deepEqual(r.all.genshin.commissions, first.genshin.commissions, 'the stored read is untouched');
  // the same day it is still unchanged
  const same = D.applyRead(r.all, IDS, 'genshin', 'commissions', read(3), ago(60e3), RESET).all;
  assert.equal(D.applyRead(same, IDS, 'genshin', 'commissions', read(3, 40), NOW, RESET).status, 'unchanged');
});

test('tickable: only a sure reading may tick the checklist', () => {
  assert.equal(D.tickable(read(4, 93)), true);
  assert.equal(D.tickable(read(4, null)), true);
  assert.equal(D.tickable(read(4, 45)), false);
  assert.equal(D.tickable(null), false);
});

// Codex finding 0ed5b885 (spec 101): the same rule for the Battle Pass after the weekly reset
test('after the Monday reset an unsure pass read equal to last week\'s is held for confirmation, not dropped as unchanged', () => {
  const lastWeek = NOW - 8 * 24 * 3600e3;
  const first = D.applyRead({}, IDS, 'genshin', 'pass', PASS, lastWeek).all;
  const r = D.applyRead(first, IDS, 'genshin', 'pass', { ...PASS, conf: 45 }, NOW, RESET);
  assert.equal(r.status, 'unsure');
  assert.deepEqual(r.all.genshin.held.pass, { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, at: NOW, conf: 45 });
  assert.deepEqual(r.all.genshin.pass, first.genshin.pass, 'the stored read is untouched');
  // the same game week it is still unchanged
  const same = D.applyRead({}, IDS, 'genshin', 'pass', PASS, ago(60e3)).all;
  assert.equal(D.applyRead(same, IDS, 'genshin', 'pass', { ...PASS, conf: 40 }, NOW, RESET).status, 'unchanged');
  // without a reset the old behaviour stays
  assert.equal(D.applyRead(first, IDS, 'genshin', 'pass', { ...PASS, conf: 45 }, NOW).status, 'unchanged');
});
