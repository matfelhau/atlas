import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classes, render } from './helpers/render.mjs';

const mod = { gear: {
  companion: { one: 'Buddy', many: 'Buddies', title: 'My buddies', levelMax: 60, group: 'team' },
  rarity: { 5: 'Gold', 4: 'Silver' },
} };
const details = { companions: { 1: { name: 'Ant', rarity: 5 }, 2: { name: 'Bee', rarity: 4 } } };
const view = companions => render('../../src/pages/GearCompanions.jsx',
  { game: { id: 'sample' }, mod, details, companions }, 'Companions');

test('companions show counts and put the active switch first, using game terms', async () => {
  const html = await view([
    { id: 'a', companion: 1, level: 60, squad: false },
    { id: 'b', companion: 2, level: 30, squad: true },
  ]);
  const names = classes(html);
  for (const name of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'roster-wrap', 'roster', 'roster-name', 'num'])
    assert.ok(names.has(name), name);
  assert.match(html, /big">2<.*label">Buddies known<.*big">1<.*label">In team</);
  assert.match(html, /My buddies.*w-note">In team first<\/span><button class="btn ghost small"[^>]*disabled[^>]*>Add Buddy/);
  assert.match(html, /class="muted">All available Buddies have been added\./);
  assert.doesNotMatch(await view([]), /have been added/);
  const [first, second] = html.match(/<tr>.*?<\/tr>/g).slice(1);
  assert.match(first, />Bee<.*>Silver<.*>30<.*class="toggle on"/);
  assert.match(second, />Ant<.*>Gold<.*>60<.*class="toggle"/);
  for (const [row, name, checked] of [[first, 'Bee', true], [second, 'Ant', false]]) {
    assert.ok(row.includes(`aria-label="${name} in team"`));
    assert.ok(row.includes(`aria-checked="${checked}"`));
    assert.match(row, /class="btn small">Edit<.*class="btn small">Remove</);
  }
  assert.doesNotMatch(html, /chip down|primary/);
});

test('unknown companion, rarity and level stay explicit', async () => {
  const html = await view([{ id: 'x', companion: 99, level: null, squad: false }]);
  assert.match(html, />Unknown Buddy<.*<td>Unknown<\/td><td class="num">Unknown</);
});

test('empty collection has a hint and keeps Add in the header', async () => {
  const html = await view([]);
  assert.match(html, /<button class="btn ghost small">Add Buddy<\/button>.*class="empty">No Buddies known yet.*class="muted">Add one by hand\./);
  assert.doesNotMatch(html, /<table|class="empty">.*<button/);
});
