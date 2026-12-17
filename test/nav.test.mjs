import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, search } from '../src/nav.js';

const games = [
  { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', icon: 'g.png', features: ['characters', 'banners'] },
  { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', icon: 'h.png', features: [] },
];
const chars = [{ name: 'Furina', icon: 'f.png' }, { name: 'Kamisato Ayaka', icon: 'a.png' }, { name: 'Raiden Shogun' }];

test('parseRoute splits the hash and decodes parts', () => {
  assert.deepEqual(parseRoute('#/game/genshin/characters/Kamisato%20Ayaka'), ['game', 'genshin', 'characters', 'Kamisato Ayaka']);
  assert.deepEqual(parseRoute('#/'), []);
  assert.deepEqual(parseRoute(''), []);
});

test('parseRoute keeps a malformed escape instead of throwing', () => {
  assert.deepEqual(parseRoute('#/game/genshin/characters/%E0'), ['game', 'genshin', 'characters', '%E0']);
});

test('search is empty for blank queries', () => {
  assert.deepEqual(search('  ', games, chars), []);
});

test('search finds games by name or short name', () => {
  assert.deepEqual(search('star', games, chars).map((r) => r.href), ['#/game/hsr']);
  assert.equal(search('genshin', games, chars)[0].label, 'Genshin Impact');
});

test('search links characters to the game with the characters tab', () => {
  const [r] = search('ayaka', games, chars, { label: (n) => n.split(' ').pop() });
  assert.equal(r.label, 'Ayaka');
  assert.equal(r.href, '#/game/genshin/characters/Kamisato%20Ayaka');
  assert.equal(r.hint, 'Genshin character');
  // Uten et spill med karakterfanen finnes ingen karaktertreff.
  assert.deepEqual(search('furina', games.slice(1), chars), []);
});

test('search ranks prefix matches first and finds pages', () => {
  const r = search('s', games, chars, { year: 2026 });
  // Treff i starten av navnet kommer først: spill ("Star Rail"), så sider ("Settings"); "Kamisato" kommer bare med på ord-treff.
  assert.deepEqual(r.slice(0, 2).map((x) => x.label), ['Honkai: Star Rail', 'Settings']);
  assert.ok(r.findIndex((x) => x.label === 'Raiden Shogun') > r.findIndex((x) => x.label === 'Settings'));
  assert.deepEqual(search('wrapped', games, chars, { year: 2026 }).map((x) => x.href), ['#/wrapped/2026']);
  assert.equal(search('a', games, chars, { max: 2 }).length, 2);
});
