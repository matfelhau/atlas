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
