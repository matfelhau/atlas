// Felles pins-validering (electron/pins.cjs) og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../electron/pins.cjs');
const Store = require('../electron/store.cjs');

const GAMES = [{ id: 'genshin' }, { id: 'hsr' }];
const T = 1_700_000_000_000;

test('applyPins keeps valid values and does not change the input', () => {
  const v = {
    pinned: [{ game: 'genshin', id: 'furina' }, { game: 'hsr', id: 'kafka' }],
    recents: [{ href: '#/game/genshin/characters/furina/talents', at: T }, { href: '#/pulls', at: T - 1 }],
    favourites: ['hsr', 'genshin'],
  };
  const snap = JSON.stringify(v);
  assert.deepEqual(P.applyPins(P.emptyPins(), GAMES, v), { version: 1, ...v });
  assert.equal(JSON.stringify(v), snap);
});

test('applyPins rejects non-objects and drops bad entries', () => {
  for (const v of [null, undefined, 'x', 5, [], true]) assert.equal(P.applyPins({}, GAMES, v), null);
  assert.equal(P.applyPins({}, null, {}), null);
  const r = P.applyPins({}, GAMES, {
    pinned: [{ game: 'nope', id: 'a' }, { game: 'genshin', id: '' }, { game: 'genshin', id: 5 }, null, 'x', { game: 'genshin', id: 'a' }, { game: 'genshin', id: 'a' }],
    recents: [{ href: '#/settings', at: T }, { href: '#/game/zzz', at: T }, { href: '#/game/genshin', at: 'x' }, { href: '#/game/genshin', at: -1 }, { href: 5, at: T }, { href: '#/game/genshin?a=1', at: T }],
    favourites: ['genshin', 'genshin', 'gone', 7],
  });
  assert.deepEqual(r.pinned, [{ game: 'genshin', id: 'a' }]);
  assert.deepEqual(r.recents, []);
  assert.deepEqual(r.favourites, ['genshin']);
});

test('applyPins caps pins and recents, dedupes recents and sorts newest first', () => {
  const pinned = Array.from({ length: 30 }, (_, i) => ({ game: 'genshin', id: `c${i}` }));
  const recents = Array.from({ length: 40 }, (_, i) => ({ href: `#/game/genshin/characters/c${i}`, at: T + i }));
  recents.push({ href: '#/game/genshin/characters/c39/talents', at: T + 5 });
  const r = P.applyPins({}, GAMES, { pinned, recents, favourites: [] });
  assert.equal(r.pinned.length, P.PINNED_MAX);
  assert.equal(r.recents.length, P.RECENTS_MAX);
  assert.equal(r.recents[0].href, '#/game/genshin/characters/c39');
  assert.equal(new Set(r.recents.map((x) => P.recentKey(x.href))).size, r.recents.length);
});

test('readPins fills in a complete object from old or broken data', () => {
  assert.deepEqual(P.readPins(undefined), P.emptyPins());
  assert.deepEqual(P.readPins({ pinned: 'x', recents: null, favourites: 5 }), P.emptyPins());
  assert.deepEqual(P.readPins({ favourites: ['hsr'] }).favourites, ['hsr']);
});

test('store has an empty pins key and round-trips pins through a flush and reload', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const a = new Store(dir);
  assert.deepEqual(a.data.pins, P.emptyPins());
  a.data.pins = P.applyPins(a.data.pins, GAMES, { pinned: [{ game: 'genshin', id: 'furina' }], recents: [{ href: '#/game/hsr', at: T }], favourites: ['hsr'] });
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(P.readPins(b.data.pins), { version: 1, pinned: [{ game: 'genshin', id: 'furina' }], recents: [{ href: '#/game/hsr', at: T }], favourites: ['hsr'] });
  // Gammel datafil uten pins-nøkkelen gir tomt objekt.
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  assert.deepEqual(P.readPins(new Store(dir).data.pins), P.emptyPins());
});

test('applyPins keeps recents for Insights and Records pages', () => {
  const r = P.applyPins(P.emptyPins(), GAMES, { ...P.emptyPins(), recents: [{ href: '#/insights/report/2026-12', at: T }, { href: '#/records', at: T - 1 }, { href: '#/nowhere', at: T - 2 }] });
  assert.deepEqual(r.recents.map((x) => x.href), ['#/insights/report/2026-12', '#/records']);
});
