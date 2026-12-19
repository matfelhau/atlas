import shared from '../electron/moderuns.cjs';
import { gameWeek, nextReset } from './checklist.js';
import { uiDate } from './labels.js';
import { clock } from './time.js';

export const { cleanRun, read, applyAction, MAX_RUNS } = shared;

// The shared reader has already removed points from earlier game weeks.
export function pointsThisWeek(entry, modeId) {
  return entry?.weekly?.[modeId]?.points ?? null;
}

export function runsThisWeek(log, modeId, reset, now) {
  const week = gameWeek(now, reset, 1);
  if (!week) return 0;
  return log.filter(r => r.mode === modeId && gameWeek(r.at, reset, 1) === week).length;
}

export function levelRank(level, levels) {
  return Number.isInteger(level) ? level : levels.indexOf(level);
}

// A logged zero is a score. A blank score loses the tie to it.
function better(a, b, levels) {
  return levelRank(a.level, levels) - levelRank(b.level, levels)
    || (a.score ?? -1) - (b.score ?? -1)
    || a.at - b.at;
}

export function bestRun(log, mode) {
  let best = null;
  for (const run of log) {
    if (!run.cleared || run.mode !== mode.id) continue;
    if (!best || better(run, best, mode.levels) > 0) best = run;
  }
  return best;
}

export function stageBest(log, mode) {
  const best = new Map();
  for (const run of log) {
    if (!run.cleared || run.mode !== mode.id || !run.stage) continue;
    const previous = best.get(run.stage);
    if (!previous || better(run, previous, mode.levels) > 0) best.set(run.stage, run);
  }
  return mode.stages.map(({ id, name }) => ({ id, name, level: best.get(id)?.level ?? null }));
}

export function pathCounts(log, limit = 6) {
  const counts = new Map();
  for (const { path } of log) {
    if (path) counts.set(path, (counts.get(path) || 0) + 1);
  }
  return Array.from(counts, ([name, runs]) => ({ name, runs }))
    .sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function recent(log, limit = 10) {
  return [...log].sort((a, b) => b.at - a.at).slice(0, limit);
}

export function resetLine(reset, now) {
  const at = nextReset(now, reset, 1);
  return at === null ? '' : `Resets ${uiDate(at, { weekday: 'long' })} ${clock(at)}`;
}

const blank = value => value == null || (typeof value === 'string' && !value.trim());
const whole = (value, min, max) => {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value);
  return Number.isInteger(value) && value >= min && value <= max;
};

export function runError(form, config) {
  const mode = config.modes.find(m => m.id === form.mode);
  if (!mode) return 'Pick a mode';
  const validLevel = mode.levels.length ? mode.levels.includes(form.level) : whole(form.level, 1, 99);
  if (!validLevel) return 'Difficulty must be 1 to 99';
  if (!blank(form.score) && !whole(form.score, 0, 9999999)) return 'Score must be a whole number';
  return null;
}

export function pointsError(text, mode) {
  const max = mode.pointsMax ?? 999999;
  return blank(text) || whole(text, 0, max) ? null : `Points must be 0 to ${max.toLocaleString('en-US')}`;
}
