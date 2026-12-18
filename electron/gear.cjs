// Gear (Genshin › Account › Gear › Artifacts): siste skannede artefakt og hvem den er sett på. Delt mellom main
// (skanneren og set-gear) og renderer (src/gear.js), så validering og signatur finnes ett sted. Testes i test/gear-store.test.cjs.
// Lagret form (store-nøkkel "gear"): { [spillId]: { last: { relic, char, at, owner } | null, weapons: [] } }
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

const MAX_WEAPONS = 500;
const within = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;

function cleanWeapon(w) {
  if (!plain(w) || !id(w.id) || !Number.isSafeInteger(w.weapon) || w.weapon < 1 ||
      !num(w.at) || w.at < 0 || !['manual', 'scan'].includes(w.src)) return null;
  const { weapon, refinement = null, level = null, at, src } = w;
  if (refinement !== null && !within(refinement, 5) || level !== null && !within(level, 90)) return null;
  return { id: w.id, weapon, refinement, level, at, src };
}

function capped(list) {
  if (list.length <= MAX_WEAPONS) return list;
  const newest = new Set([...list].reverse().sort((a, b) => b.at - a.at).slice(0, MAX_WEAPONS));
  return list.filter(w => newest.has(w));
}

function nextId(list, at) {
  const used = new Set(list.map(w => w.id));
  let n = 0;
  while (used.has('w-' + at + '-' + n)) n++;
  return 'w-' + at + '-' + n;
}

const sameWeapon = (a, b) => a.weapon === b.weapon && a.level === b.level && a.refinement === b.refinement;

function upsertWeapon(list, read, now) {
  const w = cleanWeapon({ ...read, id: nextId(list, now), src: 'scan', at: now });
  if (!w) return null;
  const match = list.find(x => sameWeapon(x, w));
  if (read.char) return list.filter(x => x !== match);
  if (match) return list.map(x => x === match ? { ...x, at: now } : x);
  const candidates = list.filter(x => x.weapon === w.weapon && x.level <= w.level && x.refinement <= w.refinement);
  if (candidates.length === 1) return list.map(x => x === candidates[0] ? { ...w, id: x.id } : x);
  return capped([...list, w]);
}

function recordWeapon(all, gameIds, gameId, read, now) {
  if (!gameIds?.includes(gameId)) return null;
  const base = cleanGear(all);
  const entry = base[gameId] || { last: null, weapons: [] };
  const weapons = upsertWeapon(entry.weapons, read, now);
  return weapons && { ...base, [gameId]: { ...entry, weapons } };
}

function manualWeapons(list, value, at) {
  if ('removeWeapon' in value) {
    const next = list.filter(w => w.id !== value.removeWeapon);
    return next.length < list.length ? next : null;
  }
  const edit = 'editWeapon' in value;
  const change = edit ? value.editWeapon : value.addWeapon;
  if (!plain(change) || !within(change.refinement, 5) || !within(change.level, 90)) return null;
  const prev = edit && list.find(w => w.id === change.id);
  if (edit && !prev) return null;
  const w = cleanWeapon({ ...change, weapon: prev ? prev.weapon : change.weapon,
    id: prev ? prev.id : nextId(list, at), at, src: 'manual' });
  if (!w) return null;
  return edit ? list.map(x => x === prev ? w : x) : capped([...list, w]);
}

function cleanGear(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (!id(gameId) || !plain(e)) continue;
    const weapons = Array.isArray(e.weapons) ? e.weapons.map(cleanWeapon).filter(Boolean) : [];
    out[gameId] = { last: cleanLast(e.last), weapons: capped([...new Map(weapons.map(w => [w.id, w])).values()]) };
  }
  return out;
}

// Samme artefakt (sett, slot, hovedstat, substats, nivå)? Brukes for å se om en karakter fortsatt har den på seg.
const signature = (r) => (r ? JSON.stringify([r.set ?? null, r.slot, r.main?.prop, r.main?.value, (r.subs || []).map((s) => [s.prop, s.value]), r.level ?? null]) : null);

// Apply one artifact or weapon change without overwriting the other collection.
// Gir hele det nye objektet, eller null ved ukjent spill, ugyldig artefakt eller eier som ikke er eid.
function applyGear(all, gameIds, gameId, value, owned = []) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !plain(value)) return null;
  if (Object.keys(value).length !== 1) return null;
  const base = cleanGear(all);
  const entry = base[gameId] || { last: null, weapons: [] };
  if ('last' in value) {
    const last = cleanLast(value.last);
    if (!last) return null;
    return { ...base, [gameId]: { ...entry, last } };
  }
  if ('owner' in value) {
    const prev = base[gameId]?.last;
    if (!prev || !id(value.owner) || !Array.isArray(owned) || !owned.includes(value.owner)) return null;
    return { ...base, [gameId]: { ...entry, last: { ...prev, owner: value.owner } } };
  }
  const weapons = manualWeapons(entry.weapons, value, Date.now());
  return weapons && { ...base, [gameId]: { ...entry, weapons } };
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

// The scanner alone can write last. Never trust IDs or sources supplied for new copies.
function rendererAction(games, gameId, value) {
  if (!plain(value) || Object.keys(value).length !== 1 || !Array.isArray(games) ||
      !games.some(g => g?.id === gameId && g.features?.includes('gear'))) return null;
  const key = Object.keys(value)[0];
  if (key === 'owner' || key === 'removeWeapon') return id(value[key]) ? key : null;
  if (key !== 'addWeapon' && key !== 'editWeapon') return null;
  const w = value[key];
  if (!plain(w) || !within(w.level, 90) || !within(w.refinement, 5)) return null;
  if (key === 'editWeapon') return id(w.id) ? key : null;
  return Number.isSafeInteger(w.weapon) && w.weapon > 0 ? key : null;
}

function rendererChange(all, games, gameId, value, owned) {
  if (!rendererAction(games, gameId, value)) return null;
  const gear = applyGear(all, [gameId], gameId, value, owned);
  return gear && { gear, reply: gear[gameId].weapons };
}

module.exports = { rendererAction, rendererChange, MAX_WEAPONS, cleanWeapon, upsertWeapon, recordWeapon, sameWeapon, SLOTS, cleanRelic, cleanLast, cleanGear, applyGear, recordScan, signature };
