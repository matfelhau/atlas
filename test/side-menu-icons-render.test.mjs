import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { ICONS } from '../src/menuIcons.js';

const menu = (extra = {}) => [{ key: 'a', label: 'Play', items: [
  { key: 'overview', label: 'Overview', href: '#/g', icon: 'grid', views: [] },
  { key: 'characters', label: 'Characters', href: '#/g/c', icon: 'person', count: 4, views: [] },
  { key: 'old', label: 'Old', href: '#/g/o', views: [] },
  { key: 'odd', label: 'Odd', href: '#/g/x', icon: 'nope', views: [] },
  { key: 'ext', label: 'Ext', href: 'https://x', icon: 'star', external: true, views: [] },
  ...(extra.items || []),
] }];
const draw = (m, current = 'characters') => render('../../src/SideMenu.jsx', { menu: m, current, label: 'Sections' });
const links = (html) => [...html.matchAll(/<a [^>]*>(.*?)<\/a>/g)].map((m) => m[0]);

test('each link holds one icon before its label', async () => {
  for (const a of links(await draw(menu()))) {
    assert.equal((a.match(/<svg/g) || []).length, 1);
    assert.ok(a.indexOf('<svg') < a.indexOf('</svg>') && a.indexOf('</svg>') < a.search(/[A-Z][a-z]+(<|$)/));
    assert.match(a, /aria-hidden="true"/);
    assert.match(a, /width="16"/);
    assert.doesNotMatch(a.match(/<svg[^>]*>/)[0], /class=/);
  }
});

test('count follows the label and classes stay in the set', async () => {
  const html = await draw(menu());
  assert.match(html, /Characters<\/span><span class="ws-count">4<\/span>/);
  for (const c of classes(html)) assert.ok(['ws-menu', 'ws-sec', 'ws-label', 'ws-count', 'on'].includes(c), c);
});

test('only the current non-external item is selected', async () => {
  const html = await draw(menu(), 'ext');
  assert.ok(!classes(html).has('on'));
  assert.match(links(html).find((a) => a.includes('Ext')), /<svg/);
  const sel = await draw(menu());
  assert.equal((sel.match(/class="on"/g) || []).length, 1);
  assert.match(sel, /class="on"[^>]*aria-current="page"|aria-current="page"[^>]*class="on"/);
});

test('missing or unknown icon draws the page path, empty menu renders nothing', async () => {
  const html = await draw(menu());
  const page = `d="${ICONS.page}"`;
  for (const name of ['Old', 'Odd']) assert.ok(links(html).find((a) => a.includes(name)).includes(page));
  assert.ok(!(await draw([])).includes('ws-sec'));
});

test('MenuIcon draws the named path', async () => {
  const html = await render('../../src/MenuIcon.jsx', { name: 'star' });
  assert.ok(html.includes(`d="${ICONS.star}"`));
});
