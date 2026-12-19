// Home "Today": statuslinje per spill (src/home.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusLines, nextPatch } from '../src/home.js';

const now = new Date(2026, 11, 18, 12, 0).getTime();
const resin = { name: 'Resin', max: 200, minutes: 8 };
const full = { id: 'g', name: 'Game G', short: 'G', stamina: resin,
  patches: { cycle: 42, known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] },
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'W' }] } };
const bare = { id: 'b', name: 'Bare', short: 'B' };

test('no games gives no lines, also for bad state', () => {
  assert.deepEqual(statusLines({ games: [] }, now), []);
  assert.deepEqual(statusLines({}, now), []);
  assert.deepEqual(statusLines(null, now), []);
});

test('game without any data is empty', () => {
  const [l] = statusLines({ games: [bare] }, now);
  assert.equal(l.empty, true);
  assert.deepEqual(l.parts, []);
});

test('mixed: stamina, checklist and next patch for one game, empty for another', () => {
  const state = { games: [full, bare], stamina: { g: { value: 100, at: now } }, checklist: {} };
  const [a, b] = statusLines(state, now);
  const text = a.parts.map((p) => p.text);
  assert.equal(text[0], 'Resin 100/200');
  assert.match(text[1], /^Full /); // fast klokkeslett eller dag, ikke nedtelling
  assert.ok(text.includes('Checklist 0/3 done'));
  assert.ok(text.some((t) => t.startsWith('7.4 ')));
  assert.equal(b.empty, true);
});

test('overflowing stamina keeps the fixed "since" text', () => {
  const state = { games: [full], stamina: { g: { value: 200, at: now - 3_600_000 } } };
  const [l] = statusLines(state, now);
  assert.match(l.parts[1].text, /^Overflowing since/);
});

test('checklist item done is counted', () => {
  const state = { games: [full], checklist: { checks: { g: { a: now } } } };
  const text = statusLines(state, now)[0].parts.map((p) => p.text);
  assert.ok(text.some((t) => /^Checklist \d\/3 done$/.test(t)));
});

test('nextPatch skips past versions and marks expected dates', () => {
  assert.equal(nextPatch(full, now).version, '7.4');
  const after = new Date(2027, 0, 5).getTime();
  const p = nextPatch(full, after);
  assert.equal(p.expected, true);
  assert.equal(nextPatch(bare, now), null);
  assert.equal(nextPatch({ id: 'x', patches: { known: [['1.0', '2020-01-01']] } }, now), null);
});

test('a patch on today still counts as next', () => {
  assert.equal(nextPatch(full, new Date(2026, 11, 30, 23, 0).getTime()).version, '7.4');
});

test('status line formats a large stamina value with the thousands separator', () => {
  const rs = { name: 'Power', max: 300, minutes: 6, reserve: { name: 'R', max: null, minutes: null } };
  const g = { ...full, stamina: rs };
  const state = { games: [g], stamina: { g: { value: 9999, at: now } } };
  const t = statusLines(state, now)[0].parts[0].text;
  assert.equal(t, 'Power 9,999/300');
});
