// Render-test for Spending (#112): siden bruker de delte klassene fra docs/specs/112.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Spending.jsx';
const NOW = new Date(2026, 11, 18, 12).getTime();
const game = { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', accent: '#7FE0D0', pulls: {}, patches: { known: [['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
  spending: { presets: [{ id: 'welkin', type: 'pass', name: 'Blessing of the Welkin Moon' }] } };
const hsr = { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', accent: '#aabbcc', pulls: {} };
const e = (id, date, amount, extra = {}) => ({ id, date, type: 'pass', name: 'Welkin', amount, ...extra });
const base = { game, games: [game, hsr], currency: 'NOK', setValue() {}, now: NOW };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('empty state is .empty with the spec text and one plain button', async () => {
  const html = await render(page, { ...base, all: {} }, 'default');
  assert.match(html, /<div class="empty"><span>No purchases logged\.<\/span><span class="muted">Add what you buy and Atlas adds it up per month\.<\/span><button class="btn">Add purchase<\/button><\/div>/);
  assert.equal(html.includes('primary'), false);
  assert.equal(html.includes('kpis'), false, 'no made-up numbers');
});

test('with purchases: kpis, widgets, chart, table and the spec numbers', async () => {
  const all = { genshin: { budget: 40000, log: [e('aaaaaa', '2026-12-10', 28800, { pulls: 50 }), e('bbbbbb', '2026-11-20', 5900, { note: 'Event' })] } };
  const html = await render(page, { ...base, all }, 'default');
  const c = classes(html);
  for (const k of ['kpis', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'meter', 'chart2', 'plot', 'col', 'roster', 'btn', 'small', 'ghost']) assert.ok(c.has(k), `uses .${k}`);
  const t = text(html);
  for (const s of ['This month', 'This version', 'Last 12 months', 'Average per pull', 'December budget', 'kr 112 left this month.', 'Per month', 'By type', 'Purchases', 'Add purchase', 'Change', '50 pulls', 'Event', '10 Dec', 'From 1 purchase with pulls entered']) assert.ok(t.includes(s), s);
  assert.match(html, /<div class="meter"><i style="width:72%"><\/i><\/div>/);
  assert.equal((html.match(/class="col/g) || []).length, 12, '12 month columns');
  assert.equal(t.includes('By game'), false, 'hidden with one game');
  assert.equal(html.includes('btn primary'), false, 'no primary button while no form is open');
  assert.equal(/[+▲]/.test(t), false);
});

test('over budget: full red meter, chip down, over text', async () => {
  const all = { genshin: { budget: 40000, log: [e('aaaaaa', '2026-12-10', 45000)] } };
  const html = await render(page, { ...base, all }, 'default');
  assert.match(html, /<div class="meter over"><i style="width:100%"><\/i><\/div>/);
  assert.match(html, /<span class="chip down">Over budget<\/span>/);
  assert.ok(text(html).includes('kr 50 over this month.'));
});

test('no budget: muted line and Set budget; Unknown per pull; no version tile without patch dates', async () => {
  const all = { genshin: { log: [e('aaaaaa', '2026-12-10', 5900)] } };
  const html = await render(page, { ...base, game: { ...game, patches: undefined }, all }, 'default');
  const t = text(html);
  assert.ok(t.includes('No monthly budget set.'));
  assert.match(html, /<button class="btn small">Set budget<\/button>/);
  assert.match(html, /class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014/);
  assert.equal(t.includes('This version'), false);
});

test('By game shows with purchases in two games, largest first, and uses the currency', async () => {
  const all = { genshin: { log: [e('aaaaaa', '2026-12-10', 5900)] }, hsr: { log: [e('bbbbbb', '2026-12-11', 9900)] } };
  const html = await render(page, { ...base, all, currency: 'EUR' }, 'default');
  const t = text(html);
  assert.ok(t.includes('By game'));
  assert.ok(t.indexOf('Star Rail') < t.lastIndexOf('Genshin'), 'largest first');
  assert.ok(t.includes('€99') && t.includes('€59'));
  assert.equal(t.includes('kr '), false);
});

test('more than 20 rows: Show all {n} as a text-btn', async () => {
  const log = Array.from({ length: 25 }, (_, i) => e(`id${String(i).padStart(4, '0')}`, '2026-12-01', 100));
  const html = await render(page, { ...base, all: { genshin: { log } } }, 'default');
  assert.match(html, /<button class="text-btn">Show all 25<\/button>/);
  assert.equal((html.match(/<tr /g) || []).length, 20);
});

test('at the cap, Add purchase is disabled with the hint', async () => {
  const log = Array.from({ length: 500 }, (_, i) => e(`id${String(i).padStart(4, '0')}`, '2026-12-01', 100));
  const html = await render(page, { ...base, all: { genshin: { log } } }, 'default');
  assert.match(html, /<button class="btn small" disabled="">Add purchase<\/button>/);
  assert.ok(text(html).includes('Remove an old purchase to add a new one.'));
});
