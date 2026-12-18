import shared from '../electron/breaks.cjs';
import { dayKey, parseDay } from './time.js';

export const { cleanBreaks, canRestToday, rangeError, MAX_TRIPS, MAX_REST } = shared;
export const restDays = (breaks, gameId) => new Set([...shared.restSet(breaks, gameId)].map(parseDay));
export const restsToday = (breaks, gameId, now = Date.now()) => shared.restSet(breaks, gameId).has(dayKey(now));

export function allowance(breaks, now = Date.now()) {
  const used = shared.usedInMonth(breaks, dayKey(now).slice(0,7));
  return { used, of: shared.PER_MONTH, month: new Date(now).toLocaleString('en-GB', { month: 'long' }) };
}

export function timeOffRows(breaks, games, now = Date.now()) {
  const today = dayKey(now);
  const names = new Map(games.map(g => [g.id, g.name]));
  return cleanBreaks(breaks, names.keys()).trips
    .filter(t => t.to.slice(0,7) >= today.slice(0,7))
    .sort((a,b) => a.from.localeCompare(b.from))
    .map(({ id, name, game, from, to }) => ({
      id, name, scope: names.get(game) ?? 'All games', from, to, days: shared.span(from,to),
      state: from > today ? 'coming' : to < today ? 'past' : 'now',
    }));
}
