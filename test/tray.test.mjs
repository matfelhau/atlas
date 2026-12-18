import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals, quickGames, upcoming } from '../src/tray.js';

const H = 3_600_000;
// Onsdag 17. des 2026 kl. 12 lokal tid
const now = new Date(2026, 11, 17, 12).getTime();
const at = (d, h, len = 1) => ({ start: new Date(2026, 11, d, h).getTime(), end: new Date(2026, 11, d, h).getTime() + len * H });

test('totals: today and this week (Mon-Sun), empty and bad input', () => {
  const s = [{ game: 'a', ...at(17, 9, 2) }, { game: 'a', ...at(15, 9, 3) }, { game: 'b', ...at(14, 20, 1) }, { game: 'b', ...at(13, 20, 5) }];
  assert.deepEqual(totals(s, now), { today: 2 * H, week: 7 * H }); // 5t-økten fra søndag 13. spiller 1t inn i mandag
  assert.deepEqual(totals([], now), { today: 0, week: 0 });
  assert.deepEqual(totals(undefined, now), { today: 0, week: 0 });
});

test('totals: a session crossing midnight is split by day', () => {
  const s = [{ game: 'a', start: new Date(2026, 11, 16, 23).getTime(), end: new Date(2026, 11, 17, 2).getTime() }];
  assert.equal(totals(s, now).today, 2 * H);
  assert.equal(totals(s, now).week, 3 * H);
});

test('quickGames: most recently played first, never-played keep list order, capped', () => {
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const s = [{ game: 'c', ...at(10, 1) }, { game: 'b', ...at(12, 1) }];
  assert.deepEqual(quickGames(games, s).map((q) => q.game.id), ['b', 'c', 'a']);
  assert.equal(quickGames(games, s)[2].last, 0);
  assert.deepEqual(quickGames(games, [], 2).map((q) => q.game.id), ['a', 'b']);
  assert.deepEqual(quickGames(undefined, undefined), []);
});

test('upcoming: next patch and resets with titles, sorted; none for games without data', () => {
  const g = { id: 'x', name: 'X Game', short: 'X', patches: { known: [['1.0', '2026-12-10'], ['1.1', '2026-12-23']] }, resets: [{ name: 'Abyss', monthly: 1 }] };
  const list = upcoming([g], now, 3);
  assert.ok(list.length >= 2);
  assert.equal(list[0].title, 'X 1.1');
  assert.ok(list.every((e, i) => i === 0 || e.day >= list[i - 1].day));
  assert.deepEqual(upcoming([{ id: 'y', name: 'Y' }], now), []);
  assert.deepEqual(upcoming(undefined, now), []);
});
