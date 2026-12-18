// Stamina (resin m.m.): én felles validering for main (set-stamina) og renderer (src/stamina.js).
// Lagret form: { [gameId]: { value, at } }, der value er lest verdi og at er når den ble lest (ms).
// Testes i test/stamina-store.test.cjs.

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const SKEW = 5 * 60_000; // litt klokkeavvik er greit, men ikke avlesninger fra fremtiden

// Én lagret verdi renset mot spillets tak, eller null hvis den er ugyldig.
function cleanStamina(raw, max, now = Date.now()) {
  if (!plain(raw) || !num(raw.value) || !num(raw.at)) return null;
  if (!Number.isInteger(max) || max <= 0) return null;
  const value = Math.round(raw.value);
  if (value < 0 || value > max) return null;
  if (raw.at <= 0 || raw.at > now + SKEW) return null;
  return { value, at: Math.round(raw.at) };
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
  const clean = cleanStamina(value, g.stamina.max, now);
  if (!clean) return null;
  out[gameId] = clean;
  return out;
}

module.exports = { cleanStamina, applyStamina };
