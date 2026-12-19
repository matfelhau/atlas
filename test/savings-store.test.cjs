// Delt Savings-validering (electron/savings.cjs), spillkonfig og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../electron/savings.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');

const G = [{ id: 'genshin', savings: { income: [] } }, { id: 'nosave' }];

test('applySavings: gyldig lagres, andre spill røres ikke, input endres ikke', () => {
  const all = { hsr: { extra: 5 } };
  const before = JSON.stringify(all);
  assert.deepEqual(S.applySavings(all, G, 'genshin', { welkin: true, extra: 20, junk: 1 }), { hsr: { extra: 5 }, genshin: { welkin: true, extra: 20 } });
  assert.equal(JSON.stringify(all), before);
});

test('applySavings: ukjent spill, spill uten savings og tull gir null', () => {
  assert.equal(S.applySavings({}, G, 'nope', {}), null);
  assert.equal(S.applySavings({}, G, 'nosave', { welkin: true }), null);
  assert.equal(S.applySavings({}, null, 'genshin', {}), null);
  for (const bad of [null, 'x', [], 5, { welkin: 'yes' }, { extra: -1 }, { extra: 1.5 }, { extra: 10001 }, { extra: '5' }]) assert.equal(S.applySavings({}, G, 'genshin', bad), null, JSON.stringify(bad));
});

test('applySavings: tom verdi fjerner, resten består', () => {
  const all = { genshin: { welkin: true }, hsr: { extra: 1 } };
  assert.deepEqual(S.applySavings(all, G, 'genshin', { welkin: false, extra: 0 }), { hsr: { extra: 1 } });
  assert.deepEqual(S.applySavings(undefined, G, 'genshin', {}), {});
});

test('savings-feature: godtas, krever pulls, savings og patches, og Genshin har modellen', () => {
  const base = () => ({ id: 'x', name: 'X', processes: ['X.exe'], accent: '#112233', features: ['savings'] });
  const full = { pulls: { currency: 'C', item: 'I', banners: [{ id: 'a', name: 'A', hard: 90, soft: 74 }] }, savings: { income: [{ id: 'd', name: 'D', amount: 1, unit: 'currency', per: 'day' }] }, patches: { known: [['1', '2026-01-01']] } };
  assert.doesNotThrow(() => games.validate({ ...base(), ...full }));
  assert.throws(() => games.validate(base()), /savings/);
  assert.throws(() => games.validate({ ...base(), ...full, pulls: undefined }), /savings/);
  assert.throws(() => games.validate({ ...base(), ...full, savings: { income: [{ id: 'd', name: 'D', amount: 0, unit: 'currency', per: 'day' }] } }), /amount/);
  assert.throws(() => games.validate({ ...base(), ...full, savings: { income: [{ id: 'd', name: 'D', amount: 1, unit: 'currency', per: 'month' }] } }), /on needs/);
  const genshin = games.find((g) => g.id === 'genshin');
  assert.ok(genshin.features.includes('savings'));
  assert.ok(genshin.savings.income.length);
});

test('store: gammel datafil uten savings laster, og savings overlever lagre/last', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.savings, {});
  a.data.savings = S.applySavings(a.data.savings, G, 'genshin', { welkin: true, extra: 30 });
  a.flush();
  assert.deepEqual(new Store(dir).data.savings, { genshin: { welkin: true, extra: 30 } });
});

test('reserve: whole pulls 1 to MAX_RESERVE are kept, none-values dropped, anything else invalid', () => {
  assert.equal(S.MAX_RESERVE, 2000);
  assert.deepEqual(S.cleanSavings({ reserve: 90 }), { reserve: 90 });
  assert.deepEqual(S.cleanSavings({ reserve: 2000 }), { reserve: 2000 });
  for (const v of [0, '', null, undefined]) assert.deepEqual(S.cleanSavings({ reserve: v }), {});
  for (const v of [2001, -1, 1.5, '90', NaN, true]) assert.equal(S.cleanSavings({ reserve: v }), null);
  assert.deepEqual(S.cleanSavings({ welkin: true, extra: 20, reserve: 5 }), { welkin: true, extra: 20, reserve: 5 });
});

test('applySavings with reserve 0 on a game with only a reserve removes the game', () => {
  assert.deepEqual(S.applySavings({ genshin: { reserve: 90 } }, G, 'genshin', { reserve: 0 }), {});
  assert.deepEqual(S.applySavings({ genshin: { reserve: 90 } }, G, 'genshin', { reserve: 110 }), { genshin: { reserve: 110 } });
  assert.equal(S.applySavings({ genshin: { reserve: 90 } }, G, 'genshin', { reserve: 2001 }), null);
});
