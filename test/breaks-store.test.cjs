const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanBreaks, restSet, canRestToday, applyBreaks, usedInMonth } = require('../electron/breaks.cjs');
const today = '2026-12-18';
const trip = { name: ' Exam ', game: 'g', from: today, to: '2026-12-19' };
const apply = (action, b) => applyBreaks(b, ['g'], action, today);

test('clean, bound and scope breaks', () => {
  const trips = [trip, { ...trip, game: 'x' }, { ...trip, to: '2026-12-17' }, { ...trip, to: '2027-01-18' }];
  const b = cleanBreaks({ rest: ['2026-02-30', today, today], trips: trips.map((t,i) => ({ ...t, id: String(i) })) }, ['g']);
  assert.deepEqual(b.rest, [today]);
  assert.equal(b.trips.length, 1);
  assert.equal(b.trips[0].name, 'Exam');
  assert.deepEqual([...restSet(b)], [today]);
  assert.equal(restSet(b, 'g').size, 2);
  assert.equal(restSet(apply({ trip: { ...trip, game: null } }), 'h').size, 2);
  const rest = Array.from({ length: 410 }, (_,i) => new Date(i * 86400000).toISOString().slice(0,10));
  const full = cleanBreaks({ rest, trips: rest.map(id => ({ ...trip, id })) }, ['g']);
  assert.deepEqual([full.rest.length,full.trips.length], [400,60]);
});

test('allowance, undo and trip boundaries', () => {
  assert.equal(applyBreaks({}, [], { rest: 'today' }, today, true), null);
  assert.equal(apply({ trip: { ...trip, to: '2027-01-18' } }), null);
  assert.ok(apply({ trip: { ...trip, from: '2026-12-11' } }));
  const b = apply({ rest: 'today' });
  assert.equal(canRestToday(b, today).reason, 'already');
  assert.equal(canRestToday(null, today, true).reason, 'played');
  assert.equal(canRestToday(null, today).ok, true);
  const full = { rest: [10,11,12,13].map(d => '2026-12-' + d) };
  assert.equal(canRestToday(full, today).reason, 'used');
  assert.equal(usedInMonth(full, '2027-01'), 0);
  assert.deepEqual(apply({ unrest: today }, b).rest, []);
  for (const from of ['2026-12-10','2026-12-17']) {
    assert.equal(apply({ trip: { ...trip, from, to: from.endsWith('10') ? today : from } }), null);
  }
  const saved = apply({ trip });
  assert.equal(apply({ removeTrip: 'x' }, saved), null);
  assert.deepEqual(apply({ removeTrip: saved.trips[0].id }, saved).trips, []);
});
