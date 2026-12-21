// Rene hjelpere for spillmodulene (testes i test/game-modules.test.mjs). MODULES ligger i ./index.js.

// Hvilke felt en modul må ha for hver "feature" i electron/games/.
const NEEDS = { 'mode-runs': [], gaps: ['characters', 'loadDetails', 'roles', 'elements'], story: ['characters', 'find', 'story'], characters: ['characters', 'find'], ranks: ['characters', 'find'], banners: ['characters'], teams: ['characters', 'teams'], plan: ['characters', 'loadDetails', 'plan'], events: ['events'], savings: ['characters'], prep: ['characters', 'loadDetails', 'plan'], journal: [], gallery: [], versions: [], codex: ['characters', 'find', 'codex'], records: ['characters', 'loadDetails', 'records'], goals: [], achievements: ['codex'], odds: [], endgame: ['characters', 'loadDetails', 'plan'], gear: ['characters', 'loadDetails'], artifacts: ['characters', 'loadDetails'], companions: ['loadDetails', 'gear'], rolls: ['characters', 'find'], realm: [], waste: [], scanner: [], cooldowns: [], 'patch-changes': ['characters', 'find', 'patchChanges'], exploration: [], bag: ['characters', 'loadDetails', 'plan'], homes: [], collections: [], 'season-board': [], pair: [] };
// Features som bare trenger data på selve spillet (ingen modul i src/games/): Versions trenger patchdatoer.
const GAME_ONLY = { 'mode-runs': (g) => !!g.modeRuns?.modes?.length, versions: (g) => !!g.patches?.known?.length, realm: (g) => !!g.realm, waste: (g) => !!g.stamina, cooldowns: (g) => !!g.cooldowns?.length, collections: (g) => !!g.collections?.categories?.length, exploration: (g) => !!g.exploration?.kinds?.length };

// Features et spill også får fra selve spillfilen, uten modul: Endgame kan vise ukentlige bosser eller resultater.
const GAME_ALSO = { endgame: (g) => !!g.weeklyBosses || !!g.endgameRead };

// Fanene et spill faktisk kan vise: en feature uten modul (eller med mangelfull modul) skjules
// i stedet for å krasje siden.
export function features(game, modules) {
  const mod = modules[game.id];
  return (game.features || []).filter((f) => NEEDS[f] && (f !== 'companions' || mod?.gear?.companion) && (GAME_ONLY[f] ? GAME_ONLY[f](game) : NEEDS[f].every((k) => mod?.[k]) || GAME_ALSO[f]?.(game)));
}

// Karakterer per spill, for søket: [{ game, characters, label }].
export function characterGroups(games, modules) {
  return games.filter((g) => features(g, modules).includes('characters'))
    .map((g) => ({ game: g, characters: modules[g.id].characters, label: modules[g.id].label || ((n) => n) }));
}

// id -> navn for alle karakterer i ett spill (wishlist i "Coming up").
export function characterNames(id, modules) {
  return Object.fromEntries((modules[id]?.characters || []).map((c) => [c.id, c.name]));
}
