// Results history (64). Reuse the shared calendar and labels without changing the result log.
import { uiDate as dm } from './labels.js';
import { parseDay, resetEvents, serverTime, startOfDay } from './time.js';

export const LOOK_AHEAD = 45 * 86_400_000;
export const readDate = (at) => `${dm(at, { day: 'numeric' })} ${dm(at, { month: 'short' })}`;

function deadline(game, name) {
  const rule = game.resets?.find(r => r.name === name);
  if (!rule?.until) return null;
  const day = parseDay(rule.until);
  return serverTime(day, rule.at) ?? day;
}

export function modeEnded(game, name, now) {
  const end = deadline(game, name);
  return end !== null && now >= end;
}

export function resultModes(modes, runs, game, now) {
  return modes.filter(({ name }) => !modeEnded(game, name, now) || runs.some(r => r.mode === name));
}

export function cycleOf(game, name, at) {
  if (!Number.isFinite(at)) return null;
  const end = deadline(game, name);
  if (end !== null && at >= end) return null;
  const starts = resetEvents(game, at - LOOK_AHEAD, at + LOOK_AHEAD)
    .filter(e => e.name === name).map(e => e.at ?? e.day).sort((a, b) => a - b);
  const start = starts.filter(t => t <= at).at(-1);
  // A confirmed final deadline closes a cycle without starting another one.
  const next = starts.find(t => t > at) ?? end;
  return start == null || next == null ? null : { start, end: next };
}

export function depthText(depth) {
  if (depth?.stage) return `Stage ${depth.stage}`;
  if (depth?.floor && depth?.chamber) return `Floor ${depth.floor}, chamber ${depth.chamber}`;
  if (depth?.act) return `Act ${depth.act}`;
  return 'Unknown';
}

// "16 Dec to 15 Jan": the cycle's first day to its last day (the day before the next reset).
export function cycleText(cycle, at) {
  if (!cycle) return Number.isFinite(at) ? readDate(at) : 'Unknown';
  const last = new Date(cycle.end);
  last.setDate(last.getDate() - 1);
  const day = (t) => `${dm(t, { day: 'numeric' })} ${dm(t, { month: 'short' })}`;
  return `${day(cycle.start)} to ${day(last)}`;
}

const rank = d => d?.floor ? d.floor * 10 + d.chamber : d?.stage ?? d?.act ?? -1;
const metric = (r, value) => value === 'score' ? r.score ?? -1 : -(r.cycles ?? 100);

export function betterRun(a, b, value) {
  // Only modes with an explicit metric rank unconfirmed reads (64).
  // Older modes keep the newest one for review (100).
  if (value == null && !a.sure && !b.sure) return a.at >= b.at ? a : b;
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
  const best = mine?.sure ? mine.run : null;
  return { stars: best?.stars ?? null, score: best?.score ?? null, streak, depth: latest?.depth ?? null };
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
