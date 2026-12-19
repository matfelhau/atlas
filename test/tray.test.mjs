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

// ---- leftToday / moreText (spec 164) ----
import { createRequire } from 'node:module';
import { leftToday, moreText } from '../src/tray.js';
const { applyCheck } = createRequire(import.meta.url)('../electron/checklist.cjs');
import { dayKey } from '../src/time.js';

const reset = { hour: 4, utcOffset: 1 };
const lg = (id, extra = {}) => ({ id, name: `Game ${id}`, short: id.toUpperCase(), icon: 'i.png', checklist: { reset, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: `Weekly ${id}`, day: 1 }] }, ...extra });
const SUN = new Date(2026, 11, 20, 22).getTime(); // Sunday night, weekly reset Monday 04:00
const mod = { events: { currency: 'Gems' }, find: (id) => ({ name: id }), plan: { farmItem: 'books', source: 'domain', stepCost: () => ({ resin: 40, days: [1, 4] }) } };
const ticked = { checks: { zz: { x: '2020-01-01' } }, days: [] };
const st = (o = {}) => ({ games: [lg('g')], checklist: ticked, plan: {}, events: {}, eventFeed: {}, settings: {}, ...o });
const MODS = { g: mod, h: mod, i: mod, j: mod };

test('leftToday: one row per game, highest scored first (weekly before daily)', () => {
  const d = leftToday(st(), MODS, SUN);
  assert.equal(d.rows.length, 1);
  assert.equal(d.rows[0].kind, 'weekly');
  assert.equal(d.more, 1);
  assert.deepEqual(Object.keys(d.rows[0]).sort(), ['game', 'key', 'kind', 'reason', 'title']);
});

test('leftToday: keeps the order of the Do now list across games', () => {
  const s = st({ games: [lg('g', { checklist: { reset, daily: [{ id: 'a', label: 'A' }], weekly: [] } }), lg('h')] });
  const d = leftToday(s, MODS, SUN);
  assert.deepEqual(d.rows.map((r) => r.game), ['h', 'g']);
});

test('leftToday: cap of three rows and more counts the rest', () => {
  const four = st({ games: ['g', 'h', 'i', 'j'].map((id) => lg(id, { checklist: { reset, daily: [], weekly: [{ id: 'w', label: 'W', day: 1 }] } })) });
  const d = leftToday(four, MODS, SUN);
  assert.equal(d.rows.length, 3);
  assert.equal(d.more, 1);
  const two = leftToday(st({ games: [lg('g'), lg('h')], plan: {} , events: { g: { manual: [{ id: 'e1', name: 'Fest', end: new Date(2026, 11, 21, 20).getTime(), reward: 60 }], claimed: [], rewards: {} } } }), MODS, SUN, {});
  assert.equal(two.rows.length, 2);
  assert.equal(two.more, 3); // 5 candidates: 2 weekly, 1 event, 2 daily
});

test('leftToday Maya M20: done game and game without data are never listed', () => {
  const done = lg('g', { checklist: { reset, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W', day: 1 }] } });
  const gs = [done, lg('h'), { id: 'j', name: 'Game j', short: 'J' }];
  const c1 = applyCheck(ticked, gs, 'g', 'a', true, SUN);
  const s = st({ games: gs, checklist: applyCheck(c1, gs, 'g', 'w', true, SUN) });
  const d = leftToday(s, MODS, SUN);
  assert.ok(d.rows.every((r) => r.game === 'h'));
  assert.equal(d.rows.length, 1);
  assert.equal(d.calm, false);
  assert.equal(d.rows.some((r) => r.game === 'g' || r.game === 'j'), false);
});

test('leftToday: calm when ticks exist and nothing is open', () => {
  const s = st({ games: [lg('g', { checklist: { reset, daily: [], weekly: [] } })], checklist: ticked });
  assert.deepEqual(leftToday(s, MODS, SUN), { rows: [], more: 0, calm: true, hidden: false, busy: false });
});

test('leftToday: first run is hidden, also with Busy day on', () => {
  const first = { games: [lg('g')], checklist: undefined, plan: {}, events: {}, eventFeed: {}, settings: {} };
  assert.deepEqual(leftToday(first, MODS, SUN), { rows: [], more: 0, calm: false, hidden: true, busy: false });
  assert.equal(leftToday({ ...first, settings: { busyDay: dayKey(SUN) } }, MODS, SUN).hidden, true);
});

test('leftToday Busy day: optional rows are left out, open daily stays, busy is true', () => {
  const g = lg('g', { checklist: { reset, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W', day: 5 }] } });
  const noon = new Date(2026, 11, 22, 12).getTime(); // Tuesday, weekly reset is about 4 days away
  const s = st({ games: [g], plan: { g: [{ id: 'p1', char: 'a', kind: 'talent', slot: 0, from: 1, to: 2 }] }, settings: { busyDay: dayKey(noon) } });
  const d = leftToday(s, MODS, noon, { g: {} });
  assert.equal(d.busy, true);
  assert.deepEqual(d.rows.map((r) => r.kind), ['daily']);
  assert.equal(d.more, 0);
  assert.equal(d.calm, false);
});

test('leftToday Busy day: a weekly item 30 hours from reset is left out', () => {
  const sat = new Date(2026, 11, 19, 22).getTime(); // Mon 04:00 is 30 h away
  const d = leftToday(st({ settings: { busyDay: dayKey(sat) } }), MODS, sat);
  assert.equal(d.busy, true);
  assert.equal(d.rows.some((r) => r.kind === 'weekly'), false);
  assert.equal(d.rows[0].kind, 'daily');
});

test('leftToday Busy day: stored for yesterday uses the normal list', () => {
  const d = leftToday(st({ settings: { busyDay: dayKey(SUN - 24 * H) } }), MODS, SUN);
  assert.equal(d.busy, false);
  assert.equal(d.rows[0].kind, 'weekly');
});

test('leftToday Busy day on but not available uses the normal list', () => {
  const g = { id: 'g', name: 'G', short: 'G', icon: 'i.png' }; // no checklist, no events: busyDay.available is false
  const s = st({ games: [g], plan: { g: [{ id: 'p1', char: 'a', kind: 'talent', slot: 0, from: 1, to: 2 }] }, settings: { busyDay: dayKey(SUN) } });
  const d = leftToday(s, {}, SUN, { g: {} });
  assert.equal(d.busy, false);
  assert.equal(d.hidden, false);
});

test('leftToday Busy day: calm when nothing would be lost', () => {
  const g = lg('g', { checklist: { reset, daily: [], weekly: [] } });
  const d = leftToday(st({ games: [g], checklist: ticked, settings: { busyDay: dayKey(SUN) } }), MODS, SUN);
  assert.deepEqual([d.busy, d.calm, d.rows.length], [true, true, 0]);
});

test('leftToday: rest day and bad input give no rows', () => {
  const s = st({ games: [lg('g'), lg('h')], breaks: { rest: [dayKey(SUN)], trips: [] } });
  const d = leftToday(s, MODS, SUN);
  assert.deepEqual(d.rows.map((r) => r.game), []);
  assert.equal(d.calm, true);
  assert.equal(leftToday(undefined, undefined, SUN).hidden, true);
  assert.equal(leftToday({ games: [] }, {}, SUN).hidden, true);
});

test('moreText', () => {
  assert.equal(moreText(3), '3 more in Atlas');
  assert.equal(moreText(1), '1 more in Atlas');
});
