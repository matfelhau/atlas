// Numbers in the side menu (spec 167): menuBadges and how menuFor places them.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuBadges } from '../src/sideMenu.js';
import { menuFor } from '../src/workspace.js';

const NOW = new Date(2026, 11, 21, 12).getTime();
const game = { id: 'g', genre: 'gacha', patches: { known: [['7.3', '2026-12-09']], cycle: 42 }, pulls: { banners: [{ id: 'character', hard: 90, soft: 74 }, { id: 'weapon', hard: 80, soft: 63 }] } };
const feats = ['versions', 'characters', 'plan', 'scanner', 'realm'];
const badges = (data, g = game, f = feats, now = NOW) => menuBadges(g, f, data, now);

test('today: a count is strong, null, 0 and no waiting give no key', () => {
  assert.deepEqual(badges({ waiting: { dailyLeft: 2 } }).today, { text: '2 left', strong: true });
  for (const waiting of [{ dailyLeft: null }, { dailyLeft: 0 }, undefined]) assert.equal(badges({ waiting }).today, undefined);
});

test('versions: named current version only', () => {
  assert.deepEqual(badges({}).versions, { text: '7.3', strong: false });
  assert.equal(badges({}, game, feats, new Date(2027, 2, 1).getTime()).versions, undefined); // past the known list
  assert.equal(badges({}, { ...game, patches: undefined }).versions, undefined);
  assert.equal(badges({}, game, []).versions, undefined);
});

test('characters, plan and scanner: counts, never zero', () => {
  const some = badges({ owned: new Array(1200).fill('a'), plan: [{}], review: { items: [] }, conflicts: [{}, {}, {}] });
  assert.equal(some.characters.text, '1,200');
  assert.deepEqual(some.plan, { text: '1', strong: false });
  assert.deepEqual(some.scanner, { text: '3 to check', strong: false });
  const none = badges({ owned: [], plan: [], review: undefined, conflicts: [] });
  assert.deepEqual(Object.keys(none), ['versions']);
  assert.deepEqual(Object.keys(menuBadges(game, feats, undefined, NOW)), ['versions']);
});

test('pulls: first banner pity, clamped to hard; unknown and 0 give no key', () => {
  const pity = (character, g = game) => badges({ pulls: { pity: { character, weapon: 12 } } }, g).pulls?.text;
  assert.equal(pity(47), '47 pity');
  assert.equal(pity(200), '90 pity');
  for (const v of [undefined, NaN, 0, '47']) assert.equal(pity(v), undefined);
  assert.equal(pity(47, { ...game, pulls: undefined }), undefined);
  assert.equal(badges({ pulls: undefined }).pulls, undefined);
});

test('menuFor: badge, number, bad badges and a page the game lacks', () => {
  const find = (counts, key, f = feats) => menuFor(game, f, counts).flatMap((s) => s.items).find((i) => i.key === key);
  assert.deepEqual(find({ versions: { text: '7.3', strong: false } }, 'versions').badge, { text: '7.3', strong: false });
  assert.deepEqual(find({ today: { text: '2 left', strong: true } }, 'today').badge, { text: '2 left', strong: true });
  const num = find({ characters: 13 }, 'characters');
  assert.equal(num.count, 13);
  assert.equal(num.badge, undefined);
  for (const text of ['1234567890123', '', 7]) assert.equal(find({ plan: { text } }, 'plan').badge, undefined);
  assert.equal(find({ plan: { text: '123456789012' } }, 'plan').badge.text, '123456789012');
  assert.equal(find({ teams: { text: '3' } }, 'teams'), undefined);
});
