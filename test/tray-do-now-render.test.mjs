// Render test for the tray Do now section (spec 164): shared classes and texts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/TrayPanel.jsx';
const games = [{ id: 'g', icon: 'g.png' }, { id: 'h', icon: 'h.png' }];
const rows = [
  { key: 'a', game: 'g', kind: 'weekly', title: 'Echo of War', reason: 'Weekly resets Mon 04:00' },
  { key: 'b', game: 'h', kind: 'daily', title: '3 dailies left in HSR', reason: 'Resets 04:00' },
];
const run = (data) => render(page, { data, games, onOpen: () => {} }, 'TrayDoNow');
const data = (o = {}) => ({ rows, more: 0, calm: false, hidden: false, busy: false, ...o });

test('section uses .tray-sec, .label "Do now" and one .kv-row per row with title and reason', async () => {
  const html = await run(data());
  const c = classes(html);
  for (const k of ['tray-sec', 'label', 'kv-row', 'muted']) assert.ok(c.has(k), k);
  assert.match(html, /<div class="label">Do now<\/div>/);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 2);
  assert.match(html, /Echo of War/);
  assert.match(html, /<span class="muted">Weekly resets Mon 04:00<\/span>/);
  assert.match(html, /<img src="g.png" alt=""/);
});

test('no btn, chip or plus, and no per game status text', async () => {
  const html = await run(data());
  const c = classes(html);
  assert.equal(c.has('btn'), false);
  assert.equal(c.has('chip'), false);
  assert.equal(c.has('primary'), false);
  assert.equal(html.includes('+'), false);
  assert.equal(/done|Genshin|Zenless/i.test(html), false);
  assert.equal(/ in \d+ ?min|\d+ ?h left/.test(html), false);
});

test('.text-btn only when more is above 0', async () => {
  assert.equal(classes(await run(data())).has('text-btn'), false);
  const html = await run(data({ more: 3 }));
  assert.match(html, /<button class="text-btn">3 more in Atlas<\/button>/);
});

test('calm line in both modes and the Busy day label', async () => {
  const calm = await run(data({ rows: [], calm: true }));
  assert.match(calm, /<div class="muted small">Nothing urgent\.<\/div>/);
  assert.match(calm, />Do now</);
  const busy = await run(data({ rows: [], calm: true, busy: true }));
  assert.match(busy, /Nothing you would lose today\./);
  assert.match(busy, /<div class="label">Busy day<\/div>/);
});

test('nothing is rendered when hidden', async () => {
  assert.equal(await run(data({ hidden: true })), '');
});

// Regression: "#/" is read as "no route" at startup, so a start page (Genshin) would win over Home Today.
test('"N more in Atlas" opens an explicit Home Today route that survives a start page', async () => {
  await import('./helpers/render.mjs'); // registers the jsx hooks
  const { TrayDoNow } = await import('../src/TrayPanel.jsx');
  const { parseRoute, homeView } = await import('../src/nav.js');
  let opened = null;
  const tree = TrayDoNow({ data: data({ more: 3 }), games, onOpen: (h) => { opened = h; } });
  const find = (n) => (!n || typeof n !== 'object') ? null : (n.type === 'button' && n.props.className === 'text-btn') ? n : [].concat(n.props?.children ?? []).map(find).find(Boolean);
  find(tree).props.onClick();
  assert.notEqual(opened, '#/');
  assert.ok(parseRoute(opened).length > 0, 'App start-page logic only skips the redirect for a non-empty route');
  assert.deepEqual(homeView(parseRoute(opened)), { home: true, tab: 'today' });
});
