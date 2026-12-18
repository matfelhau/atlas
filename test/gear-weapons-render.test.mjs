import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
const page = '../../src/pages/GearWeapons.jsx';
test('collection marks unused five stars, links builds and limits actions', async () => {
  const html = await render(page, { game: { id: 'genshin' }, details: { weapons: { 1: { rarity: 5, name: 'Sword' } } },
    weapons: [{ id: 'w', weapon: 1, level: 90, refinement: 1 }], builds: { a: { weapon: { id: 2 } } } }, 'Weapons');
  for (const c of ['kpis','big','label','widget','w-head','w-note','seg','roster-wrap','roster']) assert.ok(classes(html).has(c), c);
  assert.match(html, /chip strong">Unused/);
  assert.match(html, /w-note">Sorted by rarity<\/span><button class="btn ghost small"/);
  assert.match(html, /characters\/a/);
  assert.equal(html.match(/>Unknown</g).length, 3);
  assert.equal(html.match(/>Edit</g).length, 1);
  assert.doesNotMatch(html, /chip down|primary/);
});
test('empty collection provides a hint', async () => {
  const html = await render(page, {}, 'Weapons');
  assert.ok(classes(html).has('empty'));
  assert.match(html, /No weapons known yet.*or add one by hand/);
});
