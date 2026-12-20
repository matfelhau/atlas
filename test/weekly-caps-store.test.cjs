// Weekly caps store (spec 141): electron/weeklycaps.cjs, shared by main and the renderer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const W = require('../electron/weeklycaps.cjs');
const { validate } = require('../electron/games/index.cjs');
const zzz = require('../electron/games/zzz.cjs');

const bad = (why) => { throw new Error(why); };
const CL = { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [{ id: 'hunt', label: 'Hunt' }] };
const ok = (list) => W.validateConfig(list, CL, bad);
const cap = (o = {}) => ({ id: 'a', name: 'A', max: null, ...o });
const NOW = Date.UTC(2026, 11, 17, 12); // Thu, game week 2026-12-14
const games = [{ id: 'g', checklist: CL, weeklyCaps: [cap({ id: 'a' }), cap({ id: 'b', max: 5 })] }, { id: 'plain' }];
const week = '2026-12-14';

test('validateConfig accepts a valid list', () => {
  assert.doesNotThrow(() => ok([cap(), cap({ id: 'b-2', max: 1000000 }), cap({ id: 'c', checklist: 'hunt' })]));
});

test('validateConfig rejects bad lists', () => {
  assert.throws(() => ok([cap(), cap()]), /used twice/);
  assert.throws(() => ok([cap({ name: ' ' })]), /needs a name/);
  assert.throws(() => ok([cap({ max: 0 })]), /max must be/);
  assert.throws(() => ok([cap({ max: 1.5 })]), /max must be/);
  assert.throws(() => ok([cap({ max: 1000001 })]), /max must be/);
  assert.throws(() => ok([{ id: 'a', name: 'A' }]), /max must be/);
  assert.throws(() => ok([cap({ checklist: 'nope' })]), /weekly checklist item/);
  assert.throws(() => ok([cap({ id: 'Bad Id' })]), /lowercase/);
  assert.throws(() => ok([]), /1 to 8/);
  assert.throws(() => ok('x'), /1 to 8/);
  assert.throws(() => ok([null]), /lowercase/);
  assert.throws(() => ok(Array.from({ length: 9 }, (_, i) => cap({ id: `c${i}` }))), /1 to 8/);
  assert.doesNotThrow(() => ok(Array.from({ length: 8 }, (_, i) => cap({ id: `c${i}` }))));
  assert.throws(() => W.validateConfig([cap({ checklist: 'hunt' })], undefined, bad), /weekly checklist item/);
});

test('game files: weeklyCaps needs a checklist and a real weekly item', () => {
  const g = { id: 'x', name: 'X', processes: ['x.exe'], accent: '#aabbcc', features: [], servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }], checklist: CL };
  assert.doesNotThrow(() => validate({ ...g, weeklyCaps: [cap({ checklist: 'hunt' })] }));
  assert.throws(() => validate({ ...g, weeklyCaps: [cap({ checklist: 'missing' })] }), /weekly checklist item/);
  const { checklist, ...noList } = g;
  assert.throws(() => validate({ ...noList, weeklyCaps: [cap()] }), /needs a checklist/);
});

test('ZZZ has the four caps, every limit still unknown, and hunt follows the weekly item', () => {
  assert.deepEqual(zzz.weeklyCaps.map((c) => c.id), ['bounty', 'hollow-zero', 'hunt', 'ridu']);
  assert.ok(zzz.weeklyCaps.every((c) => c.max === null));
  assert.equal(zzz.weeklyCaps.find((c) => c.id === 'hunt').checklist, 'hunt');
});

test('read drops unknown shapes, negative values, a bad week and non-object input', () => {
  const r = (value, extra = {}) => ({ value, max: 10, at: 5, conf: 90, ...extra });
  for (const v of [null, undefined, 3, 'x', []]) assert.deepEqual(W.read(v), {});
  assert.deepEqual(W.read({ g: { week: 'soon', reads: { a: r(1) } } }), {});
  assert.doesNotThrow(() => W.read({ g: { week: '2026-13-01', reads: { a: r(1) } } }));
  assert.deepEqual(W.read({ g: { week: '2026-13-01', reads: { a: r(1) } }, h: { week: '2026-12-14', reads: { a: r(1) } } }).g, undefined);
  assert.deepEqual(W.read({ g: { week: '0000-00-00', reads: { a: r(1) } } }), {});
  assert.deepEqual(W.read({ g: { week: '2026-02-30', reads: { a: r(1) } } }), {});
  assert.deepEqual(W.read({ g: { week, reads: [] } }), {});
  assert.deepEqual(W.read({ g: 'x', 'Bad Id': { week, reads: { a: r(1) } } }), {});
  const out = W.read({ g: { week, reads: {
    ok: r(3), neg: r(-1), frac: r(1.5), huge: r(1000001), over: r(11), maxzero: r(1, { max: 0 }), noat: r(1, { at: 'x' }),
    conf: r(1, { conf: 101 }), 'Bad Id': r(1), nul: null, nomax: r(4, { max: null, conf: null }) } } });
  assert.deepEqual(Object.keys(out.g.reads).sort(), ['nomax', 'ok']);
  assert.deepEqual(out.g.reads.ok, { value: 3, max: 10, at: 5, conf: 90 });
  assert.deepEqual(W.read({ g: { week, reads: { bad: r(-1) } } }), {}, 'a game without valid reads is dropped');
});

test('read with games drops unknown game and cap ids', () => {
  const stored = { g: { week, reads: { a: { value: 1, max: 5, at: 1, conf: null }, zzz: { value: 1, max: 5, at: 1, conf: null } } },
    plain: { week, reads: { a: { value: 1, max: 5, at: 1, conf: null } } }, gone: { week, reads: { a: { value: 1, max: 5, at: 1, conf: null } } } };
  const out = W.read(stored, games);
  assert.deepEqual(Object.keys(out), ['g']);
  assert.deepEqual(Object.keys(out.g.reads), ['a']);
  assert.deepEqual(Object.keys(W.read(stored)).sort(), ['g', 'gone', 'plain']);
});

test('record: first read, second cap keeps the first, max null is kept', () => {
  const one = W.record({}, games, 'g', 'b', { value: 2, max: 5, conf: 88 }, NOW);
  assert.deepEqual(one, { g: { week, reads: { b: { value: 2, max: 5, at: NOW, conf: 88 } } } });
  const two = W.record(one, games, 'g', 'a', { value: 7, max: null }, NOW + 1000);
  assert.deepEqual(two.g.reads.b, one.g.reads.b);
  assert.deepEqual(two.g.reads.a, { value: 7, max: null, at: NOW + 1000, conf: null });
  assert.deepEqual(W.record(two, games, 'g', 'a', { value: 0, max: 5, conf: 0 }, NOW + 2000).g.reads.a, { value: 0, max: 5, at: NOW + 2000, conf: 0 });
});

test('record: a read in a new game week drops the old reads, other games stay', () => {
  const old = { g: { week: '2026-12-07', reads: { b: { value: 2, max: 5, at: 1, conf: null } } }, h: { week: '2026-12-07', reads: { a: { value: 1, max: 2, at: 1, conf: null } } } };
  const next = W.record(old, games, 'g', 'a', { value: 1, max: null }, NOW);
  assert.deepEqual(Object.keys(next.g.reads), ['a']);
  assert.equal(next.g.week, week);
  assert.deepEqual(next.h, old.h);
  // Monday 02:59 UTC is still last week (reset 04:00 UTC+1), 03:00 UTC starts the new one.
  assert.equal(W.record({}, games, 'g', 'a', { value: 1, max: null }, Date.UTC(2026, 11, 21, 2, 59)).g.week, week);
  assert.equal(W.record({}, games, 'g', 'a', { value: 1, max: null }, Date.UTC(2026, 11, 21, 3, 0)).g.week, '2026-12-21');
});

test('record rejects unknown game or cap and bad values, and does not change its input', () => {
  const r = (g, c, v) => W.record({}, games, g, c, v, NOW);
  assert.equal(r('nope', 'a', { value: 1, max: null }), null);
  assert.equal(r('plain', 'a', { value: 1, max: null }), null);
  assert.equal(r('g', 'nope', { value: 1, max: null }), null);
  assert.equal(r('g', 'a', { value: 6, max: 5 }), null, 'value above max');
  assert.equal(r('g', 'a', { value: -1, max: null }), null);
  assert.equal(r('g', 'a', { value: 1.5, max: null }), null);
  assert.equal(r('g', 'a', { value: 1000001, max: null }), null);
  assert.equal(r('g', 'a', { value: '1', max: null }), null);
  assert.equal(r('g', 'a', { value: 1, max: 0 }), null);
  assert.equal(r('g', 'a', { value: 1, max: undefined }), null);
  assert.equal(r('g', 'a', { value: 1, max: null, conf: 101 }), null);
  assert.equal(r('g', 'a', null), null);
  assert.equal(W.record({}, 'x', 'g', 'a', { value: 1, max: null }, NOW), null);
  assert.equal(W.record({}, games, 'g', 'a', { value: 1, max: null }, NaN), null);
  const noReset = [{ id: 'g', weeklyCaps: [cap()] }];
  assert.equal(W.record({}, noReset, 'g', 'a', { value: 1, max: null }, NOW), null, 'no checklist reset means no game week');
  const before = { g: { week, reads: { a: { value: 1, max: 5, at: 1, conf: null } } } };
  const snap = JSON.stringify(before);
  W.record(before, games, 'g', 'b', { value: 1, max: 5 }, NOW);
  assert.equal(JSON.stringify(before), snap);
});
