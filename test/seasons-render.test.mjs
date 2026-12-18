import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { chapters } from '../src/seasons.js';

const show = list => render('../../src/pages/Seasons.jsx', { year: 2026, games: [{ id: 'a', name: 'Alpha' }], chapters: list }, 'SeasonsView');

test('a past year displays the selected chapters and their actions', async () => {
  const start = +new Date(2025, 0, 1);
  const edits = { splits: ['2025-01-06'], names: { '2025-01-01': 'Opening' } };
  const state = { games: [], sessions: [{ game: 'a', start, end: start + 3600000 }], seasons: { 2025: edits } };
  const html = await render('../../src/pages/Seasons.jsx', { state, year: 2025 });
  assert.match(html, /2025 · 2 chapters/);
  assert.match(html, /Opening/);
  assert.equal(html.split('Merge with previous').length, 2);
});

test('shared controls, open dates, no merge on the first chapter', async () => {
  const start = +new Date(2026, 0, 1);
  const html = await show(chapters([{ game: 'a', start, end: start + 3600000 }], 2026, { now: +new Date(2026, 1, 2) }));
  for (const key of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'tl-track']) assert.ok(classes(html).has(key), key);
  for (const label of ['1 chapter', 'to now', 'Alpha 100%', 'Goals done', 'Rename', 'Split']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /btn primary|Merge with previous/);
  const empty = await show([]);
  assert.ok(classes(empty).has('empty'));
  assert.match(empty, /No chapters in 2026/);
});
