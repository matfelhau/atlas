// Endgame result log (idea 100): one run per read of an endgame result screen, kept per game.
// Shared by main (scanner and set-endgame-run) and the renderer (src/endgame.js). Pure, tested in test/endgame-log.test.cjs.
// Stored form (store key "endgameLog"): { [gameId]: { runs: [{ at, mode, stars, starsMax, depth, score, cycles, conf, sure, teams }] } }, newest first.
// Depth is { floor, chamber }, { act } or { stage }. Teams are { [slot]: [id | null] }.
const { UNSURE } = require('./scan-confidence.cjs');
const { cleanTeams } = require('./teams.cjs');

const MAX_RUNS = 200;
const REPEAT = 10 * 60 * 1000;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const orNull = (v, ok) => (v === undefined || v === null ? null : ok(v) ? v : undefined);
const sureConf = (conf) => conf === null || conf >= UNSURE;

function cleanDepth(d) {
  if (d === undefined || d === null) return null;
  if (!plain(d)) return undefined;
  const keys = Object.keys(d).sort().join(',');
  if (keys === 'chamber,floor' && int(d.floor, 1, 12) && int(d.chamber, 1, 3)) return { floor: d.floor, chamber: d.chamber };
  if (keys === 'stage' && int(d.stage, 1, 99)) return { stage: d.stage };
  if (keys === 'act' && int(d.act, 1, 10)) return { act: d.act };
  return undefined;
}

// One run, or null when it is not usable. A run needs a mode and at least one of stars, score or depth.
function cleanRun(r) {
  if (!plain(r)) return null;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || r.at <= 0) return null;
  if (typeof r.mode !== 'string' || !r.mode.trim() || r.mode.length > 60) return null;
  const stars = orNull(r.stars, (v) => int(v, 0, 99));
  const starsMax = orNull(r.starsMax, (v) => int(v, 0, 99));
  const depth = cleanDepth(r.depth);
  const conf = orNull(r.conf, (v) => int(v, 0, 100));
  if (stars === undefined || starsMax === undefined || depth === undefined || conf === undefined) return null;
  if (stars !== null && starsMax !== null && stars > starsMax) return null;
  const score = int(r.score, 0, 9999999) ? r.score : null;
  const cycles = int(r.cycles, 0, 99) ? r.cycles : null;
  if (stars === null && depth === null && score === null) return null;
  if (typeof r.sure !== 'boolean') return null;
  const teams = r.teams === undefined || r.teams === null ? {} : plain(r.teams) ? cleanTeams(r.teams) : null;
  if (teams === null) return null;
  return { at: r.at, mode: r.mode, stars, starsMax, depth, score, cycles, conf, sure: r.sure, teams };
}

const known = (gameIds, gameId) => Array.isArray(gameIds) && gameIds.includes(gameId);

function cleanRuns(list) {
  const runs = (Array.isArray(list) ? list : []).map(cleanRun).filter(Boolean);
  runs.sort((a, b) => b.at - a.at);
  return runs.slice(0, MAX_RUNS);
}

// Cleans the whole store value. Invalid runs are dropped, newest first, at most 200 per game.
function cleanLog(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const [gameId, e] of Object.entries(value)) {
    if (typeof gameId !== 'string' || !gameId || gameId.length > 40 || !plain(e)) continue;
    out[gameId] = { runs: cleanRuns(e.runs) };
  }
  return out;
}

// Change only the run list. Preserve sibling collections and the difference
// between a missing field and an explicitly empty one.
function withRuns(all, gameId, runs) {
  const entry = plain(all?.[gameId]) ? all[gameId] : {};
  return { ...(plain(all) ? all : {}), [gameId]: { ...entry, runs } };
}

const sameDepth = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Puts one read into the log. read: { mode, stars, starsMax, depth, conf, teams }. Returns { all, status } with status saved,
// unsure or unchanged (the same result as the newest run of that mode within 10 minutes), or null for an unknown game or an
// invalid read. Returns the same `all` object when nothing is written.
function record(all, gameIds, gameId, read, now = Date.now()) {
  if (!known(gameIds, gameId) || !plain(read) || typeof now !== 'number' || !Number.isFinite(now) || now <= 0) return null;
  const conf = read.conf === undefined ? null : read.conf;
  const run = cleanRun({ stars: null, starsMax: null, depth: null, ...read, conf, at: now, sure: sureConf(conf), teams: read.teams });
  if (!run) return null;
  const base = cleanLog(all);
  const mine = base[gameId]?.runs || [];
  const last = mine.find((r) => r.mode === run.mode);
  if (last && last.stars === run.stars && last.score === run.score && last.cycles === run.cycles && sameDepth(last.depth, run.depth) && now - last.at < REPEAT) return { all, status: 'unchanged' };
  // A run is identified by mode + at, so two runs of one mode never share a time: a clash moves the newer one on by 1 ms.
  while (mine.some((r) => r.mode === run.mode && r.at === run.at)) run.at += 1;
  return { all: withRuns(all, gameId, cleanRuns([run, ...mine])), status: run.sure ? 'saved' : 'unsure' };
}

// A change from the Results widget. value: { confirm: at, mode } sets sure on that run, { remove: at, mode } deletes it. A run is
// identified by its mode and its time together (two modes can be read in the same millisecond). Nothing else is accepted. Returns the new object, or null for bad input, an unknown game or an unknown run.
function applyRun(all, gameIds, gameId, value) {
  if (!known(gameIds, gameId) || !plain(value)) return null;
  const keys = Object.keys(value);
  const action = keys.find((k) => k === 'confirm' || k === 'remove');
  if (keys.length !== 2 || !action || !keys.includes('mode')) return null;
  const at = value[action];
  if (typeof at !== 'number' || !Number.isFinite(at) || typeof value.mode !== 'string') return null;
  const base = cleanLog(all);
  const runs = base[gameId]?.runs || [];
  const i = runs.findIndex((r) => r.at === at && r.mode === value.mode);
  if (i < 0) return null;
  const next = action === 'remove' ? runs.filter((_, k) => k !== i) : runs.map((r, k) => (k === i ? { ...r, sure: true } : r));
  return withRuns(all, gameId, next);
}

// True when the log holds runs for the game. Used to decide if demo rows are shown instead.
function hasRuns(all, gameId) {
  return (cleanLog(all)[gameId]?.runs || []).length > 0;
}

module.exports = { cleanLog, cleanRun, record, applyRun, hasRuns, sureConf, MAX_RUNS, REPEAT };
