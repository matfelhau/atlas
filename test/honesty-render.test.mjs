// Render-test for M2 (docs/specs/M2.md): Savings viser "Unknown" og "est." med delte klasser, aldri "+".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const page = '../../src/pages/Savings.jsx';
const mod = { characters: [{ id: 'furina', name: 'Furina' }], events: { currency: 'Primogems', pull: 160 } };
const props = { game: genshin, mod, wishlist: ['furina'], settings: {}, setSettings() {} };
const future = Date.now() + 3 * 86400000;

test('no wallet: Unknown with a hint, no target says Covered, estimated income is labelled', async () => {
  const html = await render(page, { ...props, value: undefined });
  const c = classes(html);
  for (const k of ['kpis', 'stat', 'label', 'widget', 'chip', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014/);
  assert.match(html, /Enter your pulls on the Pulls page\./);
  assert.equal(html.includes('Covered'), false);
  assert.match(html, /Estimated income until/);
  assert.match(html, /\d+ est\./);
  assert.equal(/>\+\d/.test(html) || html.includes('+'), false, 'no plus sign in text');
  assert.equal(c.has('down') && /Unknown<\/span><span class="chip down/.test(html), false, 'unknown is never red');
});

test('with a wallet: pulls are what you have, by-patch reads have plus est.', async () => {
  const html = await render(page, { ...props, value: { wallet: { currency: 1600, items: 2 } } });
  assert.match(html, /Worst case \d+ of 12 plus \d+ est\./);
  assert.equal(html.includes('Enter your pulls'), false);
  assert.match(html, /The first bar is what you have\./);
  assert.equal(html.includes('+'), false);
});

test('event rewards are on their own line, only when there is something to claim', async () => {
  const ev = [{ id: 'e1', name: 'Event', end: future, reward: 420, claimed: false }];
  const html = await render(page, { ...props, value: { wallet: { currency: 160 } }, events: ev });
  assert.match(html, /Event rewards still to claim/);
  assert.match(html, /420 Primogems, not in the total/);
  const none = await render(page, { ...props, value: { wallet: { currency: 160 } }, events: [{ ...ev[0], claimed: true }] });
  assert.equal(none.includes('Event rewards still to claim'), false);
  const noMod = await render(page, { ...props, mod: { ...mod, events: undefined }, value: { wallet: { currency: 160 } }, events: ev });
  assert.equal(noMod.includes('Event rewards still to claim'), false);
});
