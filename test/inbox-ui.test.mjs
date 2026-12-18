import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unreadCount, list, dayLabel, ago, applyRead } from '../src/inbox.js';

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
  assert.deepEqual(list(box, { type: 'wish', now: T }).map((x) => x.items.length), [1]);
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

test('the Scanner tab filters scan items', async () => {
  const { FILTERS } = await import('../src/inbox.js');
  assert.ok(FILTERS.some(([id, label, type]) => id === 'scan' && label === 'Scanner' && type === 'scan'));
  const b = { items: [it('s', 'scan', T - 1000), it('r', 'reset', T - 2000)], read: [] };
  assert.deepEqual(list(b, { type: 'scan', now: T }).flatMap((g) => g.items.map((i) => i.key)), ['s']);
});

test('the To check tab filters check items', async () => {
  const { FILTERS } = await import('../src/inbox.js');
  assert.ok(FILTERS.some(([id, label, type]) => id === 'check' && label === 'To check' && type === 'check'));
  const b = { items: [it('c', 'check', T - 1000), it('r', 'reset', T - 2000)], read: [] };
  assert.deepEqual(list(b, { type: 'check', now: T }).flatMap((g) => g.items.map((i) => i.key)), ['c']);
});
