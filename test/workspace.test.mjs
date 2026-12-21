import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuFor, resolve, pick, LEGACY, GENRES } from '../src/workspace.js';

const gacha = { id: 'genshin', genre: 'gacha', pulls: { banners: [] } };
const ALL = ['collections', 'characters', 'teams', 'plan', 'banners', 'events', 'savings', 'prep', 'journal', 'versions', 'odds', 'season-board'];
const keys = (m) => m.map((s) => [s.key, s.items.map((i) => i.key)]);

test('mode runs follows Endgame in Progress, with a configured name and no tabs', () => {
  const game = { id: 'example', genre: 'gacha', modeRuns: { label: 'Trials' } };
  const route = resolve(['mode-runs'], game);
  const menu = menuFor(game, ['endgame', 'mode-runs', 'achievements']);
  const { item, section, view } = pick(menu, route);
  assert.equal(section.key, 'progress');
  assert.deepEqual(section.items.map(i => i.key), ['endgame', 'mode-runs', 'achievements']);
  assert.deepEqual(item, { key: 'mode-runs', label: 'Trials', href: '#/game/example/mode-runs', views: [], icon: 'flag' });
  assert.equal(view, '');
  const hidden = menuFor(game, ['endgame']);
  assert.ok(!hidden.flatMap(s => s.items).some(i => i.key === 'mode-runs'));
  assert.equal(pick(hidden, route).item.key, 'overview');
});

test('the game route renders the configured runs page without a character module', async () => {
  const { render } = await import('./helpers/render.mjs');
  const game = {
    id: 'example', name: 'Example', genre: 'gacha', features: ['mode-runs'],
    checklist: { reset: { hour: 4, utcOffset: 1 } },
    modeRuns: { label: 'Trials', pathWord: 'Road', paths: [], modes: [
      { id: 'a', name: 'Alpha run', pointsLabel: 'Points', pointsMax: null, levels: [], stages: [] },
    ] },
  };
  const state = { games: [game], sessions: [], owned: {}, modeRuns: {} };
  const previous = globalThis.window;
  globalThis.window = { atlas: { setModeRuns() { assert.fail('render must not save'); } } };
  try {
    const html = await render('../../src/pages/Game.jsx', { game, state, tab: 'mode-runs' });
    assert.match(html, /<h2>Trials<\/h2>/);
    assert.match(html, /Alpha run/);
    assert.match(html, />Log run<\/button>/);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('ranks follows Roster with the game label and falls back to Roster without the feature', () => {
  const game = { id: 'example', genre: 'gacha', ranks: { plural: 'Stars' } };
  const route = resolve(['characters', 'ranks'], game);
  assert.equal(route.item, '');
  assert.equal(route.view, 'ranks');
  const visible = pick(menuFor(game, ['characters', 'ranks']), route);
  assert.equal(visible.view, 'ranks');
  assert.equal(visible.item.views[0].key, 'roster');
  assert.deepEqual(visible.item.views[1], { key: 'ranks', label: 'Stars', href: '#/game/example/characters/ranks' });
  const hidden = pick(menuFor(game, ['characters']), route);
  assert.equal(hidden.view, 'roster');
  assert.ok(!hidden.item.views.some((v) => v.key === 'ranks'));
});

test('gacha with every feature has the four sections', () => {
  const m = menuFor(gacha, ALL);
  assert.deepEqual(keys(m), [
    ['play', ['overview', 'versions', 'journal']],
    ['account', ['characters', 'teams', 'collection']],
    ['pulls', ['pulls']],
    ['progress', ['plan']],
  ]);
  const pulls = m[2].items[0];
  assert.deepEqual(pulls.views.map((v) => v.href), ['#/game/genshin/pulls/banners', '#/game/genshin/pulls/savings', '#/game/genshin/pulls/pity', '#/game/genshin/pulls/reruns', '#/game/genshin/pulls/luck', '#/game/genshin/pulls/spending', '#/game/genshin/pulls/odds']);
  assert.deepEqual(m[3].items[0].views.map((v) => v.key), ['upgrades', 'sources', 'prep']);
  assert.equal(m[0].items[0].href, '#/game/genshin');
  assert.equal(m[1].items[2].href, '#/game/genshin/collection');
  assert.equal(m[1].items[2].external, undefined, 'Collection is a page inside the workspace');
});

test('pages whose feature the game lacks are hidden, and empty sections are dropped', () => {
  const m = menuFor({ id: 'hsr', genre: 'gacha' }, ['journal', 'versions']);
  assert.deepEqual(keys(m), [['play', ['overview', 'versions', 'journal']]]);
  assert.deepEqual(keys(menuFor({ id: 'x' }, [])), [['play', ['overview']]]);
});

test('single view means no sub-tabs but the item still knows its view', () => {
  const m = menuFor(gacha, ['plan']);
  const plan = m.find((s) => s.key === 'progress').items[0];
  assert.deepEqual(plan.views.map((v) => v.key), ['upgrades', 'sources']); // By source (idea 111) shares the plan feature
  assert.equal(plan.view, 'upgrades');
  // Pity needs a pulls setup on the game itself.
  const noPulls = menuFor({ id: 'z', genre: 'gacha' }, ['banners', 'savings']).find((s) => s.key === 'pulls').items[0];
  assert.deepEqual(noPulls.views.map((v) => v.key), ['banners', 'savings', 'reruns']);
  const onlyPity = menuFor(gacha, []).find((s) => s.key === 'pulls').items[0];
  assert.deepEqual([onlyPity.views.map((v) => v.key), onlyPity.view], [['pity', 'luck', 'spending'], 'pity']);
  // Odds (idea 107) only shows for games that list the 'odds' feature (ZZZ has no checked rates).
  const withOdds = menuFor(gacha, ['odds']).find((s) => s.key === 'pulls').items[0];
  assert.deepEqual(withOdds.views.map((v) => v.key), ['pity', 'luck', 'spending', 'odds']);
  // Banner plan (#186) comes after Odds and only shows for games with the 'pair' feature.
  const withPair = menuFor(gacha, ['odds', 'pair']).find((s) => s.key === 'pulls').items[0];
  assert.deepEqual(withPair.views.map((v) => v.key), ['pity', 'luck', 'spending', 'odds', 'pair']);
  assert.equal(withPair.views.at(-1).label, 'Banner plan');
  assert.equal(menuFor(gacha, ['odds']).find((s) => s.key === 'pulls').items[0].views.some((v) => v.key === 'pair'), false);
});

test('life-sim template has Play, Season and Collect', () => {
  const g = { id: 'pp', genre: 'life-sim' };
  assert.deepEqual(keys(menuFor(g, ALL)), [
    ['play', ['overview', 'versions', 'journal']],
    ['season', ['board', 'plan']],
    ['collect', ['collections', 'characters', 'collection']],
  ]);
  assert.deepEqual(keys(menuFor(g, ['journal'])), [['play', ['overview', 'journal']]]);
});

test('unknown genre falls back to gacha; bad input gives an empty menu', () => {
  assert.deepEqual(keys(menuFor({ id: 'a', genre: 'moba' }, ['teams'])).map((x) => x[0]), ['play', 'account']);
  assert.deepEqual(menuFor(null, ALL), []);
  assert.deepEqual(menuFor({}, ALL), []);
  assert.deepEqual(menuFor(gacha, undefined).map((s) => s.key), ['play', 'pulls']);
  assert.deepEqual(GENRES, ['gacha', 'life-sim', 'playtime']);
});

test('counts show only when positive numbers', () => {
  const m = menuFor(gacha, ALL, { characters: 62, teams: 0, plan: undefined, journal: NaN });
  const all = m.flatMap((s) => s.items);
  assert.equal(all.find((i) => i.key === 'characters').count, 62);
  for (const k of ['teams', 'plan', 'journal']) assert.equal('count' in all.find((i) => i.key === k), false);
});

test('resolve: new routes, default page and character detail', () => {
  assert.deepEqual(resolve([], gacha), { page: 'overview', view: '', item: '', sub: '', redirect: null });
  assert.deepEqual(resolve(['overview'], gacha).page, 'overview');
  assert.deepEqual(resolve(['pulls', 'savings'], gacha), { page: 'pulls', view: 'savings', item: '', sub: '', redirect: null });
  assert.deepEqual(resolve(['plan'], gacha).view, '');
  assert.deepEqual(resolve(['characters', 'furina', 'build'], gacha), { page: 'characters', view: '', item: 'furina', sub: 'build', redirect: null });
  assert.deepEqual(resolve(['characters', undefined, ''], gacha).item, '');
});

test('resolve: old tab routes map to their new place', () => {
  assert.equal(resolve(['banners'], gacha).redirect, '#/game/genshin/pulls/banners');
  assert.equal(resolve(['savings'], gacha).redirect, '#/game/genshin/pulls/savings');
  assert.equal(resolve(['prep'], gacha).redirect, '#/game/genshin/plan/prep');
  assert.deepEqual(Object.keys(LEGACY).sort(), ['banners', 'prep', 'savings']);
  // Old tabs that kept their name are not redirected.
  for (const t of ['overview', 'characters', 'teams', 'plan', 'journal', 'versions']) assert.equal(resolve([t], gacha).redirect, null, t);
  // A game id is never confused with prototype keys.
  assert.equal(resolve(['constructor'], gacha).redirect, null);
});

test('every old tab lands on a page that the menu has', () => {
  const m = menuFor(gacha, ALL);
  for (const t of ['overview', 'characters', 'teams', 'plan', 'banners', 'savings', 'prep', 'journal', 'versions']) {
    const r = resolve([t], gacha);
    const { item, view, known } = pick(m, r);
    assert.ok(known, t);
    assert.equal(item.key, r.page);
    if (r.view) assert.equal(view, r.view);
  }
});

test('Overview keeps its base URL and offers Now and This week for both genres', () => {
  for (const game of [gacha, { id: 'petit-planet', genre: 'life-sim' }]) {
    const menu = menuFor(game, []);
    const first = menu[0].items[0];
    assert.equal(first.href, '#/game/' + game.id);
    assert.deepEqual(first.views.map((v) => v.label), ['Now', 'This week']);
    assert.equal(first.views[1].href, first.href + '/overview/week');
    assert.equal(resolve(['overview', 'week']).view, 'week');
    assert.equal(pick(menu, resolve(['overview', 'week'])).view, 'week');
    for (const path of [[], ['overview'], ['overview', 'unknown']]) assert.equal(pick(menu, resolve(path)).view, 'now');
  }
});

test('pick falls back to the overview for unknown or hidden pages and to the first view', () => {
  const m = menuFor({ id: 'hsr', genre: 'gacha' }, ['journal']);
  assert.equal(pick(m, resolve(['teams'], gacha)).item.key, 'overview');
  assert.equal(pick(m, resolve(['teams'], gacha)).known, false);
  assert.equal(pick(m, resolve(['nope'], gacha)).section.key, 'play');
  const full = menuFor(gacha, ALL);
  assert.equal(pick(full, { page: 'pulls', view: 'zzz' }).view, 'banners');
  assert.equal(pick(full, { page: 'pulls', view: 'pity' }).view, 'pity');
  // Collection is an internal page of the game.
  assert.equal(pick(full, { page: 'collection' }).item.key, 'collection');
  assert.deepEqual(pick([], { page: 'overview' }), { item: null, view: '', section: null });
});

test('Progress › Endgame shows for a game whose only feature is endgame (#151)', () => {
  const m = menuFor({ id: 'hsr', genre: 'gacha' }, ['endgame']).find((s) => s.key === 'progress');
  assert.deepEqual(m.items.map((i) => i.key), ['endgame']);
  assert.equal(m.items[0].href, '#/game/hsr/endgame');
});

test('Progress has Endgame after Plan, only with the endgame feature (idea 117)', () => {
  const g = { id: 'genshin', genre: 'gacha' };
  const keys = (f) => menuFor(g, f).find((s) => s.key === 'progress').items.map((i) => i.key);
  assert.deepEqual(keys(['plan', 'endgame', 'records']), ['plan', 'endgame', 'hall-of-fame']);
  assert.deepEqual(keys(['plan', 'records']), ['plan', 'hall-of-fame']);
  assert.equal(menuFor(g, ['endgame']).find((s) => s.key === 'progress').items[0].href, '#/game/genshin/endgame');
});

test('Sessions (ideas 113 and 125): Journal and Plan views, old journal links open Journal', () => {
  const m = menuFor(gacha, ['journal']);
  const s = m[0].items.find((i) => i.key === 'journal');
  assert.equal(s.label, 'Sessions');
  assert.deepEqual(s.views.map((v) => [v.key, v.label, v.href]), [['journal', 'Journal', '#/game/genshin/journal/journal'], ['plan', 'Plan', '#/game/genshin/journal/plan']]);
  assert.equal(s.view, 'journal');
  assert.equal(s.href, '#/game/genshin/journal');
  const r = resolve(['journal'], gacha);
  assert.equal(pick(m, r).view, 'journal');
  assert.equal(pick(m, resolve(['journal', 'plan'], gacha)).view, 'plan');
  assert.equal(menuFor({ id: 'x', genre: 'life-sim' }, ['journal'])[0].items.find((i) => i.key === 'journal').views.length, 2);
  assert.equal(menuFor(gacha, []).flatMap((x) => x.items).some((i) => i.key === 'journal'), false);
});

test('Versions has the Recap view in both templates, and an unknown view falls back to the first (ideas 105 and 127)', () => {
  for (const g of [{ id: 'genshin', genre: 'gacha' }, { id: 'petit-planet', genre: 'life-sim' }]) {
    const m = menuFor(g, ['versions']);
    const v = m[0].items.find((i) => i.key === 'versions');
    assert.deepEqual(v.views.map((x) => x.key), ['timeline', 'update', 'livestream', 'recap']);
    assert.equal(v.views[3].href, `#/game/${g.id}/versions/recap`);
    assert.equal(pick(m, { page: 'versions', view: 'recap' }).view, 'recap');
    assert.equal(pick(m, { page: 'versions', view: '' }).view, 'timeline', 'plain #/game/<id>/versions still opens the timeline');
    assert.equal(pick(m, { page: 'versions', view: 'zzz' }).view, 'timeline');
  }
  assert.equal(menuFor({ id: 'x', genre: 'gacha' }, []).flatMap((s) => s.items).some((i) => i.key === 'versions'), false, 'no versions feature, no Recap');
});

test('Spending is a Pulls view for every game with a pulls config, and for none without', () => {
  const withPulls = menuFor({ id: 'genshin', genre: 'gacha', pulls: {} }, []).find((s) => s.key === 'pulls').items[0];
  assert.ok(withPulls.views.some((v) => v.key === 'spending' && v.label === 'Spending' && v.href === '#/game/genshin/pulls/spending'));
  const keys = withPulls.views.map((v) => v.key);
  assert.equal(keys.indexOf('spending'), keys.indexOf('luck') + 1, 'right after Luck');
  const none = menuFor({ id: 'z', genre: 'gacha' }, ['banners']).find((s) => s.key === 'pulls').items[0];
  assert.equal((none.views || []).some((v) => v.key === 'spending'), false);
  assert.deepEqual(resolve(['pulls', 'spending'], { id: 'genshin', genre: 'gacha', pulls: {} }), { page: 'pulls', view: 'spending', item: '', sub: '', redirect: null });
});

test('game achievements follow Endgame only with feature support', () => {
  const pages = feats => menuFor(gacha, feats).find(s => s.key === 'progress').items;
  const items = pages(['endgame', 'achievements']);
  assert.deepEqual(items.map(i => i.key), ['endgame', 'achievements']);
  assert.equal(items[1].href, '#/game/genshin/achievements');
  assert.deepEqual(pages(['endgame']).map(i => i.key), ['endgame']);
});

test('Play › Today appears only for games with the realm feature, after Overview', () => {
  const play = (f) => menuFor(gacha, f)[0].items.map((i) => i.key);
  assert.deepEqual(play(['journal', 'realm']), ['overview', 'today', 'journal']);
  assert.deepEqual(play(['journal']), ['overview', 'journal']);
  assert.equal(menuFor(gacha, ['realm'])[0].items[1].href, '#/game/genshin/today');
  assert.equal(pick(menuFor(gacha, ['realm']), resolve(['today'], gacha)).item.key, 'today');
  assert.equal(pick(menuFor(gacha, []), resolve(['today'], gacha)).item.key, 'overview', 'hidden page falls back to the overview');
});

test('Account › Scanner appears only with the scanner feature, after Codex, and routes to Health', () => {
  const account = (f) => menuFor(gacha, f).find((s) => s.key === 'account').items.map((i) => i.key);
  assert.deepEqual(account(['characters', 'codex', 'scanner']).slice(-2), ['codex', 'scanner']);
  assert.equal(account(['characters', 'codex']).includes('scanner'), false);
  const item = menuFor(gacha, ['scanner']).find((s) => s.key === 'account').items[0];
  assert.equal(item.href, '#/game/genshin/scanner');
  assert.equal(item.view, 'health');
  assert.deepEqual(resolve(['scanner', 'health'], gacha), { page: 'scanner', view: 'health', item: '', sub: '', redirect: null });
  assert.equal(pick(menuFor(gacha, []), resolve(['scanner'], gacha)).item.key, 'overview', 'hidden page falls back to the overview');
});

test('Scanner view links', () => {
  const item = menuFor(gacha, ['scanner']).find((s) => s.key === 'account').items[0];
  assert.deepEqual(item.views.map((v) => [v.key, v.href]), [['health', '#/game/genshin/scanner/health'], ['activity', '#/game/genshin/scanner/activity'], ['review', '#/game/genshin/scanner/review']]);
});

test('Scanner has Health, Activity and Review, and the Scanner item shows the open reviews as its count', () => {
  const m = menuFor(gacha, ['scanner'], { scanner: 3 });
  const item = m.find((s) => s.key === 'account').items[0];
  assert.deepEqual(item.views.map((v) => v.key), ['health', 'activity', 'review']);
  assert.equal(item.count, 3);
  assert.equal(menuFor(gacha, ['scanner'], { scanner: 0 }).find((s) => s.key === 'account').items[0].count, undefined);
  assert.equal(menuFor(gacha, ['scanner'], { scanner: undefined }).find((s) => s.key === 'account').items[0].count, undefined);
});

test('Home journal (idea 72) is under Season after Plan, only with the homes feature, life-sim only', () => {
  const pp = { id: 'petit-planet', genre: 'life-sim' };
  const season = (f, g = pp) => menuFor(g, f).find((s) => s.key === 'season');
  assert.deepEqual(season([...ALL, 'homes']).items.map((i) => i.key), ['board', 'plan', 'home-journal']);
  const item = season(['homes']).items[0];
  assert.deepEqual([item.key, item.label, item.href, item.views], ['home-journal', 'Home journal', '#/game/petit-planet/home-journal', []]);
  assert.equal(menuFor(pp, ALL).flatMap((s) => s.items).some((i) => i.key === 'home-journal'), false, 'no homes feature, no page');
  assert.equal(menuFor({ id: 'genshin', genre: 'gacha' }, [...ALL, 'homes']).flatMap((s) => s.items).some((i) => i.key === 'home-journal'), false);
  const m = menuFor(pp, ['homes']);
  assert.equal(pick(m, resolve(['home-journal'], pp)).item.key, 'home-journal');
  assert.equal(pick(menuFor(pp, ALL), resolve(['home-journal'], pp)).item.key, 'overview', 'a hidden page falls back to the overview');
});

test('Bag (idea 99) is a Plan view after Goals, and only for a game with the bag feature', () => {
  const views = (feats) => menuFor(gacha, feats).find((s) => s.key === 'progress').items[0].views.map((v) => v.key);
  assert.deepEqual(views(['plan', 'goals', 'bag']), ['upgrades', 'sources', 'goals', 'bag']);
  assert.deepEqual(views(['plan', 'goals']), ['upgrades', 'sources', 'goals']);
  assert.equal(menuFor(gacha, ['plan', 'bag']).find((s) => s.key === 'progress').items[0].views.find((v) => v.key === 'bag').href, '#/game/genshin/plan/bag');
});

test('Play › Today shows with realm or cooldowns (a needs list means any of them) and hides with neither', () => {
  const play = (f) => menuFor(gacha, f)[0].items.map((i) => i.key);
  assert.deepEqual(play(['cooldowns']), ['overview', 'today']);
  assert.deepEqual(play(['realm']), ['overview', 'today']);
  assert.deepEqual(play(['realm', 'cooldowns']), ['overview', 'today']);
  assert.deepEqual(play(['journal']), ['overview', 'journal']);
  assert.equal(pick(menuFor(gacha, ['cooldowns']), resolve(['today'], gacha)).item.key, 'today');
  assert.deepEqual(play([]), ['overview']);
});

test('Story is a feature-gated Characters view even with a filter in the hash', () => {
  const menu = menuFor(gacha, ['characters', 'patch-changes', 'story']);
  const item = menu.find(s => s.key === 'account').items.find(i => i.key === 'characters');
  assert.deepEqual(item.views.map(v => v.key), ['roster', 'notes', 'patch-changes', 'story']);
  assert.equal(item.views[3].href, '#/game/genshin/characters/story');
  for (const part of ['story', 'story?show=done']) {
    const route = resolve(['characters', part], gacha);
    assert.equal(route.view, 'story');
    assert.equal(route.item, '');
  }
});

test('Characters has Roster and Notes, plus Patch changes only with the patch-changes feature (idea 98)', () => {
  const chars = (feats) => menuFor(gacha, feats).find((x) => x.key === 'account').items.find((i) => i.key === 'characters');
  const withIt = chars(['characters', 'patch-changes']);
  assert.deepEqual(withIt.views.map((v) => [v.key, v.href]), [['roster', '#/game/genshin/characters/roster'], ['notes', '#/game/genshin/characters/notes'], ['patch-changes', '#/game/genshin/characters/patch-changes']]);
  assert.equal(withIt.view, 'roster');
  assert.deepEqual(chars(['characters']).views.map(v => v.key), ['roster', 'notes']);
  assert.deepEqual(resolve(['characters', 'notes'], gacha), { page: 'characters', view: 'notes', item: '', sub: '', redirect: null });
});

test('resolve: the views of Characters are not character ids (idea 98)', () => {
  assert.deepEqual(resolve(['characters', 'patch-changes'], gacha), { page: 'characters', view: 'patch-changes', item: '', sub: '', redirect: null });
  assert.deepEqual(resolve(['characters', 'roster'], gacha), { page: 'characters', view: 'roster', item: '', sub: '', redirect: null });
  assert.deepEqual(resolve(['characters', 'furina', 'build'], gacha), { page: 'characters', view: '', item: 'furina', sub: 'build', redirect: null });
  assert.deepEqual(resolve(['characters'], gacha), { page: 'characters', view: '', item: '', sub: '', redirect: null });
  const menu = menuFor(gacha, ['characters', 'patch-changes']);
  assert.equal(pick(menu, resolve(['characters'], gacha)).view, 'roster');
  assert.equal(pick(menu, resolve(['characters', 'furina'], gacha)).view, 'roster');
  assert.equal(pick(menu, resolve(['characters', 'patch-changes'], gacha)).view, 'patch-changes');
});

test('rolls alone opens Gear without tabs, including on the direct route', () => {
  const menu = menuFor(gacha, ['rolls']);
  for (const path of [['gear'], ['gear', 'rolls'], ['gear', 'artifacts']]) {
    const { section, item, view } = pick(menu, resolve(path, gacha));
    assert.equal(section.key, 'account');
    assert.equal(item.key, 'gear');
    assert.deepEqual(item.views, []);
    assert.equal(view, 'rolls');
  }
});

test('Upgrade history follows Artifacts without changing the Gear default', () => {
  const menu = menuFor(gacha, ['gear', 'rolls']);
  const { item, view } = pick(menu, resolve(['gear'], gacha));
  assert.equal(view, 'weapons');
  assert.deepEqual(item.views.map(v => v.key), ['weapons', 'artifacts', 'history', 'rolls']);
  assert.deepEqual(item.views[2], { key: 'history', label: 'Upgrade history', href: '#/game/genshin/gear/history' });
  assert.equal(pick(menu, resolve(['gear', 'history'], gacha)).view, 'history');
  assert.deepEqual(item.views[3], { key: 'rolls', label: 'Substat rolls', href: '#/game/genshin/gear/rolls' });
  assert.equal(pick(menu, resolve(['gear', 'rolls'], gacha)).view, 'rolls');
  assert.equal(pick(menuFor(gacha, ['gear']), resolve(['gear', 'rolls'], gacha)).view, 'weapons');
});

test('the Gear route renders the rolls page for a manual game with no characters selected', async () => {
  const { render } = await import('./helpers/render.mjs');
  const game = { id: 'hsr', genre: 'gacha', features: ['rolls'], gear: { source: 'manual', slots: [], props: [] } };
  const state = { sessions: [], owned: {} };
  const html = await render('../../src/pages/Game.jsx', { game, state, tab: 'gear', item: 'rolls' });
  assert.match(html, /href="#\/game\/hsr\/characters\/roster">Open characters/);
  assert.doesNotMatch(html, /href="#\/game\/hsr\/gear\//);
});

test('gear defaults to weapons', () => {
  const menu = menuFor(gacha, ['gear']);
  const { item, view } = pick(menu, resolve(['gear'], gacha));
  assert.deepEqual(item.views.map(v => v.key), ['weapons', 'artifacts', 'history']);
  const other = { ...gacha, id: 'zzz' };
  const views = pick(menuFor(other, ['gear']), resolve(['gear'], other)).item.views;
  assert.ok(!views.some(v => v.key === 'history'));
  assert.equal(view, 'weapons');
});

test('Versions has a Livestream view after Update day for every game with patches, and none without (idea 104)', () => {
  for (const g of [{ id: 'genshin', genre: 'gacha' }, { id: 'petit-planet', genre: 'life-sim' }]) {
    const m = menuFor(g, ['versions']);
    const v = m[0].items.find((i) => i.key === 'versions');
    const keys = v.views.map((x) => x.key);
    assert.equal(keys.indexOf('livestream'), keys.indexOf('update') + 1);
    assert.equal(v.views.find((x) => x.key === 'livestream').label, 'Livestream');
    assert.equal(v.views.find((x) => x.key === 'livestream').href, `#/game/${g.id}/versions/livestream`);
    assert.equal(pick(m, { page: 'versions', view: 'livestream' }).view, 'livestream');
    assert.equal(menuFor(g, []).flatMap((s) => s.items).some((i) => i.key === 'versions'), false);
  }
});

test('Season board (spec 69) is the first Season page and only shows with feature season-board', () => {
  const g = { id: 'pp', genre: 'life-sim' };
  const season = (f) => menuFor(g, f).find((s) => s.key === 'season')?.items.map((i) => [i.key, i.label, i.href]);
  assert.deepEqual(season(['season-board', 'goals']), [['board', 'Season board', '#/game/pp/board'], ['plan', 'Plan', '#/game/pp/plan']]);
  assert.deepEqual(season(['goals']), [['plan', 'Plan', '#/game/pp/plan']]);
  assert.equal(menuFor({ id: 'x', genre: 'gacha' }, ['season-board']).some((s) => s.key === 'season'), false);
});

test('Collections is the first Collect page for life-sim and only with the collections feature (idea 70)', () => {
  const g = { id: 'pp', genre: 'life-sim' };
  const collect = (f) => menuFor(g, f).find((s) => s.key === 'collect')?.items.map((i) => i.key);
  assert.deepEqual(collect(['collections', 'characters']), ['collections', 'characters', 'collection']);
  assert.deepEqual(collect(['characters']), ['characters', 'collection']);
  assert.equal(menuFor(g, ['collections']).find((s) => s.key === 'collect').items[0].href, '#/game/pp/collections');
  assert.equal(menuFor({ id: 'gi', genre: 'gacha' }, ['collections', 'characters']).some((s) => s.items.some((i) => i.key === 'collections')), false);
});

// Spill brukeren la til selv (spec 67): bare sider som virker uten spilldata.
test('custom games: the side menu has only pages that need no game data', async () => {
  const { createRequire } = await import('node:module');
  const CG = createRequire(import.meta.url)('../electron/customgames.cjs');
  const labels = (template) => {
    const g = CG.gameShape({ id: 'u-x', name: 'X', process: 'X.exe', accent: '#FF9A72', template });
    return menuFor(g, g.features.filter((f) => ['journal', 'goals'].includes(f))).map((s) => [s.label, s.items.map((i) => i.label)]);
  };
  assert.deepEqual(labels('gacha'), [['Play', ['Overview', 'Sessions']], ['Progress', ['Plan']]]);
  assert.deepEqual(labels('life-sim'), [['Play', ['Overview', 'Sessions']], ['Season', ['Plan']]]);
  assert.deepEqual(labels('playtime'), [['Play', ['Overview', 'Sessions']]]);
  assert.ok(GENRES.includes('playtime'));
});

test('playtime genre falls back nowhere: it has its own template and an unknown genre still gets gacha', () => {
  const m = menuFor({ id: 'u-x', genre: 'playtime' }, ['journal', 'goals', 'characters', 'plan']);
  assert.deepEqual(keys(m), [['play', ['overview', 'journal']]]);
  assert.ok(menuFor({ id: 'u-y', genre: 'nope' }, ['plan']).some((s) => s.key === 'progress'));
});

test('Exploration follows Achievements in Progress and needs the exploration feature', () => {
  const pages = feats => menuFor({ id: 'nte', genre: 'gacha' }, feats).find(s => s.key === 'progress').items;
  const items = pages(['achievements', 'exploration']);
  assert.deepEqual(items.map(i => i.key), ['achievements', 'exploration']);
  assert.equal(items[1].href, '#/game/nte/exploration');
  assert.deepEqual(pages(['achievements']).map(i => i.key), ['achievements']);
});

test('Gallery follows Sessions only when enabled in either game template', () => {
  for (const genre of GENRES) {
    const game = { id: 'example', genre };
    const pages = features => menuFor(game, features)[0].items.map(p => p.key);
    assert.ok(!pages(['journal']).includes('gallery'));
    const keys = pages(['journal', 'gallery']);
    assert.equal(keys[keys.indexOf('journal') + 1], 'gallery');
  }
});

test('Gaps follows Roster only when enabled and never resolves as a character', () => {
  const views = feats => menuFor(gacha, feats).find(s => s.key === 'account').items.find(i => i.key === 'characters').views.map(v => v.key);
  assert.deepEqual(views(['characters','gaps']).slice(0,2), ['roster','gaps']);
  assert.ok(!views(['characters']).includes('gaps'));
  assert.deepEqual(resolve(['characters','gaps'], gacha), { page:'characters', view:'gaps', item:'', sub:'', redirect:null });
});

test('life-sim Today follows Overview only with cooldowns', () => {
  const pages = features => menuFor({ id: 'p', genre: 'life-sim' }, features)[0].items;
  assert.equal(pages([]).some(i => i.key === 'today'), false);
  assert.equal(pages(['cooldowns'])[1].href, '#/game/p/today');
});

test('a gacha game with journal and goals but no pulls has only Play and Progress (Wuthering Waves)', () => {
  const m = menuFor({ id: 'wuwa', genre: 'gacha' }, ['journal', 'goals']);
  assert.deepEqual(m.map((s) => s.key), ['play', 'progress']);
  assert.ok(!m.some((s) => ['account', 'pulls'].includes(s.key)));
});

test('Teams gets a stat check view for games with team-check, labelled by the game', () => {
  const teamsItem = (game, features) => menuFor(game, features).flatMap((s) => s.items).find((i) => i.key === 'teams');
  const game = { ...gacha, teamCheck: { label: 'Energy check' } };
  const item = teamsItem(game, ['teams', 'team-check']);
  assert.deepEqual(item.views.map((v) => [v.label, v.href]), [['Teams', '#/game/genshin/teams/teams'], ['Energy check', '#/game/genshin/teams/check']]);
  assert.equal(item.href, '#/game/genshin/teams');
  assert.equal(teamsItem(gacha, ['teams', 'team-check']).views[1].label, 'Stat check');
  assert.deepEqual(teamsItem(game, ['teams']).views, []);
  const menu = menuFor(game, ['teams', 'team-check']);
  assert.equal(pick(menu, resolve(['teams', 'check'], game)).view, 'check');
  assert.equal(pick(menu, resolve(['teams', 'nope'], game)).view, 'teams');
  assert.equal(pick(menu, resolve(['teams'], game)).view, 'teams');
});
