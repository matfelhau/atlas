import { uiDate } from './labels.js';
import shared from '../electron/shelf.cjs';
import { nextPatch } from './home.js';
import { railOrder } from './pins.js';
import { hours, DAY } from './time.js';

// Ren logikk for Game shelf (Home › Week). Testes i test/shelf.test.mjs. Validering og lagring er delt med main (electron/shelf.cjs).
// Status regnes ut hver gang og skrives aldri av seg selv.

export const STATUSES = shared.STATUSES;
export const cleanShelf = shared.cleanShelf;
export const applyShelf = shared.applyShelf;

export const LABELS = { main: 'Main', side: 'Side', waiting: 'Waiting', break: 'On break', dropped: 'Dropped' };
export const HEADS = { main: 'Main', side: 'Side', waiting: 'Waiting for patch', break: 'On break', dropped: 'Dropped' };

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shortDate = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const mine = (sessions, id) => (Array.isArray(sessions) ? sessions : []).filter((s) => s.game === id);
const lastEnd = (list) => list.reduce((m, s) => Math.max(m, s.end), 0);

// Dato (YYYY-MM-DD) for neste oppdatering, også forventede datoer, eller null uten kjent dato.
export function waitingUntil(game, now) {
  const p = nextPatch(game, now);
  return p ? dayKey(p.day) : null;
}

// Status spillet har nå: 'main' | 'side' | 'waiting' | 'break' | 'dropped'.
export function effective(entry, game, sessions, now) {
  if (!entry || !STATUSES.includes(entry.status)) return 'main';
  if (entry.status === 'waiting') return entry.until && entry.until <= dayKey(now) ? 'main' : 'waiting';
  if (entry.status === 'break') return mine(sessions, game.id).some((s) => s.start > entry.at) ? 'main' : 'break';
  return entry.status;
}

const status = (state, game, now) => effective(state?.shelf?.[game.id], game, state?.sessions, now);
export const visible = (s) => s === 'main' || s === 'side';

// Fem grupper i kolonnerekkefølge. On break og Dropped deler kolonne i UI.
export function columns(state, now) {
  const games = Array.isArray(state?.games) ? state.games : [];
  const out = STATUSES.map((s) => ({ status: s, games: [] }));
  for (const game of games) {
    const entry = state?.shelf?.[game.id];
    const st = status(state, game, now);
    const list = mine(state?.sessions, game.id);
    const last = lastEnd(list);
    const week = list.filter((s) => s.end > now - 7 * DAY).reduce((n, s) => n + (s.end - s.start), 0);
    const clear = visible(st) || week > 0;
    const played = last ? `Last played ${shortDate(last)}` : 'Never played';
    let line1 = played;
    let line2 = '';
    if (st === 'main' || st === 'side') {
      if (week > 0) { line1 = `${hours(week)} last 7 days`; line2 = played; }
    } else if (st === 'waiting') {
      const until = entry?.until;
      if (until) {
        const [y, m, d] = until.split('-').map(Number);
        const at = new Date(y, m - 1, d).getTime();
        const p = nextPatch(game, now);
        line1 = `${p?.version ?? 'Update'} on ${shortDate(at)}`;
      } else line1 = 'Date unknown';
      line2 = played;
    } else if (st === 'dropped') {
      line1 = `Dropped ${shortDate(entry.at)}`;
      line2 = played;
    }
    out.find((c) => c.status === st).games.push({ game, clear, line1, line2 });
  }
  return out;
}

// Første spill (i rekkefølgen i state.games) som ikke er spilt på `days` dager eller mer, eller null.
export function suggestion(state, now, days = 14) {
  const games = Array.isArray(state?.games) ? state.games : [];
  for (const game of games) {
    const st = status(state, game, now);
    if (!visible(st)) continue;
    const last = lastEnd(mine(state?.sessions, game.id));
    if (!last) continue;
    const kept = state?.shelf?.[game.id]?.kept;
    if (typeof kept === 'number' && kept > last) continue;
    if (now - last >= days * DAY) return { game, days: Math.floor((now - last) / DAY) };
  }
  return null;
}

// Spillene i rullelisten: Main og Side, Main først, deretter favorittrekkefølgen. Et spill som kjører eller er åpent vises alltid.
export function railGames(games, shelf, sessions, favourites, playing, openId, now) {
  const running = new Set(playing || []);
  const rank = (g) => (effective(shelf?.[g.id], g, sessions, now) === 'main' ? 0 : 1);
  return railOrder(games, favourites)
    .filter((g) => visible(effective(shelf?.[g.id], g, sessions, now)) || running.has(g.id) || g.id === openId)
    .map((g, i) => ({ g, i, r: rank(g) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ g }) => g);
}

// Coming up: Main beholder alt, Side bare reset og slutt, de andre ingenting.
export function filterComing(events, games, shelf, sessions, now) {
  const byId = new Map((games || []).map((g) => [g.id, g]));
  return (events || []).filter((e) => {
    const game = byId.get(e.game);
    if (!game) return true;
    const st = effective(shelf?.[game.id], game, sessions, now);
    if (st === 'main') return true;
    if (st === 'side') return e.kind === 'reset' || (typeof e.kind === 'string' && e.kind.endsWith('-end'));
    return false;
  });
}
