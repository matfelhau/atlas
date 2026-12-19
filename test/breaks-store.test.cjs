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
  assert.deepEqual([full.rest.length,full.trips.length], [400,410]); // rest is capped, stored periods are never cut (the limit only refuses new ones)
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

test('periods for a removed game survive unrelated saves and return when the game is re-added', () => {
  const ids = ['g', 'custom'];
  let b = applyBreaks(null, ids, { trip: { ...trip, game: 'custom', name: 'Custom trip' } }, today);
  assert.equal(b.trips.length, 1);
  // game removed: only 'g' is active; an unrelated all-games period is saved
  b = applyBreaks(b, ['g'], { trip: { ...trip, game: null, name: 'All games' } }, today);
  assert.deepEqual(b.trips.map(t => t.name).sort(), ['All games', 'Custom trip']);
  assert.equal(restSet(cleanBreaks(b, ['g']), 'custom').size, 2); // hidden view for inactive game still counts only all-games
  assert.deepEqual(cleanBreaks(b, ['g']).trips.map(t => t.name), ['All games']);
  // survives a store reload and another save
  b = applyBreaks(JSON.parse(JSON.stringify(b)), ['g'], { removeTrip: b.trips.find(t => t.game === null).id }, today);
  assert.deepEqual(b.trips.map(t => t.name), ['Custom trip']);
  // game re-added with the same id
  assert.deepEqual(cleanBreaks(b, ids).trips.map(t => t.name).sort(), ['Custom trip']);
  assert.equal(b.trips.find(t => t.name === 'Custom trip').game, 'custom');
});

test('a new period for an unknown or inactive game is still rejected', () => {
  const b = applyBreaks(null, ['g'], { trip: { ...trip, game: 'custom' } }, today);
  assert.equal(b, null);
  assert.equal(applyBreaks(null, ['g'], { trip: { ...trip, game: 'nope' } }, today), null);
});

test('hidden periods of a removed game do not count against the limit the UI shows (spec 67)', () => {
  const { MAX_TRIPS } = require('../electron/breaks.cjs');
  const hiddenTrips = Array.from({ length: MAX_TRIPS }, (_, i) => ({ ...trip, id: 'h' + i, name: 'Old ' + i, game: 'u-gone' }));
  const stored = { rest: [], trips: hiddenTrips };
  assert.equal(cleanBreaks(stored, ['g']).trips.length, 0, 'the UI shows zero');
  const next = applyBreaks(stored, ['g'], { trip: { ...trip, game: null } }, today);
  assert.ok(next, 'a new global period is accepted');
  assert.equal(next.trips.filter(t => t.game === 'u-gone').length, MAX_TRIPS, 'hidden periods are kept');
  assert.equal(cleanBreaks(next, ['g']).trips.length, 1);
  // visible periods still hit the limit
  const visible = { rest: [], trips: Array.from({ length: MAX_TRIPS }, (_, i) => ({ ...trip, id: 'v' + i })) };
  assert.equal(applyBreaks(visible, ['g'], { trip: { ...trip, game: null } }, today), null);
  // visible and hidden periods are both kept when saving at the limit
  const both = applyBreaks({ rest: [], trips: [...hiddenTrips, ...visible.trips.slice(0, MAX_TRIPS - 1)] }, ['g'], { trip: { ...trip, game: null } }, today);
  assert.equal(both.trips.length, MAX_TRIPS * 2);
});

test('the 60-period limit only refuses new additions and never cuts stored periods (Codex 72788459)', () => {
  const { MAX_TRIPS } = require('../electron/breaks.cjs');
  const mk = (i, game) => ({ ...trip, id: 'p' + i, name: 'P' + i, game });
  // 60 periods on a custom game, then the game is removed
  const stored = { rest: [], trips: Array.from({ length: MAX_TRIPS }, (_, i) => mk(i, 'u-x')) };
  // add a global period while the game is gone
  const withGlobal = applyBreaks(stored, ['g'], { trip: { ...trip, game: null } }, today);
  assert.equal(withGlobal.trips.length, MAX_TRIPS + 1);
  // the game is restored: 61 periods are visible, a save must not drop the global one
  const ids = ['g', 'u-x'];
  assert.equal(cleanBreaks(withGlobal, ids).trips.length, MAX_TRIPS + 1);
  // new additions are refused over the limit
  assert.equal(applyBreaks(withGlobal, ids, { trip: { ...trip, game: null } }, today), null);
  // delete one game period and save: 60 remain, including the global one
  const after = applyBreaks(withGlobal, ids, { removeTrip: 'p0' }, today);
  assert.equal(after.trips.length, MAX_TRIPS);
  assert.equal(after.trips.filter(t => t.game === null).length, 1);
  // and a further save keeps all of them
  assert.equal(applyBreaks(after, ids, { removeTrip: 'p1' }, today).trips.length, MAX_TRIPS - 1);
  assert.equal(cleanBreaks(after, ids).trips.length, MAX_TRIPS);
});

test('playedToday counts any session today, also for a hidden game, and anything running', () => {
  const { playedToday } = require('../electron/breaks.cjs');
  const now = new Date(2026, 11, 18, 15).getTime();
  const hidden = [{ game: 'removed-game', start: now - 3600000, end: now - 1800000 }];
  assert.equal(playedToday(hidden, 0, now), true);
  assert.equal(playedToday([{ game: 'g', start: now - 86400000 * 2, end: now - 86400000 }], 0, now), false);
  assert.equal(playedToday([], 1, now), true);
  assert.equal(playedToday(null, 0, now), false);
  // the UI hint and main's rejection use the same answer
  assert.equal(canRestToday(null, '2026-12-18', playedToday(hidden, 0, now)).reason, 'played');
  assert.equal(applyBreaks(null, ['g'], { rest: 'today' }, '2026-12-18', playedToday(hidden, 0, now)), null);
});
