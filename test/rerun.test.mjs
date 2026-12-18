import test from 'node:test';
import assert from 'node:assert/strict';
import { runsByCharacter, gapsOf, typicalGap, localDay, forecast } from '../src/rerun.js';

const D = 864e5;
const NOW = new Date(2026, 11, 18, 12).getTime();
const at = (offset) => NOW + offset * D;
const run = (s, e) => ({ start: at(s), end: at(e) });

test('runsByCharacter merges list, history and last, and drops duplicates', () => {
  const list = [{ start: at(-20), end: at(-1), featured: ['a'], featuredRare: ['b'] }];
  const by = runsByCharacter(list, { a: [run(-20, -1), run(-400, -380)] }, { a: { end: at(-1) }, c: { end: at(-50) } });
  assert.equal(by.a.length, 2);
  assert.equal(by.b.length, 1);
  assert.deepEqual(by.c, [{ start: null, end: at(-50) }]);
});

test('back-to-back phases count as one run', () => {
  const by = runsByCharacter([], { a: [run(-60, -40), run(-40, -20)] });
  assert.equal(by.a.length, 1);
  assert.equal(by.a[0].end, at(-20));
});

test('gapsOf skips runs without a start', () => {
  assert.deepEqual(gapsOf([run(-300, -280), run(-100, -80)]), [180 * D]);
  assert.deepEqual(gapsOf([run(-300, -280), { start: null, end: at(-80) }]), []);
  assert.deepEqual(gapsOf([]), []);
});

test('typicalGap needs enough gaps and gives median and quartiles', () => {
  assert.equal(typicalGap({ a: [run(-500, -480), run(-200, -180)] }, NOW), null);
  const by = {
    a: [run(-900, -880), run(-600, -580), run(-300, -280)], // gaps 280, 280
    b: [run(-800, -780), run(-400, -380)], // 380
  };
  const t = typicalGap(by, NOW);
  assert.equal(t.n, 3);
  assert.equal(t.gap, 280 * D);
  assert.ok(t.lo <= t.gap && t.gap <= t.hi);
});

test('no history gives "none", never an estimate', () => {
  const typical = { gap: 280 * D, lo: 250 * D, hi: 320 * D, n: 9 };
  assert.deepEqual(forecast('x', {}, typical, NOW), { kind: 'none' });
  assert.deepEqual(forecast('x', { x: [] }, typical, NOW), { kind: 'none' });
});

test('character currently on a banner, and one already scheduled', () => {
  const by = { a: [run(-300, -280), run(-5, 10)], b: [run(-300, -280), run(30, 50)] };
  assert.deepEqual(forecast('a', by, null, NOW), { kind: 'now', end: at(10) });
  assert.deepEqual(forecast('b', by, null, NOW), { kind: 'next', start: at(30) });
});

test('one past run uses the game typical gap, low confidence', () => {
  const typical = { gap: 280 * D, lo: 250 * D, hi: 320 * D, n: 9 };
  const f = forecast('a', { a: [run(-100, -80)] }, typical, NOW);
  assert.equal(f.kind, 'estimate');
  assert.equal(f.confidence, 'low');
  assert.equal(f.basis, '1 past run, typical gap 280 days');
  assert.equal(f.from, localDay(at(-80 + 250)));
  assert.equal(f.to, localDay(at(-80 + 320)));
  assert.equal(f.overdue, false);
});

test('one past run and no typical gap is unknown', () => {
  assert.deepEqual(forecast('a', { a: [run(-100, -80)] }, null, NOW), { kind: 'unknown', runs: 1 });
});

test('two past runs: medium when the gap matches the typical one, else low', () => {
  const typical = { gap: 280 * D, lo: 250 * D, hi: 320 * D, n: 9 };
  const close = forecast('a', { a: [run(-600, -580), run(-300, -280)] }, typical, NOW); // gap 280
  assert.equal(close.confidence, 'medium');
  assert.match(close.basis, /^2 past runs, gap 280 days, typical gap 280 days$/);
  const far = forecast('a', { a: [run(-1000, -980), run(-500, -480)] }, typical, NOW); // gap 480 -> window already passed? lastEnd -480+432
  assert.equal(far.confidence, 'low');
  assert.equal(forecast('a', { a: [run(-600, -580), run(-300, -280)] }, null, NOW).confidence, 'low');
});

test('several runs: confidence follows the spread of the gaps', () => {
  const tight = { a: [run(-900, -880), run(-620, -600), run(-340, -320), run(-60, -40)] }; // gaps 260 each
  const f = forecast('a', tight, null, NOW);
  assert.equal(f.confidence, 'high');
  assert.equal(f.basis, '4 past runs, gaps 260-260 days');
  const mid = forecast('a', { a: [run(-900, -880), run(-640, -620), run(-300, -280)] }, null, NOW); // 240, 320
  assert.equal(mid.confidence, 'medium');
  const wide = forecast('a', { a: [run(-1000, -980), run(-900, -880), run(-300, -280)] }, null, NOW); // 80, 580
  assert.equal(wide.confidence, 'low');
});

test('window is in local calendar days and starts no earlier than today', () => {
  const typical = { gap: 280 * D, lo: 50 * D, hi: 320 * D, n: 9 };
  const f = forecast('a', { a: [run(-100, -80)] }, typical, NOW);
  assert.equal(f.from, localDay(NOW)); // lo would be in the past
  for (const t of [f.from, f.to]) {
    const d = new Date(t);
    assert.deepEqual([d.getHours(), d.getMinutes(), d.getSeconds()], [0, 0, 0]);
  }
  assert.ok(f.to > f.from);
});

test('a window that has passed is marked overdue with lower confidence', () => {
  const by = { a: [run(-900, -880), run(-620, -600), run(-340, -320)] }; // gaps 260, then ~320 days since
  const f = forecast('a', by, null, NOW);
  assert.equal(f.overdue, true);
  assert.equal(f.confidence, 'medium'); // high lowered one step
  assert.equal(f.from, localDay(NOW));
});

test('localDay shifts by whole local days', () => {
  assert.equal(localDay(new Date(2026, 2, 28, 23, 30).getTime(), 2), new Date(2026, 2, 30).getTime());
  assert.equal(localDay(new Date(2026, 9, 24, 1).getTime(), 1), new Date(2026, 9, 25).getTime());
});
