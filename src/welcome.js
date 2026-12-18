import shared from '../electron/welcome.cjs';
import { timed } from './today.js';
import { weeklyResets } from './lanes.js';
import { recentNotes } from './journal.js';
import { lastVersion } from './updateDay.js';
import { DAY } from './time.js';

// Ren logikk for Welcome back (Home › Today). Testes i test/welcome.test.mjs. Validering og lagring er delt med main (electron/welcome.cjs).
// Alt er faste tidspunkt og datoer, ingen nedtelling. Hendelsestitler kommer fra timed() i today.js, ingen spillord her.

export const cleanWelcome = shared.cleanWelcome;
export const applyWelcome = shared.applyWelcome;

const isObj = (o) => !!o && typeof o === 'object';
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const gamesOf = (state) => (Array.isArray(state?.games) ? state.games.filter((g) => isObj(g) && typeof g.id === 'string') : []);
const mineOf = (state, id) => (Array.isArray(state?.sessions) ? state.sessions : [])
  .filter((s) => isObj(s) && s.game === id && fin(s.start) && fin(s.end)).sort((a, b) => a.start - b.start || a.end - b.end);
const isPlaying = (playing, id) => (Array.isArray(playing) ? playing.includes(id) : playing instanceof Set ? playing.has(id) : playing === true);

// Pausen før siste retur: { from, to, days, last } eller null. from er slutten på økta før pausen, to er starten på returen
// (eller now når bare "playing" er kjent). Returen er den første økta som startet de siste `recent` ms, eller en økt som pågår nå.
export function gap(sessions, gameId, playing, now, recent = 3 * DAY) {
  const mine = mineOf({ sessions }, gameId);
  const idx = mine.findIndex((s) => s.start >= now - recent && s.start <= now);
  let to;
  let before;
  if (idx >= 0) { to = mine[idx].start; before = mine.slice(0, idx); }
  else if (isPlaying(playing, gameId)) { to = now; before = mine.filter((s) => s.start <= now); }
  else return null;
  if (!before.length) return null; // første økt noensinne: spillet er nytt, ikke tilbake
  const last = before.reduce((a, s) => (s.end > a.end ? s : a));
  const from = last.end;
  if (to < from) return null;
  return { from, to, days: Math.floor((to - from) / DAY), last };
}

// Spill som er tilbake etter minst `minDays` dager, nyeste retur først. Et spill er ferdig med "Mark as caught up"
// når tidspunktet er lik eller nyere enn starten på returen.
export function backGames(state, now, minDays = 14) {
  const out = [];
  for (const game of gamesOf(state)) {
    const g = gap(state.sessions, game.id, state.playing, now);
    if (!g || g.days < minDays) continue;
    const done = state.welcome?.[game.id];
    if (fin(done) && done >= g.to) continue;
    out.push({ game, ...g });
  }
  return out.sort((a, b) => b.to - a.to || a.game.id.localeCompare(b.game.id));
}

// Hva som skjedde i pausen (from, to]: { rows: [{ at, title }], more }, nyeste først, høyst `max`.
export function sinceLeft(state, game, from, to, max = 4) {
  const rows = timed(state, game, from, to).map((e) => ({ at: e.at, title: e.past }));
  let resets = [];
  try { resets = weeklyResets(game, from, to).filter((t) => t > from && t <= to); } catch { resets = []; }
  if (resets.length) rows.push({ at: Math.max(...resets), title: `${resets.length} weekly ${resets.length === 1 ? 'reset' : 'resets'} passed` });
  rows.sort((a, b) => b.at - a.at || a.title.localeCompare(b.title));
  return { rows: rows.slice(0, max), more: Math.max(0, rows.length - max) };
}

// Der brukeren stoppet: { date, ms, note, versionNote }. note er siste journalnotat fra før pausen (demo-økter har aldri notat),
// versionNote er { version, text } for versjonen som gjaldt da, eller null.
export function stopped(state, game, last) {
  const upTo = (Array.isArray(state?.sessions) ? state.sessions : []).filter((s) => isObj(s) && s.game === game.id && fin(s.start) && s.start <= last.start);
  const note = recentNotes(upTo, state?.journal, 1)[0]?.note ?? null;
  let versionNote = null;
  try {
    const v = lastVersion(game, last.end);
    const text = v ? state?.versionNotes?.[game.id]?.[v.name] : null;
    if (text) versionNote = { version: v.name, text };
  } catch { versionNote = null; }
  return { date: last.start, ms: last.end - last.start, note, versionNote };
}

// Spill som ikke er spilt på minst `minDays` dager og ikke er tilbake: [{ game, days }], lengst pause først.
export function onBreak(state, now, minDays = 14) {
  const out = [];
  for (const game of gamesOf(state)) {
    if (isPlaying(state.playing, game.id)) continue;
    const mine = mineOf(state, game.id).filter((s) => s.start <= now);
    if (!mine.length) continue;
    const end = Math.max(...mine.map((s) => s.end));
    const days = Math.floor((now - end) / DAY);
    if (days >= minDays) out.push({ game, days });
  }
  return out.sort((a, b) => b.days - a.days || a.game.id.localeCompare(b.game.id));
}
