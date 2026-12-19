const { UNSURE } = require('./scan-confidence.cjs');
const { rosterOf } = require('./scanned.cjs');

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

// Skanneren har lest en rang (patch.rank). Lagrer { rank, at, src: 'scan' } når det ikke finnes noen oppføring, oppføringen er
// skannet, eller rangen er lik eller over en rang som er skrevet inn for hånd. Lavere enn en håndskrevet rang gir 'unsure' og
// lagrer ingenting; det samme gjør en usikker lesing (conf under UNSURE) som er ulik den lagrede (også første lesing). En lik skannet rang gir 'unchanged'.
// games: spillfilene med `characters` (se electron/scanned.cjs). Gir { all, status } eller null (ukjent spill, karakter eller rang over max).
function recordScan(all, games, gameId, charId, rank, conf, now = Date.now()) {
  const game = Array.isArray(games) ? games.find(g => g?.id === gameId) : null;
  const roster = rosterOf(game);
  if (!game || !supportsRanks(game) || !roster || !validId(charId) || !roster.has(charId) || !validRank(rank, game.ranks.max) || !validTime(now)) return null;
  const next = read(all, games);
  const ranks = next[gameId] || {};
  const prev = ranks[charId];
  if (prev && prev.src === 'scan' && prev.rank === rank) return { all, status: 'unchanged' };
  if (prev && prev.src === 'manual' && rank < prev.rank) return { all, status: 'unsure' };
  if (Number.isFinite(conf) && conf < UNSURE && (!prev || prev.rank !== rank || prev.src === 'manual')) return { all, status: 'unsure' };
  next[gameId] = { ...ranks, [charId]: { rank, at: now, src: 'scan' } };
  return { all: next, status: 'saved' };
}

module.exports = { cleanRanks, read, applyRank, recordScan };
