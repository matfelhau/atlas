// Weekly caps (spec 141): the things a game limits per week, shown as rows under the game's lane in Reset lanes.
// Shared by main (state, record) and src/weeklyCaps.js, so the stored shape and the config check live in one place.
// Stored shape (store key "weeklyCaps"): { [gameId]: { week: 'YYYY-MM-DD', reads: { [capId]: { value, max, at, conf } } } }.
// week is the game week key from gameWeek; a read from an older week is simply not used, so nothing ticks and nothing is written at reset.
const { gameWeek, keyOf } = require('./checklist.cjs');

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CAPS = 8;
const LIMIT = 1000000;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const validMax = (v) => v === null || int(v, 1, LIMIT);
// A well-formed key can still be no date ("2026-13-01"): Date.parse gives NaN and keyOf would throw a RangeError.
const validWeek = (s) => {
  if (typeof s !== 'string' || !KEY.test(s)) return false;
  const ms = Date.parse(s);
  return Number.isFinite(ms) && keyOf(ms / 86400e3) === s;
};
const validConf = (c) => c === null || (typeof c === 'number' && Number.isFinite(c) && c >= 0 && c <= 100);

// Checks `weeklyCaps` in a game file (called from games/index.cjs). checklist = the game's checklist config.
function validateConfig(list, checklist, bad) {
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_CAPS) bad(`weeklyCaps needs 1 to ${MAX_CAPS} caps`);
  const weekly = new Set((Array.isArray(checklist?.weekly) ? checklist.weekly : []).map((i) => i?.id));
  const seen = new Set();
  for (const c of list) {
    if (!isObj(c) || typeof c.id !== 'string' || !ID.test(c.id)) bad('weeklyCaps id must be lowercase letters, digits and dashes');
    if (seen.has(c.id)) bad(`weeklyCaps id ${c.id} is used twice`);
    seen.add(c.id);
    if (typeof c.name !== 'string' || !c.name.trim()) bad(`weeklyCaps ${c.id} needs a name`);
    if (!Object.hasOwn(c, 'max') || !validMax(c.max)) bad(`weeklyCaps ${c.id}: max must be null or a whole number from 1 to ${LIMIT}`);
    if (c.checklist !== undefined && !weekly.has(c.checklist)) bad(`weeklyCaps ${c.id}: checklist must be the id of a weekly checklist item`);
  }
}

function cleanRead(r) {
  if (!isObj(r) || !int(r.value, 0, LIMIT) || !validMax(r.max) || (r.max !== null && r.value > r.max)) return null;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || !validConf(r.conf)) return null;
  return { value: r.value, max: r.max, at: r.at, conf: r.conf };
}

// Cleans the stored value; only known shapes survive. With games, reads for an unknown game or cap id are dropped too.
function read(all, games = null) {
  const out = {};
  if (!isObj(all)) return out;
  for (const [gameId, entry] of Object.entries(all)) {
    if (!ID.test(gameId) || !isObj(entry) || !validWeek(entry.week) || !isObj(entry.reads)) continue;
    let known = null;
    if (Array.isArray(games)) {
      const g = games.find((x) => x && x.id === gameId);
      if (!g || !Array.isArray(g.weeklyCaps)) continue;
      known = new Set(g.weeklyCaps.map((c) => c.id));
    }
    const reads = {};
    for (const [capId, r] of Object.entries(entry.reads)) {
      if (!ID.test(capId) || (known && !known.has(capId))) continue;
      const clean = cleanRead(r);
      if (clean) reads[capId] = clean;
    }
    if (Object.keys(reads).length) out[gameId] = { week: entry.week, reads };
  }
  return out;
}

// New store value after one cap is read, or null for an unknown game or cap or a bad value.
// The week comes from each read's own `at`, never from the stored label: a stored read stays only if gameWeek(at) is the week of
// this read (a wrong label can neither keep an old read nor drop a valid one), and the entry's label is rewritten to the true week.
// A read in a new game week drops that game's old reads.
function record(all, games, gameId, capId, input, now) {
  if (!Array.isArray(games) || !isObj(input) || typeof now !== 'number' || !Number.isFinite(now)) return null;
  const game = games.find((g) => g && g.id === gameId);
  if (!game || !Array.isArray(game.weeklyCaps) || !game.weeklyCaps.some((c) => c.id === capId)) return null;
  const { value, max } = input;
  const conf = input.conf === undefined ? null : input.conf;
  if (!int(value, 0, LIMIT) || !validMax(max) || (max !== null && value > max) || !validConf(conf)) return null;
  const week = gameWeek(now, game.checklist?.reset, 1);
  if (week === null) return null;
  const cur = read(all);
  const reset = game.checklist?.reset;
  const same = {};
  for (const [id, r] of Object.entries(cur[gameId]?.reads || {})) if (gameWeek(r.at, reset, 1) === week) same[id] = r;
  return { ...cur, [gameId]: { week, reads: { ...same, [capId]: { value, max, at: now, conf } } } };
}

module.exports = { MAX_CAPS, LIMIT, validateConfig, read, record };
