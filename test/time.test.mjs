import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  streak, streakStrip, duration, hours, startOfDay, ago, stats, buckets, summary, rhythm, niceMax,
  groupByDay, dayBlocks, activeDays, cumulative, playedLast, DAY, HOUR,
} from '../src/time.js';

const MIN = 60_000;
const today = startOfDay(Date.now());
const s = (game, start, len) => ({ game, start, end: start + len });

test('duration formats minutes and hours', () => {
  assert.equal(duration(0), '0m');
  assert.equal(duration(45 * MIN), '45m');
  assert.equal(duration(60 * MIN), '1h');
  assert.equal(duration(90 * MIN), '1h 30m');
});

test('hours switches format at 1h and 10h', () => {
  assert.equal(hours(30 * MIN), '30m');
  assert.equal(hours(1.5 * HOUR), '1.5h');
  assert.equal(hours(12.4 * HOUR), '12h');
});

test('startOfDay returns local midnight', () => {
  const d = new Date(startOfDay(Date.now()));
  assert.deepEqual([d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()], [0, 0, 0, 0]);
});

test('ago names recent days', () => {
  assert.equal(ago(0), 'Never');
  assert.equal(ago(today + HOUR), 'Today');
  assert.equal(ago(today - 12 * HOUR), 'Yesterday');
  assert.equal(ago(today - 3 * DAY + HOUR), '3 days ago');
});

test('stats sums only the given game', () => {
  const list = [s('a', today - 30 * DAY, HOUR), s('a', today - DAY, 2 * HOUR), s('b', today - DAY, 5 * HOUR)];
  const r = stats(list, 'a');
  assert.equal(r.count, 2);
  assert.equal(r.total, 3 * HOUR);
  assert.equal(r.week, 2 * HOUR);
  assert.equal(r.longest, 2 * HOUR);
  assert.equal(r.avg, 1.5 * HOUR);
  assert.equal(stats([], 'a').avg, 0);
});

test('buckets has the right number of bars and splits sessions across days', () => {
  assert.equal(buckets([], '7d').length, 7);
  assert.equal(buckets([], '30d').length, 30);
  assert.equal(buckets([], '90d').length, 13);
  assert.ok(buckets([], 'all').length >= 6);

  const bars = buckets([s('a', today - HOUR, 2 * HOUR)], '7d');
  assert.equal(bars.at(-1).now, true);
  assert.equal(bars.at(-1).ms, HOUR);
  assert.equal(bars.at(-2).ms, HOUR);
  assert.equal(bars.reduce((n, b) => n + b.ms, 0), 2 * HOUR);
});

test('summary compares with the previous period', () => {
  const list = [s('a', today + MIN, HOUR), s('a', today - 10 * DAY, HOUR)];
  const bars = buckets(list, '7d');
  const r = summary(list, '7d', bars);
  assert.equal(r.total, HOUR);
  assert.equal(r.previous, HOUR);
  assert.equal(r.sessions, 1);
  assert.equal(summary(list, 'all', buckets(list, 'all')).previous, null);
});

test('rhythm puts time in a 7x24 grid', () => {
  const grid = rhythm([s('a', today + 10 * HOUR + 30 * MIN, HOUR)]);
  assert.equal(grid.length, 7);
  assert.ok(grid.every((row) => row.length === 24));
  const wd = (new Date(today).getDay() + 6) % 7;
  assert.equal(grid[wd][10], 30 * MIN);
  assert.equal(grid[wd][11], 30 * MIN);
});

test('niceMax rounds up to a readable axis', () => {
  assert.equal(niceMax(0), 0.5 * HOUR);
  assert.equal(niceMax(2.5 * HOUR), 3 * HOUR);
  assert.equal(niceMax(650 * HOUR), 700 * HOUR);
});

test('groupByDay groups newest first', () => {
  const g = groupByDay([s('a', today - DAY + HOUR, HOUR), s('a', today + HOUR, HOUR), s('a', today + 3 * HOUR, HOUR)]);
  assert.equal(g.length, 2);
  assert.equal(g[0].day, today);
  assert.equal(g[0].ms, 2 * HOUR);
  assert.equal(g[0].items[0].start, today + 3 * HOUR);
});

test('activeDays counts distinct days in range', () => {
  const list = [s('a', today - 2 * DAY + HOUR, HOUR), s('a', today + HOUR, HOUR), s('a', today + 2 * HOUR, HOUR)];
  assert.equal(activeDays(list, today - 7 * DAY, today + DAY), 2);
  assert.equal(activeDays(list, today, today + DAY), 1);
});

test('cumulative ends at the total play time', () => {
  assert.deepEqual(cumulative([]), []);
  const list = [s('a', today - 5 * DAY, HOUR), s('a', today - DAY, 2 * HOUR)];
  const pts = cumulative(list);
  assert.equal(pts.at(-1).v, 3 * HOUR);
  assert.ok(pts.every((p, i) => i === 0 || p.v >= pts[i - 1].v));
});

test('cumulative has one point per day, also for long histories', () => {
  const pts = cumulative([s('a', today - 400 * DAY, HOUR), s('a', today, HOUR)]);
  assert.equal(pts.length, 401);
  assert.equal(pts[1].v - pts[0].v, 0);
  assert.equal(pts.at(-1).v - pts.at(-2).v, HOUR);
});

test('dayBlocks places sessions on the 24h line and cuts them at midnight', () => {
  const day = startOfDay(Date.now());
  const [a, b] = dayBlocks(day, [
    { start: day + 6 * HOUR, end: day + 12 * HOUR },
    { start: day + 22 * HOUR, end: day + 26 * HOUR },
  ]);
  assert.equal(a.left, 0.25);
  assert.equal(a.width, 0.25);
  assert.equal(b.left, 22 / 24);
  assert.equal(b.left + b.width, 1);
});

test('playedLast counts every session in the window, also the first one ever', () => {
  // Bug: "Last 30d" på All time-kortet hoppet over den første økten når historikken startet inne i vinduet.
  const now = today + 20 * HOUR;
  const list = [s('a', today - 10 * DAY + HOUR, 24 * MIN), s('a', today - DAY + HOUR, HOUR)];
  assert.equal(playedLast(list, 30, now), HOUR + 24 * MIN);
  assert.equal(playedLast(list, 7, now), HOUR);
  assert.equal(playedLast([], 30, now), 0);
});

test('playedLast uses calendar days with today included and cuts sessions at the edge', () => {
  const now = today + 20 * HOUR;
  const start = new Date(today); start.setDate(start.getDate() - 6); // første dag i 7-dagersvinduet
  const list = [s('a', +start - HOUR, 2 * HOUR), s('a', +start - 3 * DAY, HOUR), s('a', today + HOUR, HOUR)];
  assert.equal(playedLast(list, 7, now), 2 * HOUR); // 1h inne i vinduet + 1h i dag
  assert.equal(playedLast(list, 1, now), HOUR);
});

test('playedLast matches the 30D summary total', () => {
  const now = Date.now();
  const list = [s('a', today - 29 * DAY + HOUR, HOUR), s('a', today - 30 * DAY + HOUR, HOUR), s('a', today - 2 * DAY, 3 * HOUR)];
  const bars = buckets(list, '30d');
  assert.equal(playedLast(list, 30, now), summary(list, '30d', bars).total);
});

test('resetEvents: monthly resets land on that day every month, at the server time', async () => {
  const { resetEvents, serverTime } = await import('../src/time.js');
  const g = { id: 'genshin', resets: [{ name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' }] };
  const from = new Date(2026, 11, 1).getTime(), until = new Date(2027, 2, 1).getTime();
  const ev = resetEvents(g, from, until);
  assert.deepEqual(ev.map((e) => new Date(e.at).toISOString()), ['2026-12-16T03:00:00.000Z', '2027-01-16T03:00:00.000Z', '2027-02-16T03:00:00.000Z']);
  assert.ok(ev.every((e) => e.kind === 'reset' && e.name === 'Spiral Abyss' && e.game === 'genshin'));
  assert.equal(ev[0].at, serverTime(new Date(2026, 11, 16).getTime(), '04:00 UTC+1'));
});

// The time zone is switched in a child process (process.execPath) so the main test process never
// touches process.env.TZ; on Windows deleting TZ afterwards does not restore the zone.
const timeUrl = new URL('../src/time.js', import.meta.url).href;
const boundaryScript = `
import { resetEvents } from ${JSON.stringify(timeUrl)};
const HOUR = 3600000;
const rule = { monthly: 1, at: '04:00 UTC+8' };
const game = { id: 'test', resets: [{ ...rule, name: 'A', until: '2027-02-01' }, { ...rule, name: 'B' }] };
const jan = Date.UTC(2026, 11, 31, 20);
const feb = Date.UTC(2027, 0, 31, 20);
const pick = (ev) => ev.map((e) => [e.name, e.at]);
console.log(JSON.stringify({
  before: pick(resetEvents(game, jan - HOUR, jan - 1)),
  exact: pick(resetEvents(game, jan, jan)),
  after: pick(resetEvents(game, jan + 1, feb)),
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
}));
`;
const runBoundary = (tz) => {
  const env = { ...process.env };
  if (tz === undefined) delete env.TZ; else env.TZ = tz;
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', boundaryScript], { env, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout);
};

test('resetEvents includes the server month at the exact boundary and respects retirement', () => {
  const jan = Date.UTC(2026, 11, 31, 20);
  const feb = Date.UTC(2027, 0, 31, 20);
  const before = process.env.TZ;
  // with TZ set to several zones, and with TZ unset (the machine's own zone)
  for (const tz of ['UTC', 'America/Los_Angeles', 'Asia/Shanghai', 'Pacific/Honolulu', undefined]) {
    const r = runBoundary(tz);
    if (tz) assert.equal(r.zone, tz);
    assert.deepEqual(r.before, [], String(tz));
    assert.deepEqual(r.exact, [['A', jan], ['B', jan]], String(tz));
    assert.deepEqual(r.after, [['B', feb]], String(tz));
  }
  assert.equal(process.env.TZ, before, 'the main process TZ is never touched');
});

test('the zone switch leaves the main process zone alone', () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const had = Object.prototype.hasOwnProperty.call(process.env, 'TZ');
  const tz = runBoundary('Pacific/Honolulu').zone;
  assert.equal(tz, 'Pacific/Honolulu');
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
  assert.equal(Object.prototype.hasOwnProperty.call(process.env, 'TZ'), had);
});

test('resetEvents: cycles count forward from a known reset, never backwards', async () => {
  const { resetEvents } = await import('../src/time.js');
  const g = { id: 'zzz', resets: [{ name: 'Shiyu Defense', every: 14, from: '2026-12-25', at: '04:00 UTC+1' }] };
  const ev = resetEvents(g, new Date(2026, 11, 1).getTime(), new Date(2027, 0, 31).getTime());
  assert.deepEqual(ev.map((e) => new Date(e.at).toISOString().slice(0, 10)), ['2026-12-25', '2027-01-08', '2027-01-22']);
});

test('resetEvents: until stops new cycles from that date, no until is unchanged', async () => {
  const { resetEvents } = await import('../src/time.js');
  const r = { name: 'Shiyu Defense', every: 14, from: '2026-12-25', at: '04:00 UTC+1' };
  const from = new Date(2026, 11, 1).getTime(), to = new Date(2027, 0, 31).getTime();
  const days = (g) => resetEvents(g, from, to).map((e) => new Date(e.at).toISOString().slice(0, 10));
  assert.deepEqual(days({ id: 'zzz', resets: [{ ...r, until: '2027-01-22' }] }), ['2026-12-25', '2027-01-08']);
  assert.deepEqual(days({ id: 'zzz', resets: [{ ...r, until: '2027-01-23' }] }), ['2026-12-25', '2027-01-08', '2027-01-22']);
  assert.deepEqual(days({ id: 'zzz', resets: [{ ...r, until: '2026-12-25' }] }), []);
  assert.deepEqual(days({ id: 'zzz', resets: [r] }), ['2026-12-25', '2027-01-08', '2027-01-22']);
  const m = resetEvents({ id: 'g', resets: [{ name: 'A', monthly: 16, at: '04:00 UTC+1', until: '2027-01-16' }] }, from, to);
  assert.equal(m.length, 1);
});

test('resetEvents: nothing for games without resets or with a broken rule', async () => {
  const { resetEvents } = await import('../src/time.js');
  assert.deepEqual(resetEvents({ id: 'x' }, 0, Date.now()), []);
  assert.deepEqual(resetEvents({ id: 'x', resets: [{ name: 'Bad', every: 0, from: '2026-01-01' }] }, 0, Date.now()), []);
});

test('the game registry has valid reset rules', async () => {
  const { createRequire } = await import('node:module');
  const games = createRequire(import.meta.url)('../electron/games/index.cjs');
  const { resetEvents } = await import('../src/time.js');
  for (const g of games) for (const r of g.resets || []) {
    assert.ok(r.name && /^\d{1,2}:\d{2} UTC[+-]\d{1,2}$/.test(r.at), `${g.id} ${r.name}`);
    assert.ok((r.monthly >= 1 && r.monthly <= 28) || (r.every > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.from)), `${g.id} ${r.name}`);
  }
  const now = Date.now();
  assert.ok(games.every((g) => !g.resets || resetEvents(g, now, now + 60 * DAY).length > 0));
});

test('eventTitle names patches, phase 2 and resets', async () => {
  const { eventTitle } = await import('../src/time.js');
  const g = { name: 'Honkai: Star Rail', short: 'Star Rail' };
  assert.equal(eventTitle({ kind: 'update', version: '4.8' }, g), 'Star Rail 4.8');
  assert.equal(eventTitle({ kind: 'update', version: null }, g), 'Star Rail update');
  assert.equal(eventTitle({ kind: 'phase2' }, g), 'Star Rail phase 2 banners');
  assert.equal(eventTitle({ kind: 'reset', name: 'Pure Fiction' }, g), 'Pure Fiction resets');
});

test('comingUp keeps patches and wishlist events and fills up with resets', async () => {
  const { comingUp } = await import('../src/time.js');
  const ev = (kind, d) => ({ kind, day: today + d * DAY, at: today + d * DAY + HOUR });
  const resets = [1, 2, 3, 4, 5, 6].map((d) => ev('reset', d));
  const list = comingUp([...resets, ev('update', 9), ev('wish', 20)]);
  assert.equal(list.length, 6);
  assert.deepEqual(list.map((e) => e.kind), ['reset', 'reset', 'reset', 'reset', 'update', 'wish']);
  assert.ok(list.every((e, i) => i === 0 || e.day >= list[i - 1].day));
  assert.deepEqual(comingUp([]), []);
  const many = comingUp([...[1, 2, 3, 4, 5, 6].map((d) => ev('update', d)), ev('reset', 0)]);
  assert.deepEqual(many.map((e) => e.kind), ['reset', 'update', 'update', 'update', 'update']);
});

test('new games: NTE projects patches every 42 days, Petit Planet only shows known dates', async () => {
  const { createRequire } = await import('node:module');
  const all = createRequire(import.meta.url)('../electron/games/index.cjs');
  const { patches, gameEvents } = await import('../src/time.js');
  const nte = all.find((g) => g.id === 'nte');
  const pp = all.find((g) => g.id === 'petit-planet');
  const until = new Date(2027, 3, 1).getTime();
  const next = patches(nte, until).find((p) => p.expected);
  assert.equal(new Date(next.day).toDateString(), new Date(2027, 1, 3).toDateString());
  assert.deepEqual(patches(pp, until).map((p) => p.version), ['1.0']);
  // NTE 1.6 opens 03:00 UTC on 23 Dec; no phase 2 banners for games without a phase2 rule.
  const ev = gameEvents(nte, until).filter((e) => e.version === '1.6');
  assert.deepEqual(ev.map((e) => e.kind), ['update']);
  assert.equal(ev[0].at, Date.UTC(2026, 11, 23, 3, 0));
});

test('rest bridges only covered gaps, never adds played days', () => {
  const d = i => new Date(2026, 11, i).getTime();
  const list = [1, 2, 4].map(i => s('g', d(i), HOUR));
  const rest = new Set([3, 4, 5, 6].map(d));
  assert.equal(streak(list, d(4)).current, 1);
  const st = streakStrip(list, 7, d(7), rest);
  assert.deepEqual([st.current, st.best, st.rested], [3, 3, 3]);
  assert.deepEqual(st.cells.map(c => c.rest), [false,false,true,false,true,true,false]);
  assert.equal(st.cells.filter(c => c.run).length, 3);
  assert.equal(streak([], d(3), rest).current, 0);
  assert.equal(streak(list.slice(0, 1), d(3), rest).current, 0);
  assert.equal(streak(list, d(8), rest).rested, 0);
  assert.equal(streak(list, d(5), rest).current, 3);
});

test('PERIODS has five choices in order, 1Y between 90D and All', async () => {
  const { PERIODS } = await import('../src/time.js');
  assert.deepEqual(PERIODS, [['7d', '7D'], ['30d', '30D'], ['90d', '90D'], ['1y', '1Y'], ['all', 'All']]);
});

test('periodFrom equals the first bucket for every period but all', async () => {
  const { periodFrom, PERIODS } = await import('../src/time.js');
  for (const [k] of PERIODS) {
    if (k === 'all') assert.equal(periodFrom(k), 0);
    else assert.equal(periodFrom(k), buckets([], k)[0].from, k);
  }
  assert.equal(periodFrom('nope'), 0);
});

test('periodFrom with a fixed now: 7D, 30D, 90D and 1Y', async () => {
  const { periodFrom } = await import('../src/time.js');
  const now = new Date(2026, 2, 31, 15).getTime(); // tirsdag 31. mars
  assert.equal(periodFrom('7d', now), new Date(2026, 2, 25).getTime());
  assert.equal(periodFrom('30d', now), new Date(2026, 1, 30).getTime());
  assert.equal(periodFrom('90d', now), new Date(2026, 0, 5).getTime()); // mandag 12 uker før 30. mars
  assert.equal(periodFrom('1y', now), new Date(2025, 3, 1).getTime());
  assert.equal(buckets([], '1y', now)[0].from, new Date(2025, 3, 1).getTime());
});

test('buckets 1y gives 12 month buckets, the last one now', () => {
  const b = buckets([], '1y');
  assert.equal(b.length, 12);
  assert.equal(b.filter((x) => x.now).length, 1);
  assert.equal(b[11].now, true);
  assert.ok(b.every((x, i) => i === 0 || x.from === b[i - 1].to));
  assert.ok(b.every((x) => x.title && x.tick !== undefined && Number.isFinite(x.ms)));
});

test('buckets 1y sums play into months and leaves out older play', () => {
  const now = new Date(2026, 5, 15, 12).getTime();
  const inside = s('g', new Date(2025, 7, 10, 20).getTime(), HOUR);
  const older = s('g', new Date(2025, 4, 10, 20).getTime(), HOUR);
  const b = buckets([inside, older], '1y', now);
  assert.equal(b.reduce((n, x) => n + x.ms, 0), HOUR);
});

/* ---------- day start (spec 194): play days start at the player's hour; game resets are not moved ---------- */
const T = await import('../src/time.js');
const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime(); // Jan 2027: the 11th is a Monday
const withStart = (hour, fn) => { T.setDayStart(hour); try { return fn(); } finally { T.setDayStart(0); } };
const late = [{ game: 'g', start: at(12, 1), end: at(12, 2) }]; // Tuesday 01:00 to 02:00

test('playDay: before and after the hour, and hour 0 equals the calendar day', () => {
  withStart(4, () => {
    assert.equal(T.playDay(at(12, 3, 59)), at(11, 0));
    assert.equal(T.playDay(at(12, 4)), at(12, 0));
    assert.equal(T.playDay(at(12, 23, 59)), at(12, 0));
    assert.equal(T.nextPlayDay(at(12, 5)), at(13, 4));
    assert.equal(T.nextPlayDay(at(12, 1)), at(12, 4));
    assert.equal(T.getDayStart(), 4);
  });
  assert.equal(T.playDay(at(12, 0)), at(12, 0));
  assert.equal(T.nextPlayDay(at(12, 5)), at(13, 0));
});

test('setDayStart ignores values outside 0 to 23', () => {
  T.setDayStart(25); assert.equal(T.getDayStart(), 0);
  T.setDayStart(2.5); assert.equal(T.getDayStart(), 0);
  T.setDayStart('4'); assert.equal(T.getDayStart(), 0);
});

test('daily splits at the day start and names the day by its start date', () => {
  const night = [{ game: 'g', start: at(12, 3), end: at(12, 5) }];
  withStart(4, () => {
    const d = T.daily(night);
    assert.equal(d.get(at(11, 0)).ms, HOUR);
    assert.equal(d.get(at(12, 0)).ms, HOUR);
    assert.equal(d.size, 2);
    assert.equal(T.daily(late).get(at(11, 0)).ms, HOUR);
  });
  assert.equal(T.daily(late).get(at(12, 0)).ms, HOUR);
});

test('a 01:00 session counts on Monday with day start 04:00 and on Tuesday with 00:00', () => {
  const now = at(14, 12);
  withStart(4, () => {
    const w = T.week(late, now);
    assert.equal(w[0].ms, HOUR); assert.equal(w[1].ms, 0);
    const bars = buckets(late, '7d', now);
    assert.equal(bars.find((b) => b.from === at(11, 4)).ms, HOUR);
    assert.equal(bars.reduce((n, b) => n + b.ms, 0), HOUR);
    assert.equal(T.groupByDay(late)[0].day, at(11, 0));
    assert.equal(T.activeDays(late, at(10, 0), at(15, 0)), 1);
    assert.equal(T.streak(late, at(12, 3)).current, 1, 'at 03:00 today is still Monday');
  });
  const w = T.week(late, now);
  assert.equal(w[1].ms, HOUR); assert.equal(w[0].ms, 0);
  assert.equal(buckets(late, '7d', now).find((b) => b.from === at(12, 0)).ms, HOUR);
  assert.equal(T.groupByDay(late)[0].day, at(12, 0));
});

test('today in play-time views is the play day of now', () => {
  withStart(4, () => {
    const w = T.week(late, at(12, 2)); // Tuesday 02:00 is still Monday
    assert.equal(w.find((d) => d.now).day, at(11, 0));
    const bars = buckets([], '7d', at(12, 2));
    assert.equal(bars[6].now, true);
    assert.equal(bars[6].from, at(11, 4));
    assert.equal(T.periodFrom('7d', at(12, 2)), at(5, 4));
    assert.equal(T.playedLast(late, 1, at(12, 2)), HOUR);
    assert.equal(T.playedLast(late, 1, at(12, 5)), 0);
    assert.equal(T.streakStrip(late, 3, at(12, 2)).cells[2].day, at(11, 0));
  });
});

test('a session across the day start is split at it and stays whole in total', () => {
  const across = [{ game: 'g', start: at(12, 3), end: at(12, 6) }];
  withStart(4, () => assert.equal([...T.daily(across).values()].reduce((n, d) => n + d.ms, 0), 3 * HOUR));
  assert.equal(T.activeDays(across, at(12, 0), at(13, 0)), 1);
  withStart(4, () => assert.equal(T.activeDays(across, at(11, 0), at(13, 0)), 2));
});

test('dayBlocks places sessions on the line that runs from the day start', () => {
  withStart(4, () => {
    const [b] = T.dayBlocks(at(11, 0), late);
    assert.ok(Math.abs(b.left - 21 / 24) < 1e-9);
    assert.ok(Math.abs(b.width - 1 / 24) < 1e-9);
  });
});

test('records and wrapped follow the play day; stored sessions are not changed', () => {
  const copy = JSON.stringify(late);
  withStart(4, () => {
    assert.equal(T.records(late).bestDay.day, at(11, 0));
    assert.equal(T.wrapped(late, at(1, 0), at(31, 0)).daysPlayed, 1);
  });
  assert.equal(JSON.stringify(late), copy);
});

test('startOfDay, dayKey, rhythm and resetEvents stay on the calendar', () => {
  withStart(4, () => {
    assert.equal(T.startOfDay(at(12, 2)), at(12, 0));
    assert.equal(T.dayKey(at(12, 2)), '2027-01-12');
    assert.equal(T.rhythm(late)[1][1], HOUR);
    const g = { id: 'g', resets: [{ name: 'A', monthly: 16, at: '04:00 UTC+1' }] };
    assert.deepEqual(T.resetEvents(g, at(1, 0), at(31, 0)), withStart(0, () => T.resetEvents(g, at(1, 0), at(31, 0))));
  });
});
