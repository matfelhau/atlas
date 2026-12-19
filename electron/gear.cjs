// Gear (Genshin › Account › Gear › Artifacts): siste skannede artefakt og hvem den er sett på. Delt mellom main
// (skanneren og set-gear) og renderer (src/gear.js), så validering og signatur finnes ett sted. Testes i test/gear-store.test.cjs.
// Lagret form: { [spillId]: { last, weapons, companions, worn: { [char]: { [slot]: piece } } } }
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
const MAX_COMPANIONS = 200;
const within = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;

function cleanWeapon(w) {
  if (!plain(w) || !id(w.id) || !Number.isSafeInteger(w.weapon) || w.weapon < 1 ||
      !num(w.at) || w.at < 0 || !['manual', 'scan'].includes(w.src)) return null;
  const { weapon, refinement = null, level = null, at, src } = w;
  if (refinement !== null && !within(refinement, 5) || level !== null && !within(level, 90)) return null;
  return { id: w.id, weapon, refinement, level, at, src };
}

function capped(list, limit = MAX_WEAPONS) {
  if (list.length <= limit) return list;
  const newest = new Set([...list].reverse().sort((a, b) => b.at - a.at).slice(0, limit));
  return list.filter(w => newest.has(w));
}

function nextId(list, at, prefix = 'w') {
  const used = new Set(list.map(w => w.id));
  let n = 0;
  while (used.has(prefix + '-' + at + '-' + n)) n++;
  return prefix + '-' + at + '-' + n;
}

const companionFields = c => plain(c) && typeof c.squad === 'boolean' && (c.level === null || within(c.level, 90));
const companionId = n => Number.isSafeInteger(n) && n > 0;
const companionActions = ['addCompanion', 'editCompanion', 'removeCompanion'];

function cleanCompanion(c) {
  if (!companionFields(c) || !id(c.id) || !companionId(c.companion) ||
      !num(c.at) || c.at < 0 || !['manual', 'scan'].includes(c.src)) return null;
  const { id: key, companion, level, squad, at, src } = c;
  return { id: key, companion, level, squad, at, src };
}

function cleanCompanions(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  const unique = new Map();
  for (const row of value) {
    const c = cleanCompanion(row);
    if (!c || ids.has(c.id) || unique.has(c.companion)) continue;
    ids.add(c.id);
    unique.set(c.companion, c);
  }
  return capped([...unique.values()], MAX_COMPANIONS);
}

function validCompanionChange(key, change) {
  if (key === 'removeCompanion') return id(change);
  return companionFields(change) && (key === 'addCompanion' ? companionId(change.companion) : id(change.id));
}

function manualCompanions(list, key, change, at) {
  if (!validCompanionChange(key, change)) return null;
  if (key === 'removeCompanion') {
    const next = list.filter(c => c.id !== change);
    return next.length < list.length ? next : null;
  }
  const fields = { level: change.level, squad: change.squad, at, src: 'manual' };
  if (key === 'editCompanion') {
    const prev = list.find(c => c.id === change.id);
    return prev ? list.map(c => c === prev ? { ...c, ...fields } : c) : null;
  }
  if (list.some(c => c.companion === change.companion)) return null;
  const row = { id: nextId(list, at, 'c'), companion: change.companion, ...fields };
  return capped([...list, row], MAX_COMPANIONS);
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
  const base = gearForWrite(all);
  const entry = base[gameId] || { last: null, weapons: [], worn: {}, companions: [] };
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

// Storage is shared across games. A scanner update has no schemas for the other
// games, so check the structure on reload and the game's rules on every edit.
function cleanWorn(piece, schema) {
  if (!plain(piece) || !num(piece.at) || piece.at < 0 || !['manual', 'scan'].includes(piece.src)) return null;
  const { level = null, rarity = null, main, subs, at, src } = piece;
  if (piece.slot != null && (!id(piece.slot) || (schema && !schema.slots?.some(s => s.id === piece.slot)))) return null;
  if (level !== null && !(Number.isInteger(level) && level >= 0 && (!schema || level <= schema.maxLevel))) return null;
  if (rarity !== null && !(Number.isInteger(rarity) && rarity > 0)) return null;
  const set = typeof piece.set === 'string' ? piece.set.trim() : piece.set ?? null;
  if (set !== null && (typeof set !== 'string' || !set || set.length > 60)) return null;
  if (!Array.isArray(subs) || subs.length > MAX_SUBS) return null;
  const seen = new Set();
  const validStat = (s, sub) => {
    if (!plain(s) || !id(s.prop) || seen.has(s.prop)) return false;
    if (s.value != null && (!num(s.value) || s.value < 0)) return false;
    seen.add(s.prop);
    return !schema || schema.props?.some(p => p.id === s.prop && (!sub || p.sub === true));
  };
  if (!validStat(main, false)) return null;
  const cleaned = [];
  let total = 0;
  for (const sub of subs) {
    if (!validStat(sub, true)) return null;
    const { prop, value = null, rolls = null } = sub;
    if (rolls !== null && !within(rolls, 6)) return null;
    total += rolls ?? 0;
    if (total > 9) return null;
    cleaned.push({ prop, value, rolls });
  }
  return { set, level, rarity, main: { prop: main.prop, value: main.value ?? null }, subs: cleaned, at, src };
}

function cleanSlots(value) {
  const worn = {};
  if (!plain(value)) return worn;
  for (const [char, slots] of Object.entries(value)) {
    if (!id(char) || char === '__proto__' || !plain(slots)) continue;
    const pieces = {};
    for (const [slot, piece] of Object.entries(slots)) {
      if (!id(slot) || slot === '__proto__') continue;
      const clean = cleanWorn(piece);
      if (clean) pieces[slot] = clean;
    }
    if (Object.keys(pieces).length) worn[char] = pieces;
  }
  return worn;
}

// A save must not discard sibling collections owned by other gear features.
// Only cleanGear's validated projection is returned to the renderer.
function gearForWrite(all) {
  const clean = cleanGear(all);
  for (const id of Object.keys(clean)) clean[id] = { ...all[id], ...clean[id] };
  return clean;
}

function cleanGear(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (!id(gameId) || !plain(e)) continue;
    const weapons = Array.isArray(e.weapons) ? e.weapons.map(cleanWeapon).filter(Boolean) : [];
    out[gameId] = {
      last: cleanLast(e.last), weapons: capped([...new Map(weapons.map(w => [w.id, w])).values()]),
      worn: cleanSlots(e.worn), companions: cleanCompanions(e.companions),
    };
  }
  return out;
}

// Samme artefakt (sett, slot, hovedstat, substats, nivå)? Brukes for å se om en karakter fortsatt har den på seg.
const signature = (r) => (r ? JSON.stringify([r.set ?? null, r.slot, r.main?.prop, r.main?.value, (r.subs || []).map((s) => [s.prop, s.value]), r.level ?? null]) : null);

// Apply one change without overwriting the other collections.
// Gir hele det nye objektet, eller null ved ukjent spill, ugyldig artefakt eller eier som ikke er eid.
function applyGear(all, gameIds, gameId, value, owned = [], schema) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !plain(value)) return null;
  if (Object.keys(value).length !== 1) return null;
  const base = gearForWrite(all);
  const entry = base[gameId] || { last: null, weapons: [], worn: {}, companions: [] };
  const key = Object.keys(value)[0];
  if (companionActions.includes(key)) {
    const companions = manualCompanions(entry.companions, key, value[key], Date.now());
    return companions && { ...base, [gameId]: { ...entry, companions } };
  }
  if ('worn' in value) {
    if (schema?.source !== 'manual' || !plain(value.worn)) return null;
    const { char, slot, piece } = value.worn;
    if (!id(char) || char === '__proto__' || !Array.isArray(owned) || !owned.includes(char) ||
        !id(slot) || slot === '__proto__' || !schema.slots?.some(s => s.id === slot)) return null;
    const worn = entry.worn;
    if (piece === null) {
      if (!Object.hasOwn(worn, char) || !Object.hasOwn(worn[char], slot)) return null;
      delete worn[char][slot];
      if (!Object.keys(worn[char]).length) delete worn[char];
    } else {
      if (!plain(piece) || (piece.slot != null && piece.slot !== slot)) return null;
      const clean = cleanWorn({ ...piece, at: Date.now(), src: 'manual' }, schema);
      if (!clean) return null;
      worn[char] = { ...worn[char], [slot]: clean };
    }
    return { ...base, [gameId]: entry };
  }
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
  if (!plain(value) || Object.keys(value).length !== 1 || !Array.isArray(games)) return null;
  const game = games.find(g => g?.id === gameId);
  const key = Object.keys(value)[0];
  if (game?.collectionLevelMax && value[key]?.level > game.collectionLevelMax) return null;
  if (companionActions.includes(key)) {
    return game?.features?.includes('companions') && validCompanionChange(key, value[key]) ? key : null;
  }
  if (key === 'worn') return game?.features?.includes('rolls') && game.gear?.source === 'manual' && plain(value.worn) ? key : null;
  if (!game?.features?.includes('gear')) return null;
  if (key === 'owner' || key === 'removeWeapon') return id(value[key]) ? key : null;
  if (key !== 'addWeapon' && key !== 'editWeapon') return null;
  const w = value[key];
  if (!plain(w) || !within(w.level, 90) || !within(w.refinement, 5)) return null;
  if (key === 'editWeapon') return id(w.id) ? key : null;
  return Number.isSafeInteger(w.weapon) && w.weapon > 0 ? key : null;
}

function rendererChange(all, games, gameId, value, owned) {
  const action = rendererAction(games, gameId, value);
  if (!action) return null;
  const schema = games.find(g => g?.id === gameId).gear;
  const gear = applyGear(all, [gameId], gameId, value, owned, schema);
  const field = companionActions.includes(action) ? 'companions' : action === 'worn' ? 'worn' : 'weapons';
  return gear && { gear, reply: gear[gameId][field] };
}

module.exports = { rendererAction, rendererChange, MAX_WEAPONS, cleanWeapon, upsertWeapon, recordWeapon, sameWeapon,
  MAX_COMPANIONS, cleanCompanion, SLOTS, cleanRelic, cleanLast, cleanWorn, cleanGear, applyGear, recordScan, signature };
