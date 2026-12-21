// Delt pulls-validering (electron/pulls.cjs), spill-config og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../electron/pulls.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');

const cfg = { banners: [{ id: 'character', hard: 90, soft: 74, guarantee: true }, { id: 'weapon', hard: 80, soft: 63, guarantee: true }] };
const G = [{ id: 'genshin', pulls: cfg }, { id: 'nte' }];
const log = (o = {}) => ({ date: '2026-12-01', name: 'Furina', pity: 70, banner: 'character', won5050: true, ...o });

test('applyPulls: valid value is stored, other games untouched, input not mutated', () => {
  const all = { hsr: { pity: { character: 3 } } };
  const before = JSON.stringify(all);
  const r = P.applyPulls(all, G, 'genshin', { wallet: { currency: 3200, items: 4 }, pity: { character: 62, weapon: 22 }, guaranteed: { character: true }, log: [log()] });
  assert.deepEqual(r.genshin, { wallet: { currency: 3200, items: 4 }, pity: { character: 62, weapon: 22 }, guaranteed: { character: true }, log: [log()] });
  assert.deepEqual(r.hsr, all.hsr);
  assert.equal(JSON.stringify(all), before);
});

test('applyPulls: unknown game, game without pulls config and bad values give null', () => {
  assert.equal(P.applyPulls({}, G, 'nope', { pity: { character: 1 } }), null);
  assert.equal(P.applyPulls({}, G, 'nte', { pity: { character: 1 } }), null);
  for (const v of [null, undefined, 'x', 5, []]) assert.equal(P.applyPulls({}, G, 'genshin', v), null);
  assert.equal(P.applyPulls({}, null, 'genshin', {}), null);
});

test('applyPulls: bad numbers and unknown banners are dropped', () => {
  const r = P.applyPulls({}, G, 'genshin', {
    wallet: { currency: -1, items: 1.5 }, pity: { character: 90, weapon: 'x', bogus: 5 }, guaranteed: { character: 'yes', bogus: true },
  });
  assert.equal(r.genshin, undefined); // ingenting gyldig igjen: fjernet
  const r2 = P.applyPulls({}, G, 'genshin', { wallet: { currency: NaN, items: 3 }, pity: { character: 89, weapon: 80 } });
  assert.deepEqual(r2.genshin, { wallet: { items: 3 }, pity: { character: 89 } });
});

test('applyPulls: log entries are validated; bad ones dropped, capped at MAX_LOG', () => {
  const bad = [log({ pity: 0 }), log({ pity: 91 }), log({ date: '2026-02-30' }), log({ name: ' ' }), log({ banner: 'x' }), null, 5];
  const r = P.applyPulls({}, G, 'genshin', { log: [...bad, log({ won5050: 'maybe', name: ' Nahida ' })] });
  assert.deepEqual(r.genshin.log, [log({ won5050: null, name: 'Nahida' })]);
  const many = P.applyPulls({}, G, 'genshin', { log: Array.from({ length: P.MAX_LOG + 20 }, () => log()) });
  assert.equal(many.genshin.log.length, P.MAX_LOG);
});

test('applyPulls: empty value removes the game, others stay', () => {
  const all = { genshin: { pity: { character: 5 } }, hsr: { pity: { character: 1 } } };
  const r = P.applyPulls(all, G, 'genshin', { pity: {}, log: [] });
  assert.deepEqual(r, { hsr: { pity: { character: 1 } } });
});

test('games: gacha games have valid pulls config, others none', () => {
  for (const id of ['genshin', 'hsr', 'zzz']) {
    const g = games.find((x) => x.id === id);
    assert.ok(g.pulls.currency && g.pulls.item, id);
    for (const b of g.pulls.banners) assert.ok(b.soft < b.hard, `${id}/${b.id}`);
  }
  assert.equal(games.find((x) => x.id === 'nte').pulls, undefined);
});

test('games.validate rejects broken pulls config', () => {
  const base = { id: 'x-game', name: 'X', processes: ['X.exe'], accent: '#112233', features: [] };
  const ok = { currency: 'A', item: 'B', banners: [{ id: 'character', name: 'C', hard: 90, soft: 74 }] };
  assert.doesNotThrow(() => games.validate({ ...base, pulls: ok }));
  const bad = [
    { ...ok, currency: '' }, { ...ok, item: 5 }, { ...ok, rate: 0 }, { ...ok, banners: [] },
    { ...ok, banners: [{ id: 'A b', name: 'C', hard: 90, soft: 74 }] },
    { ...ok, banners: [{ id: 'c', name: 'C', hard: 90, soft: 90 }] },
    { ...ok, banners: [ok.banners[0], ok.banners[0]] },
    null,
  ];
  for (const p of bad) assert.throws(() => games.validate({ ...base, pulls: p }), /pulls/, JSON.stringify(p));
});

test('store: old data file without pulls loads, and pulls round-trip', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.pulls, {});
  a.data.pulls = P.applyPulls(a.data.pulls, G, 'genshin', { pity: { character: 40 }, log: [log()] });
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(b.data.pulls, { genshin: { pity: { character: 40 }, log: [log()] } });
});

test('stripDemoEntry drops sample values on every banner key and keeps the player\'s own (#186)', () => {
  const d = require('../electron/demo.cjs').hsrPulls();
  assert.equal(P.stripDemoEntry(d, d), null);
  const mine = { ...d, pity: { character: 10, weapon: 30 }, guaranteed: {}, log: [...d.log] };
  assert.deepEqual(P.stripDemoEntry(mine, d), { pity: { weapon: 30 } });
  assert.deepEqual(P.stripDemoEntry({ ...d, log: [{ ...d.log[0], name: 'Mine' }] }, d), { log: [{ ...d.log[0], name: 'Mine' }] });
  assert.deepEqual(P.stripDemoEntry({ pity: { character: 5 } }, d), { pity: { character: 5 } });
});

test('cleanPulls keeps path entries only for a banner with a known path.max (spec 173)', () => {
  const { cleanPulls } = require('../electron/pulls.cjs');
  const banner = (max) => ({ banners: [{ id: 'weapon', name: 'W', hard: 80, soft: 63, path: { name: 'P', points: 'F', max } }] });
  const run = (entry, cfg = banner(2)) => cleanPulls({ pity: { weapon: 3 }, path: { weapon: entry } }, cfg);
  assert.deepEqual(run({ points: 0 }).path, { weapon: { points: 0 } });
  assert.deepEqual(run({ name: `  ${'x'.repeat(70)} ` }).path.weapon.name, 'x'.repeat(60));
  for (const points of [3, -1, 1.5, '1', null]) assert.deepEqual(run({ points, name: 'N' }), { pity: { weapon: 3 } }, String(points));
  for (const bad of [null, 'x', {}, { name: '  ' }]) assert.deepEqual(run(bad), { pity: { weapon: 3 } });
  assert.equal(run({ points: 1 }, banner(null)).path, undefined);
  assert.equal(run({ points: 1 }, { banners: [{ id: 'weapon', name: 'W', hard: 80, soft: 63 }] }).path, undefined);
});
