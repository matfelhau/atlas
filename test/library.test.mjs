import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daily, streak, streakStrip, records, milestone, week, patches, month, serverTime, gameEvents, wrapped, dayKey, parseDay, startOfDay, HOUR,
} from '../src/time.js';

const today = startOfDay(Date.now());
// Lokal midnatt n dager før i dag (tåler sommertid)
const dayAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d.getTime(); };
const s = (game, start, len) => ({ game, start, end: start + len });

test('dayKey and parseDay round-trip in local time', () => {
  assert.equal(parseDay(dayKey(today + 5 * HOUR)), today);
  assert.equal(dayKey(new Date(2026, 0, 5, 23).getTime()), '2026-01-05');
});

test('daily splits sessions at midnight and per game', () => {
  const d = daily([s('a', dayAgo(1) + 23 * HOUR, 2 * HOUR), s('b', today + HOUR, HOUR)]);
  assert.equal(d.get(dayAgo(1)).ms, HOUR);
  assert.deepEqual(d.get(today).by, { a: HOUR, b: HOUR });
});

test('streak counts consecutive days and survives an unplayed today', () => {
  const list = [5, 4, 2, 1].map((n) => s('a', dayAgo(n) + 20 * HOUR, HOUR));
  const st = streak(list);
  assert.equal(st.current, 2);
  assert.equal(st.best, 2);
  assert.equal(st.playedToday, false);
  assert.equal(streak([...list, s('a', dayAgo(3) + 20 * HOUR, HOUR)]).best, 5);
  assert.equal(streak([s('a', dayAgo(3), HOUR)]).current, 0);
  assert.equal(streak([]).best, 0);
  // Ved lik lengde gjelder den siste rekken, så en pågående rekord vises som pågående.
  const tie = [9, 8, 1, 0].map((n) => s('a', dayAgo(n) + HOUR, HOUR));
  assert.equal(streak(tie).bestEnd, today);
  assert.equal(records(tie).bestStreak.ongoing, true);
});

test('records finds longest session, best day, best streak and next milestone', () => {
  const list = [s('a', dayAgo(3), 2 * HOUR), s('a', dayAgo(2), HOUR), s('b', dayAgo(2) + 3 * HOUR, 3 * HOUR)];
  const r = records(list);
  assert.equal(r.longest.game, 'b');
  assert.deepEqual(r.bestDay, { day: dayAgo(2), ms: 4 * HOUR });
  assert.deepEqual(r.bestStreak, { days: 2, end: dayAgo(2), ongoing: false });
  assert.equal(r.milestone.hours, 10);
  assert.equal(r.milestone.left, 4 * HOUR);
});

test('milestone steps past the table', () => {
  assert.equal(milestone(0).hours, 10);
  assert.equal(milestone(10 * HOUR).hours, 25);
  assert.equal(milestone(5200 * HOUR).hours, 6000);
});

test('week runs Monday to Sunday and marks today', () => {
  const w = week([s('a', today + HOUR, HOUR)]);
  assert.equal(w.length, 7);
  assert.equal(new Date(w[0].day).getDay(), 1);
  assert.equal(w.find((d) => d.now).ms, HOUR);
  assert.equal(week([s('a', today + HOUR, HOUR)], Date.now(), -1).some((d) => d.ms), false);
});

test('patches keeps known dates and projects expected ones', () => {
  const g = { id: 'g', patches: { cycle: 42, known: [['1.0', '2026-01-07'], ['1.1', '2026-02-18']] } };
  const p = patches(g, new Date(2026, 4, 1).getTime());
  assert.deepEqual(p.map((x) => dayKey(x.day)), ['2026-01-07', '2026-02-18', '2026-04-01']);
  assert.deepEqual(p.map((x) => x.expected), [false, false, true]);
  assert.deepEqual(patches({ id: 'x' }, Date.now()), []);
});

test('month runs whole Monday-first weeks around the month', () => {
  const m = month(2026, 11); // desember 2026 starter på en tirsdag
  assert.equal(m.length % 7, 0);
  assert.equal(new Date(m[0].day).getDay(), 1);
  assert.equal(dayKey(m[0].day), '2026-11-30');
  assert.equal(m.filter((d) => d.inMonth).length, 31);
  assert.equal(new Date(m[m.length - 1].day).getDay(), 0);
});

test('serverTime reads fixed UTC offsets', () => {
  const t = serverTime(parseDay('2026-12-16'), '11:00 UTC+8');
  assert.equal(new Date(t).toISOString(), '2026-12-16T03:00:00.000Z');
  assert.equal(serverTime(parseDay('2026-12-16'), 'soon'), null);
});

test('gameEvents adds phase 2 banners after each update', () => {
  const g = { id: 'g', patches: { cycle: 42, phase2: 21, open: '11:00 UTC+8', phase2At: '18:00 UTC+1', known: [['1.0', '2026-01-07']] } };
  const e = gameEvents(g, new Date(2026, 2, 1).getTime());
  assert.deepEqual(e.map((x) => [x.kind, new Date(x.at).toISOString(), x.expected]), [
    ['update', '2026-01-07T03:00:00.000Z', false], ['phase2', '2026-01-28T17:00:00.000Z', false], ['update', '2026-02-18T03:00:00.000Z', true],
  ]);
  // Hendelsen ligger på den lokale dagen den skjer, uansett tidssone.
  for (const x of e) assert.equal(x.day, startOfDay(x.at));
  const plain = gameEvents({ id: 'p', patches: { known: [['1.0', '2026-01-07']] } }, Date.now());
  assert.deepEqual([plain[0].at, dayKey(plain[0].day)], [null, '2026-01-07']);
});

test('wrapped clips sessions to the period and ranks games', () => {
  const from = dayAgo(10), to = dayAgo(0);
  const list = [s('a', from - HOUR, 2 * HOUR), s('b', dayAgo(5), 3 * HOUR), s('a', dayAgo(4), HOUR), s('a', today + HOUR, HOUR)];
  const w = wrapped(list, from, to);
  assert.equal(w.total, 5 * HOUR);
  assert.deepEqual(w.byGame.map((b) => b.game), ['b', 'a']);
  assert.equal(w.sessions, 3);
  assert.equal(w.daysPlayed, 3);
  assert.equal(w.streak, 2);
  assert.equal(w.first, from);
  assert.equal(wrapped([], from, to).total, 0);
});

test('streakStrip gives n days ending today and marks the current run', () => {
  const now = today + 12 * HOUR;
  // Spilt i dag, i går og for 5 og 40 dager siden.
  const list = [s('a', today + HOUR, HOUR), s('a', dayAgo(1) + HOUR, HOUR), s('a', dayAgo(5) + HOUR, HOUR), s('a', dayAgo(40), HOUR)];
  const st = streakStrip(list, 30, now);
  assert.equal(st.cells.length, 30);
  assert.equal(st.cells[29].day, today);
  assert.equal(st.cells[0].day, dayAgo(29));
  assert.equal(st.current, 2);
  assert.deepEqual(st.cells.filter((c) => c.run).map((c) => c.day), [dayAgo(1), today]);
  assert.deepEqual(st.cells.filter((c) => c.on).map((c) => c.day), [dayAgo(5), dayAgo(1), today]);
});

test('streakStrip keeps a run alive through an unplayed today', () => {
  const st = streakStrip([s('a', dayAgo(2) + HOUR, HOUR), s('a', dayAgo(1) + HOUR, HOUR)], 7, today + 12 * HOUR);
  assert.equal(st.cells.length, 7);
  assert.equal(st.playedToday, false);
  assert.deepEqual(st.cells.filter((c) => c.run).map((c) => c.day), [dayAgo(2), dayAgo(1)]);
  assert.equal(st.cells[6].on, false);
  assert.equal(streakStrip([s('a', dayAgo(3), HOUR)], 7, today + HOUR).cells.some((c) => c.run), false);
});
