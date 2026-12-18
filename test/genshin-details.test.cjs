// scripts/genshin-details.cjs: helt nye karakterer som genshin-db ikke har ennå får en enkel
// oppføring fra Enka, så skanneren og karaktersiden kjenner dem igjen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fromEnka, bossIndex, weeklyBoss } = require('../scripts/genshin-details.cjs');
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

// Weekly bosses (idé 117): materials[id].boss kommer fra genshin-db sine fiender, aldri for hånd.
const ENEMIES = [
  { id: 29010101, name: 'Stormterror', enemyType: 'BOSS', rewardPreview: [{ id: 202 }, { id: 113003 }, { id: 113004 }] },
  { id: 29010101, name: 'Stormterror', enemyType: 'BOSS', rewardPreview: [{ id: 113003 }] },
  { id: 20010101, name: 'Anemo Hypostasis', enemyType: 'ELITE', rewardPreview: [{ id: 113001 }] },
  { id: 1, name: 'Twin A', enemyType: 'BOSS', rewardPreview: [{ id: 999 }] },
  { id: 2, name: 'Twin B', enemyType: 'BOSS', rewardPreview: [{ id: 999 }] },
  null,
];
const weekly = (id) => ({ id, sources: ['Lv. 70+ Stormterror Challenge Reward'] });

test('a weekly boss material gets the one boss that drops it', () => {
  const idx = bossIndex(ENEMIES);
  assert.deepEqual(weeklyBoss(weekly(113003), idx), { id: '29010101', name: 'Stormterror' });
  assert.deepEqual(weeklyBoss(weekly('113004'), idx), { id: '29010101', name: 'Stormterror' });
});

test('normal boss drops, unknown, ambiguous and bad input give no boss', () => {
  const idx = bossIndex(ENEMIES);
  assert.equal(weeklyBoss({ id: 113001, sources: ['Dropped by Lv. 30+ Anemo Hypostases'] }, idx), null);
  assert.equal(weeklyBoss(weekly(113999), idx), null);
  assert.equal(weeklyBoss(weekly(999), idx), null);
  assert.equal(weeklyBoss({ id: 113003 }, idx), null);
  assert.equal(weeklyBoss(null, idx), null);
  assert.equal(bossIndex(undefined).size, 0);
});

test('the data file links every weekly boss material to a boss', () => {
  const linked = Object.entries(details.materials).filter(([, m]) => m.boss);
  assert.ok(linked.length >= 40, `only ${linked.length} links`);
  for (const [id, m] of linked) {
    assert.match(id, /^113\d{3}$/);
    assert.match(m.boss.id, /^\d+$/);
    assert.ok(m.boss.name);
  }
  assert.equal(details.materials['113003'].boss.name, 'Stormterror');
  assert.equal(details.materials['113001'].boss, undefined); // Hurricane Seed: normal boss
});
