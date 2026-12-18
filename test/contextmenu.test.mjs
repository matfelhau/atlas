import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameMenu, characterMenu, menuItems, stepMenu, firstEnabled, placeMenu } from '../src/contextmenu.js';
import { menuFor } from '../src/workspace.js';

const game = { id: 'genshin', name: 'Genshin Impact', genre: 'gacha', pulls: true };
const menu = menuFor(game, ['characters', 'collection']);
const furina = { id: 'furina', name: 'Furina' };
const ids = (items) => items.filter((i) => !i.sep).map((i) => i.id);

test('game menu: open first, side menu pages, favourite and settings', () => {
  const items = gameMenu({ game, menu });
  assert.equal(items[0].id, 'open');
  assert.equal(items[0].href, '#/game/genshin');
  assert.ok(items.some((i) => i.id?.startsWith('page:') && i.href.startsWith('#/game/genshin/')));
  assert.ok(!items.some((i) => i.id === 'page:overview'));
  assert.ok(items.filter((i) => i.id?.startsWith('page:')).length <= 4);
  assert.ok(ids(items).includes('favourite') && ids(items).includes('settings'));
});

test('game menu: favourite label flips and can be disabled', () => {
  assert.equal(gameMenu({ game, menu }).find((i) => i.id === 'favourite').label, 'Pin to top of rail');
  assert.equal(gameMenu({ game, menu, favourite: true }).find((i) => i.id === 'favourite').label, 'Remove from top of rail');
  assert.equal(gameMenu({ game, menu, can: { favourite: false } }).find((i) => i.id === 'favourite').disabled, true);
});

test('game menu: no menu sections still works; bad input is empty', () => {
  assert.deepEqual(ids(gameMenu({ game })), ['open', 'favourite', 'settings']);
  assert.deepEqual(gameMenu({}), []);
  assert.deepEqual(gameMenu(), []);
});

test('game menu skips external links', () => {
  const m = [{ key: 'a', label: 'A', items: [{ key: 'x', label: 'Ext', href: 'https://e.com', external: true }, { key: 'y', label: 'Local', href: '#/game/genshin/y' }] }];
  const items = gameMenu({ game, menu: m });
  assert.ok(!items.some((i) => i.id === 'page:x'));
  assert.ok(items.some((i) => i.id === 'page:y'));
});

test('character menu: open, tabs, wishlist, owned, pin', () => {
  const items = characterMenu({ game, character: furina, tabs: [['build', 'Build'], ['talents', 'Talents'], ['constellations', 'Constellations'], ['materials', 'Materials']] });
  assert.equal(items[0].href, '#/game/genshin/characters/furina');
  assert.deepEqual(ids(items), ['open', 'tab:talents', 'tab:constellations', 'wish', 'owned', 'pin']);
  assert.equal(items.find((i) => i.id === 'tab:talents').href, '#/game/genshin/characters/furina/talents');
});

test('character menu: labels follow state and ids are url-encoded', () => {
  const items = characterMenu({ game, character: { id: 'a b' }, owned: true, wished: true, pinned: true });
  assert.equal(items[0].href, '#/game/genshin/characters/a%20b');
  assert.equal(items.find((i) => i.id === 'wish').label, 'Remove from wishlist');
  assert.equal(items.find((i) => i.id === 'owned').label, 'Mark as not owned');
  assert.equal(items.find((i) => i.id === 'pin').label, 'Unpin from Home');
});

test('character menu: items without a handler are disabled, not hidden', () => {
  const items = characterMenu({ game, character: furina, can: { wish: false, owned: false, pin: false } });
  for (const id of ['wish', 'owned', 'pin']) assert.equal(items.find((i) => i.id === id).disabled, true, id);
  assert.ok(!items[0].disabled);
  assert.deepEqual(characterMenu({ game, character: {} }), []);
});

test('menuItems picks the builder by target type', () => {
  assert.equal(menuItems('game', { game, menu })[0].id, 'open');
  assert.equal(menuItems('character', { game, character: furina })[0].id, 'open');
  assert.deepEqual(menuItems('banner', {}), []);
});

test('stepMenu skips separators and disabled items and wraps', () => {
  const items = [{ id: 'a' }, { sep: true }, { id: 'b', disabled: true }, { id: 'c' }];
  assert.equal(stepMenu(items, 0, 1), 3);
  assert.equal(stepMenu(items, 3, 1), 0);
  assert.equal(stepMenu(items, 0, -1), 3);
  assert.equal(stepMenu(items, -1, 1), 0);
  assert.equal(stepMenu([{ id: 'x', disabled: true }, { sep: true }], 0, 1), -1);
  assert.equal(stepMenu([], 0, 1), -1);
});

test('firstEnabled', () => {
  assert.equal(firstEnabled([{ id: 'a', disabled: true }, { id: 'b' }]), 1);
  assert.equal(firstEnabled([]), -1);
});

test('placeMenu keeps the menu inside the window', () => {
  assert.deepEqual(placeMenu(100, 100, 200, 150, 1280, 800), { left: 100, top: 100 });
  assert.deepEqual(placeMenu(1270, 790, 200, 150, 1280, 800), { left: 1072, top: 642 });
  assert.deepEqual(placeMenu(-5, -5, 200, 150, 1280, 800), { left: 8, top: 8 });
  assert.deepEqual(placeMenu(10, 10, 2000, 2000, 300, 300), { left: 8, top: 8 });
});
