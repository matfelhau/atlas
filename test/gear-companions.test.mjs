import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as gear from '../src/gear.js';
import { enkaIcon } from '../src/character.js';

const words = {
  weapon: { one: 'Drive', many: 'Drives', title: 'Drive collection', rank: 'Stage', rankShort: 'S' },
  rarity: { 5: 'Gold' }, companion: { one: 'Buddy' },
};

test('default weapon copy and limits preserve the existing collection', () => {
  const defaults = gear.gearWords();
  assert.equal(gear.gearWords({}), defaults);
  assert.equal(defaults.iconOf, enkaIcon);
  assert.deepEqual(defaults.weapon, { one: 'weapon', many: 'weapons', title: 'Weapon collection',
    rank: 'Refinement', rankShort: 'R', rankMax: 5, levelMax: 90, minRarity: 3 });
  assert.equal(gear.rankText(defaults, 1), 'R1');
  assert.deepEqual(gear.weaponLabels(defaults), {
    known: 'Weapons known', equipped: 'Equipped', unused: 'Unused', unusedFive: 'Unused 5-star',
    title: 'Weapon collection', sorted: 'Sorted by rarity', all: 'All', five: '5-star',
    weapon: 'Weapon', rarity: 'Rarity', rank: 'Refinement', lv: 'Lv.', level: 'Level', usedBy: 'Used by',
    actions: 'Actions', add: 'Add weapon', edit: 'Edit', remove: 'Remove', save: 'Save', cancel: 'Cancel',
    unknown: 'Unknown', note: 'Equipped weapons come from your character builds. Correct those on the character page.',
    empty: 'No weapons known yet', hint: "Open a character's weapon in the game with the scanner on, or add one by hand.",
    noMatch: 'No weapons match.',
  });
});

test('module terms replace defaults without inheriting icons or scanner instructions', () => {
  assert.equal(gear.gearWords({ gear: words }), words);
  assert.equal(gear.rarityText(words, 5), 'Gold');
  assert.equal(gear.rarityText(words, 4), '4-star');
  assert.equal(gear.rarityText(words, null), 'Unknown');
  assert.equal(gear.rankText(words, 3), 'S3');
  assert.equal(gear.rankText(words, null), 'Unknown');
  const labels = gear.weaponLabels(words);
  assert.equal(labels.add, 'Add Drive');
  assert.equal(labels.known, 'Drives known');
  assert.equal(labels.unusedFive, 'Unused Gold');
  assert.equal(labels.five, 'Gold');
  assert.equal(labels.hint, 'Add one by hand.');
  assert.equal(gear.weaponRows([{ id: 'w', weapon: 91 }], {}, {}, undefined, words)[0].name, 'Unknown Drive');
});

const details = { companions: {
  1: { name: 'Bee', rarity: 5 }, 2: { name: 'Ant', rarity: 5 }, 3: { name: 'Cat', rarity: 4 },
  4: { name: 'Fox', rarity: 5 }, 5: { name: 'Dog', rarity: 4 }, 6: { name: 'Yak', rarity: 5 },
} };
const item = (companion, level, squad = false) => ({ id: 'c-' + companion, companion, level, squad });
const stored = [item(1, 10), item(2, 10), item(3, 60), item(4, 20), item(5, 1, true), item(6, null), item(91, null)];

test('companions sort by squad, rarity, level and name without changing the input', () => {
  const rows = gear.companionRows(Object.freeze(stored), details, words);
  assert.deepEqual(rows.map(r => r.name), ['Dog', 'Fox', 'Ant', 'Bee', 'Yak', 'Cat', 'Unknown Buddy']);
  assert.deepEqual(rows.at(-1), { key: 'c-91', ...item(91, null), name: 'Unknown Buddy', rarity: null });
  assert.deepEqual(gear.companionStats(rows), { known: 7, squad: 1 });
  assert.deepEqual(gear.companionStats(gear.companionRows([], details)), { known: 0, squad: 0 });
});

test('choices omit stored IDs, sort by name and return numeric IDs', () => {
  assert.deepEqual(gear.companionChoices(details, stored.slice(2)), [
    { id: 2, name: 'Ant', rarity: 5 }, { id: 1, name: 'Bee', rarity: 5 },
  ]);
  assert.deepEqual(gear.companionChoices(details, stored), []);
  assert.deepEqual(gear.companionChoices({}, []), []);
});
