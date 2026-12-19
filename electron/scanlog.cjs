// Scanner log (idea 76): one entry per read of a character screen and per value the user corrected by hand.
// Shared by main (scanner.cjs and main.cjs) and the renderer (src/scannerHealth.js). Pure, tested in test/scanlog.test.cjs.
// Stored form (store key "scanlog"): { entries: [{ at, game, char, screen, status, changed, fields, ms, size, error }] }, newest first.
// game is the id of the game the read belongs to (every entry has one; migrate stamps older entries).
const MAX_ENTRIES = 500;
const MAX_AGE = 60 * 24 * 3600 * 1000;
const MAX_FIELDS = 12;
// A screen is the id of a reader (a layout's screens and idle readers): lowercase letters and dashes.
const SCREEN = /^[a-z][a-z-]{1,23}$/;
const STATUSES = ['saved', 'unchanged', 'unsure', 'failed', 'corrected'];

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isScreen = (s) => typeof s === 'string' && SCREEN.test(s);
const count = (v) => Number.isInteger(v) && v >= 0 && v < 1e9;

// Cleans one entry, or gives null when it is not usable. Missing optional parts get empty values.
function cleanEntry(e) {
  if (!plain(e)) return null;
  if (typeof e.at !== 'number' || !Number.isFinite(e.at) || e.at <= 0) return null;
  if (!STATUSES.includes(e.status)) return null;
  const screen = e.screen == null ? null : e.screen;
  if (screen !== null && !isScreen(screen)) return null;
  const game = e.game;
  if (!(typeof game === 'string' && game.length > 0 && game.length <= 40)) return null;
  const char = e.char == null ? null : e.char;
  if (char !== null && !(typeof char === 'string' && char.length > 0 && char.length <= 80)) return null;
  const fields = e.fields == null ? [] : e.fields;
  if (!Array.isArray(fields)) return null;
  const changed = e.changed == null ? 0 : e.changed;
  const ms = e.ms == null ? 0 : e.ms;
  if (!count(changed) || !count(ms)) return null;
  const size = e.size == null ? null : e.size;
  if (size !== null && !(Array.isArray(size) && size.length === 2 && size.every((n) => Number.isInteger(n) && n > 0 && n < 100000))) return null;
  const error = e.error == null ? '' : e.error;
  if (typeof error !== 'string') return null;
  return {
    at: e.at, game, char, screen, status: e.status, changed,
    fields: fields.filter((f) => typeof f === 'string' && f.length > 0 && f.length <= 40).slice(0, MAX_FIELDS),
    ms, size: size ? [size[0], size[1]] : null, error: error.slice(0, 120),
  };
}

// Cleans a stored log: drops invalid entries and entries older than 60 days, newest first, at most 500.
function read(raw, now = Date.now()) {
  const list = plain(raw) && Array.isArray(raw.entries) ? raw.entries : [];
  const entries = list.map(cleanEntry).filter((e) => e && e.at >= now - MAX_AGE);
  entries.sort((a, b) => b.at - a.at);
  return { entries: entries.slice(0, MAX_ENTRIES) };
}

// Adds an entry. Gives the same object back when the entry is invalid. Prunes old entries on every call.
function record(log, entry, now = Date.now()) {
  const e = cleanEntry(entry);
  if (!e) return log;
  return read({ entries: [e, ...read(log, now).entries] }, now);
}

const json = (v) => JSON.stringify(v === undefined ? null : v);

// What differs between two scanned records: [{ field, from, to }] for the tracked fields. "updated" is ignored,
// and all stats together count as one field.
function changedFields(before, after) {
  const a = plain(before) ? before : {};
  const b = plain(after) ? after : {};
  const out = [];
  const diff = (field, x, y) => { if (json(x) !== json(y)) out.push({ field, from: x ?? null, to: y ?? null }); };
  for (const k of ['level', 'ascension', 'cons', 'talents']) diff(k, a[k], b[k]);
  for (const k of ['id', 'level', 'refinement']) diff(`weapon.${k}`, a.weapon?.[k], b.weapon?.[k]);
  const list = (r) => (Array.isArray(r.relics) ? r.relics.filter((x) => x && typeof x.slot === 'string') : []);
  const slots = [...new Set([...list(b), ...list(a)].map((x) => x.slot))];
  const slot = (r, s) => list(r).find((x) => x.slot === s);
  for (const s of slots) diff(`relic.${s}`, slot(a, s), slot(b, s));
  diff('sets', a.sets, b.sets);
  if (json(a.stats || {}) !== json(b.stats || {})) {
    const sa = a.stats || {};
    const sb = b.stats || {};
    const keys = new Set([...Object.keys(sa), ...Object.keys(sb)]);
    if ([...keys].some((k) => json(sa[k]) !== json(sb[k]))) out.push({ field: 'stats', from: a.stats ?? null, to: b.stats ?? null });
  }
  return out;
}

// The entries that belong to one game.
function forGame(log, gameId) {
  return { entries: (plain(log) && Array.isArray(log.entries) ? log.entries : []).filter((e) => plain(e) && e.game === gameId) };
}

// The screen a field comes from, or null for a field the log does not know.
function screenOf(field) {
  const f = String(field);
  if (f === 'level' || f === 'ascension' || f === 'stats' || f.startsWith('stat.')) return 'attributes';
  if (f === 'cons') return 'constellation';
  if (f === 'talents') return 'talents';
  if (f === 'sets') return 'sets';
  if (f.startsWith('weapon.')) return 'weapon';
  if (f.startsWith('relic.')) return 'artifact';
  return null;
}

module.exports = { MAX_ENTRIES, MAX_AGE, MAX_FIELDS, STATUSES, isScreen, cleanEntry, read, record, changedFields, forGame, screenOf };
