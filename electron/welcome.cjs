// Welcome back: når brukeren sist sa "Mark as caught up" per spill. Delt mellom main (set-welcome) og renderer (src/welcome.js).
// Lagret form (store-nøkkel "welcome"): { [spillId]: caughtUpAt } i ms. Testes i test/welcome.test.cjs.
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const ms = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const ids = (games) => (Array.isArray(games) ? games.map((g) => (typeof g === 'string' ? g : g?.id)).filter((x) => typeof x === 'string') : []);

// Renser lagrede data: ukjente spill, ikke-tall og tidspunkt frem i tid droppes.
function cleanWelcome(raw, games, now = Date.now()) {
  const known = new Set(ids(games));
  const out = {};
  if (!plain(raw)) return out;
  for (const [gameId, at] of Object.entries(raw)) {
    if (known.has(gameId) && ms(at) && at <= now) out[gameId] = at;
  }
  return out;
}

// Neste lagrede objekt etter "Mark as caught up", eller null ved ugyldig input.
function applyWelcome(current, games, gameId, at, now = Date.now()) {
  if (!ids(games).includes(gameId) || !ms(at) || at > now) return null;
  return { ...cleanWelcome(current, games, now), [gameId]: at };
}

module.exports = { cleanWelcome, applyWelcome };
