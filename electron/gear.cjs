// Gear (Genshin › Account › Gear › Artifacts): siste skannede artefakt og hvem den er sett på. Delt mellom main
// (skanneren og set-gear) og renderer (src/gear.js), så validering og signatur finnes ett sted. Testes i test/gear-store.test.cjs.
// Lagret form (store-nøkkel "gear"): { [spillId]: { last: { relic, char, at, owner } | null } }
// relic er slik scan-parse.cjs gir den: { slot, set, setName, level, rarity, main: {prop, value}, subs: [{prop, value}] }.
// owner er bare et merke brukeren har satt ("Mark as"); uten merke utledes eieren fra den siste skanningen.
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
const MAX_ID = 80;
const MAX_SUBS = 4;
const PROP = /^FIGHT_PROP_[A-Z_]{2,40}$/;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID;
const stat = (s) => (plain(s) && typeof s.prop === 'string' && PROP.test(s.prop) && num(s.value) && Math.abs(s.value) < 1e6 ? { prop: s.prop, value: s.value } : null);

// Renser en artefakt. Gir null når den ikke er brukbar (ukjent slot, uten hovedstat, ugyldig stat).
function cleanRelic(r) {
  if (!plain(r) || !SLOTS.includes(r.slot)) return null;
  const main = stat(r.main);
  if (!main) return null;
  if (!Array.isArray(r.subs) || r.subs.length > MAX_SUBS) return null;
  const subs = r.subs.map(stat);
  if (subs.some((s) => !s)) return null;
  const level = r.level == null ? null : r.level;
  if (level !== null && !(Number.isInteger(level) && level >= 0 && level <= 20)) return null;
  const rarity = r.rarity == null ? null : r.rarity;
  if (rarity !== null && !(Number.isInteger(rarity) && rarity >= 1 && rarity <= 5)) return null;
  const set = r.set == null ? null : r.set;
  if (set !== null && !(Number.isInteger(set) && set > 0)) return null;
  const setName = typeof r.setName === 'string' && r.setName.length <= 80 ? r.setName : null;
  return { slot: r.slot, set, setName: set === null ? null : setName, level, rarity, main, subs };
}

// Renser { relic, char, at, owner }. Gir null når relic er ugyldig. char/owner er id-er eller null.
function cleanLast(l) {
  if (!plain(l)) return null;
  const relic = cleanRelic(l.relic);
  if (!relic || !num(l.at) || l.at < 0) return null;
  return { relic, char: id(l.char) ? l.char : null, at: l.at, owner: id(l.owner) ? l.owner : null };
}

// Hele lagrede data: { spill: { last } }. Alt ugyldig droppes.
function cleanGear(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (!id(gameId) || !plain(e)) continue;
    out[gameId] = { last: cleanLast(e.last) };
  }
  return out;
}

// Samme artefakt (sett, slot, hovedstat, substats, nivå)? Brukes for å se om en karakter fortsatt har den på seg.
const signature = (r) => (r ? JSON.stringify([r.set ?? null, r.slot, r.main?.prop, r.main?.value, (r.subs || []).map((s) => [s.prop, s.value]), r.level ?? null]) : null);

// Setter siste skanning ({ last }) eller bare eier ({ owner }, må stå i owned). Ren funksjon, endrer ikke input.
// Gir hele det nye objektet, eller null ved ukjent spill, ugyldig artefakt eller eier som ikke er eid.
function applyGear(all, gameIds, gameId, value, owned = []) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !plain(value)) return null;
  const base = cleanGear(all);
  if ('last' in value) {
    const last = cleanLast(value.last);
    if (!last) return null;
    return { ...base, [gameId]: { last } };
  }
  if ('owner' in value) {
    const prev = base[gameId]?.last;
    if (!prev || !id(value.owner) || !Array.isArray(owned) || !owned.includes(value.owner)) return null;
    return { ...base, [gameId]: { last: { ...prev, owner: value.owner } } };
  }
  return null;
}

// Skanneren har lest en artefakt (result fra parseScan). Samme artefakt på samme karakter beholder eier-merket;
// en ny skanning nullstiller det. Gir null når resultatet ikke har en gyldig artefakt.
function recordScan(all, gameIds, gameId, result, now) {
  const relic = cleanRelic(result?.patch?.relic);
  if (!relic) return null;
  const char = id(result.char) ? result.char : null;
  const prev = cleanGear(all)[gameId]?.last;
  const keep = prev && prev.char === char && signature(prev.relic) === signature(relic) ? prev.owner : null;
  return applyGear(all, gameIds, gameId, { last: { relic, char, at: now, owner: keep } });
}

module.exports = { SLOTS, cleanRelic, cleanLast, cleanGear, applyGear, recordScan, signature };
