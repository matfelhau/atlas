// Daily commissions and Battle Pass read from the screen (idea 101). Shared by main (scanner and IPC) and the
// renderer (src/dailyRead.js). Pure, tested in test/daily-read.test.cjs.
// Stored form (store key "dailyRead"): { [gameId]: { commissions: { done, total, at, conf } | null,
//   pass: { level, xp, xpMax, week, weekMax, at, conf } | null, held: { commissions?: {...}, pass?: {...} } } }
const { UNSURE } = require('./scan-confidence.cjs');
const Checklist = require('./checklist.cjs');

const KINDS = ['commissions', 'pass'];
const MAX_NUM = 999999;
const PASS_NUMS = ['xp', 'xpMax', 'week', 'weekMax'];

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const confOk = (v) => v === null || int(v, 0, 100);
const timeOk = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const orNull = (v) => (v === undefined ? null : v);

// The values of a read without its time and confidence, or null when they are not valid.
function cleanValues(kind, e) {
  if (!plain(e)) return null;
  if (kind === 'commissions') {
    if (!int(e.total, 1, 9) || !int(e.done, 0, e.total)) return null;
    return { done: e.done, total: e.total };
  }
  if (kind !== 'pass' || !int(e.level, 1, 99)) return null;
  const out = { level: e.level };
  for (const k of PASS_NUMS) {
    const v = orNull(e[k]);
    if (v !== null && !int(v, 0, MAX_NUM)) return null;
    out[k] = v;
  }
  return out;
}

// A stored read: the values plus when (ms) and how sure (0 to 100 or null).
function cleanRead(kind, e) {
  const v = cleanValues(kind, e);
  if (!v || !timeOk(e.at)) return null;
  const conf = orNull(e.conf);
  return confOk(conf) ? { ...v, at: e.at, conf } : null;
}

// Cleans the whole store value. Bad reads and bad games are dropped, so a bad shape gives an empty read.
function cleanDaily(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (typeof gameId !== 'string' || !gameId || gameId.length > 40 || !plain(e)) continue;
    const held = {};
    for (const k of KINDS) {
      const h = plain(e.held) ? cleanRead(k, e.held[k]) : null;
      if (h) held[k] = h;
    }
    out[gameId] = { commissions: cleanRead('commissions', e.commissions), pass: cleanRead('pass', e.pass), held };
  }
  return out;
}

const known = (gameIds, gameId) => Array.isArray(gameIds) && gameIds.includes(gameId);
const sure = (conf) => conf === null || conf >= UNSURE;
const sameValues = (kind, a, b) => !!a && !!b && JSON.stringify(cleanValues(kind, a)) === JSON.stringify(cleanValues(kind, b));
const mineOf = (all, gameId) => cleanDaily(all)[gameId] || { commissions: null, pass: null, held: {} };

// Puts one read into the store. reading: { done, total, conf } or { level, xp, xpMax, week, weekMax, conf }.
// Returns { all, status } with status saved, unchanged or unsure, or null for an unknown game, kind or an invalid read.
// Returns the same `all` object when nothing is written (an unsure read equal to the stored one).
// reset (the game's checklist.reset) lets an unsure read equal to a stored read from an earlier game day (commissions)
// or game week (pass) be held as a new read that needs confirming, instead of being dropped as unchanged.
function applyRead(all, gameIds, gameId, kind, reading, now = Date.now(), reset = undefined) {
  if (!known(gameIds, gameId) || !KINDS.includes(kind) || !timeOk(now)) return null;
  const values = cleanValues(kind, reading);
  const conf = plain(reading) ? orNull(reading.conf) : null;
  if (!values || !confOk(conf)) return null;
  const base = cleanDaily(all);
  const mine = mineOf(all, gameId);
  const put = (entry) => ({ ...base, [gameId]: entry });
  if (sure(conf)) {
    const { [kind]: _drop, ...held } = mine.held; // eslint-disable-line no-unused-vars
    const status = sameValues(kind, mine[kind], values) ? 'unchanged' : 'saved';
    return { all: put({ ...mine, [kind]: { ...values, at: now, conf }, held }), status };
  }
  const stale = !!reset && !fresh(mine[kind], kind, reset, now)[kind === 'pass' ? 'week' : 'commissions'];
  if (!stale && sameValues(kind, mine[kind], values)) return { all, status: 'unchanged' };
  return { all: put({ ...mine, held: { ...mine.held, [kind]: { ...values, at: now, conf } } }), status: 'unsure' };
}

// "Use this read" (use true) moves the held read to the stored one; "Dismiss" (use false) drops it.
// Returns the new object, or null for an unknown game or kind, or when nothing is held.
function resolveHeld(all, gameIds, gameId, kind, use) {
  if (!known(gameIds, gameId) || !KINDS.includes(kind) || typeof use !== 'boolean') return null;
  const base = cleanDaily(all);
  const mine = mineOf(all, gameId);
  const held = mine.held[kind];
  if (!held) return null;
  const { [kind]: _drop, ...rest } = mine.held; // eslint-disable-line no-unused-vars
  return { ...base, [gameId]: { ...mine, [kind]: use ? held : mine[kind], held: rest } };
}

// Is a read still counted? Commissions: only on the game day they were read. Pass: the week numbers only in the
// game week they were read (the level never expires). Gives { commissions: bool } or { week: bool }.
function fresh(read, kind, reset, now) {
  if (kind === 'pass') {
    const at = read && timeOk(read.at) ? Checklist.gameWeek(read.at, reset) : null;
    return { week: at !== null && at === Checklist.gameWeek(now, reset) };
  }
  const at = read && timeOk(read.at) ? Checklist.gameDay(read.at, reset) : null;
  return { commissions: at !== null && at === Checklist.gameDay(now, reset) };
}

// Only a sure read may tick the checklist. An unsure one (even equal to the stored read) never restores an unticked item.
const tickable = (reading) => !!reading && sure(orNull(reading.conf));

// True when every commission is done (done equals total).
const allDone = (read) => !!read && int(read.total, 1, 9) && read.done === read.total;

// The checklist after a commissions read: ticks the item `check` when the read is full and from today's game day.
// Never unticks. Returns the same object when nothing changes.
function tick(checklist, games, gameId, check, read, now) {
  const game = Array.isArray(games) ? games.find((g) => g && g.id === gameId) : null;
  if (!check || !allDone(read) || !game?.checklist || !fresh(read, 'commissions', game.checklist.reset, now).commissions) return checklist;
  return Checklist.applyCheck(checklist, games, gameId, check, true, now) || checklist;
}

module.exports = { KINDS, cleanDaily, applyRead, resolveHeld, fresh, allDone, tick, tickable };
