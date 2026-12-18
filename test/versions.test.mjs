import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionsFrom, splitByVersion, versionTable, rhythm, firstWeekShare } from '../src/versions.js';
import { features } from '../src/games/registry.js';

const L = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const H = 3_600_000;
const game = { id: 'g', patches: { cycle: 42, known: [['1.0', '2026-01-01'], ['1.1', '2026-02-12']] } };

test('versionsFrom: known versions, derived unnamed ones from the cycle, future ones left out', () => {
  const v = versionsFrom(game, L(2026, 3, 30, 12));
  assert.deepEqual(v.map((x) => x.name), ['1.0', '1.1', null]);
  assert.equal(v[1].end, v[2].start);
  assert.equal(v[2].start, L(2026, 3, 26));
  assert.ok(v[2].now && !v[1].now);
  assert.equal(v[0].days, 42);
  assert.equal(v[2].days, 42);
  // Før andre versjon har startet finnes bare den første.
  assert.equal(versionsFrom(game, L(2026, 1, 10)).length, 1);
  assert.equal(versionsFrom(game, L(2026, 1, 10))[0].now, true);
});

test('versionsFrom: no cycle gives an open last version; no patches or bad now gives empty', () => {
  const g = { id: 'g', patches: { known: [['1.0', '2026-01-01']] } };
  const v = versionsFrom(g, L(2026, 1, 3, 9));
  assert.equal(v[0].end, null);
  assert.equal(v[0].days, 3);
  assert.deepEqual(versionsFrom({ id: 'x' }, Date.now()), []);
  assert.deepEqual(versionsFrom(null, Date.now()), []);
  assert.deepEqual(versionsFrom(game, NaN), []);
});

test('splitByVersion: a session over the boundary is split at local midnight', () => {
  const v = versionsFrom(game, L(2026, 2, 20));
  const rows = splitByVersion([{ start: L(2026, 2, 11, 23), end: L(2026, 2, 12, 2) }], v);
  assert.equal(rows[0].ms, H);
  assert.equal(rows[1].ms, 2 * H);
  assert.equal(rows[0].sessions, 1);
  assert.equal(rows[1].sessions, 1);
  assert.equal(rows[0].byDay.get(41), H);
  assert.equal(rows[1].byDay.get(0), 2 * H);
});

test('splitByVersion: empty, bad sessions and sessions outside all versions', () => {
  const v = versionsFrom(game, L(2026, 2, 20));
  assert.equal(splitByVersion([], v).reduce((n, r) => n + r.ms, 0), 0);
  assert.equal(splitByVersion(null, v)[0].ms, 0);
  const bad = [{ start: 5, end: 5 }, null, { start: L(2025, 12, 1), end: L(2025, 12, 1, 3) }];
  assert.equal(splitByVersion(bad, v).reduce((n, r) => n + r.ms, 0), 0);
  assert.deepEqual(splitByVersion([{ start: 1, end: 9 }], []), []);
});

test('splitByVersion: a session over midnight counts on two version days', () => {
  const v = versionsFrom(game, L(2026, 1, 20));
  const r = splitByVersion([{ start: L(2026, 1, 2, 23), end: L(2026, 1, 3, 1) }], v)[0];
  assert.equal(r.byDay.get(1), H);
  assert.equal(r.byDay.get(2), H);
  assert.equal(r.sessions, 1);
});

test('day index follows calendar days across DST changes', () => {
  // Gjelder uansett tidssone maskinen kjører i: indeksen telles i kalenderdager.
  const g = { id: 'g', patches: { cycle: 42, known: [['1.0', '2026-03-01']] } };
  const v = versionsFrom(g, L(2026, 4, 20));
  const r = splitByVersion([
    { start: L(2026, 3, 30, 0, 30), end: L(2026, 3, 30, 1, 30) },
    { start: L(2026, 4, 12, 0, 30), end: L(2026, 4, 12, 1, 30) },
    { start: L(2026, 4, 11, 22), end: L(2026, 4, 12, 1) },
  ], v)[0];
  assert.equal(r.byDay.get(29), H);
  assert.equal(r.byDay.get(42), undefined);
  assert.equal(r.days, 42);
  // 1. mars + 42 dager = 12. april (lokal midnatt), også over sommertidsskiftet.
  assert.equal(v[1].start, L(2026, 4, 12));
  assert.equal(r.byDay.get(41), 2 * H);
  assert.equal(splitByVersion([{ start: L(2026, 4, 12, 0, 30), end: L(2026, 4, 12, 1, 30) }], v)[1].byDay.get(0), H);
});

test('versionTable: days played, average session and share', () => {
  const v = versionsFrom(game, L(2026, 2, 20));
  const t = versionTable([
    { start: L(2026, 1, 5, 10), end: L(2026, 1, 5, 12) },
    { start: L(2026, 1, 5, 20), end: L(2026, 1, 5, 21) },
    { start: L(2026, 2, 13, 10), end: L(2026, 2, 13, 11) },
  ], v);
  assert.equal(t[0].played, 1);
  assert.equal(t[0].avg, 1.5 * H);
  assert.equal(t[0].share, 0.75);
  assert.equal(t[1].share, 0.25);
  assert.equal(versionTable([], v)[0].share, 0);
  assert.equal(versionTable([], v)[0].avg, 0);
});

test('rhythm: average of past versions vs current so far', () => {
  const v = versionsFrom(game, L(2026, 2, 14, 12)); // dag 3 av 1.1
  const s = [
    { start: L(2026, 1, 1, 10), end: L(2026, 1, 1, 12) }, // 1.0 dag 0
    { start: L(2026, 2, 12, 10), end: L(2026, 2, 12, 13) }, // 1.1 dag 0
  ];
  const r = rhythm(s, v);
  assert.equal(r.past, 1);
  assert.equal(r.avg[0], 2 * H);
  assert.equal(r.avg[1], 0);
  assert.equal(r.current[0], 3 * H);
  assert.equal(r.current[2], 0);
  assert.equal(r.current[3], null);
  assert.equal(r.avg.length, 42);
  assert.equal(firstWeekShare(r), 1);
});

test('rhythm: versions before the first session are not averaged; empty input is safe', () => {
  const v = versionsFrom(game, L(2026, 2, 14));
  // Første økt midt i 1.0: 1.0 startet før den og teller ikke.
  const r = rhythm([{ start: L(2026, 1, 20, 10), end: L(2026, 1, 20, 11) }], v);
  assert.equal(r.past, 0);
  assert.ok(r.avg.every((x) => x === 0));
  const e = rhythm([], v);
  assert.equal(e.past, 0);
  assert.equal(firstWeekShare(e), 0);
  const none = rhythm([], []);
  assert.ok(none.current.every((x) => x === null));
});

test('game without a cycle: rhythm still works with an open version', () => {
  const g = { id: 'g', patches: { known: [['1.0', '2026-01-01']] } };
  const v = versionsFrom(g, L(2026, 1, 4, 12));
  const r = rhythm([{ start: L(2026, 1, 2, 10), end: L(2026, 1, 2, 11) }], v);
  assert.equal(r.current[1], H);
  assert.equal(r.current[3], 0);
  assert.equal(r.current[4], null);
});

test('registry: versions needs patch dates but no game module', () => {
  assert.deepEqual(features({ id: 'hsr', features: ['versions'], patches: { known: [['1', '2026-01-01']] } }, {}), ['versions']);
  assert.deepEqual(features({ id: 'x', features: ['versions'] }, {}), []);
  assert.deepEqual(features({ id: 'x', features: ['versions'], patches: { known: [] } }, {}), []);
});
