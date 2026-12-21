import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { dayKey } from '../src/time.js';
import { defaultLayout, resize, setHidden } from '../src/layout.js';

const page = '../../src/pages/Home.jsx';
const game = { id: 'genshin', name: 'Genshin Impact' };
const state = { games: [game], sessions: [], settings: {} };
const pins = { pinned: [{ game: game.id, id: 'furina' }], recents: [{ href: '#/records', at: 1 }] };
const visit = { last: 1000, current: 100000 };
const onHide = () => {};

test('SlimWidget has a single named Hide button in the heading unless editing', async () => {
  const slim = props => render('../../src/SlimWidget.jsx', { title: 'Pinned characters', hint: 'Hint', ...props });
  const html = await slim({ onHide });
  assert.match(html, /class="widget slim"/);
  assert.match(html, /<div class="w-head">Pinned characters<button [^>]*class="btn ghost small"[^>]*>Hide<\/button><\/div>/);
  assert.match(html, /aria-label="Hide Pinned characters"/);
  assert.match(html, /title="Bring it back with Edit layout\."/);
  assert.match(html, /<div class="muted small">Hint<\/div>/);
  assert.doesNotMatch(await slim({}), /button/);
});

test('empty and unread widgets give one hint and only Hide, without a number or a dash', async () => {
  for (const [name, extra, hint] of [
    ['PinnedWidget', {}, 'None yet. Open a character and press Pin.'],
    ['RecentsWidget', {}, 'Nothing viewed yet. Characters and pages you open show up here.'],
    ['SinceWidget', {}, 'Not recorded. Fills in from your next visit.'],
    ['SinceWidget', { visit }, 'Nothing new since you last opened Atlas.'],
  ]) {
    const props = { state: { ...state, ...extra }, clearRecents() {} };
    const html = await render(page, { ...props, onHide }, name);
    assert.ok(html.includes(`<div class="muted small">${hint}</div>`));
    assert.equal(html.match(/<button/g)?.length, 1);
    assert.match(html, /widget slim.*>Hide<\/button>/);
    assert.doesNotMatch(html, /Clear|pin-cards|events|class="empty"|chip|primary|Unknown/);
    assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /[0-9—-]/);
    assert.doesNotMatch(await render(page, props, name), /button/);
  }
});

test('filled widgets keep their own controls and content', async () => {
  const filled = { ...state, pins, visit, sessions: [{ game: game.id, start: 2000, end: 90000 }] };
  for (const [name, pattern] of [['PinnedWidget', /pin-cards.*Furina/], ['RecentsWidget', />Clear<.*pin-row.*Records/], ['SinceWidget', /events.*1 session in Genshin/]]) {
    const html = await render(page, { state: filled, onHide, clearRecents() {} }, name);
    assert.match(html, pattern);
    assert.doesNotMatch(html, /widget slim|>Hide</);
  }
});

test('Home keeps a filled hidden pin out of Today and never shows slim widgets on Week or Busy day', async () => {
  const today = setHidden(defaultLayout('today'), 'pins', true);
  const html = await render(page, { state: { ...state, pins, settings: { homeLayout: { today } } } });
  assert.doesNotMatch(html, /Pinned characters|pin-cards/);
  assert.doesNotMatch(await render(page, { state, route: ['home','week'] }), /widget slim/);
  const checklist = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'task', label: 'Daily task' }] };
  const busy = await render(page, { state: { ...state, games: [{ ...game, checklist }], settings: { busyDay: dayKey(Date.now()) } } });
  assert.match(busy, /widget busy-day/);
  assert.doesNotMatch(busy, /widget slim/);
});

async function mountHome(t) {
  const { Window } = await import('happy-dom');
  const win = new Window();
  globalThis.window = win;
  globalThis.document = win.document;
  const previousObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver');
  globalThis.ResizeObserver = win.ResizeObserver;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createElement, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: Home } = await import('../src/pages/Home.jsx');
  const root = createRoot(document.body.appendChild(document.createElement('main')));
  t.after(async () => {
    await act(async () => root.unmount());
    await win.happyDOM.close();
    if (previousObserver) Object.defineProperty(globalThis, 'ResizeObserver', previousObserver);
    else delete globalThis.ResizeObserver;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
  const saved = { today: resize(defaultLayout('today'), 'pins', 'L'), week: defaultLayout('week').reverse() };
  const calls = [];
  win.atlas = { setSetting: (key, value) => calls.push([key, value]) };
  const show = (homeLayout, pins) => act(async () => root.render(createElement(Home, { state: { ...state, settings: { homeLayout }, pins } })));
  const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text);
  const press = el => act(async () => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true })));
  const card = '.home-col.main [data-id="pins"]';
  return { calls, show, saved, button, press, card, root };
}

for (const delayed of [false, true]) {
  test(`App keeps Today hidden through a Week remount with ${delayed ? 'delayed' : 'confirmed'} settings`, async t => {
    const { calls, saved, button, press, root } = await mountHome(t);
    globalThis.location = { hash: '#/' };
    t.after(() => { delete globalThis.location; });
    const { act, createElement } = await import('react');
    const { default: App } = await import('../src/App.jsx');
    const profile = homeLayout => ({ ...state, games: [], settings: { homeLayout }, app: { version: '0.1.0' } });
    let push;
    window.atlas.state = async () => profile(saved);
    window.atlas.onState = fn => { push = fn; return () => {}; };
    window.atlas.setPins = () => {};
    const navigate = hash => act(async () => {
      location.hash = hash;
      window.dispatchEvent(new window.Event('hashchange'));
    });
    await act(async () => root.render(createElement(App)));
    const today = document.querySelector('.home-tabs');
    assert.ok(today);
    await press(document.querySelector('[aria-label="Hide Pinned characters"]'));
    const hidden = { ...saved, today: setHidden(saved.today, 'pins', true) };
    assert.deepEqual(calls, [['homeLayout', hidden]]);
    if (!delayed) await act(async () => push(profile(hidden)));
    await navigate('#/home/week');
    assert.equal(today.isConnected, false, 'the keyed route remounted Home');
    await press(button('Edit layout'));
    await press(document.querySelector('[aria-label="Hide Game shelf"]'));
    await press(button('Done'));
    const both = { ...hidden, week: setHidden(saved.week, 'shelf', true) };
    assert.deepEqual(calls[1], ['homeLayout', both]);
    if (delayed) await act(async () => push(profile(hidden)));
    await navigate('#/');
    assert.equal(document.querySelector('[data-id="pins"]'), null);
    await act(async () => push(profile(both)));
    await navigate('#/home/week');
    await press(button('Edit layout'));
    assert.ok(button('+ Game shelf'));
    await navigate('#/');
    await press(document.querySelector('[aria-label="Hide Recently viewed"]'));
    assert.equal(document.querySelector('[data-id="recents"]'), null);
    await act(async () => root.render(createElement(App, { key: 'another-profile' })));
    assert.ok(document.querySelector('[data-id="recents"]'), 'pending writes stay with the original App');
  });
}

test('two quick hides compose before IPC and a delayed push never rolls back Edit layout', async t => {
  const { calls, show, saved, button, press, card } = await mountHome(t);
  await show(saved);
  await press(document.querySelector('[aria-label="Hide Pinned characters"]'));
  await press(document.querySelector('[aria-label="Hide Recently viewed"]'));
  const first = { ...saved, today: setHidden(saved.today, 'pins', true) };
  const both = { ...saved, today: setHidden(first.today, 'recents', true) };
  assert.deepEqual(calls, [['homeLayout', first], ['homeLayout', both]]);
  assert.equal(document.querySelector('[data-id="pins"], [data-id="recents"]'), null);
  await show(structuredClone(first), pins);
  assert.equal(document.querySelector('[data-id="pins"], [data-id="recents"]'), null);
  await press(button('Edit layout'));
  assert.ok(button('+ Pinned characters') && button('+ Recently viewed'));
  await press(button('+ Pinned characters'));
  await press(button('Done'));
  const edited = { ...saved, today: setHidden(saved.today, 'recents', true) };
  assert.deepEqual(calls[2], ['homeLayout', edited]);
  await show(structuredClone(both), pins);
  assert.ok(document.querySelector(card + ' .pin-cards'));
  assert.equal(document.querySelector('[data-id="recents"]'), null);
  await show(structuredClone(edited), pins);
  await show(saved, pins);
  assert.ok(document.querySelector('[data-id="recents"] .pin-row'), 'new settings after acknowledgement are respected');
});

test('same-render hides compose and a newer Week layout survives the next Today write', async t => {
  const { calls, show, saved } = await mountHome(t);
  const { act } = await import('react');
  await show(saved);
  await act(async () => {
    for (const title of ['Pinned characters', 'Recently viewed']) {
      document.querySelector(`[aria-label="Hide ${title}"]`).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    }
  });
  const both = setHidden(setHidden(saved.today, 'pins', true), 'recents', true);
  assert.deepEqual(calls[1], ['homeLayout', { ...saved, today: both }]);
  const week = setHidden(saved.week, 'week', true);
  await show({ ...calls[0][1], week });
  await act(async () => document.querySelector('[aria-label="Hide Since last time"]').click());
  assert.deepEqual(calls[2], ['homeLayout', { today: setHidden(both, 'since', true), week }]);
});

test('Done after a quick hide keeps a new column and the other tab before any push arrives', async t => {
  const { calls, show, saved, button, press } = await mountHome(t);
  await show(saved);
  await press(document.querySelector('[aria-label="Hide Recently viewed"]'));
  await press(button('Edit layout'));
  assert.ok(button('+ Recently viewed'));
  await press(document.querySelector('[aria-label="Pinned characters layout"] button[aria-pressed="false"]'));
  await press(button('Done'));
  const expected = { ...saved, today: setHidden(resize(saved.today, 'pins', 'S'), 'recents', true) };
  assert.deepEqual(calls[1], ['homeLayout', expected]);
  await show(calls[0][1]);
  assert.ok(document.querySelector('.home-col.side [data-id="pins"]'));
  await press(document.querySelector('[aria-label="Hide Since last time"]'));
  assert.deepEqual(calls[2], ['homeLayout', { ...saved, today: setHidden(expected.today, 'since', true) }]);
});

test('Home saves Hide immediately, keeps the column and restores only on Edit layout and Done', async t => {
  const { calls, show, saved, button, press, card } = await mountHome(t);
  await show(saved);
  assert.ok(document.querySelector(card + ' .widget.slim'));
  await show(saved, pins);
  assert.ok(document.querySelector(card + ' .pin-cards'));
  await show(saved);
  await press(document.querySelector('[aria-label="Hide Pinned characters"]'));
  const hidden = { ...saved, today: setHidden(saved.today, 'pins', true) };
  assert.deepEqual(calls, [['homeLayout', hidden]]);
  await show(JSON.parse(JSON.stringify(hidden)), pins);
  assert.equal(document.querySelector(card), null);
  await press(button('Edit layout'));
  assert.ok(button('+ Pinned characters'));
  assert.equal(document.querySelector('.widget.slim button'), null);
  await press(button('+ Pinned characters'));
  await press(button('Done'));
  assert.deepEqual(calls[1], ['homeLayout', saved]);
  await show(calls[1][1], pins);
  assert.ok(document.querySelector(card + ' .pin-cards'));
  await show(saved);
  for (const [id, title] of [['recents', 'Recently viewed'], ['since', 'Since last time']]) {
    await press(document.querySelector(`[aria-label="Hide ${title}"]`));
    const hidden = { ...saved, today: setHidden(saved.today, id, true) };
    assert.deepEqual(calls.at(-1), ['homeLayout', hidden]);
    await show(hidden);
    assert.equal(document.querySelector(`[data-id="${id}"]`), null);
    await press(button('Edit layout'));
    await press(button('+ ' + title));
    assert.equal(document.querySelector('.widget.slim button'), null);
    await press(button('Done'));
    assert.deepEqual(calls.at(-1), ['homeLayout', saved]);
    await show(saved);
    assert.ok(document.querySelector(`[data-id="${id}"] .widget.slim`));
  }
});
