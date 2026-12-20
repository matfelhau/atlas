// Render-test for Bag (#99): shared classes and the texts from docs/specs/99.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Bag.jsx';
const base = { last: null, scannerOn: true, set() {} };
const row = (over = {}) => ({ id: '1', name: 'Guide to Freedom', have: 12, need: 27, short: 15, state: 'short', level: 'high', at: Date.UTC(2026, 11, 18, 12), held: null, ...over });
const rows = [
  row(),
  row({ id: '2', name: 'Philosophies of Light', have: 46, need: 18, short: 0, state: 'enough', level: 'medium' }),
  row({ id: '3', name: 'Famed Handguard', have: null, need: 19, short: 0, state: 'not-read', level: null, at: null }),
  row({ id: '4', name: 'Whopperflower Nectar', have: 9, need: 0, short: 0, state: 'not-needed', level: 'typed' }),
  row({ id: '5', name: 'Energy Nectar', have: 3, need: 10, short: 7, state: 'short', level: 'unrated', held: { value: 21, conf: 50, at: 1 } }),
];

test('uses the shared classes only: kpis, widget, w-head, w-note, chips, small buttons, no primary button', async () => {
  const html = await render(page, { ...base, rows }, 'BagView');
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'chip', 'btn', 'small', 'ghost', 'roster']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  assert.equal([...c].some((k) => k.startsWith('bag-')), false, 'no one-off classes');
  assert.match(html, /<div class="w-head">Bag<span class="w-note">Have and need for your upgrade plan<\/span><\/div>/);
  for (const h of ['Material', 'Have', 'Need', 'Status', 'Read']) assert.match(html, new RegExp(`<th[^>]*>${h}</th>`));
});

test('three stats: items read, short for your plan, to check', async () => {
  const html = await render(page, { ...base, rows }, 'BagView');
  assert.match(html, /<div class="big">4<\/div><div class="label">Items read<\/div>/);
  assert.match(html, /<div class="big">2<\/div><div class="label">Short for your plan<\/div>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">To check<\/div>/);
});

test('status chips: Short n is strong, Enough up, the rest plain; Read chips and the date', async () => {
  const html = await render(page, { ...base, rows }, 'BagView');
  assert.match(html, /<span class="chip strong">Short 15<\/span>/);
  assert.match(html, /<span class="chip up">Enough<\/span>/);
  assert.match(html, /<span class="chip">Not read<\/span>/);
  assert.match(html, /<span class="chip">Not needed<\/span>/);
  assert.match(html, /<span class="chip up">High<\/span> <span class="muted">18 Dec<\/span>/);
  assert.match(html, /<span class="chip">Medium<\/span>/);
  assert.match(html, /<span class="chip">Typed<\/span>/);
  assert.match(html, /<span class="chip">Not rated<\/span>/);
});

test('a needed material with no count shows Unknown', async () => {
  const html = await render(page, { ...base, rows }, 'BagView');
  assert.match(html, /<td>Famed Handguard<\/td><td class="num"><span class="muted">Unknown<\/span><\/td><td class="num">19<\/td>/);
});

test('a held row has the Check chip, the held line, Use and Dismiss', async () => {
  const html = await render(page, { ...base, rows }, 'BagView');
  assert.match(html, /<span class="chip down">Check<\/span>/);
  assert.match(html, /Read as 21\. Low confidence\./);
  assert.match(html, /<button class="btn small">Use 21<\/button>/);
  assert.match(html, /<button class="btn ghost small">Dismiss<\/button>/);
  assert.equal((html.match(/Dismiss/g) || []).length, 1, 'only the held row has them');
  assert.equal((html.match(/<button class="btn ghost small">Edit<\/button>/g) || []).length, 5);
});

test('the side box, the note and the last read line', async () => {
  const html = await render(page, { ...base, rows, last: { at: Date.UTC(2026, 11, 18, 12, 5), name: 'Guide to Freedom' } }, 'BagView');
  assert.match(html, /<div class="w-head">How it reads<\/div>/);
  assert.match(html, /Atlas never clicks for you\./);
  assert.match(html, /Tiers are counted separately\. Crafting is not counted\./);
  assert.match(html, /Last read 18 Dec \d\d:\d\d · Guide to Freedom/);
  assert.match(await render(page, { ...base, rows }, 'BagView'), /Last read: Unknown/);
});

test('empty state is .empty with a muted hint and no button, the hint depends on the scanner', async () => {
  const on = await render(page, { ...base, rows: [] }, 'BagView');
  assert.match(on, /<div class="empty"><span>No bag counts yet<\/span><span class="muted">Open the inventory in the game with the scanner on and select a material\.<\/span><\/div>/);
  assert.equal(classes(on).has('btn'), false);
  assert.equal(classes(on).has('kpis'), false);
  const off = await render(page, { ...base, rows: [], scannerOn: false }, 'BagView');
  assert.match(off, /Turn on the scanner in Settings to read bag counts\./);
});

test('Bag shows surplus directly after the table only for plans with conversions', async () => {
  const { surplusFor } = await import('../src/surplus.js');
  const { PLAN } = await import('../src/games/genshin-plan.js');
  const details = { materials: { 1: { name: 'Teachings of Freedom' }, 2: { name: 'Guide to Freedom' } } };
  const bag = { items: { 1: { count: 86, at: 1 } } };
  const args = [bag, { 1: 26 }, [], details, 100];
  assert.equal(surplusFor({}, ...args), null);
  const surplus = surplusFor(PLAN, ...args);
  const before = await render(page, { ...base, rows }, 'BagView');
  const after = await render(page, { ...base, rows, surplus }, 'BagView');
  assert.doesNotMatch(before, /Surplus/);
  assert.match(after, /Crafting is not counted\.[\s\S]*Surplus[\s\S]*Can make 20 Guide to Freedom[\s\S]*How it reads/);
  assert.equal(after.split('</table>')[0], before.split('</table>')[0]);
  const unknown = surplusFor(PLAN, bag, {}, [{ char: 'x', kind: 'talent', slot: 0, from: 1, to: 2 }], details, 100);
  assert.deepEqual(unknown, { rows: [], unknown: true });
});
