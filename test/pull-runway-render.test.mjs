// Render-test for Pull runway (spec 207): shared classes and texts from docs/specs/207.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const NOW = new Date(2026, 11, 20, 12, 0).getTime();
const day = (n) => new Date(2026, 11, 20 + n, 11).getTime();
const g = (id, name, extra = {}) => ({ id, name, short: name, pulls: { rate: 160, currency: 'Jade', item: 'Pass', banners: [{ id: 'character', hard: 90, soft: 74, guarantee: true }] }, ...extra });
const MODEL = { income: [{ id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] };
const run = (state) => render('../../src/pages/Home.jsx', { state, now: NOW }, 'PullRunwayWidget');

// Star Rail (hsr has real names in the games registry): 100 pulls, pity 10, guarantee, two targets with no banner list.
const m40 = () => ({
  games: [g('hsr', 'Star Rail'), g('zzz', 'ZZZ')], sessions: [],
  wishlist: { hsr: ['astra-yao', 'hearthlorn'] },
  pulls: { hsr: { wallet: { currency: 16000 }, pity: { character: 10 }, guaranteed: { character: true } }, zzz: { wallet: { currency: 4800 } } },
});

test('M40: 80 of 80 covered, 20 of 180 short with a conflict, and the other game unchanged', async () => {
  const html = await run(m40());
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row', 'num', 'meter']) assert.ok(c.has(k), k);
  assert.match(html, /Pull runway/); assert.match(html, /From your saved wallets and wishlists/);
  assert.match(html, /<b class="num">80 of 80 pulls<\/b>/);
  assert.match(html, /<b class="num">20 of 180 pulls<\/b>/);
  assert.match(html, /<span class="chip up">Covered<\/span>/);
  assert.match(html, /<span class="chip">160 short<\/span>/);
  assert.match(html, /<span class="chip down">Conflict<\/span>/);
  assert.match(html, /Star Rail: Astra Yao and Hearthlorn draw on the same pulls\. Hearthlorn is 160 short\./);
  assert.match(html, /<div class="big">30<\/div>/, 'the other game keeps its own balance');
  assert.match(html, /<div class="big">100<\/div>/);
  assert.match(html, /Income unknown\./);
  assert.equal([...html.matchAll(/class="chip down"/g)].length, 2, 'the conflict line and the row chip');
});

test('no target in a game, no btn class, no plus, no seconds', async () => {
  const html = await run(m40());
  assert.match(html, /No wishlist target\./);
  assert.equal(/\bbtn\b/.test([...classes(html)].join(' ')), false);
  assert.equal(html.includes('+'), false);
  assert.equal(/\d:\d\d:\d\d/.test(html), false);
});

test('Date unknown is a plain chip without a date, and a dated row shows its date and the two numbers', async () => {
  const st = { games: [g('genshin', 'Genshin', { savings: MODEL })], sessions: [], wishlist: { genshin: ['furina', 'nahida'] }, pulls: { genshin: { wallet: { currency: 3200 } } },
    banners: { genshin: [{ name: 'B', version: '5.0', start: day(4), end: day(25), featured: ['furina'], featuredRare: [] }] } };
  const html = await run(st);
  assert.match(html, /<span class="chip">Date unknown<\/span>/);
  assert.match(html, /Furina · 24 Dec/);
  assert.match(html, /20 now\. 4 expected by 24 Dec\./);
  assert.match(html, /Income from fixed sources\. Estimate\./);
  assert.match(html, /No confirmed banner\. Income is not counted\./);
  const c = classes(html);
  assert.ok(c.has('savings-chart') && c.has('savings-bar'));
  assert.match(html, /Pulls by week/); assert.match(html, /The first bar is what you have\. The rest is an estimate\./);
  assert.equal((html.match(/class="savings-bar"/g) || []).length, 9);
  const undated = html.slice(html.indexOf('Nahida'));
  assert.equal(/Nahida ·/.test(html), false, 'no date on the undated row');
  assert.ok(undated.length > 0);
});

test('unknown wallet: a muted dash, the hint, Unknown on the rows and no meter or bars', async () => {
  const html = await run({ games: [g('hsr', 'Star Rail')], sessions: [], wishlist: { hsr: ['astra-yao'] } });
  assert.match(html, /<div class="big"><span class="muted">–<\/span><\/div>/);
  assert.match(html, /No wallet saved\. Enter your pulls on the Pulls page\./);
  assert.match(html, /<b class="num">Unknown<\/b>/);
  const c = classes(html);
  assert.equal(c.has('meter'), false); assert.equal(c.has('savings-chart'), false);
  assert.equal(html.includes('Conflict'), false); assert.equal(html.includes(' 0 of '), false);
});

test('empty state', async () => {
  const html = await run({ games: [{ id: 'x', name: 'X' }], sessions: [] });
  const c = classes(html);
  assert.ok(c.has('empty') && c.has('widget'));
  assert.match(html, /No games with pulls\./); assert.match(html, /Games with a pull currency show up here\./);
  assert.equal(c.has('kpis'), false);
});
