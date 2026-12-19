// Game id sets that must follow the current game list (built-in + custom), never a snapshot taken at startup.
// Pure and shared by main.cjs and the tests.

const ids = (games) => (Array.isArray(games) ? games : []).map((g) => g?.id).filter((id) => typeof id === 'string');

// Ids that stand for the in-memory demo game and are not a real stored game. Tracking preferences on these are never saved,
// otherwise a real game later added with the same name (same id) would inherit the preference.
const demoOnlyIds = (demoIds, storedGames) => {
  const real = new Set(ids(storedGames));
  return new Set((demoIds || []).filter((id) => !real.has(id)));
};

// disabledGames as saved: demo-only ids removed, order kept, duplicates dropped.
function cleanDisabledGames(list, demoIds, storedGames) {
  const drop = demoOnlyIds(demoIds, storedGames);
  return [...new Set(Array.isArray(list) ? list : [])].filter((id) => !drop.has(id));
}

// A game was just added for real: forget any preference saved under its id before it existed.
const forgetDisabled = (list, id) => (Array.isArray(list) ? list : []).filter((x) => x !== id);

module.exports = { ids, demoOnlyIds, cleanDisabledGames, forgetDisabled };
