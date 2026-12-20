import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { menuFor } from '../src/workspace.js';

const menu = menuFor({ id: 'g', genre: 'gacha' }, ['characters', 'teams', 'gear'], { characters: 3 });
const draw = (props) => render('../../src/SideMenu.jsx', { menu, current: 'characters', label: 'Game sections', ...props });
const first = menu[1];
const links = (html) => [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);

test('open menu: five classes, buttons with aria-expanded', async () => {
  const html = await draw();
  assert.deepEqual([...classes(html)].sort(), ['on', 'ws-count', 'ws-label', 'ws-menu', 'ws-sec']);
  assert.ok(!/\bbtn\b|\bprimary\b/.test(html));
  const buttons = html.match(/<button[^>]*>/g);
  assert.equal(buttons.length, menu.length);
  for (const b of buttons) assert.match(b, /aria-expanded="true"/);
  assert.equal(links(html).length, menu.flatMap((s) => s.items).length);
});

test('closed section: count, accessible name, no links', async () => {
  const html = await draw({ current: 'nope', closed: [first.key] });
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, new RegExp(`aria-label="${first.label}, ${first.items.length} pages"`));
  assert.match(html, new RegExp(`class="ws-count">${first.items.length}<`));
  for (const it of first.items) assert.ok(!html.includes(`href="${it.href}"`));
});

test('closed section with the active page keeps that one link', async () => {
  const it = first.items[0];
  const html = await draw({ current: it.key, closed: [first.key] });
  assert.match(html, new RegExp(`<a href="${it.href.replace(/[/#]/g, '\\$&')}" class="on" aria-current="page"`));
  for (const other of first.items.slice(1)) assert.ok(!html.includes(`href="${other.href}"`));
});

test('one page is singular; empty menu renders nothing; one section has one header', async () => {
  const one = [{ key: 'p', label: 'Pulls', items: [{ key: 'a', label: 'A', href: '#/a' }] }];
  const html = await draw({ menu: one, current: 'x', closed: ['p'] });
  assert.match(html, /aria-label="Pulls, 1 page"/);
  assert.equal(html.match(/<button/g).length, 1);
  assert.equal(await draw({ menu: [] }), '');
});

test('without onToggle the headers still render', async () => {
  const html = await draw({ onToggle: undefined });
  assert.ok(html.includes('<button'));
});
