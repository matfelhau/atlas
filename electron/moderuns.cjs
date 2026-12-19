// Shared by the main process and the renderer. Only new runs must match today's lists.
const { gameWeek } = require('./checklist.cjs');

const MAX_RUNS = 500;
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.length <= 60 && !!v.trim();
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const findMode = (config, id) => config.modes.find(m => m.id === id);
const validPoints = (mode, value) => mode && mode.pointsLabel !== null && integer(value, 0, mode.pointsMax ?? 999999);

function cleanRun(run, config) {
  if (!record(run) || !config) return null;
  const { id, at, mode, level, path = null, stage = null, score = null, cleared } = run;
  if (!text(id) || !integer(at, 0, 8.64e15) || !text(mode) || typeof cleared !== 'boolean') return null;
  if (!text(level) && !integer(level, 1, 99)) return null;
  if (path !== null && !text(path) || stage !== null && !text(stage)) return null;
  if (score !== null && !integer(score, 0, 9999999)) return null;
  return { id, at, mode, level, path, stage, score, cleared };
}

function read(all, games, now = Date.now()) {
  const out = {};
  if (!record(all) || !Array.isArray(games)) return out;
  for (const game of games) {
    const config = game?.modeRuns;
    const entry = all[game?.id];
    if (!config?.modes?.length || !record(entry)) continue;
    const week = gameWeek(now, game.checklist?.reset, 1);
    const weekly = {};
    if (week && record(entry.weekly)) {
      for (const mode of config.modes) {
        const saved = entry.weekly[mode.id];
        if (saved?.week === week && validPoints(mode, saved.points)) weekly[mode.id] = { week, points: saved.points };
      }
    }
    const log = [];
    const seen = new Set();
    for (const row of Array.isArray(entry.log) ? entry.log : []) {
      const run = cleanRun(row, config);
      if (!run || seen.has(run.id)) continue;
      seen.add(run.id);
      log.push(run);
    }
    log.sort((a, b) => b.at - a.at);
    if (log.length || Object.keys(weekly).length) out[game.id] = { weekly, log: log.slice(0, MAX_RUNS) };
  }
  return out;
}

function applyAction(all, games, gameId, action, now = Date.now()) {
  const game = Array.isArray(games) && games.find(g => g?.id === gameId);
  const config = game?.modeRuns;
  if (!config?.modes?.length || !record(action) || Object.keys(action).length !== 1) return null;
  const next = read(all, games, now);
  const entry = next[gameId] || { weekly: {}, log: [] };
  const { weekly, log } = entry;
  const [key] = Object.keys(action);
  if (key === 'points') {
    const week = gameWeek(now, game.checklist?.reset, 1);
    if (!week || !record(action.points)) return null;
    const { mode, value } = action.points;
    const selected = findMode(config, mode);
    if (!selected || selected.pointsLabel === null) return null;
    if (value === null) delete weekly[mode];
    else if (validPoints(selected, value)) weekly[mode] = { week, points: value };
    else return null;
  } else if (key === 'add') {
    if (!record(action.add)) return null;
    const mode = findMode(config, action.add.mode);
    if (!mode) return null;
    // A second save in the same millisecond must not replace the first.
    const ids = new Set(log.map(r => r.id));
    let suffix = 0;
    let id = String(now);
    while (ids.has(id)) id = now + '-' + ++suffix;
    const run = cleanRun({ ...action.add, id, at: now }, config);
    if (!run || (mode.levels.length ? !mode.levels.includes(run.level) : !integer(run.level, 1, 99))) return null;
    if (run.path !== null && !config.paths.includes(run.path)) return null;
    if (run.stage !== null && !mode.stages.some(s => s.id === run.stage)) return null;
    log.unshift(run);
    if (log.length > MAX_RUNS) {
      log.sort((a, b) => b.at - a.at);
      if (log.pop() === run) return null;
    }
  } else if (key === 'remove') {
    const index = log.findIndex(r => r.id === action.remove);
    if (index < 0) return null;
    log.splice(index, 1);
  } else return null;
  if (log.length || Object.keys(weekly).length) next[gameId] = entry;
  else delete next[gameId];
  return next;
}

module.exports = { MAX_RUNS, cleanRun, read, applyAction };
