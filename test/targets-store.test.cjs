// Felles byggemål-validering (electron/targets.cjs), set-targets-logikken og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const T = require('../electron/targets.cjs');
const Store = require('../electron/store.cjs');

test('applyTargets: gyldig lagres, andre figurer og spill røres ikke, input endres ikke', () => {
  const all = { genshin: { a: { er: { min: 100 } } }, other: { x: { hp: { max: 5 } } } };
  const before = JSON.stringify(all);
  const r = T.applyTargets(all, 'genshin', 'b', { cr: { min: 50, max: 70 } });
  assert.deepEqual(r.genshin, { a: { er: { min: 100 } }, b: { cr: { min: 50, max: 70 } } });
  assert.deepEqual(r.other, all.other);
  assert.equal(JSON.stringify(all), before);
});

test('applyTargets: ugyldig charId gir null', () => {
  for (const id of ['', null, 5, 'x'.repeat(81)]) assert.equal(T.applyTargets({}, 'genshin', id, { er: { min: 1 } }), null);
  assert.equal(T.applyTargets({}, '', 'a', {}), null);
  assert.notEqual(T.applyTargets({}, 'genshin', 'x'.repeat(80), { er: { min: 1 } }), null);
});

test('applyTargets: ugyldige grenser droppes (NaN, negativ, streng, for stor, Infinity)', () => {
  const r = T.applyTargets({}, 'g', 'a', {
    er: { min: NaN, max: 200 }, cr: { min: -1 }, cd: { min: '50' }, atk: { max: 2e6 }, hp: { min: Infinity }, def: { min: 0 },
  });
  assert.deepEqual(r.g.a, { er: { max: 200 }, def: { min: 0 } });
});

test('applyTargets: ukjente stat-nøkler og min > max forkastes (samme som renderer)', () => {
  const r = T.applyTargets({}, 'g', 'a', { zzz: { min: 1 }, er: { min: 300, max: 200 }, cr: { min: 50 } });
  assert.deepEqual(r.g.a, { cr: { min: 50 } });
});

test('applyTargets: tomt, ugyldig eller bare-ugyldig objekt sletter figurens mål', () => {
  const all = { g: { a: { er: { min: 1 } }, b: { cr: { min: 2 } } } };
  for (const empty of [{}, null, undefined, 'x', [], { er: { min: -5 } }]) {
    const r = T.applyTargets(all, 'g', 'a', empty);
    assert.deepEqual(r.g, { b: { cr: { min: 2 } } });
  }
});

test('applyTargets: mangler targets helt, eller spillet', () => {
  assert.deepEqual(T.applyTargets(undefined, 'g', 'a', { er: { min: 1 } }), { g: { a: { er: { min: 1 } } } });
  assert.deepEqual(T.applyTargets({}, 'g', 'a', {}), { g: {} });
});

test('applyTargets: maks 7 kjente stats, rester ignoreres', () => {
  const big = {};
  for (let i = 0; i < 30; i++) big['s' + i] = { min: 1 };
  big.er = { min: 1 };
  assert.deepEqual(T.applyTargets({}, 'g', 'a', big).g.a, { er: { min: 1 } });
});

test('store: gammel datafil uten targets laster, og targets overlever lagre/last', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.targets, {});
  a.data.targets = T.applyTargets(a.data.targets, 'genshin', 'raiden', { er: { min: 250, max: 280 } });
  a.flush();
  const b = new Store(dir);
  assert.deepEqual(b.data.targets, { genshin: { raiden: { er: { min: 250, max: 280 } } } });
});
