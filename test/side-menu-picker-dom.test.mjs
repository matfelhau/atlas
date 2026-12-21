import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';
import { menuFor } from '../src/workspace.js';
import genshin from '../electron/games/genshin.cjs';

// Spec 208: opening, closing, focus and crossing the 1000 px limit in a real DOM.
register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window({ url: 'http://localhost/', width: 900, height: 620 });
Object.assign(globalThis, {
  window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: (fn) => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
});

const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: SideMenu } = await import('../src/SideMenu.jsx');

const menu = menuFor({ id: 'genshin', genre: 'gacha', pulls: { banners: [] } }, genshin.features);
const $ = (q) => document.querySelector(q);
const button = () => $('.ws-pick > .btn');
const list = () => $('.ws-list');
const link = (text) => [...document.querySelectorAll('.ws-menu a')].find((a) => a.textContent === text);
const click = (el) => act(() => { el.focus(); el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })); });
const escape = () => act(() => { document.activeElement.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
// Booleans only: a failed assert.equal on DOM nodes prints the whole window and runs out of memory.
const focused = (el) => document.activeElement === el;
const resize = (width) => act(() => { win.happyDOM.setViewport({ width, height: 620 }); win.dispatchEvent(new win.Event('resize')); });

async function mount(t, props = {}) {
  await resize(900);
  const host = document.body.appendChild(document.createElement('div'));
  const outside = document.body.appendChild(document.createElement('button'));
  const root = createRoot(host);
  const draw = (more = {}) => act(() => root.render(createElement(SideMenu, { menu, current: 'gear', label: 'Genshin Impact sections', ...props, ...more })));
  await draw();
  t.after(() => act(() => { root.unmount(); host.remove(); outside.remove(); }));
  return { draw, outside };
}

test('the button opens on the active link and closes again, Escape returns focus to it', async (t) => {
  await mount(t);
  assert.equal(list(), null);
  await click(button());
  assert.ok(focused(link('Gear')));
  assert.equal(button().getAttribute('aria-expanded'), 'true');
  await escape();
  assert.equal(list(), null);
  assert.ok(focused(button()));
  await click(button());
  await click(button());
  assert.equal(list(), null);
  assert.ok(focused(button()));
});

test('with no active link the first section header gets focus', async (t) => {
  await mount(t, { current: 'nope' });
  await click(button());
  assert.ok(focused($('.ws-list .ws-label button')));
});

test('choosing a page closes the list and leaves focus on the button', async (t) => {
  const { draw } = await mount(t);
  await click(button());
  await click(link('Teams'));
  assert.equal(list(), null);
  assert.ok(focused(button()));
  await draw({ current: 'teams' });
  assert.equal(button().textContent, 'AccountTeams');
});

test('a click outside, a Tab out of the menu and a route change close without moving focus', async (t) => {
  const { outside } = await mount(t);
  await click(button());
  await act(() => { outside.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true })); });
  assert.equal(list(), null);
  await click(button());
  await act(() => { outside.focus(); });
  assert.equal(list(), null);
  assert.ok(focused(outside));
  await click(button());
  await act(() => { win.dispatchEvent(new win.Event('hashchange')); });
  assert.equal(list(), null);
  assert.ok(!focused(button()));
});

test('a section header works inside the list, which stays open', async (t) => {
  const keys = [];
  await mount(t, { onToggle: (k) => keys.push(k) });
  await click(button());
  await click($('.ws-list .ws-label button'));
  assert.deepEqual(keys, [menu[0].key]);
  assert.ok(list());
});

test('crossing the limit: the list closes and focus follows the menu', async (t) => {
  await mount(t);
  await click(button());
  await resize(1280);
  assert.equal(button(), null);
  assert.equal(list(), null);
  assert.ok(focused(link('Gear')));
  await resize(999);
  assert.ok(focused(button()));
  assert.equal(list(), null, 'starts closed');
  await resize(1000);
  assert.equal(button(), null);
});

test('crossing the limit leaves focus alone when it was not in the menu', async (t) => {
  const { outside } = await mount(t);
  await act(() => { outside.focus(); });
  await resize(1280);
  assert.ok(focused(outside));
  await resize(900);
  assert.ok(focused(outside));
});

test('focus stays on the button when the app remounts the page for the chosen route', async (t) => {
  await resize(900);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  // App.jsx keys the page on the hash, so choosing a page mounts a new menu.
  const draw = (current) => act(() => root.render(createElement(SideMenu, { key: current, menu, current, label: 'Genshin Impact sections' })));
  t.after(() => act(() => { root.unmount(); host.remove(); win.location.hash = ''; }));
  win.location.hash = '#/game/genshin/gear';
  await draw('gear');
  await click(button());
  await click(link('Teams'));
  win.location.hash = '#/game/genshin/teams';
  await draw('teams');
  assert.ok(focused(button()));
  assert.equal(list(), null);
  // A later mount that was not chosen from the menu leaves focus alone.
  document.activeElement.blur();
  await draw('gear');
  assert.ok(!focused(button()));
});

test('the QA resize check reads the selected label, with and without a value beside it', async (t) => {
  const { checkSelectionAcrossResize } = await import('../scripts/qa/navigation.mjs');
  const hash = '#/game/genshin/pulls/savings';
  globalThis.location = win.location;
  win.location.hash = hash;
  const tabs = document.body.appendChild(document.createElement('div'));
  tabs.className = 'tabs';
  tabs.innerHTML = '<a class="on">Savings</a>';
  t.after(() => { tabs.remove(); delete globalThis.location; });
  const page = { setViewportSize: async () => {}, waitForTimeout: async () => {}, evaluate: async (fn, arg) => (arg ? undefined : fn()) };
  const badged = menu.map((s) => ({ ...s, items: s.items.map((i) => (i.key === 'pulls' ? { ...i, badge: { text: '47 pity', strong: false } } : i)) }));
  const { draw } = await mount(t, { current: 'pulls', width: 'wide' });
  assert.deepEqual(await checkSelectionAcrossResize(page), []);
  await draw({ menu: badged, current: 'pulls', width: 'wide' });
  assert.equal($('.ws-menu a.on').textContent, 'Pulls47 pity');
  assert.deepEqual(await checkSelectionAcrossResize(page), []);
});
