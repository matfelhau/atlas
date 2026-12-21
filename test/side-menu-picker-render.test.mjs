import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { menuFor } from '../src/workspace.js';
import genshin from '../electron/games/genshin.cjs';

// Spec 208: the side menu as a picker in small windows.
const menu = menuFor({ id: 'genshin', genre: 'gacha', pulls: { banners: [] } }, genshin.features, { characters: 3 });
const draw = (props = {}) => render('../../src/SideMenu.jsx', { menu, current: 'gear', label: 'Genshin Impact sections', ...props });
const hrefs = (html) => [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
const on = (html) => [...html.matchAll(/<a href="([^"]+)" class="on"/g)].map((m) => m[1]);
const headers = (html) => [...html.matchAll(/class="ws-label"><button type="button" aria-expanded="(\w+)"/g)].map((m) => m[1]);

test('closed: one plain button naming the section and page, no list and no links', async () => {
  const html = await draw({ width: 'narrow' });
  assert.match(html, /<nav class="ws-menu ws-pick" aria-label="Genshin Impact sections">/);
  assert.equal(html.match(/<button/g).length, 1);
  assert.match(html, /<button type="button" class="btn" aria-expanded="false" aria-controls="[^"]+" aria-label="Genshin Impact sections, Account, Gear">/);
  assert.match(html, /<span class="muted">Account<\/span><span>Gear<\/span><svg[^>]*aria-hidden="true"/);
  assert.ok(!html.includes('ws-list'));
  assert.ok(!html.includes('<a'));
});

test('open: the list holds the same sections, links, active page and closed state as the wide menu', async () => {
  for (const closed of [[], ['play', 'progress']]) {
    const narrow = await draw({ width: 'narrow', startOpen: true, closed });
    const wide = await draw({ width: 'wide', closed });
    assert.ok(classes(narrow).has('ws-list'));
    assert.match(narrow, /class="btn" aria-expanded="true"/);
    assert.deepEqual(hrefs(narrow), hrefs(wide));
    assert.deepEqual(on(narrow), on(wide));
    assert.deepEqual(on(narrow), ['#/game/genshin/gear']);
    assert.deepEqual(headers(narrow), headers(wide));
    assert.equal(headers(narrow).length, menu.length);
  }
});

test('open: a closed section with the active page shows that one link and its page count', async () => {
  const html = await draw({ width: 'narrow', startOpen: true, closed: ['account'] });
  const account = menu.find((s) => s.key === 'account');
  const block = html.split('class="ws-sec"').find((b) => b.includes('<span>Account</span>'));
  assert.deepEqual(hrefs(block), ['#/game/genshin/gear']);
  assert.match(block, /aria-current="page"/);
  assert.match(block, new RegExp(`<span>Account</span><span class="ws-count">${account.items.length}</span>`));
});

test('unknown page reads Menu, an empty menu draws nothing', async () => {
  const html = await draw({ width: 'narrow', current: 'nope' });
  assert.match(html, /aria-label="Genshin Impact sections, Menu"><span>Menu<\/span>/);
  assert.equal(await draw({ width: 'narrow', menu: [] }), '');
});

test('the open picker uses only the shared classes', async () => {
  const html = await draw({ width: 'narrow', startOpen: true, closed: ['play'] });
  const got = [...classes(html)].filter(Boolean).sort();
  assert.deepEqual(got, ['btn', 'muted', 'on', 'ws-count', 'ws-label', 'ws-list', 'ws-menu', 'ws-pick', 'ws-sec']);
});

test('without a width and without a window the menu is the wide one', async () => {
  const html = await draw();
  assert.ok(!html.includes('ws-pick'));
  assert.ok(hrefs(html).length > 5);
});
