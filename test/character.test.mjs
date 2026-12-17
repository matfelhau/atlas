import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  charTab, artSources, enkaIcon, propName, formatProp, isCrit, critValue, totalCrit, setBonuses, talentLevels,
  formatAttr, emptyBuild, SHOWCASE_HINT, SCAN_HINT, scanText, manualValues, manualForm, MANUAL_FIELDS, consArtSources, consIconSources, CONS_ARC, firstCons, talentCost, ascensionCost, moraFirst, farmDays, statList, buildFor, cleanUid, MORA, mainStats, MAIN_SLOTS, consArcPath, switchList, neighbours, charHref, switchKey,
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
  // En skannet karakter har bare stats fra Attributes: resten vises som –, ikke 0.
  const scanned = statList({ hp: 38041, em: 119 }, 'Hydro');
  assert.deepEqual(scanned.map(([, v]) => v), ['38,041', '–', '–', '119', '–', '–', '–', '–']);
  assert.equal(statList({ hp: 0, cr: 0 }, 'Hydro')[4][1], '0.0%');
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
    assert.equal(d.skillOrder.length, 3, id);
    // Helt nye karakterer har bare Enka-data til genshin-db får dem: tomme lister, aldri halve.
    if (d.basic) { assert.deepEqual([d.talents, d.cons, d.passives], [[], [], []], id); continue; }
    assert.equal(d.talents.length, 3, id);
    assert.equal(d.cons.length, 6, id);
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
  // UID er synket, men karakteren mangler: showcase-rådet, og skanneren bare når den er på.
  assert.deepEqual(emptyBuild({ uid: '770560811', updated: 5, chars: {} }), ['Not in your showcase', SHOWCASE_HINT]);
  const [title, text] = emptyBuild({ uid: '770560811', updated: 5, chars: {} }, true);
  assert.equal(title, 'Not in your showcase');
  assert.ok(text.startsWith(SCAN_HINT) && /Showcase/.test(text));
  // Feil og synking vises uansett skanner.
  assert.equal(emptyBuild({ uid: '770560811', busy: true }, true)[0], 'Syncing with Enka…');
  assert.deepEqual(emptyBuild({ uid: '770560811', error: 'Could not reach Enka', updated: 5 }, true), ['Could not reach Enka', SHOWCASE_HINT]);
});

test('scanned talent levels take off the +3 from C3 and C5', () => {
  const mualani = details.characters.mualani;
  // Mualani: C3 gir +3 på Surfshark Wavebreaker (skill), C5 på Boomsharka-laka (burst).
  assert.deepEqual(talentLevels({ talents: [3, 7, 6], cons: 1 }, mualani).map((t) => [t.base, t.extra, t.level]), [[3, 0, 3], [7, 0, 7], [6, 0, 6]]);
  assert.deepEqual(talentLevels({ talents: [9, 13, 13], cons: 6 }, mualani).map((t) => [t.base, t.extra]), [[9, 0], [10, 3], [10, 3]]);
  assert.deepEqual(talentLevels({ talents: [9, 13, 10], cons: 3 }, mualani).map((t) => t.extra), [0, 3, 0]);
  // Uten skannede nivåer brukes Enka-feltene som før, og manglende nivåer gir 0.
  assert.deepEqual(talentLevels({ talents: [], cons: 6 }, mualani).map((t) => t.level), [0, 0, 0]);
});

test('set bonuses fall back to the sets read from the artifact overview', () => {
  const four = setBonuses([], details.sets, [{ id: 15038, pieces: 4 }]);
  assert.deepEqual(four.map((b) => [b.name, b.pieces]), [['Obsidian Codex', 4]]);
  assert.ok(four[0].four);
  assert.deepEqual(setBonuses([], details.sets, [{ id: 15038, pieces: 2 }, { id: 15020, pieces: 2 }]).map((b) => [b.id, b.pieces]).sort(), [[15020, 2], [15038, 2]]);
  // Antall deler kommer fra oversikten og gjettes ikke: ett sett med 2 deler er 2, ikke 4.
  const two = setBonuses([], details.sets, [{ id: 15038, pieces: 2 }]);
  assert.deepEqual(two.map((b) => b.pieces), [2]);
  assert.equal(two[0].four, null);
  // Relics som er lest én og én og gir et sett, vinner over oversikten.
  const relics = [1, 2].map(() => ({ set: 15020 }));
  assert.deepEqual(setBonuses(relics, details.sets, [{ id: 15038, pieces: 4 }]).map((b) => b.id), [15020]);
  // Én skannet del skjuler ikke settbonusen fra oversikten.
  assert.deepEqual(setBonuses([{ set: 15020 }], details.sets, [{ id: 15038, pieces: 4 }]).map((b) => [b.id, b.pieces]), [[15038, 4]]);
  assert.deepEqual(setBonuses([{ set: 15020 }], details.sets, null), []);
  assert.deepEqual(setBonuses([], details.sets, null), []);
  assert.deepEqual(setBonuses([], details.sets, []), []);
});

test('scanText explains the screen reader in settings', () => {
  assert.match(scanText(false, { count: 3 }), /^Off\./);
  assert.doesNotMatch(scanText(true, null), /scanned/);
  assert.match(scanText(true, { count: 1, last: null }), /1 character scanned\.$/);
  assert.match(scanText(true, { count: 2, last: { at: Date.now(), text: 'Mualani: Talents saved' } }), /2 characters scanned\. Last: Mualani: Talents saved, today\.$/);
});

test('emptyBuild points to the scanner when there is no UID', () => {
  assert.deepEqual(emptyBuild({ uid: null }, true), ['No build yet', SCAN_HINT]);
  assert.deepEqual(emptyBuild(undefined, true), ['No build yet', SCAN_HINT]);
  // Skanneren er av: pek til innstillingen eller UID, ikke til skanneren.
  const [title, text] = emptyBuild({ uid: null }, false);
  assert.equal(title, 'No build yet');
  assert.notEqual(text, SCAN_HINT);
  assert.match(text, /Read character screens/);
  assert.match(text, /Settings/);
  assert.match(text, /UID/);
  assert.equal(emptyBuild({ uid: null })[1], text);
});

test('weapons carry an icon so scanned weapons can be shown', () => {
  assert.equal(details.weapons[14516].icon, 'UI_EquipIcon_Catalyst_MechaPufferfish');
});

test('constellation page uses the character drawing and paimon.moe icons first', () => {
  const mualani = details.characters.mualani;
  assert.deepEqual(consArtSources(mualani), ['https://enka.network/ui/Eff_UI_Talent_Mualani.png', 'https://gi.yatta.moe/assets/UI/Eff_UI_Talent_Mualani.png']);
  assert.deepEqual(consArtSources({}), []);
  assert.deepEqual(consIconSources({ id: 'raiden-shogun' }, raiden, 2), [
    'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/static/images/skills/raiden_shogun/constellation_3.png',
    `https://enka.network/ui/${raiden.cons[2].icon}.png`,
  ]);
  // Reisende har ingen egen mappe hos paimon.moe, bare Enka-ikonet brukes.
  assert.equal(consIconSources({ id: 'traveler' }, details.characters.traveler, 0).length, details.characters.traveler.cons[0] ? 1 : 0);
  for (const [id, d] of Object.entries(details.characters)) if (id !== 'traveler') assert.match(d.consArt || '', /^Eff_UI_Talent_/, id);
});

test('constellation arc stays inside the sky and the first pick is the next one to unlock', () => {
  assert.equal(CONS_ARC.length, 6);
  for (const [x, y] of CONS_ARC) assert.ok(x > 50 && x < 80 && y > 5 && y < 95);
  assert.deepEqual([0, 1, 2, 5, 6].map(firstCons), [0, 1, 2, 5, 0]);
});

test('manual edit form checks ranges and needs all three talents', () => {
  assert.deepEqual(manualValues({ level: '90', cons: '1', t0: '9', t1: '10', t2: '13' }).values, { level: 90, cons: 1, talents: [9, 10, 13] });
  assert.deepEqual(manualValues({ level: '', cons: '0', t0: '', t1: '', t2: '' }).values, { level: null, cons: 0, talents: null });
  assert.equal(manualValues({ level: '0' }).error, 'Level must be 1–100');
  assert.equal(manualValues({ cons: '7' }).error, 'Constellation must be 0–6');
  assert.equal(manualValues({ t0: '16', t1: '1', t2: '1' }).error, 'Normal must be 1–15');
  assert.equal(manualValues({ t0: '9', t1: '', t2: '9' }).error, 'Fill in all three talents');
  assert.equal(manualValues({ level: '8.5' }).error, 'Level must be 1–100');
  assert.deepEqual(manualForm(null, null), { level: '', cons: '', t0: '', t1: '', t2: '' });
  const levels = talentLevels(build, raiden);
  assert.deepEqual(manualForm(build, levels), { level: '90', cons: '2', t0: String(levels[0].level), t1: String(levels[1].level), t2: String(levels[2].level) });
  assert.equal(MANUAL_FIELDS.length, 5);
});

test('mainStats: sands, goblet and circlet in order with short names', () => {
  const relics = [
    { slot: 'circlet', icon: 'UI_RelicIcon_15020_3', main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 } },
    { slot: 'flower', icon: 'f', main: { prop: 'FIGHT_PROP_HP', value: 4780 } },
    { slot: 'sands', icon: 's', main: { prop: 'FIGHT_PROP_CHARGE_EFFICIENCY', value: 51.8 } },
    { slot: 'goblet', icon: 'g', main: { prop: 'FIGHT_PROP_ELEC_ADD_HURT', value: 46.6 } },
  ];
  assert.deepEqual(mainStats(relics).map((m) => [m.slot, m.label, m.stat, m.icon]), [
    ['sands', 'Sands', 'ER', 's'], ['goblet', 'Goblet', 'Electro DMG', 'g'], ['circlet', 'Circlet', 'CRIT Rate', 'UI_RelicIcon_15020_3'],
  ]);
  assert.equal(MAIN_SLOTS.length, 3);
});

test('mainStats: HP/ATK/DEF percent get a % so they are not read as flat', () => {
  const relics = [
    { slot: 'sands', main: { prop: 'FIGHT_PROP_ATTACK_PERCENT', value: 46.6 } },
    { slot: 'goblet', main: { prop: 'FIGHT_PROP_HP_PERCENT', value: 46.6 } },
    { slot: 'circlet', main: { prop: 'FIGHT_PROP_DEFENSE_PERCENT', value: 58.3 } },
  ];
  assert.deepEqual(mainStats(relics).map((m) => m.stat), ['ATK%', 'HP%', 'DEF%']);
  assert.equal(mainStats([{ slot: 'sands', main: { prop: 'FIGHT_PROP_ELEMENT_MASTERY', value: 187 } }])[0].stat, 'EM');
});

test('mainStats: missing pieces, scanned relics without main and no relics show –', () => {
  for (const relics of [undefined, null, [], [{ slot: 'sands', icon: 'x' }], [{ slot: 'flower', main: { prop: 'FIGHT_PROP_HP' } }]]) {
    const out = mainStats(relics);
    assert.deepEqual(out.map((m) => m.slot), ['sands', 'goblet', 'circlet']);
    assert.ok(out.every((m) => m.stat === '–'));
  }
  assert.equal(mainStats([{ slot: 'sands', icon: 'x' }])[0].icon, 'x');
  assert.equal(mainStats([])[0].icon, null);
});

test('consArcPath: one smooth curve through all six icons, running past C1 and C6', () => {
  const d = consArcPath();
  const nums = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const pts = [];
  for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  assert.match(d, /^M/);
  assert.equal((d.match(/C/g) || []).length, CONS_ARC.length + 1);
  // Hvert ikon er et endepunkt på kurven.
  for (const [x, y] of CONS_ARC) assert.ok(pts.some(([a, b]) => a === x && b === y), `${x},${y}`);
  // Linjen fortsetter forbi første og siste ikon.
  assert.ok(pts[0][1] < CONS_ARC[0][1]);
  assert.ok(pts[pts.length - 1][1] > CONS_ARC[CONS_ARC.length - 1][1]);
});

test('consArcPath: works for other point sets and is empty when there is nothing to join', () => {
  assert.equal(consArcPath([]), '');
  assert.equal(consArcPath([[50, 50]]), '');
  const d = consArcPath([[10, 10], [20, 20]]);
  assert.match(d, /^M0 0 C/);
  assert.match(d, /30 30$/);
});

const CH = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

test('switchList: your characters in list order, else everyone', () => {
  assert.deepEqual(switchList(CH, ['d', 'b'], 'b').map((c) => c.id), ['b', 'd']);
  // Står på en du ikke har: alle, så du kan bla videre.
  assert.deepEqual(switchList(CH, ['d', 'b'], 'a').map((c) => c.id), ['a', 'b', 'c', 'd']);
  // Bare én eller ingen eid: alle.
  assert.equal(switchList(CH, ['b'], 'b').length, 4);
  assert.equal(switchList(CH, [], 'a').length, 4);
  assert.equal(switchList(CH, undefined, 'a').length, 4);
  // Ukjente id-er i owned teller ikke.
  assert.equal(switchList(CH, ['b', 'zzz'], 'b').length, 4);
  assert.deepEqual(switchList(undefined, ['a'], 'a'), []);
});

test('neighbours: previous and next wrap around; nothing for missing or lone characters', () => {
  assert.deepEqual(neighbours(CH, 'b'), { prev: CH[0], next: CH[2] });
  assert.deepEqual(neighbours(CH, 'a'), { prev: CH[3], next: CH[1] });
  assert.deepEqual(neighbours(CH, 'd'), { prev: CH[2], next: CH[0] });
  assert.deepEqual(neighbours(CH, 'x'), { prev: null, next: null });
  assert.deepEqual(neighbours([{ id: 'a' }], 'a'), { prev: null, next: null });
  assert.deepEqual(neighbours(undefined, 'a'), { prev: null, next: null });
  const two = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(neighbours(two, 'a'), { prev: two[1], next: two[1] });
});

test('charHref keeps the tab and leaves Build without a suffix', () => {
  assert.equal(charHref('genshin', 'mualani'), '#/game/genshin/characters/mualani');
  assert.equal(charHref('genshin', 'mualani', 'build'), '#/game/genshin/characters/mualani');
  assert.equal(charHref('genshin', 'mualani', 'constellations'), '#/game/genshin/characters/mualani/constellations');
  assert.equal(charHref('genshin', 'a b/c', 'about'), '#/game/genshin/characters/a%20b%2Fc/about');
});

test('switchKey: arrows switch, but not while typing or with modifiers', () => {
  const k = (key, extra = {}) => switchKey({ key, target: { tagName: 'BODY' }, ...extra });
  assert.equal(k('ArrowLeft'), -1);
  assert.equal(k('ArrowRight'), 1);
  assert.equal(k('ArrowUp'), 0);
  assert.equal(k('a'), 0);
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) assert.equal(k('ArrowLeft', { target: { tagName } }), 0);
  assert.equal(k('ArrowRight', { target: { tagName: 'DIV', isContentEditable: true } }), 0);
  for (const m of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) assert.equal(k('ArrowLeft', { [m]: true }), 0);
  assert.equal(switchKey({ key: 'ArrowRight' }), 1);
});

test('switchKey: arrows do nothing while the Edit form is open', () => {
  assert.equal(switchKey({ key: 'ArrowRight', target: { tagName: 'BUTTON' } }, true), 0);
  assert.equal(switchKey({ key: 'ArrowLeft', target: { tagName: 'BODY' } }, true), 0);
  assert.equal(switchKey({ key: 'ArrowLeft', target: { tagName: 'BODY' } }, false), -1);
});

test('boldParts turns **text** into bold parts and keeps the rest', async () => {
  const { boldParts } = await import('../src/character.js');
  assert.deepEqual(boldParts('After the **Banehunter Oathhammer** hits'), [
    { text: 'After the ', bold: false }, { text: 'Banehunter Oathhammer', bold: true }, { text: ' hits', bold: false },
  ]);
  assert.deepEqual(boldParts('**A** and **B**'), [{ text: 'A', bold: true }, { text: ' and ', bold: false }, { text: 'B', bold: true }]);
  assert.deepEqual(boldParts('Plain text'), [{ text: 'Plain text', bold: false }]);
  assert.deepEqual(boldParts(''), []);
  assert.deepEqual(boldParts(undefined), []);
  assert.deepEqual(boldParts('Lone ** star'), [{ text: 'Lone ** star', bold: false }]);
});
