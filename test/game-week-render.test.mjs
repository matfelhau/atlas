import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { weekWindow } from '../src/gameWeek.js';

const page = '../../src/pages/Overview.jsx';
const game = { id: 'petit-planet', genre: 'life-sim' };
const props = { game, feats: [], view: 'week', state: {}, list: [] };

test('This week renders the seven days, one current day and a same-weekday comparison', async () => {
  const day = new Date(weekWindow(Date.now()).from);
  const monday = +day;
  const last = day.setDate(day.getDate() - 7);
  const list = [monday, last].map((start) => ({ game: game.id, start, end: start + 600000 }));
  const html = await render(page, { ...props, list });
  const names = classes(html);
  for (const key of ['ov-kpis', 'widget', 'w-head', 'w-note', 'chip']) assert.ok(names.has(key), key);
  assert.equal((html.match(/\bwk-day\b/g) || []).length, 7);
  assert.equal((html.match(/\btoday\b/g) || []).length, 1);
  assert.equal((html.match(/aria-current="date"/g) || []).length, 1);
  assert.match(html, /Played this week/);
  assert.match(html, /Same as last week/);
  assert.doesNotMatch(html, /Compact|Rich|btn primary|\+|▲|Weekly tasks|Ending this week|Resin/);
});

test('empty week shows only the hint and no controls', async () => {
  const html = await render(page, props);
  assert.ok(classes(html).has('empty'));
  assert.match(html, /Nothing this week yet/);
  assert.match(html, /Play time, resets and plan days show up here/);
  assert.doesNotMatch(html, /wk-day|<button/);
});
