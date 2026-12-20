// Saved gear (docs/specs/134.md): electron/loadouts.cjs, shared by main and the window.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../electron/loadouts.cjs');

const st = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });
const relic = (o = {}) => ({ slot: 'sands', set: 15020, setName: 'Golden Troupe', level: 20, rarity: 5, main: st('CHARGE_EFFICIENCY', 51.8), subs: [st('CRITICAL', 10.1)], ...o });
const value = (gear = { raiden: { at: 5, relics: [relic()] } }) => ({ at: 10, gear });
const ids = ['genshin', 'hsr'];

test('cleanLoadouts keeps a valid map', () => {
  const all = { genshin: { abyssA: value() } };
  assert.deepEqual(L.cleanLoadouts(all), all);
  assert.deepEqual(L.cleanLoadouts(undefined), {});
  assert.deepEqual(L.cleanLoadouts([]), {});
  assert.deepEqual(L.cleanLoadouts({ genshin: [] }), {});
});

test('cleanLoadouts drops an invalid slot key, a long character id, an invalid relic, a second relic in a gear slot and an entry without relics', () => {
  const long = 'x'.repeat(65);
  const clean = L.cleanLoadouts({ genshin: {
    '../x': value(), '1bad': value(),
    abyssA: value({ [long]: { at: 1, relics: [relic()] }, raiden: { at: 1, relics: [relic(), relic({ level: 4 }), { slot: 'bogus' }, relic({ slot: 'goblet', main: st('HYDRO_ADD_HURT', 46.6) })] }, empty: { at: 1, relics: [] }, none: { at: 1 } }),
    abyssB: value({ only: { at: 1, relics: [{ slot: 'bogus' }] } }),
  } });
  assert.deepEqual(Object.keys(clean.genshin), ['abyssA']);
  assert.deepEqual(Object.keys(clean.genshin.abyssA.gear), ['raiden']);
  assert.deepEqual(clean.genshin.abyssA.gear.raiden.relics.map((r) => r.slot), ['sands', 'goblet']);
});

test('cleanLoadouts limits slots, characters and read times', () => {
  const slots = Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['s' + i, value()]));
  assert.equal(Object.keys(L.cleanLoadouts({ genshin: slots }).genshin).length, L.MAX_SLOTS);
  const gear = Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['c' + i, { at: 1, relics: [relic()] }]));
  assert.equal(Object.keys(L.cleanLoadouts({ genshin: { abyssA: value(gear) } }).genshin.abyssA.gear).length, L.MAX_CHARS);
  assert.equal(L.cleanLoadouts({ genshin: { abyssA: value({ a: { at: 'x', relics: [relic()] } }) } }).genshin.abyssA.gear.a.at, null);
  assert.deepEqual(L.cleanLoadouts({ genshin: { abyssA: { at: -1, gear: value().gear } } }), {});
});

test('applyLoadout adds, replaces and removes on null', () => {
  const added = L.applyLoadout({}, ids, 'genshin', 'abyssA', value());
  assert.deepEqual(added, { genshin: { abyssA: value() } });
  const other = value({ bennett: { at: 2, relics: [relic()] } });
  const replaced = L.applyLoadout(added, ids, 'genshin', 'abyssA', other);
  assert.deepEqual(replaced.genshin.abyssA, other);
  const two = L.applyLoadout(replaced, ids, 'genshin', 'abyssB', value());
  assert.deepEqual(Object.keys(two.genshin), ['abyssA', 'abyssB']);
  assert.deepEqual(L.applyLoadout(two, ids, 'genshin', 'abyssA', null), { genshin: { abyssB: value() } });
  assert.deepEqual(L.applyLoadout(added, ids, 'genshin', 'abyssA', null), {});
  assert.deepEqual(L.applyLoadout(undefined, ids, 'genshin', 'abyssA', null), {});
});

test('applyLoadout refuses an unknown game, a bad slot key, a non-object value and a bad relic, and returns null', () => {
  const base = { genshin: { abyssA: value() } };
  const before = JSON.stringify(base);
  assert.equal(L.applyLoadout(base, ids, 'nope', 'abyssA', value()), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', '../x', value()), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 5, value()), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', 'x'), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', []), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', undefined), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', value({ a: { at: 1, relics: [relic(), { slot: 'bogus' }] } })), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', value({ a: { at: 1, relics: [relic(), relic()] } })), null);
  assert.equal(L.applyLoadout(base, ids, 'genshin', 'abyssA', value({})), null);
  assert.equal(L.applyLoadout(base, null, 'genshin', 'abyssA', value()), null);
  assert.equal(JSON.stringify(base), before, 'the stored value is unchanged');
});

test('applyLoadout refuses a ninth slot', () => {
  let all = {};
  for (let i = 0; i < L.MAX_SLOTS; i++) all = L.applyLoadout(all, ids, 'genshin', 's' + i, value());
  assert.equal(L.applyLoadout(all, ids, 'genshin', 'extra', value()), null);
  assert.ok(L.applyLoadout(all, ids, 'genshin', 's0', value()));
});

test('prototype names are rejected as game, slot and character keys', () => {
  const evil = JSON.parse('{"__proto__":{"abyssA":{"at":1,"gear":{}}},"genshin":{"constructor":{"at":1,"gear":{"raiden":{"at":1,"relics":[]}}},"prototype":{"at":1,"gear":{}}}}');
  assert.deepEqual(L.cleanLoadouts(evil), {});
  const gear = JSON.parse(JSON.stringify({ x: 1 }).replace('{"x":1}', '{"__proto__":{"at":1,"relics":[{"slot":"sands"}]},"raiden":{"at":5,"relics":[]}}'));
  assert.deepEqual(L.cleanLoadouts({ genshin: { abyssA: { at: 1, gear } } }), {});
  for (const slot of ['constructor', 'prototype', '__proto__']) assert.equal(L.applyLoadout({}, ids, 'genshin', slot, value()), null);
  assert.equal(L.applyLoadout({}, ['__proto__', 'constructor'], 'constructor', 'abyssA', value()), null);
  assert.equal(L.applyLoadout({}, ids, 'genshin', 'constructor', null), null);
});

test('applyLoadout counts only own slots toward the limit', () => {
  const full = {};
  for (let i = 0; i < L.MAX_SLOTS; i++) full['s' + i] = value();
  assert.equal(L.applyLoadout({ genshin: full }, ids, 'genshin', 'toString', value()), null);
  assert.ok(L.applyLoadout({ genshin: full }, ids, 'genshin', 's0', value()));
});
