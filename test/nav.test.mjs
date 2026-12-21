import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuFor } from '../src/workspace.js';
import { iconFor, INSIGHTS_ICONS } from '../src/menuIcons.js';
import { SHORTCUTS_HREF, HOME_LINKS, INSIGHTS_VIEWS, INSIGHTS_MENU, insightsLayout, insightsMenu, insightsView, insightsHref, legacyRedirect, settingsSection, railActive, parseRoute, search, history, visit, move, canBack, canForward } from '../src/nav.js';

const five = ['report', 'compare', 'timeline', 'wrapped', 'pulls'].map((k) => [k, k]);
const nine = [...five, ['first30', 'First 30 days'], ['shift', 'Attention shift'], ['roadmap', 'Roadmap'], ['resolutions', 'Resolutions']];

test('Insights assigns every built view once and switches after six', () => {
  const keys = INSIGHTS_MENU.flatMap((s) => s.views);
  assert.equal(keys.length, new Set(keys).size);
  for (const [key] of INSIGHTS_VIEWS) assert.ok(keys.includes(key), key);
  assert.deepEqual([5, 6, 7, 9].map((n) => insightsLayout(nine.slice(0, n))), ['tabs', 'tabs', 'menu', 'menu']);
});

test('Insights groups built views in menu order and keeps new views reachable', () => {
  const groups = (views) => insightsMenu(views).map((s) => [s.key, ...s.items.map((i) => i.key)]);
  assert.deepEqual(groups([]), []);
  assert.deepEqual(groups(five), [['reports', 'report', 'wrapped'], ['play', 'compare', 'timeline'], ['ahead', 'pulls']]);
  assert.deepEqual(groups(nine), [['reports', 'report', 'wrapped', 'resolutions'], ['play', 'compare', 'timeline', 'shift', 'first30'], ['ahead', 'roadmap', 'pulls']]);
  assert.deepEqual(groups([['future', 'Future'], ['pulls', 'Pulls']]), [['ahead', 'pulls', 'future']]);
  for (const item of insightsMenu(nine).flatMap((s) => s.items)) {
    assert.deepEqual(item, { key: item.key, label: new Map(nine).get(item.key), href: insightsHref(item.key), views: [], icon: iconFor(item.key, INSIGHTS_ICONS) });
  }
});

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
  assert.deepEqual(search('wrapped', games, chars, { year: 2026 }).map((x) => x.href), ['#/insights/wrapped/2026']);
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

test('search finds the per-game Collection page', () => {
  const r = search('collec', games, chars);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Genshin collection', '#/game/genshin/collection', 'Page']]);
});

test('search finds Pulls only for games with a pulls setup', () => {
  const g = [{ ...games[0], pulls: { banners: [] } }, games[1]];
  assert.deepEqual(search('pull', g, []).map((x) => x.href).filter((h) => h.startsWith('#/game')), ['#/game/genshin/pulls']);
});

test('search finds Records (the old Achievements page)', () => {
  assert.deepEqual(search('record', games, []).map((x) => [x.label, x.href, x.hint]), [['Records', '#/records', 'Page']]);
  assert.deepEqual(search('achiev', games, []), []);
});

test('search finds the Profile page', () => {
  const r = search('profile', [], []);
  assert.deepEqual(r.map((x) => [x.label, x.href, x.hint]), [['Profile', '#/profile', 'Page']]);
});

test('search finds Insights views', () => {
  assert.deepEqual(search('compar', games, []).map((x) => x.href), ['#/insights/compare']);
  assert.deepEqual(search('timel', [], []).map((x) => x.href), ['#/insights/timeline']);
  assert.deepEqual(search('first 30', [], []).map((x) => x.href), ['#/insights/first30']);
  assert.equal(insightsView(['insights', 'first30', 'nte']).param, 'nte');
  assert.deepEqual(INSIGHTS_VIEWS.map(([k]) => k).slice(0, 3), ['report', 'compare', 'first30']);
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
  assert.equal(railActive(parseRoute('#/insights/compare'), ids), 'home');
  assert.equal(railActive(parseRoute('#/records'), ids), 'home');
  assert.equal(railActive(parseRoute('#/profile'), ids), 'profile');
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
  const { settingsPage, SETTINGS_SECTIONS, SETTINGS_MENU } = await import('../src/nav.js');
  assert.equal(settingsPage(parseRoute('#/settings')), 'general');
  assert.equal(settingsPage(parseRoute('#/settings/bogus')), 'general');
  assert.equal(settingsPage(parseRoute('#/pulls')), null);
  assert.deepEqual(SETTINGS_SECTIONS, ['general', 'interface', 'notifications', 'tracking', 'games', 'privacy', 'data']);
  assert.deepEqual(SETTINGS_SECTIONS, SETTINGS_MENU.flatMap((s) => s.views));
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
  assert.deepEqual(search('monthly', games, chars, { year: 2026 }).map((x) => x.href), ['#/insights/report']);
});

test('search finds the Reset lanes page on Home > Week', async () => {
  const { search } = await import('../src/nav.js');
  assert.deepEqual(search('reset lanes', [])[0], { label: 'Reset lanes', hint: 'Page', href: '#/home/week' });
});

const navGames = [
  { id: 'hsr', features: [] },
  { id: 'genshin', features: ['characters'], pulls: { banners: [] } },
  { id: 'nte', features: ['characters'], pulls: { banners: [] } },
];
const go = (hash, g = navGames) => legacyRedirect(parseRoute(hash), g);

test('legacyRedirect sends every old top-level route to its new place', () => {
  assert.equal(go('#/collection'), '#/game/genshin/collection');
  assert.equal(go('#/pulls'), '#/game/genshin/pulls/pity');
  assert.equal(go('#/achievements'), '#/records');
  assert.equal(go('#/compare'), '#/insights/compare');
  assert.equal(go('#/timeline'), '#/insights/timeline');
  assert.equal(go('#/timeline/2025'), '#/insights/timeline/2025');
  assert.equal(go('#/report'), '#/insights/report');
  assert.equal(go('#/report/2026-11'), '#/insights/report/2026-11');
  assert.equal(go('#/wrapped'), '#/insights/wrapped');
  assert.equal(go('#/wrapped/2026'), '#/insights/wrapped/2026');
  assert.equal(go('#/wrapped/2026-03'), '#/insights/wrapped/2026-03');
});

test('legacyRedirect leaves new and unrelated routes alone and never loops', () => {
  for (const h of ['#/', '#/home/week', '#/insights/compare', '#/records', '#/profile', '#/settings/games', '#/game/genshin/collection', '#/game/genshin/pulls/pity']) assert.equal(go(h), null, h);
  for (const h of ['#/collection', '#/pulls', '#/achievements', '#/compare', '#/timeline/2025', '#/report/2026-11', '#/wrapped/2026']) assert.equal(go(go(h)), null, h);
});

test('legacyRedirect falls back to Home when no game fits and honours a custom collection check', () => {
  assert.equal(go('#/collection', []), '#/');
  assert.equal(go('#/pulls', [navGames[0]]), '#/');
  assert.equal(legacyRedirect(['collection'], navGames, (g) => g.id === 'nte'), '#/game/nte/collection');
});

test('Insights view parsing: known views, params and the default', () => {
  assert.equal(insightsView(['game', 'x']), null);
  assert.deepEqual(insightsView(['insights']), { view: 'report', param: '' });
  assert.deepEqual(insightsView(['insights', 'nope', '2026']), { view: 'report', param: '' });
  assert.deepEqual(insightsView(['insights', 'wrapped', '2026']), { view: 'wrapped', param: '2026' });
  assert.deepEqual(insightsView(['insights', 'compare']), { view: 'compare', param: '' });
  for (const [k] of INSIGHTS_VIEWS) assert.equal(insightsView(['insights', k]).view, k);
  assert.equal(insightsHref('report', '2026-12'), '#/insights/report/2026-12');
  assert.equal(insightsHref('compare'), '#/insights/compare');
});

test('Home header links go only to Insights and Records', () => {
  assert.deepEqual(HOME_LINKS, [['Insights', '#/insights'], ['Records', '#/records']]);
});

test('every command palette page resolves to a valid route', () => {
  const g = [
    { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', genre: 'gacha', pulls: { banners: [] } },
    { id: 'pp', name: 'Petit Planet', short: 'PP', genre: 'life-sim' },
  ];
  const feats = ['characters', 'pulls', 'banners', 'savings'];
  const groups = g.map((game) => ({ game, characters: [] }));
  const hits = [];
  for (const q of ['a', 'e', 'i', 'o', 'u', 's', 'r', 'p', 'c', 't', 'h', 'm']) hits.push(...search(q, g, groups, { year: 2026, max: 100 }));
  const pageHits = hits.filter((h) => h.hint === 'Page');
  assert.ok(pageHits.length >= 10);
  const top = new Set(['insights', 'records', 'profile', 'settings', 'home', 'whats-new', undefined]);
  for (const h of pageHits) {
    if (h.href === SHORTCUTS_HREF) continue; // overlay, not a route
    const r = parseRoute(h.href);
    assert.equal(legacyRedirect(r, g), null, `${h.href} is an old route`);
    if (r[0] === 'insights') assert.ok(INSIGHTS_VIEWS.some(([k]) => k === r[1]) || !r[1], h.href);
    else if (r[0] === 'game') {
      const game = g.find((x) => x.id === r[1]);
      const item = menuFor(game, feats).flatMap((s) => s.items).find((i) => i.key === r[2]);
      assert.ok(item && !item.external, h.href);
    } else assert.ok(top.has(r[0]), h.href);
  }
  assert.ok(pageHits.some((h) => h.href === '#/game/genshin/collection'));
  assert.ok(pageHits.some((h) => h.href === '#/game/pp/collection'));
  assert.ok(!pageHits.some((h) => h.href === '#/game/pp/pulls'));
});

test('search finds Hall of fame: all games and per game (only games with records)', () => {
  const games = [{ id: 'genshin', name: 'Genshin Impact', short: 'Genshin', features: ['records'] }, { id: 'hsr', name: 'Star Rail', features: [] }];
  const hits = search('hall of', games, []);
  assert.deepEqual(hits.map((h) => h.href).sort(), ['#/game/genshin/hall-of-fame', '#/records/hall-of-fame']);
});

test('search finds the keyboard shortcuts overlay', () => {
  const hit = search('shortcuts', games, chars);
  assert.equal(hit[0].label, 'Keyboard shortcuts');
  assert.equal(hit[0].href, SHORTCUTS_HREF);
});

test('settingsStorage matches only settings/data/storage', async () => {
  const { settingsStorage } = await import('../src/nav.js');
  assert.equal(settingsStorage(['settings', 'data', 'storage']), true);
  assert.equal(settingsStorage(['settings', 'data']), false);
  assert.equal(settingsStorage(['settings', 'data', 'restore']), false);
  assert.equal(settingsStorage(['home']), false);
});

test('settingsResets matches only settings/games/resets (spec 194)', async () => {
  const { settingsResets, settingsPage } = await import('../src/nav.js');
  assert.equal(settingsResets(['settings', 'games', 'resets']), true);
  assert.equal(settingsResets(['settings', 'games']), false);
  assert.equal(settingsResets(['settings', 'data', 'resets']), false);
  assert.equal(settingsResets(['home']), false);
  assert.equal(settingsPage(['settings', 'games', 'resets']), 'games');
});
