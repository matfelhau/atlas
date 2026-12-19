import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClock, played, preview, awayText, checkRanges } from '../src/away.js';

const M = 60_000;
const local = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(); // Dec 2026, local time
const S = { game: 'genshin', start: local(17, 17, 40), end: local(17, 20, 10) };

test('parseClock: inside, outside and bad text', () => {
  assert.equal(parseClock(S, '18:20'), local(17, 18, 20));
  assert.equal(parseClock(S, '17:40'), S.start);
  assert.equal(parseClock(S, '20:10'), S.end);
  assert.equal(parseClock(S, '20:30'), null);
  assert.equal(parseClock(S, '17:00'), null, 'the next 17:00 is tomorrow, outside the session');
  assert.equal(parseClock(S, '25:00'), null);
  assert.equal(parseClock(S, '12:75'), null);
  assert.equal(parseClock(S, 'abc'), null);
  assert.equal(parseClock(S, ''), null);
  assert.equal(parseClock(null, '18:00'), null);
});
test('parseClock: a session across midnight reads times after midnight on the next day', () => {
  const night = { game: 'genshin', start: local(17, 23, 0), end: local(18, 1, 30) };
  assert.equal(parseClock(night, '23:50'), local(17, 23, 50));
  assert.equal(parseClock(night, '00:10'), local(18, 0, 10));
  assert.equal(parseClock(night, '02:00'), null);
});
test('parseClock: seconds in the start do not hide the start minute', () => {
  const s = { game: 'g', start: local(17, 17, 40) + 30_000, end: local(17, 19, 0) };
  assert.equal(parseClock(s, '17:40'), local(17, 17, 40));
});

test('played: subtracts the away time and ignores what is outside the session', () => {
  assert.equal(played(S, []), 150 * M);
  assert.equal(played(S, undefined), 150 * M);
  assert.equal(played(S, [{ from: local(17, 18, 20), to: local(17, 19, 5) }]), 105 * M);
  assert.equal(played(S, [{ from: S.start - 10 * M, to: S.start + 10 * M }]), 140 * M);
});

test('preview: session, day and week values before and after', () => {
  const other = { game: 'genshin', start: local(17, 9, 0), end: local(17, 10, 0) }; // same day
  const week = { game: 'genshin', start: local(14, 9, 0), end: local(14, 11, 0) }; // Monday 14 Dec
  const next = { game: 'genshin', start: local(21, 9, 0), end: local(21, 10, 0) }; // Monday 21 Dec, other week
  const r = [{ from: local(17, 18, 20), to: local(17, 19, 5) }];
  const p = preview([S, other, week, next], S, r);
  assert.deepEqual(p.session, { before: 150 * M, after: 105 * M });
  assert.deepEqual(p.day, { from: local(17, 0), before: 210 * M, after: 165 * M });
  assert.deepEqual(p.week, { from: local(14, 0), before: 330 * M, after: 285 * M });
});
test('preview: a session across midnight counts on the start day', () => {
  const night = { game: 'genshin', start: local(17, 23, 0), end: local(18, 1, 0) };
  const p = preview([night], night, [{ from: local(17, 23, 30), to: local(18, 0, 30) }]);
  assert.equal(p.day.before, 60 * M, 'only the 23:00 to 24:00 part belongs to the start day');
  assert.equal(p.day.after, 30 * M);
  assert.equal(p.day.from, local(17, 0));
});
test('preview: other corrected sessions use their played time, the saved correction counts as before', () => {
  const corrected = { game: 'genshin', start: local(16, 20, 0), end: local(16, 22, 0), played: 60 * M, rec: { start: local(16, 20, 0) } };
  const saved = [{ from: local(17, 18, 0), to: local(17, 18, 30) }];
  const p = preview([corrected, { ...S, played: 120 * M }], S, [], saved);
  assert.equal(p.session.before, 120 * M);
  assert.equal(p.session.after, 150 * M);
  assert.equal(p.week.before, 180 * M);
  assert.equal(p.week.after, 210 * M);
});
test('preview: Sunday belongs to the Monday before it, and bad input is safe', () => {
  const sun = { game: 'genshin', start: local(20, 10, 0), end: local(20, 11, 0) };
  assert.equal(preview([], sun, []).week.from, local(14, 0));
  assert.equal(preview(null, sun, []).day.after, 60 * M);
});

test('awayText: one and two stretches', () => {
  const a = { from: local(17, 18, 20), to: local(17, 19, 5) };
  assert.equal(awayText([a]), 'Away 18:20 to 19:05');
  assert.equal(awayText([a, { from: local(17, 19, 30), to: local(17, 19, 40) }]), 'Away 18:20 to 19:05, 19:30 to 19:40');
  assert.equal(awayText([]), '');
  assert.equal(awayText(null), '');
});

test('preview: Sunday 23:30 to Monday 01:00 with Monday away leaves Sunday and its week at 30 minutes', () => {
  const night = { game: 'genshin', start: local(20, 23, 30), end: local(21, 1, 0) }; // Sunday 20 Dec
  const p = preview([night], night, [{ from: local(21, 0, 10), to: local(21, 0, 30) }]);
  assert.deepEqual(p.session, { before: 90 * M, after: 70 * M });
  assert.deepEqual([p.day.before, p.day.after], [30 * M, 30 * M]);
  assert.deepEqual([p.week.before, p.week.after], [30 * M, 30 * M]);
  const q = preview([night], night, [{ from: local(20, 23, 40), to: local(20, 23, 50) }]);
  assert.deepEqual([q.day.after, q.week.after], [20 * M, 20 * M], 'an away stretch before midnight still counts');
});
test('preview: other sessions are clipped to the period too', () => {
  const late = { game: 'genshin', start: local(19, 23, 0), end: local(20, 1, 0), away: [], played: 120 * M }; // Saturday night into Sunday
  const sun = { game: 'genshin', start: local(20, 10, 0), end: local(20, 11, 0) };
  const p = preview([late, sun], sun, []);
  assert.equal(p.day.before, 120 * M, 'one hour of the night session plus the Sunday session');
  assert.equal(p.week.before, 180 * M, 'the whole night session is in the same Monday week');
});
test('checkRanges: boundaries are idempotent when the session starts and ends with seconds', () => {
  const s = { game: 'genshin', start: local(17, 17, 40) + 45_000, end: local(17, 20, 10) + 20_000 };
  const first = checkRanges(s, [{ from: parseClock(s, '17:40'), to: parseClock(s, '17:50') }]).ranges;
  const again = checkRanges(s, first).ranges;
  assert.deepEqual(again, first, 'revalidating the saved stretch changes nothing');
  assert.equal(first[0].from, s.start);
  assert.equal(preview([s], s, first).session.after, preview([s], s, again).session.after);
  // 20:10 is inside the session (it ends 20:10:20), so it is kept; the minute after the end clips to the end.
  assert.equal(checkRanges(s, [{ from: local(17, 20, 0), to: parseClock(s, '20:10') }]).ranges[0].to, local(17, 20, 10));
  const tail = checkRanges(s, [{ from: local(17, 20, 0), to: parseClock(s, '20:11') }]).ranges;
  assert.equal(tail[0].to, s.end);
  assert.deepEqual(checkRanges(s, tail).ranges, tail);
});

test('fieldTime: saving the correct panel without changes keeps the stored seconds (Join 0, 15 and 60)', async () => {
  const { fieldTime } = await import('../src/away.js');
  const { clock } = await import('../src/time.js');
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const Away = require('../electron/away.cjs');
  const { mergeSessions } = require('../electron/sessionmerge.cjs');
  // Økt 17:39–17:42:15, borte 17:41 til øktens slutt (75 s lagret), neste økt 17:47–18:00.
  const s = { game: 'genshin', start: local(17, 17, 39), end: local(17, 17, 42) + 15_000 };
  const next = { game: 'genshin', start: local(17, 17, 47), end: local(17, 18, 0) };
  const stored = checkRanges(s, [{ from: local(17, 17, 41), to: local(17, 17, 43) }]).ranges;
  assert.equal(stored[0].to - stored[0].from, 75_000);
  // Panelet åpnes igjen: feltene viser 17:41 og 17:42. Lagre uten endring.
  const from = fieldTime(s, clock(stored[0].from), stored[0].from, clock);
  const to = fieldTime(s, clock(stored[0].to), stored[0].to, clock);
  const again = checkRanges(s, [{ from, to }]).ranges;
  assert.deepEqual(again, stored, 'an unchanged save keeps the exact timestamps');
  const total = (list) => list.reduce((n, x) => n + (x.end - x.start), 0);
  for (const join of [0, 15, 60]) {
    const key = `genshin:${s.start}`;
    const before = total(mergeSessions(Away.cutSessions([s, next], { [key]: stored }), join * M));
    const after = total(mergeSessions(Away.cutSessions([s, next], { [key]: again }), join * M));
    assert.equal(after, before, `Join ${join}: total play time unchanged`);
  }
  // A changed field is still read as a new time.
  assert.equal(fieldTime(s, '17:40', stored[0].from, clock), local(17, 17, 40));
});
