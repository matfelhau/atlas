import { gameModule } from './games/index.js';
import { clock } from './scanFeed.js';
import { seenText } from './missing.js';
import { scanTime } from './roster.js';
import { freshState, freshDays, isShown, validTime } from './freshState.js';

export * from './freshState.js';

// Data freshness (docs/specs/195.md): every row is a stored time that exists today. Nothing is estimated.
const newest = (times) => times.reduce((best, t) => (validTime(t) && (best === null || t > best) ? t : best), null);
const values = (o) => (o && typeof o === 'object' ? Object.values(o) : []);

export const SOURCES = [
  { id: 'stamina', pace: 'fast', label: (g) => g.stamina.name, has: (g) => !!g.stamina,
    at: (s, g) => s?.stamina?.[g.id]?.at },
  { id: 'wallet', pace: 'slow', label: () => 'Saved pulls', has: (g) => !!g.pulls,
    at: (s, g) => newest((s?.walletLog?.[g.id] || []).map((r) => r?.at)) },
  { id: 'builds', pace: 'slow', label: () => 'Character builds', has: (g, s) => !!s?.scanner?.[g.id],
    at: (s, g) => newest(values(s?.builds?.[g.id]?.chars).map(scanTime)) ?? newest(values(s?.scanned?.[g.id]).map((e) => e?.at)) },
  { id: 'commissions', pace: 'fast', label: (g) => g.daily.commissions.name, has: (g) => !!g.daily?.commissions,
    at: (s, g) => s?.dailyRead?.[g.id]?.commissions?.at },
  { id: 'pass', pace: 'fast', label: (g) => g.daily.pass.name, has: (g) => !!g.daily?.pass,
    at: (s, g) => s?.dailyRead?.[g.id]?.pass?.at },
  { id: 'dex', pace: 'slow', label: () => 'Collections', has: (g, s) => !!s?.dex?.[g.id],
    at: (s, g) => newest(values(s?.dex?.[g.id]?.cats).map((e) => e?.at)) },
  { id: 'bag', pace: 'slow', label: () => 'Bag', has: (g) => !!g.features?.includes('bag'),
    at: (s, g) => newest(values(s?.bag?.[g.id]?.items).map((e) => e?.at)) },
  { id: 'endgame', pace: 'slow', label: () => 'Endgame results', has: (g) => !!g.endgameRead,
    at: (s, g) => s?.endgameLog?.[g.id]?.runs?.[0]?.at },
];

export const CHIP = { fresh: ['chip up', 'Fresh'], old: ['chip', 'Getting old'], stale: ['chip strong', 'Stale'] };

export function screenHint(gameId, rowId) {
  const screen = gameModule(gameId)?.freshness?.[rowId];
  return screen ? `Refresh: open ${screen} in game.` : '';
}

export function rows(state, game, now = Date.now()) {
  const days = freshDays(state);
  return SOURCES.filter((src) => src.has(game, state)).map((src) => {
    const raw = src.at(state, game);
    const at = validTime(raw) ? raw : null;
    return {
      id: src.id,
      label: src.label(game),
      at,
      state: freshState(at, now, { pace: src.pace, days }),
      seen: at === null ? 'Not recorded' : `${seenText(at, now)}, ${clock(at)}`,
      hint: screenHint(game.id, src.id),
    };
  });
}

// One group per game shown on Home, in game order; a game with no row is left out.
export function groups(state, now = Date.now()) {
  return (state?.games || [])
    .filter((g) => isShown(state, g, now))
    .map((game) => ({ game, rows: rows(state, game, now) }))
    .filter((g) => g.rows.length);
}

export function counts(list) {
  const out = { total: 0, fresh: 0, old: 0, stale: 0, none: 0 };
  for (const g of list) for (const r of g.rows) { out.total += 1; out[r.state] += 1; }
  return out;
}
