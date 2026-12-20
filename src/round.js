// Daily round (spec 147): the rows the widget shows. Testes i test/round-ui.test.mjs. The round itself
// (start, tick, skip, end) is electron/round.cjs; it lives in main and arrives as state.round.
import shared from '../electron/round.cjs';
import { railGames } from './shelf.js';
import { overview } from './checklist.js';

export const { MAX_ORDER, finished, current, forToday } = shared;
export const MAX_TASKS = 5;

const pad = (n) => String(n).padStart(2, '0');
// Fixed clock time in the user's time zone, never a countdown.
export const clock = (ms) => (Number.isFinite(ms) ? `${pad(new Date(ms).getHours())}:${pad(new Date(ms).getMinutes())}` : '');
// No play time stays 0m; any play time shows at least 1m.
export function minutes(ms) {
  const t = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const m = t ? Math.max(1, Math.round(t / 60000)) : 0;
  return m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`;
}

const hasList = (game) => !!game?.checklist;

// Default order: Main and Side games in rail order that have a checklist.
export function defaultOrder(state, now) {
  return railGames(state?.games || [], state?.shelf, state?.sessions, state?.pins?.favourites, [], null, now).filter(hasList).map((g) => g.id);
}

// The order in use: settings.roundOrder when set (unknown ids and games without a checklist dropped), else the default.
export function order(state, now) {
  const saved = state?.settings?.roundOrder;
  if (!Array.isArray(saved) || !saved.length) return defaultOrder(state, now);
  const byId = new Map((state?.games || []).filter(hasList).map((g) => [g.id, g]));
  return saved.filter((id, i) => byId.has(id) && saved.indexOf(id) === i);
}

// One row per game in the order (or in the round, when one is on screen).
export function roundRows(state, now) {
  const round = shared.forToday(state?.round, now);
  const byId = new Map((state?.games || []).map((g) => [g.id, g]));
  const ids = round ? round.games.map((g) => g.id) : order(state, now);
  const open = new Map(overview([...byId.values()].filter(hasList), state?.checklist, now).rows.map((r) => [r.game.id, r.daily.filter((i) => !i.done)]));
  const paths = state?.settings?.gamePaths || {};
  return ids.filter((id) => byId.has(id)).map((id) => {
    const game = byId.get(id);
    const g = round?.games.find((x) => x.id === id);
    const status = g ? g.status : 'idle';
    const left = open.get(id) || [];
    const showTasks = status === 'current' || status === 'running' || status === 'failed';
    const pathKnown = typeof paths[id] === 'string' && paths[id] !== '';
    let text = left.length ? `${left.length} ${left.length === 1 ? 'task' : 'tasks'} left` : 'No tasks left';
    // Closed with tasks left (Maya M27): a neutral "Closed" line, never a green "Done". The round still moves on.
    const closed = status === 'done' && left.length > 0;
    if (closed) text = `Closed · ${text}`;
    else if (status === 'done') text = `Done ${clock(g.lastSeen)} · ${minutes(g.lastSeen - g.seenAt)}`;
    return {
      game, status, text, closed,
      tasks: showTasks ? left.slice(0, MAX_TASKS) : [],
      more: showTasks ? Math.max(0, left.length - MAX_TASKS) : 0,
      canStart: !!round && !round.endedAt && (status === 'current' || status === 'failed') && pathKnown,
      pathKnown,
    };
  });
}

// Numbers for the finished line: only done games count.
export function summary(round) {
  const done = (round?.games || []).filter((g) => g.status === 'done');
  const ms = done.reduce((sum, g) => sum + Math.max(0, (g.lastSeen ?? 0) - (g.seenAt ?? 0)), 0);
  const last = Math.max(0, ...done.map((g) => g.lastSeen ?? 0));
  return { games: done.length, ms, endedAt: round?.endedAt ?? (last || round?.startedAt || null) };
}

export function summaryText(round) {
  const s = summary(round);
  return `Round finished ${clock(s.endedAt)}. ${s.games} ${s.games === 1 ? 'game' : 'games'}, ${minutes(s.ms)} played.`;
}

// Edit order: move an id one step; returns the same array at the ends.
export function moveId(ids, id, by) {
  const i = ids.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// Edit order panel: every game with a checklist, the included ones (ids) first in their order.
export function editList(state, ids) {
  const all = (state?.games || []).filter(hasList).map((g) => g.id);
  const on = ids.filter((id) => all.includes(id));
  return [...on, ...all.filter((id) => !on.includes(id))].map((id) => ({ id, on: on.includes(id) }));
}
