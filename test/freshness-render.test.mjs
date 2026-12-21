// Render test for the Data freshness widget (docs/specs/195.md): shared classes and UI text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/FreshnessWidget.jsx';
const row = (id, state, extra = {}) => ({ id, label: id, at: state === 'none' ? null : 1, state, seen: state === 'none' ? 'Not recorded' : 'Last seen 18 Dec, 14:05', hint: '', ...extra });
const groups = [{ game: { id: 'genshin', name: 'Genshin Impact' }, rows: [
  row('stamina', 'fresh', { hint: 'Refresh: open the map in game.' }), row('wallet', 'old'), row('builds', 'stale'), row('pass', 'none')] }];
const counts = { total: 4, fresh: 1, old: 1, stale: 1, none: 1 };

test('widget: shared classes, one chip per seen row, none for Not recorded, no button', async () => {
  const html = await render(page, { groups, counts }, 'FreshnessView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'kv-row', 'stat', 'big', 'label']) assert.ok(c.has(k), k);
  assert.equal(html.match(/class="chip up"/g).length, 1);
  assert.equal(html.match(/class="chip"/g).length, 1);
  assert.equal(html.match(/class="chip strong"/g).length, 1);
  assert.equal(c.has('down'), false);
  assert.match(html, /Fresh within 3 days/);
  assert.match(html, /1 of 4/);
  assert.match(html, /<span class="muted">Not recorded<\/span><\/span>/);
  assert.match(html, /Refresh: open the map in game\./);
  assert.doesNotMatch(html, /<button|btn primary|\bago\b|NaN|undefined/);
});

test('widget: empty state has no stats, and one day is singular', async () => {
  const html = await render(page, { groups: [], counts: { total: 0, fresh: 0, old: 0, stale: 0, none: 0 }, days: 1 }, 'FreshnessView');
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.equal(c.has('kpis'), false);
  assert.match(html, /No tracked numbers yet\./);
  assert.match(html, /They show here after Atlas reads a screen or you type a number\./);
  assert.match(html, /Fresh within 1 day</);
});

test('widget from state: the threshold setting changes the note', async () => {
  const html = await render(page, { state: { games: [], settings: { freshDays: 7 } } });
  assert.match(html, /Fresh within 7 days/);
});
