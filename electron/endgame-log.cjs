// Endgame result log (ideas 100 and 157): one run per read of an endgame result screen, kept per game.
// Shared by main (scanner and set-endgame-run) and the renderer (src/endgame.js). Pure, tested in test/endgame-log.test.cjs.
// Stored form (store key "endgameLog"): { [gameId]: { targets: [{ id, name, attempts }], runs: [{ at, mode, stars, starsMax, depth, score, rank, cycles, conf, sure, teams }] } }, newest first.
// Depth is { floor, chamber }, { act } or { stage }. Teams are { [slot]: [id | null] }.
const { UNSURE } = require('./scan-confidence.cjs');
const { cleanTeams, sanitizeForGame } = require('./teams.cjs');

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

// One run, or null when it is not usable. A run needs a mode and at least one of stars, score, rank or depth.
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
  const score = int(r.score, 0, 99_999_999) ? r.score : null;
  const rank = orNull(r.rank, v => typeof v === 'string' && v.length <= 3 && v.trim().length > 0);
  if (rank === undefined) return null;
  const cycles = int(r.cycles, 0, 99) ? r.cycles : null;
  if (stars === null && depth === null && score === null && rank === null) return null;
  if (typeof r.sure !== 'boolean') return null;
  const teams = r.teams === undefined || r.teams === null ? {} : plain(r.teams) ? cleanTeams(r.teams) : null;
  if (teams === null) return null;
  return { at: r.at, mode: r.mode, stars, starsMax, depth, score, rank, cycles, conf, sure: r.sure, teams };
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
    out[gameId] = { runs: cleanRuns(e.runs), targets: cleanTargets(e.targets) };
  }
  return out;
}

// Absence means the player has never started a target. An explicit empty list
// after deleting the last one keeps sample targets hidden, even after another scan.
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
  if (last && last.stars === run.stars && last.score === run.score && last.rank === run.rank && last.cycles === run.cycles && sameDepth(last.depth, run.depth) && now - last.at < REPEAT) return { all, status: 'unchanged' };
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

// Manual attempts (#157) are independent of scanner results.
const MAX_TARGETS = 20;
const MAX_ATTEMPTS = 200;
const NAME_MAX = 60;
const NOTE_MAX = 120;

const validTime = t => Number.isSafeInteger(t) && t >= 0 && t <= 8640000000000000;
const nameOf = text => typeof text === 'string' ? text.trim().slice(0, NAME_MAX) : '';

function cleanAttempt(a) {
  if (!plain(a) || !validTime(a.at) || typeof a.won !== 'boolean') return null;
  const team = cleanTeams({ t: a.team }, ['t']).t;
  const note = typeof a.note === 'string' ? a.note.trim().slice(0, NOTE_MAX) : '';
  return { at: a.at, won: a.won, team, note };
}

function cleanTargets(list) {
  const targets = [];
  const seen = new Set();
  for (const t of Array.isArray(list) ? list : []) {
    if (!plain(t) || typeof t.id !== 'string' || !/^t\d+$/.test(t.id) || seen.has(t.id)) continue;
    const name = nameOf(t.name);
    if (!name) continue;
    seen.add(t.id);
    const attempts = (Array.isArray(t.attempts) ? t.attempts : []).map(cleanAttempt).filter(Boolean)
      .sort((a, b) => a.at - b.at).slice(0, MAX_ATTEMPTS);
    targets.push({ id: t.id, name, attempts });
    if (targets.length === MAX_TARGETS) break;
  }
  return targets;
}

function applyTarget(all, gameIds, gameId, value, now, teams) {
  if (!known(gameIds, gameId) || !plain(value) || Object.keys(value).length !== 1) return null;
  const key = Object.keys(value)[0];
  const input = value[key];
  const entry = plain(all) && Object.hasOwn(all, gameId) && plain(all[gameId]) ? all[gameId] : {};
  const targets = cleanTargets(entry.targets);
  if (key === 'add') {
    const name = nameOf(input);
    if (!name || targets.length >= MAX_TARGETS || !validTime(now)) return null;
    let n = now;
    while (targets.some(t => t.id === 't' + n)) n++;
    targets.push({ id: 't' + n, name, attempts: [] });
  } else {
    const id = key === 'attempt' ? input?.id : input;
    const index = targets.findIndex(t => t.id === id);
    if (index < 0) return null;
    const { attempts } = targets[index];
    if (key === 'remove') targets.splice(index, 1);
    else if (key === 'undo') {
      if (!attempts.length) return null;
      attempts.pop();
    } else if (key === 'attempt') {
      if (!plain(input) || !plain(teams) || typeof input.slot !== 'string' || !Object.hasOwn(teams, input.slot) ||
          attempts.length >= MAX_ATTEMPTS || attempts.some(a => a.won)) return null;
      const attempt = cleanAttempt({ at: now, won: input.won, team: teams[input.slot], note: input.note });
      // Undo pops the latest entry. Do not backdate an attempt or fabricate a later time.
      if (!attempt || (attempts.length && attempt.at < attempts.at(-1).at)) return null;
      attempts.push(attempt);
    } else return null;
  }
  return { ...(plain(all) ? all : {}), [gameId]: { ...entry, runs: Array.isArray(entry.runs) ? entry.runs : [], targets } };
}

// Both processes use the configured slots, including slots not yet filled in Teams.
// Main supplies only the stored roster and its own clock.
function saveTarget(all, games, gameId, value, now, savedTeams) {
  const slots = games.find(g => g.id === gameId)?.firstClearSlots;
  if (!Array.isArray(slots) || !slots.length) return null;
  if (plain(value?.attempt) && Object.keys(value.attempt).some(k => !['id', 'won', 'slot', 'note'].includes(k))) return null;
  const teams = cleanTeams(sanitizeForGame(games, gameId, savedTeams), slots);
  return applyTarget(all, games.map(g => g.id), gameId, value, now, teams);
}

module.exports = { saveTarget, MAX_TARGETS, MAX_ATTEMPTS, NAME_MAX, NOTE_MAX, cleanAttempt, cleanTargets, applyTarget, cleanLog, cleanRun, record, applyRun, hasRuns, sureConf, MAX_RUNS, REPEAT };
