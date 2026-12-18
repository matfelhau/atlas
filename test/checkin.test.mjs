import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkinRow, rows, applyCheckin } from '../src/checkin.js';

const reset = { hour: 0, utcOffset: 8 };
const genshin = { id: 'genshin', short: 'Genshin', checkin: { name: 'HoYoLAB daily check-in', url: null, reset } };
const hsr = { id: 'hsr', short: 'HSR', checkin: { name: 'HoYoLAB daily check-in', url: 'https://act.hoyolab.com/x', reset } };
const nte = { id: 'nte', short: 'NTE' };
// 2026-12-18 12:00 UTC = 20:00 on the 18th at UTC+8.
const NOW = Date.UTC(2026, 11, 18, 12);
const d = (n) => `2026-12-${String(n).padStart(2, '0')}`;

test('checkinRow: not done and done', () => {
  const open = checkinRow(genshin, { since: d(1), days: [d(1)] }, NOW);
  assert.equal(open.today, d(18));
  assert.equal(open.done, false);
  assert.equal(open.name, 'HoYoLAB daily check-in');
  assert.equal(open.url, null);
  assert.equal(checkinRow(hsr, { since: d(1), days: [d(18)] }, NOW).done, true);
  assert.equal(checkinRow(hsr, { since: d(1), days: [d(18)] }, NOW).url, 'https://act.hoyolab.com/x');
});

test('marked counts only the current month and a new month starts at 0', () => {
  const e = { since: '2026-11-20', days: ['2026-11-20', '2026-11-30', d(1), d(2), d(18)] };
  assert.equal(checkinRow(genshin, e, NOW).marked, 3);
  // 2026-12-31 20:00 UTC is already 2027-01-01 04:00 at UTC+8: January has no marked days yet.
  const jan = checkinRow(genshin, e, Date.UTC(2026, 11, 31, 20));
  assert.equal(jan.today, '2027-01-01');
  assert.equal(jan.marked, 0);
  assert.equal(jan.missed, 0 + 0, 'only today is in the month so far and today is never missed');
});

test('missed with since mid-month counts only days from since up to yesterday', () => {
  const r = checkinRow(genshin, { since: d(10), days: [d(10), d(11), d(14), d(18)] }, NOW);
  assert.equal(r.missed, 5, '12, 13, 15, 16, 17');
  assert.equal(checkinRow(genshin, { since: d(10), days: [d(10)] }, NOW).missed, 7, '11 to 17');
});

test('missed with since in an earlier month counts from the first day of this month', () => {
  const r = checkinRow(genshin, { since: '2026-10-05', days: ['2026-10-05', d(1), d(2), d(3), d(17)] }, NOW);
  assert.equal(r.missed, 13, 'days 4 to 16 are open, 17 is marked');
});

test('missed is null without an entry or without since, and today is never counted as missed', () => {
  assert.equal(checkinRow(genshin, undefined, NOW).missed, null);
  assert.equal(checkinRow(genshin, null, NOW).missed, null);
  assert.equal(checkinRow(genshin, { days: [d(1)] }, NOW).missed, null);
  assert.equal(checkinRow(genshin, undefined, NOW).marked, 0);
  assert.equal(checkinRow(genshin, undefined, NOW).done, false);
  assert.equal(checkinRow(genshin, { since: d(18), days: [] }, NOW).missed, 0, 'since today: nothing missed yet');
  assert.equal(checkinRow(genshin, { since: d(1), days: [d(1)] }, Date.UTC(2026, 11, 1, 3)).missed, 0, 'first day of the month');
});

test('since after today (clock moved back) gives no missed days', () => {
  assert.equal(checkinRow(genshin, { since: d(25), days: [d(25)] }, NOW).missed, 0);
});

test('resetAt is the next 00:00 UTC+8', () => {
  // The day ends at 16:00 UTC on the 18th.
  assert.equal(checkinRow(genshin, undefined, NOW).resetAt, Date.UTC(2026, 11, 18, 16));
  assert.equal(checkinRow(genshin, undefined, Date.UTC(2026, 11, 18, 16)).resetAt, Date.UTC(2026, 11, 19, 16));
  assert.equal(checkinRow(genshin, undefined, Date.UTC(2026, 11, 18, 15, 59)).resetAt, Date.UTC(2026, 11, 18, 16));
});

test('the row is open again after the reset and yesterday counts as missed only if not marked', () => {
  const e = { since: d(1), days: [d(1), d(18)] };
  const before = checkinRow(genshin, e, Date.UTC(2026, 11, 18, 15, 59));
  const after = checkinRow(genshin, e, Date.UTC(2026, 11, 18, 16));
  assert.equal(before.done, true);
  assert.equal(after.done, false);
  assert.equal(after.today, d(19));
  assert.equal(after.missed, 16, 'days 2 to 17 are open, 1 and 18 are marked');
  const marked = checkinRow(genshin, { since: d(1), days: [d(1), d(2), d(18)] }, Date.UTC(2026, 11, 18, 16));
  assert.equal(marked.missed, 15);
});

test('rows skips games without checkin and keeps game order', () => {
  const list = rows([hsr, nte, genshin], { genshin: { since: d(1), days: [d(1)] } }, NOW);
  assert.deepEqual(list.map((r) => r.game.id), ['hsr', 'genshin']);
  assert.equal(list[1].marked, 1);
  assert.deepEqual(rows([nte], {}, NOW), []);
  assert.deepEqual(rows(null, null, NOW), []);
});

test('the shared store functions are re-exported', () => {
  assert.deepEqual(applyCheckin({}, [genshin], 'genshin', true, NOW).genshin.days, [d(18)]);
});
