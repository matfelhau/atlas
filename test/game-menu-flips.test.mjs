// Spec 241: a section opened by hand closes again when the page changes, also on the way back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';
import games from '../electron/games/index.cjs';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window({ width: 1280, height: 800 });
win.atlas = new Proxy({}, { get: () => () => Promise.resolve(null) });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, getComputedStyle: win.getComputedStyle.bind(win), requestAnimationFrame: win.requestAnimationFrame.bind(win), cancelAnimationFrame: win.cancelAnimationFrame.bind(win), IS_REACT_ACT_ENVIRONMENT: true });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: Game } = await import('../src/pages/Game.jsx');

test('sections opened by hand are gone after a visit to another page', async (t) => {
  const main = document.createElement('main');
  document.body.append(main);
  const root = createRoot(main);
  t.after(() => act(async () => root.unmount()));
  const game = games.find((g) => g.id === 'genshin');
  const state = { games, sessions: [], owned: {}, modeRuns: {}, settings: {} };
  const go = (tab) => act(async () => root.render(createElement(Game, { game, tab, state })));
  const heads = () => [...main.querySelectorAll('.ws-label button')];
  const open = () => heads().filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.querySelector('span').textContent);

  await go('overview');
  assert.deepEqual(open(), ['Play']);
  await act(async () => heads().find((b) => b.textContent.startsWith('Progress')).click());
  assert.deepEqual(open(), ['Play', 'Progress']);
  await go('endgame');
  assert.deepEqual(open(), ['Progress']);
  await go('overview');
  assert.deepEqual(open(), ['Play']);
});
