// Collections (idea 70): how many entries of the game's collection book (for Petit Planet the Omnidex) are registered
// per category. Shared by main (scanner and set-dex) and the renderer (src/dex.js). Atlas stores only numbers.
// Stored form (store key "dex"): { [gameId]: { cats: { [catId]: { have, total, at, conf, src } }, log: [{ at, cat, from, to }] } }
// Pure, tested in test/dex-store.test.cjs.
const UNSURE = require('./scan-confidence.cjs').UNSURE;

const MAX_COUNT = 9999;
const MAX_LOG = 60;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const timeOk = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const confOk = (v) => v === null || int(v, 0, 100);
const totalOk = (have, total) => total === null || (int(total, 1, MAX_COUNT) && have <= total);
const sure = (conf) => conf === null || conf >= UNSURE;

function cleanCat(e) {
  if (!plain(e) || !int(e.have, 0, MAX_COUNT) || !timeOk(e.at)) return null;
  const total = e.total === undefined ? null : e.total;
  const conf = e.conf === undefined ? null : e.conf;
  if (!totalOk(e.have, total) || !confOk(conf) || (e.src !== 'scan' && e.src !== 'manual')) return null;
  return { have: e.have, total, at: e.at, conf, src: e.src };
}

// Cleans the value of one game: { cats, log }. categoryIds: the ids from the game config. Unknown categories and bad
// rows are dropped, the log keeps the newest 60 rows (newest last).
function cleanDex(value, categoryIds) {
  const ids = new Set(Array.isArray(categoryIds) ? categoryIds : []);
  const cats = {};
  const log = [];
  if (plain(value)) {
    if (plain(value.cats)) {
      for (const [id, e] of Object.entries(value.cats)) {
        const c = ids.has(id) ? cleanCat(e) : null;
        if (c) cats[id] = c;
      }
    }
    if (Array.isArray(value.log)) {
      for (const r of value.log) {
        if (plain(r) && timeOk(r.at) && ids.has(r.cat) && int(r.from, 0, MAX_COUNT) && int(r.to, 0, MAX_COUNT) && r.from !== r.to) log.push({ at: r.at, cat: r.cat, from: r.from, to: r.to });
      }
    }
  }
  return { cats, log: log.slice(-MAX_LOG) };
}

const idsOf = (game) => (game?.collections?.categories || []).map((c) => c.id);

// Cleans the whole store value for the games that have collections. Games without categories are dropped.
function cleanAll(value, games) {
  const out = {};
  if (!plain(value)) return out;
  for (const g of Array.isArray(games) ? games : []) {
    const ids = idsOf(g);
    if (!ids.length || !plain(value[g.id])) continue;
    out[g.id] = cleanDex(value[g.id], ids);
  }
  return out;
}

const mine = (all, game) => cleanDex(plain(all) ? all[game.id] : null, idsOf(game));
const logged = (log, at, cat, from, to) => (from !== to ? [...log, { at, cat, from, to }].slice(-MAX_LOG) : log);

// Puts a set of reads into the store. readings: [{ id, have, total, conf }]. Returns { all, status, saved: [catId] }, or null
// for a game without collections. status: saved, unchanged, unsure or none. `all` is the same object when nothing is written.
function applyRead(all, game, readings, now = Date.now()) {
  const ids = idsOf(game);
  if (!ids.length || !Array.isArray(readings)) return null;
  const cur = mine(all, game);
  let cats = cur.cats;
  let log = cur.log;
  const saved = [];
  let unchanged = 0;
  let seen = 0;
  for (const r of readings) {
    if (!plain(r) || !ids.includes(r.id)) continue;
    seen++;
    const total = r.total === undefined ? null : r.total;
    const conf = r.conf === undefined ? null : r.conf;
    const stored = cats[r.id];
    // The book never shrinks and a count never passes its total: such a read is treated as unsure.
    if (!int(r.have, 0, MAX_COUNT) || !confOk(conf) || !sure(conf) || !totalOk(r.have, total) || (stored && r.have < stored.have)) continue;
    const entry = { have: r.have, total, at: now, conf, src: 'scan' };
    if (stored && stored.have === r.have && stored.total === total) {
      cats = { ...cats, [r.id]: entry };
      unchanged++;
      continue;
    }
    if (stored) log = logged(log, now, r.id, stored.have, r.have);
    cats = { ...cats, [r.id]: entry };
    saved.push(r.id);
  }
  const status = saved.length ? 'saved' : unchanged ? 'unchanged' : seen ? 'unsure' : 'none';
  if (!saved.length && !unchanged) return { all, status, saved };
  return { all: { ...(plain(all) ? all : {}), [game.id]: { cats, log } }, status, saved };
}

// A change by hand: { cat, have, total }. total null leaves the total unknown. Returns the new table, or null for an
// unknown game, an unknown category or bad numbers. A typed value may be lower than the one before.
function setCount(all, game, value, now = Date.now()) {
  if (!plain(value) || !idsOf(game).includes(value.cat)) return null;
  const { have } = value;
  const total = value.total === undefined ? null : value.total;
  if (!int(have, 0, MAX_COUNT) || !totalOk(have, total)) return null;
  const cur = mine(all, game);
  const stored = cur.cats[value.cat];
  const log = stored ? logged(cur.log, now, value.cat, stored.have, have) : cur.log;
  const cats = { ...cur.cats, [value.cat]: { have, total, at: now, conf: null, src: 'manual' } };
  return { ...(plain(all) ? all : {}), [game.id]: { cats, log } };
}

// Add one / Remove one: { cat, by } with by 1 or -1. The step is taken from the stored count here in main, never from what the page
// shows, so clicks that overlap each add up. A category with no stored count, or a step past 0, the total or MAX_COUNT, gives null.
function stepCount(all, game, value, now = Date.now()) {
  if (!plain(value) || (value.by !== 1 && value.by !== -1) || !idsOf(game).includes(value.cat)) return null;
  const stored = mine(all, game).cats[value.cat];
  if (!stored) return null;
  return setCount(all, game, { cat: value.cat, have: stored.have + value.by, total: stored.total }, now);
}

// True while the page shows demo rows instead of the user's own: demo is on and nothing is stored for the game.
// Sample rows never reach store.data.dex: the page keeps +1/-1 off for them, and set-dex saves only a count the user types.
function showsDemo(all, game, demoOn) {
  if (!demoOn) return false;
  return !Object.keys(mine(all, game).cats).length;
}

module.exports = { MAX_COUNT, MAX_LOG, cleanDex, cleanAll, applyRead, setCount, stepCount, showsDemo };
