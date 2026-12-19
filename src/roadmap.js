import { gameEvents, parseDay, startOfDay } from './time.js';
import { dayDiff, measure, pace, paceLabel, series, validDay } from './goals.js';
import { effective } from './shelf.js';
import { MONTHS } from './labels.js';

// Windows and lanes use an exclusive end. All positions follow local calendar days.
function shift(day, by) {
  const date = new Date(day);
  return date.setDate(date.getDate() + by);
}

export function roadmapWindow(now) {
  const date = new Date(now);
  const first = offset => +new Date(date.getFullYear(), date.getMonth() + offset, 1);
  const months = Array.from({ length: 6 }, (_, i) => ({ t: first(i), label: MONTHS[(date.getMonth() + i) % 12] }));
  return { from: first(0), to: first(6), months };
}

export function pos(t, win) {
  return Math.max(0, Math.min(1, dayDiff(win.from, t) / dayDiff(win.from, win.to)));
}

function shown(games, shelf, sessions, now) {
  return games.filter(game => game.patches?.known?.length &&
    effective(shelf?.[game.id], game, sessions, now) !== 'dropped');
}

function versionsFor(game, win, now, events = gameEvents(game, win.to)) {
  const today = startOfDay(now);
  const list = events.filter(event => event.kind === 'update');
  return list.map(({ version, day, expected }, i) => {
    // No cycle means no projection. Show the last known version through today or its announced day.
    const next = list[i + 1]?.day ?? (game.patches.cycle ? win.to : shift(Math.max(day, today), 1));
    const start = Math.max(day, win.from);
    const end = Math.min(next, win.to);
    return { version, day, start, end, expected, current: start <= today && today < end };
  }).filter(v => v.start < v.end);
}

export function lanes(games, shelf, sessions, win, now) {
  return shown(games, shelf, sessions, now).map(game => ({ game, versions: versionsFor(game, win, now) }));
}

// Include undated games here, as their active goals still have deadlines.
// ctxFor(game, goal) supplies the same sessions and owned IDs used by Goals.
export function goalMarks(goalsByGame, games, ctxFor, win, now) {
  const marks = [];
  for (const game of games) {
    const goals = goalsByGame?.[game.id];
    if (!Array.isArray(goals) || !goals.length) continue;
    const events = gameEvents(game, win.to);
    const versions = versionsFor(game, win, now, events);
    for (const goal of goals) {
      if (goal?.status !== 'active' || !validDay(goal.deadline)) continue;
      const day = parseDay(goal.deadline);
      if (day < win.from || day >= win.to) continue;
      const v = versions.find(item => item.start <= day && day < item.end);
      const last = events.findLast(event => event.day <= day);
      const phase2 = !!v && last?.kind === 'phase2' && last.version === v.version;
      const ctx = ctxFor(game, goal);
      const p = pace(goal, measure(goal, ctx, now), series(goal, ctx, now), now);
      marks.push({ game, goal, day, version: v?.version ?? null, expected: v?.expected ?? false, phase2, state: p.state, label: paceLabel(p) });
    }
  }
  return marks.sort((a, b) => a.day - b.day);
}

function upcoming(games, shelf, sessions, win, now) {
  const from = Math.max(win.from, startOfDay(now));
  return shown(games, shelf, sessions, now).flatMap(game => gameEvents(game, win.to)
    .filter(e => e.day >= from && e.day < win.to)
    .map(e => ({ ...e, game }))).sort((a, b) => a.day - b.day);
}

export function nextVersions(games, shelf, sessions, win, now, n = 3) {
  return upcoming(games, shelf, sessions, win, now).filter(e => e.kind === 'update').slice(0, n)
    .map(({ game, version, day, expected }) => ({ game, version, day, expected, days: dayDiff(now, day) }));
}

// Return the first and last quiet dates, both inclusive, for the date range label.
export function quietStretches(games, shelf, sessions, win, now, n = 3) {
  const events = upcoming(games, shelf, sessions, win, now);
  const stretches = [];
  let from = Math.max(win.from, startOfDay(now));
  for (const { day } of [...events, { day: win.to }]) {
    const days = dayDiff(from, day);
    if (days >= 7) stretches.push({ from, to: shift(day, -1), days });
    from = shift(day, 1);
  }
  return stretches.sort((a, b) => b.days - a.days).slice(0, n);
}
