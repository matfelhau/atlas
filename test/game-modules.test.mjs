import { test } from 'node:test';
import assert from 'node:assert/strict';
import { features, characterGroups, characterNames } from '../src/games/registry.js';
import { slotKeys, currentSeason } from '../src/teams.js';
import { resonanceTags, TEAMS } from '../src/games/genshin-teams.js';

const furina = { id: 'furina', name: 'Furina' };
const modules = { genshin: { characters: [furina], find: () => furina, label: (n) => n.toUpperCase() } };
const genshin = { id: 'genshin', name: 'Genshin Impact', features: ['characters', 'banners'] };
const nte = { id: 'nte', name: 'Neverness to Everness', features: [] };

test('mode runs require a configured mode but no character module', () => {
  const game = { id: 'sample', features: ['mode-runs'] };
  assert.deepEqual(features(game, {}), []);
  assert.deepEqual(features({ ...game, modeRuns: { modes: [] } }, {}), []);
  const modeRuns = { modes: [{ id: 'alpha' }] };
  assert.deepEqual(features({ ...game, modeRuns }, {}), ['mode-runs']);
  assert.deepEqual(features({ ...game, features: [], modeRuns }, {}), []);
});

test('rolls requires characters and lookup but no build details', () => {
  const game = { ...genshin, features: ['gear', 'rolls'] };
  assert.deepEqual(features(game, modules), ['rolls']);
  for (const mod of [{ characters: [furina] }, { find: () => furina }]) {
    assert.deepEqual(features(game, { genshin: mod }), []);
  }
});

test('ranks requires both a character list and lookup, without build details', () => {
  const game = { id: 'example', features: ['ranks'] };
  for (const example of [{ characters: [furina] }, { find: () => furina }]) {
    assert.deepEqual(features(game, { example }), []);
  }
  assert.deepEqual(features(game, { example: modules.genshin }), ['ranks']);
});

test('the registered Star Rail roster has unique ids and resolves every character', async () => {
  await import('./helpers/render.mjs');
  const { gameModule, features: enabled } = await import('../src/games/index.js');
  const mod = gameModule('hsr');
  assert.deepEqual(enabled({ id: 'hsr', features: ['characters', 'ranks'] }), ['characters', 'ranks']);
  assert.ok(mod.characters.length > 0);
  assert.equal(new Set(mod.characters.map((c) => c.id)).size, mod.characters.length);
  for (const c of mod.characters) assert.equal(mod.find(c.id)?.name, c.name);
});

test('story needs the character module and checked data', () => {
  const game = { ...genshin, features: ['story'] };
  assert.deepEqual(features(game, modules), []);
  assert.deepEqual(features(game, { genshin: { ...modules.genshin, story: { quests: [] } } }), ['story']);
  assert.deepEqual(features(game, { genshin: { story: {} } }), []);
});

test('features keeps only tabs the game has a module for', () => {
  assert.deepEqual(features(genshin, modules), ['characters', 'banners']);
  assert.deepEqual(features(nte, modules), []);
  // Et spill som ber om karakterfanen uten modul får ingen fane i stedet for en side som krasjer.
  assert.deepEqual(features({ id: 'petit-planet', features: ['characters'] }, modules), []);
  // Mangelfull modul (uten find) gir ingen karakterfane, men bannere kan fortsatt vises.
  assert.deepEqual(features(genshin, { genshin: { characters: [furina] } }), ['banners']);
  // Ukjente features og manglende liste ignoreres.
  assert.deepEqual(features({ id: 'genshin', features: ['nope'] }, modules), []);
  assert.deepEqual(features({ id: 'genshin' }, modules), []);
});

test('collections needs a category list on the game config, not a module', () => {
  const cfg = { collections: { categories: [{ id: 'a', label: 'A' }] } };
  assert.deepEqual(features({ id: 'petit-planet', features: ['collections'], ...cfg }, modules), ['collections']);
  assert.deepEqual(features({ id: 'petit-planet', features: ['collections'], collections: { categories: [] } }, modules), []);
  assert.deepEqual(features({ id: 'petit-planet', features: ['collections'] }, modules), []);
  assert.deepEqual(features(genshin, modules).includes('collections'), false);
});

test('characterGroups has one group per game with characters', () => {
  const groups = characterGroups([genshin, nte], modules);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].game, genshin);
  assert.deepEqual(groups[0].characters, [furina]);
  assert.equal(groups[0].label('a'), 'A');
  const plain = characterGroups([genshin], { genshin: { characters: [furina], find: () => null } });
  assert.equal(plain[0].label('Furina'), 'Furina', 'label falls back to the full name');
});

test('characterNames maps ids to names, empty for games without characters', () => {
  assert.deepEqual(characterNames('genshin', modules), { furina: 'Furina' });
  assert.deepEqual(characterNames('nte', modules), {});
});

test('game achievements need a codex for the regions', () => {
  const game = { ...genshin, features: ['achievements'] };
  assert.deepEqual(features(game, modules), []);
  assert.deepEqual(features(game, { genshin: { codex: { regions: [] } } }), ['achievements']);
});

test('teams tab needs both a characters module and a teams config', () => {
  const g = { id: 'genshin', features: ['characters', 'teams'] };
  const cfg = { groups: [{ title: 'T', slots: [{ key: 'a', title: 'A' }] }] };
  assert.deepEqual(features(g, modules), ['characters']); // ingen teams-konfig: fanen skjules
  assert.deepEqual(features(g, {}), []); // ingen modul i det hele tatt
  assert.deepEqual(features(g, { genshin: { ...modules.genshin, teams: cfg } }), ['characters', 'teams']);
  assert.deepEqual(features(g, { genshin: { teams: cfg } }), [], 'teams without characters is hidden too');
});

test('the genshin module carries the Genshin team modes, resonance and theater seasons', () => {
  // Samme felt som MODULES.genshin i src/games/index.js.
  const mod = { ...modules.genshin, teams: TEAMS, elements: [['Pyro'], ['Hydro'], ['Anemo'], ['Electro'], ['Dendro'], ['Cryo'], ['Geo']] };
  assert.deepEqual(features({ id: 'genshin', features: ['teams'] }, { genshin: mod }), ['teams']);
  assert.deepEqual(mod.teams.groups.map((g) => g.title), ['Spiral Abyss', 'Imaginarium Theater', 'Overworld']);
  assert.deepEqual(slotKeys(mod.teams), ['abyssA', 'abyssB', 'theater', 'overworld']);
  const [abyss, theater] = mod.teams.groups;
  assert.equal(abyss.unique, true);
  // Sesongene: i datorekkefølge, med kjente elementer.
  const known = mod.elements.map(([e]) => e);
  const starts = theater.seasons.map((s) => s.start);
  assert.deepEqual(starts, [...starts].sort());
  assert.equal(new Set(starts).size, starts.length);
  for (const s of theater.seasons) assert.ok(s.elements.length && s.elements.every((e) => known.includes(e)), JSON.stringify(s));
  // Ingen ekte sesongdata ennå: ingen sesong, så ingenting flagges.
  assert.equal(currentSeason(theater.seasons, Date.parse('2026-12-17T12:00:00Z')), null);
  // Resonans.
  assert.deepEqual(mod.teams.tags(['Pyro', 'Pyro', 'Hydro', 'Cryo']), ['Pyro resonance']);
  assert.deepEqual(mod.teams.tags(['Pyro', 'Pyro', 'Hydro', 'Hydro']), ['Pyro resonance', 'Hydro resonance']);
  assert.deepEqual(mod.teams.tags(['Pyro', 'Hydro', 'Cryo', 'Geo']), ['Protective Canopy']);
  assert.deepEqual(resonanceTags(['Pyro', 'Hydro', 'Cryo']), []);
  assert.deepEqual(resonanceTags(undefined), []);
  assert.deepEqual(resonanceTags([null, null, 'Geo', 'Geo']), ['Geo resonance']);
});

test('plan tab needs characters, loadDetails and a plan config', () => {
  const g = { id: 'genshin', features: ['characters', 'plan'] };
  const plan = { unit: 'resin', perDay: 160, weekdays: [], kinds: [], stepCost: () => ({ resin: 0, days: null }), finishDates: () => [] };
  const full = { ...modules.genshin, loadDetails: async () => ({}), plan };
  assert.deepEqual(features(g, { genshin: full }), ['characters', 'plan']);
  assert.deepEqual(features(g, modules), ['characters'], 'no module fields: plan hidden');
  assert.deepEqual(features(g, { genshin: { ...full, plan: undefined } }), ['characters']);
  assert.deepEqual(features(g, { genshin: { ...full, loadDetails: undefined } }), ['characters']);
  assert.deepEqual(features(g, {}), [], 'no module at all');
});

test('savings tab needs a characters module and is hidden without one', () => {
  const g = { id: 'genshin', features: ['characters', 'savings'] };
  assert.deepEqual(features(g, modules), ['characters', 'savings']);
  assert.deepEqual(features(g, { genshin: { find: modules.genshin.find } }), [], 'no characters: both hidden');
  assert.deepEqual(features(g, {}), []);
});

test('prep tab needs characters, loadDetails and a plan config, like plan', () => {
  const g = { id: 'genshin', features: ['characters', 'prep'] };
  const plan = { unit: 'resin', perDay: 160, weekdays: [], kinds: [], stepCost: () => ({ resin: 0, days: null }), finishDates: () => [] };
  const full = { ...modules.genshin, loadDetails: async () => ({}), plan };
  assert.deepEqual(features(g, { genshin: full }), ['characters', 'prep']);
  assert.deepEqual(features(g, modules), ['characters'], 'no module fields: prep hidden');
  assert.deepEqual(features(g, { genshin: { ...full, plan: undefined } }), ['characters']);
  assert.deepEqual(features(g, {}), []);
});

test('endgame also shows for a game with weeklyBosses and no module (#151)', async () => {
  const games = (await import('node:module')).createRequire(import.meta.url)('../electron/games/index.cjs');
  const g = { id: 'hsr', features: ['endgame'], weeklyBosses: { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power', bosses: [] } };
  assert.deepEqual(features(g, {}), ['endgame']);
  assert.deepEqual(features({ id: 'hsr', features: ['endgame'] }, {}), [], 'no weeklyBosses and no module');
  assert.deepEqual(features({ ...g, features: [] }, {}), [], 'a game must list the feature');
  assert.ok(features(games.find((x) => x.id === 'hsr'), {}).includes('endgame'));
  assert.equal(features(games.find((x) => x.id === 'zzz'), {}).includes('endgame'), false);
  assert.equal(features(games.find((x) => x.id === 'nte'), {}).includes('endgame'), false);
});

test('endgame needs characters and loadDetails, and every ENDGAME mode is a reset in the game file', async () => {
  await import('./helpers/render.mjs'); // registers the JSON loader used by the game modules
  const { ENDGAME } = await import('../src/games/genshin-endgame.js');
  const games = (await import('node:module')).createRequire(import.meta.url)('../electron/games/index.cjs');
  const genshin = games.find((g) => g.id === 'genshin');
  assert.ok(genshin.features.includes('endgame'));
  const g = { id: 'genshin', features: ['endgame'] };
  assert.deepEqual(features(g, { genshin: { characters: [furina], loadDetails() {}, plan: {} } }), ['endgame']);
  assert.deepEqual(features(g, { genshin: { characters: [furina], plan: {} } }), []);
  assert.deepEqual(features(g, { genshin: { loadDetails() {}, plan: {} } }), []);
  const resets = genshin.resets.map((r) => r.name);
  for (const m of ENDGAME.modes) assert.ok(resets.includes(m.name), m.name);
  // Slots are the ones the Teams page saves.
  assert.deepEqual(ENDGAME.modes.flatMap((m) => m.halves.map((h) => h.slot)), ['abyssA', 'abyssB', 'theater']);
  assert.ok(slotKeys(TEAMS).includes('abyssA'));
  assert.ok(Array.isArray(ENDGAME.cycles));
  const file = (await import('../src/data/genshin-endgame.json', { with: { type: 'json' } })).default;
  assert.match(file.updated, /^\d{4}-\d{2}-\d{2}$/);
  for (const c of file.cycles) assert.ok(c.source && /^https:\/\//.test(c.source), 'every shipped cycle names an official source URL');
});

test('realm needs only the realm table on the game itself', () => {
  assert.deepEqual(features({ id: 'genshin', features: ['realm'], realm: { ranks: {} } }, {}), ['realm']);
  assert.deepEqual(features({ id: 'genshin', features: ['realm'] }, {}), []);
});

test("waste (idea 118) needs the game's stamina, not a module", () => {
  const res = { name: 'Original Resin', max: 200, minutes: 8 };
  assert.deepEqual(features({ id: 'genshin', features: ['waste'], stamina: res }, {}), ['waste']);
  assert.deepEqual(features({ id: 'hsr', features: ['waste'] }, {}), [], 'no stamina, no wasted resin');
  assert.deepEqual(features({ id: 'hsr', features: [], stamina: res }, {}), [], 'a game must list the feature');
});

test('homes (Home journal) needs no module and is on for Petit Planet only', async () => {
  const games = (await import('node:module')).createRequire(import.meta.url)('../electron/games/index.cjs');
  assert.deepEqual(features({ id: 'x', features: ['homes'] }, {}), ['homes']);
  for (const g of games) assert.equal(features(g, modules).includes('homes') || features(g, {}).includes('homes'), g.id === 'petit-planet', g.id);
  assert.deepEqual(features(games.find((g) => g.id === 'petit-planet'), {}), ['journal', 'goals', 'homes', 'cooldowns', 'collections', 'season-board']);
});

test('patch-changes needs the patchChanges field on the module (idea 98)', () => {
  const g = { id: 'genshin', features: ['characters', 'patch-changes'] };
  const mod = { characters: [furina], find: () => null };
  assert.deepEqual(features(g, { genshin: mod }), ['characters']);
  assert.deepEqual(features(g, { genshin: { ...mod, patchChanges: { updated: null, versions: {} } } }), ['characters', 'patch-changes']);
});

test('feature season-board needs no module and Petit Planet has it', async () => {
  const pp = { id: 'petit-planet', features: ['season-board'] };
  assert.deepEqual(features(pp, {}), ['season-board']);
  const games = (await import('node:module')).createRequire(import.meta.url)('../electron/games/index.cjs');
  assert.ok(games.find((g) => g.id === 'petit-planet').features.includes('season-board'));
  assert.equal(games.filter((g) => g.features.includes('season-board')).length, 1);
});

test('exploration needs kinds in the game config, not a module', () => {
  const game = { id: 'nte', features: ['exploration'], exploration: { kinds: [{ id: 'chests', label: 'Chests' }] } };
  assert.deepEqual(features(game, {}), ['exploration']);
  assert.deepEqual(features({ ...game, exploration: { kinds: [] } }, {}), []);
  assert.deepEqual(features({ ...game, exploration: undefined }, {}), []);
  assert.deepEqual(features({ id: 'genshin', features: ['exploration'] }, {}), []);
});

test('Gallery only requires the game feature and ships for Genshin', async () => {
  const { default: games } = await import('../electron/games/index.cjs');
  assert.deepEqual(games.filter(g => features(g, {}).includes('gallery')).map(g => g.id), ['genshin']);
  assert.equal(games.find(g => g.id === 'genshin').gallery.wishReader, false);
});

test('Gaps uses verified role keys and roster ids, including a populated demo', async () => {
  const { createRequire } = await import('node:module');
  const load = createRequire(import.meta.url);
  const data = load('../src/data/genshin-roles.json');
  const chars = load('../electron/genshin-roster.cjs')(load('../src/data/genshin-characters.json'));
  const { ROLES } = await import('../src/games/genshin-roles.js');
  const { matrix, gapKpis, biggestGaps } = await import('../src/gaps.js');
  const { buildsByChar } = await import('../src/roster.js');
  assert.match(data.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Number.isFinite(Date.parse(data.updated)));
  for (const [id, keys] of Object.entries(data.roles)) {
    assert.ok(chars.some(c => c.id === id), id);
    assert.ok(keys.length >= 1 && keys.length <= 2 && new Set(keys).size === keys.length);
    assert.ok(keys.every(k => ROLES.list.some(([key]) => key === k)));
    assert.deepEqual(ROLES.of(id), keys);
  }
  assert.deepEqual(ROLES.of('missing'), []);
  const g = { ...genshin, features:['gaps'] };
  assert.deepEqual(features(g, modules), []);
  const elements = [...new Set(chars.map(c => c.element).filter(Boolean))].map(e => [e]);
  assert.deepEqual(features(g, { genshin: { characters: chars, elements, roles: ROLES, loadDetails: () => {} } }), ['gaps']);
  const demo = load('../electron/demo.cjs');
  const details = load('../src/data/genshin-details.json');
  const builds = buildsByChar(chars, { chars:demo.BUILDS }, c => details.characters[c.id]);
  const m = matrix(chars, demo.OWNED, builds, ROLES, elements);
  assert.ok(gapKpis(m).filled >= 6);
  assert.ok(biggestGaps(m, ROLES, elements, [], {}, Date.now()).length >= 3);
});

test('companions need both a loader and companion words', () => {
  const game = { id: 'sample', features: ['companions'] };
  const mod = { loadDetails() {}, gear: { companion: { one: 'Pal' } } };
  assert.deepEqual(features(game, { sample: mod }), ['companions']);
  assert.deepEqual(features(game, { sample: { ...mod, gear: {} } }), []);
  assert.deepEqual(features(game, { sample: { gear: mod.gear } }), []);
});

test('the real boss file passes cleanBosses unchanged, with https sources and known kinds (spec 165)', async () => {
  await import('./helpers/render.mjs');
  const { BOSSES } = await import('../src/games/genshin-bosses.js');
  const { cleanBosses } = await import('../src/bosses.js');
  const { ELEMENTS } = await import('../src/games/genshin.js');
  const file = (await import('../src/data/genshin-bosses.json', { with: { type: 'json' } })).default;
  assert.match(file.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(cleanBosses(file.bosses, ELEMENTS.map(([n]) => n)), file.bosses);
  const kinds = BOSSES.kinds.map((k) => k.id);
  assert.deepEqual(kinds, ['weekly', 'world']);
  for (const b of file.bosses) {
    assert.ok(kinds.includes(b.kind), b.id);
    if (b.elements || b.avoid) assert.match(b.source, /^https:\/\//, `${b.id} names an https source`);
  }
  assert.ok(features({ id: 'genshin', features: [] }, { genshin: {} }) !== null);
  const { gameModule } = await import('../src/games/index.js');
  assert.equal(gameModule('genshin').bosses, BOSSES);
});

test('every module bond has a name, level, tab, max 1-99 and close 1 to max - 1', async () => {
  await import('./helpers/render.mjs');
  const { gameModule } = await import('../src/games/index.js');
  const ids = ['genshin', 'hsr', 'zzz'];
  const withBond = ids.map(gameModule).filter((m) => m?.bond);
  assert.ok(withBond.length >= 1);
  for (const m of withBond) assert.equal(typeof m.loadDetails, 'function', 'bond needs loadDetails');
  assert.equal(gameModule('genshin').bond.name, 'Friendship');
  for (const { bond } of withBond) {
    for (const k of ['name', 'level', 'tab']) assert.ok(typeof bond[k] === 'string' && bond[k].trim(), k);
    assert.ok(Number.isInteger(bond.max) && bond.max >= 1 && bond.max <= 99);
    assert.ok(Number.isInteger(bond.close) && bond.close >= 1 && bond.close <= bond.max - 1);
  }
});
