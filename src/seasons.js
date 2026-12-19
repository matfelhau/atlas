import shared from '../electron/seasons.cjs';
import { realSessions } from './achievements.js';
import { weeklyTracks } from './timeline.js';
import { dayKey, parseDay, activeDays, startOfDay } from './time.js';

export const { MAX_NAME, cleanSeasons, applySeasons } = shared;
const blank = () => ({ names: {}, splits: [], merges: [] });

function leader(byGame, order, previous) {
  const max = Math.max(0, ...Object.values(byGame));
  if (!max) return null;
  return [previous, ...order, ...Object.keys(byGame)].find(id => id != null && byGame[id] === max);
}

export function weeklyMain(sessions, year, gameOrder = []) {
  const { weeks, tracks } = weeklyTracks(sessions, year);
  const order = gameOrder.map(game => game.id ?? game);
  let previous = null;
  return weeks.map(({ from }, i) => {
    const byGame = Object.fromEntries(tracks.map(t => [t.game, t.weeks[i]]));
    const main = leader(byGame, order, previous);
    previous = main;
    return { from, main, byGame };
  });
}

// Derive the automatic starts first. An edit must not change later switch detection.
export function boundaries(weeks, edits = {}) {
  const played = weeks.filter(w => w.main != null);
  if (!played.length) return [];
  const first = dayKey(played[0].from);
  let current = played[0].main;
  const starts = new Map([[first, false]]);
  for (let i = 1; i < played.length; i++) {
    const { main, from } = played[i];
    if (main !== current && main === played[i + 1]?.main) {
      current = main;
      const day = dayKey(from);
      if (!edits.merges?.includes(day)) starts.set(day, false);
    }
  }
  for (const { from } of weeks) {
    const day = dayKey(from);
    if (day > first && edits.splits?.includes(day) && !starts.has(day)) starts.set(day, true);
  }
  return [...starts].sort(([a], [b]) => a.localeCompare(b)).map(([day, manual]) => ({ day, manual }));
}

export function chapters(sessions, year, { games = [], edits, goals = {}, now = Date.now() } = {}) {
  const start = +new Date(year, 0, 1);
  const end = Math.min(+new Date(year + 1, 0, 1), now + 1);
  const list = realSessions(sessions).filter(s => s.start < end && s.end > start && s.end > s.start)
    .map(s => ({ ...s, start: Math.max(start, s.start), end: Math.min(end, s.end) }));
  if (!list.length) return [];
  const order = games.map(g => g.id);
  const weeks = weeklyMain(list, year, order).filter(w => w.from < end);
  const changes = cleanSeasons(edits, year) || blank();
  const starts = boundaries(weeks, changes);
  const isDemoGoal = goal => !!goal.demo || (typeof goal.id === 'string' && goal.id.startsWith('demo-'));
  const done = Object.values(goals || {}).flat().filter(g => g?.status === 'done' && Number.isFinite(g.doneAt) && isDemoGoal(g) === !!list[0].demo);
  return starts.map(({ day, manual }, i) => {
    const weekStart = parseDay(day);
    const from = i ? weekStart : startOfDay(list[0].start);
    const key = dayKey(from);
    const until = starts[i + 1] ? parseDay(starts[i + 1].day) : end;
    const byGame = Object.create(null);
    const splitDays = [];
    for (const week of weeks) {
      if (week.from < weekStart || week.from >= until) continue;
      if (week.from > from) splitDays.push(dayKey(week.from));
      for (const [game, ms] of Object.entries(week.byGame)) byGame[game] = (byGame[game] || 0) + ms;
    }
    const ms = Object.values(byGame).reduce((a, b) => a + b, 0);
    const main = leader(byGame, order);
    return {
      key, n: i + 1, name: changes.names[key] || 'Chapter ' + (i + 1), custom: !!changes.names[key],
      from, to: until - 1, open: i === starts.length - 1 && new Date(now).getFullYear() === year, ms, days: activeDays(list, from, until),
      main, share: ms ? Math.round(byGame[main] * 100 / ms) : 0,
      goalsDone: done.filter(g => g.doneAt >= from && g.doneAt < until).length,
      canMerge: i > 0, manual, splitDays,
    };
  });
}

export function rename(edits, key, name) {
  const next = cleanSeasons(edits) || blank();
  if (!name.trim()) delete next.names[key];
  else next.names[key] = name.trim();
  return next;
}

export function split(edits, day) {
  const next = cleanSeasons(edits) || blank();
  next.merges = next.merges.filter(d => d !== day);
  if (!next.splits.includes(day)) next.splits.push(day);
  return next;
}

export function merge(edits, chapter, list) {
  const next = cleanSeasons(edits) || blank();
  if (list.findIndex(c => c.key === chapter.key) < 1) return next;
  delete next.names[chapter.key];
  next.splits = next.splits.filter(d => d !== chapter.key);
  if (!chapter.manual && !next.merges.includes(chapter.key)) next.merges.push(chapter.key);
  return next;
}
