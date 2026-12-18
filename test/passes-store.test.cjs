const { test } = require('node:test');
const assert = require('node:assert/strict');
const { read, applyPass, validateConfig } = require('../electron/passes.cjs');
const pass = { id: 'p', name: 'Pass' };
const game = { id: 'g', checklist: { reset: { hour: 4, utcOffset: 1 } }, passes: [pass] };
const now = Date.UTC(2026, 11, 18, 12);
const change = (action, data) => applyPass(data, [game], 'g', 'p', action, now);

test('only named passes with unique ids and a game reset are allowed', () => {
  const check = (list, g = game) => validateConfig(list, g, reason => { throw Error(reason); });
  assert.doesNotThrow(() => check([pass]));
  for (const list of [[], [null], [pass, pass], [{ ...pass, id: 'bad id' }], [{ ...pass, name: ' ' }], [{ ...pass, name: 'a'.repeat(61) }]]) {
    assert.throws(() => check(list), /pass/i);
  }
  assert.throws(() => check([pass], {}), /pass/i);
});

test('read keeps only real, known, bounded pass data without mutating input', () => {
  const entry = { last: '2026-12-20', days: ['2026-12-18', '2026-12-17', '2026-12-18', '2026-12-19', '2026-02-30'] };
  const data = { g: { p: entry, other: entry }, other: { p: entry } };
  const before = structuredClone(data);
  assert.deepEqual(read(data, [game], now), { g: { p: { last: entry.last, days: ['2026-12-17','2026-12-18'] } } });
  assert.deepEqual(data, before);
  for (const last of ['2026-02-30','2028-01-23',null]) assert.deepEqual(read({ g: { p: { last } } }, [game], now), {});
  const days = Array.from({ length: 401 }, (_, i) => new Date(now - i * 86400000).toISOString().slice(0,10));
  assert.deepEqual(read({ g: { p: { ...entry, days } } }, [game], now).g.p.days, days.slice(0,400).reverse());
});

test('inclusive duration, edit, stop and collection only for today on an active pass', () => {
  const data = change({ daysLeft: 12 });
  assert.equal(data.g.p.last, '2026-12-29');
  data.g.p.days.push('2026-12-17');
  const marked = change({ collected: true }, data);
  const edited = change({ daysLeft: 1 }, marked);
  assert.deepEqual(edited.g.p, { last: '2026-12-18', days: ['2026-12-17', '2026-12-18'] });
  assert.deepEqual(change({ collected: false }, edited).g.p.days, ['2026-12-17']);
  assert.deepEqual(change({ daysLeft: 0 }, edited), {});
  assert.ok(change({ daysLeft: 400 }));
  for (const daysLeft of [401,-1,1.5,'2']) assert.equal(change({ daysLeft }), null);
  for (const action of [null, {}, { collected: 1 }, { daysLeft: 2, collected: true }, { collected: true, day: '2026-12-17' }]) assert.equal(change(action, data), null);
  assert.equal(change({ collected: true }), null);
  assert.equal(change({ collected: true }, { g: { p: { last: '2026-12-17' } } }), null);
  for (const [g,p] of [['x','p'],['g','x']]) assert.equal(applyPass({}, [game], g, p, { daysLeft: 1 }, now), null);
});

test('collecting a sample stays in memory and entering real days starts clean', () => {
  const { changePass } = require('../electron/passes.cjs');
  const sample = { g: { p: { last: '2026-12-20', days: ['2026-12-17'] } } };
  const marked = changePass(sample, true, [game], 'g', 'p', { collected: true }, now);
  assert.equal(marked.demo, true);
  assert.equal(marked.passes.g.p.days.length, 2);
  const own = changePass(marked.passes, true, [game], 'g', 'p', { daysLeft: 2 }, now);
  assert.deepEqual(own, { demo: false, passes: { g: { p: { last: '2026-12-19', days: [] } } } });
  assert.equal(changePass(own.passes, false, [game], 'g', 'p', { collected: true }, now).demo, false);
});