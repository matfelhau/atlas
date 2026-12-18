// Render-test for Realm currency (#120): Play › Today bruker de delte klassene fra docs/specs/120.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/GameToday.jsx';
const NOW = Date.UTC(2026, 11, 18, 12, 0);
const game = { id: 'genshin', realm: { ranks: { 8: { perHour: null } } }, checklist: { reset: { hour: 4, utcOffset: 1 } } };
const entry = {
  coins: { value: 2140, cap: 2400, rank: 8, at: NOW - 3600e3 },
  shop: { week: '2026-12-14', items: [{ name: 'Fresh Fish', qty: 10, soldOut: false }, { name: 'Mystic Ore', qty: 5, soldOut: true }], at: NOW - 3600e3 },
};
const props = { game, entry, demo: false, scannerOn: true, now: NOW };

test('coins card: widget, w-head, meter, numbers and scan time', async () => {
  const html = await render(page, props, 'Today');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'meter', 'kv-row']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<div class="w-head">Coins in the teapot/);
  assert.match(html, /2\u00a0140 \/ 2\u00a0400 cap/);
  assert.match(html, /Seen /);
  assert.equal(html.includes('estimate'), false, 'no confirmed rate means no estimate');
  assert.match(html, /<h3>Realm currency<\/h3>/);
  assert.match(html, /Serenitea Pot coins against the cap, and what you bought in the realm shop this week\./);
});

test('shop: Bought is chip up and Not bought a plain chip', async () => {
  const html = await render(page, props, 'Today');
  assert.match(html, /<div class="w-head">Shop this week/);
  assert.match(html, /<span class="chip up">Bought<\/span>/);
  assert.match(html, /<span class="chip">Not bought<\/span>/);
  assert.match(html, /Fresh Fish × 10/);
});

test('with a confirmed rate the card says estimate', async () => {
  const g = { ...game, realm: { ranks: { 8: { perHour: 10 } } } };
  const html = await render(page, { ...props, game: g }, 'Today');
  assert.match(html, /About 2\u00a0150 now, estimate from trust rank 8\./);
});

test('after the weekly reset old rows are dimmed and never Bought or Not bought', async () => {
  const old = { ...entry, shop: { ...entry.shop, week: '2026-12-07' } };
  const html = await render(page, { ...props, entry: old }, 'Today');
  assert.match(html, /New week: not scanned yet/);
  assert.equal(html.includes('Not bought'), false);
  assert.equal(html.includes('>Bought<'), false);
  assert.match(html, /class="kv-row muted"/);
});

test('never scanned: Unknown, no bar, no number, hint', async () => {
  const html = await render(page, { ...props, entry: undefined }, 'Today');
  assert.match(html, /Unknown/);
  assert.match(html, /Open Serenitea Pot in game to read your coins\./);
  assert.equal(classes(html).has('meter'), false);
  assert.equal(/\d{3}/.test(html.replace(/<[^>]*>/g, '')), false, 'no numbers on screen');
});

test('there is no input to type coins or purchases', async () => {
  for (const p of [props, { ...props, entry: undefined }]) {
    const html = await render(page, p, 'Today');
    assert.equal(/<input|<textarea|<select/.test(html), false);
  }
});

test('scanner off: last seen data stays and a link to Settings shows', async () => {
  const html = await render(page, { ...props, scannerOn: false }, 'Today');
  assert.match(html, /Turn on Read character screens to keep this up to date/);
  assert.match(html, /<a class="btn small ghost" href="#\/settings">Open settings<\/a>/);
  assert.match(html, /2\u00a0140 \/ 2\u00a0400 cap/);
  assert.equal((await render(page, props, 'Today')).includes('Turn on Read'), false);
});

test('stale scan is dimmed with last seen text', async () => {
  const stale = { ...entry, coins: { ...entry.coins, at: NOW - 8 * 24 * 3600e3 } };
  const html = await render(page, { ...props, entry: stale }, 'Today');
  assert.match(html, /class="widget muted"/);
  assert.match(html, /Last seen \d{1,2} \w{3}, open the teapot to refresh\./);
});

test('demo data is never mixed in: empty with a note', async () => {
  const html = await render(page, { ...props, demo: true }, 'Today');
  assert.ok(classes(html).has('empty'));
  assert.equal(classes(html).has('meter'), false);
  assert.equal(html.includes('Fresh Fish'), false);
});

test('a game without realm shows .empty with one muted line and no button', async () => {
  const html = await render(page, { ...props, game: { id: 'hsr' } }, 'Today');
  assert.match(html, /<div class="empty"><span class="muted">Nothing to show for this game yet\.<\/span><\/div>/);
  assert.equal(html.includes('btn'), false);
});
