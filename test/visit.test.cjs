// Sist åpnet (electron/visit.cjs) og lagring i store. Idé 44.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const V = require('../electron/visit.cjs');
const Store = require('../electron/store.cjs');

const T = 1_800_000_000_000;
const H = 3_600_000;

test('readVisit: junk gives empty, bad numbers become 0, last never after current', () => {
  for (const bad of [undefined, null, 5, 'x', [], { last: 'a', current: NaN }]) assert.deepEqual(V.readVisit(bad), V.emptyVisit());
  assert.deepEqual(V.readVisit({ last: T, current: T - 1 }), { last: 0, current: T - 1 });
  assert.deepEqual(V.readVisit({ last: -5, current: T }), { last: 0, current: T });
  assert.deepEqual(V.readVisit({ last: T - H, current: T, extra: 1 }), { last: T - H, current: T });
});

test('startVisit: first launch has no last time', () => {
  assert.deepEqual(V.startVisit(undefined, T), { last: 0, current: T });
});

test('startVisit: a later launch moves current into last', () => {
  assert.deepEqual(V.startVisit({ last: 0, current: T - 5 * H }, T), { last: T - 5 * H, current: T });
  assert.deepEqual(V.startVisit({ last: T - 50 * H, current: T - 5 * H }, T), { last: T - 5 * H, current: T });
});

test('startVisit: a quick restart keeps the previous last time', () => {
  const v = { last: T - 9 * H, current: T - 10 * 60_000 };
  assert.deepEqual(V.startVisit(v, T), { last: T - 9 * H, current: T });
  assert.deepEqual(V.startVisit(v, T - 10 * 60_000 + V.SAME_VISIT), { last: T - 10 * 60_000, current: T - 10 * 60_000 + V.SAME_VISIT });
});

test('startVisit: clock set back never gives a last time in the future; bad now changes nothing', () => {
  const r = V.startVisit({ last: T - H, current: T }, T - 3 * H);
  assert.deepEqual(r, { last: T - 3 * H, current: T - 3 * H });
  assert.deepEqual(V.startVisit({ last: 1, current: T }, NaN), { last: 1, current: T });
  assert.deepEqual(V.startVisit({ last: 1, current: T }, 0), { last: 1, current: T });
});

test('store has a visit key and round-trips it through a flush and reload', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const a = new Store(dir);
  assert.deepEqual(V.readVisit(a.data.visit), V.emptyVisit());
  a.data.visit = V.startVisit(a.data.visit, T);
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(b.data.visit, { last: 0, current: T });
  b.data.visit = V.startVisit(b.data.visit, T + 5 * H);
  b.flush();
  assert.deepEqual(new Store(dir).data.visit, { last: T, current: T + 5 * H });
});
