// Delt Spending-validering (electron/spending.cjs), spillfil-forslag, migrering og lagring.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../electron/spending.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');
const { migrate, EMPTY } = require('../electron/migrate.cjs');
const settings = require('../electron/settings.cjs');

const ok = (o = {}) => ({ id: 'abc123', date: '2026-12-18', type: 'pass', name: 'Welkin', amount: 5900, ...o });
const G = [{ id: 'genshin', pulls: {} }, { id: 'life' }];

test('cleanEntry rejects a bad date, amount 0, a decimal amount, an empty name and a bad id', () => {
  assert.ok(S.cleanEntry(ok()));
  for (const bad of [{ date: '2026-02-30' }, { date: '2026-2-3' }, { date: 5 }, { amount: 0 }, { amount: 59.5 }, { amount: -1 }, { amount: '59' }, { amount: 100000001 },
    { name: '   ' }, { name: 5 }, { id: 'ab' }, { id: 'ABC123' }, { id: 'abc-123' }, { id: 'a'.repeat(17) }, { id: 5 }, { pulls: 0 }, { pulls: 2001 }, { pulls: 1.5 }]) {
    assert.equal(S.cleanEntry(ok(bad)), null, JSON.stringify(bad));
  }
  for (const junk of [null, 'x', [], 5]) assert.equal(S.cleanEntry(junk), null);
  assert.equal(S.cleanEntry(ok({ amount: 100000000 })).amount, 100000000);
});

test('cleanEntry trims the name, drops empty note and pulls, keeps the rest, unknown type becomes other', () => {
  const c = S.cleanEntry(ok({ name: '  Welkin  ', note: '   ', pulls: '', extra: 1, type: 'gift' }));
  assert.deepEqual(c, { id: 'abc123', date: '2026-12-18', type: 'other', name: 'Welkin', amount: 5900 });
  assert.equal(S.cleanEntry(ok({ pulls: null })).pulls, undefined);
  assert.deepEqual([S.cleanEntry(ok({ pulls: 50, note: ' hi ' })).pulls, S.cleanEntry(ok({ note: ' hi ' })).note], [50, 'hi']);
  assert.equal(S.cleanEntry(ok({ name: 'x'.repeat(80) })).name.length, 60);
  assert.equal(S.cleanEntry(ok({ note: 'x'.repeat(120) })).note.length, 80);
});

test('cleanSpending keeps the newest 500, drops duplicate ids and invalid rows, sorts by date then id', () => {
  const many = Array.from({ length: 510 }, (_, i) => ok({ id: `id${String(i).padStart(5, '0')}`, date: `2026-${String(1 + (i % 12)).padStart(2, '0')}-01` }));
  const c = S.cleanSpending({ log: many });
  assert.equal(c.log.length, 500);
  const dates = c.log.map((e) => e.date);
  assert.deepEqual(dates, [...dates].sort());
  const dup = S.cleanSpending({ log: [ok({ id: 'aaaaaa', amount: 1 }), ok({ id: 'aaaaaa', amount: 2 }), ok({ id: 'bbbbbb', date: '2026-01-01' }), ok({ id: 'cccccc', amount: 0 })] });
  assert.deepEqual(dup.log.map((e) => [e.id, e.amount]), [['bbbbbb', 5900], ['aaaaaa', 1]]);
  assert.deepEqual(S.cleanSpending({ log: [ok({ id: 'bbbbbb' }), ok({ id: 'aaaaaa' })] }).log.map((e) => e.id), ['aaaaaa', 'bbbbbb']);
});

test('cleanSpending returns null when empty, keeps a valid budget alone, drops a bad one', () => {
  for (const v of [null, undefined, 'x', [], 5, {}, { log: [] }, { log: 'no' }, { log: [{ junk: 1 }] }, { budget: 0, log: [] }, { budget: 1.5 }]) assert.equal(S.cleanSpending(v), null, JSON.stringify(v));
  assert.deepEqual(S.cleanSpending({ budget: 40000, log: [] }), { budget: 40000, log: [] });
  assert.deepEqual(S.cleanSpending({ budget: 'x', log: [ok()] }).budget, undefined);
  assert.equal(S.cleanSpending({ budget: 100000001, log: [ok()] }).budget, undefined);
});

test('applySpending: unknown game and a game without pulls return null, tull gives null', () => {
  assert.equal(S.applySpending({}, G, 'nope', { log: [ok()] }), null);
  assert.equal(S.applySpending({}, G, 'life', { log: [ok()] }), null);
  assert.equal(S.applySpending({}, null, 'genshin', { log: [ok()] }), null);
  assert.equal(S.applySpending({}, G, 5, { log: [ok()] }), null);
  for (const bad of ['x', [], 5]) assert.equal(S.applySpending({}, G, 'genshin', bad), null);
});

test('applySpending: valid value is saved, empty removes the key, input is not mutated', () => {
  const all = { hsr: { log: [ok({ id: 'hhhhhh' })] } };
  const before = JSON.stringify(all);
  const next = S.applySpending(all, G, 'genshin', { log: [ok({ name: ' W ' })], junk: 1 });
  assert.deepEqual(Object.keys(next).sort(), ['genshin', 'hsr']);
  assert.equal(next.genshin.log[0].name, 'W');
  assert.equal(JSON.stringify(all), before);
  assert.deepEqual(S.applySpending({ genshin: { log: [ok()] }, hsr: all.hsr }, G, 'genshin', { log: [] }), { hsr: all.hsr });
  assert.deepEqual(S.applySpending({ genshin: { log: [ok()] } }, G, 'genshin', null), {});
  assert.deepEqual(S.applySpending(undefined, G, 'genshin', {}), {});
});

test('validatePresets rejects a preset with a price field, an unknown type or a duplicate id', () => {
  const run = (s) => S.validatePresets(s, (why) => { throw new Error(why); });
  const good = { presets: [{ id: 'a', type: 'pass', name: 'A' }] };
  assert.doesNotThrow(() => run(good));
  assert.throws(() => run({ presets: [{ id: 'a', type: 'pass', name: 'A', price: 59 }] }), /never a price/);
  assert.throws(() => run({ presets: [{ id: 'a', type: 'pass', name: 'A', amount: 59 }] }), /never a price/);
  assert.throws(() => run({ presets: [{ id: 'a', type: 'gift', name: 'A' }] }), /type must be/);
  assert.throws(() => run({ presets: [{ id: 'a', type: 'pass', name: 'A' }, { id: 'a', type: 'bundle', name: 'B' }] }), /bad spending preset/);
  assert.throws(() => run({ presets: [{ id: 'A b', type: 'pass', name: 'A' }] }), /bad spending preset/);
  assert.throws(() => run({ presets: [{ id: 'a', type: 'pass', name: ' ' }] }), /name/);
  for (const bad of [null, {}, { presets: [] }, { presets: 'x' }]) assert.throws(() => run(bad), /at least one/);
});

test('games: spending needs pulls and valid presets, and Genshin has the three presets with no prices', () => {
  const base = { id: 'x', name: 'X', processes: ['X.exe'], accent: '#112233', features: [] };
  const pulls = { currency: 'C', item: 'I', banners: [{ id: 'a', name: 'A', hard: 90, soft: 74 }] };
  const spending = { presets: [{ id: 'a', type: 'pass', name: 'A' }] };
  assert.doesNotThrow(() => games.validate({ ...base, pulls, spending }));
  assert.throws(() => games.validate({ ...base, spending }), /spending needs pulls/);
  assert.throws(() => games.validate({ ...base, pulls, spending: { presets: [{ id: 'a', type: 'pass', name: 'A', price: 1 }] } }), /never a price/);
  const g = games.find((x) => x.id === 'genshin');
  assert.deepEqual(g.spending.presets.map((p) => [p.id, p.type, p.name]), [['welkin', 'pass', 'Blessing of the Welkin Moon'], ['battle-pass', 'battle-pass', 'Gnostic Hymn'], ['crystals', 'top-up', 'Genesis Crystals']]);
});

test('migrate: an old file gets spending {}, a wrong type is replaced, a valid map is kept', () => {
  assert.deepEqual(EMPTY.spending, {});
  assert.deepEqual(migrate({ sessions: [] }).spending, {});
  assert.deepEqual(migrate({ spending: [1, 2] }).spending, {});
  assert.deepEqual(migrate({ spending: { genshin: { log: [] } } }).spending, { genshin: { log: [] } });
});

test('the 0.1.6 spending fixture loads through the store and every entry is valid', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-spend-'));
  fs.copyFileSync(path.join(__dirname, 'fixtures/data/0.1.6-spending.json'), path.join(dir, 'atlas-data.json'));
  const { data } = new Store(dir);
  assert.deepEqual(Object.keys(data.spending).sort(), ['genshin', 'hsr']);
  for (const v of Object.values(data.spending)) assert.deepEqual(S.cleanSpending(v), v, 'fixture is already clean');
  assert.equal(data.spending.genshin.budget, 40000);
});

test('currency setting: default NOK, six valid values, bad ones rejected', () => {
  assert.equal(settings.read({}).currency, 'NOK');
  for (const c of ['NOK', 'SEK', 'DKK', 'EUR', 'USD', 'GBP']) assert.equal(settings.valid('currency', c), true, c);
  for (const c of ['nok', 'JPY', '', 5, null]) assert.equal(settings.valid('currency', c), false, String(c));
  const d = {};
  assert.equal(settings.write(d, 'currency', 'EUR'), true);
  assert.equal(settings.read(d).currency, 'EUR');
  assert.equal(settings.read({ settings: { currency: 'XXX' } }).currency, 'NOK');
});
