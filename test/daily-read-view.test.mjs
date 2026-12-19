// Views for the daily commissions and Battle Pass widgets and the Home part (src/dailyRead.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commissionsView, passView, confLevel, homePart, readText, CONF_LABEL } from '../src/dailyRead.js';

const RESET = { hour: 4, utcOffset: 1 };
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const at = (h, m = 0, d = 18) => new Date(2026, 11, d, h, m).getTime();
const game = { id: 'genshin', checklist: { reset: RESET }, daily: { commissions: { name: 'Daily commissions', label: 'Commission', check: 'commissions' }, pass: { name: 'Battle Pass', label: 'Battle Pass' } } };
const entry = (over = {}) => ({ commissions: { done: 3, total: 4, at: at(9, 58), conf: 93 }, pass: { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, at: at(9, 58), conf: 80 }, held: {}, ...over });

test('commissionsView: fresh read has the left count', () => {
  assert.deepEqual(commissionsView(entry(), RESET, NOW), { state: 'fresh', done: 3, total: 4, left: 1, at: at(9, 58), conf: 93, held: null });
  assert.equal(commissionsView(entry({ commissions: { done: 4, total: 4, at: at(9), conf: null } }), RESET, NOW).left, 0);
});

test('commissionsView: a read from before the 04:00 reset is old and has no left count', () => {
  const v = commissionsView(entry({ commissions: { done: 4, total: 4, at: at(3, 59, 18), conf: 90 } }), RESET, NOW);
  assert.deepEqual([v.state, v.done, v.total, v.left], ['old', 4, 4, null]);
  const day = commissionsView(entry({ commissions: { done: 2, total: 4, at: at(20, 0, 17), conf: 90 } }), RESET, NOW);
  assert.equal(day.state, 'old');
});

test('commissionsView: nothing read gives none with null values, never 0', () => {
  const v = commissionsView(undefined, RESET, NOW);
  assert.deepEqual(v, { state: 'none', done: null, total: null, left: null, at: null, conf: null, held: null });
  assert.equal(commissionsView({ commissions: null, pass: null, held: {} }, RESET, NOW).state, 'none');
});

test('commissionsView: a held read is passed on, also when nothing is stored', () => {
  const held = { done: 4, total: 4, at: NOW, conf: 50 };
  assert.deepEqual(commissionsView(entry({ held: { commissions: held } }), RESET, NOW).held, held);
  const v = commissionsView({ commissions: null, pass: null, held: { commissions: held } }, RESET, NOW);
  assert.deepEqual([v.state, v.held], ['none', held]);
});

test('passView: week numbers are fresh in the read week', () => {
  const v = passView(entry(), RESET, NOW);
  assert.deepEqual([v.state, v.level, v.xp, v.xpMax, v.week, v.weekMax, v.weekFresh, v.conf], ['read', 41, 612, 1000, 1640, 10000, true, 80]);
});

test('passView: a read from an earlier game week keeps the level but not the week', () => {
  const v = passView(entry({ pass: { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, at: at(9, 0, 11), conf: 80 } }), RESET, NOW);
  assert.deepEqual([v.state, v.level, v.weekFresh, v.at], ['read', 41, false, at(9, 0, 11)]);
});

test('passView: missing parts stay null, and nothing read is none', () => {
  const v = passView(entry({ pass: { level: 5, xp: null, xpMax: null, week: null, weekMax: null, at: at(9), conf: null } }), RESET, NOW);
  assert.deepEqual([v.level, v.xp, v.week, v.conf], [5, null, null, null]);
  const none = passView(null, RESET, NOW);
  assert.deepEqual([none.state, none.level, none.weekFresh, none.held], ['none', null, false, null]);
});

test('confLevel: high from 85, medium from 70, null is unrated', () => {
  assert.equal(confLevel(100), 'high');
  assert.equal(confLevel(85), 'high');
  assert.equal(confLevel(84), 'medium');
  assert.equal(confLevel(70), 'medium');
  assert.equal(confLevel(69), 'low');
  assert.equal(confLevel(45), 'low');
  assert.equal(confLevel(0), 'low');
  assert.equal(confLevel(null), 'unrated');
  assert.equal(confLevel(undefined), 'unrated');
  assert.deepEqual(CONF_LABEL, { high: 'High', medium: 'Medium', low: 'Low', unrated: 'Not rated' });
});

test('homePart: shown below total with a fresh read only', () => {
  assert.deepEqual(homePart(game, entry(), NOW), { text: 'Daily commissions 3/4' });
});

test('homePart: nothing for a full read, an old read, no read or a game without daily', () => {
  assert.equal(homePart(game, entry({ commissions: { done: 4, total: 4, at: at(9), conf: 90 } }), NOW), null);
  assert.equal(homePart(game, entry({ commissions: { done: 1, total: 4, at: at(3, 0), conf: 90 } }), NOW), null);
  assert.equal(homePart(game, undefined, NOW), null);
  assert.equal(homePart({ ...game, daily: undefined }, entry(), NOW), null);
  assert.equal(homePart(null, entry(), NOW), null);
});

test('homePart: a held read is not used', () => {
  assert.equal(homePart(game, { commissions: null, pass: null, held: { commissions: { done: 1, total: 4, at: NOW, conf: 40 } } }, NOW), null);
});

test('readText: today and another day', () => {
  assert.equal(readText(at(9, 58), NOW), 'Read today 09:58');
  assert.equal(readText(at(9, 58, 17), NOW), 'Read 17 Dec 09:58');
  assert.equal(readText(null, NOW), '');
});

// Reset boundary (Oslo, winter: 04:00 server time = 04:00 local). Monday 21 Dec 2026, injected clock.
test('readText: "today" is the game day, not the calendar day, either side of the Monday reset', () => {
  const read = at(3, 41, 21); // 03:41 Monday, before the 04:00 reset: still Sunday's game day
  assert.equal(readText(read, at(3, 59, 21), RESET), 'Read today 03:41', 'one minute before the reset');
  assert.equal(readText(read, at(4, 1, 21), RESET), 'Read 21 Dec 03:41', 'after the reset the same read is not today');
  const after = at(4, 1, 21);
  assert.equal(readText(after, at(4, 21, 21), RESET), 'Read today 04:01');
  assert.equal(readText(at(23, 50, 20), at(3, 59, 21), RESET), 'Read today 23:50', 'before midnight, same game day');
  assert.equal(readText(at(3, 59, 21), at(4, 0, 21), RESET), 'Read 21 Dec 03:59');
});

test('demo read is never older than the game day: text and view agree either side of the reset', async () => {
  const { createRequire } = await import('node:module');
  const demo = createRequire(import.meta.url)('../electron/demo.cjs');
  for (const [now, state, text] of [[at(4, 1, 21), 'fresh', 'Read today 04:00'], [at(4, 21, 21), 'fresh', 'Read today 04:01'], [at(3, 59, 21), 'fresh', 'Read today 03:39']]) {
    const e = demo.dailyRead(now);
    assert.equal(commissionsView(e, RESET, now).state, state);
    assert.equal(readText(e.commissions.at, now, RESET), text);
    assert.equal(readText(e.commissions.at, now, RESET).includes('today'), state === 'fresh', 'text says today exactly when the view is fresh');
  }
});
