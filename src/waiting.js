// One "waiting today" signal per game (spec 168, Maya M36), shared with #167. Pure logic, tested in test/waiting.test.mjs.
// The rows are the ones Home › Today builds from (doNow, one status source). No countdowns and no made-up values.
import { doNow } from './doNow.js';
import { effective, visible } from './shelf.js';
import { summary } from './stamina.js';
import { ago, stats } from './time.js';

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

const rowsOf = (waiting, gameId) => waiting?.games?.[gameId]?.rows || [];

export const hasDot = (waiting, gameId, on) => !!on && !waiting?.hidden && rowsOf(waiting, gameId).length > 0;

// What the card of one game shows.
export function railCard(game, waiting, state, now = Date.now(), max = 3) {
  const all = rowsOf(waiting, game.id);
  let played = 'Running now';
  if (!(state?.playing || []).includes(game.id)) {
    const { last } = stats(Array.isArray(state?.sessions) ? state.sessions : [], game.id);
    played = last ? `Last played ${ago(last, now).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}` : 'Not played yet';
  }
  return {
    name: game.name,
    played,
    rows: all.slice(0, max).map(({ key, title, reason }) => ({ key, title, reason })),
    more: Math.max(0, all.length - max),
    stamina: game.stamina ? { label: game.stamina.name, text: summary(state?.stamina?.[game.id], now, game.stamina)?.text ?? 'Unknown' } : null,
    status: waiting?.hidden ? 'unknown' : all.length ? 'waiting' : 'calm',
  };
}

// Accessible name of the game link.
export function railLabel(game, count, running) {
  const waiting = count > 0 ? `, ${count} ${count === 1 ? 'thing' : 'things'} waiting today` : '';
  return `${game.name}${waiting}${running ? ' (running)' : ''}`;
}

// Top of the card in px: level with the icon, moved up so it never passes the bottom of the window.
export function cardTop({ iconTop, cardHeight, viewport, pad = 8 }) {
  if (![iconTop, cardHeight, viewport].every(Number.isFinite)) return pad;
  return Math.max(pad, Math.min(iconTop, viewport - cardHeight - pad));
}
