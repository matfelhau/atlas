// Resin readings log (idea 118): every resin value Atlas has really seen, from the scanner or typed in on Home.
// One shared validation for main (IPC handlers, scanner) and the renderer (src/wasted.js).
// Stored shape: { [gameId]: [{ at, value, src }] }, `src` is 'scan' or 'manual'. Tested in test/resinlog.test.cjs.

const Stamina = require('./stamina.cjs');

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const SKEW = 5 * 60_000; // a little clock drift is fine, readings from the future are not
const KEEP = 120 * 86_400_000; // readings older than this are dropped
const MAX_READINGS = 600; // per game
const DUPLICATE = 60_000; // same value within this is the same reading
const SOURCES = ['scan', 'manual'];

// One reading cleaned against the game's cap, or null when invalid.
function cleanReading(raw, max, now = Date.now()) {
  if (!plain(raw) || !num(raw.value) || !num(raw.at)) return null;
  if (!Number.isInteger(max) || max <= 0) return null;
  if (!Number.isInteger(raw.value) || raw.value < 0 || raw.value > max) return null;
  if (raw.at <= 0 || raw.at > now + SKEW) return null;
  if (!SOURCES.includes(raw.src)) return null;
  return { at: Math.round(raw.at), value: raw.value, src: raw.src };
}

// A whole log for one game: invalid, future, over-cap and old readings dropped, sorted by time,
// duplicates (same value within 60 s) dropped, at most 600 kept (the newest).
function cleanLog(raw, max, now = Date.now()) {
  if (!Array.isArray(raw)) return [];
  const rows = raw.map((r) => cleanReading(r, max, now)).filter((r) => r && r.at >= now - KEEP).sort((a, b) => a.at - b.at);
  const out = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.value === r.value && r.at - last.at < DUPLICATE) continue;
    out.push(r);
  }
  return out.slice(-MAX_READINGS);
}

const stamina = (games, gameId) => (Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null)?.stamina || null;

// Adds one reading to one game's log. Pure: does not change the input. Gives null for an unknown game,
// a game without `stamina` or an invalid reading.
function appendReading(all, games, gameId, reading, now = Date.now()) {
  const cfg = typeof gameId === 'string' ? stamina(games, gameId) : null;
  if (!cfg) return null;
  const clean = cleanReading(reading, cfg.max, now);
  if (!clean) return null;
  const base = plain(all) ? all : {};
  return { ...base, [gameId]: cleanLog([...(Array.isArray(base[gameId]) ? base[gameId] : []), clean], cfg.max, now) };
}

// The whole store value cleaned: only games with `stamina` are kept.
function readLog(all, games, now = Date.now()) {
  const out = {};
  if (!plain(all)) return out;
  for (const [id, rows] of Object.entries(all)) {
    const cfg = stamina(games, id);
    if (cfg) out[id] = cleanLog(rows, cfg.max, now);
  }
  return out;
}

// A typed-in stamina value (Home): saves it and logs it as a manual reading. Clearing (null) removes the value and keeps
// the log. Gives { stamina, resinLog } or null for an unknown game, a game without `stamina` or a bad value.
// Shared by the set-stamina handler in main and the tests.
function setManual(data, games, gameId, value, now = Date.now()) {
  const stamina = Stamina.applyStamina(data?.stamina, games, gameId, value, now);
  if (!stamina) return null;
  const log = value == null ? null : appendReading(data?.resinLog, games, gameId, { ...stamina[gameId], src: 'manual' }, now);
  return { stamina, resinLog: log || (plain(data?.resinLog) ? data.resinLog : undefined) };
}

module.exports = { setManual, cleanReading, cleanLog, appendReading, readLog, SOURCES, KEEP, MAX_READINGS };
