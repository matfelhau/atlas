// Felles stamina-validering (electron/stamina.cjs), game-konfig og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../electron/stamina.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');

const now = 1_800_000_000_000;
const G = [{ id: 'genshin', stamina: { name: 'Original Resin', max: 200, minutes: 8 } }, { id: 'nostam' }];

test('applyStamina: gyldig lagres, andre spill røres ikke, input endres ikke', () => {
  const all = { hsr: { value: 5, at: 1 } };
  const before = JSON.stringify(all);
  const out = S.applyStamina(all, G, 'genshin', { value: 143.4, at: now - 1000 }, now);
  assert.deepEqual(out, { hsr: { value: 5, at: 1 }, genshin: { value: 143, at: now - 1000 } });
  assert.equal(JSON.stringify(all), before);
});

test('applyStamina: ukjent spill, spill uten stamina og tull gir null', () => {
  const ok = { value: 10, at: now };
  assert.equal(S.applyStamina({}, G, 'nope', ok, now), null);
  assert.equal(S.applyStamina({}, G, 'nostam', ok, now), null);
  assert.equal(S.applyStamina({}, G, 5, ok, now), null);
  assert.equal(S.applyStamina({}, null, 'genshin', ok, now), null);
  for (const bad of [{ value: 201, at: now }, { value: -1, at: now }, { value: NaN, at: now }, { value: '10', at: now },
    { value: 10, at: 0 }, { value: 10, at: now + 3_600_000 }, { value: 10 }, 'x', [], 42]) {
    assert.equal(S.applyStamina({}, G, 'genshin', bad, now), null, JSON.stringify(bad));
  }
});

test('applyStamina: tom verdi fjerner, resten består, mangler all fungerer', () => {
  const all = { genshin: { value: 1, at: 1 }, hsr: { value: 2, at: 2 } };
  assert.deepEqual(S.applyStamina(all, G, 'genshin', null, now), { hsr: { value: 2, at: 2 } });
  assert.deepEqual(S.applyStamina(undefined, G, 'genshin', null, now), {});
  assert.deepEqual(S.applyStamina('junk', G, 'genshin', { value: 0, at: now }, now), { genshin: { value: 0, at: now } });
});

test('spillkonfig: Genshin, HSR og ZZZ har stamina, og validate avviser feil', () => {
  const by = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.deepEqual(by.genshin.stamina, { name: 'Original Resin', max: 200, minutes: 8, checklist: 'resin' });
  assert.deepEqual(by.hsr.stamina, { name: 'Trailblaze Power', max: 300, minutes: 6, reserve: { name: 'Reserved Trailblaze Power', max: null, minutes: null } });
  assert.deepEqual(by.zzz.stamina, { name: 'Battery Charge', max: 240, minutes: 6 });
  assert.equal(by.nte.stamina, undefined);
  const base = () => ({ id: 'x', name: 'X', processes: ['X.exe'], accent: '#112233', features: [] });
  assert.doesNotThrow(() => games.validate({ ...base(), stamina: { name: 'E', max: 100, minutes: 5 } }));
  for (const st of [null, {}, { name: '', max: 1, minutes: 1 }, { name: 'E', max: 0, minutes: 1 }, { name: 'E', max: 1.5, minutes: 1 }, { name: 'E', max: 10, minutes: 0 }, { name: 'E', max: 10, minutes: -3 }]) {
    assert.throws(() => games.validate({ ...base(), stamina: st }), /stamina/, JSON.stringify(st));
  }
});

test('store: gammel datafil uten stamina laster, og stamina overlever lagre/last', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.stamina, {});
  a.data.stamina = S.applyStamina(a.data.stamina, G, 'genshin', { value: 143, at: now }, now);
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(b.data.stamina, { genshin: { value: 143, at: now } });
});

// ---- Reserve (spec 140) ----
const R = { name: 'Reserve', max: 2400, minutes: 18 };
const RN = { name: 'Reserve', max: null, minutes: null };
const GR = [{ id: 'hsr', stamina: { name: 'Power', max: 300, minutes: 6, reserve: R } }, { id: 'genshin', stamina: { name: 'Resin', max: 200, minutes: 8 } }];

test('cleanStamina: reserve is kept, rounded and bounded for a game with the config', () => {
  const raw = { value: 100, at: now };
  assert.deepEqual(S.cleanStamina({ ...raw, reserve: 1960 }, 300, now, R), { value: 100, at: now, reserve: 1960 });
  assert.deepEqual(S.cleanStamina({ ...raw, reserve: 143.4 }, 300, now, R), { value: 100, at: now, reserve: 143 });
  assert.equal(S.cleanStamina({ ...raw, reserve: 0 }, 300, now, R).reserve, 0);
  assert.equal(S.cleanStamina({ ...raw, reserve: 2400 }, 300, now, R).reserve, 2400);
  assert.equal(S.cleanStamina({ ...raw, reserve: 2401 }, 300, now, R), null, 'above the cap');
});

test('cleanStamina: while the cap is null the limit is 100000', () => {
  const raw = { value: 100, at: now };
  assert.equal(S.cleanStamina({ ...raw, reserve: 100000 }, 300, now, RN).reserve, 100000);
  assert.equal(S.cleanStamina({ ...raw, reserve: 100001 }, 300, now, RN), null);
});

test('cleanStamina: negative and non-number reserve rejects the whole value', () => {
  const raw = { value: 100, at: now };
  for (const reserve of [-1, '12', NaN, Infinity, {}, [], true]) assert.equal(S.cleanStamina({ ...raw, reserve }, 300, now, R), null, String(reserve));
});

test('cleanStamina: missing reserve gives { value, at }, and no config never gives a reserve key', () => {
  assert.deepEqual(S.cleanStamina({ value: 5, at: now }, 300, now, R), { value: 5, at: now });
  assert.deepEqual(S.cleanStamina({ value: 5, at: now, reserve: null }, 300, now, R), { value: 5, at: now });
  assert.deepEqual(S.cleanStamina({ value: 5, at: now, reserve: undefined }, 300, now, R), { value: 5, at: now });
  assert.deepEqual(S.cleanStamina({ value: 5, at: now, reserve: 10 }, 300, now), { value: 5, at: now });
  assert.deepEqual(S.cleanStamina({ value: 5, at: now, reserve: 10 }, 300, now, null), { value: 5, at: now });
  assert.deepEqual(S.cleanStamina({ value: 5, at: now, reserve: 'junk' }, 300, now), { value: 5, at: now });
});

test('applyStamina: reserve kept for hsr, dropped for genshin, other games untouched', () => {
  const all = { zzz: { value: 1, at: 1 } };
  assert.deepEqual(S.applyStamina(all, GR, 'hsr', { value: 214, at: now, reserve: 1960 }, now), { zzz: { value: 1, at: 1 }, hsr: { value: 214, at: now, reserve: 1960 } });
  assert.deepEqual(S.applyStamina(all, GR, 'genshin', { value: 10, at: now, reserve: 1960 }, now), { zzz: { value: 1, at: 1 }, genshin: { value: 10, at: now } });
  assert.equal(S.applyStamina(all, GR, 'hsr', { value: 214, at: now, reserve: 9999 }, now), null);
  assert.deepEqual(S.applyStamina({ hsr: { value: 1, at: 1, reserve: 5 } }, GR, 'hsr', null, now), {}, 'clear removes the whole entry');
});

test('reserve survives save and load in the store', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const a = new Store(dir);
  a.data.stamina = S.applyStamina(a.data.stamina, GR, 'hsr', { value: 214, at: now, reserve: 1960 }, now);
  a.flush();
  assert.deepEqual(new Store(dir).data.stamina, { hsr: { value: 214, at: now, reserve: 1960 } });
});

test('resinlog setManual keeps the reserve in stamina and out of the log reading', () => {
  const Resin = require('../electron/resinlog.cjs');
  const res = Resin.setManual({}, GR, 'hsr', { value: 214, at: now, reserve: 1960 }, now);
  assert.equal(res.stamina.hsr.reserve, 1960);
  assert.deepEqual(Object.keys(res.resinLog.hsr[0]).sort(), ['at', 'src', 'value']);
});

// ---- M39 (spec 140, PR 390): stamina above the cap keeps the reserve ----
test('cleanStamina M39: a game with reserve keeps 320 above the cap 300 together with the reserve, and rejects 10000', () => {
  assert.deepEqual(S.cleanStamina({ value: 320, at: now, reserve: 500 }, 300, now, R), { value: 320, at: now, reserve: 500 });
  assert.deepEqual(S.cleanStamina({ value: 9999, at: now, reserve: 500 }, 300, now, RN), { value: 9999, at: now, reserve: 500 });
  assert.equal(S.cleanStamina({ value: 10000, at: now, reserve: 500 }, 300, now, R), null);
  assert.deepEqual(S.applyStamina({}, GR, 'hsr', { value: 320, at: now, reserve: 500 }, now), { hsr: { value: 320, at: now, reserve: 500 } });
});

test('cleanStamina M39: without a reserve config 320 is still rejected', () => {
  assert.equal(S.cleanStamina({ value: 320, at: now }, 300, now), null);
  assert.equal(S.cleanStamina({ value: 320, at: now, reserve: 500 }, 300, now, null), null);
  assert.equal(S.applyStamina({}, GR, 'genshin', { value: 201, at: now }, now), null);
});
