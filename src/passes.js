import shared from '../electron/passes.cjs';
import { gameDay, nextReset } from './checklist.js';

export const { MAX_LEFT, MAX_DAYS, CONFIRM_DAYS, changePass, validateConfig, read, applyPass } = shared;
const dayDiff = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;

export function passRow(game, pass, entry, now) {
  const reset = game.checklist.reset;
  const today = gameDay(now, reset);
  const last = entry?.last ?? null;
  const state = !last ? 'none' : today <= last ? 'active' : 'ended';
  const daysLeft = state === 'active' ? dayDiff(last, today) + 1 : null;
  let collection = null;
  if (state === 'active') {
    const days = entry.days || [];
    const recent = days.some(d => d < today && dayDiff(today, d) <= CONFIRM_DAYS);
    collection = days.includes(today) ? 'collected' : recent ? 'open' : 'unknown';
  }
  return { game, id: pass.id, name: pass.name, state, daysLeft, last, today, collection, resetAt: nextReset(now, reset) };
}

export function rows(games, all, now) {
  const data = read(all, games, now);
  return (Array.isArray(games) ? games : []).flatMap(game =>
    Array.isArray(game?.passes) && game.checklist?.reset
      ? game.passes.map(p => passRow(game, p, data[game.id]?.[p.id], now)) : []);
}

export function collectActions(games, all, now) {
  return rows(games, all, now).filter(r => r.state === 'active' && r.collection === 'open');
}
