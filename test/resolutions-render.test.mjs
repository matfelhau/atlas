import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { insightsMenu, search } from '../src/nav.js';

test('Reports opens the selected resolution year and retains the nine Insights views', async () => {
  const menu = insightsMenu();
  assert.deepEqual(menu[0].items.map(i => i.key), ['report', 'wrapped', 'resolutions']);
  assert.equal(menu.flatMap(s => s.items).length, 9);
  assert.deepEqual(search('resolutions', [], []).map(r => r.href), ['#/insights/resolutions']);
  const draw = (...params) => render('../../src/pages/Insights.jsx', { state: {}, route: ['insights', 'resolutions', ...params] });
  const html = await draw('2022');
  assert.match(html, /href="#\/insights\/resolutions" class="on"/);
  assert.match(html, /No resolutions for 2022/);
  assert.doesNotMatch(html, /Add a resolution/);
  assert.ok((await draw()).includes('No resolutions for ' + new Date().getFullYear()));
});

test('many years use a selector instead of an overlong segmented control', async () => {
  const html = await page({ years: [2020, 2021, 2022, 2023, 2024, 2025, 2026], rows: [], review: { show: false } });
  assert.match(html, /<select[^>]*aria-label="Year"/);
});

const page = model => render('../../src/pages/Resolutions.jsx', { model: { year: 2026, games: [], ...model } }, 'ResolutionsView');
const rule = { id: 'r', kind: 'rule', rule: 'no-late', n: 1, game: null };
const rows = [
  { res: rule, title: 'No sessions after 01:00', months: ['missed', ...Array(11).fill('none')], counted: 1, kept: 0, verdict: 'missed' },
  { res: { id: 'g', kind: 'goal' }, goal: { title: 'Try a game' }, pct: 0.5, label: 'On track', verdict: 'kept' },
  { res: { id: 'gone', kind: 'goal' }, goal: null },
];
test('review uses shared components and distinguishes missing months and goals', async () => {
  const html = await page({ rows, review: { show: true, kept: 1, total: 2, hours: 4, daysPlayed: 2 } });
  for (const c of ['widget','w-head','kv-row','strip','strip-axis','meter','kpis','big','label']) assert.ok(classes(html).has(c), c);
  assert.match(html, /<i title="January: missed"/);
  assert.match(html, /<i class="none" title="February: not counted"/);
  assert.match(html, /Unknown goal/);
  assert.match(html, /chip down">Missed/);
  assert.match(html, /chip up">Kept/);
  assert.match(html, /Carry over to 2027/);
  assert.equal(html.match(/btn primary/g).length, 1);
});
test('review keeps the carry box read-only when its destination is past', async () => {
  const html = await page({ rows, past: true, pastDestination: true, review: { show: true } });
  assert.match(html, /Carry over to 2027/);
  assert.match(html, /disabled[^>]*>Add</);
});

test('empty, before December and read-only years', async () => {
  const empty = await page({ rows: [], review: { show: false } });
  assert.match(empty, /class="empty".*No resolutions for 2026/);
  assert.doesNotMatch(await page({ rows, review: { show: false } }), /kpis|Carry over|chip up|chip down/);
  assert.doesNotMatch(await page({ rows, past: true, review: { show: true } }), /Add a resolution/);
});

test('capacity replaces form and a carried rule is disabled', async () => {
  const html = await page({ rows: Array.from({ length: 8 }, (_, i) => ({ ...rows[0], res: { ...rule, id: 'r' + i } })),
    nextList: [rule], review: { show: true } });
  assert.match(html, /8 of 8 resolutions/);
  assert.match(html, /disabled="">Added/);
  assert.doesNotMatch(html, /btn primary/);
});
