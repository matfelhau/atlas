import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { activeEvents, usedToday, matchGroup, badgeFor, doubleSavings, adjustCosts, planDrops } from '../src/doubleDrops.js';
import { groupBySource } from '../src/sharedFarming.js';
import { stepCost } from '../src/upgrades.js';
import demo from '../electron/demo.cjs';

const config = { id: 'book', name: 'Books', start: '2026-12-20', end: '2026-12-22', at: '04:00 UTC+1', source: 'domain', dailyCap: 3 };
const game = { id: 'x', checklist: { reset: { hour: 4, utcOffset: 1 } }, doubleDrops: [config] };
const start = Date.UTC(2026, 11, 20, 3);
const end = Date.UTC(2026, 11, 22, 3);
const details = { characters: { a: { costs: { talent: { lvl2: [[104301, 66]] } } } }, materials: { 104301: { name: 'Teachings of Freedom', days: ['Monday'] } } };
const item = { id: 'a', char: 'a', kind: 'talent', slot: 0, from: 1, to: 2 };
const level = { id: 'b', char: 'b', kind: 'level', from: 70, to: 90 };
const [group] = groupBySource([item], details, start);
const stored = { x: { book: { day: '2026-12-20', used: 1 } } };

test('active interval is half open and usage resets at the game clock', () => {
  for (const [t, n] of [[start - 1, 0], [start, 1], [end - 60000, 1], [end, 0]]) assert.equal(activeEvents(game, t).length, n);
  assert.deepEqual(activeEvents({}, start), []);
  assert.deepEqual(activeEvents({ ...game, checklist: {} }, start), []);
  assert.equal(usedToday(stored, game, 'book', end - 86400000 - 60000), 1);
  assert.equal(usedToday(stored, game, 'book', end - 86400000), null);
  assert.equal(usedToday({}, game, 'book', start), null);
});

test('only matching open groups qualify, earliest end wins', () => {
  const [event] = activeEvents(game, start);
  const earlier = { ...event, sourceIds: ['books-freedom'], endAt: end - 1 };
  assert.equal(matchGroup([event, earlier], group), earlier);
  for (const bad of [{ source: 'leyline' }, { sourceIds: ['books-light'] }]) assert.equal(matchGroup([{ ...event, ...bad }], group), null);
  for (const bad of [{ items: [] }, { openToday: false }]) assert.equal(matchGroup([event], { ...group, ...bad }), null);
  assert.match(badgeFor(event, null).ruleText, /Tue 03:59\. Up to 3 a day\./);
  assert.match(badgeFor(event, 1).ruleText, /2 of 3 left today/);
  assert.equal(badgeFor(event, 3).show, false);
  assert.equal(badgeFor({ ...event, dailyCap: null }, null).left, null);
});

test('queue order, later resets, unknown costs, exhausted cap and source-specific estimates', () => {
  const [event] = activeEvents(game, start);
  const q = [{ ...item, char: 'missing' }, item, level, item];
  assert.deepEqual(doubleSavings(q, details, event, null, start).saved, [0, 0, 0, 0]);
  assert.equal(doubleSavings(q, details, event, null, start).known, false);
  assert.deepEqual(doubleSavings(q, details, event, 0, start).saved, [0, 100, 0, 20]);
  assert.deepEqual(doubleSavings(q, details, event, 3, start).saved, [0, 0, 0, 0]);
  assert.deepEqual(doubleSavings(q, details, { ...event, source: 'leyline' }, 1, start).saved, [0, 0, 100, 0]);
  const costs = [{ resin: 10 }, { unknown: true, resin: null }];
  assert.deepEqual(adjustCosts(costs, [20, 10]), [{ resin: 0 }, costs[1]]);
  assert.equal(costs[0].resin, 10);
});

test('overlapping events never discount the same group twice', () => {
  const other = { ...config, id: 'later', end: '2026-12-23' };
  const g = { ...game, doubleDrops: [other, config] };
  const costs = [stepCost(item, details)];
  const adjusted = planDrops([item], details, costs, g, { x: { ...stored.x, later: stored.x.book } }, start);
  assert.equal(adjusted.costs[0].resin, costs[0].resin - 100);
  assert.equal(adjusted.notes.length, 1);
});

test('sample plan has exactly one matching book group on every server weekday', () => {
  const data = createRequire(import.meta.url)('../src/data/genshin-details.json');
  for (let i = 0; i < 7; i++) {
    const now = start + i * 86400000;
    const events = activeEvents({ ...game, doubleDrops: [demo.doubleDrops(now)] }, now);
    assert.equal(groupBySource(demo.PLAN, data, now).filter(g => matchGroup(events, g)).length, 1);
  }
});

test('a stale in-memory notice is ignored immediately after the first personal plan edit', () => {
  const personal = { ...game, id: 'genshin', doubleDrops: [] };
  const costs = [stepCost(item, details)];
  const stale = { ...demo.doubleDrops(start), sourceIds: ['books-freedom'] };
  assert.deepEqual(planDrops([item], details, costs, personal, {}, start, stale).notes, []);
  assert.equal(planDrops([{ ...item, id: 'demo-1' }], details, costs, personal, {}, start, stale).notes.length, 1);
});

test('a partial final day counts the last reset but never one at the exclusive end', () => {
  const [event] = activeEvents(game, start);
  assert.equal(doubleSavings([item], details, event, 0, start).k, 6);
  assert.equal(doubleSavings([item], details, { ...event, endAt: end + 1 }, 0, start).k, 9);
});
