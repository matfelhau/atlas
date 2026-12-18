import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unreadCount, list, dayLabel, ago, applyRead, FILTERS } from '../src/inbox.js';

const T = new Date(2026, 11, 18, 12, 0).getTime();
const it = (key, type, at, status = 'sent') => ({ key, type, game: 'g', title: key, body: '', at, status });
const box = { items: [it('a', 'reset', T - 60e3), it('b', 'wish', T - 3 * 3600e3), it('c', 'session', T - 26 * 3600e3)], read: ['b'] };

test('unreadCount handles empty, junk and read keys', () => {
  assert.equal(unreadCount(undefined), 0);
  assert.equal(unreadCount({}), 0);
  assert.equal(unreadCount(box), 2);
  assert.equal(unreadCount(applyRead(box, 'all')), 0);
});

test('list groups by local day, newest first, with unread flags', () => {
  const g = list(box, { now: T });
  assert.deepEqual(g.map((x) => [x.label, x.items.map((i) => [i.key, i.unread])]), [['Today', [['a', true], ['b', false]]], ['Yesterday', [['c', true]]]]);
  assert.deepEqual(list(box, { type: 'versions', now: T }).map((x) => x.items.length), [1]);
  assert.deepEqual(list(undefined, { now: T }), []);
});

test('dayLabel crosses midnight and older days', () => {
  const late = new Date(2026, 11, 17, 23, 59).getTime();
  assert.equal(dayLabel(late, new Date(2026, 11, 18, 0, 1).getTime()), 'Yesterday');
  assert.equal(dayLabel(T + 1000, T), 'Today');
  assert.match(dayLabel(new Date(2026, 11, 10).getTime(), T), /10 Dec/);
});

test('ago formats minutes and hours', () => {
  assert.equal(ago(T, T), 'now');
  assert.equal(ago(T - 4 * 60e3, T), '4 min');
  assert.equal(ago(T - 2 * 3600e3, T), '2 h');
});

test('the bell has exactly five group filters', () => {
  assert.deepEqual(FILTERS.map(([id, label]) => [id, label]), [['all', 'All'], ['play', 'Play'], ['resets', 'Resets'], ['versions', 'Versions'], ['scanner', 'Scanner']]);
  assert.ok(FILTERS.length <= 6, 'a .seg holds at most six choices');
  assert.equal(FILTERS.some(([, label]) => /cooldown/i.test(label)), false, 'no Cooldowns filter');
});

test('each group lists only its types', () => {
  const types = ['session', 'stamina', 'reset', 'cooldown', 'checkin', 'wish', 'version', 'events', 'scan', 'check'];
  const b = { items: types.map((t, i) => it(t, t === 'checkin' ? 'reset' : t, T - (i + 1) * 1000)), read: [] };
  const keys = (type) => list(b, { type, now: T }).flatMap((g) => g.items.map((i) => i.key));
  assert.deepEqual(keys('play'), ['session', 'stamina']);
  assert.deepEqual(keys('resets'), ['reset', 'cooldown', 'checkin']);
  assert.deepEqual(keys('versions'), ['wish', 'version', 'events']);
  assert.deepEqual(keys('scanner'), ['scan', 'check']);
  assert.equal(keys('all').length, types.length);
});

test('every notification type is in exactly one group', async () => {
  const { TYPES } = await import('../electron/notify.cjs').then((m) => m.default);
  for (const t of TYPES) assert.equal(FILTERS.filter(([, , types]) => types && types.includes(t)).length, 1, t);
});

test('a cooldown item shows under Resets and All, not under Play', () => {
  const b = { items: [it('c', 'cooldown', T - 1000), it('s', 'session', T - 2000)], read: [] };
  const keys = (type) => list(b, { type, now: T }).flatMap((g) => g.items.map((i) => i.key));
  assert.deepEqual(keys('resets'), ['c']);
  assert.deepEqual(keys('all'), ['c', 's']);
  assert.deepEqual(keys('play'), ['s']);
});
