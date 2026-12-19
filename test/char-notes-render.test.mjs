import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
const mod = { characters: [{ id: 'x', name: 'Example', icon: 'x.png', rarity: 5 }], label: n => n };
const page = (owned, data) => render('../../src/pages/CharacterNotes.jsx', { gameId: 'g', mod, owned, data });

test('tier labels, selected chips, note and reset action', async () => {
  const html = await page(['x'], { tiers: { x: 'S' }, notes: { x: { text: 'Keep', at: 123 } } });
  for (const c of ['widget', 'w-head', 'w-note', 'kv-row', 'chip', 'on']) assert.ok(classes(html).has(c));
  for (const label of ['S', 'A', 'B', 'C', 'Unranked']) assert.ok(html.includes('class="label">' + label + '<'));
  assert.match(html, /w-head.*w-note[^>]*>Drag characters between rows<\/span><button class="btn ghost small">Reset tiers/);
  assert.match(html, /Written .*Notes stay on this PC/);
  assert.match(html, /Empty/);
  assert.doesNotMatch(html, /primary|chip (up|down|strong)/);
  const blank = await page(['x']);
  assert.match(blank, /placeholder="Why this tier\?/);
  assert.doesNotMatch(blank, /Written/);
});

test('sample edits are clearly marked temporary', async () => {
  const html = await render('../../src/pages/CharacterNotes.jsx', { gameId: 'g', mod, owned: ['x'], sample: true });
  assert.match(html, /Demo changes are temporary/);
  assert.doesNotMatch(html, /Notes stay on this PC/);
});

test('empty roster has a single route back', async () => {
  const html = await page([]);
  assert.match(html, /class="empty".*No owned characters yet.*Mark characters as owned to rank them.*#\/game\/g\/characters\/roster.*Open roster/);
  assert.equal(html.match(/class="btn"/g).length, 1);
  assert.doesNotMatch(html, /kv-row/);
});
