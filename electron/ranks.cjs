// One map per game. Keep ranks when a character leaves the roster.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = id => typeof id === 'string' && id.trim() !== '' && !Object.hasOwn(Object.prototype, id);
const validRank = (rank, max) => Number.isInteger(rank) && rank >= 0 && rank <= max;
const validTime = at => Number.isSafeInteger(at) && at >= 0;
const supportsRanks = game => game.features?.includes('ranks') && Number.isInteger(game.ranks?.max);

function cleanRanks(value, max) {
  const out = {};
  if (!record(value)) return out;
  for (const [id, entry] of Object.entries(value)) {
    if (!validId(id) || !record(entry)) continue;
    const { rank, at, src } = entry;
    if (validRank(rank, max) && validTime(at) && (src === 'manual' || src === 'scan')) {
      out[id] = { rank, at, src };
    }
  }
  return out;
}

function read(all, games) {
  const out = {};
  if (!record(all)) return out;
  for (const game of games) {
    if (!supportsRanks(game)) continue;
    const ranks = cleanRanks(all[game.id], game.ranks.max);
    if (Object.keys(ranks).length) out[game.id] = ranks;
  }
  return out;
}

// owned must come from the saved roster for this game, before demo data is added.
function applyRank(all, games, gameId, charId, rank, owned, now = Date.now()) {
  const game = games.find(g => g.id === gameId);
  if (!game || !supportsRanks(game) || !validId(charId) || !Array.isArray(owned) || !owned.includes(charId)) return null;
  if (rank !== null && (!validRank(rank, game.ranks.max) || !validTime(now))) return null;
  const next = read(all, games);
  const ranks = next[gameId] || {};
  if (rank === null) delete ranks[charId];
  else ranks[charId] = { rank, at: now, src: 'manual' };
  if (Object.keys(ranks).length) next[gameId] = ranks;
  else delete next[gameId];
  return next;
}

module.exports = { cleanRanks, read, applyRank };
