import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const genshin = createRequire(import.meta.url)('../electron/games/genshin.cjs');

const game = (extra = {}) => ({ ...genshin, ...extra });
const state = { games: [], sessions: [], owned: {}, modeRuns: {} };
const page = async (g, props) => {
  const previous = globalThis.window;
  globalThis.window = { atlas: {} };
  try { return await render('../../src/pages/Game.jsx', { game: g, state, ...props }); }
  finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
};
const tabs = (html) => (html.match(/<div class="tabs">.*?<\/div>/s) || [''])[0];
const shell = (view, views) => render('../../src/pages/Insights.jsx', { view, views, children: 'Content' }, 'InsightsShell');
const five = [['report', 'Monthly report'], ['compare', 'Compare'], ['timeline', 'Timeline'], ['wrapped', 'Wrapped'], ['pulls', 'Pulls']];
const nine = [...five, ['first30', 'First 30 days'], ['shift', 'Attention shift'], ['roadmap', 'Roadmap'], ['resolutions', 'Resolutions']];

test('a page with views shows the page name once and marks one tab', async () => {
  const html = await page(game(), { tab: 'pulls', item: 'savings' });
  assert.match(html, /<div class="ws-head"><h2>Pulls<\/h2><\/div>/);
  assert.ok(classes(html).has('ws-head'));
  assert.ok(!classes(html).has('ws-crumb'));
  assert.match(html, /<h1>Genshin Impact<\/h1>/);
  const t = tabs(html);
  assert.equal(t.match(/aria-current="page"/g).length, 1);
  assert.match(t, /class="on" aria-current="page">Savings</);
});

test('an unknown view selects the first view', async () => {
  const t = tabs(await page(game(), { tab: 'pulls', item: 'nope' }));
  assert.equal(t.match(/aria-current="page"/g).length, 1);
  assert.match(t, /<a href="[^"]+" class="on" aria-current="page">[^<]+<\/a>/);
  assert.ok(t.indexOf('class="on"') < t.indexOf('<a', t.indexOf('class="on"') + 1) || !t.slice(t.indexOf('class="on"')).includes('<a'));
});

test('a page without views shows the configured label and no tabs', async () => {
  const g = game({ features: ['mode-runs'], modeRuns: { label: 'Trials', pathWord: 'Road', paths: [], modes: [{ id: 'a', name: 'Alpha run', pointsLabel: 'Points', pointsMax: null, levels: [], stages: [] }] } });
  const html = await page(g, { tab: 'mode-runs' });
  assert.match(html, /<div class="ws-head"><h2>Trials<\/h2><\/div>/);
  assert.ok(!classes(html).has('tabs'));
  assert.match(html, /<h1>Genshin Impact<\/h1>/);
});

test('an unknown page falls back to Overview', async () => {
  const html = await page(game(), { tab: 'nope' });
  assert.match(html, /<div class="ws-head"><h2>Overview<\/h2><div class="seg small" role="group" aria-label="Overview layout">/);
  assert.ok(!classes(html).has('ws-crumb'));
});

test('Insights shows the view title once with the menu', async () => {
  const html = await shell('roadmap', nine);
  assert.match(html, /<div class="ws-head"><h2>Roadmap<\/h2><\/div>/);
  assert.match(html, /<h1>Insights<\/h1>/);
  assert.ok(!classes(html).has('ws-crumb'));
});

test('Insights with few views has no title row', async () => {
  assert.ok(!classes(await shell('timeline', five)).has('ws-head'));
});

// Spec 241: slim banner and a short menu on every page but Overview.
test('Overview keeps the taller banner, other pages get the slim one', async () => {
  assert.match(await page(game(), { tab: 'overview' }), /<header class="banner full">/);
  assert.match(await page(game(), { tab: 'versions' }), /<header class="banner full low">/);
});

test('only the menu section of the current page is open', async () => {
  const open = (html) => [...html.matchAll(/aria-expanded="(true|false)"[^>]*>.*?<span>([^<]+)<\/span>/g)].filter((m) => m[1] === 'true').map((m) => m[2]);
  assert.deepEqual(open(await page(game(), { tab: 'overview' })), ['Play']);
  assert.deepEqual(open(await page(game(), { tab: 'endgame' })), ['Progress']);
  // A menu saved with closed sections by an older version does not change that.
  assert.deepEqual(open(await page(game(), { tab: 'overview', state: { ...state, settings: { menuClosed: { [genshin.id]: ['play'] } } } })), ['Play']);
});
