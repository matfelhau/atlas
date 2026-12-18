const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../electron/checkin.cjs');

const reset = { hour: 0, utcOffset: 8 };
const games = [{ id: 'genshin', checkin: { name: 'HoYoLAB daily check-in', url: null, reset } }, { id: 'hsr', checkin: { name: 'HoYoLAB daily check-in', url: null, reset } }, { id: 'nte' }];
// 2026-12-18 12:00 UTC is 20:00 on the 18th at UTC+8.
const NOON = Date.UTC(2026, 11, 18, 12);
const bad = (why) => { throw new Error(why); };
const cfg = (o = {}) => ({ name: 'HoYoLAB daily check-in', url: null, reset, ...o });

test('validateConfig accepts url null and an official https address', () => {
  assert.doesNotThrow(() => C.validateConfig(cfg(), bad));
  assert.doesNotThrow(() => C.validateConfig(cfg({ url: 'https://act.hoyolab.com/ys/event/signin-sea-v3/index.html' }), bad));
  assert.doesNotThrow(() => C.validateConfig(cfg({ url: 'https://sg-public-api.hoyoverse.com/x' }), bad));
  assert.doesNotThrow(() => C.validateConfig(cfg({ url: 'https://hoyolab.com/' }), bad));
});

test('validateConfig rejects http, other hosts, javascript, a missing name and a bad reset', () => {
  for (const c of [
    cfg({ url: 'http://act.hoyolab.com/x' }), cfg({ url: 'https://example.com/x' }), cfg({ url: 'https://hoyolab.com.evil.com/' }),
    cfg({ url: 'https://evilhoyolab.com/' }), cfg({ url: 'javascript:alert(1)' }), cfg({ url: '' }), cfg({ url: 5 }), cfg({ url: undefined }),
    cfg({ name: '' }), cfg({ name: '   ' }), cfg({ name: 'x'.repeat(61) }), cfg({ name: 7 }),
    cfg({ reset: { hour: 24, utcOffset: 8 } }), cfg({ reset: { hour: 0, utcOffset: 15 } }), cfg({ reset: null }), cfg({ reset: undefined }),
    null, 'x', [],
  ]) assert.throws(() => C.validateConfig(c, bad), JSON.stringify(c));
  assert.doesNotThrow(() => C.validateConfig(cfg({ name: 'x'.repeat(60) }), bad));
});

test('read drops bad keys, future days, duplicates, unknown games and games without checkin', () => {
  const all = {
    genshin: { since: '2026-12-01', days: ['2026-12-05', '2026-12-05', 'nope', '2026-02-30', 5, null, '2026-12-01', '2026-12-19', '2027-01-01', '2026-12-18'] },
    hsr: { since: '2026-12-01', days: ['bad'] },
    nte: { since: '2026-12-01', days: ['2026-12-01'] },
    ghost: { since: '2026-12-01', days: ['2026-12-01'] },
  };
  assert.deepEqual(C.read(all, games, NOON), { genshin: { since: '2026-12-01', days: ['2026-12-01', '2026-12-05', '2026-12-18'] } });
});

test('read derives since from the oldest day when it is missing or invalid, and ignores junk input', () => {
  for (const since of [undefined, 'bad', '2026-12-09']) {
    assert.equal(C.read({ genshin: { since, days: ['2026-12-03', '2026-12-04'] } }, games, NOON).genshin.since, '2026-12-03');
  }
  assert.equal(C.read({ genshin: { since: '2026-11-01', days: ['2026-12-03'] } }, games, NOON).genshin.since, '2026-11-01');
  for (const junk of [null, undefined, 5, 'x', [], { genshin: null }, { genshin: [] }, { genshin: { days: 'x' } }]) assert.deepEqual(C.read(junk, games, NOON), {});
  assert.deepEqual(C.read({ genshin: { days: ['2026-12-01'] } }, null, NOON), {});
});

test('read keeps the newest 400 days', () => {
  const days = Array.from({ length: 450 }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10)).filter((d) => d <= '2026-12-18');
  const out = C.read({ genshin: { days } }, games, NOON).genshin;
  assert.equal(out.days.length, C.MAX_DAYS);
  assert.equal(out.days.at(-1), days.at(-1));
  assert.equal(out.since, out.days[0]);
});

test('applyCheckin marks today, is idempotent and undo removes it but keeps since', () => {
  const a = C.applyCheckin({}, games, 'genshin', true, NOON);
  assert.deepEqual(a, { genshin: { since: '2026-12-18', days: ['2026-12-18'] } });
  assert.deepEqual(C.applyCheckin(a, games, 'genshin', true, NOON), a);
  const b = C.applyCheckin({ genshin: { since: '2026-12-01', days: ['2026-12-01', '2026-12-18'] } }, games, 'genshin', false, NOON);
  assert.deepEqual(b, { genshin: { since: '2026-12-01', days: ['2026-12-01'] } });
  assert.deepEqual(C.applyCheckin(b, games, 'genshin', false, NOON), b, 'undo twice changes nothing');
});

test('undoing the only day leaves no entry for the game', () => {
  const a = C.applyCheckin({}, games, 'genshin', true, NOON);
  assert.deepEqual(C.applyCheckin(a, games, 'genshin', false, NOON), {});
  assert.deepEqual(C.applyCheckin({}, games, 'genshin', false, NOON), {});
});

test('the day follows the check-in time zone: 23:30 and 00:30 UTC+8', () => {
  const at = (h, m) => Date.UTC(2026, 11, 18, h, m); // UTC time
  // 15:30 UTC is 23:30 UTC+8 on the 18th, 16:30 UTC is 00:30 UTC+8 on the 19th.
  assert.deepEqual(C.applyCheckin({}, games, 'genshin', true, at(15, 30)).genshin.days, ['2026-12-18']);
  assert.deepEqual(C.applyCheckin({}, games, 'genshin', true, at(16, 30)).genshin.days, ['2026-12-19']);
  assert.deepEqual(C.applyCheckin({}, games, 'genshin', true, at(15, 59)).genshin.days, ['2026-12-18']);
  assert.deepEqual(C.applyCheckin({}, games, 'genshin', true, at(16, 0)).genshin.days, ['2026-12-19']);
});

test('applyCheckin returns null for an unknown game, a game without checkin and a non-boolean done', () => {
  assert.equal(C.applyCheckin({}, games, 'ghost', true, NOON), null);
  assert.equal(C.applyCheckin({}, games, 'nte', true, NOON), null);
  for (const done of ['true', 1, 0, null, undefined, {}]) assert.equal(C.applyCheckin({}, games, 'genshin', done, NOON), null);
  assert.equal(C.applyCheckin({}, games, 'genshin', true, NaN), null);
  assert.equal(C.applyCheckin({}, null, 'genshin', true, NOON), null);
});

test('applyCheckin does not mutate its input and keeps other games', () => {
  const all = { hsr: { since: '2026-12-01', days: ['2026-12-01'] }, genshin: { since: '2026-12-01', days: ['2026-12-01'] } };
  const copy = structuredClone(all);
  const next = C.applyCheckin(all, games, 'genshin', true, NOON);
  assert.deepEqual(all, copy);
  assert.notEqual(next, all);
  assert.deepEqual(next.hsr, all.hsr);
  assert.deepEqual(next.genshin.days, ['2026-12-01', '2026-12-18']);
});

test('applyCheckin on a new month keeps earlier days and since', () => {
  const next = C.applyCheckin({ genshin: { since: '2026-11-30', days: ['2026-11-30'] } }, games, 'genshin', true, Date.UTC(2026, 11, 1, 3));
  assert.deepEqual(next.genshin, { since: '2026-11-30', days: ['2026-11-30', '2026-12-01'] });
});
