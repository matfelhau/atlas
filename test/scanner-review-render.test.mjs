// Render test for Scanner › Review (#74): shared classes and the UI text from docs/specs/74.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/ScannerReview.jsx';
const cards = [
  { id: 'mualani|level', field: 'level', char: 'mualani', title: 'Mualani · Level', raw: '90', conf: 55, options: [{ value: 80, label: 'Use 80' }, { value: 98, label: 'Use 98' }] },
  { id: 'furina|cons', field: 'cons', char: 'furina', title: 'Furina · Constellation', raw: '2', conf: 40, options: [] },
];

test('each case is a widget with the title in its head; no primary button', async () => {
  const html = await render(page, { cards, resolve() {} }, 'Review');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'chip', 'btn', 'ghost', 'search', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/<section class="widget">/g) || []).length, 3, 'two cases plus the Conflicts section');
  assert.match(html, /<div class="w-head">Mualani · Level<\/div>/);
  assert.match(html, /<div class="w-head">Furina · Constellation<\/div>/);
  assert.equal(html.includes('primary'), false);
  assert.match(html, /The scanner was not sure about these values, so it kept your current ones\./);
});

test('card text: raw reading with confidence, alternatives as chip buttons, Other value input, Save and Skip', async () => {
  const html = await render(page, { cards: [cards[0]], resolve() {} }, 'Review');
  assert.match(html, /Read as “90” · 55% sure/);
  assert.match(html, /<button class="chip">Use 80<\/button><button class="chip">Use 98<\/button>/);
  assert.match(html, /<input class="search" placeholder="Other value"/);
  assert.match(html, /<button class="btn">Save<\/button>/);
  assert.match(html, /<button class="btn ghost">Skip<\/button>/);
  assert.equal(html.includes('+'), false);
});

test('no alternatives means no chip row; a missing crop says so; a crop shows as an image', async () => {
  const none = await render(page, { cards: [cards[1]], resolve() {} }, 'Review');
  assert.equal(none.includes('aria-label="Alternatives"'), false);
  assert.match(none, /Image not kept after restart\./);
  const withCrop = await render(page, { cards: [cards[1]], crops: { 'furina|cons': 'data:image/png;base64,AA' }, resolve() {} }, 'Review');
  assert.match(withCrop, /<img class="review-crop" src="data:image\/png;base64,AA"/);
  assert.equal(withCrop.includes('Image not kept'), false);
});

test('empty: one line in an empty state, no button', async () => {
  const html = await render(page, { cards: [], resolve() {} }, 'Review');
  assert.match(html, /<div class="empty"><span>Nothing to check\. The scanner is sure about everything it has read\.<\/span><\/div>/);
  assert.match(html, /Review misreads/);
  assert.equal(html.includes('<button'), false);
});
