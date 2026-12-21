// Render-test for Pull odds (#107): delte klasser og tekster fra docs/specs/107.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const hsr = games.find((g) => g.id === 'hsr');
const page = '../../src/pages/Odds.jsx';
const now = Date.parse('2026-12-18T12:00:00Z');
const mod = { characters: [{ id: 'furina', name: 'Furina' }] };
const { gameModule } = await import('../src/games/index.js');
const hsrMod = gameModule('hsr'); // the real module: it has a roster, and Odds must still show Light Cone

test('Genshin: Now and By patch are one .kpis row with .big and sentence-case labels, lines sit in a widget', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 20 }, guaranteed: { character: false }, wallet: { currency: 1600, items: 0 } } });
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal([...c].some((k) => k.startsWith('odds-') && k !== 'odds-page'), false, 'no one-off odds-* classes');
  assert.equal(c.has('stat-value'), false);
  assert.match(html, /<div class="label">Now<\/div>/);
  assert.match(html, /<div class="label">By [^<]+<\/div>/);
  assert.equal(/NOW|BY /.test(html), false, 'labels are sentence case in code');
  assert.match(html, /If Furina is featured: \d+% with \d+ pulls\./);
  assert.match(html, /50% at \d+ pulls, 90% at \d+ pulls/);
  assert.equal(c.has('seg'), false, 'one track, no switch');
  assert.equal(html.includes('At your'), false, 'no third number');
});

test('unknown guarantee uses the spec sentence with no dash', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 73 }, wallet: { currency: 1600, items: 0 } } });
  assert.match(html, /Guarantee unknown\. If Furina is featured and guaranteed: (&lt;1|&gt;99|\d+)% with 10 pulls\. If Furina is featured and 50\/50: (&lt;1|&gt;99|\d+)% with 10 pulls\./);
  assert.equal(/\d% –|– If/.test(html), false, 'no dash inside the sentence');
});

test('HSR: Character and Light Cone are a .seg.small switch on one page, not two widgets', async () => {
  const html = await render(page, { game: hsr, mod: hsrMod, now });
  assert.match(html, /<div class="seg small" role="group" aria-label="Banner"><button class="on">Character<\/button><button class="">Light Cone<\/button><\/div>/);
  assert.equal((html.match(/class="statbar kpis"/g) || []).length, 1);
  assert.equal((html.match(/class="widget"/g) || []).length, 1);
});

test('Q35: HSR labels the upcoming patch even without a savings model', async () => {
  const game = { ...hsr, savings: undefined, patches: { cycle: 42, known: [['4.8', '2026-12-23']] } };
  const html = await render(page, { game, mod: hsrMod, now, value: { wallet: { items: 12, currency: 0 } } });
  assert.match(html, /By 4\.8 if 50\/50<\/div>/); // no pull log: guarantee unknown, so the label says which case
  assert.match(html, /12 pulls projected/);
  assert.doesNotMatch(html, /No patch date known/);
});

test('no target: .empty with one line, a muted hint and one plain "Open wishlist" button', async () => {
  const html = await render(page, { game: genshin, mod, wish: [], now });
  assert.match(html, /^<div class="empty"><span>Pick a target on your wishlist\.<\/span><span class="muted">[^<]+<\/span><span><a class="btn" href="#\/game\/genshin\/pulls\/banners">Open wishlist<\/a><\/span><\/div>$/);
});

test('games without rates render nothing', async () => {
  assert.equal(await render(page, { game: { id: 'zzz', pulls: { banners: [] } }, mod: null, now }), '');
});

test('no wallet: Unknown with a hint in both columns, never 0 pulls or 0%', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 20 }, guaranteed: { character: false } } });
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Now<\/div>/);
  assert.match(html, /Enter your pulls on the Pulls page\./);
  assert.equal(/0 pulls|>0%</.test(html), false);
  assert.equal(html.includes('pulls projected'), false);
});

test('no wallet and unknown guarantee: no chances are shown, only the fact', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 73 } } });
  assert.match(html, /Guarantee unknown\.<\/div>/);
  assert.equal(html.includes('If guaranteed'), false);
});

test('wallet entered: numbers and pull chips are back, no Unknown', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 20 }, guaranteed: { character: false }, wallet: { currency: 1600, items: 2 } } });
  assert.match(html, /<span class="chip">12 pulls<\/span>/);
  assert.equal(html.includes('Unknown'), false);
  assert.equal(html.includes('Enter your pulls'), false);
});

test('a typed zero wallet shows 0 pulls, not Unknown', async () => {
  const html = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 20 }, guaranteed: { character: false }, wallet: { currency: 0, items: 0 } } });
  assert.match(html, /0 pulls/);
  assert.equal(html.includes('Unknown'), false);
});

test('unknown guarantee: the main estimate is labelled as the 50/50 case, a known guarantee is not', async () => {
  const unknown = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 73 }, wallet: { currency: 1600, items: 0 } } });
  assert.match(unknown, /<p class="muted">If Furina is featured and 50\/50: [^<]+ with 10 pulls\.<\/p>/);
  assert.match(unknown, /<div class="label">Now if 50\/50<\/div>/);
  assert.match(unknown, /<div class="label">By [^<]+ if 50\/50<\/div>/);
  const known = await render(page, { game: genshin, mod, wish: ['furina'], now, value: { pity: { character: 73 }, guaranteed: { character: false }, wallet: { currency: 1600, items: 0 } } });
  assert.match(known, /<p class="muted">If Furina is featured: [^<]+ with 10 pulls\.<\/p>/);
  assert.doesNotMatch(known, /if 50\/50/);
});

test('HSR Light Cone banner with unknown guarantee is labelled with its own 75/25 split, never 50/50', async () => {
  const html = await render(page, { game: hsr, mod: hsrMod, now, track: 'weapon', value: { pity: { weapon: 79 }, wallet: { currency: 160, items: 0 } } });
  assert.match(html, /<div class="label">Now if 75\/25<\/div>/);
  assert.match(html, /featured and 75\/25: [^<]+ with 1 pulls/);
  assert.doesNotMatch(html, /50\/50/);
  const ch = await render(page, { game: hsr, mod: hsrMod, now, value: { pity: { character: 79 }, wallet: { currency: 160, items: 0 } } });
  assert.match(ch, /Now if 50\/50/);
});

test('Codex (PR 281): the real HSR module (it has a roster) still shows the Light Cone switch, with or without a wishlist', async () => {
  assert.ok(hsrMod.characters.length > 0, 'the real module has characters');
  for (const wish of [[], [hsrMod.characters[0].id]]) {
    const html = await render(page, { game: hsr, mod: hsrMod, wish, now });
    assert.match(html, /<button class="">Light Cone<\/button>/);
    assert.doesNotMatch(html, /Pick a target on your wishlist/);
  }
});
