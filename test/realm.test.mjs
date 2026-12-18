import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coinsNow, shopRows, rateFor, STALE } from '../src/realm.js';

const H = 3600e3;
const NOW = Date.UTC(2026, 11, 18, 12, 0);
const entry = (o = {}) => ({ value: 2140, cap: 2400, rank: 8, at: NOW - 2 * H, ...o });
const cfg = { ranks: { 8: { perHour: 10 }, 7: { perHour: null } } };
const reset = { hour: 4, utcOffset: 1 };

test('never scanned gives Unknown with no numbers', () => {
  for (const e of [undefined, null, {}, { value: 'x', cap: 2400, at: 1 }, { value: 5, cap: 0, at: 1 }]) {
    const c = coinsNow(e, NOW, cfg);
    assert.equal(c.state, 'unknown');
    assert.equal(c.value, null);
    assert.equal(c.cap, null);
    assert.equal(c.text, 'Open Serenitea Pot in game to read your coins.');
  }
});

test('exact when the rank has no confirmed rate', () => {
  const c = coinsNow(entry({ rank: 7 }), NOW, cfg);
  assert.equal(c.state, 'exact');
  assert.equal(c.exact, true);
  assert.equal(c.value, 2140);
  assert.match(c.text, /^Seen /);
  assert.equal(c.full, '');
});

test('rank missing or no table gives no estimate', () => {
  assert.equal(coinsNow(entry({ rank: null }), NOW, cfg).state, 'exact');
  assert.equal(coinsNow(entry(), NOW, undefined).state, 'exact');
  assert.equal(coinsNow(entry({ rank: 99 }), NOW, cfg).state, 'exact');
  assert.equal(rateFor(cfg, 8), 10);
  assert.equal(rateFor(cfg, 7), null);
  assert.equal(rateFor({ ranks: { 8: { perHour: -1 } } }, 8), null);
  assert.equal(rateFor(cfg, null), null);
});

test('estimate adds whole regenerated points since the scan and says estimate', () => {
  const c = coinsNow(entry(), NOW, cfg); // 2 hours at 10 per hour = 20 coins (one per 6 minutes)
  assert.equal(c.state, 'estimate');
  assert.equal(c.exact, false);
  assert.equal(c.value, 2160);
  assert.match(c.text, /^About 2.160 now, estimate from trust rank 8\. Seen /);
  assert.match(c.full, /^Full /);
  // Partial points do not count: 5 minutes is not yet a point.
  assert.equal(coinsNow(entry({ at: NOW - 5 * 60_000 }), NOW, cfg).value, 2140);
});

test('the estimate is capped at the scanned cap and says full since', () => {
  const c = coinsNow(entry({ at: NOW - 40 * H }), NOW, cfg);
  assert.equal(c.value, 2400);
  assert.equal(c.cap, 2400);
  assert.match(c.full, /^Full since (Today|Yesterday|\w{3}) \d\d:\d\d$/);
});

test('a value never shows above the cap even if stored wrongly', () => {
  assert.equal(coinsNow(entry({ value: 3000, rank: null }), NOW, cfg).value, 2400);
});

test('full without a rate says seen full', () => {
  const c = coinsNow(entry({ value: 2400, rank: null }), NOW, cfg);
  assert.match(c.full, /^Seen full /);
  assert.equal(coinsNow(entry({ value: 2400 }), NOW, cfg).value, 2400);
});

test('a scan lower than the old estimate replaces it (coins collected)', () => {
  const before = coinsNow(entry({ at: NOW - 40 * H }), NOW, cfg);
  const after = coinsNow(entry({ value: 100, at: NOW - 60_000 }), NOW, cfg);
  assert.ok(after.value < before.value);
  assert.equal(after.value, 100);
});

test('stale after 7 days: last seen, no estimate', () => {
  const fresh = coinsNow(entry({ at: NOW - STALE }), NOW, cfg);
  assert.equal(fresh.state, 'estimate', 'exactly 7 days is still fresh');
  const c = coinsNow(entry({ at: NOW - STALE - 60_000 }), NOW, cfg);
  assert.equal(c.state, 'stale');
  assert.equal(c.value, 2140);
  assert.equal(c.full, '');
  assert.match(c.text, /^Last seen \d{1,2} \w{3}, open the teapot to refresh\.$/);
});

const items = [{ name: 'Fresh Fish', qty: 10, soldOut: false }, { name: 'Mystic Ore', qty: null, soldOut: true }];

test('shopRows: same week gives bought and not bought', () => {
  const rows = shopRows({ week: '2026-12-14', items }, NOW, reset);
  assert.deepEqual(rows, [{ name: 'Fresh Fish', qty: 10, state: 'not' }, { name: 'Mystic Ore', qty: null, state: 'bought' }]);
});

test('shopRows: an older week gives old rows only', () => {
  const rows = shopRows({ week: '2026-12-07', items }, NOW, reset);
  assert.deepEqual(rows.map((r) => r.state), ['old', 'old']);
  assert.deepEqual(rows.map((r) => r.name), ['Fresh Fish', 'Mystic Ore']);
});

test('shopRows: the week changes Monday 04:00 UTC+1 (03:00 UTC)', () => {
  const e = { week: '2026-12-07', items };
  const before = Date.UTC(2026, 11, 14, 2, 59);
  const after = Date.UTC(2026, 11, 14, 3, 0);
  assert.equal(shopRows(e, before, reset)[0].state, 'not', 'one minute before the reset it is still last week');
  assert.equal(shopRows(e, after, reset)[0].state, 'old', 'at the reset the list is old');
  assert.equal(shopRows({ week: '2026-12-14', items }, after, reset)[0].state, 'not');
  assert.equal(shopRows({ week: '2026-12-14', items }, before, reset)[0].state, 'old', 'a list from next week is not valid either');
});

test('shopRows: no entry, bad entry or bad reset', () => {
  assert.deepEqual(shopRows(undefined, NOW, reset), []);
  assert.deepEqual(shopRows({ week: 'x' }, NOW, reset), []);
  assert.equal(shopRows({ week: '2026-12-14', items }, NOW, undefined)[0].state, 'old');
});
