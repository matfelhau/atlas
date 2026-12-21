import { effective, visible } from './shelf.js';

// The age rules of Data freshness (docs/specs/195.md). No game module import, so home.js can use them too. Re-exported by src/freshness.js.
export const DAY = 86_400_000;
export const FAST_HOURS = 24;
export const STALE_FACTOR = 4;

export const validTime = (at) => Number.isFinite(at) && at > 0;

// 'fresh' | 'old' | 'stale' | 'none'. A time in the future counts as fresh.
export function freshState(at, now, { pace = 'slow', days = 3 } = {}) {
  if (!validTime(at)) return 'none';
  const age = now - at;
  const freshUpTo = pace === 'fast' ? FAST_HOURS * 3_600_000 : days * DAY;
  const oldUpTo = pace === 'fast' ? days * DAY : STALE_FACTOR * days * DAY;
  if (age <= freshUpTo) return 'fresh';
  return age <= oldUpTo ? 'old' : 'stale';
}

export const freshDays = (state) => state?.settings?.freshDays ?? 3;

export const isShown = (state, game, now) => visible(effective(state?.shelf?.[game.id], game, state?.sessions, now));

export const staleStamina = (state, game, now) => !!game?.stamina
  && freshState(state?.stamina?.[game.id]?.at, now, { pace: 'fast', days: freshDays(state) }) === 'stale';
