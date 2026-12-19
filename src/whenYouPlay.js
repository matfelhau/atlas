// Ren logikk for "When you play" (spec 160): ukedag × time, mest vanlige start og typisk økt.
// Testes i test/when-you-play.test.mjs. Økter kommer fra state.sessions (borte-tid er allerede kuttet av main).
import { rhythm, duration } from './time.js';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const FULL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MIN_STRETCHES = 5;
const pad = (h) => String(((h % 24) + 24) % 24).padStart(2, '0');

// Sorterte, ikke-overlappende strekk. Økter som overlapper eller tangerer slås sammen, så en minutt telles én gang.
export function unionStretches(sessions) {
  const ok = (Array.isArray(sessions) ? sessions : []).filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start);
  const sorted = ok.map((s) => ({ start: s.start, end: s.end })).sort((a, b) => a.start - b.start || a.end - b.end);
  const out = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push(s);
  }
  return out;
}

// Rutenett (7 × 24, ms), største rute, sum, travleste ukedag og starten på det travleste 3-timersvinduet.
export function heat(sessions, from = 0) {
  const grid = rhythm(unionStretches(sessions), from);
  const flat = grid.flat();
  const total = flat.reduce((a, b) => a + b, 0);
  const max = Math.max(0, ...flat);
  if (!total) return { grid, max, total, topDay: null, topHour: null };
  const days = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const topDay = days.indexOf(Math.max(...days));
  const win = Array.from({ length: 24 }, (_, h) => grid.reduce((n, r) => n + r[h] + r[(h + 1) % 24] + r[(h + 2) % 24], 0));
  return { grid, max, total, topDay, topHour: win.indexOf(Math.max(...win)) };
}

// Strekk som starter i perioden (start >= from).
const inRange = (sessions, from) => unionStretches(sessions).filter((s) => s.start >= from);

// Ukedagen og timen der flest strekk starter. Uavgjort: mest spilletid i ruten, så tidligste rute fra mandag 00:00.
export function commonStart(sessions, from = 0) {
  const list = inRange(sessions, from);
  if (list.length < MIN_STRETCHES) return null;
  const count = new Map();
  for (const s of list) {
    const d = new Date(s.start);
    const cell = ((d.getDay() + 6) % 7) * 24 + d.getHours();
    count.set(cell, (count.get(cell) || 0) + 1);
  }
  const grid = heat(sessions, from).grid;
  let best = null;
  for (const [cell, n] of [...count.entries()].sort((a, b) => a[0] - b[0])) {
    const ms = grid[Math.floor(cell / 24)][cell % 24];
    if (!best || n > best.n || (n === best.n && ms > best.ms)) best = { cell, n, ms };
  }
  return { day: Math.floor(best.cell / 24), hour: best.cell % 24, count: best.n };
}

// Median lengde (ms) på strekkene som starter i perioden.
export function typical(sessions, from = 0) {
  const lens = inRange(sessions, from).map((s) => s.end - s.start).sort((a, b) => a - b);
  if (lens.length < MIN_STRETCHES) return null;
  const mid = lens.length >> 1;
  return lens.length % 2 ? lens[mid] : (lens[mid - 1] + lens[mid]) / 2;
}

// "Mostly Saturdays, 20:00 to 23:00" (tom uten spilletid).
export function noteText(h) {
  if (!h || h.topDay == null || h.topHour == null) return '';
  return `Mostly ${FULL_DAYS[h.topDay]}s, ${pad(h.topHour)}:00 to ${pad(h.topHour + 3)}:00`;
}

// "Sat 20:00 to 21:00 · 1h 20m played" eller "... · No play".
export function cellText(day, hour, ms) {
  return `${DAYS[day]} ${pad(hour)}:00 to ${pad(hour + 1)}:00 · ${ms > 0 ? `${duration(ms)} played` : 'No play'}`;
}

// "Sat 20:00" eller "Unknown".
export const startText = (c) => (c ? `${DAYS[c.day]} ${pad(c.hour)}:00` : 'Unknown');

// Opasitet for en fylt rute: 0.18 + 0.82 * sqrt(verdi / største).
export const shade = (v, max) => 0.18 + 0.82 * Math.sqrt(v / max);
