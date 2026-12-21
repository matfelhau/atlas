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
  const show = extra => render('../../src/pages/Plan.jsx', { gameId: 'genshin', mod, details, plan: demo.PLAN, bag: demo.bag(), bagDemo: true, ...extra }, 'Upgrades');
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
  let accept = false;
  const mod = { plan: PLAN, characters: [], find: id => ({ name: id }) };
  const show = plan => act(async () => root.render(createElement(CapItem, {
    gameId: 'genshin', plan, details, mod, setBag: async (...args) => {
      if (!accept) return false;
      saved.push(args);
      return true;
    },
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
  await submit('2');
  assert.equal(el.querySelector('input')?.value, '2');
  assert.match(el.querySelector('[role=alert]').textContent, /Could not save/);
  accept = true;
  await submit('0');
  await open();
  await submit('99999');
  assert.deepEqual(saved, [['genshin', '104319', 0], ['genshin', '104319', 99999]]);
});

const mine = { ...demo.PLAN[5], id: 'personal' };
const char = details.characters[mine.char];
const personal = extra => render('../../src/pages/Plan.jsx', {
  gameId: 'genshin', details, plan: [mine],
  mod: { plan: PLAN, characters: [{ id: mine.char }], find: id => ({ name: id }) }, ...extra,
}, 'Upgrades');
const scanned = build => ({ chars: { [char.enka]: build } });

test('personal plan with demo protection cannot write to an empty bag or use sample counts and builds', async () => {
  for (const bag of [undefined, demo.bag()]) {
    const html = await personal({ bag, bagDemo: true, builds: { ...scanned({ talents: [9, 9, 9] }), demo: true } });
    assert.match(html, /disabled="">Add count/);
    assert.match(html, /Turn off demo mode/);
    assert.doesNotMatch(html, /Covered|Needs 1 more|9 \/ 9 \/ 9|Last seen/);
    assert.match(html, /No scanned builds/);
  }
});

test('personal data keeps real coverage and partial talents, sample steps never spend real counts', async () => {
  const bag = { items: { 104319: { count: 1, at: 100 } } };
  const html = await personal({ bag, bagDemo: false, plan: [demo.PLAN[5], mine], builds: scanned({ talents: [9, null, 6] }) });
  assert.match(html, /9 \/ <span class="muted" role="img" aria-label="Unknown">—<\/span> \/ 6/);
  assert.match(html, /class="btn ghost small">Edit/);
  assert.match(html, /Covered/);
  assert.doesNotMatch(html, /Needs 1 more/);
  const sample = await personal({ plan: demo.PLAN, bag, bagDemo: false, builds: scanned({ talents: [9, 9, 9] }) });
  assert.doesNotMatch(sample, /Covered|Last seen|9 \/ 9 \/ 9/);
});

for (const invalid of [null, { ...mine, id: 123 }]) {
  test(`mixed plan ignores ${invalid ? 'numeric IDs' : 'null entries'} before allocating personal counts`, async () => {
    const bag = { items: { 104319: { count: 1, at: 100 } } };
    const second = { ...demo.PLAN[6], id: 'second' };
    const plan = [demo.PLAN[7], invalid, mine, { id: 'broken' }, second];
    const html = await personal({ plan, bag });
    const rows = html.match(/<tbody>(.*?)<\/tbody>/s)[1].match(/<tr>.*?<\/tr>/gs);
    assert.equal(rows.length, 2);
    assert.match(rows[0], /raiden-shogun.*Covered/);
    assert.match(rows[1], /furina.*Needs 1 more/);
  });
}

test('invalid entries alone cannot turn a sample into a personal plan', async () => {
  const html = await personal({ plan: [null, { ...mine, id: 123 }, demo.PLAN[5]], bagDemo: true, bag: demo.bag() });
  assert.match(html, /class="chip up">Covered/);
  assert.match(html, /disabled="">Edit/);
});
