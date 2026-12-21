const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const settings = require('../electron/settings.cjs');
const Store = require('../electron/store.cjs');

test('new keys have defaults', () => {
  const s = settings.read({});
  assert.equal(s.density, 'comfortable');
  assert.equal(s.startPage, 'home');
  assert.equal(s.dayRollover, 4);
});

test('old settings files get the new defaults and keep their values', () => {
  const s = settings.read({ settings: { paused: true, keepRunning: false, genshinUid: '1' } });
  assert.equal(s.paused, true);
  assert.equal(s.keepRunning, false);
  assert.equal(s.density, 'comfortable');
  assert.equal(s.dayRollover, 4);
  assert.equal('genshinUid' in s, false);
});

test('invalid saved values fall back to defaults', () => {
  const s = settings.read({ settings: { density: 'huge', dayRollover: 99, startPage: 'Not A Game!' } });
  assert.equal(s.density, 'comfortable');
  assert.equal(s.dayRollover, 4);
  assert.equal(s.startPage, 'home');
});

test('density validation', () => {
  assert.equal(settings.valid('density', 'compact'), true);
  assert.equal(settings.valid('density', 'comfortable'), true);
  assert.equal(settings.valid('density', 'tiny'), false);
  assert.equal(settings.valid('density', null), false);
});

test('startPage validation', () => {
  for (const v of ['home', 'genshin', 'petit-planet', 'nte']) assert.equal(settings.valid('startPage', v), true, v);
  for (const v of ['', 'Genshin', '../x', 'a b', 5, null, 'x'.repeat(60)]) assert.equal(settings.valid('startPage', v), false, String(v));
});

test('dayRollover validation covers 0 to 23 whole hours', () => {
  for (const v of [0, 4, 23]) assert.equal(settings.valid('dayRollover', v), true, String(v));
  for (const v of [-1, 24, 3.5, '4', NaN, null, undefined]) assert.equal(settings.valid('dayRollover', v), false, String(v));
});

test('unknown keys are never valid and write rejects them', () => {
  assert.equal(settings.valid('nope', true), false);
  assert.equal(settings.valid('toString', true), false);
  const d = {};
  assert.equal(settings.write(d, 'density', 'huge'), false);
  assert.equal(d.settings, undefined);
  assert.equal(settings.write(d, 'density', 'compact'), true);
  assert.equal(settings.read(d).density, 'compact');
});

test('new settings survive a store round trip', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-set-'));
  const a = new Store(dir);
  assert.equal(settings.write(a.data, 'density', 'compact'), true);
  assert.equal(settings.write(a.data, 'startPage', 'genshin'), true);
  assert.equal(settings.write(a.data, 'dayRollover', 6), true);
  a.flush();
  const s = settings.read(new Store(dir).data);
  assert.deepEqual([s.density, s.startPage, s.dayRollover], ['compact', 'genshin', 6]);
});

test('accessibility settings: defaults, validation and store round trip', () => {
  const s = settings.read({});
  assert.deepEqual([s.textSize, s.highContrast, s.colourBlind], ['default', false, 'off']);
  for (const v of ['small', 'default', 'large', 'larger']) assert.equal(settings.valid('textSize', v), true, v);
  for (const v of ['huge', 1, null, '']) assert.equal(settings.valid('textSize', v), false, String(v));
  assert.equal(settings.valid('highContrast', true), true);
  assert.equal(settings.valid('highContrast', 'yes'), false);
  for (const v of ['off', 'deuteranopia', 'tritanopia']) assert.equal(settings.valid('colourBlind', v), true, v);
  assert.equal(settings.valid('colourBlind', 'protanopia'), false);
  assert.equal(settings.read({ settings: { textSize: 'huge', colourBlind: 'x', highContrast: 1 } }).textSize, 'default');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-a11y-'));
  const a = new Store(dir);
  assert.equal(settings.write(a.data, 'textSize', 'large'), true);
  assert.equal(settings.write(a.data, 'highContrast', true), true);
  assert.equal(settings.write(a.data, 'colourBlind', 'tritanopia'), true);
  assert.equal(settings.write(a.data, 'colourBlind', 'nope'), false);
  a.flush();
  const r = settings.read(new Store(dir).data);
  assert.deepEqual([r.textSize, r.highContrast, r.colourBlind], ['large', true, 'tritanopia']);
});

test('busyDay defaults to off and accepts only a day string or empty text (spec 144)', () => {
  assert.equal(settings.read({}).busyDay, '');
  assert.equal(settings.read({ settings: { busyDay: '2026-12-18' } }).busyDay, '2026-12-18');
  assert.equal(settings.read({ settings: { busyDay: 'tomorrow' } }).busyDay, '');
  assert.equal(settings.read({ settings: { busyDay: 5 } }).busyDay, '');
  const data = {};
  assert.equal(settings.write(data, 'busyDay', '2026-12-18'), true);
  assert.equal(settings.write(data, 'busyDay', ''), true);
  assert.equal(settings.write(data, 'busyDay', 'tomorrow'), false);
  assert.equal(settings.write(data, 'busyDay', 5), false);
  assert.equal(settings.valid('busyDay', '2026-1-8'), false);
});

test('gallery capture is opt-in and only accepts booleans', () => {
  assert.equal(settings.read({}).autoShots, false);
  assert.equal(settings.valid('autoShots', true), true);
  assert.equal(settings.valid('autoShots', 1), false);
});

test('errorsSeenAt: default 0, accepts 0 and a time, rejects the rest', () => {
  assert.equal(settings.read({}).errorsSeenAt, 0);
  assert.equal(settings.valid('errorsSeenAt', 0), true);
  assert.equal(settings.valid('errorsSeenAt', Date.now()), true);
  for (const v of [-1, '5', NaN, Infinity, null]) assert.equal(settings.valid('errorsSeenAt', v), false);
});

test('freshDays takes the four choices only and defaults to 3 (spec 195)', () => {
  const settings = require('../electron/settings.cjs');
  assert.equal(settings.read({}).freshDays, 3);
  for (const n of [1, 3, 7, 14]) {
    const data = {};
    assert.equal(settings.write(data, 'freshDays', n), true);
    assert.equal(settings.read(data).freshDays, n);
  }
  for (const bad of [2, '3', null]) assert.equal(settings.write({}, 'freshDays', bad), false);
});
