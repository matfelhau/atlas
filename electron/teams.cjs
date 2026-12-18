// Delt rensing av lagdata (Teams-fanen). Brukes av main.cjs (set-teams) og av src/teams.js, så det finnes én implementasjon.
// Lagret form per spill: { <plass>: [4 id-er eller null], ... }. Plassnavnene kommer fra spillmodulen (src/games/), ikke herfra.
const SIZE = 4;
const MAX_KEYS = 8;
const MAX_ID = 64;
const KEY = /^[A-Za-z][A-Za-z0-9]{0,23}$/;

// keys: plassene som gjelder (fra spillmodulen); uten keys brukes gyldige nøkler i dataene selv (main.cjs).
// known: valgfritt Set med id-er som er lov; andre blir null. Samme id kan ikke stå to ganger i ett lag.
function cleanTeams(data, keys = null, known = null) {
  const obj = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  const slots = keys || (obj ? Object.keys(obj).filter((k) => KEY.test(k)).slice(0, MAX_KEYS) : []);
  const out = {};
  for (const k of slots) {
    const raw = obj && Array.isArray(obj[k]) ? obj[k].slice(0, SIZE) : [];
    const seen = new Set();
    out[k] = Array.from({ length: SIZE }, (_, i) => {
      const id = raw[i];
      if (typeof id !== 'string' || !id || id.length > MAX_ID || seen.has(id) || (known && !known.has(id))) return null;
      seen.add(id);
      return id;
    });
  }
  return out;
}

// Svaret til set-teams: ukjent spill eller ikke-objekt gir null (ingenting lagres).
function sanitizeForGame(games, gameId, teams) {
  if (!games.some((g) => g.id === gameId) || !teams || typeof teams !== 'object' || Array.isArray(teams)) return null;
  return cleanTeams(teams);
}

module.exports = { SIZE, MAX_KEYS, MAX_ID, cleanTeams, sanitizeForGame };
