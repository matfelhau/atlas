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
