// #542: synthetic DOM only. The actual keyboard traversal stays in GitHub smoke QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';
import games from '../electron/games/index.cjs';
import { todayList } from '../src/home.js';
import { profile, sunday } from '../scripts/qa/today-focus.mjs';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window();
globalThis.window = win;
globalThis.document = win.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { TodayListView } = await import('../src/TodayList.jsx');

async function setup(t) {
  document.body.innerHTML = '<div class="titlebar"><button>Search</button></div><main class="main"></main>';
  const main = document.querySelector('main');
  const root = createRoot(main);
  t.after(() => act(async () => root.unmount()));
  const data = todayList({ ...profile, games }, {}, sunday);
  await act(async () => root.render(createElement(TodayListView, { data, on: {} })));
  const universe = [...main.querySelectorAll('.check-item')].find(el => el.textContent === 'Simulated Universe');
  const done = [...main.querySelectorAll('.do-now-row')].find(el => el.textContent.includes('Weekly bosses')).querySelector('button');
  const input = universe.querySelector('input');
  for (const el of [input, done]) {
    const matches = el.matches.bind(el);
    el.matches = selector => selector === ':focus-visible' || matches(selector);
  }
  document.querySelector('.titlebar').getBoundingClientRect = () => ({ bottom: 40 });
  main.getBoundingClientRect = () => ({ top: 0, bottom: 592 });
  universe.getBoundingClientRect = () => ({ top: 240, bottom: 275 });
  done.getBoundingClientRect = () => ({ top: 26, bottom: 51 });
  return { main, universe, input, done };
}

const frame = () => new Promise(resolve => win.requestAnimationFrame(resolve));

test('Today resize reveals Simulated Universe including the checkbox label without moving focus', async t => {
  const { main, universe, input } = await setup(t);
  input.focus();
  await frame();
  assert.equal(main.scrollTop, 0);
  input.getBoundingClientRect = () => ({ top: 705, bottom: 720 });
  universe.getBoundingClientRect = () => ({ top: 695, bottom: 730 });
  win.dispatchEvent(new win.Event('resize'));
  await frame();
  assert.equal(document.activeElement, input);
  assert.equal(main.scrollTop, 142);
});

test('Today backwards focus clears the title bar and leaves room for the Done outline', async t => {
  const { main, done } = await setup(t);
  main.scrollTop = 100;
  done.focus();
  await frame();
  assert.equal(document.activeElement, done);
  assert.equal(main.scrollTop, 82);
});

test('pointer focus without a keyboard ring does not move the scroll area', async t => {
  const { main, done } = await setup(t);
  main.scrollTop = 100;
  done.matches = () => false;
  done.focus();
  await frame();
  assert.equal(main.scrollTop, 100);
});

test('Today does not scroll or reclaim focus when focus moves outside before layout settles', async t => {
  const { main, done } = await setup(t);
  main.scrollTop = 100;
  done.focus();
  win.dispatchEvent(new win.Event('resize'));
  const other = document.querySelector('.titlebar button');
  other.focus();
  await frame();
  assert.equal(document.activeElement, other);
  assert.equal(main.scrollTop, 100);
});
