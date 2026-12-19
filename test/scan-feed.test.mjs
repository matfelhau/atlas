import { test } from 'node:test';
import { SCAN } from '../src/games/genshin-scan.js';
import assert from 'node:assert/strict';
import { feed, staleChars, staleText, rowText, changedText, screenName, STATUS } from '../src/scanFeed.js';

const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const h = (days, hour, min = 0) => new Date(2026, 11, 18 - days, hour, min).getTime();
const e = (at, status, over = {}) => ({ at, game: 'genshin', char: 'mualani', screen: 'attributes', status, changed: status === 'saved' ? 1 : 0, fields: [], ms: 5, size: null, error: '', ...over });
const rows = (g) => g.flatMap((x) => x.rows);

test('groups by local day and crosses midnight, newest first', () => {
  const log = { entries: [e(h(0, 9), 'saved'), e(h(1, 23, 59), 'saved'), e(h(1, 0, 1), 'failed'), e(h(3, 10), 'saved')] };
  const g = feed(log, { now: NOW });
  assert.deepEqual(g.map((x) => [x.label, x.rows.length]), [['Today', 1], ['Yesterday', 2], [new Date(h(3, 10)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), 1]]);
  assert.deepEqual(g[1].rows.map((r) => r.status), ['saved', 'failed']);
});

test('empty and junk logs give no groups', () => {
  for (const l of [undefined, null, {}, { entries: [] }, { entries: [{ at: 'x' }] }]) assert.deepEqual(feed(l, { now: NOW }), []);
});

test('filters: Changed includes corrected, Unsure, Failed', () => {
  const log = { entries: [e(h(0, 9), 'saved'), e(h(0, 8), 'unchanged'), e(h(0, 7), 'unsure'), e(h(0, 6), 'failed'), e(h(0, 5), 'corrected', { changed: 1 })] };
  assert.deepEqual(rows(feed(log, { filter: 'changed', now: NOW })).map((r) => r.status), ['saved', 'corrected']);
  assert.deepEqual(rows(feed(log, { filter: 'unsure', now: NOW })).map((r) => r.status), ['unsure']);
  assert.deepEqual(rows(feed(log, { filter: 'failed', now: NOW })).map((r) => r.status), ['failed']);
  assert.equal(rows(feed(log, { filter: 'all', now: NOW })).length, 5);
  assert.equal(rows(feed(log, { filter: 'nope', now: NOW })).length, 5, 'unknown filter shows everything');
});

test('unchanged reads of one character and screen in one hour are one row', () => {
  const log = { entries: [e(h(0, 10, 50), 'unchanged'), e(h(0, 10, 30), 'unchanged'), e(h(0, 10, 5), 'unchanged'), e(h(0, 9, 55), 'unchanged'),
    e(h(0, 10, 20), 'unchanged', { screen: 'weapon' }), e(h(0, 10, 10), 'unchanged', { char: 'furina' })] };
  const r = rows(feed(log, { now: NOW }));
  assert.equal(r.length, 4);
  const main = r.find((x) => x.char === 'mualani' && x.screen === 'attributes' && x.at === h(0, 10, 50));
  assert.equal(main.count, 3);
  assert.equal(rowText(main), 'Read 3 times, no change');
  assert.equal(r.find((x) => x.at === h(0, 9, 55)).count, 1);
  assert.equal(rowText(r.find((x) => x.screen === 'weapon')), '');
});

test('a failed or saved read in between breaks the run of unchanged reads', () => {
  const log = { entries: [e(h(0, 10, 50), 'unchanged'), e(h(0, 10, 30), 'failed'), e(h(0, 10, 20), 'unchanged'), e(h(0, 10, 10), 'unchanged')] };
  const r = rows(feed(log, { now: NOW }));
  assert.deepEqual(r.map((x) => [x.status, x.count]), [['unchanged', 1], ['failed', 1], ['unchanged', 2]]);
  assert.deepEqual(r.map((x) => x.at), [h(0, 10, 50), h(0, 10, 30), h(0, 10, 20)]);
  // Et annet skjermbilde eller en annen karakter imellom bryter ikke rekken.
  const other = { entries: [e(h(0, 10, 50), 'unchanged'), e(h(0, 10, 30), 'failed', { char: 'furina' }), e(h(0, 10, 20), 'unchanged')] };
  assert.equal(rows(feed(other, { now: NOW })).find((x) => x.status === 'unchanged').count, 2);
});

test('saved reads are never collapsed', () => {
  const log = { entries: [e(h(0, 10, 5), 'saved'), e(h(0, 10, 4), 'saved')] };
  assert.equal(rows(feed(log, { now: NOW })).length, 2);
});

test('value text is singular for one value and hidden for zero', () => {
  assert.equal(changedText(1), '1 value changed');
  assert.equal(changedText(3), '3 values changed');
  assert.equal(rowText({ count: 1, changed: 1 }), '1 value changed');
  assert.equal(rowText({ count: 1, changed: 0 }), '');
});

test('status chips use the shared variants', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, [v.label, v.chip]])), {
    saved: ['Saved', 'chip up'], unchanged: ['No change', 'chip'], unsure: ['Check', 'chip down'], failed: ['Failed', 'chip down'], corrected: ['Corrected', 'chip strong'],
  });
  assert.equal(screenName('weapon', SCAN), 'Weapon');
  assert.equal(screenName(null, SCAN), 'Unknown screen');
  assert.equal(screenName('piece', SCAN), 'Unknown screen', 'a reader without a label');
  assert.equal(screenName('weapon'), 'Unknown screen');
});

const DAY = 86_400_000;
const details = { characters: { mualani: { enka: 1 }, furina: { enka: 2 }, yelan: { enka: 3 }, nomap: {}, kazuha: { enka: 5 } } };

test('staleChars: boundary at exactly 14 days, 15 days stale, 13 fresh', () => {
  const builds = { 1: { scanned: NOW - 15 * DAY }, 2: { scanned: NOW - 13 * DAY }, 3: { scanned: NOW - 14 * DAY } };
  const s = staleChars(['mualani', 'furina', 'yelan'], builds, details, NOW);
  assert.deepEqual(s.map((x) => x.id), ['mualani']);
  assert.equal(s[0].last, NOW - 15 * DAY);
});

test('staleChars: oldest first, never read last, hand-entered counts as never read', () => {
  const builds = { 1: { scanned: NOW - 20 * DAY }, 2: { scanned: NOW - 40 * DAY }, 3: { scanned: null } };
  const s = staleChars(['yelan', 'mualani', 'kazuha', 'furina'], builds, details, NOW, 14, (id) => id.toUpperCase());
  assert.deepEqual(s.map((x) => [x.id, x.name]), [['furina', 'FURINA'], ['mualani', 'MUALANI'], ['yelan', 'YELAN'], ['kazuha', 'KAZUHA']]);
  assert.equal(s[2].last, null);
});

test('staleChars ignores unowned characters and skips ones without an enka mapping', () => {
  assert.deepEqual(staleChars(['nomap', 'unknown-id'], {}, details, NOW), []);
  assert.deepEqual(staleChars([], {}, details, NOW), []);
  assert.deepEqual(staleChars(undefined, undefined, undefined, NOW), []);
  assert.deepEqual(staleChars(['mualani'], { 1: { scanned: NOW } }, details, NOW), []);
});

test('staleText', () => {
  assert.equal(staleText({ last: null }), 'Never read');
  assert.equal(staleText({ last: new Date(2026, 10, 3, 12).getTime() }), 'Last read 3 Nov');
});
