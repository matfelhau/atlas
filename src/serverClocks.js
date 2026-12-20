// Spec 194: reset times on this PC's clock, per game and server. Pure; the panel is src/ResetsPanel.jsx.
// Game and server times are fixed clock times. Nothing here counts down.
import servers from '../electron/servers.cjs';
import { nextReset, resetTime } from './checklist.js';
import { resetEvents, clock, nextClockChange, DAY } from './time.js';
import { uiDate, shortGame } from './labels.js';

const { serverOf, withServer } = servers;
const pad = (n) => String(n).padStart(2, '0');

// "UTC+1", "UTC-5", "UTC+5:30". n is hours, whole or not.
export function offsetText(n) {
  const sign = n < 0 ? '-' : '+';
  const abs = Math.abs(n);
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  return `UTC${sign}${h}${m ? `:${pad(m)}` : ''}`;
}

// "Europe/Oslo (UTC+1)", the PC's zone at `now`.
export function zoneText(now = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return `${timeZone || 'Local time'} (${offsetText(-new Date(now).getTimezoneOffset() / 60)})`;
}

const when = (at) => `${uiDate(at, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')} ${clock(at)}`;

// One table row for a game. Missing facts are null (shown as "Unknown"); nothing is guessed.
export function resetRow(game, gameServers, now = Date.now()) {
  const g = withServer(game, gameServers);
  const sv = serverOf(game, gameServers);
  const reset = g.checklist?.reset;
  const weekly = (g.checklist?.weekly || [])[0];
  const first = new Map();
  for (const e of resetEvents(g, now, now + 62 * DAY)) if (!first.has(e.name)) first.set(e.name, e.at ?? e.day);
  return {
    id: game.id,
    name: shortGame(game),
    server: sv ? {
      id: sv.id, name: sv.name, offset: offsetText(sv.utcOffset),
      choices: game.servers.length > 1 ? game.servers.map((s) => ({ id: s.id, name: s.name })) : null,
    } : null,
    daily: reset ? { local: resetTime(nextReset(now, reset)), server: `${pad(reset.hour)}:00` } : null,
    weekly: reset && weekly ? { local: weekdayTime(nextReset(now, reset, Number.isInteger(weekly.day) ? weekly.day : 1)) } : null,
    next: first.size ? [...first].map(([name, at]) => ({ name, text: when(at) })) : null,
  };
}
// Weekly reset reads "Mon 05:00": weekday and time only.
function weekdayTime(at) { return at === null ? null : `${uiDate(at, { weekday: 'short' })} ${clock(at)}`; }

export const resetRows = (games, gameServers, now = Date.now()) => games.map((g) => resetRow(g, gameServers, now));

// Games whose daily reset has another clock time on this PC after the change: [{ id, name, from, to }].
export function movedResets(games, change) {
  if (!change || !change.minutes) return [];
  const before = -new Date(change.at - 1).getTimezoneOffset();
  const after = -new Date(change.at).getTimezoneOffset();
  const text = (m) => { const v = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`; };
  const out = [];
  for (const g of games) {
    const r = g.checklist?.reset;
    if (!r || !Number.isFinite(r.hour) || !Number.isFinite(r.utcOffset)) continue;
    const utc = r.hour * 60 - r.utcOffset * 60;
    const from = text(utc + before), to = text(utc + after);
    if (from !== to) out.push({ id: g.id, name: shortGame(g), from, to });
  }
  return out;
}

const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const amount = (m) => { const n = Math.abs(m); return n % 60 === 0 ? `${n / 60} ${n === 60 ? 'hour' : 'hours'}` : `${n} minutes`; };

// { head, text, line } for the panel notice and the Reset lanes line, or null when no reset really moves.
export function changeText(change, moved) {
  if (!change || !moved?.length) return null;
  const head = `Clocks change on ${uiDate(change.day, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}`;
  const shift = `${amount(change.minutes)} ${change.minutes > 0 ? 'later' : 'earlier'}`;
  return {
    head,
    text: `Game servers do not follow daylight saving. From that day these resets are ${shift} on your clock: ${list(moved.map((m) => m.name))}.`,
    line: `${head}. Resets move ${shift} on your clock.`,
  };
}

// "Europe server" next to a deadline, or '' for a game without servers.
export function serverNote(game, gameServers) {
  const s = serverOf(game, gameServers);
  return s ? `${s.name} server` : '';
}

export const dayStartText = (hour) => (hour === 0
  ? 'Days change at midnight. Game resets and deadlines are not moved.'
  : `Play before ${pad(hour)}:00 counts for the day before. Game resets and deadlines are not moved.`);

// The notice for these games (daylight saving on this PC within 14 days), or null. Panel and Reset lanes use the same call.
export function clockNotice(games, now = Date.now()) {
  const change = nextClockChange(now, 14);
  return { change, moved: movedResets(games, change), text: changeText(change, movedResets(games, change)) };
}
