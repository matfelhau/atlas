import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gameDay, gameWeek, isDone, items, applyCheck, nextReset, resetLabel, resetTime, streak, overview, read } from '../src/checklist.js';

const require = createRequire(import.meta.url);
const registry = require('../electron/games/index.cjs');
const { validate } = registry;

const EU = { hour: 4, utcOffset: 1 }; // 04:00 UTC+1 = 03:00 UTC
const at = (s) => Date.parse(s);
const game = (id = 'g', extra = {}) => ({ id, name: id, processes: ['x.exe'], accent: '#112233', features: [],
  checklist: { reset: EU, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'W' }, { id: 'sun', label: 'S', day: 0 }], ...extra } });
const games = [game('g'), game('h')];

test('gameDay switches at the reset, not at midnight', () => {
  assert.equal(gameDay(at('2026-12-17T02:59:59Z'), EU), '2026-12-16');
  assert.equal(gameDay(at('2026-12-17T03:00:00Z'), EU), '2026-12-17');
  assert.equal(gameDay(at('2026-12-17T23:59:59Z'), EU), '2026-12-17');
  assert.equal(gameDay(at('2026-12-18T00:30:00Z'), EU), '2026-12-17'); // etter UTC-midnatt, før nullstilling
});

test('gameDay respects the server offset (America UTC-5, Asia UTC+8)', () => {
  const us = { hour: 4, utcOffset: -5 }; // 09:00 UTC
  assert.equal(gameDay(at('2026-12-17T08:59:59Z'), us), '2026-12-16');
  assert.equal(gameDay(at('2026-12-17T09:00:00Z'), us), '2026-12-17');
  const asia = { hour: 4, utcOffset: 8 }; // 20:00 UTC dagen før
  assert.equal(gameDay(at('2026-12-16T19:59:59Z'), asia), '2026-12-16');
  assert.equal(gameDay(at('2026-12-16T20:00:00Z'), asia), '2026-12-17');
  assert.equal(gameDay(at('2026-12-17T12:00:00Z'), { hour: 0, utcOffset: 0 }), '2026-12-17');
});

test('gameDay crosses month and year boundaries and handles leap day', () => {
  assert.equal(gameDay(at('2027-01-01T02:00:00Z'), EU), '2026-12-31');
  assert.equal(gameDay(at('2027-01-01T03:00:00Z'), EU), '2027-01-01');
  assert.equal(gameDay(at('2028-03-01T02:59:00Z'), EU), '2028-02-29');
  assert.equal(gameDay(at('2026-03-01T02:59:00Z'), EU), '2026-02-28');
  assert.equal(gameDay(at('1969-12-31T12:00:00Z'), EU), '1969-12-31');
});

test('gameDay and gameWeek give null for bad input', () => {
  const now = at('2026-12-17T12:00:00Z');
  for (const bad of [null, undefined, 'x', {}, [], { hour: 24, utcOffset: 1 }, { hour: -1, utcOffset: 1 }, { hour: 4.5, utcOffset: 1 }, { hour: 4, utcOffset: 15 }, { hour: 4, utcOffset: '1' }, { hour: 4 }]) {
    assert.equal(gameDay(now, bad), null, JSON.stringify(bad));
    assert.equal(gameWeek(now, bad), null, JSON.stringify(bad));
  }
  for (const bad of [NaN, Infinity, '2026', null, undefined, 1e300]) {
    assert.equal(gameDay(bad, EU), null);
    assert.equal(gameWeek(bad, EU), null);
  }
  assert.equal(gameWeek(now, EU, 7), null);
  assert.equal(gameWeek(now, EU, 1.5), null);
});

test('gameWeek starts on Monday at the reset hour', () => {
  assert.equal(gameWeek(at('2026-12-21T02:59:59Z'), EU), '2026-12-14'); // mandag før nullstilling
  assert.equal(gameWeek(at('2026-12-21T03:00:00Z'), EU), '2026-12-21'); // mandag 04:00 servertid
  assert.equal(gameWeek(at('2026-12-27T23:00:00Z'), EU), '2026-12-21'); // søndag kveld
  assert.equal(gameWeek(at('2026-12-28T02:00:00Z'), EU), '2026-12-21'); // natt til mandag, fortsatt gammel uke
  assert.equal(gameWeek(at('2026-12-28T03:00:00Z'), EU), '2026-12-28');
  assert.equal(gameWeek(at('2027-01-01T12:00:00Z'), EU), '2026-12-28'); // uka krysser årsskiftet
});

test('gameWeek can start on another weekday', () => {
  assert.equal(gameWeek(at('2026-12-20T12:00:00Z'), EU, 0), '2026-12-20'); // søndag
  assert.equal(gameWeek(at('2026-12-19T12:00:00Z'), EU, 0), '2026-12-13');
  assert.equal(gameWeek(at('2026-12-17T12:00:00Z'), EU, 4), '2026-12-17'); // torsdag
});

test('isDone only counts a check made in the current period', () => {
  const [a, , w] = items(game('g'));
  const checks = { g: { a: '2026-12-17', w: '2026-12-14' } };
  assert.equal(isDone(a, checks, at('2026-12-17T10:00:00Z')), true);
  assert.equal(isDone(a, checks, at('2026-12-18T02:59:00Z')), true); // fortsatt samme spilldag
  assert.equal(isDone(a, checks, at('2026-12-18T03:00:00Z')), false); // utløpt ved nullstilling
  assert.equal(isDone(w, checks, at('2026-12-20T20:00:00Z')), true);
  assert.equal(isDone(w, checks, at('2026-12-21T03:00:00Z')), false);
  assert.equal(isDone(a, checks, at('2026-12-10T10:00:00Z')), false); // en nøkkel fra framtiden gjelder ikke
});

test('isDone is false for bad input and does not trust inherited keys', () => {
  const [a] = items(game('g'));
  const now = at('2026-12-17T10:00:00Z');
  for (const checks of [null, undefined, 'x', [], {}, { g: null }, { g: [] }, { h: { a: '2026-12-17' } }, { g: { a: 5 } }]) assert.equal(isDone(a, checks, now), false, JSON.stringify(checks));
  assert.equal(isDone(null, { g: { a: '2026-12-17' } }, now), false);
  assert.equal(isDone(a, { g: { a: '2026-12-17' } }, NaN), false);
  assert.equal(isDone({ ...a, id: 'toString' }, { g: {} }, now), false);
  assert.equal(isDone({ ...a, gameId: 'constructor' }, {}, now), false);
});

test('items flattens daily and weekly, skips bad entries and games without a checklist', () => {
  const list = items(game('g'));
  assert.deepEqual(list.map((i) => `${i.kind}:${i.id}:${i.day}`), ['daily:a:1', 'daily:b:1', 'weekly:w:1', 'weekly:sun:0']);
  assert.deepEqual(items({ id: 'x' }), []);
  assert.deepEqual(items(null), []);
  assert.deepEqual(items({ id: 'x', checklist: { reset: { hour: 99, utcOffset: 0 }, daily: [{ id: 'a', label: 'A' }] } }), []);
  assert.deepEqual(items(game('g', { daily: [{ id: 'Bad Id', label: 'x' }, { id: 'ok' }, { id: 'ok', label: 'Fine' }, null, 'x'], weekly: 'no' })).map((i) => i.id), ['ok']);
});

test('nextReset is the next reset instant, daily and weekly', () => {
  assert.equal(nextReset(at('2026-12-17T10:00:00Z'), EU), at('2026-12-18T03:00:00Z'));
  assert.equal(nextReset(at('2026-12-17T02:00:00Z'), EU), at('2026-12-17T03:00:00Z'));
  assert.equal(nextReset(at('2026-12-17T03:00:00Z'), EU), at('2026-12-18T03:00:00Z')); // akkurat på nullstillingen: neste
  assert.equal(nextReset(at('2026-12-17T10:00:00Z'), EU, 1), at('2026-12-21T03:00:00Z'));
  assert.equal(nextReset(at('2026-12-21T02:59:00Z'), EU, 1), at('2026-12-21T03:00:00Z'));
  assert.equal(nextReset(at('2026-12-21T03:00:00Z'), EU, 1), at('2026-12-28T03:00:00Z'));
  assert.equal(nextReset(at('2026-12-17T10:00:00Z'), { hour: 4, utcOffset: -5 }), at('2026-12-18T09:00:00Z'));
  assert.equal(nextReset(NaN, EU), null);
  assert.equal(nextReset(0, null), null);
  assert.equal(nextReset(0, EU, 9), null);
});

test('resetLabel shows a fixed clock time in the given local offset', () => {
  const t = at('2026-12-18T03:00:00Z');
  assert.equal(resetTime(t, 60), '04:00');
  assert.equal(resetTime(t, 120), '05:00');
  assert.equal(resetTime(t, -330), '21:30');
  assert.equal(resetLabel(at('2026-12-21T03:00:00Z'), 60), 'Mon 04:00');
  assert.equal(resetLabel(at('2026-12-21T23:30:00Z'), 60), 'Tue 00:30'); // lokal dag skifter
  assert.equal(resetLabel(NaN), '');
});

const D = (...n) => n.map((d) => `2026-12-${String(d).padStart(2, '0')}`);
const NOW = at('2026-12-17T10:00:00Z'); // spilldag 2026-12-17

test('streak counts consecutive days and survives a not-yet-finished today', () => {
  assert.deepEqual(streak(D(14, 15, 16, 17), NOW, EU), { current: 4, best: 4 });
  assert.deepEqual(streak(D(14, 15, 16), NOW, EU), { current: 3, best: 3 }); // i dag ikke ferdig ennå
  assert.deepEqual(streak(D(13, 14, 15), NOW, EU), { current: 0, best: 3 }); // i går mistet
  assert.deepEqual(streak(D(1, 2, 3, 4, 5, 15, 16), NOW, EU), { current: 2, best: 5 });
  assert.deepEqual(streak([], NOW, EU), { current: 0, best: 0 });
});

test('streak uses the game day: before the reset, yesterday is still today', () => {
  const early = at('2026-12-17T02:00:00Z'); // fortsatt spilldag 16
  assert.deepEqual(streak(D(15, 16), early, EU), { current: 2, best: 2 });
  assert.deepEqual(streak(D(15, 16), at('2026-12-18T03:00:00Z'), EU), { current: 0, best: 2 }); // spilldag 18, 17 mangler
});

test('streak ignores duplicates, order, future days and bad entries', () => {
  assert.deepEqual(streak([...D(17, 16, 16, 15), '2026-12-30', 'nope', '2026-02-30', 5, null, {}, ''], NOW, EU), { current: 3, best: 3 });
  assert.deepEqual(streak(D(30, 31), NOW, EU), { current: 0, best: 0 });
  for (const bad of [null, undefined, 'x', {}, 5]) assert.deepEqual(streak(bad, NOW, EU), { current: 0, best: 0 });
  assert.deepEqual(streak(D(17), NaN, EU), { current: 0, best: 0 });
  assert.deepEqual(streak(D(17), NOW, null), { current: 0, best: 0 });
});

test('streak crosses month and year boundaries', () => {
  const h = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
  assert.deepEqual(streak(h, at('2027-01-02T12:00:00Z'), EU), { current: 4, best: 4 });
  assert.deepEqual(streak(['2028-02-28', '2028-02-29', '2028-03-01'], at('2028-03-01T12:00:00Z'), EU), { current: 3, best: 3 });
});

test('applyCheck stores the period key, removes on uncheck and leaves other entries alone', () => {
  const t = at('2026-12-17T10:00:00Z');
  let all = applyCheck({}, games, 'g', 'a', true, t);
  assert.deepEqual(all.checks, { g: { a: '2026-12-17' } });
  all = applyCheck(all, games, 'g', 'w', true, t);
  all = applyCheck(all, games, 'h', 'a', true, t);
  assert.deepEqual(all.checks, { g: { a: '2026-12-17', w: '2026-12-14' }, h: { a: '2026-12-17' } });
  const before = JSON.stringify(all);
  const next = applyCheck(all, games, 'g', 'a', false, t);
  assert.deepEqual(next.checks, { g: { w: '2026-12-14' }, h: { a: '2026-12-17' } });
  assert.equal(JSON.stringify(all), before, 'input is not mutated');
  assert.deepEqual(applyCheck(next, games, 'h', 'a', false, t).checks, { g: { w: '2026-12-14' } }); // tom spillnøkkel fjernes
});

test('applyCheck rejects unknown game or item and bad input', () => {
  const t = NOW;
  assert.equal(applyCheck({}, games, 'nope', 'a', true, t), null);
  assert.equal(applyCheck({}, games, 'g', 'zzz', true, t), null);
  assert.equal(applyCheck({}, games, 'g', '__proto__', true, t), null);
  assert.equal(applyCheck({}, games, 'g', 'a', 'yes', t), null);
  assert.equal(applyCheck({}, games, 'g', 'a', 1, t), null);
  assert.equal(applyCheck({}, games, 'g', 'a', true, NaN), null);
  assert.equal(applyCheck({}, games, 5, 'a', true, t), null);
  assert.equal(applyCheck({}, null, 'g', 'a', true, t), null);
  assert.equal(applyCheck({}, [{ id: 'g' }], 'g', 'a', true, t), null); // spill uten sjekkliste
});

test('applyCheck repairs bad stored data instead of keeping it', () => {
  const messy = { checks: { g: { a: '2026-12-17', 'Bad Id': '2026-12-17', b: 'yesterday', c: 5 }, h: 'x', i: null }, days: ['2026-12-01', 'bad', 3] };
  const next = applyCheck(messy, games, 'g', 'b', true, NOW);
  assert.deepEqual(next.checks, { g: { a: '2026-12-17', b: '2026-12-17' } });
  assert.deepEqual(next.days, ['2026-12-01']);
  for (const junk of [null, undefined, 'x', 5, [], { checks: [] }]) assert.deepEqual(read(junk), { checks: {}, days: [] });
});

test('applyCheck records the day once every daily in every game is done, and drops it on undo', () => {
  const t = NOW;
  let all = {};
  for (const [g, i] of [['g', 'a'], ['g', 'b'], ['h', 'a']]) all = applyCheck(all, games, g, i, true, t);
  assert.deepEqual(all.days, []); // h/b mangler
  all = applyCheck(all, games, 'h', 'b', true, t);
  assert.deepEqual(all.days, ['2026-12-17']);
  all = applyCheck(all, games, 'h', 'b', true, t); // dobbel avkrysning gir ikke dobbel dag
  assert.deepEqual(all.days, ['2026-12-17']);
  all = applyCheck(all, games, 'g', 'w', true, t); // ukentlige påvirker ikke dagen
  assert.deepEqual(all.days, ['2026-12-17']);
  all = applyCheck(all, games, 'g', 'a', false, t);
  assert.deepEqual(all.days, []);
});

test('applyCheck keeps old days, sorted, and caps the history', () => {
  const one = [game('g', { daily: [{ id: 'a', label: 'A' }], weekly: [] })];
  const old = Array.from({ length: 450 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  const next = applyCheck({ checks: {}, days: [...old].reverse() }, one, 'g', 'a', true, NOW);
  assert.equal(next.days.length, 400);
  assert.equal(next.days.at(-1), '2026-12-17');
  assert.deepEqual([...next.days].sort(), next.days);
});

test('expired checks vanish without any write: a new day shows the item as open again', () => {
  const all = applyCheck({}, games, 'g', 'a', true, NOW);
  assert.equal(overview(games, all, NOW).rows[0].daily[0].done, true);
  assert.equal(overview(games, all, at('2026-12-18T03:00:00Z')).rows[0].daily[0].done, false);
});

test('overview totals, left today, weekly open, weekly reset and streak', () => {
  let all = { checks: {}, days: D(15, 16) };
  all = applyCheck(all, games, 'g', 'a', true, NOW);
  all = applyCheck(all, games, 'g', 'w', true, NOW);
  const o = overview(games, all, NOW);
  assert.equal(o.rows.length, 2);
  assert.equal(o.total, 8);
  assert.equal(o.done, 2);
  assert.equal(o.leftToday, 3);
  assert.equal(o.weeklyOpen, 3);
  assert.equal(o.weeklyReset, at('2026-12-21T03:00:00Z')); // mandag; søndagsoppgaven nullstiller (bare) senere, men første søndag-oppgave nullstiller først
  assert.deepEqual(o.streak, { current: 2, best: 2 });
  assert.equal(o.rows[0].dailyReset, at('2026-12-18T03:00:00Z'));
});

test('overview handles empty and odd input', () => {
  for (const g of [[], null, undefined, [{ id: 'x' }]]) {
    const o = overview(g, null, NOW);
    assert.deepEqual([o.rows.length, o.done, o.total, o.leftToday, o.weeklyReset, o.streak.current], [0, 0, 0, 0, null, 0]);
  }
});

test('game checklist validation in the registry', () => {
  const base = () => ({ id: 'x-game', name: 'X', processes: ['X.exe'], accent: '#112233', features: [], servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }] });
  const ok = { reset: EU, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W', day: 1 }] };
  assert.ok(validate({ ...base(), checklist: ok }));
  assert.ok(validate({ ...base(), checklist: { reset: EU, weekly: [{ id: 'w', label: 'W' }] } })); // bare ukentlig er lov
  assert.ok(validate(base())); // sjekkliste er valgfri
  const bad = [
    [null, /object/], ['x', /object/], [{ ...ok, reset: { hour: 25, utcOffset: 1 } }, /reset/], [{ ...ok, reset: undefined }, /reset/],
    [{ ...ok, daily: 'a' }, /list/], [{ ...ok, daily: [{ id: 'A', label: 'x' }] }, /id/], [{ ...ok, daily: [{ id: 'a', label: ' ' }] }, /label/],
    [{ ...ok, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'a', label: 'W' }] }, /twice/], [{ reset: EU }, /at least one/],
    [{ ...ok, daily: [{ id: 'a', label: 'A', day: 1 }] }, /weekly/], [{ ...ok, weekly: [{ id: 'w', label: 'W', day: 7 }] }, /day/],
    [{ ...ok, daily: Array.from({ length: 13 }, (_, i) => ({ id: `i${i}`, label: 'x' })) }, /at most/],
  ];
  for (const [c, why] of bad) assert.throws(() => validate({ ...base(), checklist: c }), why, JSON.stringify(c));
});

test('the real games have short, valid checklists with 04:00 server time', () => {
  const by = Object.fromEntries(registry.map((g) => [g.id, g]));
  for (const id of ['genshin', 'hsr', 'zzz']) {
    const c = by[id].checklist;
    assert.deepEqual(c.reset, { hour: 4, utcOffset: 1 }, id);
    assert.ok(c.daily.length >= 1 && c.daily.length + (c.weekly || []).length <= 6, id);
  }
  assert.ok(items(by.genshin).some((i) => i.id === 'resin'));
});
