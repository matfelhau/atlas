// Det skanneren har lest av karakterskjermer for spill uten egen karakterlagring (store key "scanned"). Delt mellom main
// (skanneren skriver) og renderer (leser det som er pushet i state.scanned). Testes i test/scanned.test.cjs.
// Lagret form: { [spillId]: { [karakter]: { level, levelMax, stats: { [propId]: tall }, weapon: { name, id, level, rank } | null, at } } }
// games: spillfilene (electron/games), der hvert spill som kan leses har `characters`: listen med karakter-id-er (array eller Set).
const Conf = require('./scan-confidence.cjs');

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const MAX_NAME = 60;

const rosterOf = (game) => {
  const list = game?.characters;
  return list instanceof Set ? list : Array.isArray(list) ? new Set(list.map((c) => (plain(c) ? c.id : c))) : null;
};

function cleanWeapon(w) {
  if (w === null || w === undefined) return null;
  if (!plain(w) || typeof w.name !== 'string' || w.name.length < 1 || w.name.length > MAX_NAME) return false;
  const id = w.id == null ? null : w.id;
  const level = w.level == null ? null : w.level;
  const rank = w.rank == null ? null : w.rank;
  if (id !== null && !(Number.isSafeInteger(id) && id > 0)) return false;
  if (level !== null && !int(level, 1, 100)) return false;
  if (rank !== null && !int(rank, 1, 9)) return false;
  return { name: w.name, id, level, rank };
}

// Renser én karakter for ett spill. Gir null når noe er ugyldig (stat som ikke står i skjemaet, nivå utenfor 1 til 100 osv.).
function cleanEntry(e, game) {
  if (!plain(e)) return null;
  const level = e.level == null ? null : e.level;
  const levelMax = e.levelMax == null ? null : e.levelMax;
  if (level !== null && !int(level, 1, 100)) return null;
  if (levelMax !== null && !int(levelMax, 1, 100)) return null;
  const stats = {};
  if (e.stats != null) {
    if (!plain(e.stats)) return null;
    const ids = new Set((game?.gear?.props || []).map((p) => p.id));
    for (const [k, v] of Object.entries(e.stats)) {
      if (!ids.has(k) || typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
      stats[k] = v;
    }
  }
  const weapon = cleanWeapon(e.weapon);
  if (weapon === false) return null;
  if (!Number.isSafeInteger(e.at) || e.at < 0) return null;
  return { level, levelMax, stats, weapon, at: e.at };
}

// Renser hele lagringen: ukjente spill, karakterer som ikke står i spillets liste og ugyldige oppføringer fjernes.
function cleanScanned(value, games) {
  const out = {};
  if (!plain(value) || !Array.isArray(games)) return out;
  for (const game of games) {
    const roster = rosterOf(game);
    if (!roster || !plain(value[game.id])) continue;
    const chars = {};
    for (const [char, entry] of Object.entries(value[game.id])) {
      if (!roster.has(char) || char === '__proto__') continue;
      const clean = cleanEntry(entry, game);
      if (clean) chars[char] = clean;
    }
    if (Object.keys(chars).length) out[game.id] = chars;
  }
  return out;
}

const read = cleanScanned;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Legger en lesing (patch: { attributes } eller { weapon }, se docs/specs/scanner-games.md) på en karakter.
// conf: laveste sikkerhet (0-100) eller null. Gir { all, status } med status saved, unchanged eller unsure, eller null for ukjent spill,
// ukjent karakter eller en patch som ikke kan lagres. Ved unchanged og unsure er all den samme verdien som kom inn.
function applyRead(all, games, gameId, charId, patch, conf, now) {
  const game = Array.isArray(games) ? games.find((g) => g?.id === gameId) : null;
  const roster = rosterOf(game);
  if (!roster || !roster.has(charId) || charId === '__proto__' || !plain(patch) || !Number.isSafeInteger(now) || now < 0) return null;
  const keys = Object.keys(patch);
  if (keys.length !== 1 || !['attributes', 'weapon'].includes(keys[0])) return null;
  const clean = cleanScanned(all, games);
  const stored = clean[gameId]?.[charId] || null;
  const base = stored || { level: null, levelMax: null, stats: {}, weapon: null, at: now };
  let next;
  let equal;
  if (keys[0] === 'attributes') {
    const a = patch.attributes;
    if (!plain(a)) return null;
    next = cleanEntry({ ...base, level: a.level ?? null, levelMax: a.levelMax ?? null, stats: { ...base.stats, ...(a.stats || {}) }, at: now }, game);
    equal = !!stored && stored.level === (a.level ?? null) && stored.levelMax === (a.levelMax ?? null) && Object.entries(a.stats || {}).every(([k, v]) => stored.stats[k] === v);
  } else {
    next = cleanEntry({ ...base, weapon: patch.weapon, at: now }, game);
    equal = !!stored && same(stored.weapon, next?.weapon ?? null);
  }
  if (!next) return null;
  if (equal) return { all, status: 'unchanged' };
  if (Number.isFinite(conf) && conf < Conf.UNSURE) return { all, status: 'unsure' };
  return { all: { ...clean, [gameId]: { ...(clean[gameId] || {}), [charId]: next } }, status: 'saved' };
}

module.exports = { cleanScanned, read, applyRead, rosterOf };
