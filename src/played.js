import shared from '../electron/played.cjs';
import { stats, dayKey } from './time.js';

// Rene hjelpere for Records › Played log (docs/specs/36.md). Testes i test/played.test.mjs.
export const { STATUSES, cleanPlayed, applyPlayed } = shared;

const ORDER = { playing: 0, finished: 1, backlog: 2 };

// Slutten av sluttdagen ("YYYY-MM-DD"), lokal midnatt etter dagen.
const endOfDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d + 1).getTime();
};

// Backlog uten økter, ellers Playing.
export const defaultStatus = (sessions, gameId) => (sessions.some((s) => s.game === gameId) ? 'playing' : 'backlog');

// Tid til ferdig: økter regnes bare til slutten av sluttdagen (en økt over midnatt telles til midnatt). Ingen økter før da gir null.
export function hoursToFinish(sessions, gameId, finishedOn) {
  if (!finishedOn) return null;
  const to = endOfDay(finishedOn);
  let ms = 0;
  for (const s of sessions) {
    if (s.game !== gameId || s.start >= to) continue;
    ms += Math.min(s.end, to) - s.start;
  }
  return ms > 0 ? ms : null;
}

// Spill som ikke er i loggen ennå.
export const addable = (games, played) => games.filter((g) => !played?.[g.id]);

// Én rad per spill i loggen: Playing (sist spilt først), Finished (nyeste sluttdag først), Backlog (på navn).
export function rows(state) {
  const out = [];
  for (const game of state.games) {
    const e = state.played?.[game.id];
    if (!e) continue;
    const st = stats(state.sessions, game.id);
    const ms = e.status === 'finished' && e.finishedOn ? hoursToFinish(state.sessions, game.id, e.finishedOn) : (e.status === 'finished' && !st.total ? null : st.total);
    out.push({ game, status: e.status, finishedOn: e.finishedOn, rating: e.rating, ms, last: st.last });
  }
  return out.sort((a, b) => ORDER[a.status] - ORDER[b.status]
    || (a.status === 'playing' ? b.last - a.last : 0)
    || (a.status === 'finished' ? (b.finishedOn || '').localeCompare(a.finishedOn || '') : 0)
    || a.game.name.localeCompare(b.game.name));
}

// Tallene øverst. average og share er null når det ikke finnes noe å regne på.
export function kpis(list, sessions, now = Date.now()) {
  const year = dayKey(now).slice(0, 4);
  const finishedRows = list.filter((r) => r.status === 'finished');
  const known = finishedRows.filter((r) => r.ms != null);
  const finishedMs = known.reduce((n, r) => n + r.ms, 0);
  const ids = new Set(list.map((r) => r.game.id));
  let all = 0, mine = 0;
  for (const s of sessions) {
    const len = s.end - s.start;
    all += len;
    if (ids.has(s.game)) mine += len;
  }
  return {
    finished: finishedRows.filter((r) => r.finishedOn?.startsWith(year)).length,
    playing: list.filter((r) => r.status === 'playing').length,
    backlog: list.filter((r) => r.status === 'backlog').length,
    finishedMs,
    average: known.length ? finishedMs / known.length : null,
    share: all > 0 ? Math.round((mine / all) * 100) : null,
  };
}
