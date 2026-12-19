// Weekly caps (spec 141): pure rows for the block under a game's lane in Reset lanes. Tested in test/weekly-caps.test.mjs.
// Stored reads are cleaned by electron/weeklycaps.cjs (shared with main). A read belongs to the game week it was made in,
// so after the weekly reset every row is unknown again without any write. Never a countdown: resetAt is a fixed time.
import WeeklyCaps from '../electron/weeklycaps.cjs';
import { gameWeek, isDone, items, nextReset } from './checklist.js';

const RANK = { part: 0, unknown: 1, done: 2 };

// One row per cap in the game file, ordered part, unknown, done (config order inside each). A game without weeklyCaps gives [].
export function capRows(game, stored, checks, now) {
  const caps = Array.isArray(game?.weeklyCaps) ? game.weeklyCaps : [];
  const reset = game?.checklist?.reset;
  const week = gameWeek(now, reset, 1);
  if (!caps.length || week === null) return [];
  const entry = WeeklyCaps.read(stored)[game.id];
  const all = entry ? entry.reads : {};
  const resetAt = nextReset(now, reset, 1);
  const rows = caps.map((cap) => {
    // A read counts only if it was made in this game week; the stored week label is ignored when it disagrees.
    const raw = all[cap.id] || null;
    const r = raw && gameWeek(raw.at, reset, 1) === week ? raw : null;
    const value = r ? r.value : null;
    const limit = r?.max ?? cap.max ?? null;
    const item = cap.checklist ? items(game).find((i) => i.id === cap.checklist) : null;
    const ticked = !!item && isDone(item, checks, now);
    const full = value !== null && limit !== null && value >= limit;
    const state = ticked || full ? 'done' : r ? 'part' : 'unknown';
    const pct = value !== null && limit !== null ? Math.min(100, Math.round((value / limit) * 100)) : null;
    return { id: cap.id, name: cap.name, value, limit, pct, state, resetAt };
  });
  return rows.map((row, i) => ({ row, i })).sort((a, b) => RANK[a.row.state] - RANK[b.row.state] || a.i - b.i).map((x) => x.row);
}

const num = (n) => n.toLocaleString('en-US');

// "6,000 of 10,000", "6,000 of Unknown", or "" when nothing was read.
export function capText(row) {
  if (!row || typeof row.value !== 'number') return '';
  return `${num(row.value)} of ${typeof row.limit === 'number' ? num(row.limit) : 'Unknown'}`;
}
