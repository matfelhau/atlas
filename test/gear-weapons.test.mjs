import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weaponRows, sortWeapons, filterWeapons, weaponStats } from '../src/gear.js';
const details = { weapons: { 1: { name: 'B', rarity: 5 }, 2: { name: 'A', rarity: 5 }, 3: { name: 'C', rarity: 4 } } };
const stored = { id: 's', weapon: 1, refinement: 2, level: 20 };
const builds = { a: { weapon: { id: 1, refinement: 2, level: 20 } } };
test('matches copies one to one and keeps different levels', () => {
  assert.equal(weaponRows([], builds, details).length, 1);
  assert.equal(weaponRows([stored], builds, details).length, 1);
  const rows = weaponRows([stored, { ...stored, id: 't' }, { ...stored, id: 'u', level: 30 }], builds, details, () => 'Aya');
  assert.equal(rows[0].charName, 'Aya');
  assert.deepEqual(weaponStats(rows), { known: 3, equipped: 1, unused: 2, unusedFive: 2 });
  assert.deepEqual(['all','equipped','unused','five'].map(f => filterWeapons(rows,f).length), [3,1,2,3]);
  assert.deepEqual(weaponStats([]), { known: 0, equipped: 0, unused: 0, unusedFive: 0 });
});
test('rarity, level, name then unknown', () => {
  const rows = sortWeapons(weaponRows([4,3,1,2,1].map((weapon,i) => ({ ...stored, weapon, id: String(i), level: i === 4 ? 50 : 20 })), {}, details));
  assert.deepEqual(rows.map(r => r.name), ['B','A','B','C','Unknown weapon']);
  assert.equal(rows.at(-1).rarity, null);
  assert.equal(filterWeapons(rows,'five').length, 3);
});

test('collection keeps demo builds and copies separate from saved data', async () => {
  const { collectionSources } = await import('../src/gear.js');
  const samples = [{ id: 'demo-0' }];
  const real = [{ id: 'w-1-0' }];
  const demo = { chars: {}, demo: true };
  const scans = { chars: { a: {} } };
  assert.deepEqual(collectionSources(demo, samples), { builds: demo, weapons: samples });
  assert.deepEqual(collectionSources(scans, samples), { builds: scans, weapons: [] });
  assert.deepEqual(collectionSources(demo, real), { builds: null, weapons: real });
  assert.deepEqual(collectionSources(scans, real), { builds: scans, weapons: real });
});

test('demo edits and removal stay local, first real add uses only the authoritative IPC list', async () => {
  const { planGearChange, withSavedWeapons } = await import('../src/gear.js');
  const copy = { ...stored, id: 'demo-0', at: 1, src: 'manual' };
  const state = { games: [{ id: 'g', features: ['gear'] }], gear: { g: { weapons: [copy] } } };
  const edit = { editWeapon: { id: copy.id, level: 85, refinement: 3 } };
  const local = planGearChange(state, 'g', edit);
  assert.equal(local.persist, false);
  assert.equal(local.gear.g.weapons[0].level, 85);
  const remove = planGearChange(state, 'g', { removeWeapon: copy.id });
  assert.equal(remove.persist, false);
  assert.deepEqual(remove.gear.g.weapons, []);
  assert.equal(planGearChange(state, 'g', { last: {} }), null);
  assert.equal(planGearChange(state, 'g', { removeWeapon: 42 }), null);
  const add = planGearChange(state, 'g', { addWeapon: { weapon: 2, refinement: 1, level: 90 } });
  assert.equal(add.persist, true);
  assert.equal(add.gear, null);
  const saved = [{ ...copy, weapon: 2, id: 'w-5-0' }];
  const current = { ...state, gear: { g: { ...state.gear.g, last: 'new scan' }, other: {} } };
  const next = withSavedWeapons(current, 'g', saved);
  assert.deepEqual(next.gear, { g: { last: 'new scan', weapons: saved }, other: {} });
  assert.equal(planGearChange(next, 'g', { removeWeapon: 'w-5-0' }).persist, true);
  assert.equal(withSavedWeapons(state, 'g', false), state);
  assert.equal(state.gear.g.weapons[0].level, 20);
});
