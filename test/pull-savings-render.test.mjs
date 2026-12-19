// Render-test for Pull savings (#148): delte klasser og tekster fra docs/specs/148.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const g = (id, short) => ({ id, name: short, short, pulls: { rate: 160, currency: 'Primogems', item: 'Intertwined Fate' } });
const run = (state) => render('../../src/pages/Home.jsx', { state, now: NOW }, 'PullSavingsWidget');

test('filled and unknown cells use the shared classes', async () => {
  const html = await run({ games: [g('genshin', 'Genshin'), g('hsr', 'HSR')], sessions: [], pulls: { genshin: { wallet: { currency: 3840, items: 0 } } }, walletLog: { genshin: [{ at: NOW - 86_400_000 }] } });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'stat', 'big', 'label', 'muted', 'small']) assert.ok(c.has(k), k);
  assert.equal([...c].some((k) => /chip|btn/.test(k)), false);
  assert.match(html, /Pull savings/); assert.match(html, /From your saved wallets/);
  assert.match(html, /<div class="big">24<\/div>/);
  assert.match(html, /Genshin pulls/);
  assert.match(html, /3,840 Primogems, 0 Intertwined Fates/);
  assert.match(html, /Saved 17 Dec/);
  assert.match(html, /href="#\/game\/genshin\/pulls\/(savings|pity)"/);
  assert.match(html, /Unknown/);
  assert.match(html, /No wallet saved\. Enter your pulls on the Pulls page\./);
  assert.equal(html.includes('0 pulls'), false);
});

test('empty state', async () => {
  const html = await run({ games: [{ id: 'x', name: 'X' }], sessions: [] });
  const c = classes(html);
  assert.ok(c.has('empty') && c.has('widget'));
  assert.equal(c.has('kpis'), false);
  assert.match(html, /No games with pulls\./);
  assert.match(html, /Games with a pull currency show up here\./);
  assert.equal([...c].some((k) => /chip|btn/.test(k)), false);
});

test('reserve line: set, none, and demo wallet with a personal reserve', async () => {
  const base = { games: [g('genshin', 'Genshin')], sessions: [], pulls: { genshin: { wallet: { items: 120 } } } };
  assert.match(await run({ ...base, savings: { genshin: { reserve: 90 } } }), /30 before your reserve/);
  assert.doesNotMatch(await run(base), /before your reserve/);
  const demo = await run({ ...base, pullsDemo: ['genshin'], savings: { genshin: { reserve: 90 } } });
  assert.match(demo, /Unknown before your reserve/);
  assert.doesNotMatch(demo, /0 before your reserve/);
  assert.match(await run({ ...base, pullsDemo: ['genshin'], savings: { genshin: { reserve: 90, demoReserve: true } } }), /30 before your reserve/);
  const noWallet = await run({ ...base, pulls: {}, savings: { genshin: { reserve: 90 } } });
  assert.doesNotMatch(noWallet, /before your reserve/);
});
