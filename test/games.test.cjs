const { test } = require('node:test');
const assert = require('node:assert/strict');
const games = require('../electron/games/index.cjs');
const { validate, withDefaults, initials, load } = games;

const base = () => ({ id: 'x-game', name: 'X Game', processes: ['X.exe'], accent: '#112233', features: [], servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }] });

test('mode-runs requires a config and validates it even without the feature', () => {
  const mode = { id: 'one', name: 'One', pointsLabel: 'Points', pointsMax: null, levels: [], stages: [] };
  const config = { label: 'Runs', pathWord: 'Route', modes: [mode], paths: [] };
  const game = { ...base(), features: ['mode-runs'] };
  assert.throws(() => validate(game), /modeRuns/);
  assert.doesNotThrow(() => validate({ ...game, modeRuns: config }));
  const modes = Array.from({ length: 6 }, (_, i) => ({
    ...mode, id: 'm' + i, pointsLabel: i ? 'Score' : null, pointsMax: i ? 999999 : 1,
    levels: ['a'.repeat(60)], stages: [{ id: 'stage', name: 'Stage' }],
  }));
  assert.doesNotThrow(() => validate({ ...base(), modeRuns: { ...config, modes, paths: ['b'.repeat(60)] } }));
  for (const patch of [
    { label: ' ' }, { pathWord: '' }, { modes: null }, { modes: [] }, { modes: [mode, mode] },
    { modes: [...modes, mode] }, { paths: null }, { paths: ['x'.repeat(61)] }, { paths: [''] },
  ]) assert.throws(() => validate({ ...base(), modeRuns: { ...config, ...patch } }), /modeRuns/);
  for (const patch of [
    { id: '' }, { name: ' ' }, { pointsLabel: 3 }, { pointsLabel: '' }, { levels: {} },
    { levels: [1] }, { levels: ['x'.repeat(61)] }, { stages: null }, { stages: ['stage'] },
    { stages: [{ id: 'stage', name: ' ' }] }, { stages: [{ id: '', name: 'Stage' }] },
    ...[0, -1, 1.5, 1000000, '5', undefined].map(pointsMax => ({ pointsMax })),
  ]) assert.throws(() => validate({ ...game, modeRuns: { ...config, modes: [{ ...mode, ...patch }] } }), /modeRuns/);
});

test('Star Rail enables Universe with the D4 defaults until game data is verified', () => {
  const hsr = games.find(g => g.id === 'hsr');
  assert.ok(hsr.features.includes('mode-runs'));
  const defaults = { pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] };
  assert.deepEqual(hsr.modeRuns, {
    label: 'Universe', pathWord: 'Path', paths: [],
    modes: [
      { id: 'simulated', name: 'Simulated Universe', ...defaults },
      { id: 'divergent', name: 'Divergent Universe', ...defaults },
    ],
  });
});

test('rolls requires a gear schema and validates optional schemas without the feature', () => {
  const slot = { id: 'a', label: 'Alpha' };
  const prop = { id: 'z', label: 'Zed', percent: true, crit: false, sub: true };
  const gear = { piece: 'Piece', pieces: 'Pieces', source: 'manual', maxLevel: 10, slots: [slot], props: [prop], sets: [], steps: null };
  const game = { ...base(), features: ['rolls'] };
  assert.throws(() => validate(game), /gear/);
  assert.doesNotThrow(() => validate({ ...game, gear }));
  const many = (row, length) => Array.from({ length }, (_, i) => ({ ...row, id: 'x' + i }));
  assert.doesNotThrow(() => validate({ ...game, gear: { ...gear, slots: many(slot, 12), props: many(prop, 40) } }));
  assert.doesNotThrow(() => validate({ ...base(), gear: { ...gear, sets: ['Pair'], steps: { 4: { z: [1, 2] } } } }));
  for (const invalid of [
    { piece: ' ' }, { pieces: 1 }, { source: 'other' }, { maxLevel: -1 }, { maxLevel: 2.5 },
    { slots: [] }, { slots: [slot, slot] }, { slots: many(slot, 13) }, { slots: [{ ...slot, label: '' }] },
    { props: null }, { props: [prop, prop] }, { props: many(prop, 41) }, { props: [{ ...prop, id: 2 }] },
    ...['sub', 'crit', 'percent'].map(key => ({ props: [{ ...prop, [key]: 1 }] })),
    { sets: null }, { sets: [''] }, { sets: [42] }, { steps: [] }, { steps: { x: { z: [1] } } },
    { steps: { 4: { other: [1] } } }, { steps: { 4: { z: [] } } }, { steps: { 4: { z: [2, 1] } } },
    { steps: { 4: { z: [NaN] } } }, { steps: { 4: { z: [0] } } },
  ]) assert.throws(() => validate({ ...base(), gear: { ...gear, ...invalid } }), /gear/, JSON.stringify(invalid));
});

test('Genshin rolls match the existing artifact slots and character stats without inferred steps', async () => {
  const { features, gear } = games.find(g => g.id === 'genshin');
  assert.ok(features.includes('rolls'));
  const { slotName } = await import('../src/gear.js');
  const { propName, isPercent, isCrit } = await import('../src/character.js');
  assert.deepEqual([gear.piece, gear.pieces, gear.source, gear.maxLevel, gear.sets, gear.steps],
    ['Artifact', 'Artifacts', 'builds', 20, [], null]);
  assert.deepEqual(gear.slots, ['flower', 'plume', 'sands', 'goblet', 'circlet'].map(id => ({ id, label: slotName(id) })));
  assert.equal(gear.props.length, 19);
  assert.equal(gear.props.filter(p => p.sub).length, 10);
  for (const p of gear.props) {
    assert.notEqual(propName(p.id), 'Unknown');
    assert.equal(p.label, propName(p.id));
    assert.equal(p.percent, isPercent(p.id));
    assert.equal(p.crit, isCrit(p.id));
    assert.equal(p.sub, !/_(HEAL_ADD|.*_ADD_HURT)$/.test(p.id));
  }
});

test('duplicate rank labels and limits are validated independently of pull rarity labels', () => {
  const ranks = { word: 'Star', plural: 'Stars', short: 'S', max: 6 };
  const game = { ...base(), features: ['characters', 'ranks'] };
  assert.throws(() => validate(game), /ranks/);
  for (const max of [1, 12]) assert.doesNotThrow(() => validate({ ...game, ranks: { ...ranks, max } }));
  for (const max of [0, 13, 1.5, '6', null]) assert.throws(() => validate({ ...game, ranks: { ...ranks, max } }), /ranks/);
  for (const key of ['word', 'plural', 'short']) {
    for (const label of ['', '  ', 'a'.repeat(21), 1, undefined]) {
      assert.throws(() => validate({ ...base(), ranks: { ...ranks, [key]: label } }), /ranks/);
    }
  }
});

test('Star Rail and Genshin enable character ranks with their own words', () => {
  for (const [id, word, short] of [['hsr', 'Eidolon', 'E'], ['genshin', 'Constellation', 'C']]) {
    const game = games.find((g) => g.id === id);
    assert.ok(game.features.includes('characters') && game.features.includes('ranks'));
    assert.deepEqual(game.ranks, { word, plural: word + 's', short, max: 6 });
  }
});

test('all games load in the listed order with the new games included', () => {
  assert.deepEqual(games.map((g) => g.id), ['genshin', 'hsr', 'zzz', 'petit-planet', 'nte']);
});

test('livestream config is validated when a game file loads (idea 104)', () => {
  const g = (livestream, patches = { known: [['1.0', '2026-01-01']] }) => ({ ...base(), patches, livestream });
  assert.doesNotThrow(() => validate(g({ known: [{ version: '1.1', date: '2026-02-01', at: '20:00 UTC+8', confirmed: true }] })));
  assert.doesNotThrow(() => validate(g({ known: [] })));
  assert.throws(() => validate(g({ known: [{ version: '1.1', date: '2026-02-31' }] })), /real day/);
  assert.throws(() => validate(g({ known: [{ version: '1.1', date: '2026-02-01', confirmed: true }] })), /needs at/);
  assert.throws(() => validate(g({ known: [{ version: '1.1', date: '2026-02-01', at: 'late' }] })), /at must/);
  assert.throws(() => validate(g({ known: [{ version: 'x', date: '2026-02-01' }] })), /not a version/);
  assert.throws(() => validate(g('soon')), /array/);
  assert.throws(() => validate({ ...base(), livestream: { known: [] } }), /needs patches/);
});

test('Petit Planet and NTE are tracked by their game process, not the launcher', () => {
  const by = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.deepEqual(by['petit-planet'].processes, ['PetitPlanet.exe']);
  assert.deepEqual(by.nte.processes, ['HTGame.exe']);
  for (const g of games) for (const p of g.processes) assert.ok(!/launcher|hyp\.exe/i.test(p), `${g.id}: ${p} looks like a launcher`);
});

test('every game gets an icon, art and short name, generated when missing', () => {
  for (const g of games) {
    assert.ok(g.icon && g.art && g.short, g.id);
  }
  const by = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.equal(by.genshin.icon, 'icons/genshin.png', 'real icons are kept');
  const made = withDefaults({ ...base(), name: 'Neverness to Everness', accent: '#E6007E' });
  assert.match(made.icon, /^data:image\/svg\+xml,/);
  assert.match(made.art, /^data:image\/svg\+xml,/);
  assert.match(decodeURIComponent(made.icon), /#E6007E/);
});

test('NTE and Petit Planet use real art, not the generated placeholder', () => {
  const by = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.equal(by.nte.icon, 'icons/nte.png');
  assert.equal(by.nte.art, 'nte-hero.jpg');
  assert.equal(by['petit-planet'].icon, 'icons/petit-planet.png');
  assert.equal(by['petit-planet'].art, 'petit-planet-hero.jpg');
});

test('every icon and banner a game points to exists in public/', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const g of games) {
    for (const f of [g.icon, g.art]) {
      if (f.startsWith('data:')) continue;
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', f)), `${g.id}: public/${f} is missing`);
    }
  }
});

test('initials for generated icons', () => {
  assert.equal(initials('Neverness to Everness'), 'NE');
  assert.equal(initials('Petit Planet'), 'PP');
  assert.equal(initials('Honkai: Star Rail'), 'HR');
  assert.equal(initials('Genshin'), 'GE');
});

test('generated images escape the name', () => {
  const g = withDefaults({ ...base(), name: 'A <b> & "C"' });
  const svg = decodeURIComponent(g.icon);
  assert.ok(!svg.includes('<b>'));
  assert.equal(g.short, g.name);
});

test('validate accepts a minimal game and the optional fields', () => {
  assert.doesNotThrow(() => validate(base()));
  assert.doesNotThrow(() => validate({ ...base(), patches: { open: '09:00 UTC+8', known: [['1.0', '2026-12-04']] } }));
  assert.doesNotThrow(() => validate({ ...base(), resets: [{ name: 'A', every: 14, from: '2026-12-18', until: '2026-12-18', at: '04:00 UTC+1' }, { name: 'B', every: 14, from: '2026-12-18', until: '2027-03-01', at: '04:00 UTC+1' }] }));
  assert.doesNotThrow(() => validate({ ...base(), resets: [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }, { name: 'B', every: 14, from: '2026-12-18', at: '04:00 UTC-5' }] }));
});

test('validate accepts the known genres and the shipped games declare one', () => {
  for (const genre of games.GENRES) assert.doesNotThrow(() => validate({ ...base(), genre }));
  for (const g of load()) assert.ok(games.GENRES.includes(g.genre), g.id);
});

test('validate rejects broken game files with a clear message', () => {
  const bad = [
    [{ ...base(), id: 'Bad Id' }, /id/],
    [{ ...base(), name: '' }, /name/],
    [{ ...base(), processes: [] }, /processes/],
    [{ ...base(), processes: ['C:\\Games\\X.exe'] }, /processes/],
    [{ ...base(), processes: ['x'] }, /processes/],
    [{ ...base(), accent: 'pink' }, /accent/],
    [{ ...base(), features: ['quests'] }, /features/],
    [{ ...base(), genre: 'moba' }, /genre/],
    [{ ...base(), patches: { known: [] } }, /known/],
    [{ ...base(), patches: { known: [['1.0', '04.12.2026']] } }, /bad patch/],
    [{ ...base(), patches: { known: [['1.1', '2026-12-04'], ['1.0', '2026-11-01']] } }, /date order/],
    [{ ...base(), patches: { cycle: 0, known: [['1.0', '2026-12-04']] } }, /cycle/],
    [{ ...base(), patches: { open: '9am', known: [['1.0', '2026-12-04']] } }, /open/],
    [{ ...base(), resets: [{ name: 'A', at: '04:00 UTC+1' }] }, /monthly/],
    [{ ...base(), resets: [{ name: 'A', monthly: 31, at: '04:00 UTC+1' }] }, /monthly/],
    [{ ...base(), resets: [{ name: 'A', monthly: 1, every: 7, from: '2026-01-01', at: '04:00 UTC+1' }] }, /either/],
    [{ ...base(), resets: [{ name: 'A', monthly: 1 }] }, /at/],
    [{ ...base(), resets: [{ name: 'A', every: 14, from: '2026-12-18', until: '2026-12-17', at: '04:00 UTC+1' }] }, /until.*before/],
    [{ ...base(), resets: [{ name: 'A', every: 14, from: '2026-12-18', until: '2027-02-30', at: '04:00 UTC+1' }] }, /until.*real date/],
    [{ ...base(), resets: [{ name: 'A', every: 14, from: '2026-12-18', until: 'soon', at: '04:00 UTC+1' }] }, /until.*real date/],
    [{ ...base(), resets: [{ name: 'A', every: 14, from: '2026-12-18', until: 20270101, at: '04:00 UTC+1' }] }, /until.*real date/],
    [null, /not an object/],
  ];
  for (const [g, why] of bad) assert.throws(() => validate(g), why, JSON.stringify(g));
});

test('load refuses a file whose id does not match its name, and duplicates', () => {
  assert.throws(() => load(['genshin', 'genshin']), /twice/);
  assert.throws(() => load(['does-not-exist']), /Cannot find module/);
});

test("features accept 'plan' and reject unknown features", () => {
  assert.doesNotThrow(() => validate({ ...base(), features: ['characters', 'plan'] }));
  assert.throws(() => validate({ ...base(), features: ['plan', 'nope'] }), /features must be among/);
});

test('uidLength must be [min, max] whole digits', () => {
  assert.doesNotThrow(() => validate({ ...base(), uidLength: [9, 10] }));
  for (const u of [[10, 9], [0, 5], ['9', '10'], [9], 9, [9, 30]]) assert.throws(() => validate({ ...base(), uidLength: u }), /uidLength/, JSON.stringify(u));
});

test("features accept 'versions'", () => {
  assert.doesNotThrow(() => validate({ ...base(), features: ['versions'] }));
});

test("features accept 'journal'; tags are validated; real games have a journal", () => {
  assert.doesNotThrow(() => validate({ ...base(), features: ['journal'], tags: ['Story', 'Event'] }));
  for (const tags of [[], 'x', ['a', 'a'], [''], [5], ['x'.repeat(21)], Array.from({ length: 13 }, (_, i) => `t${i}`)])
    assert.throws(() => validate({ ...base(), tags }), /tags must be/);
  assert.ok(games.find((g) => g.id === 'genshin').features.includes('journal'));
  assert.ok(games.find((g) => g.id === 'genshin').tags.includes('Story'));
});

test("feature 'prep' is accepted only with pulls, patches and the plan feature", () => {
  const ok = { ...base(), features: ['characters', 'plan', 'prep'], pulls: { currency: 'Gems', item: 'Wish', banners: [{ id: 'c', name: 'C', hard: 90, soft: 74 }] }, patches: { known: [['1.0', '2026-12-04']] } };
  assert.doesNotThrow(() => validate(ok));
  assert.throws(() => validate({ ...ok, features: ['characters', 'prep'] }), /needs pulls, patches and the plan/);
  assert.throws(() => validate({ ...ok, patches: undefined }), /needs pulls, patches and the plan/);
  assert.throws(() => validate({ ...ok, pulls: undefined }), /needs pulls, patches and the plan/);
});

test('checkin config is validated (spec 129)', () => {
  const ok = { name: 'HoYoLAB daily check-in', url: null, reset: { hour: 0, utcOffset: 8 } };
  assert.doesNotThrow(() => validate({ ...base(), checkin: ok }));
  assert.doesNotThrow(() => validate({ ...base(), checkin: { ...ok, url: 'https://act.hoyolab.com/ys/event/signin-sea-v3/index.html' } }));
  for (const [what, c, re] of [
    ['http', { ...ok, url: 'http://act.hoyolab.com/x' }, /https address/],
    ['other host', { ...ok, url: 'https://example.com/x' }, /https address/],
    ['look-alike host', { ...ok, url: 'https://evilhoyolab.com/x' }, /https address/],
    ['javascript', { ...ok, url: 'javascript:alert(1)' }, /https address/],
    ['empty url', { ...ok, url: '' }, /https address/],
    ['missing name', { ...ok, name: '' }, /name/],
    ['long name', { ...ok, name: 'x'.repeat(61) }, /name/],
    ['bad reset', { ...ok, reset: { hour: 24, utcOffset: 8 } }, /reset/],
    ['not an object', 'x', /object/],
  ]) assert.throws(() => validate({ ...base(), checkin: c }), re, what);
});

test('Genshin, HSR and ZZZ have a check-in with url null until the data check fills it', () => {
  for (const id of ['genshin', 'hsr', 'zzz']) {
    const g = games.find((x) => x.id === id);
    assert.equal(g.checkin.url, null, id);
    assert.deepEqual(g.checkin.reset, { hour: 0, utcOffset: 8 });
  }
  assert.equal(games.filter((g) => g.checkin).length, 3);
});

test('cooldowns config is validated (spec 126)', () => {
  const g = { ...base(), features: ['cooldowns'], checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [{ id: 'bounties', label: 'Bounties' }] } };
  assert.throws(() => validate(g), /feature 'cooldowns' needs cooldowns/);
  assert.doesNotThrow(() => validate({ ...g, cooldowns: [{ id: 'a', name: 'A', hours: [4, 8] }, { id: 'b', name: 'B', checklist: 'bounties' }] }));
  assert.throws(() => validate({ ...g, cooldowns: [{ id: 'a', name: 'A', hours: [0] }] }), /1 to 720/);
  assert.throws(() => validate({ ...g, cooldowns: [{ id: 'a', name: 'A', checklist: 'missing' }] }), /not a weekly checklist item/);
  assert.throws(() => validate({ ...g, cooldowns: [{ id: 'a', name: 'A', hours: [1] }, { id: 'a', name: 'B', hours: [2] }] }), /twice/);
  assert.throws(() => validate({ ...base(), cooldowns: [{ id: 'a', name: 'A', checklist: 'bounties' }] }), /not a weekly checklist item/, 'no checklist at all');
  assert.ok(games.find((x) => x.id === 'genshin').cooldowns.length === 3, 'Genshin declares its cooldowns');
});

test('stamina.checklist must be a daily checklist item of the game (spec 144)', () => {
  const g = (checklist) => ({ ...base(), stamina: { name: 'Resin', max: 200, minutes: 8, checklist }, checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'resin', label: 'Spend resin' }], weekly: [{ id: 'boss', label: 'Boss' }] } });
  assert.doesNotThrow(() => validate(g('resin')));
  assert.throws(() => validate(g('missing')), /stamina\.checklist/);
  assert.throws(() => validate(g('boss')), /stamina\.checklist/);
  assert.throws(() => validate({ ...base(), stamina: { name: 'Resin', max: 200, minutes: 8, checklist: 'resin' } }), /stamina\.checklist/);
  assert.doesNotThrow(() => validate({ ...base(), stamina: { name: 'Resin', max: 200, minutes: 8 } }));
  assert.equal(games.find((x) => x.id === 'genshin').stamina.checklist, 'resin');
});

test('monthly passes use game-specific config and require a checklist', () => {
  assert.deepEqual(games.flatMap(g => g.passes || []).map(p => p.id), ['welkin','supply-pass','membership']);
  assert.throws(() => validate({ ...base(), passes: [{ id: 'p', name: 'Pass' }] }), /pass/i);
});

test('a double drop notice requires a valid reset and is not shipped as sample data', () => {
  const doubleDrops = [{ id: 'xp', name: 'Bonus', source: 'leyline', start: '2026-12-17', end: '2026-12-19', at: '04:00 UTC+1', dailyCap: 3 }];
  assert.throws(() => validate({ ...base(), doubleDrops }), /reset/);
  assert.throws(() => validate({ ...games[0], doubleDrops: [...doubleDrops, ...doubleDrops] }), /doubleDrops/);
  assert.deepEqual(games[0].doubleDrops, []);
});

test('Petit Planet enables named groups and cooldownsText requires both strings', () => {
  const p = games.find(g => g.id === 'petit-planet');
  assert.ok(p.features.includes('cooldowns'));
  assert.deepEqual(p.cooldowns.map(c => c.name), ['Crops', 'Workshop', 'Visitors']);
  for (const cooldownsText of [null, {}, { title: ' ', sub: 'sub' }, { title: 'Title', sub: 2 }]) {
    assert.throws(() => validate({ ...base(), cooldownsText }), /cooldownsText/);
  }
});

// Idea 100: endgameRead
test('validate accepts endgameRead keyed by a resets name, and the shipped Genshin config matches its module slots', async () => {
  const resets = [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }, { name: 'B', monthly: 16, at: '04:00 UTC+1' }];
  assert.doesNotThrow(() => validate({ ...base(), resets, endgameRead: { A: { label: 'Result', depth: 'floor-chamber', starsMax: 36, slots: ['one', 'two'] }, B: { label: 'Other', depth: 'act', starsMax: null } } }));
  const genshin = load().find((g) => g.id === 'genshin');
  await import('./helpers/render.mjs'); // registers the loader hooks that let src modules import JSON
  const { ENDGAME } = await import('../src/games/genshin-endgame.js');
  for (const m of ENDGAME.modes) {
    assert.deepEqual(genshin.endgameRead[m.name].slots, m.halves.map((h) => h.slot), `${m.name} slots are the module's team slots`);
    assert.ok(genshin.resets.some((r) => r.name === m.name));
  }
});

test('validate rejects a broken endgameRead', () => {
  const resets = [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }];
  const ok = { label: 'Result', depth: 'act', starsMax: null };
  for (const [er, re] of [
    [{ Z: ok }, /not a resets name/],
    [{ A: { ...ok, label: '' } }, /label/],
    [{ A: { ...ok, depth: 'time' } }, /depth/],
    [{ A: { ...ok, starsMax: 0 } }, /starsMax/],
    [{ A: { ...ok, starsMax: 100 } }, /starsMax/],
    [{ A: { ...ok, starsMax: 1.5 } }, /starsMax/],
    [{ A: { ...ok, starsMax: undefined } }, /starsMax/],
    [{ A: { ...ok, slots: 'x' } }, /slots/],
    [{ A: { ...ok, slots: ['a b'] } }, /slots/],
    [{}, /endgameRead/],
    [[], /endgameRead/],
    [null, /endgameRead/],
  ]) assert.throws(() => validate({ ...base(), resets, endgameRead: er }), re);
  assert.throws(() => validate({ ...base(), endgameRead: { A: ok } }), /not a resets name/, 'a game without resets');
});

test('daily config is validated when a game file loads (idea 101)', () => {
  const checklist = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'commissions', label: 'Daily commissions' }] };
  const daily = (over = {}) => ({ commissions: { name: 'Daily commissions', label: 'Commission', check: 'commissions' }, pass: { name: 'Battle Pass', label: 'Battle Pass' }, ...over });
  const g = (d) => ({ ...base(), checklist, daily: d });
  assert.doesNotThrow(() => validate(g(daily())));
  assert.doesNotThrow(() => validate(g(daily({ reader: false }))));
  assert.doesNotThrow(() => validate(g(daily({ commissions: { name: 'A', label: 'B' } }))));
  assert.throws(() => validate(g('x')), /object/);
  assert.throws(() => validate(g(daily({ reader: true }))), /reader/);
  assert.throws(() => validate(g(daily({ pass: { name: 'Pass' } }))), /daily.pass needs/);
  assert.throws(() => validate(g(daily({ commissions: undefined }))), /daily.commissions needs/);
  assert.throws(() => validate(g(daily({ commissions: { name: 'A', label: 'B', check: 'nope' } }))), /check must be/);
});

test('Genshin declares daily with the reader off until real screenshots exist', () => {
  const d = games.find((x) => x.id === 'genshin').daily;
  assert.equal(d.reader, false);
  assert.equal(d.commissions.name, 'Daily commissions');
  assert.equal(d.commissions.check, 'commissions');
  assert.equal(d.pass.name, 'Battle Pass');
  assert.equal(games.find((x) => x.id === 'hsr').daily, undefined);
});

test('stamina.reserve is validated: both null or both whole numbers (spec 140)', () => {
  const g = (reserve) => ({ ...base(), stamina: { name: 'Power', max: 300, minutes: 6, reserve } });
  assert.doesNotThrow(() => validate(g({ name: 'Reserve', max: null, minutes: null })));
  assert.doesNotThrow(() => validate(g({ name: 'Reserve', max: 2400, minutes: 18 })));
  assert.doesNotThrow(() => validate({ ...base(), stamina: { name: 'Power', max: 300, minutes: 6 } }));
  for (const r of [{ name: 'R', max: null, minutes: 18 }, { name: 'R', max: 2400, minutes: null }, { name: 'R', max: 2400, minutes: 0 }, { name: 'R', max: 2400, minutes: 601 },
    { name: 'R', max: 0, minutes: 5 }, { name: 'R', max: 100001, minutes: 5 }, { name: 'R', max: 1.5, minutes: 5 }, { max: 2400, minutes: 18 }, { name: '', max: 2400, minutes: 18 }, null]) {
    assert.throws(() => validate(g(r)), /stamina\.reserve/, JSON.stringify(r));
  }
  assert.deepEqual(games.find((x) => x.id === 'hsr').stamina.reserve, { name: 'Reserved Trailblaze Power', max: null, minutes: null });
  assert.equal(games.find((x) => x.id === 'genshin').stamina.reserve, undefined);
  assert.equal(games.find((x) => x.id === 'zzz').stamina.reserve, undefined);
});

test('Wuthering Waves file: gacha, one non-launcher process, unique among shipped games', () => {
  const wuwa = games.withDefaults(validate(require('./fixtures/games/wuwa-unconfirmed.cjs')));
  assert.equal(wuwa.genre, 'gacha');
  assert.deepEqual(wuwa.features, ['journal', 'versions', 'goals']);
  assert.equal(wuwa.processes.length, 1);
  assert.match(wuwa.processes[0], /^[^\\/]+\.exe$/i);
  assert.ok(!/launcher|hyp\.exe/i.test(wuwa.processes[0]));
  for (const g of games) assert.ok(!g.processes.some((p) => p.toLowerCase() === wuwa.processes[0].toLowerCase()), g.id);
  assert.match(decodeURIComponent(wuwa.icon), />WW</);
  assert.equal(initials('Wuthering Waves'), 'WW');
});

// Spec docs/specs/wuwa.md "Hard rule": electron/** is packed, so the shipped file must not hold the
// unconfirmed process name or its read date. Those live in test/fixtures/games/wuwa-unconfirmed.cjs.
test('Wuthering Waves is not shipped while its process name is unconfirmed', () => {
  const path = require('node:path');
  const file = path.join(__dirname, '../electron/games/wuwa.cjs');
  const w = require(file);
  assert.ok(!require('node:fs').readFileSync(file, 'utf8').includes('Client-Win64-Shipping'), 'no unconfirmed exe name in the shipped file');
  assert.equal(w.processes, undefined);
  assert.equal(w.sources, undefined);
  assert.throws(() => validate(w), /processes must be/, 'the file cannot ship until processes is read');
  assert.ok(!games.some((g) => g.id === 'wuwa'));
});

test('sources: every present block has an entry with from and read', () => {
  const ok = { from: 'In-game screen', read: '2026-12-20' };
  const g = (o) => ({ ...base(), sources: { processes: ok }, ...o });
  assert.doesNotThrow(() => validate(g()));
  assert.doesNotThrow(() => validate(base()), 'a game without sources is not checked');
  assert.doesNotThrow(() => validate({ ...base(), stamina: { name: 'S', max: 10, minutes: 5 } }));
  assert.throws(() => validate(g({ stamina: { name: 'S', max: 10, minutes: 5 } })), /sources.stamina is missing/);
  assert.throws(() => validate({ ...base(), sources: {} }), /sources.processes is missing/);
  assert.throws(() => validate(g({ sources: { processes: { ...ok, read: '2026-02-31' } } })), /read must be/);
  assert.throws(() => validate(g({ sources: { processes: { ...ok, read: 'today' } } })), /read must be/);
  assert.throws(() => validate(g({ sources: { processes: { ...ok, from: '' } } })), /from must be/);
  assert.throws(() => validate(g({ sources: { processes: { ...ok, from: 'x'.repeat(201) } } })), /from must be/);
  assert.doesNotThrow(() => validate(g({ sources: { processes: { ...ok, from: 'x'.repeat(200) } } })));
  assert.throws(() => validate(g({ sources: [] })), /must be an object/);
  const fx = require('./fixtures/games/wuwa-unconfirmed.cjs');
  assert.doesNotThrow(() => validate(fx), 'fixture has a source for its process block');
  assert.throws(() => validate({ ...fx, sources: {} }), /sources.processes is missing/);
  const w = require('../electron/games/wuwa.cjs');
  for (const k of ['processes', 'patches', 'checklist', 'stamina', 'pulls', 'resets']) if (w[k] !== undefined) assert.ok(w.sources?.[k], k);
});

test('weeklyBosses config is validated (#151)', () => {
  const wb = (o) => ({ ...base(), weeklyBosses: { name: 'Echo of War', runs: 3, cost: 30, after: 0, unit: 'power', bosses: [{ id: 'a-b', name: 'A B' }], ...o } });
  assert.doesNotThrow(() => validate(wb({})));
  assert.doesNotThrow(() => validate(wb({ runs: null, cost: null, after: null, bosses: null })));
  assert.doesNotThrow(() => validate(wb({ bosses: [] })));
  assert.doesNotThrow(() => validate({ ...base() }));
  for (const g of games.filter((x) => x.weeklyBosses)) assert.doesNotThrow(() => validate(g), g.id);
  assert.throws(() => validate(wb({ runs: 0 })), /runs/);
  assert.throws(() => validate(wb({ runs: 11 })), /runs/);
  assert.throws(() => validate(wb({ runs: 1.5 })), /runs/);
  assert.throws(() => validate(wb({ cost: 0 })), /cost/);
  assert.throws(() => validate(wb({ after: -1 })), /after/);
  assert.throws(() => validate(wb({ after: 1000 })), /after/);
  assert.throws(() => validate(wb({ unit: undefined })), /unit/);
  assert.throws(() => validate(wb({ unit: 'x'.repeat(21) })), /unit/);
  assert.throws(() => validate(wb({ name: '' })), /name/);
  assert.throws(() => validate(wb({ bosses: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] })), /bosses/);
  assert.throws(() => validate(wb({ bosses: [{ id: 'Abc', name: 'A' }] })), /bosses/);
  assert.throws(() => validate(wb({ bosses: [{ id: 'a', name: '' }] })), /bosses/);
  assert.throws(() => validate(wb({ bosses: Array.from({ length: 41 }, (_, i) => ({ id: `b${i}`, name: 'B' })) })), /bosses/);
  assert.doesNotThrow(() => validate(wb({ bosses: Array.from({ length: 40 }, (_, i) => ({ id: `b${i}`, name: 'B' })) })));
  assert.throws(() => validate(wb({ bosses: 'x' })), /bosses/);
  // Same id rule as the stored ticks (electron/weeklybosses.cjs validBoss): a string of 1 to 80 characters.
  assert.throws(() => validate(wb({ bosses: [{ id: 5, name: 'Five' }] })), /bosses/, 'numeric id');
  assert.throws(() => validate(wb({ bosses: [{ id: ['a'], name: 'A' }] })), /bosses/, 'array id coerced to a string');
  assert.throws(() => validate(wb({ bosses: [{ id: 'a'.repeat(81), name: 'A' }] })), /bosses/, 'id over 80 characters');
  assert.doesNotThrow(() => validate(wb({ bosses: [{ id: 'a'.repeat(80), name: 'A' }] })));
  assert.throws(() => validate({ ...base(), weeklyBosses: 'x' }), /object/);
});

test('Genshin and Star Rail carry their weeklyBosses config (#151)', () => {
  const by = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.deepEqual(by.genshin.weeklyBosses, { name: 'Weekly bosses', runs: 3, cost: 30, after: 60, unit: 'resin', bosses: null });
  assert.deepEqual(by.hsr.weeklyBosses, { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power', bosses: [] });
  assert.ok(by.hsr.features.includes('endgame'));
  assert.equal(by.zzz.features.includes('endgame'), false);
  assert.equal(by.nte.features.includes('endgame'), false);
});

test('pulls.pair names two different banners without their own item, and feature pair needs it (#186)', () => {
  const hsr = games.load().find((g) => g.id === 'hsr') || require('../electron/games/hsr.cjs');
  assert.doesNotThrow(() => validate(hsr));
  assert.deepEqual(hsr.pulls.pair, { first: 'character', second: 'weapon' });
  const withPair = (pair, banners = hsr.pulls.banners) => ({ ...hsr, pulls: { ...hsr.pulls, banners, pair } });
  assert.throws(() => validate(withPair({ first: 'character', second: 'nope' })), /pulls\.pair/);
  assert.throws(() => validate(withPair({ first: 'character', second: 'character' })), /pulls\.pair/);
  assert.throws(() => validate(withPair(null)), /pulls\.pair/);
  const extra = { id: 'bangboo', name: 'Bangboo banner', hard: 80, soft: 60, guarantee: true, item: 'Test ticket' };
  assert.doesNotThrow(() => validate(withPair({ first: 'character', second: 'weapon' }, [...hsr.pulls.banners, extra])));
  assert.throws(() => validate(withPair({ first: 'character', second: 'bangboo' }, [...hsr.pulls.banners, extra])), /own pull item/);
  for (const item of ['', '  ', 5]) assert.throws(() => validate(withPair({ first: 'character', second: 'weapon' }, [{ ...hsr.pulls.banners[0], item }, hsr.pulls.banners[1]])), /item/);
  const { pair, ...noPair } = hsr.pulls;
  assert.throws(() => validate({ ...hsr, pulls: noPair }), /feature 'pair' needs pulls\.pair/);
});

test('servers: shape rules, required with checklist or resets, first offset equals the reset offset (spec 194)', () => {
  const EU = { id: 'europe', name: 'Europe', utcOffset: 1 };
  const cl = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }] };
  const { servers, ...bare } = base();
  assert.ok(validate({ ...bare, servers: [EU, { id: 'asia', name: 'Asia', utcOffset: 8 }], checklist: cl }));
  assert.ok(validate(bare), 'a game with neither checklist nor resets needs no servers');
  assert.throws(() => validate({ ...bare, checklist: cl }), /servers needs 1 to 6/);
  assert.throws(() => validate({ ...bare, resets: [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }] }), /servers needs 1 to 6/);
  const bad = [
    [[], /1 to 6/], ['x', /1 to 6/], [Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, name: 'S', utcOffset: 1 })), /1 to 6/],
    [[EU, EU], /different/], [[{ ...EU, id: 'Europe' }], /lowercase/], [[{ ...EU, name: '' }], /1 to 20/], [[{ ...EU, name: 'x'.repeat(21) }], /1 to 20/],
    [[{ ...EU, utcOffset: 15 }], /-12 to 14/], [[{ ...EU, utcOffset: -13 }], /-12 to 14/], [[{ ...EU, utcOffset: 1.5 }], /whole/], [[null], /different/],
    [[{ ...EU, utcOffset: 8 }], /equal checklist.reset/],
  ];
  for (const [servers, why] of bad) assert.throws(() => validate({ ...bare, servers, checklist: cl }), why, JSON.stringify(servers));
  assert.ok(validate({ ...bare, servers: [{ id: 'a', name: 'A', utcOffset: -12 }, { id: 'b', name: 'B', utcOffset: 14 }] }));
});

test('every shipped game with reset data lists the Europe server first', () => {
  for (const g of load()) {
    if (!g.checklist && !g.resets) continue;
    assert.deepEqual(g.servers, [{ id: 'europe', name: 'Europe', utcOffset: 1 }], g.id);
  }
});

test('pulls path, carry and radiance are validated, and the Genshin config passes (spec 173)', () => {
  const { validate } = require('../electron/games/index.cjs');
  const genshin = require('../electron/games/genshin.cjs');
  assert.doesNotThrow(() => validate(genshin));
  const banner = (over) => ({ ...genshin, pulls: { ...genshin.pulls, banners: genshin.pulls.banners.map((b) => (b.id === 'weapon' ? { ...b, ...over } : b)) } });
  const path = genshin.pulls.banners[1].path;
  for (const bad of [null, { ...path, name: '' }, { ...path, points: 2 }, { ...path, max: 0 }, { ...path, max: 1.5 }, { ...path, max: undefined }]) assert.throws(() => validate(banner({ path: bad })), /path/);
  for (const bad of [null, {}, { pity: 'yes', guarantee: null, path: null }, { pity: true, guarantee: false }]) assert.throws(() => validate(banner({ carry: bad })), /carry/);
  for (const bad of [null, { name: '', banner: 'character' }, { name: 'R', banner: 'nope' }]) assert.throws(() => validate({ ...genshin, pulls: { ...genshin.pulls, radiance: bad } }), /radiance/);
});
