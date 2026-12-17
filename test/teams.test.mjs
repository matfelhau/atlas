import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duplicates, seasonLegal as theaterLegal, currentSeason, cleanTeams, setSlot, usage, emptyTeams, slotKeys } from '../src/teams.js';
import { TEAMS } from '../src/games/genshin-teams.js';

const K = slotKeys(TEAMS);

test('duplicates finds characters in both halves', () => {
  assert.deepEqual(duplicates(['a', 'b', 'k', null], ['k', 'c', null, 'a']), ['a', 'k']);
  assert.deepEqual(duplicates([null, null], [null]), []);
  assert.deepEqual(duplicates(undefined, ['a']), []);
  assert.deepEqual(duplicates(['a'], ['b'], ['a']), ['a'], 'works for any number of lists');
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

test('cleanTeams validates saved data against the slot keys from the module', () => {
  assert.deepEqual(cleanTeams(null, K), emptyTeams(K));
  assert.deepEqual(cleanTeams('x', K), emptyTeams(K));
  assert.deepEqual(cleanTeams([], K), emptyTeams(K));
  const t = cleanTeams({ abyssA: ['a', 'a', 5, '', 'b', 'c'], theater: 'nope', evil: ['z'] }, K);
  assert.deepEqual(t.abyssA, ['a', null, null, null]);
  assert.deepEqual(t.theater, [null, null, null, null]);
  assert.equal(t.evil, undefined);
  assert.deepEqual(Object.keys(t), ['abyssA', 'abyssB', 'theater', 'overworld']);
  assert.deepEqual(cleanTeams({ overworld: ['a', 'b'] }, K, new Set(['b'])).overworld, [null, 'b', null, null]);
});

test('setSlot sets, moves and clears, and ignores bad input', () => {
  let t = setSlot(emptyTeams(K), K, 'abyssA', 0, 'a');
  t = setSlot(t, K, 'abyssA', 2, 'a'); // flyttes
  assert.deepEqual(t.abyssA, [null, null, 'a', null]);
  t = setSlot(t, K, 'abyssA', 2, null);
  assert.deepEqual(t.abyssA, [null, null, null, null]);
  assert.deepEqual(setSlot(t, K, 'nope', 0, 'a'), t);
  assert.deepEqual(setSlot(t, K, 'abyssA', 4, 'a'), t);
  assert.deepEqual(setSlot(undefined, K, 'theater', 1, 'x').theater, [null, 'x', null, null]);
});

test('usage lists free characters and the most used one', () => {
  const t = cleanTeams({ abyssA: ['k', 'x'], abyssB: ['k', 'f'], overworld: ['k'] }, K);
  assert.deepEqual(usage(t, K, ['k', 'x', 'f', 'n', 's']), { free: ['n', 's'], top: { id: 'k', teams: 3 } });
  assert.deepEqual(usage(null, K, []), { free: [], top: null });
});
