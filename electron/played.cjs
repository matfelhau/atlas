// Played log (Records › Played log): spill du spiller til ende, med status, sluttdag og egen vurdering. Delt mellom main
// (set-played) og renderer (src/played.js). Testes i test/played.test.cjs.
// Lagret form (store-nøkkel "played"): { [spillId]: { status, finishedOn, rating, at } }
const STATUSES = ['playing', 'finished', 'backlog'];
const KEYS = ['status', 'finishedOn', 'rating', 'at'];
const MAX_ID = 80;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const idOk = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID;

// "YYYY-MM-DD" som er en ekte kalenderdag.
function validDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
const validRating = (r) => Number.isInteger(r) && r >= 1 && r <= 5;

// Renser én oppføring. Gir null når statusen er ugyldig; ugyldig dato og vurdering blir null.
function cleanEntry(e) {
  if (!plain(e) || !STATUSES.includes(e.status)) return null;
  return {
    status: e.status,
    finishedOn: validDay(e.finishedOn) ? e.finishedOn : null,
    rating: validRating(e.rating) ? e.rating : null,
    at: num(e.at) && e.at >= 0 ? e.at : 0,
  };
}

// games: [{ id }] eller [id]. Uten games beholdes alle spill-id-er (main lagrer oppføringer for spill som er borte).
function cleanPlayed(raw, games) {
  const out = {};
  if (!plain(raw)) return out;
  const ids = games ? new Set(games.map((g) => (typeof g === 'string' ? g : g?.id))) : null;
  for (const [gameId, e] of Object.entries(raw)) {
    if (!idOk(gameId) || (ids && !ids.has(gameId))) continue;
    const c = cleanEntry(e);
    if (c) out[gameId] = c;
  }
  return out;
}

// Gir ny samling, eller null når endringen avvises. value === null fjerner oppføringen.
// value: { status?, finishedOn?, rating?, at? }. En ny oppføring trenger status.
// Settes status til finished uten sluttdag, brukes today. today: 'YYYY-MM-DD'.
function applyPlayed(current, games, gameId, value, today) {
  const ids = games.map((g) => (typeof g === 'string' ? g : g?.id));
  if (!ids.includes(gameId)) return null;
  const base = cleanPlayed(current);
  if (value === null) {
    const { [gameId]: _gone, ...rest } = base;
    return rest;
  }
  if (!plain(value) || Object.keys(value).some((k) => !KEYS.includes(k))) return null;
  const prev = base[gameId];
  const next = { status: prev?.status, finishedOn: prev?.finishedOn ?? null, rating: prev?.rating ?? null, at: prev?.at ?? (num(value.at) && value.at >= 0 ? value.at : 0) };
  if ('status' in value) {
    if (!STATUSES.includes(value.status)) return null;
    next.status = value.status;
  }
  if (!STATUSES.includes(next.status)) return null;
  if ('finishedOn' in value) {
    if (value.finishedOn !== null && (!validDay(value.finishedOn) || (validDay(today) && value.finishedOn > today))) return null;
    next.finishedOn = value.finishedOn;
  } else if (next.status === 'finished' && !next.finishedOn && validDay(today)) {
    next.finishedOn = today;
  }
  if ('rating' in value) {
    if (value.rating !== null && !validRating(value.rating)) return null;
    next.rating = value.rating;
  }
  return { ...base, [gameId]: next };
}

module.exports = { STATUSES, cleanPlayed, applyPlayed, validDay };
