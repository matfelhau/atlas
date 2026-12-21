// Sommertid, månedsslutt og lokal dato: kjøres i egne prosesser med TZ satt, så de gir samme svar på alle maskiner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (tz, code) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, env: { ...process.env, TZ: tz }, encoding: 'utf8' }));
const evenings = (y, m, d, n) => `Array.from({ length: ${n} }, (_, i) => ({ game: 'g', start: new Date(${y}, ${m - 1}, ${d} + i, 20).getTime(), end: new Date(${y}, ${m - 1}, ${d} + i, 21).getTime() }))`;

test('streak survives the day where midnight is skipped (Santiago, Cairo)', () => {
  for (const [tz, y, m, d] of [['America/Santiago', 2026, 9, 4], ['Africa/Cairo', 2026, 4, 22], ['Europe/Oslo', 2026, 3, 27], ['America/New_York', 2026, 10, 30]]) {
    const r = run(tz, `import { streak } from './src/time.js'; const s = ${evenings(y, m, d, 5)}; console.log(JSON.stringify(streak(s, s[4].end)));`);
    assert.deepEqual({ current: r.current, best: r.best }, { current: 5, best: 5 }, tz);
  }
});

test('Stats timeline splits at the local play-day boundary, including the repeated Oslo hour (#521)', () => {
  const rows = run('Europe/Oslo', `
    import { buckets, daily, dayBlocks, dayKey, getDayStart, groupByDay, setDayStart } from './src/time.js';
    const original = getDayStart();
    function sample(hour, start, end) {
      setDayStart(hour);
      const list = Object.freeze([Object.freeze({ game: 'g', start, end })]);
      const totals = daily(list);
      const groups = groupByDay(list);
      const rows = groups.map(g => {
        const [{ s, left, width }] = dayBlocks(g.day, g.items);
        const hours = dayKey(g.day) === (hour === 0 ? '2026-10-25' : '2026-10-24') ? 25 : 24;
        return [dayKey(g.day), g.ms / 60000, totals.get(g.day).ms / 60000,
          (s.end - s.start) / 60000, Math.round(width * hours * 60), left === 0, left + width === 1];
      });
      const charts = ['7d', '30d'].map(p => buckets(list, p, end).slice(-2).map(b => b.ms / 60000));
      return { rows, charts };
    }
    try {
      const at = (d,h,m) => +new Date(2026,9,d,h,m);
      console.log(JSON.stringify([
        sample(5, at(25,1,30), at(25,5,15)),
        sample(5, at(26,4,40), at(26,5,15)),
        sample(0, at(25,23,40), at(26,0,15)),
      ]));
    } finally { setDayStart(original); }
  `);
  const expected = (d, minutes) => ({
    rows: [[`2026-10-${d}`, 15, 15, 15, 15, true, false], [`2026-10-${d - 1}`, minutes, minutes, minutes, minutes, false, true]],
    charts: [[minutes, 15], [minutes, 15]],
  });
  assert.deepEqual(rows, [expected(25, 270), expected(26, 20), expected(26, 20)]);
});

test('Stats timeline uses a relative axis when a visible play day changes clocks', () => {
  const axes = run('Europe/Oslo', `
    import { setDayStart, timelineTicks } from './src/time.js';
    const days = [24, 25].map(d => +new Date(2026,9,d));
    setDayStart(5);
    console.log(JSON.stringify([timelineTicks(days), timelineTicks(days.slice(1))]));
    setDayStart(0);
  `);
  assert.deepEqual(axes, [['0%', '25%', '50%', '75%', '100%'], ['05', '11', '17', '23', '05']]);
});

test('activeDays counts both days on the 25-hour night', () => {
  for (const [tz, y, m, d] of [['Europe/Oslo', 2026, 10, 25], ['America/New_York', 2026, 11, 1], ['Europe/Oslo', 2026, 10, 17]]) {
    const r = run(tz, `import { activeDays } from './src/time.js'; const s = [{ start: new Date(${y}, ${m - 1}, ${d}, 22).getTime(), end: new Date(${y}, ${m - 1}, ${d + 1}, 1).getTime() }]; console.log(activeDays(s, 0, Date.UTC(2030, 0, 1)));`);
    assert.equal(r, 2, tz);
  }
});

test('dayBlocks uses the real length of the day', () => {
  const r = run('Europe/Oslo', `import { dayBlocks } from './src/time.js';
    const fall = new Date(2026, 9, 25).getTime(); const spring = new Date(2026, 2, 29).getTime(); const plain = new Date(2026, 5, 10).getTime();
    const late = dayBlocks(fall, [{ start: new Date(2026, 9, 25, 23).getTime(), end: new Date(2026, 9, 25, 23, 59).getTime() }])[0];
    const noon = (day, y, m, d) => dayBlocks(day, [{ start: new Date(y, m, d, 12).getTime(), end: new Date(y, m, d, 13).getTime() }])[0].left;
    console.log(JSON.stringify({ lateWidth: late.width, lateEnd: late.left + late.width, springNoon: noon(spring, 2026, 2, 29), plainNoon: noon(plain, 2026, 5, 10) }));`);
  assert.ok(r.lateWidth > 0.03, 'a late session on the 25-hour day is visible');
  assert.ok(r.lateEnd <= 1);
  assert.ok(Math.abs(r.springNoon - 11 / 23) < 1e-9);
  assert.equal(r.plainNoon, 0.5);
});

test('export file name uses the local date', () => {
  const code = (iso) => `import t from './electron/transfer.cjs'; console.log(JSON.stringify(t.fileName(Date.parse('${iso}'))));`;
  assert.equal(run('Europe/Oslo', code('2026-12-17T23:30:00Z')), 'atlas-2026-12-18.atlas');
  assert.equal(run('America/Los_Angeles', code('2026-12-19T07:30:00Z')), 'atlas-2026-12-18.atlas');
  assert.equal(run('UTC', code('2026-12-17T12:00:00Z')), 'atlas-2026-12-17.atlas');
});

test('goal deadlines never spill past the end of the month', () => {
  const r = run('Europe/Oslo', `import { deadlineFor } from './src/goals.js'; const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
    console.log(JSON.stringify([deadlineFor('3m', at(2026, 11, 30)), deadlineFor('6m', at(2026, 8, 31)), deadlineFor('3m', at(2027, 11, 30)), deadlineFor('3m', at(2026, 12, 18)), deadlineFor('6m', at(2026, 12, 31))]));`);
  assert.deepEqual(r, ['2027-02-28', '2027-02-28', '2028-02-29', '2027-03-18', '2027-06-30']);
});

test('rest bridges spring DST', () => {
  assert.equal(run('Europe/Oslo', `import { streak } from './src/time.js';
    const s = ${evenings(2026, 3, 28, 3)};
    console.log(streak([s[0],s[2]],s[2].end,new Set([+new Date(2026,2,29)])).current)`), 2);
});

test('heat puts both hours of the repeated autumn hour in one cell, and leaves the skipped spring hour empty', () => {
  const code = (y, m, d) => `import { heat } from './src/whenYouPlay.js'; const s = [{ game: 'g', start: new Date(${y}, ${m - 1}, ${d}, 1, 30).getTime(), end: new Date(${y}, ${m - 1}, ${d}, 4).getTime() }]; const h = heat(s); console.log(JSON.stringify({ row: h.grid[6].slice(0, 5), total: h.total }));`;
  const HOUR = 3_600_000;
  // Høst: Oslo søndag 25. oktober, kl. 02 finnes to ganger og begge ligger i samme rute
  const fall = run('Europe/Oslo', code(2026, 10, 25));
  assert.deepEqual(fall.row, [0, HOUR / 2, 2 * HOUR, HOUR, 0]);
  assert.equal(fall.total, 3.5 * HOUR);
  // Vår: Oslo søndag 29. mars, timen 02 finnes ikke
  const spring = run('Europe/Oslo', code(2026, 3, 29));
  assert.deepEqual(spring.row, [0, HOUR / 2, 0, HOUR, 0]);
  assert.equal(spring.total, 1.5 * HOUR);
});

test('rhythm puts Lord Howe half-hour DST shifts in the right hour', () => {
  const code = (y, m, d, h1, h2) => `import { rhythm } from './src/time.js';
    const g = rhythm([{ start: new Date(${y}, ${m - 1}, ${d}, ${h1}).getTime(), end: new Date(${y}, ${m - 1}, ${d}, ${h2}).getTime() }]);
    console.log(JSON.stringify(g[6].slice(0, 5).map((ms) => ms / 60000)));`;
  // 2026-10-04 02:00 -> 02:30 (clock forward 30 min): 01:00-04:00 on the wall is 2.5 real hours
  assert.deepEqual(run('Australia/Lord_Howe', code(2026, 10, 4, 1, 4)), [0, 60, 30, 60, 0]);
  // 2026-04-05 02:00 -> 01:30 (clock back 30 min): 01:00-04:00 on the wall is 3.5 real hours
  assert.deepEqual(run('Australia/Lord_Howe', code(2026, 4, 5, 1, 4)), [0, 90, 60, 60, 0]);
  // Chatham: 2026-09-27 02:45 -> 03:45 (+45 min inside the bucket). 02:40 + 20 real minutes = 5 min in hour 2, 15 in hour 3
  assert.deepEqual(run('Pacific/Chatham', `import { rhythm } from './src/time.js';
    const t = new Date(2026, 8, 27, 2, 40).getTime();
    console.log(JSON.stringify(rhythm([{ start: t, end: t + 20 * 60000 }])[6].slice(0, 5).map((ms) => ms / 60000)));`), [0, 0, 5, 15, 0]);
  assert.deepEqual(run('Europe/Oslo', code(2026, 10, 25, 1, 4)).reduce((a, b) => a + b, 0), 240);
});

test('summary previous period uses calendar dates (leap year and DST)', () => {
  const code = (tz, now, period, y, m, d, h) => `import { buckets, summary } from './src/time.js';
    const now = new Date(${now[0]}, ${now[1] - 1}, ${now[2]}, 12).getTime();
    const s = [{ start: new Date(${y}, ${m - 1}, ${d}, ${h}).getTime(), end: new Date(${y}, ${m - 1}, ${d}, ${h + 1}).getTime() }];
    const b = buckets(s, '${period}', now);
    console.log(JSON.stringify(summary(s, '${period}', b).previous / 60000));`;
  // 1Y ending in 2025: previous year is 2024 (366 days); its first hour must count
  assert.equal(run('Europe/Oslo', code('', [2025, 12, 19], '1y', 2024, 1, 1, 0)), 60);
  assert.equal(run('Europe/Oslo', code('', [2025, 12, 19], '1y', 2023, 12, 31, 23)), 0);
  // 7D across the fall-back night: the hour before the previous week's calendar start is not in it
  assert.equal(run('Europe/Oslo', code('', [2026, 10, 28], '7d', 2026, 10, 14, 23)), 0);
  assert.equal(run('Europe/Oslo', code('', [2026, 10, 28], '7d', 2026, 10, 15, 0)), 60);
});

test('7D/30D/90D windows compute each local midnight separately (Santiago, midnight skipped on 6 Sep 2026)', () => {
  const code = `import { buckets, periodFrom, playedLast, summary } from './src/time.js';
    const now = new Date(2026, 8, 6, 12).getTime(); // the day starting at 01:00
    const s = [{ start: new Date(2026, 7, 31, 0, 15).getTime(), end: new Date(2026, 7, 31, 0, 45).getTime() }];
    const b = buckets(s, '7d', now);
    console.log(JSON.stringify({
      first: b[0].from === new Date(2026, 7, 31).getTime(), bars: b.every((x, i) => i === 0 || x.from === b[i - 1].to),
      ms: b[0].ms / 60000, from: periodFrom('7d', now) === new Date(2026, 7, 31).getTime(),
      played: playedLast(s, 7, now) / 60000, total: summary(s, '7d', b).total / 60000,
      from30: periodFrom('30d', now) === new Date(2026, 7, 8).getTime(),
    }));`;
  assert.deepEqual(run('America/Santiago', code), { first: true, bars: true, ms: 30, from: true, played: 30, total: 30, from30: true });
});

test('nextClockChange: Oslo spring and autumn, New York, Tokyo, and nothing beyond 14 days (spec 194)', () => {
  const code = (y, m, d, days = 14) => `import { nextClockChange } from './src/time.js'; const c = nextClockChange(new Date(${y}, ${m - 1}, ${d}, 12).getTime(), ${days}); console.log(JSON.stringify(c && { minutes: c.minutes, day: new Date(c.day).getDate(), month: new Date(c.day).getMonth() + 1 }));`;
  assert.deepEqual(run('Europe/Oslo', code(2027, 3, 20)), { minutes: 60, day: 28, month: 3 });
  assert.deepEqual(run('Europe/Oslo', code(2026, 10, 20)), { minutes: -60, day: 25, month: 10 });
  assert.deepEqual(run('America/New_York', code(2027, 3, 10)), { minutes: 60, day: 14, month: 3 });
  assert.deepEqual(run('America/New_York', code(2026, 10, 30)), { minutes: -60, day: 1, month: 11 });
  assert.equal(run('Asia/Tokyo', code(2027, 3, 20)), null);
  assert.equal(run('Europe/Oslo', code(2027, 3, 1)), null, '27 days ahead is outside the window');
  assert.equal(run('Europe/Oslo', code(2027, 3, 13)), null, 'the change on the 28th at 02:00 is more than 14 days from the 13th at 12:00');
  assert.deepEqual(run('Australia/Lord_Howe', code(2026, 10, 1)), { minutes: 30, day: 4, month: 10 });
});

test('playDay and daily on the 23 and 25 hour days (spec 194)', () => {
  const code = (y, m, d) => `import { setDayStart, playDay, daily, dayBlocks } from './src/time.js'; setDayStart(4);
    const s = [{ game: 'g', start: new Date(${y}, ${m - 1}, ${d}, 1).getTime(), end: new Date(${y}, ${m - 1}, ${d + 1}, 6).getTime() }];
    const days = [...daily(s)].map(([k, v]) => [new Date(k).getDate(), v.ms / 3600000]);
    const b = dayBlocks(new Date(${y}, ${m - 1}, ${d}).getTime(), [{ start: new Date(${y}, ${m - 1}, ${d}, 4).getTime(), end: new Date(${y}, ${m - 1}, ${d}, 5).getTime() }]);
    console.log(JSON.stringify({ days, left: b[0].left, width: Math.round(b[0].width * 1000) / 1000, pd: new Date(playDay(new Date(${y}, ${m - 1}, ${d}, 3).getTime())).getDate() }));`;
  const spring = run('Europe/Oslo', code(2027, 3, 28)); // 23 hour day
  assert.deepEqual(spring.days, [[27, 2], [28, 24], [29, 2]]); // the 23 hour calendar day is still a 24 hour play day: 04:00 to 04:00
  assert.equal(spring.pd, 27);
  assert.equal(spring.left, 0);
  const autumn = run('Europe/Oslo', code(2026, 10, 25)); // 25 hour day
  assert.equal(autumn.days.reduce((n, [, h]) => n + h, 0), 30); // 01:00 on the 25th to 06:00 on the 26th is 30 hours
  assert.equal(autumn.pd, 24);
});

test('movedResets lists only games with reset data (spec 194)', () => {
  const code = `import { nextClockChange } from './src/time.js'; import { movedResets } from './src/serverClocks.js';
    const c = nextClockChange(new Date(2027, 2, 20, 12).getTime(), 14);
    const eu = { reset: { hour: 4, utcOffset: 1 } };
    const m = movedResets([{ id: 'a', name: 'A', checklist: eu }, { id: 'b', name: 'B' }, { id: 'c', name: 'C', resets: [{ name: 'X', monthly: 1, at: '04:00 UTC+1' }] }, { id: 'd', name: 'D', checklist: { reset: { hour: 4, utcOffset: 2 } } }], c);
    console.log(JSON.stringify(m));`;
  assert.deepEqual(run('Europe/Oslo', code), [{ id: 'a', name: 'A', from: '04:00', to: '05:00' }, { id: 'd', name: 'D', from: '03:00', to: '04:00' }]);
  assert.deepEqual(run('Asia/Tokyo', code), []);
});
