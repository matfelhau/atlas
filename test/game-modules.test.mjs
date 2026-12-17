import { test } from 'node:test';
import assert from 'node:assert/strict';
import { features, characterGroups, characterNames } from '../src/games/registry.js';

const furina = { id: 'furina', name: 'Furina' };
const modules = { genshin: { characters: [furina], find: () => furina, label: (n) => n.toUpperCase() } };
const genshin = { id: 'genshin', name: 'Genshin Impact', features: ['characters', 'banners'] };
const nte = { id: 'nte', name: 'Neverness to Everness', features: [] };

test('features keeps only tabs the game has a module for', () => {
  assert.deepEqual(features(genshin, modules), ['characters', 'banners']);
  assert.deepEqual(features(nte, modules), []);
  // Et spill som ber om karakterfanen uten modul får ingen fane i stedet for en side som krasjer.
  assert.deepEqual(features({ id: 'petit-planet', features: ['characters'] }, modules), []);
  // Mangelfull modul (uten find) gir ingen karakterfane, men bannere kan fortsatt vises.
  assert.deepEqual(features(genshin, { genshin: { characters: [furina] } }), ['banners']);
  // Ukjente features og manglende liste ignoreres.
  assert.deepEqual(features({ id: 'genshin', features: ['nope'] }, modules), []);
  assert.deepEqual(features({ id: 'genshin' }, modules), []);
});

test('characterGroups has one group per game with characters', () => {
  const groups = characterGroups([genshin, nte], modules);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].game, genshin);
  assert.deepEqual(groups[0].characters, [furina]);
  assert.equal(groups[0].label('a'), 'A');
  const plain = characterGroups([genshin], { genshin: { characters: [furina], find: () => null } });
  assert.equal(plain[0].label('Furina'), 'Furina', 'label falls back to the full name');
});

test('characterNames maps ids to names, empty for games without characters', () => {
  assert.deepEqual(characterNames('genshin', modules), { furina: 'Furina' });
  assert.deepEqual(characterNames('nte', modules), {});
});
