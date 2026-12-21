// QA 21.12 / Codex review on PR 607: the +N deadline button in a narrow column opens the same Deadlines mode
// as Edit. Add event and the Deadlines panel never show at the same time, and Done closes the panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createRequire } from 'node:module';
import { Window } from 'happy-dom';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window();
globalThis.window = win;
globalThis.document = win.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: EventRewards } = await import('../src/pages/EventRewards.jsx');
const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');

const H = 3_600_000;
const now = Date.now();
const events = { manual: [{ id: 'a', name: 'Fest A', end: now + 48 * H, reward: 1 }], claimed: [], rewards: {}, deadlines: { a: { name: 'Fest A', end: now + 48 * H, claim: now + 120 * H } } };

async function setup(t) {
  const el = document.createElement('div');
  const root = createRoot(el);
  t.after(() => act(async () => root.unmount()));
  await act(async () => root.render(createElement(EventRewards, { games: [genshin], state: { eventFeed: {}, events: { genshin: events } }, setEvents: () => {} })));
  const fold = () => el.querySelector('.evr-short .text-btn');
  const button = (label) => [...el.querySelectorAll('button')].find((b) => b.textContent === label);
  const click = (b) => act(async () => b.click());
  const state = () => ({ add: !!el.querySelector('.evr-add'), panel: !!el.querySelector('.evr-dl-panel'), deadlines: !!button('Edit') });
  return { el, fold, button, click, state };
}

test('+N closes Add event and opens the Deadlines panel in Deadlines mode', async (t) => {
  const { fold, button, click, state } = await setup(t);
  await click(button('Add event'));
  assert.deepEqual(state(), { add: true, panel: false, deadlines: false });
  await click(fold());
  assert.deepEqual(state(), { add: false, panel: true, deadlines: true });
  assert.equal(fold().getAttribute('aria-expanded'), 'true');
});

test('Done after +N closes the panel and leaves Deadlines mode', async (t) => {
  const { fold, button, click, state } = await setup(t);
  await click(fold());
  await click(button('Done'));
  assert.deepEqual(state(), { add: false, panel: false, deadlines: false });
});

test('Add event after +N closes the panel; +N twice closes it again', async (t) => {
  const { fold, button, click, state } = await setup(t);
  await click(fold());
  await click(button('Add event'));
  assert.deepEqual(state(), { add: true, panel: false, deadlines: false });
  await click(fold());
  await click(fold());
  assert.equal(state().panel, false);
  assert.equal(state().add, false);
});
