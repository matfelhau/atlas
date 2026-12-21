import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createRequire } from 'node:module';
import { Window } from 'happy-dom';

// A control in Settings must show the new value as soon as main echoes it, without a remount (#611).
register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window({ url: 'http://localhost/#/settings/tracking' });
const saved = [];
win.atlas = new Proxy({ setSetting: (k, v) => saved.push([k, v]) }, { get: (t, k) => t[k] ?? (() => Promise.resolve(k === 'errors' ? [] : null)) });
Object.assign(globalThis, {
  window: win, document: win.document, location: win.location, IS_REACT_ACT_ENVIRONMENT: true,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: (fn) => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
});

const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: Settings } = await import('../src/pages/Settings.jsx');
const settings = createRequire(import.meta.url)('../electron/settings.cjs');

test('the Data freshness select shows the picked value at once', async (t) => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  t.after(() => act(() => { root.unmount(); host.remove(); }));
  const base = { app: { version: '0.1.9', platform: 'linux', data: '/tmp/atlas' }, update: { status: 'off' }, games: [], sessions: [], settings: settings.read({}) };
  const draw = (freshDays) => act(() => root.render(createElement(Settings, { state: { ...base, settings: { ...base.settings, freshDays } }, section: 'tracking' })));
  await draw(3);
  const select = () => document.querySelector('select[aria-label="Data freshness"]');
  assert.equal(select().value, '3');
  await draw(7);
  assert.equal(select().value, '7');
});
