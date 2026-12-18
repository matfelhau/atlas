// Bag counts (idea 99): how many of each material the scanner read from the inventory screen, and the
// held values it was unsure about. Shared by main (scanner and set-bag) and the renderer (src/bag.js).
// Stored form (store key "bag"): { [gameId]: { items: { [materialId]: { count, at, conf, src } }, held: { [materialId]: { value, conf, at } } } }
// Pure, tested in test/bag-store.test.cjs.
const MAX_ITEMS = 600;
const MAX_COUNT = 99999;
const UNSURE = require('./scan-confidence.cjs').UNSURE;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const matId = (v) => typeof v === 'string' && /^\d{1,12}$/.test(v);
const confOk = (v) => v === null || int(v, 0, 100);
const timeOk = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function cleanItem(e) {
  if (!plain(e) || !int(e.count, 0, MAX_COUNT) || !timeOk(e.at)) return null;
  const conf = e.conf === undefined ? null : e.conf;
  if (!confOk(conf) || (e.src !== 'scan' && e.src !== 'manual')) return null;
  return { count: e.count, at: e.at, conf, src: e.src };
}

function cleanHeld(e) {
  if (!plain(e) || !int(e.value, 0, MAX_COUNT) || !timeOk(e.at)) return null;
  const conf = e.conf === undefined ? null : e.conf;
  return confOk(conf) ? { value: e.value, conf, at: e.at } : null;
}

function cleanMap(map, one) {
  const out = {};
  if (!plain(map)) return out;
  for (const [id, e] of Object.entries(map)) {
    if (Object.keys(out).length >= MAX_ITEMS) break;
    const c = matId(id) ? one(e) : null;
    if (c) out[id] = c;
  }
  return out;
}

// Cleans the whole store value. Invalid items are dropped, at most 600 items and 600 held values per game.
function cleanBag(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (typeof gameId !== 'string' || !gameId || gameId.length > 40 || !plain(e)) continue;
    out[gameId] = { items: cleanMap(e.items, cleanItem), held: cleanMap(e.held, cleanHeld) };
  }
  return out;
}

const known = (gameIds, gameId) => Array.isArray(gameIds) && gameIds.includes(gameId);
const sure = (conf) => conf === null || conf >= UNSURE;

// Puts one read into the store. Returns { all, status } with status saved, unchanged or held, or null when the
// game is unknown, the read is invalid or the game is full. Returns the same `all` object when nothing is written.
function applyRead(all, gameIds, gameId, read, now = Date.now()) {
  if (!known(gameIds, gameId) || !plain(read) || !matId(read.id) || !int(read.count, 0, MAX_COUNT)) return null;
  const conf = read.conf === undefined ? null : read.conf;
  if (!confOk(conf)) return null;
  const base = cleanBag(all);
  const mine = base[gameId] || { items: {}, held: {} };
  const stored = mine.items[read.id];
  const put = (items, held) => ({ ...base, [gameId]: { items, held } });
  const without = (map) => { const { [read.id]: _drop, ...rest } = map; return rest; }; // eslint-disable-line no-unused-vars
  if (sure(conf)) {
    if (!stored && Object.keys(mine.items).length >= MAX_ITEMS) return null;
    const same = stored && stored.count === read.count;
    const item = { count: read.count, at: now, conf, src: 'scan' };
    return { all: put({ ...mine.items, [read.id]: item }, without(mine.held)), status: same ? 'unchanged' : 'saved' };
  }
  if (stored && stored.count === read.count) return { all, status: 'unchanged' };
  if (!mine.held[read.id] && Object.keys(mine.held).length >= MAX_ITEMS) return null;
  return { all: put(mine.items, { ...mine.held, [read.id]: { value: read.count, conf, at: now } }), status: 'held' };
}

// A change by hand. value: an integer (saves with src manual and drops the held value), null (removes both) or the
// string 'dismiss' (drops only the held value). Returns the new object, or null for bad input.
function setCount(all, gameIds, gameId, id, value, now = Date.now()) {
  if (!known(gameIds, gameId) || !matId(id)) return null;
  const base = cleanBag(all);
  const mine = base[gameId] || { items: {}, held: {} };
  const { [id]: _h, ...held } = mine.held; // eslint-disable-line no-unused-vars
  const { [id]: _i, ...items } = mine.items; // eslint-disable-line no-unused-vars
  if (value === 'dismiss') return { ...base, [gameId]: { items: mine.items, held } };
  if (value === null) return { ...base, [gameId]: { items, held } };
  if (!int(value, 0, MAX_COUNT)) return null;
  if (!mine.items[id] && Object.keys(mine.items).length >= MAX_ITEMS) return null;
  return { ...base, [gameId]: { items: { ...mine.items, [id]: { count: value, at: now, conf: null, src: 'manual' } }, held } };
}

// True while the Bag view shows demo rows instead of the user's own: demo is on for this game and it has no stored items.
// set-bag refuses to write then, so a click on a demo row never turns into a real count. A real scanner read is still
// saved (it is the user's own data) and the demo layer then goes away, since withDemoData only fills an empty bag.
function showsDemo(all, gameId, demoOn) {
  if (!demoOn) return false;
  return !Object.keys(cleanBag(all)[gameId]?.items || {}).length;
}

module.exports = { cleanBag, applyRead, setCount, showsDemo, MAX_ITEMS, MAX_COUNT };
