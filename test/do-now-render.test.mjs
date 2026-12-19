// Render-test for Do now (M1): delte klasser og tekster fra docs/specs/M1.md.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const hsr = require('../electron/games/index.cjs').find((g) => g.id === 'hsr');
const page = '../../src/DoNow.jsx';
const noop = () => {};
const ticked = { checks: { genshin: { x: '2020-01-01' } }, days: [] }; // ikke førstegangsbruk
const run = (state) => render(page, { state: { games: [genshin, hsr], plan: {}, events: {}, eventFeed: {}, checklist: ticked, ...state }, setCheck: noop, setCheckMany: noop, setEvents: noop });

test('first run renders nothing', async () => {
  assert.equal(await run({ checklist: undefined }), '');
});

test('card is a .widget with .w-head Do now, rows have .btn.small buttons and no primary, overflow is a .text-btn', async () => {
  const html = await run({});
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'btn', 'small']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<div class="w-head">Do now<\/div>/);
  assert.equal(c.has('primary'), false);
  assert.equal((html.match(/<button class="btn small"/g) || []).length <= 3, true);
  assert.match(html, /dailies left in/);
  assert.equal(html.includes('+'), false);
  assert.equal(/ in \d+ ?h/.test(html), false);
  if (html.includes('more<')) assert.match(html, /<button class="text-btn">\d+ more<\/button>/);
});

test('calm line is muted text inside the widget, with no calm class', async () => {
  const html = await run({ games: [] });
  assert.match(html, /<section class="widget do-now"><div class="w-head">Do now<\/div><p class="muted">Nothing urgent\.<\/p><\/section>/);
  assert.equal(html.includes('do-now-calm'), false);
});

test('rows keep the row classes and the first row is the top one', async () => {
  const html = await run({ games: [genshin] });
  const rows = html.match(/class="do-now-row"/g) || [];
  assert.ok(rows.length >= 1 && rows.length <= 3);
  assert.equal(html.indexOf('do-now-row') < html.indexOf('btn small'), true);
});

test('M26: a shop deadline renders Spend event currency with a Spent button, same as Busy day', async () => {
  const now = Date.now();
  const ended = now - 3600e3;
  const events = { genshin: { manual: [{ id: 'm2', name: 'Test run', end: ended, reward: 420 }], deadlines: { m2: { name: 'Test run', end: ended, shop: now + 2 * 3600e3, left: 'yes' } }, claimed: ['m2'] } };
  const html = await run({ games: [genshin], events });
  assert.match(html, />Spent<\/button>/);
  assert.equal(html.includes('>Claimed<'), false);
});
