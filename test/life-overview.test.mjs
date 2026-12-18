// Overview for life-sim-spill (#92): isLifeSim, todayCard, goalsCard og lastSession.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { isLifeSim, todayCard, goalsCard, lastSession, sessionNote } from '../src/lifeOverview.js';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const petit = games.find((g) => g.id === 'petit-planet');
const H = 3600e3;
const DAY = 24 * H;
const now = Date.UTC(2026, 11, 18, 12, 0);
const game = {
  id: 'cozy', genre: 'life-sim',
  checklist: { reset: { hour: 5, utcOffset: 0 }, daily: [{ id: 'water', label: 'Water plants' }, { id: 'feed', label: 'Feed pets' }], weekly: [{ id: 'market', label: 'Visit market' }] },
};
const today = '2026-12-18';

test('isLifeSim: true for life-sim only', () => {
  assert.equal(isLifeSim({ genre: 'life-sim' }), true);
  assert.equal(isLifeSim({ genre: 'gacha' }), false);
  assert.equal(isLifeSim({}), false);
  assert.equal(isLifeSim(null), false);
  assert.equal(isLifeSim(petit), true);
});

test('todayCard: null without a checklist (Petit Planet has none)', () => {
  assert.equal(todayCard(petit, {}, now), null);
  assert.equal(todayCard(null, {}, now), null);
});

test('todayCard: daily before weekly, left counts open tasks, ticked is done', () => {
  const c = todayCard(game, { checks: { cozy: { feed: today } } }, now);
  assert.deepEqual(c.rows.map((r) => [r.id, r.kind, r.done]), [['water', 'daily', false], ['feed', 'daily', true], ['market', 'weekly', false]]);
  assert.equal(c.left, 2);
  assert.equal(todayCard(game, { checks: { cozy: { water: today, feed: today, market: '2026-12-14' } } }, now).left, 0);
});

test('todayCard: sub lines carry fixed reset times', () => {
  const c = todayCard(game, {}, now);
  assert.match(c.rows[0].sub, /^Daily\. Resets \d\d:\d\d$/);
  assert.match(c.rows[2].sub, /^Weekly\. Resets (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d$/);
});

test('todayCard: a tick from yesterday\'s game day is not done today', () => {
  const c = todayCard(game, { checks: { cozy: { water: '2026-12-17' } } }, now);
  assert.equal(c.rows[0].done, false);
  // before the 05:00 reset the previous game day is still current
  const early = Date.UTC(2026, 11, 18, 3, 0);
  assert.equal(todayCard(game, { checks: { cozy: { water: '2026-12-17' } } }, early).rows[0].done, true);
});

const goal = (id, extra = {}) => ({ id, template: 'hours', title: id, metric: { kind: 'hours' }, target: 100, created: now - 10 * DAY, deadline: null, baseline: 0, status: 'active', milestones: [], ...extra });
const sess = (daysAgo, hours = 1) => ({ game: 'cozy', start: now - daysAgo * DAY, end: now - daysAgo * DAY + hours * H });

test('goalsCard: empty and non-array input give no rows', () => {
  for (const x of [[], null, undefined, 'x', {}]) assert.deepEqual(goalsCard(x, {}, now), { active: 0, rows: [] });
});

test('goalsCard: only active goals count', () => {
  const c = goalsCard([goal('a'), goal('b', { status: 'done' }), goal('c', { status: 'dropped' })], {}, now);
  assert.equal(c.active, 1);
  assert.deepEqual(c.rows.map((r) => r.id), ['a']);
});

test('goalsCard: ordered by deadline, no deadline last, then title', () => {
  const list = [goal('z'), goal('late', { deadline: '2027-06-01' }), goal('a'), goal('soon', { deadline: '2027-01-01' })];
  assert.deepEqual(goalsCard(list, {}, now).rows.map((r) => r.id), ['soon', 'late', 'a']);
  assert.deepEqual(goalsCard(list, {}, now, 10).rows.map((r) => r.id), ['soon', 'late', 'a', 'z']);
});

test('goalsCard: at most 3 rows while active counts all', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((id) => goal(id));
  const c = goalsCard(list, {}, now);
  assert.equal(c.active, 5);
  assert.equal(c.rows.length, 3);
});

test('goalsCard: text, percent and unit', () => {
  const c = goalsCard([goal('a', { target: 4 })], { sessions: [sess(1, 1)] }, now);
  assert.equal(c.rows[0].text, '1 of 4 h');
  assert.equal(c.rows[0].pct, 25);
  const days = goalsCard([goal('d', { metric: { kind: 'days' }, target: 30 })], { sessions: [sess(1), sess(2)] }, now);
  assert.equal(days.rows[0].text, '2 of 30 days');
});

test('goalsCard: tone and label for each state', () => {
  const steady = Array.from({ length: 10 }, (_, i) => sess(i + 1, 1));
  const ctx = { sessions: steady };
  // behind: 100h needed in 5 days at 1h/day
  const behind = goalsCard([goal('x', { deadline: '2026-12-23' })], ctx, now).rows[0];
  assert.deepEqual([behind.label, behind.tone], ['Behind', 'down']);
  // on track: 30h left at about 1h a day, 35 days to the deadline
  const onTrack = goalsCard([goal('x', { target: 40, deadline: '2027-01-22' })], ctx, now).rows[0];
  assert.deepEqual([onTrack.label, onTrack.tone], ['On track', 'up']);
  // ahead: easy target far away
  const ahead = goalsCard([goal('x', { target: 12, deadline: '2027-06-01' })], ctx, now).rows[0];
  assert.deepEqual([ahead.label, ahead.tone], ['Ahead', 'up']);
  // overdue
  const overdue = goalsCard([goal('x', { deadline: '2026-12-01' })], ctx, now).rows[0];
  assert.deepEqual([overdue.label, overdue.tone], ['Past deadline', 'down']);
  // open-ended: no deadline but pace known
  const open = goalsCard([goal('x')], ctx, now).rows[0];
  assert.deepEqual([open.label, open.tone], ['Open-ended', '']);
  // no data
  const none = goalsCard([goal('x', { created: now })], { sessions: [] }, now).rows[0];
  assert.deepEqual([none.label, none.tone], ['No pace yet', '']);
});

test('lastSession: no sessions, bad input and unfinished sessions give null', () => {
  assert.equal(lastSession([], {}), null);
  assert.equal(lastSession(null, {}), null);
  assert.equal(lastSession([{ game: 'cozy', start: 5, end: 5 }, { game: 'cozy', start: 9, end: 3 }], {}), null);
});

test('lastSession: picks the latest by end and skips end <= start', () => {
  const a = sess(3), b = sess(1), c = { game: 'cozy', start: now, end: now };
  const r = lastSession([a, b, c], {});
  assert.equal(r.start, b.start);
  assert.equal(r.ms, H);
});

test('lastSession: note and tags come from the journal, demo sessions have none', () => {
  const s = sess(1);
  const journal = { [`cozy:${s.start}`]: { tags: ['farming', 'relax'], note: 'Built a fence' } };
  assert.deepEqual(lastSession([s], journal), { start: s.start, end: s.end, ms: H, note: 'Built a fence', tags: ['farming', 'relax'] });
  assert.deepEqual(lastSession([s], {}), { start: s.start, end: s.end, ms: H, note: '', tags: [] });
  const demo = { ...s, demo: true };
  assert.deepEqual(lastSession([demo], journal), { start: s.start, end: s.end, ms: H, note: '', tags: [] });
});

test('sessionNote: weekday, fixed start time and duration', () => {
  const s = { start: new Date(2026, 11, 15, 19, 30).getTime(), ms: 65 * 60e3 };
  assert.equal(sessionNote(s), 'Tuesday · 19:30 · 1h 5m');
});
