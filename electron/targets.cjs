// Byggemål: én felles validering for main (set-targets) og renderer (src/targets.js). Testes i test/targets-store.test.cjs.
// Lagret form: { [gameId]: { [charId]: { [stat]: { min?, max? } } } }.

const STAT_KEYS = ['er', 'cr', 'cd', 'atk', 'hp', 'def', 'em'];
const KEYS = new Set(STAT_KEYS);
const MAX_VALUE = 1_000_000;
const MAX_ID = 80;

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const bound = (v) => (num(v) && v >= 0 && v <= MAX_VALUE ? v : null);
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Ett mål { min, max } renset: ugyldige grenser fjernes, min > max forkastes. Null hvis ingenting gjenstår.
function cleanTarget(t) {
  if (!plain(t)) return null;
  const min = bound(t.min), max = bound(t.max);
  if (min == null && max == null) return null;
  if (min != null && max != null && min > max) return null;
  const out = {};
  if (min != null) out.min = min;
  if (max != null) out.max = max;
  return out;
}

// Mål for én karakter: bare kjente stats med gyldige grenser.
function cleanCharTargets(raw) {
  const out = {};
  if (!plain(raw)) return out;
  for (const k of Object.keys(raw)) {
    if (!KEYS.has(k)) continue;
    const t = cleanTarget(raw[k]);
    if (t) out[k] = t;
  }
  return out;
}

// Hele lagrede data for ett spill: { charId: { stat: { min, max } } }. Alt ugyldig droppes.
function cleanTargets(raw) {
  const out = {};
  if (!plain(raw)) return out;
  for (const id of Object.keys(raw)) {
    const t = cleanCharTargets(raw[id]);
    if (Object.keys(t).length) out[id] = t;
  }
  return out;
}

// Lagrer målene for én figur i alle spillmål: ren funksjon, endrer ikke input. Tomt/ugyldig sletter figurens mål.
// Gir null når charId er ugyldig. Andre figurer og spill røres ikke.
function applyTargets(all, gameId, charId, targets) {
  if (typeof gameId !== 'string' || !gameId || typeof charId !== 'string' || !charId || charId.length > MAX_ID) return null;
  const clean = cleanCharTargets(targets);
  const mine = { ...(plain(all?.[gameId]) ? all[gameId] : {}) };
  if (Object.keys(clean).length) mine[charId] = clean; else delete mine[charId];
  return { ...(plain(all) ? all : {}), [gameId]: mine };
}

module.exports = { STAT_KEYS, MAX_VALUE, bound, cleanTarget, cleanCharTargets, cleanTargets, applyTargets };
