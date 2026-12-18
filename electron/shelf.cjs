// Game shelf: status per spill (Main, Side, Waiting for patch, On break, Dropped). Delt mellom main (set-shelf) og renderer
// (src/shelf.js), så valideringen finnes ett sted. Testes i test/shelf.test.cjs.
// Lagret form (store-nøkkel "shelf"): { [spillId]: { status, at, until?, kept? } }. Uten oppføring er spillet Main.
// at og kept er ms. until er 'YYYY-MM-DD' og lagres bare for waiting.
const STATUSES = ['main', 'side', 'waiting', 'break', 'dropped'];
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const ms = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const ids = (games) => (Array.isArray(games) ? games.map((g) => (typeof g === 'string' ? g : g?.id)).filter((x) => typeof x === 'string') : []);

// Ett innslag fra { status, until?, kept? } til lagret form, eller null når status eller tall er ugyldige.
function entry(value, at) {
  if (!plain(value) || !STATUSES.includes(value.status) || !ms(at)) return null;
  const out = { status: value.status, at };
  if (value.status === 'waiting' && typeof value.until === 'string' && DAY.test(value.until)) out.until = value.until;
  if (value.kept !== undefined && value.kept !== null) {
    if (!ms(value.kept)) return null;
    out.kept = value.kept;
  }
  return out;
}

// Renser hele lagrede data: ukjente spill, ukjente statuser og ugyldige tall droppes.
function cleanShelf(raw, games) {
  const known = new Set(ids(games));
  const out = {};
  if (!plain(raw)) return out;
  for (const [gameId, e] of Object.entries(raw)) {
    if (!known.has(gameId) || !plain(e)) continue;
    const kept = ms(e.kept) ? e.kept : undefined;
    const clean = entry({ status: e.status, until: e.until, kept }, e.at);
    if (clean) out[gameId] = clean;
  }
  return out;
}

// Neste lagrede objekt etter at brukeren satte status, eller null ved ugyldig input.
// main uten kept fjerner oppføringen (spillet er Main som standard).
function applyShelf(current, games, gameId, value, now) {
  if (!ids(games).includes(gameId)) return null;
  const next = entry(value, now);
  if (!next) return null;
  const out = cleanShelf(current, games);
  if (next.status === 'main' && next.kept === undefined) delete out[gameId];
  else out[gameId] = next;
  return out;
}

module.exports = { STATUSES, cleanShelf, applyShelf };
