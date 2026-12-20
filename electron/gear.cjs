// Gear (Genshin › Account › Gear › Artifacts): siste skannede artefakt og hvem den er sett på. Delt mellom main
// (skanneren og set-gear) og renderer (src/gear.js), så validering og signatur finnes ett sted. Testes i test/gear-store.test.cjs.
// Lagret form (store-nøkkel "gear"): { [spillId]: { last: { relic, char, at, owner } | null, weapons: [], companions: [], pieces: [{ id, relic, char, at }],
// tracked: [{ id, pinnedAt, seen, base, snaps, wearers, pending, rejected }], runs: [{ at, domain, five, four }], worn: { [char]: { [slot]: piece } } } }. Uten pieces, runs eller worn (eldre filer) leses de som tomme.
// relic er slik scan-parse.cjs gir den: { slot, set, setName, level, rarity, main: {prop, value}, subs: [{prop, value}] }.
// owner er bare et merke brukeren har satt ("Mark as"); uten merke utledes eieren fra den siste skanningen.
const { UNSURE } = require('./scan-confidence.cjs');
const { rosterOf } = require('./scanned.cjs');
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
  const char = id(l.char) ? l.char : null;
  return { relic, char, at: l.at, owner: id(l.owner) ? l.owner : null, ...(l.unknown === true && !char ? { unknown: true } : {}) };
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
  const entry = base[gameId] || EMPTY_ENTRY();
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


const MAX_PIECES = 2500;
const MAX_RUNS = 1000;
const RUN_REPEAT = 15 * 1000; // samme tall to ganger innen så lang tid er samme belønningsskjerm
const MAX_DOMAIN = 60;
const MAX_TILES = 20;
const EMPTY_ENTRY = () => ({ tracked: [], last: null, weapons: [], companions: [], pieces: [], runs: [], worn: {} });

// Kort hash av signaturen (to 32-bit FNV-løp), uten node-moduler siden filen også bygges inn i vinduet.
function hash(str) {
  let a = 0x811c9dc5, b = 0x01000193 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    a = Math.imul(a ^ str.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ str.charCodeAt(str.length - 1 - i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

// Samme artefakt (sett, slot, hovedstat, substats, nivå)? Brukes for å se om en karakter fortsatt har den på seg.
const signature = (r) => (r ? JSON.stringify([r.set ?? null, r.slot, r.main?.prop, r.main?.value, (r.subs || []).map((s) => [s.prop, s.value]), r.level ?? null]) : null);
const pieceId = (relic) => 'p-' + hash(signature(relic));

// Artifact history (#156). A candidate is only a question until the user links it.
const MAX_TRACKED = 20;
const MAX_SNAPS = 6;
const MAX_WEARERS = 10;
const MAX_REJECTED = 20;
const rollLevel = level => Math.floor(level / 4) * 4;
const trackId = (relic, now) => 't-' + hash(signature(relic) + ':' + now);
const time = at => num(at) && at >= 0;
const validChar = char => char === null || id(char);
// A missing wearer is unknown. Explicit null is a confirmed unequipped piece.
const wearer = (char, unknown = false) => unknown && char === null ? { char, unknown: true } : { char };
const newest = t => ({ ...t.base, ...t.snaps.at(-1) });
const snapshot = ({ level, main, subs }, at) => ({ level, main, subs, at });

function historyRelic(raw) {
  const r = cleanRelic(raw);
  if (!r || r.level === null || new Set(r.subs.map(s => s.prop)).size !== r.subs.length) return null;
  return r;
}

function canFollow(prev, next) {
  const a = historyRelic(prev), b = historyRelic(next);
  return !!a && !!b && a.set === b.set && a.slot === b.slot && a.rarity === b.rarity &&
    a.main.prop === b.main.prop && b.level > a.level && b.subs.length >= a.subs.length &&
    a.subs.every(s => b.subs.some(n => n.prop === s.prop && n.value >= s.value));
}

function cleanTracked(t) {
  if (!plain(t) || !id(t.id) || !time(t.pinnedAt) || !time(t.seen) || !plain(t.base)) return null;
  if (!Array.isArray(t.snaps) || !t.snaps.length || t.snaps.length > MAX_SNAPS ||
      !Array.isArray(t.wearers) || !t.wearers.length || t.wearers.length > MAX_WEARERS ||
      !Array.isArray(t.rejected) || t.rejected.length > MAX_REJECTED ||
      !t.rejected.every(s => typeof s === 'string' && s.length && s.length <= 512)) return null;
  const snaps = [];
  let prev = null;
  for (const s of t.snaps) {
    if (!plain(s) || !time(s.at)) return null;
    const r = historyRelic({ ...t.base, level: s.level, main: s.main, subs: s.subs });
    if (!r || (prev && (rollLevel(r.level) <= rollLevel(prev.level) || !canFollow(prev, r)))) return null;
    snaps.push(snapshot(r, s.at));
    prev = r;
  }
  const { set, setName, slot, rarity } = prev;
  const wearers = [];
  for (const w of t.wearers) {
    if (!plain(w) || !validChar(w.char) || !time(w.first) || !time(w.last) || w.last < w.first) return null;
    wearers.push({ ...wearer(w.char, w.unknown === true), first: w.first, last: w.last });
  }
  let pending = null;
  if (t.pending != null) {
    const { relic, char, at } = t.pending;
    if (!validChar(char) || !time(at) || !canFollow(prev, relic)) return null;
    pending = { relic: cleanRelic(relic), ...wearer(char, t.pending.unknown === true), at };
  }
  return { id: t.id, pinnedAt: t.pinnedAt, seen: t.seen, base: { set, setName, slot, rarity },
    snaps, wearers, pending, rejected: [...t.rejected] };
}

function cleanHistory(list) {
  const items = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const t = cleanTracked(raw);
    if (t && !items.some(x => x.id === t.id)) items.push(t);
    if (items.length === MAX_TRACKED) break;
  }
  // A separately followed read may still be pending in an older save.
  const occupied = new Set(items.map(t => signature(newest(t))));
  return items.map(t => t.pending && occupied.has(signature(t.pending.relic)) ? { ...t, pending: null } : t);
}

// Compare the exact displayed read, not just the piece. Keep the existing single string IPC value.
function pendingId(t) {
  if (!t.pending) return null;
  const { relic, char, at } = t.pending;
  return t.id + '|' + JSON.stringify([char, t.pending.unknown === true, at, signature(relic)]);
}

function matchRead(tracked, relic) {
  const r = historyRelic(relic);
  if (!r) return [];
  const sig = signature(r);
  const matches = [];
  for (const t of tracked || []) {
    const prev = newest(t);
    if (signature(prev) === sig) return [{ id: t.id, kind: 'same' }];
    if (!t.rejected.includes(sig) && canFollow(prev, r)) matches.push({ id: t.id, kind: 'similar' });
  }
  return matches;
}

function seenOn(t, char, at, unknown = false) {
  if (at < t.seen) return t;
  const last = t.wearers.at(-1);
  const current = wearer(char, unknown);
  const wearers = last.char === char && last.unknown === current.unknown
    ? [...t.wearers.slice(0, -1), { ...last, last: at }]
    : [...t.wearers, { ...current, first: at, last: at }].slice(-MAX_WEARERS);
  return { ...t, seen: at, wearers };
}

function trackRead(entry, relic, char, now, unknown = false) {
  if (!entry.tracked) return { ...entry, tracked: [] };
  if (!entry.tracked.length || !validChar(char) || !time(now)) return entry;
  const reads = matchRead(entry.tracked, relic);
  if (!reads.length) return entry;
  const matches = new Map(reads.map(m => [m.id, m.kind]));
  const occupied = reads[0].kind === 'same' ? signature(relic) : null;
  const tracked = entry.tracked.map(t => {
    if (occupied && t.pending && signature(t.pending.relic) === occupied) t = { ...t, pending: null };
    const kind = matches.get(t.id);
    if (kind === 'same') return seenOn(t, char, now, unknown);
    if (kind !== 'similar' || (t.pending && t.pending.at > now)) return t;
    return { ...t, pending: { relic: cleanRelic(relic), ...wearer(char, unknown), at: now } };
  });
  return { ...entry, tracked };
}

function changeHistory(tracked, op, now) {
  if ('follow' in op) {
    const r = historyRelic(op.follow);
    const char = op.char === undefined ? null : op.char;
    if (!r || !validChar(char) || tracked.length >= MAX_TRACKED ||
        tracked.some(t => signature(newest(t)) === signature(r))) return null;
    const { set, setName, slot, rarity } = r;
    const sig = signature(r);
    const rest = tracked.map(t => t.pending && signature(t.pending.relic) === sig ? { ...t, pending: null } : t);
    return [...rest, { id: trackId(r, now), pinnedAt: now, seen: now, base: { set, setName, slot, rarity },
      snaps: [snapshot(r, now)], wearers: [{ ...wearer(char, op.char === undefined), first: now, last: now }], pending: null, rejected: [] }];
  }
  const key = Object.keys(op)[0];
  if (typeof op[key] !== 'string') return null;
  const t = tracked.find(x => (key === 'unfollow' ? x.id : pendingId(x)) === op[key]);
  if (!t) return null;
  if (key === 'unfollow') return tracked.filter(x => x !== t);
  if (!t.pending) return null;
  const { relic, char, at } = t.pending;
  const sig = signature(relic);
  if (key === 'reject') {
    const rejected = [...t.rejected, sig].slice(-MAX_REJECTED);
    return tracked.map(x => x === t ? { ...t, pending: null, rejected } : x);
  }
  const snaps = t.snaps.filter(s => rollLevel(s.level) !== rollLevel(relic.level));
  snaps.push(snapshot(relic, at));
  return tracked.map(x => {
    if (x === t) return { ...seenOn(t, char, at, t.pending.unknown), snaps, pending: null };
    // Another candidate can already have a different pending read. Leave that question intact.
    return x.pending && signature(x.pending.relic) === sig ? { ...x, pending: null } : x;
  });
}

// Renser en lest artefakt i lageret: { id, relic, char, at }. Gir null når den ikke er brukbar.
function cleanPiece(p) {
  if (!plain(p)) return null;
  const relic = cleanRelic(p.relic);
  if (!relic || !id(p.id) || !num(p.at) || p.at < 0) return null;
  const char = id(p.char) ? p.char : null;
  // unknown: read as "Equipped: {name}" with a name we could not match, so nobody can be ruled out. Never set together with char.
  return { id: p.id, relic, char, at: p.at, ...(p.unknown === true && !char ? { unknown: true } : {}) };
}

// Renser én domenerunde: { at, domain, five, four }. domain er 1 til 60 tegn eller null; five og four er heltall 0 til 20.
function cleanRun(r) {
  if (!plain(r) || !num(r.at) || r.at < 0) return null;
  const tile = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_TILES;
  if (!tile(r.five) || !tile(r.four)) return null;
  let domain = null;
  if (r.domain != null) {
    if (typeof r.domain !== 'string') return null;
    domain = r.domain.trim();
    if (!domain || domain.length > MAX_DOMAIN) return null;
  }
  return { at: r.at, domain, five: r.five, four: r.four };
}

// Over taket slippes de eldste ubrukte (uten bærer) først, så de eldste.
function cappedPieces(list) {
  const extra = list.length - MAX_PIECES;
  if (extra <= 0) return list;
  const order = [...list].sort((a, b) => (a.char === null && !a.unknown ? 0 : 1) - (b.char === null && !b.unknown ? 0 : 1) || a.at - b.at);
  const drop = new Set(order.slice(0, extra));
  return list.filter((p) => !drop.has(p));
}

// Samme artefakt på et høyere nivå: samme sett, slot, hovedstat og sjeldenhet, høyere nivå, og alle gamle substats finnes igjen med minst samme verdi.
function levelled(old, now) {
  if (old.set !== now.set || old.slot !== now.slot || old.main.prop !== now.main.prop || old.rarity !== now.rarity) return false;
  if (old.level === null || now.level === null || now.level <= old.level) return false;
  return old.subs.every((s) => now.subs.some((n) => n.prop === s.prop && n.value >= s.value));
}

// Én lesing inn i listen. Samme signatur oppdaterer at og char; ett entydig lavere nivå erstattes; ellers legges den til.
// Gir den nye listen, eller null når artefakten er ugyldig.
// unknown = true: the piece says "Equipped: {name}" with a name we could not match. That never erases a known character
// and never counts as unused: it keeps the earlier character, or marks the piece as unknown owner.
function upsertPiece(pieces, relic, char, now, unknown = false) {
  const r = cleanRelic(relic);
  if (!r || !num(now) || now < 0) return null;
  const piece = { id: pieceId(r), relic: r, char: id(char) ? char : null, at: now };
  if (unknown && !piece.char) piece.unknown = true;
  const list = Array.isArray(pieces) ? pieces : [];
  const sig = signature(r);
  // Applies a read to an older copy of the piece: an unmatched name keeps the older character.
  const merge = (old, base) => {
    if (!piece.unknown) return { ...base, char: piece.char, unknown: undefined };
    return { ...base, char: id(old.char) ? old.char : null, unknown: id(old.char) ? undefined : true };
  };
  const clean = (p) => { if (p.unknown === undefined) delete p.unknown; return p; };
  const same = list.find((p) => signature(p.relic) === sig);
  if (same) return list.map((p) => (p === same ? clean(merge(same, { ...p, at: now })) : p));
  const up = list.filter((p) => levelled(p.relic, r));
  if (up.length === 1) return list.map((p) => (p === up[0] ? clean(merge(up[0], { ...piece })) : p));
  return cappedPieces([...list, piece]);
}

// Skanneren har lest en domenerunde. Uten belønningsfliser, eller samme tall innen 15 sekunder etter siste runde, skjer ingenting (null).
function recordRun(all, gameIds, gameId, run, now) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId)) return null;
  const r = cleanRun({ ...run, at: now });
  if (!r || r.five + r.four === 0) return null;
  const base = gearForWrite(all);
  const entry = base[gameId] || EMPTY_ENTRY();
  const newest = entry.runs.reduce((m, x) => (!m || x.at >= m.at ? x : m), null);
  if (newest && newest.five === r.five && newest.four === r.four && Math.abs(r.at - newest.at) < RUN_REPEAT) return null;
  const runs = [...entry.runs, r].sort((a, b) => a.at - b.at).slice(-MAX_RUNS);
  return { ...base, [gameId]: { ...entry, runs } };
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
  for (const id of Object.keys(clean)) {
    // Old saves expose an empty history to the renderer without writing it into unrelated games.
    if (!Object.hasOwn(all[id], 'tracked')) delete clean[id].tracked;
    clean[id] = { ...all[id], ...clean[id] };
  }
  return clean;
}

function cleanGear(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (!id(gameId) || !plain(e)) continue;
    const weapons = Array.isArray(e.weapons) ? e.weapons.map(cleanWeapon).filter(Boolean) : [];
    const pieces = Array.isArray(e.pieces) ? e.pieces.map(cleanPiece).filter(Boolean) : [];
    const runs = Array.isArray(e.runs) ? e.runs.map(cleanRun).filter(Boolean).sort((a, b) => a.at - b.at) : [];
    out[gameId] = { tracked: cleanHistory(e.tracked), last: cleanLast(e.last), weapons: capped([...new Map(weapons.map(w => [w.id, w])).values()]),
      pieces: cappedPieces([...new Map(pieces.map(p => [p.id, p])).values()]), runs: runs.slice(-MAX_RUNS), worn: cleanSlots(e.worn), companions: cleanCompanions(e.companions) };
  }
  return out;
}

// Apply one change without overwriting the other collections.
// Gir hele det nye objektet, eller null ved ukjent spill, ugyldig artefakt eller eier som ikke er eid.
function applyGear(all, gameIds, gameId, value, owned = [], schema) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !plain(value)) return null;
  const keys = Object.keys(value);
  const following = keys.includes('follow');
  if (keys.length !== 1 && !(following && keys.length === 2 && keys.includes('char'))) return null;
  if (following || ['link', 'reject', 'unfollow'].includes(keys[0])) {
    const tracked = changeHistory(cleanHistory(all?.[gameId]?.tracked), value, Date.now());
    return tracked && { ...all, [gameId]: { ...(all?.[gameId] || EMPTY_ENTRY()), tracked } };
  }
  const base = gearForWrite(all);
  const entry = base[gameId] || EMPTY_ENTRY();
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
  if ('removePiece' in value) {
    const pieces = entry.pieces.filter((p) => p.id !== value.removePiece);
    return pieces.length < entry.pieces.length ? { ...base, [gameId]: { ...entry, pieces } } : null;
  }
  if ('removeRun' in value) {
    const i = entry.runs.findIndex((r) => r.at === value.removeRun);
    return i < 0 ? null : { ...base, [gameId]: { ...entry, runs: entry.runs.filter((_, k) => k !== i) } };
  }
  const weapons = manualWeapons(entry.weapons, value, Date.now());
  return weapons && { ...base, [gameId]: { ...entry, weapons } };
}

// Skanneren har lest en artefakt (result fra parseScan). Samme artefakt på samme karakter beholder eier-merket;
// en ny skanning nullstiller det. Gir null når resultatet ikke har en gyldig artefakt.
function recordScan(all, gameIds, gameId, result, now) {
  const relic = cleanRelic(result?.patch?.relic);
  if (!relic) return null;
  let char = id(result.char) ? result.char : null;
  const unknown = result.unknownOwner === true && !char;
  const prev = cleanGear(all)[gameId]?.last;
  const sameRelic = !!prev && signature(prev.relic) === signature(relic);
  // An unmatched "Equipped" name keeps what we knew about this piece instead of overwriting it.
  if (unknown && sameRelic) char = prev.char;
  const keep = sameRelic && (unknown || prev.char === char) ? prev.owner : null;
  const next = applyGear(all, gameIds, gameId, { last: { relic, char, at: now, owner: keep, ...(unknown && !char ? { unknown: true } : {}) } });
  const pieces = next && upsertPiece(next[gameId].pieces, relic, result.char, now, unknown);
  // History records the actual read, not the cached character retained on the last-scan card.
  return pieces && { ...next, [gameId]: trackRead({ ...next[gameId], pieces }, relic, unknown ? null : char, now, unknown) };
}

// Skanneren har lest en utstyrt del (relikvie, disk) på en karakter (patch.piece fra et spill med sink 'emit').
// games: spillfilene med `characters` (se electron/scanned.cjs). Gir { all, status } (saved, unchanged eller unsure) eller null for
// ukjent spill, ukjent karakter, ukjent plass eller en del som ikke består cleanWorn. Samme hovedstat og substats som den lagrede:
// rolls og src beholdes, level og at oppdateres. En annen del erstatter den lagrede med src 'scan'. Usikker lesing (conf under UNSURE)
// som er ulik den lagrede, eller første lesing uten lagret del, lagres ikke.
function recordWorn(all, games, gameId, { char, slot, piece }, conf, now) {
  const game = Array.isArray(games) ? games.find(g => g?.id === gameId) : null;
  const schema = game?.gear;
  const roster = rosterOf(game);
  if (!schema?.slots?.some(s => s.id === slot) || !roster || !id(char) || !roster.has(char) || char === '__proto__' || !num(now) || now < 0) return null;
  const read = cleanWorn({ ...piece, slot, at: now, src: 'scan' }, schema);
  if (!read) return null;
  const base = gearForWrite(all);
  const entry = base[gameId] || EMPTY_ENTRY();
  const stored = Object.hasOwn(entry.worn, char) ? entry.worn[char][slot] : undefined;
  const key = (p) => JSON.stringify([p.main, p.subs.map(s => [s.prop, s.value])]);
  const sameParts = !!stored && key(stored) === key(read);
  if (sameParts && stored.level === read.level && stored.set === read.set && stored.rarity === read.rarity) return { all, status: 'unchanged' };
  if (Number.isFinite(conf) && conf < UNSURE) return { all, status: 'unsure' };
  const next = sameParts ? { ...stored, level: read.level, at: now } : read;
  const worn = { ...entry.worn, [char]: { ...entry.worn[char], [slot]: next } };
  return { all: { ...base, [gameId]: { ...entry, worn } }, status: 'saved' };
}

// The scanner alone can write last. Never trust IDs or sources supplied for new copies.
function rendererAction(games, gameId, value) {
  if (!plain(value) || !Array.isArray(games)) return null;
  const game = games.find(g => g?.id === gameId);
  const keys = Object.keys(value);
  if (gameId === 'genshin' && game?.features?.includes('gear')) {
    if (keys.includes('follow') && keys.every(k => k === 'follow' || k === 'char')) {
      return historyRelic(value.follow) && validChar(value.char ?? null) ? 'follow' : null;
    }
    if (keys.length === 1 && keys[0] === 'unfollow') return id(value.unfollow) ? 'unfollow' : null;
    if (keys.length === 1 && ['link', 'reject'].includes(keys[0])) {
      const token = value[keys[0]];
      return typeof token === 'string' && token.includes('|') ? keys[0] : null;
    }
  }
  if (keys.length !== 1) return null;
  const key = keys[0];
  if (game?.collectionLevelMax && value[key]?.level > game.collectionLevelMax) return null;
  if (companionActions.includes(key)) {
    return game?.features?.includes('companions') && validCompanionChange(key, value[key]) ? key : null;
  }
  if (key === 'worn') return game?.features?.includes('rolls') && game.gear?.source === 'manual' && plain(value.worn) ? key : null;
  if (!game?.features?.includes('gear')) return null;
  if (key === 'owner' || key === 'removeWeapon' || key === 'removePiece') return id(value[key]) ? key : null;
  if (key === 'removeRun') return num(value.removeRun) && value.removeRun >= 0 ? key : null;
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
  const field = ['follow', 'link', 'reject', 'unfollow'].includes(action) ? 'tracked' : companionActions.includes(action) ? 'companions' : action === 'worn' ? 'worn' : 'weapons';
  return gear && { gear, reply: gear[gameId][field] };
}

module.exports = { MAX_TRACKED, MAX_SNAPS, MAX_WEARERS, MAX_REJECTED, cleanTracked, canFollow, matchRead, trackRead, trackId, pendingId, rollLevel,
  rendererAction, rendererChange, MAX_WEAPONS, MAX_COMPANIONS, cleanCompanion, MAX_PIECES, MAX_RUNS, RUN_REPEAT, cleanPiece, cleanRun, cleanWorn, upsertPiece, recordRun, pieceId, cleanWeapon, upsertWeapon, recordWeapon, sameWeapon, SLOTS, cleanRelic, cleanLast, cleanGear, gearForWrite, applyGear, recordScan, recordWorn, signature };
