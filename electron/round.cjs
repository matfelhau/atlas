// Daily round (spec 147): a list of games opened one after another. Pure logic shared by main and the renderer.
// Atlas only starts a game's own program file (shell.openPath, no arguments) and watches the process list.
// It never sends input to a game. Round state lives in memory in main and is gone after a restart.
//   round = { startedAt, day, endedAt?, games: [{ id, status, seenAt, lastSeen, misses }] }
//   status: pending | current (waiting to be seen) | running | done | skipped | failed (could not start)
const MAX_ORDER = 20;
const MAX_PATH = 400;
const MISSES = 2; // checks in a row without the process before a game counts as closed (about 40 seconds)

const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

const validOrder = (v) => Array.isArray(v) && v.length <= MAX_ORDER && v.every((id) => typeof id === 'string' && ID.test(id)) && new Set(v).size === v.length;
const absolute = (p) => /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('\\\\') || p.startsWith('/');
const validPaths = (v) => isObj(v) && Object.entries(v).every(([id, p]) => ID.test(id) && typeof p === 'string' && p.length <= MAX_PATH && absolute(p) && !/[\0\r\n]/.test(p));

const SETTINGS = {
  defaults: { roundOrder: [], gamePaths: {} },
  valid: { roundOrder: validOrder, gamePaths: validPaths },
};

const baseName = (file) => String(file || '').split(/[\\/]/).pop().toLowerCase();
// True only when the file name is one of the game's own process names (never a launcher).
const pathMatches = (game, file) => !!baseName(file) && (game?.processes || []).some((p) => String(p).toLowerCase() === baseName(file));

// The file to start for a game: the saved path, and only when it is the game's own program file. Anything else gives null.
const launchFile = (game, paths) => { const file = paths && game ? paths[game.id] : null; return typeof file === 'string' && pathMatches(game, file) ? file : null; };
// True when every saved path belongs to a known game and is that game's own program file (used by set-setting).
const pathsMatch = (games, paths) => isObj(paths) && Object.entries(paths).every(([id, file]) => pathMatches((games || []).find((g) => g.id === id), file));

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (now) => { const d = new Date(now); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const has = (running, id) => (running instanceof Set ? running.has(id) : Array.isArray(running) && running.includes(id));
const WAITING = ['current', 'failed'];
const OPEN = ['pending', 'current', 'running', 'failed'];

const entry = (id, running, now) => (has(running, id)
  ? { id, status: 'running', seenAt: now, lastSeen: now, misses: 0 }
  : { id, status: 'pending', seenAt: null, lastSeen: null, misses: 0 });

// The first pending game becomes current when nobody is waiting or running.
function promote(games) {
  if (games.some((g) => g.status === 'current' || g.status === 'running' || g.status === 'failed')) return games;
  const i = games.findIndex((g) => g.status === 'pending');
  return i < 0 ? games : games.map((g, k) => (k === i ? { ...g, status: 'current' } : g));
}

// A new round. launch is the id of the first game to start, or null when it already runs (or there is none).
function start(order, running, now) {
  const ids = (Array.isArray(order) ? order : []).filter((id, i, a) => typeof id === 'string' && a.indexOf(id) === i);
  const games = promote(ids.map((id) => entry(id, running, now)));
  const launch = games[0]?.status === 'current' ? games[0].id : null;
  return { startedAt: now, day: dayKey(now), games, launch };
}

// Picks what happens next once the active game is gone (closed or skipped), using the process list.
// A pending game that is already open becomes running instead of the next one in order getting Start,
// and a promoted game whose process is seen is running at once, so Start is never offered for an open game.
function settle(games, running, now) {
  const run = (g) => ({ ...g, status: 'running', seenAt: now, lastSeen: now, misses: 0 });
  let next = games;
  if (!next.some((g) => g.status === 'current' || g.status === 'running' || g.status === 'failed')) {
    const open = next.find((g) => g.status === 'pending' && has(running, g.id));
    if (open) return next.map((g) => (g === open ? run(g) : g));
  }
  next = promote(next);
  if (next.some((g) => WAITING.includes(g.status) && has(running, g.id))) next = next.map((g) => (WAITING.includes(g.status) && has(running, g.id) ? run(g) : g));
  return next;
}

// One process check. Returns the same object when nothing changed.
function tick(round, running, now) {
  if (!round || round.endedAt) return round;
  let changed = false;
  let games = round.games.map((g) => {
    const on = has(running, g.id);
    if (g.status === 'running') {
      if (on) return g.misses ? (changed = true, { ...g, lastSeen: now, misses: 0 }) : g.lastSeen === now ? g : (changed = true, { ...g, lastSeen: now });
      changed = true;
      return g.misses + 1 >= MISSES ? { ...g, status: 'done', misses: g.misses + 1 } : { ...g, misses: g.misses + 1 };
    }
    if (on && WAITING.includes(g.status)) { changed = true; return { ...g, status: 'running', seenAt: now, lastSeen: now, misses: 0 }; }
    return g;
  });
  // Out of order: another pending game runs while the current one is not seen. It becomes current, the earlier one (current or failed) goes back to pending.
  const waiting = games.find((g) => WAITING.includes(g.status));
  if (waiting && !games.some((g) => g.status === 'running')) {
    const other = games.find((g) => g.status === 'pending' && has(running, g.id));
    if (other) {
      changed = true;
      games = games.map((g) => (g.id === other.id ? { ...g, status: 'running', seenAt: now, lastSeen: now, misses: 0 } : g.id === waiting.id ? { ...g, status: 'pending' } : g));
    }
  }
  const next = settle(games, running, now);
  if (next !== games) changed = true;
  if (!changed) return round;
  const { launch, ...rest } = round; // launch only belongs to the answer of start()
  return { ...rest, games: next };
}

const active = (g) => g.status === 'current' || g.status === 'running' || g.status === 'failed';

// What the 'round' IPC accepts for launch and skip (one place, used by main.cjs and the tests).
const canLaunch = (round, id) => { const g = round?.games.find((x) => x.id === id); return !!g && ['current', 'failed'].includes(g.status); };
const canSkip = (round, id) => id == null || !!round?.games.some((x) => x.id === id);

// Skip a game and move on to the next pending one. id: the row whose Skip was pressed; without it, the first active game.
// running: the process list, so a game that is already open becomes running instead of getting Start.
function skip(round, now, id, running) {
  if (!round || round.endedAt) return round;
  const i = id == null ? round.games.findIndex(active) : round.games.findIndex((g) => g.id === id && active(g));
  if (i < 0) return round;
  const games = settle(round.games.map((g, k) => (k === i ? { ...g, status: 'skipped' } : g)), running, now);
  return { ...round, games, ...(games.some((g) => OPEN.includes(g.status)) ? {} : { endedAt: now }) };
}

// Stop the round. Games still running count as done, games not played become skipped, done games stay.
function end(round, now) {
  if (!round || round.endedAt) return round;
  return { ...round, endedAt: now, games: round.games.map((g) => (g.status === 'running' ? { ...g, status: 'done' } : OPEN.includes(g.status) ? { ...g, status: 'skipped' } : g)) };
}

// The game could not be started: the round waits.
function fail(round, id) {
  if (!round || round.endedAt) return round;
  return { ...round, games: round.games.map((g) => (g.id === id && g.status === 'current' ? { ...g, status: 'failed' } : g)) };
}

const finished = (round) => !!round && !round.games.some((g) => OPEN.includes(g.status));
const current = (round) => (round?.games || []).find(active) || null;

// A round from an earlier local day is gone.
const forToday = (round, now) => (round && round.day === dayKey(now) ? round : null);

module.exports = { canLaunch, canSkip, SETTINGS, MAX_ORDER, MAX_PATH, MISSES, validOrder, validPaths, pathMatches, launchFile, pathsMatch, start, tick, skip, end, fail, finished, current, forToday, dayKey };
