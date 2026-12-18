// Resin log validation (electron/resinlog.cjs): shared by main and the renderer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../electron/resinlog.cjs');

const now = 1_800_000_000_000;
const MIN = 60_000;
const DAY = 86_400_000;
const G = [{ id: 'genshin', stamina: { name: 'Original Resin', max: 200, minutes: 8 } }, { id: 'nostam' }];
const r = (at, value, src = 'scan') => ({ at, value, src });

test('cleanLog drops invalid, future and over-cap readings and keeps order', () => {
  const raw = [
    r(now - 3 * MIN, 50), r(now - 2 * DAY, 10), 'x', null, { at: now - MIN },
    r(now - 5 * MIN, 201), r(now - 5 * MIN, -1), r(now - 5 * MIN, 1.5), r(now - 5 * MIN, 20, 'guess'),
    r(now + 10 * MIN, 30), r(NaN, 30), r(0, 30), r(now - 4 * DAY, 100),
  ];
  assert.deepEqual(R.cleanLog(raw, 200, now), [r(now - 4 * DAY, 100), r(now - 2 * DAY, 10), r(now - 3 * MIN, 50)]);
  assert.deepEqual(R.cleanLog('nope', 200, now), []);
  assert.deepEqual(R.cleanLog([r(now, 1)], 0, now), []);
});

test('a little clock skew is fine, 5 minutes and more ahead is dropped', () => {
  assert.equal(R.cleanLog([r(now + 4 * MIN, 10)], 200, now).length, 1);
  assert.equal(R.cleanLog([r(now + 6 * MIN, 10)], 200, now).length, 0);
});

test('duplicates within 60 s with the same value are dropped, others kept', () => {
  const out = R.cleanLog([r(now - 10 * MIN, 50), r(now - 10 * MIN + 30_000, 50, 'manual'), r(now - 10 * MIN + 40_000, 51), r(now - 8 * MIN, 50), r(now - 8 * MIN + 61_000, 50)], 200, now);
  assert.deepEqual(out.map((x) => [x.at - (now - 10 * MIN), x.value]), [[0, 50], [40_000, 51], [2 * MIN, 50], [2 * MIN + 61_000, 50]]);
});

test('readings older than 120 days are pruned and at most 600 kept (the newest)', () => {
  assert.equal(R.cleanLog([r(now - 121 * DAY, 10), r(now - 119 * DAY, 10)], 200, now).length, 1);
  const many = Array.from({ length: 700 }, (_, i) => r(now - (700 - i) * 10 * MIN, i % 200));
  const out = R.cleanLog(many, 200, now);
  assert.equal(out.length, 600);
  assert.equal(out[0].at, many[100].at);
});

test('appendReading adds to one game, keeps order, and does not change the input', () => {
  const all = { genshin: [r(now - 2 * DAY, 10)], other: [] };
  const before = JSON.stringify(all);
  const out = R.appendReading(all, G, 'genshin', r(now - DAY, 40, 'manual'), now);
  assert.deepEqual(out.genshin.map((x) => x.value), [10, 40]);
  assert.deepEqual(out.other, []);
  assert.equal(JSON.stringify(all), before);
  const older = R.appendReading(all, G, 'genshin', r(now - 3 * DAY, 5), now);
  assert.deepEqual(older.genshin.map((x) => x.value), [5, 10]);
  assert.deepEqual(R.appendReading(undefined, G, 'genshin', r(now, 5), now), { genshin: [r(now, 5)] });
});

test('appendReading ignores games without stamina, unknown games and bad readings', () => {
  assert.equal(R.appendReading({}, G, 'nostam', r(now, 5), now), null);
  assert.equal(R.appendReading({}, G, 'unknown', r(now, 5), now), null);
  assert.equal(R.appendReading({}, G, 7, r(now, 5), now), null);
  assert.equal(R.appendReading({}, G, 'genshin', r(now, 201), now), null);
  assert.equal(R.appendReading({}, G, 'genshin', r(now + DAY, 5), now), null);
  assert.equal(R.appendReading({}, G, 'genshin', null, now), null);
  assert.equal(R.appendReading({}, null, 'genshin', r(now, 5), now), null);
});

test('readLog cleans every game and drops games without stamina', () => {
  const out = R.readLog({ genshin: [r(now - MIN, 5), r(now - MIN, 999)], nostam: [r(now - MIN, 5)] }, G, now);
  assert.deepEqual(out, { genshin: [r(now - MIN, 5)] });
  assert.deepEqual(R.readLog(null, G, now), {});
});

test('setManual: a typed value is saved and logged as a manual reading', () => {
  const res = R.setManual({}, G, 'genshin', { value: 120, at: now - MIN }, now);
  assert.deepEqual(res.stamina, { genshin: { value: 120, at: now - MIN } });
  assert.deepEqual(res.resinLog, { genshin: [r(now - MIN, 120, 'manual')] });
});

test('setManual: clearing removes the value but keeps the history', () => {
  const data = { stamina: { genshin: { value: 120, at: now - MIN } }, resinLog: { genshin: [r(now - MIN, 120, 'manual')] } };
  const res = R.setManual(data, G, 'genshin', null, now);
  assert.deepEqual(res.stamina, {});
  assert.deepEqual(res.resinLog, data.resinLog);
  assert.equal(R.setManual({}, G, 'genshin', undefined, now).resinLog, undefined);
});

test('setManual: games without stamina, unknown games and bad values change nothing', () => {
  assert.equal(R.setManual({}, G, 'nostam', { value: 5, at: now }, now), null);
  assert.equal(R.setManual({}, G, 'nope', { value: 5, at: now }, now), null);
  assert.equal(R.setManual({}, G, 'genshin', { value: 201, at: now }, now), null);
  assert.equal(R.setManual({}, G, 'genshin', { value: 5, at: now + DAY }, now), null);
});
