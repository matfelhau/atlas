import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPins, togglePin, isPinned, recordVisit, clearRecents, toggleFavouriteGame, railOrder, describe, pinnedItems, recentItems, searchBoost,
  RECENTS_MAX, PINNED_MAX, applyPins, visitFromHash,
} from '../src/pins.js';
import { search } from '../src/nav.js';

const games = [
  { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', icon: 'g.png' },
  { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', icon: 'h.png' },
  { id: 'zzz', name: 'Zenless Zone Zero', icon: 'z.png' },
];
const CHARS = { furina: { id: 'furina', name: 'Furina', icon: 'f.png' }, nahida: { id: 'nahida', name: 'Nahida', icon: 'n.png' } };
const mods = { genshin: { find: (id) => CHARS[id] || null, label: (n) => n } };
const env = { games, mod: (id) => mods[id] || null, pageLabel: (g, rest) => (rest[0] ? rest.join('/') : 'Overview'), charTab: (t) => (t === 'talents' ? 'Talents' : '') };
const T = 1_700_000_000_000;

test('togglePin pins and unpins across games without touching the input', () => {
  const p0 = emptyPins();
  const snap = JSON.stringify(p0);
  const p1 = togglePin(p0, 'genshin', 'furina');
  const p2 = togglePin(p1, 'hsr', 'kafka');
  assert.deepEqual(p2.pinned, [{ game: 'genshin', id: 'furina' }, { game: 'hsr', id: 'kafka' }]);
  assert.ok(isPinned(p2, 'hsr', 'kafka'));
  assert.deepEqual(togglePin(p2, 'genshin', 'furina').pinned, [{ game: 'hsr', id: 'kafka' }]);
  assert.equal(JSON.stringify(p0), snap);
  assert.ok(!isPinned(undefined, 'genshin', 'furina'));
});

test('togglePin stops at the cap but still unpins', () => {
  let p = emptyPins();
  for (let i = 0; i < PINNED_MAX + 3; i++) p = togglePin(p, 'genshin', `c${i}`);
  assert.equal(p.pinned.length, PINNED_MAX);
  assert.equal(togglePin(p, 'genshin', 'c0').pinned.length, PINNED_MAX - 1);
});

test('recordVisit puts the newest first, dedupes and caps recents', () => {
  let p = emptyPins();
  p = recordVisit(p, '#/game/genshin', T, games);
  p = recordVisit(p, '#/game/hsr/pulls/banners', T + 1, games);
  p = recordVisit(p, '#/game/genshin', T + 2, games);
  assert.deepEqual(p.recents.map((r) => r.href), ['#/game/genshin', '#/game/hsr/pulls/banners']);
  assert.equal(p.recents[0].at, T + 2);
  for (let i = 0; i < 40; i++) p = recordVisit(p, `#/game/genshin/characters/c${i}`, T + 10 + i, games);
  assert.equal(p.recents.length, RECENTS_MAX);
  assert.equal(p.recents[0].href, '#/game/genshin/characters/c39');
});

test('all tabs of one character are one recent entry, the latest tab wins', () => {
  let p = recordVisit(emptyPins(), '#/game/genshin/characters/furina', T, games);
  p = recordVisit(p, '#/game/genshin/characters/furina/talents', T + 1, games);
  assert.deepEqual(p.recents.map((r) => r.href), ['#/game/genshin/characters/furina/talents']);
});

test('recordVisit ignores unknown games, settings, home, bad input and a repeat of the same page', () => {
  const p = recordVisit(emptyPins(), '#/game/genshin', T, games);
  for (const href of ['#/game/nope', '#/settings', '#/', '', null, '#/game/genshin?x=1', `#/game/genshin/${'a'.repeat(300)}`, 'game/genshin']) {
    assert.equal(recordVisit(p, href, T + 1, games).recents, p.recents, String(href));
  }
  assert.equal(recordVisit(p, '#/game/genshin', NaN, games).recents, p.recents);
  assert.equal(recordVisit(p, '#/game/genshin', T + 5, games).recents, p.recents);
  assert.equal(recordVisit(p, '#/collection', T + 5, games).recents.length, 2);
});

test('clearRecents keeps pins and favourites', () => {
  let p = togglePin(emptyPins(), 'genshin', 'furina');
  p = toggleFavouriteGame(recordVisit(p, '#/game/genshin', T, games), 'hsr');
  const c = clearRecents(p);
  assert.deepEqual(c.recents, []);
  assert.deepEqual(c.pinned, p.pinned);
  assert.deepEqual(c.favourites, ['hsr']);
});

test('railOrder puts favourites first in the order they were chosen, the rest as before', () => {
  assert.deepEqual(railOrder(games, []).map((g) => g.id), ['genshin', 'hsr', 'zzz']);
  assert.deepEqual(railOrder(games, ['zzz']).map((g) => g.id), ['zzz', 'genshin', 'hsr']);
  assert.deepEqual(railOrder(games, ['zzz', 'hsr']).map((g) => g.id), ['zzz', 'hsr', 'genshin']);
  // Fjernet spill i favorittene ignoreres, og ingen spill forsvinner.
  assert.deepEqual(railOrder(games, ['gone', 'hsr']).map((g) => g.id), ['hsr', 'genshin', 'zzz']);
  assert.deepEqual(railOrder(games, undefined).map((g) => g.id), ['genshin', 'hsr', 'zzz']);
});

test('toggleFavouriteGame adds last and removes', () => {
  let p = toggleFavouriteGame(emptyPins(), 'zzz');
  p = toggleFavouriteGame(p, 'genshin');
  assert.deepEqual(p.favourites, ['zzz', 'genshin']);
  assert.deepEqual(toggleFavouriteGame(p, 'zzz').favourites, ['genshin']);
});

test('removed characters and games are ignored in pins and recents', () => {
  let p = { ...emptyPins(), pinned: [{ game: 'genshin', id: 'furina' }, { game: 'genshin', id: 'gone' }, { game: 'old', id: 'x' }] };
  p = { ...p, recents: [{ href: '#/game/genshin/characters/gone', at: T }, { href: '#/game/old', at: T }, { href: '#/game/genshin/characters/nahida/talents', at: T - 5 }, { href: '#/pulls', at: T - 6 }] };
  assert.deepEqual(pinnedItems(p, env, (g, id) => `#/game/${g}/characters/${id}`).map((x) => x.id), ['furina']);
  const r = recentItems(p, env);
  assert.deepEqual(r.map((x) => x.title), ['Nahida', 'Pulls']);
  assert.equal(r[0].sub, 'Genshin · Talents');
});

test('describe handles game pages, character pages and unknown routes', () => {
  assert.deepEqual(describe('#/game/hsr/pulls/banners', env), { title: 'Honkai: Star Rail', sub: 'pulls/banners', icon: 'h.png', game: 'hsr', target: '#/game/hsr' });
  assert.equal(describe('#/game/genshin/characters/furina', env).target, '#/game/genshin/characters/furina');
  assert.equal(describe('#/game/hsr/characters/kafka', env), null);
  assert.equal(describe('#/whatever', env), null);
});

test('search ordering: pins then recents first, also before anything is typed', () => {
  const groups = [{ game: games[0], characters: [{ id: 'furina', name: 'Furina' }, { id: 'nahida', name: 'Nahida' }, { id: 'furnace', name: 'Furnace' }] }];
  const g = games.map((x) => ({ ...x, features: [] }));
  const p = { ...emptyPins(), pinned: [{ game: 'genshin', id: 'furnace' }], recents: [{ href: '#/game/genshin/characters/furina/talents', at: T }] };
  const pi = pinnedItems(p, env, (gid, id) => `#/game/${gid}/characters/${id}`);
  // furnace er ikke i modulen, så den er ikke pinnet i praksis
  assert.deepEqual(pi, []);
  const p2 = { ...p, pinned: [{ game: 'genshin', id: 'nahida' }] };
  const b = searchBoost(pinnedItems(p2, env, (gid, id) => `#/game/${gid}/characters/${id}`), recentItems(p2, env));
  assert.deepEqual(b.empty.map((e) => e.label), ['Nahida', 'Furina']);
  assert.match(b.empty[0].hint, /Pinned/);
  assert.deepEqual(search('', g, groups, b).map((r) => r.label), ['Nahida', 'Furina']);
  // Samme treffkvalitet: pinnet og nylig besøkt før de andre.
  const hits = search('n', g, groups, { ...b, max: 20 }).map((r) => r.label);
  assert.ok(hits.indexOf('Nahida') < hits.indexOf('Furnace'));
  const f = search('fur', g, groups, { ...b, max: 20 }).map((r) => r.label);
  assert.deepEqual(f.slice(0, 2), ['Furina', 'Furnace']);
  // Uten boost er oppførselen som før.
  assert.deepEqual(search('', g, groups), []);
  assert.deepEqual(search('fur', g, groups).map((r) => r.label), ['Furina', 'Furnace']);
});

test('shared validation is used by applyPins from the renderer module', () => {
  const r = applyPins(emptyPins(), games, { pinned: [{ game: 'genshin', id: 'furina' }], recents: [], favourites: ['hsr'] });
  assert.deepEqual(r.favourites, ['hsr']);
});

test('describe gives Insights views and Records their own targets and titles', () => {
  assert.equal(describe('#/insights/wrapped/2026', env).target, '#/insights/wrapped');
  assert.equal(describe('#/insights', env).target, '#/insights');
  assert.equal(describe('#/insights', env).title, 'Insights');
  assert.equal(describe('#/records', env).title, 'Records');
  assert.equal(describe('#/records', env).target, '#/records');
});

test('visitFromHash records new routes but never legacy or tray routes', () => {
  const p = emptyPins();
  for (const h of ['#/collection', '#/pulls', '#/compare', '#/timeline', '#/report/2026-12', '#/wrapped/2026', '#/achievements']) {
    assert.deepEqual(visitFromHash(p, h, T, games).recents, [], h);
  }
  assert.deepEqual(visitFromHash(p, '#/insights/compare', T, games).recents.map((r) => r.href), ['#/insights/compare']);
  assert.deepEqual(visitFromHash(p, '#/records', T, games).recents.map((r) => r.href), ['#/records']);
});
