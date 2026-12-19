// Regresjon (#154, Codex): sommertid i Europe/Oslo og avrunding av strekk. Kjøres i egne prosesser med TZ satt (som dst.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (code) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { parseClock, played, checkRanges } from './src/away.js'; const p = (t) => new Date(t).toISOString(); ${code}`], { cwd: root, env: { ...process.env, TZ: 'Europe/Oslo' }, encoding: 'utf8' }));

test('02:15 does not exist on 2026-03-29 in Oslo: rejected, not moved to 03:15', () => {
  const r = run(`const s = { game: 'g', start: new Date(2026, 2, 29, 1, 30).getTime(), end: new Date(2026, 2, 29, 3, 45).getTime() };
    console.log(JSON.stringify({ gap: parseClock(s, '02:15'), after: p(parseClock(s, '03:15')), before: p(parseClock(s, '01:45')) }));`);
  assert.equal(r.gap, null);
  assert.equal(r.after, '2026-03-29T01:15:00.000Z'); // 03:15 CEST
  assert.equal(r.before, '2026-03-29T00:45:00.000Z');
});

test('2026-10-25: 02:20 to 02:40 is allowed when the session starts in the second 02:xx hour', () => {
  const r = run(`const start = Date.UTC(2026, 9, 25, 1, 5), end = Date.UTC(2026, 9, 25, 2, 30); // 02:05 CET (second pass) to 03:30
    const s = { game: 'g', start, end };
    const a = parseClock(s, '02:20'), b = parseClock(s, '02:40');
    console.log(JSON.stringify({ a: p(a), b: p(b), kept: played(s, checkRanges(s, [{ from: a, to: b }]).ranges) }));`);
  assert.equal(r.a, '2026-10-25T01:20:00.000Z'); // second occurrence, CET
  assert.equal(r.b, '2026-10-25T01:40:00.000Z');
  assert.equal(r.kept, (85 - 20) * 60_000);
});

test('2026-10-25: a session starting in the first 02:xx hour reads 02:20 as the first occurrence', () => {
  const r = run(`const s = { game: 'g', start: Date.UTC(2026, 9, 24, 23, 50), end: Date.UTC(2026, 9, 25, 2, 0) };
    console.log(JSON.stringify(p(parseClock(s, '02:20'))));`);
  assert.equal(r, '2026-10-25T00:20:00.000Z'); // 02:20 CEST
});

test('a session starting 17:40:45: away 17:41 to 17:42 deducts 60 seconds, and cleaning again changes nothing', () => {
  const r = run(`const start = new Date(2026, 11, 17, 17, 40, 45).getTime(), s = { game: 'g', start, end: start + 3_600_000 };
    const ranges = checkRanges(s, [{ from: parseClock(s, '17:41'), to: parseClock(s, '17:42') }]).ranges;
    const again = checkRanges(s, ranges).ranges;
    const whole = checkRanges(s, [{ from: start, to: start + 75_000 }]).ranges;
    console.log(JSON.stringify({ away: ranges[0].to - ranges[0].from, same: JSON.stringify(ranges) === JSON.stringify(again), lost: s.end - s.start - played(s, ranges), wholeAway: whole[0].to - whole[0].from, wholeAgain: JSON.stringify(checkRanges(s, whole).ranges) === JSON.stringify(whole) }));`);
  assert.deepEqual(r, { away: 60_000, same: true, lost: 60_000, wholeAway: 75_000, wholeAgain: true });
});
