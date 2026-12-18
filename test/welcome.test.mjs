import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gap, backGames, sinceLeft, stopped, onBreak } from '../src/welcome.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const games = require('../electron/games/index.cjs');
const DAY = 86_400_000;
const H = 3_600_000;
const NOW = new Date(2026, 11, 18, 20, 0).getTime();
const day = (n, hour = 19) => new Date(2026, 11, 18 - n, hour, 0).getTime();
const sess = (game, daysAgo, len = H) => ({ game, start: day(daysAgo), end: day(daysAgo) + len });
const A = { id: 'a', name: 'Alpha', short: 'Alpha', patches: { open: '09:00 UTC+0', known: [['1.0', '2026-10-01'], ['2.0', '2026-11-20'], ['3.0', '2026-12-30']] } };
const B = { id: 'b', name: 'Beta' };
const st = (sessions, extra = {}) => ({ games: [A, B], sessions, playing: [], ...extra });

test('gap: 13 days is a gap of 13, 14 days is a gap of 14', () => {
  const g13 = gap([sess('a', 14), sess('a', 0)], 'a', [], NOW);
  const g14 = gap([{ game: 'a', start: day(15), end: day(14) }, sess('a', 0)], 'a', [], NOW);
  assert.equal(g13.days, 13);
  assert.equal(g14.days, 14);
  assert.equal(g14.from, day(14));
  assert.equal(g14.to, day(0));
  assert.equal(g14.last.end, day(14));
});

test('gap: a return older than 3 days is null', () => {
  assert.equal(gap([sess('a', 40), sess('a', 4)], 'a', [], NOW), null);
  assert.notEqual(gap([sess('a', 40), sess('a', 2)], 'a', [], NOW), null);
});

test('gap: playing without a session yet uses now', () => {
  const g = gap([sess('a', 30)], 'a', ['a'], NOW);
  assert.equal(g.to, NOW);
  assert.equal(g.days, 30);
  assert.equal(gap([sess('a', 30)], 'a', ['b'], NOW), null);
});

test('gap: one session only or none is null', () => {
  assert.equal(gap([sess('a', 0)], 'a', [], NOW), null);
  assert.equal(gap([sess('a', 0)], 'a', ['a'], NOW), null);
  assert.equal(gap([], 'a', ['a'], NOW), null);
  assert.equal(gap(undefined, 'a', [], NOW), null);
  assert.equal(gap([sess('b', 30), sess('a', 0)], 'a', [], NOW), null);
});

test('gap: bad rows are ignored', () => {
  assert.equal(gap([null, { game: 'a', start: 'x', end: 5 }, sess('a', 0)], 'a', [], NOW), null);
});

test('backGames: a game back after 20 days is listed', () => {
  const r = backGames(st([sess('a', 22), sess('a', 1)]), NOW);
  assert.equal(r.length, 1);
  assert.equal(r[0].game.id, 'a');
  assert.equal(r[0].days, 20);
});

test('backGames: caught up after the return hides it, before the return does not', () => {
  const s = [sess('a', 22), sess('a', 1)];
  assert.equal(backGames(st(s, { welcome: { a: day(1) + H } }), NOW).length, 0);
  assert.equal(backGames(st(s, { welcome: { a: day(1) } }), NOW).length, 0);
  assert.equal(backGames(st(s, { welcome: { a: day(1) - 1 } }), NOW).length, 1);
  assert.equal(backGames(st(s, { welcome: { a: day(25) } }), NOW).length, 1);
});

test('backGames: two games sorted by newest return, unknown game ignored', () => {
  const r = backGames(st([sess('a', 30), sess('a', 2), sess('b', 30), sess('b', 0), sess('zzz', 40), sess('zzz', 0)]), NOW);
  assert.deepEqual(r.map((x) => x.game.id), ['b', 'a']);
});

test('backGames: below 14 days gives nothing; playing counts as a return', () => {
  assert.equal(backGames(st([sess('a', 14), sess('a', 0)]), NOW).length, 0);
  assert.equal(backGames(st([sess('a', 30)], { playing: ['a'] }), NOW).length, 1);
  assert.equal(backGames({}, NOW).length, 0);
});

test('sinceLeft: a released version in the window is listed with its date', () => {
  const from = day(30);
  const r = sinceLeft(st([]), A, from, NOW);
  assert.deepEqual(r.rows.map((x) => x.title), ['Alpha 2.0 released']);
  assert.ok(r.rows[0].at > from && r.rows[0].at <= NOW);
  assert.equal(r.more, 0);
});

test('sinceLeft: an expected version is left out', () => {
  const g = { ...A, patches: { ...A.patches, cycle: 42 } };
  const r = sinceLeft(st([]), g, day(30), NOW + 60 * DAY);
  assert.equal(r.rows.some((x) => /undefined|null/.test(x.title)), false);
  assert.deepEqual(r.rows.map((x) => x.title), ['Alpha 3.0 released', 'Alpha 2.0 released']);
});

test('sinceLeft: a banner exactly at from is left out and at to is included', () => {
  const state = st([], { banners: { a: [{ name: 'Ben', start: 1000, end: 5000 }] } });
  const rows = (from, to) => sinceLeft(state, { id: 'a', name: 'Alpha' }, from, to).rows.map((r) => r.title);
  assert.deepEqual(rows(1000, 4000), []);
  assert.deepEqual(rows(999, 4000), ['Ben banner started']);
  assert.deepEqual(rows(1000, 5000), ['Ben banner ended']);
  assert.deepEqual(rows(1000, 4999), []);
});

const weekly = { id: 'w', name: 'Weekly', checklist: { reset: { hour: 4, utcOffset: 0 }, daily: [], weekly: [{ id: 'x', label: 'X' }] } };

test('sinceLeft: weekly resets row for 0, 1 and 3 resets', () => {
  const three = sinceLeft({}, weekly, NOW - 21 * DAY, NOW).rows.filter((r) => /weekly reset/.test(r.title));
  const none = sinceLeft({}, weekly, NOW - 1 * H, NOW).rows.filter((r) => /weekly reset/.test(r.title));
  assert.equal(none.length, 0);
  assert.match(three[0].title, /^[23] weekly resets passed$/);
  assert.equal(sinceLeft({}, B, NOW - 21 * DAY, NOW).rows.length, 0);
});

test('sinceLeft: one reset reads as singular and exactly 1', () => {
  // choose a window of 2 days that contains exactly one weekly reset
  for (let d = 0; d < 7; d++) {
    const r = sinceLeft({}, weekly, NOW - d * DAY - 2 * DAY, NOW - d * DAY).rows.find((x) => /weekly reset/.test(x.title));
    if (r) { assert.equal(r.title, '1 weekly reset passed'); return; }
  }
  assert.fail('no window found');
});

test('sinceLeft: caps at 4 rows with a more count, newest first', () => {
  const list = Array.from({ length: 6 }, (_, i) => ({ name: `E${i}`, start: 1000 + i * 10 }));
  const r = sinceLeft(st([], { banners: { a: list } }), { id: 'a', name: 'Alpha' }, 0, 5000);
  assert.equal(r.rows.length, 4);
  assert.equal(r.more, 2);
  assert.equal(r.rows[0].title, 'E5 banner started');
  assert.ok(r.rows[0].at > r.rows[3].at);
});

test('sinceLeft: nothing found is an empty list', () => {
  assert.deepEqual(sinceLeft(st([]), B, 0, NOW), { rows: [], more: 0 });
});

test('stopped: the note from before the break is found, a newer one is ignored', () => {
  const s1 = sess('a', 30), s2 = sess('a', 22), s3 = sess('a', 0);
  const journal = { [`a:${s1.start}`]: { tags: [], note: 'old' }, [`a:${s2.start}`]: { tags: [], note: 'before break' }, [`a:${s3.start}`]: { tags: [], note: 'after break' } };
  const state = st([s1, s2, s3], { journal });
  const r = stopped(state, A, s2);
  assert.equal(r.note, 'before break');
  assert.equal(r.date, s2.start);
  assert.equal(r.ms, H);
});

test('stopped: no note is null; a demo session never has a note', () => {
  const s = sess('a', 22);
  assert.equal(stopped(st([s]), A, s).note, null);
  const d = { ...s, demo: true };
  assert.equal(stopped(st([d], { journal: { [`a:${s.start}`]: { tags: [], note: 'x' } } }), A, d).note, null);
});

test('stopped: the version note is the one for the version that was current then', () => {
  const s = sess('a', 22); // 26 Nov: 2.0 is out, 3.0 is not
  const state = st([s], { versionNotes: { a: { '2.0': 'Finished the story', '3.0': 'later' } } });
  assert.deepEqual(stopped(state, A, s).versionNote, { version: '2.0', text: 'Finished the story' });
  assert.equal(stopped(st([s]), A, s).versionNote, null);
});

test('onBreak: the 14 day edge', () => {
  const end = (n) => ({ game: 'a', start: NOW - n * DAY - H, end: NOW - n * DAY });
  assert.deepEqual(onBreak(st([end(14)]), NOW).map((x) => x.days), [14]);
  assert.deepEqual(onBreak(st([end(13)]), NOW), []);
});

test('onBreak: a back game and a game without sessions are not listed, longest first', () => {
  const r = onBreak(st([sess('a', 30), sess('a', 0), sess('b', 20)]), NOW);
  assert.deepEqual(r.map((x) => x.game.id), ['b']);
  assert.deepEqual(onBreak(st([]), NOW), []);
  assert.deepEqual(onBreak(st([sess('b', 20)], { playing: ['b'] }), NOW), []);
});

test('demo data: Petit Planet is back with a Since you left row', () => {
  const now = Date.now();
  const sessions = demo().filter((s) => s.game === 'petit-planet');
  assert.equal(sessions.length, 6);
  assert.ok(sessions.every((s) => s.demo));
  const state = { games, sessions, playing: [] };
  const back = backGames(state, now);
  assert.equal(back.length, 1);
  assert.equal(back[0].game.id, 'petit-planet');
  assert.ok(sinceLeft(state, back[0].game, back[0].from, back[0].to).rows.length >= 1);
});
