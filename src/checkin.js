// Pure helpers for the Daily check-in widget (spec 129). Validation and storage are shared with main (electron/checkin.cjs).
import checkin from '../electron/checkin.cjs';
import checklist from '../electron/checklist.cjs';

export const { validateConfig, read, applyCheckin, MAX_DAYS } = checkin;

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const dayMs = (key) => Date.parse(`${key}T00:00:00Z`);
const keyOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// One game's row: the check-in day, whether it is marked, the days marked this month and the days missed.
// missed is null (Unknown) without a since day; days before since are never counted, and today is never missed.
export function checkinRow(game, entry, now) {
  const c = game.checkin;
  const today = checklist.gameDay(now, c.reset);
  const days = Array.isArray(entry?.days) ? entry.days : [];
  const since = typeof entry?.since === 'string' ? entry.since : null;
  const month = today.slice(0, 7);
  const set = new Set(days);
  let missed = null;
  if (since) {
    const first = since > `${month}-01` ? since : `${month}-01`;
    missed = 0;
    for (let t = dayMs(first); keyOf(t) < today; t += DAY) if (!set.has(keyOf(t))) missed += 1;
  }
  return {
    game, name: c.name, url: c.url, today, done: set.has(today),
    marked: days.filter((d) => d.slice(0, 7) === month).length, missed,
    resetAt: (checklist.dayNum(now, c.reset) + 1) * DAY + c.reset.hour * HOUR - c.reset.utcOffset * HOUR,
  };
}

// One row per game with a check-in, in game order. all is the store value.
export const rows = (games, all, now) => (games || []).filter((g) => g.checkin).map((g) => checkinRow(g, all?.[g.id], now));
