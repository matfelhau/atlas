import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  charTab, artSources, enkaIcon, propName, formatProp, isCrit, critValue, totalCrit, setBonuses, talentLevels,
  formatAttr, emptyBuild, SHOWCASE_HINT, talentCost, ascensionCost, moraFirst, farmDays, statList, buildFor, cleanUid, MORA,
} from '../src/character.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const details = JSON.parse(readFileSync(new URL('../src/data/genshin-details.json', import.meta.url)));
const chars = JSON.parse(readFileSync(new URL('../src/data/genshin-characters.json', import.meta.url)));
const raiden = details.characters['raiden-shogun'];
const build = demo.BUILDS[10000052];

test('charTab falls back to build for unknown tabs', () => {
  assert.equal(charTab('talents'), 'talents');
  assert.equal(charTab('about'), 'about');
  assert.equal(charTab(''), 'build');
  assert.equal(charTab('nope'), 'build');
});

test('artSources tries the tall art, then the Enka splash, then the portrait', () => {
  const c = chars.find((x) => x.id === 'raiden-shogun');
  const list = artSources(c, raiden);
  assert.match(list[0], /paimon-moe\/main\/static\/images\/characters\/full\/raiden_shogun\.png$/);
  assert.equal(list[1], 'https://enka.network/ui/UI_Gacha_AvatarImg_Shougun.png');
  assert.equal(list[2], c.icon);
  // Uten detaljer og for Traveler: bare det som finnes.
  assert.deepEqual(artSources({ id: 'traveler', icon: 't.png' }, null), ['t.png']);
  assert.equal(enkaIcon(null), null);
});

test('stat names and formatting follow the game', () => {
  assert.equal(propName('FIGHT_PROP_CRITICAL'), 'CRIT Rate');
  assert.equal(propName('FIGHT_PROP_ELEC_ADD_HURT'), 'Electro DMG');
  assert.equal(propName('FIGHT_PROP_NEW_THING'), 'Unknown');
  assert.equal(formatProp('FIGHT_PROP_HP', 4780), '4,780');
  assert.equal(formatProp('FIGHT_PROP_HP_PERCENT', 4.1), '4.1%');
  assert.equal(formatProp('FIGHT_PROP_ATTACK', 37), '37');
  assert.equal(formatProp('FIGHT_PROP_CHARGE_EFFICIENCY', 51.8), '51.8%');
  assert.ok(isCrit('FIGHT_PROP_CRITICAL_HURT'));
  assert.equal(isCrit('FIGHT_PROP_HP'), false);
});

test('crit value counts substats only, as 2 × rate + damage', () => {
  // Circlet med CRIT Rate som hovedstat: bare CRIT DMG-substaten teller.
  assert.equal(critValue(build.relics[4]), 28);
  assert.equal(critValue(build.relics[0]), 35);
  assert.equal(totalCrit(build.relics), 164);
  assert.equal(critValue(null), 0);
  assert.equal(totalCrit([]), 0);
});

test('set bonuses need at least two pieces and use the set names', () => {
  const [b] = setBonuses(build.relics, details.sets);
  assert.equal(b.name, 'Emblem of Severed Fate');
  assert.equal(b.pieces, 4);
  assert.ok(b.four);
  const mixed = [{ set: 1 }, { set: 1 }, { set: 2 }, { set: 3 }, { set: 3 }];
  assert.deepEqual(setBonuses(mixed, {}).map((x) => [x.id, x.pieces, x.four]), [[1, 2, null], [3, 2, null]]);
  assert.deepEqual(setBonuses([], {}), []);
});

test('talent levels add constellation bonus levels', () => {
  assert.deepEqual(talentLevels(build, raiden).map((t) => t.level), [9, 10, 10]);
  // C3 gir +3 på burst (gruppe 5239 for Raiden).
  const c3 = { ...build, extra: { [raiden.proud[raiden.skillOrder[2]]]: 3 } };
  assert.deepEqual(talentLevels(c3, raiden)[2], { base: 10, extra: 3, level: 13 });
  assert.deepEqual(talentLevels(null, raiden).map((t) => t.level), [0, 0, 0]);
  assert.deepEqual(talentLevels(build, null).map((t) => t.level), [0, 0, 0]);
});

test('formatAttr fills in values for a level', () => {
  const t = raiden.talents[0];
  assert.deepEqual(formatAttr(t.labels[0], t.params, 9), ['1-Hit DMG', '72.8%']);
  assert.deepEqual(formatAttr('Hits|{param1:F1P}+{param2:F1P}', { param1: [0.1, 0.2], param2: 0.3 }, 2), ['Hits', '20.0%+30.0%']);
  assert.deepEqual(formatAttr('CD|{param1:F1}s', { param1: 10 }, 5), ['CD', '10.0s']);
  assert.deepEqual(formatAttr('Cost|{param1:I}', { param1: 90 }, 1), ['Cost', '90']);
  // Nivå over det som er lagret bruker siste verdi; manglende verdi blir "?".
  assert.deepEqual(formatAttr('X|{param1:P}', { param1: [0.5, 0.6] }, 13), ['X', '60%']);
  assert.deepEqual(formatAttr('X|{param9:P}', {}, 1), ['X', '?']);
});

test('talent cost sums the levels still missing', () => {
  const costs = { lvl2: [[MORA, 100], [1, 3]], lvl3: [[MORA, 200], [2, 2]], lvl10: [[MORA, 1000], [3, 1]] };
  assert.deepEqual(talentCost(costs, [1, 2, 10], 3), [[MORA, 100 + 200 + 200], [1, 3], [2, 4]]);
  assert.deepEqual(talentCost(costs, [10, 10, 10]), []);
  // Raiden i demoen (9/10/10) mangler bare normal attack 9 -> 10.
  const left = talentCost(raiden.costs.talent, [9, 10, 10]);
  assert.deepEqual(left, raiden.costs.talent.lvl10);
  assert.equal(left.find(([id]) => id === MORA)[1], 700000);
});

test('ascension cost covers the remaining phases', () => {
  assert.deepEqual(ascensionCost(raiden.costs.ascend, 6), []);
  const five = ascensionCost(raiden.costs.ascend, 5);
  assert.deepEqual(five, raiden.costs.ascend.ascend6);
  const all = ascensionCost(raiden.costs.ascend, 0);
  const mora = all.find(([id]) => id === MORA)[1];
  assert.equal(mora, [1, 2, 3, 4, 5, 6].reduce((s, a) => s + raiden.costs.ascend[`ascend${a}`].find(([id]) => id === MORA)[1], 0));
});

test('moraFirst and farmDays', () => {
  assert.deepEqual(moraFirst([[5, 1], [MORA, 9], [6, 2]]), [[MORA, 9], [5, 1], [6, 2]]);
  assert.equal(farmDays(['Wednesday', 'Saturday', 'Sunday']), 'Wed · Sat · Sun');
  assert.equal(farmDays(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']), 'Any day');
  assert.equal(farmDays([]), null);
  assert.equal(farmDays(undefined), null);
});

test('statList uses the element damage bonus and handles missing stats', () => {
  const list = statList(build.stats, 'Electro');
  assert.deepEqual(list[0], ['Max HP', '19,880']);
  assert.deepEqual(list[7], ['Electro DMG', '46.6%']);
  assert.deepEqual(statList({ physical: 12.5 }, null)[7], ['Physical DMG', '12.5%']);
  assert.deepEqual(statList(null, 'Pyro'), []);
});

test('buildFor finds the build by Enka id', () => {
  assert.equal(buildFor({ chars: demo.BUILDS }, raiden), build);
  assert.equal(buildFor({ chars: {} }, raiden), null);
  assert.equal(buildFor(undefined, raiden), null);
  assert.equal(buildFor({ chars: demo.BUILDS }, null), null);
  // Traveler: Lumine har en annen id enn Aether.
  const lumine = { id: 10000007 };
  assert.equal(buildFor({ chars: { 10000007: lumine } }, details.characters.traveler), lumine);
});

test('cleanUid accepts 9–10 digits or empty', () => {
  assert.equal(cleanUid(' 700000002 '), '700000002');
  assert.equal(cleanUid(''), '');
  assert.equal(cleanUid('12345'), null);
  assert.equal(cleanUid('70000000x'), null);
});

test('bundled details cover the characters and are complete', () => {
  const ids = new Set(chars.filter((c) => !c.name.includes('(')).map((c) => c.id));
  const covered = [...ids].filter((id) => details.characters[id]);
  // Nesten alle; helt nye karakterer kan mangle til genshin-db er oppdatert.
  assert.ok(covered.length >= ids.size - 8, `${covered.length} of ${ids.size}`);
  for (const [id, d] of Object.entries(details.characters)) {
    if (id === 'traveler') continue;
    assert.equal(d.talents.length, 3, id);
    assert.equal(d.cons.length, 6, id);
    assert.equal(d.skillOrder.length, 3, id);
    for (const list of Object.values(d.costs.talent)) for (const [mat] of list) assert.ok(details.materials[mat], `${id} material ${mat}`);
  }
  assert.equal(details.weapons[13509].name, 'Engulfing Lightning');
  assert.equal(details.sets[15020].name, 'Emblem of Severed Fate');
});

test('emptyBuild explains why a build is missing', () => {
  assert.equal(emptyBuild(undefined)[0], 'No build yet');
  assert.equal(emptyBuild({ uid: null })[0], 'No build yet');
  assert.equal(emptyBuild({ uid: '770560811', busy: true })[0], 'Syncing with Enka…');
  // En feil fra Enka vises, i stedet for det generelle showcase-rådet.
  assert.deepEqual(emptyBuild({ uid: '770560811', error: 'Could not reach Enka', updated: 5 }), ['Could not reach Enka', SHOWCASE_HINT]);
  assert.equal(emptyBuild({ uid: '770560811', updated: 0 })[0], 'Not synced yet');
  assert.equal(emptyBuild({ uid: '770560811', updated: 5, chars: {} })[0], 'Not in your showcase');
});
