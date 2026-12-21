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
  for (const label of ['Weapons known', 'Unused 5-star', 'Weapon collection', 'Add weapon',
    '>Weapon</th>', '>Refinement</th>', '>R1</td>', '>5-star</td>', 'Unknown weapon']) {
    assert.ok(html.includes(label), label);
  }
  assert.equal(html.match(/>Unknown</g).length, 3);
  assert.equal(html.match(/>Edit</g).length, 1);
  assert.doesNotMatch(html, /chip down|primary/);
});
test('empty collection provides a hint', async () => {
  const html = await render(page, {}, 'Weapons');
  assert.ok(classes(html).has('empty'));
  assert.match(html, /No weapons known yet.*or add one by hand/);
});

const gear = {
  weapon: { one: 'W-Engine', many: 'W-Engines', title: 'W-Engine collection', rank: 'Phase',
    rankShort: 'P', rankMax: 3, levelMax: 7, minRarity: 4 },
  rarity: { 5: 'S-Rank', 4: 'A-Rank' },
};
const details = { weapons: {
  1: { name: 'Sample', rarity: 5, icon: 'sample.png' },
  2: { name: 'Below threshold', rarity: 3 },
} };
const props = { game: { id: 'example' }, mod: { gear }, details,
  weapons: [{ id: 'mine', weapon: 1, level: 7, refinement: 2 }, { id: 'missing', weapon: 77 }] };

test('collection uses game words, rarity and rank, without an image unless iconOf exists', async () => {
  const html = await render(page, props, 'Weapons');
  for (const label of ['W-Engines known', 'Unused S-Rank', 'W-Engine collection', 'Add W-Engine',
    '>S-Rank</button>', '>W-Engine</th>', '>Phase</th>', '>P2</td>', '>S-Rank</td>', 'Unknown W-Engine',
    'Equipped W-Engines come from your character builds. Correct those on the character page.']) {
    assert.ok(html.includes(label), label);
  }
  assert.doesNotMatch(html, /Refinement|5-star|R2|<img|primary/);
  const icons = { ...gear, iconOf: name => 'local/' + name };
  const withIcons = await render(page, { ...props, mod: { gear: icons } }, 'Weapons');
  assert.match(withIcons, /<img [^>]*src="local\/sample.png"/);
  assert.equal(withIcons.match(/<img /g).length, 1);
});

test('equipped rows use the agent name without a short-name formatter', async () => {
  const html = await render(page, { ...props, weapons: [], mod: { gear, find: () => ({ name: 'Example agent' }) },
    builds: { 42: { weapon: { id: 1, level: 5, refinement: 1 } } } }, 'Weapons');
  assert.match(html, /characters\/42" title="Example agent">Example agent<\/a>/);
  assert.doesNotMatch(html, />Edit<|>Remove</);
});

test('manual collection empty state has no scanner prompt', async () => {
  const html = await render(page, { ...props, weapons: [] }, 'Weapons');
  assert.match(html, /No W-Engines known yet.*Add one by hand\./);
  assert.doesNotMatch(html, /scanner|No weapons/);
});

test('add form uses the configured rarity floor, rank and level limits', async () => {
  const html = await render(page, { row: {}, details, words: gear }, 'WeaponForm');
  assert.match(html, /W-Engine <select.*Sample/);
  assert.match(html, /Phase <select/);
  assert.doesNotMatch(html, /Below threshold|Refinement|primary/);
  const options = name => html.match(new RegExp('name="' + name + '"[^>]*>(.*?)</select>'))[1].match(/<option /g).length;
  assert.equal(options('refinement'), 3);
  assert.equal(options('level'), 7);
});
