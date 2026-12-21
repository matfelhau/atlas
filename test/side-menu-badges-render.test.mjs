import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const item = (key, label, extra) => ({ key, label, href: `#/game/g/${key}`, views: [], ...extra });
const menu = [{ key: 'play', label: 'Play', items: [
  item('today', 'Today', { badge: { text: '2 left', strong: true } }),
  item('versions', 'Versions', { badge: { text: '7.3', strong: false } }),
  item('characters', 'Characters', { count: 13 }),
  item('journal', 'Sessions'),
] }];

test('menu values: white for Today, muted for the rest, with an accessible name', async () => {
  const html = await render('../../src/SideMenu.jsx', { menu, current: 'journal', label: 'g sections' });
  assert.match(html, /aria-label="Today, 2 left"><svg.*?<\/svg><span>Today<\/span><span class="ws-count on">2 left<\/span>/);
  assert.match(html, /aria-label="Versions, 7.3"><svg.*?<\/svg><span>Versions<\/span><span class="ws-count">7.3<\/span>/);
  assert.match(html, /aria-label="Characters, 13"><svg.*?<\/svg><span>Characters<\/span><span class="ws-count">13<\/span>/);
  assert.match(html, /aria-current="page"><svg.*?<\/svg><span>Sessions<\/span><\/a>/);
  assert.equal(html.match(/ws-count/g).length, 3);
  for (const c of classes(html)) assert.ok(['ws-menu', 'ws-sec', 'ws-label', 'ws-count', 'on'].includes(c), c);
});

test('the open picker list shows the same values and the picker button shows none', async () => {
  const html = await render('../../src/SideMenu.jsx', { menu, current: 'today', label: 'g sections', width: 'narrow', startOpen: true });
  assert.match(html, /<span class="ws-count on">2 left<\/span>/);
  assert.equal(html.match(/ws-count/g).length, 3);
  assert.ok(!html.slice(0, html.indexOf('class="ws-list"')).includes('ws-count'));
});
