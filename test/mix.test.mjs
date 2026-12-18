import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mix, median, trend } from '../src/mix.js';

const MIN = 60_000;
const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 17, 12);
const at = (daysAgo, len) => ({ game: 'g', start: now - daysAgo * DAY, end: now - daysAgo * DAY + len });

test('thresholds: 19:59 short, 20:00 normal, 90:00 normal, 90:01 long', () => {
  const m = mix([at(1, 20 * MIN - 1000), at(2, 20 * MIN), at(3, 90 * MIN), at(4, 90 * MIN + 1000)], now);
  assert.deepEqual(m.n, { short: 1, normal: 2, long: 1 });
  assert.equal(m.short, 0.25);
  assert.equal(m.total, 4);
});

test('median odd, even and empty', () => {
  assert.equal(median([30, 10, 20]), 20);
  assert.equal(median([40, 10, 20, 30]), 25);
  assert.equal(median([]), 0);
  assert.equal(median(undefined), 0);
});

test('empty input gives zero shares and no trend', () => {
  const m = mix([], now);
  assert.equal(m.total, 0);
  assert.equal(m.short + m.normal + m.long, 0);
  assert.equal(m.median, 0);
  assert.equal(m.trend, null);
  assert.equal(mix(null, now).total, 0);
});

test('12-week edge: session starting before the edge is out, exactly on it is in', () => {
  const edge = 12 * 7;
  const m = mix([at(edge + 0.01, 30 * MIN), at(edge, 30 * MIN), at(1, 30 * MIN)], now);
  assert.equal(m.total, 2);
  assert.equal(mix([at(edge + 3, 30 * MIN)], now, 12).total, 0);
});

test('active session without end and bad sessions are ignored', () => {
  const m = mix([{ game: 'g', start: now - DAY }, { start: now - DAY, end: now - DAY }, { start: NaN, end: 5 }, at(1, 30 * MIN)], now);
  assert.equal(m.total, 1);
  assert.equal(m.median, 30 * MIN);
});

test('trend says Mostly dailies now when short share grows a lot', () => {
  const old = [1, 2, 3].map((i) => at(70 + i, 60 * MIN));
  const recent = [1, 2, 3, 4].map((i) => at(i, 10 * MIN));
  assert.equal(mix([...old, ...recent], now).trend, 'Mostly dailies now');
});

test('trend: deep dives, longer sessions, steady and too little data', () => {
  const s = (d, len, n) => Array.from({ length: n }, (_, i) => at(d + i, len));
  assert.equal(mix([...s(60, 60 * MIN, 3), ...s(1, 120 * MIN, 3)], now).trend, 'More deep dives');
  assert.equal(mix([...s(60, 10 * MIN, 3), ...s(1, 60 * MIN, 3)], now).trend, 'Longer sessions');
  assert.equal(mix([...s(60, 60 * MIN, 3), ...s(1, 60 * MIN, 3)], now).trend, 'Steady');
  assert.equal(mix([...s(60, 60 * MIN, 2), ...s(1, 10 * MIN, 5)], now).trend, null);
});

test('trend helper needs both halves', () => {
  const z = { total: 0, short: 0, long: 0 };
  assert.equal(trend(z, z), null);
});
