// Render test for the weekly caps block under a lane (spec 141): shared classes only, no buttons.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { capRows } from '../src/weeklyCaps.js';

const page = '../../src/pages/LaneCaps.jsx';
const NOW = new Date(2026, 11, 17, 12).getTime();
const game = { id: 'g', checklist: { reset: { hour: 4, utcOffset: 1 }, weekly: [{ id: 'hunt', label: 'Hunt' }] },
  weeklyCaps: [{ id: 'a', name: 'Alpha', max: null }, { id: 'b', name: 'Beta', max: 3 }, { id: 'c', name: 'Gamma', max: null, checklist: 'hunt' }, { id: 'd', name: 'Delta', max: null }] };
const stored = { g: { week: '2026-12-14', reads: { a: { value: 6000, max: 10000, at: NOW, conf: 92 }, b: { value: 1, max: null, at: NOW, conf: null }, d: { value: 12, max: null, at: NOW, conf: null } } } };
const rows = (s = stored, checks = { g: { hunt: '2026-12-14' } }) => capRows(game, s, checks, NOW);

test('filled block uses the shared classes and the spec texts', async () => {
  const html = await render(page, { rows: rows() }, 'LaneCaps');
  const c = classes(html);
  for (const k of ['lanes-caps', 'label', 'kv-row', 'meter', 'chip', 'up', 'muted', 'small']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<div class="label">Weekly caps<\/div>/);
  assert.match(html, /6,000 of 10,000/);
  assert.match(html, /1 of 3/);
  assert.match(html, /12 of Unknown/);
  assert.equal((html.match(/Resets Mon 04:00/g) || []).length, 3, 'a done row has no reset time');
  assert.equal((html.match(/class="kv-row"/g) || []).length, 4);
  assert.match(html, /<span class="chip up">Done<\/span>/);
  assert.match(html, /aria-label="Alpha, 6,000 of 10,000"/);
  assert.ok(html.indexOf('Gamma') > html.indexOf('Delta'), 'done rows come last');
});

test('an unknown limit shows no meter', async () => {
  const html = await render(page, { rows: rows(stored, {}).filter((r) => r.id === 'd') }, 'LaneCaps');
  assert.match(html, /12 of Unknown/);
  assert.doesNotMatch(html, /meter/);
});

test('nothing read: plain "Not read" chips, no meter, reset time on every row', async () => {
  const html = await render(page, { rows: rows({}, {}) }, 'LaneCaps');
  const c = classes(html);
  assert.equal((html.match(/<span class="chip">Not read<\/span>/g) || []).length, 4);
  assert.equal(c.has('meter'), false);
  assert.equal(c.has('up'), false);
  assert.equal((html.match(/Resets Mon 04:00/g) || []).length, 4);
  assert.match(html, /Beta/);
});

test('no rows renders nothing, and the block has no button, chip down or primary', async () => {
  assert.equal(await render(page, { rows: [] }, 'LaneCaps'), '');
  assert.equal(await render(page, {}, 'LaneCaps'), '');
  const html = await render(page, { rows: rows() }, 'LaneCaps');
  assert.doesNotMatch(html, /<button|chip down|primary/);
});

test('Reset lanes puts the block under the lane that has caps and none elsewhere', async () => {
  const other = { id: 'o', name: 'Other', short: 'Other', accent: '#ffffff', icon: 'x.png' };
  const g = { ...game, name: 'Game', short: 'Game', accent: '#ff0000', icon: 'y.png' };
  const html = await render('../../src/pages/Lanes.jsx', { state: { games: [g, other], weeklyCaps: stored, checklist: { checks: {}, days: [] }, banners: {}, events: {}, eventFeed: {} } });
  assert.equal((html.match(/class="lanes-caps"/g) || []).length, 1);
  assert.ok(html.indexOf('Weekly caps') > html.indexOf('Game'));
});

test('shared UI never names a ZZZ cap', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const root = new URL('../src', import.meta.url).pathname;
  for (const f of walk(root).filter((x) => /\.(jsx?|css)$/.test(x))) assert.doesNotMatch(readFileSync(f, 'utf8'), /Bounty|Hollow Zero|Notorious|Ridu/, f);
});
