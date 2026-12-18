// Rene hjelpere for sjekklisten på Home. Testes i test/checklist.test.mjs. Dato- og validerings-
// logikken ligger i electron/checklist.cjs (delt med main.cjs), så lagring og visning bruker samme nøkler.
import checklist from '../electron/checklist.cjs';

export const { gameDay, gameWeek, isDone, items, applyCheck, validReset } = checklist;
export const read = checklist.read; // renser lagret data: { checks, days }

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Tidspunktet (ms) for neste nullstilling: hver dag, eller ukentlig når start (0-6, 1 = mandag) er satt. null ved ugyldig input.
export function nextReset(now, reset, start = null) {
  if (typeof now !== 'number' || !Number.isFinite(now) || !validReset(reset)) return null;
  if (start !== null && !(Number.isInteger(start) && start >= 0 && start <= 6)) return null;
  const n = checklist.dayNum(now, reset);
  const next = start === null ? n + 1 : n - checklist.back(n, start) + 7;
  return next * DAY + reset.hour * HOUR - reset.utcOffset * HOUR;
}

// Fast klokkeslett i brukerens tid, f.eks. "Resets 05:00" (ukentlig: "Resets Mon 05:00"). localOffset = minutter øst for UTC.
// Viser aldri en nedtelling.
export function resetLabel(at, localOffset = -new Date(at).getTimezoneOffset()) {
  if (typeof at !== 'number' || !Number.isFinite(at)) return '';
  const d = new Date(at + localOffset * 60e3);
  return `${WEEKDAYS[d.getUTCDay()]} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
export const resetTime = (at, localOffset) => resetLabel(at, localOffset).slice(4);

const dayIndex = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && checklist.keyOf(Date.parse(s) / DAY) === s ? Date.parse(s) / DAY : null);

// Dager på rad der alle daglige oppgaver var gjort. history = liste av spilldager ("YYYY-MM-DD", fra applyCheck).
// "current" lever videre ut i dag selv om dagen ikke er ferdig ennå; framtidige og ugyldige dager telles ikke.
export function streak(history, now, reset) {
  const today = checklist.gameDay(now, reset);
  const t = dayIndex(today);
  if (t === null || !Array.isArray(history)) return { current: 0, best: 0 };
  const days = [...new Set(history.map(dayIndex).filter((d) => d !== null && d <= t))].sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current: prev === t || prev === t - 1 ? run : 0, best };
}

// Alt Home-kortet trenger: én rad per spill med sjekkliste, pluss totalene. data = lagret checklist (kan være gammel/tom).
export function overview(games, data, now) {
  const { checks, days } = read(data);
  const rows = (games || []).map((game) => {
    const list = items(game).map((i) => ({ ...i, done: isDone(i, checks, now) }));
    const daily = list.filter((i) => i.kind === 'daily');
    const weekly = list.filter((i) => i.kind === 'weekly');
    const reset = list[0]?.reset;
    return { game, daily, weekly, done: list.filter((i) => i.done).length, total: list.length, reset,
      dailyReset: reset ? nextReset(now, reset) : null, weeklyReset: weekly[0] ? nextReset(now, weekly[0].reset, weekly[0].day) : null };
  }).filter((r) => r.total);
  const all = rows.flatMap((r) => [...r.daily, ...r.weekly]);
  const resets = rows.map((r) => r.weeklyReset).filter((t) => t !== null);
  return {
    rows,
    done: all.filter((i) => i.done).length,
    total: all.length,
    leftToday: rows.reduce((n, r) => n + r.daily.filter((i) => !i.done).length, 0),
    weeklyOpen: rows.reduce((n, r) => n + r.weekly.filter((i) => !i.done).length, 0),
    weeklyReset: resets.length ? Math.min(...resets) : null,
    streak: rows.length ? streak(days, now, rows[0].reset) : { current: 0, best: 0 },
  };
}
