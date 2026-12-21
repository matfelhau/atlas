import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import { farmData } from '../src/farmDays.js';
import { PLAN } from '../src/games/genshin-plan.js';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/genshin.cjs');
const mod = { plan: PLAN, find: (id) => ({ name: id.toUpperCase() }), label: (n) => n };
const book = (name, days) => ({ name: `Teachings of ${name}`, days });
const chars = (id) => ({ costs: { talent: { lvl2: [[id, 40]] } } });
const details = {
  materials: { 1: book('Alpha', ['Monday', 'Thursday', 'Sunday']), 2: book('Beta', ['Wednesday', 'Saturday', 'Sunday']), 3: book('Lost', []) },
  characters: { a: chars(1), b: chars(1), c: chars(2), f: chars(3) },
};
const step = (char) => ({ id: `s-${char}`, char, kind: 'talent', slot: 1, from: 1, to: 2 });
const at = (day) => Date.UTC(2026, 11, day, 11); // the 21st is a Monday
const view = (queue, day) => render('../../src/pages/FarmDays.jsx', { game: genshin, mod, ...farmData(queue, details, at(day)) }, 'FarmDaysView');
const card = (lines, next) => render('../../src/pages/FarmDays.jsx', { gameId: 'genshin', title: 'Farm today', open: 'Open book days', weekdays: PLAN.weekdays, lines, next }, 'FarmTodayCard');
const clean = (html) => {
  assert.doesNotMatch(html, /[+~×]|primary|chip down/);
  for (const [line] of html.matchAll(/[^<>]*\bresin\b[^<>]*/gi)) assert.match(line, /estimate/i);
};

test('the page: stats, grid, today and next', async () => {
  const html = await view([step('a'), step('b'), step('c'), step('f'), step('nobody')], 21);
  for (const k of ['statbar', 'kpis', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'kv-row', 'fd-grid', 'num', 'text-btn', 'chip', 'up']) assert.ok(classes(html).has(k), k);
  assert.equal(html.match(/aria-current="date"/g).length, 1);
  assert.match(html, /<b aria-current="date">Mon<\/b>/);
  const rows = html.split('class="kv-row fd-grid"').slice(1);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].match(/>(Mon|Tue|Wed|Thu|Fri|Sat|Sun)</g).length, 7);
  assert.equal(html.match(/<span class="chip up">Open today<\/span>/g).length, 1);
  assert.match(html, /<span class="chip">Unknown<\/span>/);
  assert.doesNotMatch(rows.find((r) => r.includes('Lost books')).split('</div>')[0], />(Open|Closed)</);
  assert.equal(html.match(/>2 characters need it</g).length, 1);
  assert.ok(html.indexOf('Today · Monday') < html.indexOf('>A <') && html.indexOf('>B <') < html.indexOf('Next open · Wednesday'));
  for (const t of ['Book days', 'When each talent book domain is open, and who needs it.', 'Today is Monday', 'Sunday opens every domain. The day changes at', 'Elemental skill 1 to 2', 'Teachings of Alpha', 'Resin for these, estimate', 'resin, estimate', 'Open days unknown for Lost books.', '1 plan step has unknown materials.', 'Weekly bosses and ley lines are on By source.', 'Open by source']) assert.ok(html.includes(t), t);
  clean(html);
});

test('nothing open today, and Sunday', async () => {
  const tuesday = await view([step('a'), step('c')], 22);
  assert.ok(tuesday.includes('Nothing in your plan is open today.'));
  assert.ok(tuesday.includes('Next open · Wednesday'));
  assert.ok(!tuesday.includes('Open today</span>'));
  const sunday = await view([step('a'), step('c')], 27);
  assert.equal(sunday.match(/<span class="chip up">Open today<\/span>/g).length, 2);
  assert.ok(!sunday.includes('Next open'));
  clean(sunday);
});

test('empty plan and level steps only', async () => {
  for (const queue of [[], [{ id: 'l', char: 'a', kind: 'level', from: 1, to: 20 }]]) {
    const html = await view(queue, 21);
    assert.match(html, /class="empty"><span>No books in your plan\.<\/span><span class="muted">Add a talent upgrade to see its days\.<\/span><a class="btn" href="#\/game\/genshin\/plan\/upgrades">Open plan<\/a>/);
    assert.ok(!html.includes('fd-grid'));
  }
});

test('the Farm today card', async () => {
  const full = await card([{ series: 'Alpha books', names: ['A', 'B'], more: 2 }, { series: 'Beta books', names: ['C'], more: 0 }], null);
  for (const k of ['widget', 'w-head', 'w-note', 'kv-row', 'btn', 'small']) assert.ok(classes(full).has(k), k);
  assert.ok(full.includes('Alpha books for A, B and 2 more') || full.includes('Alpha books<!-- --> for <!-- -->A, B and 2 more'));
  assert.match(full, /<a class="btn small" href="#\/game\/genshin\/farm-days">Open book days<\/a>/);
  assert.ok(full.includes('Estimate'));
  const none = await card([], { weekday: 3, series: 'Beta books' });
  assert.ok(none.replace(/<!-- -->/g, '').includes('Nothing open today. Next: Wednesday, Beta books.'));
  assert.ok(!none.includes('kv-row'));
  clean(full);
});

test('the game route and Today wire the pages only with the feature', async () => {
  const state = { games: [genshin], sessions: [], owned: {}, plan: {} };
  const previous = globalThis.window;
  globalThis.window = { atlas: {} };
  try {
    const html = await render('../../src/pages/Game.jsx', { game: genshin, state, tab: 'farm-days' });
    assert.match(html, /<h2>Book days<\/h2>/);
  } finally {
    if (previous === undefined) delete globalThis.window; else globalThis.window = previous;
  }
  const today = await render('../../src/pages/GameToday.jsx', { game: genshin, mod, feats: [], plan: [], daily: undefined });
  assert.ok(!today.includes('fd-today'));
});
