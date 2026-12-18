import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
const page = (rows, unknown = false) => render('../../src/pages/SurplusView.jsx', { rows, unknown }, 'SurplusView');
const base = { id: '1', name: 'Teachings of Freedom', toName: 'Guide to Freedom', have: 86, left: 60,
  need: 26, ratio: 3, crafts: 20, state: 'needed', toShort: 5 };

test('surplus is read-only, with three states and no suggestion for uncertain counts', async () => {
  const html = await page([base, { ...base, id: '2', state: 'optional' }, { ...base, id: '3', state: 'rescan', reason: 'held' }]);
  for (const c of ['widget','w-head','w-note','roster','roster-wrap','flat','chip']) assert.ok(classes(html).has(c), c);
  for (const text of ['60 of 86','Can make 20 Guide to Freedom','3 Teachings of Freedom make 1 Guide to Freedom',
    'chip strong">Needed','Plan is short 5','chip">Optional','chip down">Scan again','Count is unsure.',
    'Atlas never crafts for you. Read the material again after crafting.']) assert.ok(html.includes(text), text);
  assert.equal(html.match(/Can make/g).length, 2);
  assert.doesNotMatch(html, /button|input|primary|\+/);
});

test('empty and unknown are distinct, unknown hides even supplied rows', async () => {
  const empty = await page([]);
  const unknown = await page([base], true);
  assert.match(empty, /class="empty".*No surplus.*Nothing in your bag is above what your plan needs/);
  assert.match(unknown, /class="empty".*Surplus unknown.*A step in your upgrade plan has unknown costs/);
  assert.doesNotMatch(unknown + empty, /<table|Can make|button/);
});
