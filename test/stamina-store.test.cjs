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
  assert.deepEqual(by.hsr.stamina, { name: 'Trailblaze Power', max: 300, minutes: 6 });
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
