import { uiDate } from './labels.js';
import { serverDay, dayKey, SERVER, DOMAIN_RUN } from './upgrades.js';
import { fullAt } from './stamina.js';
import shared from '../electron/resinlog.cjs';

// Wasted resin (idea 118). Pure: lost resin per server day, counted only from readings Atlas has really seen
// plus the fixed regen rate. Tested in test/wasted.test.mjs.
// The rule: for two readings A then B, B at the cap, A predicting the cap before B and under 24 hours between them,
// every regen tick after the cap is lost (this assumes nothing was spent in between). Anything else counts nothing
// and its days stay "No reading", never 0.

const MIN = 60_000;
const DAY = 86_400_000;
export const GAP = DAY; // 24 hours or more between readings: nothing is counted
export const { cleanLog } = shared;
export { DOMAIN_RUN };
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekdayOf = (day) => (day + 4) % 7; // 1970-01-01 was a Thursday

// Counted intervals from a log: [{ from: A.at, to: B.at, start: when the cap was reached, lost: ticks lost }].
// The log is cleaned first (sorted, invalid and future readings dropped).
export function intervals(log, cfg, now = Date.now()) {
  if (!cfg || !Number.isInteger(cfg.max) || !(cfg.minutes > 0)) return [];
  const rows = cleanLog(log, cfg.max, now);
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1];
    const b = rows[i];
    if (b.value !== cfg.max || b.at - a.at >= GAP) continue;
    const start = fullAt(a.value, a.at, cfg);
    if (start === null || start >= b.at) continue;
    out.push({ from: a.at, to: b.at, start, lost: Math.floor((b.at - start) / (cfg.minutes * MIN)) });
  }
  return out;
}

// Map<serverDay, { lost, known }>. A day is known when a counted interval covers part of it; days with
// no counted interval are not in the map at all (No reading).
export function lostByDay(log, cfg, now = Date.now(), server = SERVER) {
  const byDay = new Map();
  const slot = (d) => { if (!byDay.has(d)) byDay.set(d, { lost: 0, known: true }); return byDay.get(d); };
  for (const iv of intervals(log, cfg, now)) {
    for (let d = serverDay(iv.from, server); d <= serverDay(iv.to, server); d++) slot(d);
    for (let k = 1; k <= iv.lost; k++) slot(serverDay(iv.start + k * cfg.minutes * MIN, server)).lost += 1;
  }
  return byDay;
}

// Lost resin in the current server month: { lost, known } where known is how many days of the month have a reading.
export function monthTotal(byDay, now = Date.now(), server = SERVER) {
  const month = dayKey(serverDay(now, server)).slice(0, 7);
  let lost = 0;
  let known = 0;
  for (const [d, v] of byDay) {
    if (dayKey(d).slice(0, 7) !== month || !v.known) continue;
    known += 1;
    lost += v.lost;
  }
  return { lost, known };
}

// Domain runs the lost resin would have paid for, whole runs.
export const domainRuns = (lost) => Math.floor(lost / DOMAIN_RUN);

// The weekdays that lose the most over the last 90 server days (at most two, week order Mon to Sun).
// Needs at least 3 days with loss, else an empty list.
export function usualDays(byDay, now = Date.now(), server = SERVER) {
  const today = serverDay(now, server);
  const total = new Array(7).fill(0);
  let days = 0;
  for (const [d, v] of byDay) {
    if (d > today || d <= today - 90 || v.lost <= 0) continue;
    days += 1;
    total[weekdayOf(d)] += v.lost;
  }
  if (days < 3) return [];
  return total.map((lost, wd) => ({ lost, wd }))
    .filter((x) => x.lost > 0)
    .sort((a, b) => b.lost - a.lost || ((a.wd + 6) % 7) - ((b.wd + 6) % 7))
    .slice(0, 2)
    .sort((a, b) => ((a.wd + 6) % 7) - ((b.wd + 6) % 7))
    .map((x) => WEEKDAYS[x.wd]);
}

// The last n server days ending today, oldest first, for the bars:
// { day, weekday, date, lost, known, now, text }. `text` is the hover readout.
export function chartDays(byDay, now = Date.now(), n = 30, server = SERVER) {
  const today = serverDay(now, server);
  const out = [];
  for (let d = today - n + 1; d <= today; d++) {
    const v = byDay.get(d);
    const date = new Date(d * DAY);
    const weekday = WEEKDAYS[weekdayOf(d)];
    const label = `${weekday} ${date.getUTCDate()} ${uiDate(date, { month: 'short', timeZone: 'UTC' })}`;
    const known = !!v?.known;
    const lost = known ? v.lost : 0;
    out.push({
      day: d, weekday, date: dayKey(d), label, lost, known, now: d === today,
      text: !known ? `${label}. No reading` : lost > 0 ? `${label}. About ${lost} lost` : `${label}. Nothing lost`,
    });
  }
  return out;
}

// How many of the days have a reading.
export const coverage = (days) => days.filter((d) => d.known).length;
