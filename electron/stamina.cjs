// Stamina (resin m.m.): én felles validering for main (set-stamina) og renderer (src/stamina.js).
// Lagret form: { [gameId]: { value, at, reserve? } }, der value er lest verdi og at er når den ble lest (ms).
// reserve (spec 140) er reservepoolen lest samtidig, bare for spill med stamina.reserve i spillfilen.
// Testes i test/stamina-store.test.cjs.

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const SKEW = 5 * 60_000; // litt klokkeavvik er greit, men ikke avlesninger fra fremtiden

const RESERVE_LIMIT = 100000; // øvre grense mens reserve.max er null (ukjent)
const OVER_CAP_LIMIT = 9999; // spill med reserve: stamina over taket beholdes som skrevet, opp til dette (M39)

// Én lagret verdi renset mot spillets tak, eller null hvis den er ugyldig.
// reserve er spillets stamina.reserve-konfig eller null. Uten konfig kommer aldri en reserve-nøkkel ut.
function cleanStamina(raw, max, now = Date.now(), reserve = null) {
  if (!plain(raw) || !num(raw.value) || !num(raw.at)) return null;
  if (!Number.isInteger(max) || max <= 0) return null;
  const value = Math.round(raw.value);
  if (value < 0 || value > (reserve ? OVER_CAP_LIMIT : max)) return null;
  if (raw.at <= 0 || raw.at > now + SKEW) return null;
  const out = { value, at: Math.round(raw.at) };
  if (!reserve || raw.reserve === undefined || raw.reserve === null) return out;
  if (!num(raw.reserve)) return null;
  const r = Math.round(raw.reserve);
  const cap = reserve.max ?? RESERVE_LIMIT;
  if (r < 0 || r > cap) return null;
  return { ...out, reserve: r };
}

// Setter eller fjerner (value null/undefined) stamina for ett spill. Ren funksjon, endrer ikke input.
// games er spilloppføringene med `stamina`-konfig. Gir null for ukjent spill, spill uten stamina eller ugyldig verdi.
function applyStamina(all, games, gameId, value, now = Date.now()) {
  const g = Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null;
  if (typeof gameId !== 'string' || !g || !g.stamina) return null;
  const out = { ...(plain(all) ? all : {}) };
  if (value === null || value === undefined) {
    delete out[gameId];
    return out;
  }
  const clean = cleanStamina(value, g.stamina.max, now, g.stamina.reserve || null);
  if (!clean) return null;
  out[gameId] = clean;
  return out;
}

module.exports = { cleanStamina, applyStamina };
