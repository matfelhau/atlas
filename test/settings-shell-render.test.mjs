import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import { menuFor } from '../src/workspace.js';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/genshin.cjs');

const shell = (props = {}) => render('../../src/pages/Settings.jsx', { section: 'general', ...props }, 'SettingsShell');
const links = (html) => [...html.matchAll(/<a href="(#\/settings\/[^"]+)" class="([^"]*)"/g)].map((m) => [m[1], m[2]]);

test('Settings shell: shared side menu, title row and no own menu classes', async () => {
  const html = await shell();
  const set = classes(html);
  for (const c of ['page', 'settings', 'page-head', 'set-search', 'ws', 'ws-menu', 'ws-sec', 'ws-label', 'ws-body', 'ws-head', 'set-body']) assert.ok(set.has(c), c);
  for (const c of ['set-layout', 'set-menu', 'set-count', 'ws-crumb', 'ws-count']) assert.ok(!set.has(c), c);
  assert.match(html, /aria-label="Settings sections"/);
  assert.match(html, /placeholder="Search settings" aria-label="Search settings"/);
  for (const name of ['App', 'Tracking', 'Your data']) assert.ok(html.includes(`<span>${name}</span>`), name);
  assert.equal(links(html).length, 7);
});

test('Settings shell: only the open page is on, and it names the title row', async () => {
  const html = await shell({ section: 'games' });
  assert.deepEqual(links(html).filter(([, c]) => c === 'on').map(([h]) => h), ['#/settings/games']);
  assert.match(html, /aria-current="page"/);
  assert.ok(html.includes('<div class="ws-head"><h2>Games</h2></div>'));
});

test('Settings shell: search counts and closed sections', async () => {
  const html = await shell({ counts: { data: 2, general: 0 } });
  assert.deepEqual([...html.matchAll(/class="ws-count">([^<]*)</g)].map((m) => m[1]), ['2']);
  const closed = await shell({ section: 'games', closed: ['tracking'] });
  assert.deepEqual(links(closed).map(([h]) => h).filter((h) => /tracking|games/.test(h)), ['#/settings/games']);
});

test('Settings menu has no class a game menu lacks', async () => {
  const menuClasses = (html) => classes(html.match(/<nav class="ws-menu".*?<\/nav>/s)[0]);
  const game = await render('../../src/SideMenu.jsx', { menu: menuFor(genshin, genshin.features, { teams: 1 }), current: 'overview', label: 'x', closed: [] });
  const known = menuClasses(game);
  for (const c of menuClasses(await shell({ counts: { data: 2 } }))) assert.ok(known.has(c), c);
});
