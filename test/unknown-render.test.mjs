// Render-test for M2 (docs/specs/M2.md): Plan, Prep and Pulls show "Unknown" for missing data, and the plan total keeps "~" for estimates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import { PLAN } from '../src/games/genshin-plan.js';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const hsr = require('../electron/games/index.cjs').find((g) => g.id === 'hsr');
const mod = { characters: [{ id: 'furina', name: 'Furina' }], find: (id) => ({ id, name: id === 'furina' ? 'Furina' : id }), plan: PLAN, events: { currency: 'Primogems', pull: 160 } };
const lvl = { id: 'p1', char: 'furina', kind: 'level', from: 1, to: 20 };
const tal = { id: 'p2', char: 'furina', kind: 'talent', slot: 0, from: 1, to: 2 };
const details = { characters: { furina: { costs: { talent: { lvl2: [[104301, 3]] } } } }, materials: { 104301: { name: 'Teachings of Justice', days: ['Monday', 'Thursday'] } } };
const plan = async (props) => render('../../src/pages/Plan.jsx', { gameId: 'genshin', mod, builds: {}, setPlan() {}, ...props }, 'Upgrades');
const note = (html) => html.match(/<span class="w-note">([^<]*)<\/span>/)[1];

test('Plan: total has ~ when it contains a level estimate', async () => {
  const html = await plan({ plan: [lvl] });
  assert.match(note(html), /^~\d+ resin/);
  assert.match(html, /~ means estimated from averages\./);
});

test('Plan: total with a level estimate and an unknown step keeps ~ and counts the unknown', async () => {
  const html = await plan({ plan: [lvl, tal] });
  assert.match(note(html), /^~\d+ resin · 1 unknown/);
  assert.match(html, /<b class="muted">Unknown<\/b>/);
});

test('Plan: only real talent costs give a plain total without ~', async () => {
  const html = await plan({ plan: [tal], details });
  assert.match(note(html), /^\d+ resin/);
  assert.equal(note(html).includes('~'), false);
  assert.equal(html.includes('~ means estimated'), false);
  // The separate item widget announces missing bag and build data with accessible dashes.
  assert.doesNotMatch(html.replaceAll('aria-label="Unknown"', ''), /Unknown/);
});

test('Plan: only unknown steps give no ~ and say Unknown in cost and date', async () => {
  const html = await plan({ plan: [tal] });
  assert.match(note(html), /^0 resin · 1 unknown/);
  assert.equal(note(html).includes('~'), false);
  assert.equal((html.match(/<b class="muted">Unknown<\/b>/g) || []).length, 2);
});

test('Plan: empty plan has no total and no ~', async () => {
  const html = await plan({ plan: [] });
  assert.equal(note(html), '');
  assert.match(html, /No upgrades planned\./);
});

test('Prep: no wallet says Unknown and never ready', async () => {
  const html = await render('../../src/pages/Prep.jsx', { game: genshin, mod, value: undefined, settings: {}, wishlist: ['furina'], plan: [tal] });
  const c = classes(html);
  assert.match(html, /Unknown\. Enter your pulls on the Pulls page\./);
  assert.match(html, /Pulls · unknown/);
  assert.match(html, /Fill in the gaps/);
  assert.equal(/ready/i.test(html.replace(/ready for/gi, '')) && /You're ready/.test(html), false);
  assert.equal(html.includes('Materials · ready'), false);
  assert.ok(c.has('chip'));
  assert.equal(/Unknown<\/span><span class="chip down/.test(html), false, 'unknown is never red');
});

test('Prep: with a wallet and no plan the pulls are not Unknown', async () => {
  const html = await render('../../src/pages/Prep.jsx', { game: genshin, mod, value: { wallet: { currency: 16000, items: 0 } }, settings: {}, wishlist: ['furina'], plan: [] });
  assert.equal(html.includes('Enter your pulls'), false);
  assert.equal(html.includes('Pulls · unknown'), false);
});

test('Prep: a game without a patch date shows the no-patch line', async () => {
  const html = await render('../../src/pages/Prep.jsx', { game: { ...genshin, patches: undefined }, mod, value: undefined, settings: {}, wishlist: [], plan: [] });
  assert.match(html, /No patch date known/);
});

test('Pulls: no wallet says Unknown pulls, a wallet says n pulls, a typed zero says 0 pulls', async () => {
  const col = (value) => render('../../src/pages/Pulls.jsx', { game: genshin, value, save() {} }, 'Column');
  const none = await col(undefined);
  assert.match(none, /<span class="muted">Unknown pulls<\/span>/);
  assert.equal(/0 pulls/.test(none), false);
  assert.match(await col({ wallet: { currency: 1600, items: 2 } }), /<b>12 pulls<\/b>|<b>12 pulls/);
  assert.match(await col({ wallet: { currency: 0, items: 0 } }), /0 pulls/);
  assert.match(await col({ wallet: { items: 3 } }), /3 pulls/);
  assert.match(await col({ wallet: {} }), /Unknown pulls/);
});

test('Pulls: other games use their own wallet, same rule', async () => {
  const html = await render('../../src/pages/Pulls.jsx', { game: hsr, value: {}, save() {} }, 'Column');
  assert.match(html, /Unknown pulls/);
});
