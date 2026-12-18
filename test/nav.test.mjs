import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsSection, railActive, parseRoute, search, history, visit, move, canBack, canForward } from '../src/nav.js';

const games = [
  { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', icon: 'g.png', features: ['characters', 'banners'] },
  { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', icon: 'h.png', features: [] },
];
const charList = [{ id: 'furina', name: 'Furina', icon: 'f.png' }, { id: 'kamisato-ayaka', name: 'Kamisato Ayaka', icon: 'a.png' }, { id: 'raiden-shogun', name: 'Raiden Shogun' }];
const chars = [{ game: games[0], characters: charList }];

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

test('search links characters to their own character page', () => {
  const [r] = search('ayaka', games, [{ ...chars[0], label: (n) => n.split(' ').pop() }]);
  assert.equal(r.label, 'Ayaka');
  assert.equal(r.href, '#/game/genshin/characters/kamisato-ayaka');
  assert.equal(r.hint, 'Genshin character');
  // Uten et spill med karakterfanen finnes ingen karaktertreff.
  assert.deepEqual(search('furina', games.slice(1), []), []);
});

test('search finds characters from several games and links each to its own game', () => {
  const nte = { id: 'nte', name: 'Neverness to Everness', short: 'NTE', features: ['characters'] };
  const groups = [...chars, { game: nte, characters: [{ id: 'fura', name: 'Fura' }] }];
  const r = search('fur', [...games, nte], groups);
  assert.deepEqual(r.map((x) => x.href), ['#/game/genshin/characters/furina', '#/game/nte/characters/fura']);
  assert.deepEqual(r.map((x) => x.hint), ['Genshin character', 'NTE character']);
});

test('search ranks prefix matches first and finds pages', () => {
  const r = search('s', games, chars, { year: 2026 });
  // Treff i starten av navnet kommer først: spill ("Star Rail"), så sider ("Settings"); "Kamisato" kommer bare med på ord-treff.
  assert.deepEqual(r.slice(0, 2).map((x) => x.label), ['Honkai: Star Rail', 'Settings']);
  assert.ok(r.findIndex((x) => x.label === 'Raiden Shogun') > r.findIndex((x) => x.label === 'Settings'));
  assert.deepEqual(search('wrapped', games, chars, { year: 2026 }).map((x) => x.href), ['#/wrapped/2026']);
  assert.equal(search('a', games, chars, { max: 2 }).length, 2);
});

test('history records visits and drops the forward part on a new visit', () => {
  let h = history('');
  assert.deepEqual(h, { stack: ['#/'], i: 0 });
  assert.equal(canBack(h), false);
  h = visit(h, '#/game/genshin');
  h = visit(h, '#/game/genshin/stats');
  assert.equal(visit(h, '#/game/genshin/stats'), h, 'same page is not a new entry');
  assert.equal(canBack(h), true);
  assert.equal(canForward(h), false);
  h = move(h, -1);
  assert.equal(h.stack[h.i], '#/game/genshin');
  assert.equal(canForward(h), true);
  // The hashchange caused by going back matches the current entry, so nothing changes.
  assert.equal(visit(h, '#/game/genshin'), h);
  h = visit(h, '#/settings');
  assert.deepEqual(h.stack, ['#/', '#/game/genshin', '#/settings']);
  assert.equal(canForward(h), false);
});

test('move stays put at the ends and history is capped', () => {
  const h = history('#/');
  assert.equal(move(h, -1), h);
  assert.equal(move(h, 1), h);
  assert.equal(visit(h, '#'), h, '"#" is the home page');
  let big = h;
  for (let n = 0; n < 150; n++) big = visit(big, `#/p/${n}`);
  assert.equal(big.stack.length, 100);
  assert.equal(big.i, 99);
  assert.equal(big.stack[99], '#/p/149');
  assert.equal(move(move(big, -1), 1).stack[99], '#/p/149');
});

test('search finds the Collection page', () => {
  const r = search('collec', games, []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Collection', '#/collection', 'Page']]);
});

test('search finds the Pulls page', () => {
  const r = search('pull', games, []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Pulls', '#/pulls', 'Page']]);
});

test('søk finner Achievements-siden', () => {
  const r = search('achiev', games, []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Achievements', '#/achievements', 'Page']]);
});

test('search finds the Profile page', () => {
  const r = search('profile', [], []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Profile', '#/profile', 'Page']]);
});

test('search finds the Compare page', () => {
  const r = search('compar', games, []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Compare', '#/compare', 'Page']]);
});

test('isTrayRoute recognises the tray panel hash only', async () => {
  const { isTrayRoute } = await import('../src/nav.js');
  assert.equal(isTrayRoute('#/tray'), true);
  assert.equal(isTrayRoute('#tray'), true);
  assert.equal(isTrayRoute('#/trayx'), false);
  assert.equal(isTrayRoute('#/game/tray'), false);
  assert.equal(isTrayRoute(''), false);
  assert.equal(isTrayRoute(undefined), false);
});

test('search finds the Timeline page', () => {
  const r = search('timel', [], []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Timeline', '#/timeline', 'Page']]);
});

test('old game tab hashes map to the workspace routes', async () => {
  const { resolve } = await import('../src/workspace.js');
  const g = { id: 'genshin' };
  const to = (hash) => { const [, , ...rest] = parseRoute(hash); return resolve(rest, g).redirect; };
  assert.equal(to('#/game/genshin/banners'), '#/game/genshin/pulls/banners');
  assert.equal(to('#/game/genshin/savings'), '#/game/genshin/pulls/savings');
  assert.equal(to('#/game/genshin/prep'), '#/game/genshin/plan/prep');
  assert.equal(to('#/game/genshin'), null);
  assert.equal(to('#/game/genshin/characters/furina/build'), null);
});

test('isSearchKey matches Ctrl/Cmd+K only', async () => {
  const { isSearchKey } = await import('../src/nav.js');
  assert.equal(isSearchKey({ ctrlKey: true, key: 'k' }), true);
  assert.equal(isSearchKey({ metaKey: true, key: 'K' }), true);
  assert.equal(isSearchKey({ key: 'k' }), false);
  assert.equal(isSearchKey({ ctrlKey: true, shiftKey: true, key: 'k' }), false);
  assert.equal(isSearchKey({ ctrlKey: true, altKey: true, key: 'k' }), false);
  assert.equal(isSearchKey({ ctrlKey: true, key: 'j' }), false);
  assert.equal(isSearchKey(null), false);
});

test('railActive picks the active rail item and keeps old routes on Home', async () => {
  const { railActive, parseRoute } = await import('../src/nav.js');
  const ids = ['genshin', 'hsr'];
  assert.equal(railActive(parseRoute('#/'), ids), 'home');
  assert.equal(railActive(parseRoute('#/game/hsr/plan'), ids), 'hsr');
  assert.equal(railActive(parseRoute('#/game/unknown'), ids), 'home');
  assert.equal(railActive(parseRoute('#/settings/games'), ids), 'settings');
  assert.equal(railActive(parseRoute('#/pulls'), ids), 'home');
});

test('history and back/forward still work across the rail routes', () => {
  let h = history('#/');
  h = visit(h, '#/game/genshin');
  h = visit(h, '#/settings/games');
  assert.equal(canBack(h), true);
  assert.equal(move(h, -1).stack[move(h, -1).i], '#/game/genshin');
});

test('homeView maps old and new Home routes', async () => {
  const { homeView } = await import('../src/nav.js');
  assert.deepEqual(homeView(parseRoute('#/')), { home: true, tab: 'today' });
  assert.deepEqual(homeView(parseRoute('')), { home: true, tab: 'today' });
  assert.deepEqual(homeView(parseRoute('#/home')), { home: true, tab: 'today' });
  assert.deepEqual(homeView(parseRoute('#/home/week')), { home: true, tab: 'week' });
  assert.deepEqual(homeView(parseRoute('#/home/bogus')), { home: true, tab: 'today' });
  // Andre ruter (alle de gamle) er ikke Home
  for (const h of ['#/pulls', '#/collection', '#/timeline', '#/profile', '#/compare', '#/achievements', '#/game/genshin', '#/settings', '#/wrapped/2026']) {
    assert.equal(homeView(parseRoute(h)).home, false, h);
  }
});

test('settingsSection finds the notifications page and ignores anchors and other pages', () => {
  assert.equal(settingsSection(parseRoute('#/settings/notifications')), 'notifications');
  assert.equal(settingsSection(parseRoute('#/settings')), null);
  assert.equal(settingsSection(parseRoute('#/settings/games')), 'games');
  assert.equal(settingsSection(parseRoute('#/settings/bogus')), null);
  assert.equal(settingsSection(parseRoute('#/game/notifications')), null);
  assert.equal(railActive(parseRoute('#/settings/notifications'), ['genshin']), 'settings');
});

test('settingsPage defaults to general and covers every section', async () => {
  const { settingsPage, SETTINGS_SECTIONS } = await import('../src/nav.js');
  assert.equal(settingsPage(parseRoute('#/settings')), 'general');
  assert.equal(settingsPage(parseRoute('#/settings/bogus')), 'general');
  assert.equal(settingsPage(parseRoute('#/pulls')), null);
  assert.deepEqual(SETTINGS_SECTIONS, ['general', 'tracking', 'interface', 'notifications', 'privacy', 'games', 'data']);
  for (const id of SETTINGS_SECTIONS) assert.equal(settingsPage(parseRoute(`#/settings/${id}`)), id);
});

test('startRoute opens a game only when it exists', async () => {
  const { startRoute } = await import('../src/nav.js');
  assert.equal(startRoute('home', ['genshin']), null);
  assert.equal(startRoute(undefined, ['genshin']), null);
  assert.equal(startRoute('genshin', ['genshin', 'hsr']), '#/game/genshin');
  assert.equal(startRoute('gone', ['genshin']), null);
});

test('search finds the monthly report page', () => {
  assert.deepEqual(search('monthly', games, chars, { year: 2026 }).map((x) => x.href), ['#/report']);
});

test('search finds the Reset lanes page on Home > Week', async () => {
  const { search } = await import('../src/nav.js');
  assert.deepEqual(search('reset lanes', [])[0], { label: 'Reset lanes', hint: 'Page', href: '#/home/week' });
});
