// Results history (64). Reuse the shared calendar and labels without changing the result log.
import { cycleOf as scheduledCycle, cycleText as rangeText, depthText as baseDepth, readDate, LOOK_AHEAD } from './endgame.js';
import { parseDay, resetEvents, serverTime, startOfDay } from './time.js';

function deadline(game, name) {
  const rule = game.resets?.find(r => r.name === name);
  if (!rule?.until) return null;
  const day = parseDay(rule.until);
  return serverTime(day, rule.at) ?? day;
}

export function resultModes(modes, runs, game, now) {
  return modes.filter(({ name }) => {
    const end = deadline(game, name);
    return end === null || now < end || runs.some(r => r.mode === name);
  });
}

export function cycleOf(game, name, at) {
  if (!Number.isFinite(at)) return null;
  const end = deadline(game, name);
  if (end !== null && at >= end) return null;
  const cycle = scheduledCycle(game, name, at);
  if (cycle || end === null) return cycle;
  // The final deadline closes the last cycle but is not itself a new reset.
  const last = resetEvents(game, at - LOOK_AHEAD, at).filter(e => e.name === name).at(-1);
  return last ? { start: last.at ?? last.day, end } : null;
}

export const cycleText = (cycle, at) => !cycle && Number.isFinite(at) ? readDate(at) : rangeText(cycle);
export const depthText = depth => depth?.stage ? `Stage ${depth.stage}` : baseDepth(depth);
const rank = d => d?.floor ? d.floor * 10 + d.chamber : d?.stage ?? d?.act ?? -1;
const metric = (r, value) => value === 'score' ? r.score ?? -1 : -(r.cycles ?? 100);

export function betterRun(a, b, value = 'stars') {
  if (a.sure !== b.sure) return a.sure ? a : b;
  const diff = (a.stars ?? -1) - (b.stars ?? -1) || metric(a, value) - metric(b, value)
    || rank(a.depth) - rank(b.depth) || a.at - b.at;
  return diff >= 0 ? a : b;
}

export function resultRows(runs, game, name, value = game.endgameRead?.[name]?.value) {
  const rows = new Map();
  for (const run of runs || []) {
    if (run?.mode !== name || !Number.isFinite(run.at)) continue;
    const cycle = cycleOf(game, name, run.at);
    const key = cycle ? cycle.start : 'day-' + startOfDay(run.at);
    const prev = rows.get(key);
    const best = prev ? betterRun(prev.run, run, value) : run;
    const latest = run.sure && (!prev?.latest || run.at > prev.latest.at) ? run : prev?.latest ?? null;
    rows.set(key, { cycle, run: best, sure: !!latest, latest });
  }
  return [...rows.values()].sort((a, b) => b.run.at - a.run.at);
}

export function resultStats(rows, starsMax, game, name, now) {
  const current = cycleOf(game, name, now);
  const mine = current && rows.find(r => r.cycle?.start === current.start);
  const latest = rows.find(r => r.sure)?.latest;
  let streak = null;
  if (Number.isInteger(starsMax)) {
    streak = 0;
    let prev = null;
    for (const r of rows) {
      if (!prev && !r.sure) continue;
      if (!r.cycle || !r.sure || r.run.stars !== starsMax || (prev && prev.start !== r.cycle.end)) break;
      streak++;
      prev = r.cycle;
    }
  }
  return { stars: mine?.sure ? mine.run.stars ?? null : null, streak, depth: latest?.depth ?? null };
}

export const isZeroCycle = run => run?.sure === true && run.cycles === 0;
export const zeroCycleCount = rows => rows.filter(r => isZeroCycle(r.run)).length;
export const showCycles = (read, runs) => !!read?.cyclesLabel || runs.some(r => r.cycles != null);

export function historyScale(values, value, starsMax) {
  return value === 'stars' && starsMax > 0 ? starsMax : Math.max(0, ...values);
}

export function historyBars(rows, value = 'stars', starsMax = null, limit = 8) {
  const shown = rows.slice(0, Math.max(0, Math.min(8, limit))).reverse();
  const values = shown.map(r => r.sure ? r.run[value] ?? null : null);
  const max = historyScale(values, value, starsMax);
  return shown.map(({ cycle, run }, i) => {
    const at = cycle?.start ?? run.at;
    const n = values[i];
    return {
      key: cycle ? cycle.start : 'day-' + startOfDay(at), label: readDate(at), value: n,
      pct: n !== null && max > 0 ? Math.min(100, n / max * 100) : 0,
      unknown: n === null, gold: n !== null && isZeroCycle(run), now: i === shown.length - 1,
    };
  });
}

export function hoverText(bar, value = 'stars') {
  const unit = value === 'score' ? 'points' : 'stars';
  const text = bar.unknown || bar.value == null ? 'Unknown' : bar.value.toLocaleString('en-US') + ' ' + unit;
  return bar.label + ' \u00b7 ' + text;
}
