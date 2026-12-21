// One "waiting today" signal per game (spec 168, Maya M36), shared with #167. Pure logic, tested in test/waiting.test.mjs.
// The rows are the ones Home › Today builds from (doNow, one status source). No countdowns and no made-up values.
import { doNow } from './doNow.js';
import { effective, visible } from './shelf.js';

// { hidden, games: { [gameId]: { rows, dailyLeft } } }. A game without rows has no entry.
// Shelved games take no part, the same as on Home (todayList).
export function waitingByGame(state, mods = {}, now = Date.now(), details = {}) {
  const games = (Array.isArray(state?.games) ? state.games : [])
    .filter((g) => visible(effective(state?.shelf?.[g.id], g, state?.sessions, now)));
  const d = doNow({ ...state, games }, mods, now, Infinity, details);
  const out = {};
  for (const r of d.rows) {
    const entry = (out[r.game] ??= { rows: [], dailyLeft: null });
    entry.rows.push(r);
    if (r.kind === 'daily') entry.dailyLeft = r.act.itemIds.length;
  }
  return { hidden: d.hidden, games: out };
}
