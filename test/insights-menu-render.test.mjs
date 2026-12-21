import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { menuFor } from '../src/workspace.js';
import { insightsView, insightsMenu } from '../src/nav.js';

const shell = (view, views) => render('../../src/pages/Insights.jsx', { view, views, children: 'Content' }, 'InsightsShell');
const five = [['report', 'Monthly report'], ['compare', 'Compare'], ['timeline', 'Timeline'], ['wrapped', 'Wrapped'], ['pulls', 'Pulls']];
const nine = [...five, ['first30', 'First 30 days'], ['shift', 'Attention shift'], ['roadmap', 'Roadmap'], ['resolutions', 'Resolutions']];
const active = (html) => [...html.matchAll(/<a href="([^"]+)" class="on"/g)].map((m) => m[1]);

test('SideMenu preserves game sections, counts and external links', async () => {
  const menu = menuFor({ id: 'g', genre: 'gacha' }, ['characters'], { characters: 4 });
  const item = menu.flatMap((s) => s.items).find((i) => i.key === 'characters');
  const draw = () => render('../../src/SideMenu.jsx', { menu, current: 'characters', label: 'Game sections' });
  const html = await draw();
  for (const c of ['ws-menu', 'ws-sec', 'ws-label']) assert.ok(classes(html).has(c));
  assert.match(html, /aria-label="Game sections"/);
  assert.match(html, /class="ws-count">4</);
  assert.deepEqual(active(html), [item.href]);
  item.external = true;
  assert.deepEqual(active(await draw()), []);
});

test('Insights retains the tab row with five views', async () => {
  const html = await shell('timeline', five);
  assert.ok(classes(html).has('tabs'));
  assert.ok(!classes(html).has('ws-menu'));
  assert.deepEqual(active(html), ['#/insights/timeline']);
  assert.match(html, /class="insights-body">Content</);
});

test('Insights shows grouped links with nine views and marks Roadmap', async () => {
  const html = await shell('roadmap', nine);
  for (const c of ['ws', 'ws-menu', 'ws-body']) assert.ok(classes(html).has(c));
  for (const c of ['tabs', 'btn']) assert.ok(!classes(html).has(c));
  assert.match(html, /aria-label="Insights sections"/);
  assert.deepEqual([...html.matchAll(/class="ws-label"><button[^>]*><svg.*?<\/svg><span>([^<]+)/g)].map((m) => m[1]), ['Reports', 'Play', 'Ahead']);
  assert.deepEqual([...html.matchAll(/href="#\/insights\/([^"]+)"/g)].map((m) => m[1]), ['report', 'wrapped', 'resolutions', 'compare', 'timeline', 'shift', 'first30', 'roadmap', 'pulls']);
  assert.deepEqual(active(html), ['#/insights/roadmap']);
  assert.match(html, /<div class="ws-head"><h2>Roadmap<\/h2><\/div>/);
  assert.match(html, /class="insights-body">Content</);
});

test('Insights marks the resolved view without carrying over URL parameters', async () => {
  for (const path of ['', 'unknown', 'wrapped/2026', 'timeline/2025', 'report/2026-12']) {
    const { view } = insightsView(['insights', ...path.split('/')]);
    const html = await shell(view);
    assert.ok(classes(html).has('ws-menu'));
    assert.deepEqual(active(html), ['#/insights/' + view]);
  }
});

test('Insights hides the links of a closed section and keeps the others', async () => {
  const html = await render('../../src/pages/Insights.jsx', { view: 'roadmap', views: nine, closed: ['play'], children: 'Content' }, 'InsightsShell');
  const hrefs = [...html.matchAll(/href="#\/insights\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['report', 'wrapped', 'resolutions', 'roadmap', 'pulls']);
  assert.match(html, /aria-label="Play, 4 pages"/);
});

test('every Insights menu link holds an icon', async () => {
  const html = await shell('report', nine);
  const links = [...html.matchAll(/<a href="#\/insights[^"]*"[^>]*>.*?<\/a>/g)].map((m) => m[0]);
  assert.ok(links.length >= 9);
  for (const a of links) assert.match(a, /<svg/);
});

test('the Insights menu is one button in a small window (spec 208)', async () => {
  const html = await render('../../src/SideMenu.jsx', { menu: insightsMenu(nine), current: 'report', label: 'Insights sections', width: 'narrow' });
  assert.equal(html.match(/class="btn"/g).length, 1);
  assert.match(html, /<span class="muted">Reports<\/span><span>Monthly report<\/span>/);
});
