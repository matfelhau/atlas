// Render test for Scanner › Activity (#73): shared classes and the UI text from docs/specs/73.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { SCAN } from '../src/games/genshin-scan.js';

const page = '../../src/pages/ScannerActivity.jsx';
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const e = (min, status, over = {}) => ({ at: NOW - min * 60e3, game: 'genshin', char: 'mualani', screen: 'weapon', status, changed: status === 'saved' ? 1 : 0, fields: [], ms: 5, size: null, error: '', ...over });
const log = { entries: [e(5, 'saved'), e(60, 'unsure'), e(90, 'failed'), e(120, 'corrected', { changed: 1 }), e(150, 'unchanged'), e(155, 'unchanged'), e(24 * 60 + 30, 'saved', { changed: 3 })] };
const base = { log, now: NOW, name: (id) => (id === 'mualani' ? 'Mualani' : id), stale: [], gameId: 'genshin', gameName: 'Genshin', scan: SCAN, scannerOn: true, setScanner() {} };

test('rows, day headers and status chips use the shared classes', async () => {
  const html = await render(page, base, 'Activity');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'jr-day', 'jr-day-head', 'kv-row', 'chip', 'up', 'down', 'strong']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<b>Today<\/b>/);
  assert.match(html, /<b>Yesterday<\/b>/);
  assert.match(html, /<span class="chip up">Saved<\/span>/);
  assert.match(html, /<span class="chip down">Check<\/span>/);
  assert.match(html, /<span class="chip down">Failed<\/span>/);
  assert.match(html, /<span class="chip strong">Corrected<\/span>/);
  assert.match(html, /<span class="chip">No change<\/span>/);
  assert.match(html, /1 value changed/);
  assert.match(html, /3 values changed/);
  assert.match(html, /Read 2 times, no change/);
  assert.match(html, /Mualani<\/?[a-z]*>? · Weapon|Mualani · Weapon/);
  assert.match(html, /11:55/, 'a fixed clock time');
  assert.equal(html.includes('+'), false);
  assert.match(html, /Everything the scanner has read, newest first\./);
});

test('filters are chip buttons with the selected one marked', async () => {
  const html = await render(page, base, 'Activity');
  for (const l of ['All', 'Changed', 'Unsure', 'Failed']) assert.match(html, new RegExp(`<button class="chip[ a-z]*"[^>]*>${l}</button>`));
  assert.match(html, /<button class="chip on" aria-pressed="true">All<\/button>/);
  const failed = await render(page, { ...base, initialFilter: 'failed' }, 'Activity');
  assert.equal((failed.match(/class="kv-row"/g) || []).length, 1);
  assert.match(failed, /<span class="chip down">Failed<\/span>/);
});

test('empty log: one line and a hint, no filters', async () => {
  const html = await render(page, { ...base, log: { entries: [] } }, 'Activity');
  assert.match(html, /<div class="empty"><span>No reads yet\.<\/span><span class="muted">Open a character screen in Genshin while it is running\.<\/span><\/div>/);
  assert.equal(html.includes('aria-label="Filter reads"'), false);
});

test('scanner off shows the banner and the log still lists reads', async () => {
  const html = await render(page, { ...base, scannerOn: false }, 'Activity');
  assert.match(html, /Scanner is off/);
  assert.match(html, /role="switch"/);
  assert.match(html, /Saved/);
});

test('Not read in 14 days is its own widget with links, dates and a "{n} more" text button', async () => {
  const stale = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, name: `Char ${i}`, last: i === 9 ? null : NOW - (20 + i) * 86_400_000 }));
  const html = await render(page, { ...base, stale }, 'Activity');
  assert.match(html, /<div class="w-head">Not read in 14 days<\/div>/);
  assert.match(html, /<a href="#\/game\/genshin\/characters\/c0">Char 0<\/a>/);
  assert.match(html, /Last read /);
  assert.match(html, /<button class="text-btn">2 more<\/button>/);
  assert.equal((html.match(/href="#\/game\/genshin\/characters\//g) || []).length, 8);
  const fresh = await render(page, { ...base, stale: [] }, 'Activity');
  assert.match(fresh, /Every owned character was read in the last 14 days\./);
  const hidden = await render(page, { ...base, stale: null }, 'Activity');
  assert.equal(hidden.includes('Not read in 14 days'), false, 'unknown or demo data shows no list');
  const never = await render(page, { ...base, stale: [{ id: 'x', name: 'X', last: null }] }, 'Activity');
  assert.match(never, /Never read/);
});

// A made-up game named Alpha with its own label map.
const ALPHA_SCAN = { screens: { one: 'First screen' }, fields: {}, slots: {} };
const alpha = { ...base, gameId: 'alpha', gameName: 'Alpha', scan: ALPHA_SCAN };

test('a game named Alpha: its empty hint, its labels and "Unknown screen" for a reader without one', async () => {
  const empty = await render(page, { ...alpha, log: { entries: [] } }, 'Activity');
  assert.match(empty, /<div class="empty"><span>No reads yet\.<\/span><span class="muted">Open a character screen in Alpha while it is running\.<\/span><\/div>/);
  assert.equal(empty.includes('Genshin'), false);
  const rows = { entries: [e(5, 'saved', { game: 'alpha', screen: 'one' }), e(10, 'saved', { game: 'alpha', screen: 'weapon' }), e(15, 'unchanged', { game: 'alpha', screen: 'one' })] };
  const html = await render(page, { ...alpha, log: rows }, 'Activity');
  assert.match(html, /Mualani · First screen/);
  assert.match(html, /Mualani · Unknown screen/);
  const c = classes(html);
  for (const k of ['kv-row', 'chip', 'up']) assert.ok(c.has(k), k);
  assert.match(html, /<span class="chip">No change<\/span>/);
  assert.equal(html.includes('Genshin'), false);
});
