// Spec 140, Codex on #348: eksempeltall i skjemaet skal aldri lagres som egne data. Skjema → lagre → ny Store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { formDefaults, fromForm, summary } from '../src/stamina.js';
import { render } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');
const Resin = require('../electron/resinlog.cjs');
const Store = require('../electron/store.cjs');
const hsr = games.find((g) => g.id === 'hsr');
const NOW = new Date(2026, 11, 19, 15, 30).getTime();

// Hele veien: det vinduet ser (demo på) → skjemaet → set-stamina i main (strip + validering) → disk → ny Store.
function saveAndReload(typed) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-form-'));
  const store = new Store(dir);
  const shown = demo.withDemoData(store.data, true, NOW);
  assert.deepEqual(shown.staminaDemo.sort(), ['genshin', 'hsr']);
  const form = { ...formDefaults(shown.stamina.hsr, shown.staminaDemo.includes('hsr'), NOW), ...typed };
  const value = fromForm(form.value, form.clock, NOW, hsr.stamina, form.reserve);
  if (value) {
    const res = Resin.setManual(store.data, games, 'hsr', demo.stripDemoStamina(value, store.data.stamina?.hsr, 'hsr', true, NOW, true), NOW);
    if (res) store.data.stamina = res.stamina;
  }
  store.flush();
  return { form, value, saved: new Store(dir).data.stamina };
}

test('demo entry: the form starts empty, so the untouched form cannot be saved', () => {
  const { form, value, saved } = saveAndReload({});
  assert.deepEqual({ ...form, clock: '' }, { value: '', clock: '', reserve: '' });
  assert.equal(value, null);
  assert.deepEqual(saved, {}, 'nothing stored');
});

test('demo entry: typing only stamina saves only stamina, not the example reserve', () => {
  const { value, saved } = saveAndReload({ value: '100' });
  assert.equal('reserve' in value, false);
  assert.equal(saved.hsr.value, 100);
  assert.equal('reserve' in saved.hsr, false);
  assert.equal(JSON.stringify(saved).includes('1960'), false);
});

test('demo entry: typing stamina and reserve saves exactly what was typed', () => {
  const { saved } = saveAndReload({ value: '50', reserve: '7' });
  assert.equal(saved.hsr.value, 50);
  assert.equal(saved.hsr.reserve, 7);
});

test('own entry: the form is still prefilled with the stored value and reserve; demo flag hides them', () => {
  const own = { value: 80, at: NOW - 3600e3, reserve: 12 };
  assert.deepEqual({ ...formDefaults(own, false, NOW) }, { value: '80', clock: formDefaults(own, false, NOW).clock, reserve: '12' });
  assert.equal(formDefaults(own, true, NOW).value, '');
  assert.equal(formDefaults(undefined, false, NOW).reserve, '');
});

test('withDemoData: staminaDemo lists only games filled from demo, never an own entry', () => {
  const own = { hsr: { value: 5, at: 1 } };
  assert.deepEqual(demo.withDemoData({ stamina: own }, true, NOW).staminaDemo, ['genshin']);
  assert.equal(demo.withDemoData({ stamina: own }, false, NOW).staminaDemo, undefined);
});

test('Home Stamina: opening Edit on a demo row renders empty inputs', async () => {
  // the form state starts empty; the staminaDemo list reaches formDefaults through StaminaStrip
  const html = await render('../../src/StaminaStrip.jsx', { state: { games: [hsr], stamina: { hsr: demo.staminaFor('hsr', NOW) }, staminaDemo: ['hsr'] }, setStamina() {} });
  assert.match(html, />Edit<\/button>/);
  assert.equal(summary(demo.staminaFor('hsr', NOW), NOW, hsr.stamina).current > 0, true);
});

test('own entry that equals the sample is kept when saved from the form (Codex on #348)', () => {
  const sample = demo.staminaFor('hsr', NOW);
  const own = { value: sample.value, at: sample.at, reserve: sample.reserve };
  const stripped = demo.stripDemoStamina(own, undefined, 'hsr', true, NOW);
  assert.equal(stripped, null, 'without the flag a value match is still stripped');
  assert.deepEqual(demo.stripDemoStamina(own, undefined, 'hsr', true, NOW, true), own);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-form-'));
  const store = new Store(dir);
  const res = Resin.setManual(store.data, games, 'hsr', demo.stripDemoStamina(own, undefined, 'hsr', true, NOW, true), NOW);
  store.data.stamina = res.stamina;
  store.flush();
  assert.deepEqual(new Store(dir).data.stamina.hsr, own);
});

test('the window always sends set-stamina as explicit, and main honours the flag', () => {
  const pre = fs.readFileSync(new URL('../electron/preload.cjs', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(pre, /invoke\('set-stamina', gameId, value, true\)/);
  assert.match(main, /'set-stamina', \(_e, gameId, value, explicit\)/);
  assert.match(main, /explicit === true\)\);/);
});
