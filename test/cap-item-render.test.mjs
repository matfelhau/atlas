import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { PLAN } from '../src/games/genshin-plan.js';
import demo from '../electron/demo.cjs';
import details from '../src/data/genshin-details.json' with { type: 'json' };

const props = { config: { id: '42', label: 'Token', short: 'token' }, kinds: PLAN.kinds, unit: 'energy',
  find: id => ({ name: id }), waiting: { talents: null, read: 0 }, bag: null,
  kpis: { have: null, planned: 1, unknown: 0, toFind: null },
  rows: [{ id: 'a', char: 'A', slot: 1, from: 6, to: 9, state: 'none', before: null }] };
const view = extra => render('../../src/pages/Crowns.jsx', { ...props, ...extra }, 'CapItemView');

test('unrecorded count shows dashes, one add button and no allocation', async () => {
  const html = await view({});
  for (const name of ['widget','w-head','w-note','statbar','kpis','kv-row','roster','roster-wrap','flat']) assert.ok(classes(html).has(name), name);
  assert.equal((html.match(/class="big muted"><span class="muted" role="img" aria-label="Unknown">—/g) || []).length, 3);
  assert.match(html, /Not recorded/);
  assert.match(html, /class="btn small">Add count/);
  assert.equal(html.match(/<button/g).length, 1);
  assert.doesNotMatch(html, /class="chip|NaN|undefined|btn primary|class="empty"|>Unknown</);
});

test('measured zero can be edited without a queue', async () => {
  const html = await view({ rows: [], bag: { count: 0, at: 1000 }, kpis: { have: 0, planned: 0, toFind: 0, unknown: 0 } });
  assert.equal(html.match(/class="big">0</g).length, 3);
  assert.match(html, /Last seen/);
  assert.match(html, /class="btn ghost small">Edit/);
  assert.match(html, /<p class="muted">No planned talent needs a token/);
  assert.doesNotMatch(html, /<table/);
});

test('Upgrades gates the widget on details and configuration and shows the sample without editing', async () => {
  const mod = { plan: PLAN, characters: [], find: id => ({ name: id }) };
  const show = extra => render('../../src/pages/Plan.jsx', { gameId: 'genshin', mod, details, plan: demo.PLAN, bag: demo.bag(), ...extra }, 'Upgrades');
  assert.doesNotMatch(await show({ details: null }), /Crown of Insight/);
  assert.doesNotMatch(await show({ mod: { ...mod, plan: { ...PLAN, capItem: null } } }), /Crown of Insight/);
  const html = await show({});
  assert.match(html, /Upgrade order.*Crown of Insight/s);
  assert.equal(html.match(/class="chip up">Covered/g)?.length, 2);
  assert.match(html, /class="chip strong">Needs 1 more/);
  assert.match(html, /Ready now/);
  assert.match(html, /\d+ resin first/);
  assert.match(html, /class="btn ghost small" disabled="">Edit/);
  assert.match(html, /Turn off demo mode to add your own/);
  assert.doesNotMatch(html, /chip down|NaN|undefined/);
});

test('manual counts use the configured game and material; invalid and sample edits never save', async t => {
  const { Window } = await import('happy-dom');
  const win = new Window();
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createElement, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: CapItem } = await import('../src/pages/Crowns.jsx');
  const el = document.createElement('div');
  const root = createRoot(el);
  t.after(async () => {
    await act(async () => root.unmount());
    await win.happyDOM.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
  const saved = [];
  const mod = { plan: PLAN, characters: [], find: id => ({ name: id }) };
  const show = plan => act(async () => root.render(createElement(CapItem, {
    gameId: 'genshin', plan, details, mod, setBag: (...args) => saved.push(args),
  })));
  const open = () => act(async () => el.querySelector('button').click());
  const submit = async value => {
    await act(async () => {
      const field = el.querySelector('[aria-label="Count"]');
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(field, value);
      field.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    await act(async () => el.querySelector('form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true })));
  };
  await show(demo.PLAN);
  await open();
  assert.equal(el.querySelector('form'), null);
  await show([]);
  await open();
  for (const bad of ['', '1.5', '-1', '100000']) {
    await submit(bad);
    assert.equal(el.querySelector('[role=alert]').textContent, 'Type a whole number from 0 to 99999.');
  }
  assert.deepEqual(saved, []);
  await submit('0');
  await open();
  await submit('99999');
  assert.deepEqual(saved, [['genshin', '104319', 0], ['genshin', '104319', 99999]]);
});
