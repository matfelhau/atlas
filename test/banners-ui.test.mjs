import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, localId, nameFromId, left, withPhases, split, expectedNext } from '../src/banners.js';
import { gameEvents } from '../src/time.js';

const chars = JSON.parse(readFileSync(new URL('../src/data/genshin-characters.json', import.meta.url)));
const snapshot = JSON.parse(readFileSync(new URL('../electron/banners-snapshot.json', import.meta.url)));
const games = (await import('../electron/games.cjs')).default;
const genshin = games.find((g) => g.id === 'genshin');

test('every character in the bundled banners has a local portrait', () => {
  const ids = new Set(chars.map((c) => c.id));
  for (const b of snapshot.genshin) for (const id of [...b.featured, ...b.featuredRare]) assert.ok(ids.has(localId(id)), id);
});

test('localId and nameFromId handle multi-word ids', () => {
  assert.equal(localId('raiden_shogun'), 'raiden-shogun');
  assert.equal(nameFromId('lan_yan'), 'Lan Yan');
  assert.equal(nameFromId('danica'), 'Danica');
});

test('left counts whole days and never ticks below a day', () => {
  const now = Date.UTC(2026, 11, 17);
  assert.equal(left(now + 19.7 * DAY, now), '19 days left');
  assert.equal(left(now + 1.2 * DAY, now), '1 day left');
  assert.equal(left(now + 3_600_000, now), 'Ends today');
});

test('withPhases numbers banners within a version', () => {
  const p = withPhases([{ version: '7.2' }, { version: '7.2' }, { version: '7.3' }, {}]);
  assert.deepEqual(p.map((b) => b.phase), [1, 2, 1, null]);
});

test('split puts the 7.3 phase 1 banner up on 17 Dec and the next phase in the calendar', () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const { current, next } = split(withPhases(snapshot.genshin), now);
  assert.equal(current.length, 1);
  assert.equal(current[0].version, '7.3');
  assert.equal(current[0].phase, 1);
  assert.deepEqual(next, []);
  const e = expectedNext(gameEvents(genshin, now + 120 * DAY), current, next, now);
  assert.equal(e.kind, 'phase2');
  // Fase 2 starter 5. jan 18:00 servertid (UTC+1), rett etter at fase 1 slutter.
  assert.equal(e.at, Date.UTC(2027, 0, 5, 17));
  assert.ok(e.at > current[0].end);
});

test('expectedNext is skipped when the next banner is already known', () => {
  assert.equal(expectedNext([{ day: 1 }], [], [{ start: 5 }], 0), null);
  assert.equal(expectedNext([], [], [], 0), null);
});
