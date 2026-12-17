import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resonance, duplicates, theaterLegal, currentSeason, cleanTeams, setSlot, usage, emptyTeams } from '../src/teams.js';

test('resonance: pairs, four of a kind, two pairs and Protective Canopy', () => {
  assert.deepEqual(resonance(['Pyro', 'Pyro', 'Hydro', 'Cryo']), ['Pyro']);
  assert.deepEqual(resonance(['Pyro', 'Pyro', 'Pyro', 'Pyro']), ['Pyro']);
  assert.deepEqual(resonance(['Pyro', 'Pyro', 'Hydro', 'Hydro']), ['Pyro', 'Hydro']);
  assert.deepEqual(resonance(['Pyro', 'Hydro', 'Cryo', 'Geo']), ['Protective Canopy']);
});

test('resonance: empty, partial teams and unknown elements', () => {
  assert.deepEqual(resonance([]), []);
  assert.deepEqual(resonance(undefined), []);
  assert.deepEqual(resonance(['Pyro', 'Hydro', 'Cryo']), []);
  assert.deepEqual(resonance(['Pyro', null, 'Hydro', 'Cryo']), []);
  assert.deepEqual(resonance([null, null, 'Geo', 'Geo']), ['Geo']);
});

test('duplicates finds characters in both halves', () => {
  assert.deepEqual(duplicates(['a', 'b', 'k', null], ['k', 'c', null, 'a']), ['a', 'k']);
  assert.deepEqual(duplicates([null, null], [null]), []);
  assert.deepEqual(duplicates(undefined, ['a']), []);
});

const season = { start: '2026-12-01', elements: ['Pyro', 'Hydro', 'Electro'] };

test('theaterLegal flags characters outside the season elements', () => {
  assert.equal(theaterLegal({ element: 'Pyro' }, season), true);
  assert.equal(theaterLegal({ element: 'Geo' }, season), false);
  assert.equal(theaterLegal({ element: null }, season), true); // Traveler
  assert.equal(theaterLegal({ element: 'Geo' }, null), true);
  assert.equal(theaterLegal(null, season), true);
});

test('currentSeason picks the latest season that has started, at 04:00 UTC+1', () => {
  const list = [{ start: '2026-11-01', elements: ['Geo'] }, season, { start: '2027-01-01', elements: ['Cryo'] }];
  assert.equal(currentSeason(list, Date.parse('2026-12-17T12:00:00Z')), season);
  assert.equal(currentSeason(list, Date.parse('2026-12-01T02:59:59Z')).start, '2026-11-01');
  assert.equal(currentSeason(list, Date.parse('2026-12-01T03:00:00Z')), season);
  assert.equal(currentSeason(list, Date.parse('2020-01-01T00:00:00Z')), null);
  assert.equal(currentSeason(undefined), null);
  assert.equal(currentSeason([{ start: 'junk' }, null]), null);
});

test('cleanTeams validates saved data', () => {
  assert.deepEqual(cleanTeams(null), emptyTeams());
  assert.deepEqual(cleanTeams('x'), emptyTeams());
  assert.deepEqual(cleanTeams([]), emptyTeams());
  const t = cleanTeams({ abyssA: ['a', 'a', 5, '', 'b', 'c'], theater: 'nope', evil: ['z'] });
  assert.deepEqual(t.abyssA, ['a', null, null, null]);
  assert.deepEqual(t.theater, [null, null, null, null]);
  assert.equal(t.evil, undefined);
  assert.deepEqual(Object.keys(t), ['abyssA', 'abyssB', 'theater', 'overworld']);
  assert.deepEqual(cleanTeams({ overworld: ['a', 'b'] }, new Set(['b'])).overworld, [null, 'b', null, null]);
});

test('setSlot sets, moves and clears, and ignores bad input', () => {
  let t = setSlot(emptyTeams(), 'abyssA', 0, 'a');
  t = setSlot(t, 'abyssA', 2, 'a'); // flyttes
  assert.deepEqual(t.abyssA, [null, null, 'a', null]);
  t = setSlot(t, 'abyssA', 2, null);
  assert.deepEqual(t.abyssA, [null, null, null, null]);
  assert.deepEqual(setSlot(t, 'nope', 0, 'a'), t);
  assert.deepEqual(setSlot(t, 'abyssA', 4, 'a'), t);
  assert.deepEqual(setSlot(undefined, 'theater', 1, 'x').theater, [null, 'x', null, null]);
});

test('usage lists free characters and the most used one', () => {
  const t = cleanTeams({ abyssA: ['k', 'x'], abyssB: ['k', 'f'], overworld: ['k'] });
  assert.deepEqual(usage(t, ['k', 'x', 'f', 'n', 's']), { free: ['n', 's'], top: { id: 'k', teams: 3 } });
  assert.deepEqual(usage(null, []), { free: [], top: null });
});
