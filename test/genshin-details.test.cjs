// scripts/genshin-details.cjs: helt nye karakterer som genshin-db ikke har ennå får en enkel
// oppføring fra Enka, så skanneren og karaktersiden kjenner dem igjen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fromEnka } = require('../scripts/genshin-details.cjs');
const details = require('../src/data/genshin-details.json');
const characters = require('../src/data/genshin-characters.json');

const ENKA = {
  '10000149': { SideIconName: '/ui/UI_AvatarIcon_Side_Anastasya.png', SkillOrder: [11491, 11492, 11495], ProudMap: { 11491: 14931 } },
  '10000136': { SideIconName: '/ui/UI_AvatarIcon_Side_Mitya.png', SkillOrder: [1, 2, 3] },
  '10000149-1': { SideIconName: '/ui/UI_AvatarIcon_Side_Anastasya.png' },
};

test('a character genshin-db lacks is found in Enka by its side icon', () => {
  const a = fromEnka({ id: 'anastasya', remote: 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/static/images/characters/anastasya.png' }, ENKA);
  assert.equal(a.enka, 10000149);
  assert.deepEqual(a.skillOrder, [11491, 11492, 11495]);
  assert.deepEqual(a.proud, { 11491: 14931 });
  assert.deepEqual([a.talents, a.passives, a.cons], [[], [], []]);
  assert.deepEqual(a.costs, { talent: {}, ascend: {} });
  assert.equal(a.basic, true);
  assert.equal(a.consArt, 'Eff_UI_Talent_Anastasya');
  // Bilder fra Enka heter "UI_AvatarIcon_Mitya.png".
  assert.equal(fromEnka({ id: 'mitya', remote: 'https://enka.network/ui/UI_AvatarIcon_Mitya.png' }, ENKA).enka, 10000136);
  assert.deepEqual(fromEnka({ id: 'mitya', remote: 'x/UI_AvatarIcon_Mitya.png' }, { '10000136': {} }), null);
});

test('unknown characters get no entry', () => {
  assert.equal(fromEnka({ id: 'nobody', remote: 'x/nobody.png' }, ENKA), null);
  assert.equal(fromEnka({ id: 'nobody', remote: 'x/nobody.png' }, {}), null);
});

test('every playable character in the list has details, including the newest', () => {
  for (const id of ['anastasya', 'danica', 'mitya', 'valeriy']) assert.ok(details.characters[id]?.enka, id);
  const missing = characters.filter((c) => !c.name.includes('(') && !details.characters[c.id]).map((c) => c.id);
  assert.deepEqual(missing, []);
});
