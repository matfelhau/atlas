const { test } = require('node:test');
const assert = require('node:assert/strict');
const W = require('../electron/walletlog.cjs');
const { MAX_WALLET } = require('../electron/pulls.cjs');

const NOW = Date.UTC(2026, 11, 18, 12);
const DAY = 86400000;
const r = (over = {}) => ({ at: NOW - 1000, currency: 1600, items: 2, src: 'manual', ...over });

test('a valid reading is kept', () => {
  assert.deepEqual(W.cleanReading(r(), NOW), r());
  assert.deepEqual(W.cleanReading(r({ src: 'scan' }), NOW).src, 'scan');
});

test('bad readings are rejected', () => {
  for (const bad of [r({ currency: -1 }), r({ currency: 1.5 }), r({ items: 0.2 }), r({ currency: MAX_WALLET + 1 }), r({ at: NOW + 6 * 60000 }), r({ at: 0 }), r({ at: NaN }), r({ src: 'guess' }), r({ currency: '5' }), r({ currency: undefined, items: undefined }), null, [], 'x']) {
    assert.equal(W.cleanReading(bad, NOW), null, JSON.stringify(bad));
  }
  assert.ok(W.cleanReading(r({ at: NOW + 4 * 60000 }), NOW), 'up to 5 minutes ahead is fine');
});

test('only currency set gives items 0 and the other way round', () => {
  assert.deepEqual(W.cleanReading({ at: NOW, currency: 900, src: 'manual' }, NOW), { at: NOW, currency: 900, items: 0, src: 'manual' });
  assert.deepEqual(W.cleanReading({ at: NOW, items: 3, src: 'manual' }, NOW), { at: NOW, currency: 0, items: 3, src: 'manual' });
});

test('cleanLog sorts, drops bad rows, caps at 400 newest and drops readings older than 730 days', () => {
  assert.deepEqual(W.cleanLog('x', NOW), []);
  const sorted = W.cleanLog([r({ at: NOW - 2000 }), r({ at: NOW - 5000 }), { bad: 1 }], NOW);
  assert.deepEqual(sorted.map((x) => x.at), [NOW - 5000, NOW - 2000]);
  const many = Array.from({ length: 450 }, (_, i) => r({ at: NOW - (450 - i) * 60000 }));
  const out = W.cleanLog(many, NOW);
  assert.equal(out.length, 400);
  assert.equal(out[399].at, many[449].at);
  assert.equal(out[0].at, many[50].at);
  const old = W.cleanLog([r({ at: NOW - 731 * DAY }), r({ at: NOW - 729 * DAY })], NOW);
  assert.equal(old.length, 1);
});

test('appendReading adds a reading and creates the list for an unknown game', () => {
  const next = W.appendReading({}, 'genshin', { currency: 1600 }, 'manual', NOW);
  assert.deepEqual(next, { genshin: [{ at: NOW, currency: 1600, items: 0, src: 'manual' }] });
  const more = W.appendReading(next, 'hsr', { items: 4 }, 'manual', NOW + DAY);
  assert.equal(more.hsr.length, 1);
  assert.equal(more.genshin.length, 1);
});

test('appendReading keeps order and does not touch the old object', () => {
  const all = { genshin: [r({ at: NOW - 3 * DAY, currency: 100 })] };
  const next = W.appendReading(all, 'genshin', { currency: 200, items: 1 }, 'manual', NOW);
  assert.deepEqual(next.genshin.map((x) => x.currency), [100, 200]);
  assert.equal(all.genshin.length, 1);
});

test('the same wallet as the last reading is not appended', () => {
  const all = { genshin: [r({ at: NOW - DAY, currency: 500, items: 1 })] };
  assert.equal(W.appendReading(all, 'genshin', { currency: 500, items: 1 }, 'manual', NOW), all);
  assert.equal(W.appendReading(all, 'genshin', { currency: 500 }, 'manual', NOW) === all, false, 'items 0 is a change from 1');
});

test('a save within 10 minutes replaces the last reading', () => {
  const all = { genshin: [r({ at: NOW - 3 * DAY, currency: 100 }), r({ at: NOW - 9 * 60000, currency: 1000 })] };
  const next = W.appendReading(all, 'genshin', { currency: 1600, items: 2 }, 'manual', NOW);
  assert.deepEqual(next.genshin.map((x) => x.currency), [100, 1600]);
  assert.equal(next.genshin[1].at, NOW);
  const later = W.appendReading(all, 'genshin', { currency: 1600, items: 2 }, 'manual', NOW + 2 * 60000);
  assert.equal(later.genshin.length, 3, '11 minutes after the last is a new reading');
  const apart = W.appendReading({ genshin: [r({ at: NOW - 11 * 60000, currency: 1000 })] }, 'genshin', { currency: 1600 }, 'manual', NOW);
  assert.equal(apart.genshin.length, 2, '11 minutes apart is a new reading');
});

test('a missing wallet returns the same object', () => {
  const all = { genshin: [r()] };
  assert.equal(W.appendReading(all, 'genshin', undefined, 'manual', NOW), all);
  assert.equal(W.appendReading(all, 'genshin', {}, 'manual', NOW), all);
  assert.equal(W.appendReading(all, 'genshin', { currency: -4 }, 'manual', NOW), all);
});

test('a non-object log is treated as an empty one', () => {
  for (const bad of [null, undefined, [], 'x', 5]) {
    assert.deepEqual(W.appendReading(bad, 'genshin', { currency: 5 }, 'manual', NOW), { genshin: [{ at: NOW, currency: 5, items: 0, src: 'manual' }] });
    assert.deepEqual(W.readLog(bad, 'genshin', NOW), []);
  }
});

test('readLog returns the cleaned list for one game', () => {
  assert.deepEqual(W.readLog({ genshin: [r({ currency: -3 }), r()] }, 'genshin', NOW), [r()]);
  assert.deepEqual(W.readLog({ genshin: [r()] }, 'hsr', NOW), []);
});
