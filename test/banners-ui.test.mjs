import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, localId, nameFromId, left, withPhases, split, expectedNext } from '../src/banners.js';
import { gameEvents } from '../src/time.js';

const chars = JSON.parse(readFileSync(new URL('../src/data/genshin-characters.json', import.meta.url)));
const snapshot = JSON.parse(readFileSync(new URL('../electron/banners-snapshot.json', import.meta.url)));
const games = (await import('../electron/games/index.cjs')).default;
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

test('wishStatus: on banner now, next banner, last banner or never', async () => {
  const { wishStatus } = await import('../src/banners.js');
  const now = Date.UTC(2026, 11, 17);
  const b = (start, end, featured, featuredRare = [], version = '7.3') => ({ start, end, featured, featuredRare, version });
  const list = [
    b(now - 30 * DAY, now - 10 * DAY, ['furina'], [], '7.2'),
    b(now - DAY, now + 18 * DAY, ['danica'], ['alyosha']),
    b(now + 19 * DAY, now + 40 * DAY, ['nahida']),
  ];
  assert.deepEqual(wishStatus('danica', list, {}, now), { kind: 'now', end: now + 18 * DAY, version: '7.3' });
  assert.equal(wishStatus('alyosha', list, {}, now).kind, 'now'); // 4-stjerners teller også
  assert.deepEqual(wishStatus('nahida', list, {}, now), { kind: 'next', start: now + 19 * DAY, version: '7.3' });
  assert.deepEqual(wishStatus('furina', list, {}, now), { kind: 'past', end: now - 10 * DAY, version: '7.2' });
  // Eldre enn listen: fra "last"; den nyeste vinner.
  assert.deepEqual(wishStatus('zhongli', list, { zhongli: { end: now - 400 * DAY, version: '5.0' } }, now), { kind: 'past', end: now - 400 * DAY, version: '5.0' });
  assert.equal(wishStatus('furina', list, { furina: { end: now - 400 * DAY, version: '5.0' } }, now).version, '7.2');
  assert.deepEqual(wishStatus('nobody', list, {}, now), { kind: 'unknown' });
  assert.deepEqual(wishStatus('nobody', null, null, now), { kind: 'unknown' });
});

test('wishEvents: next banner and banner ending for wished characters', async () => {
  const { wishEvents } = await import('../src/banners.js');
  const now = Date.UTC(2026, 11, 17);
  const list = [
    { start: now - DAY, end: now + 18 * DAY, featured: ['hu_tao'], featuredRare: [] },
    { start: now + 19 * DAY, end: now + 40 * DAY, featured: ['nahida'], featuredRare: [] },
  ];
  const ev = wishEvents(['nahida', 'hu-tao', 'furina'], list, now, { 'hu-tao': 'Hu Tao', nahida: 'Nahida' });
  assert.deepEqual(ev.map((e) => [e.kind, e.title, e.at]), [
    ['wish-end', 'Hu Tao banner ends', now + 18 * DAY],
    ['wish', 'Nahida on the next banner', now + 19 * DAY],
  ]);
  // Flere figurer på samme banner blir én hendelse.
  list[0].featuredRare = ['bennett', 'xiangling'];
  const names = { 'hu-tao': 'Hu Tao', bennett: 'Bennett', xiangling: 'Xiangling' };
  assert.deepEqual(wishEvents(['hu-tao', 'bennett'], list, now, names).map((e) => e.title), ['Hu Tao & Bennett banner ends']);
  assert.deepEqual(wishEvents(['hu-tao', 'bennett', 'xiangling'], list, now, names).map((e) => e.title), ['Hu Tao +2 banner ends']);
  assert.deepEqual(wishEvents(undefined, list, now), []);
  assert.deepEqual(wishEvents(['nahida'], undefined, now), []);
});

test('wishMatches: word starts first, skips wished, caps the list', async () => {
  const { wishMatches } = await import('../src/banners.js');
  const cs = [{ id: 'raiden-shogun', name: 'Raiden Shogun' }, { id: 'kirara', name: 'Kirara' }, { id: 'razor', name: 'Razor' }, { id: 'nahida', name: 'Nahida' }];
  assert.deepEqual(wishMatches('ra', cs).map((c) => c.id), ['raiden-shogun', 'razor', 'kirara']);
  assert.deepEqual(wishMatches('ra', cs, ['razor']).map((c) => c.id), ['raiden-shogun', 'kirara']);
  assert.deepEqual(wishMatches('ra', cs, [], 1).map((c) => c.id), ['raiden-shogun']);
  assert.deepEqual(wishMatches('  ', cs), []);
  assert.deepEqual(wishMatches('zzz', cs), []);
});

test('the bundled banner snapshot has last runs for the wishlist', () => {
  assert.ok(snapshot.last && Object.keys(snapshot.last).length > 50);
  for (const [id, r] of Object.entries(snapshot.last)) assert.ok(Number.isFinite(r.end) && r.end <= snapshot.updated, id);
});
