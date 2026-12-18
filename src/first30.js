// Første 30 dager (docs/specs/33.md): rene funksjoner over økter. Dag 1 er den lokale kalenderdagen til spillets første sporede økt.
import { startOfDay, HOUR } from './time.js';

const DAY = 86_400_000;

// Lokal midnatt n dager etter d1 (tåler sommertid).
function addDays(d1, n) {
  const d = new Date(d1);
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const own = (sessions, gameId) => (sessions || []).filter((s) => s && s.game === gameId && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start);

// Start på dag 1 (lokal midnatt, ms), eller null uten økter.
export function firstDay(sessions, gameId) {
  const list = own(sessions, gameId);
  return list.length ? startOfDay(Math.min(...list.map((s) => s.start))) : null;
}

// Hele lokale dager siden dag 1, pluss 1 (ikke begrenset).
function rawDay(d1, now) {
  return Math.max(1, Math.round((startOfDay(now) - d1) / DAY) + 1);
}

// Spilletid per dag (ms) for dag 1 til og med `days`. En økt over midnatt deles per dag. Det som ligger etter dag `days` telles ikke.
function perDay(sessions, gameId, d1, days) {
  const out = new Array(days).fill(0);
  const edges = Array.from({ length: days + 1 }, (_, i) => addDays(d1, i));
  for (const s of own(sessions, gameId)) {
    for (let i = 0; i < days; i++) {
      const from = Math.max(s.start, edges[i]);
      const to = Math.min(s.end, edges[i + 1]);
      if (to > from) out[i] += to - from;
    }
  }
  return out;
}

// Dagnummer begrenset til `days` for et spill med første dag d1.
const dayNumber = (d1, now, days) => Math.min(rawDay(d1, now), days);

// Samlet spilletid ved slutten av hver dag, [{ day, ms }]. Stopper i dag mens spillet er innenfor sine første dager.
export function curve(sessions, gameId, now, days = 30) {
  const d1 = firstDay(sessions, gameId);
  if (d1 === null) return [];
  const n = dayNumber(d1, now, days);
  const per = perDay(sessions, gameId, d1, n);
  let sum = 0;
  return per.map((ms, i) => ({ day: i + 1, ms: (sum += ms) }));
}

export function summary(sessions, gameId, now, days = 30) {
  const d1 = firstDay(sessions, gameId);
  if (d1 === null) return null;
  const day = dayNumber(d1, now, days);
  const per = perDay(sessions, gameId, d1, day);
  const total = per.reduce((a, b) => a + b, 0);
  let longestGap = 0;
  let run = 0;
  for (const ms of per) {
    run = ms > 0 ? 0 : run + 1;
    longestGap = Math.max(longestGap, run);
  }
  // Pace vises fra dag 7, og bare mens dagnummeret er under 30. På dag 30 eller senere er det den faktiske summen.
  const pace = day >= days ? total : day >= 7 ? (total / day) * days : null;
  return { day, done: rawDay(d1, now) > days, total, perDay: total / day, played: per.filter((ms) => ms > 0).length, longestGap, pace };
}

// Det andre spillet med høyest total ved samme dagnummer: { game, diff } (diff i ms, positiv = foran), eller null.
export function ahead(sessions, games, gameId, now) {
  const mine = summary(sessions, gameId, now);
  if (!mine) return null;
  let best = null;
  for (const g of games || []) {
    if (g.id === gameId) continue;
    const d1 = firstDay(sessions, g.id);
    if (d1 === null) continue;
    const total = perDay(sessions, g.id, d1, mine.day).reduce((a, b) => a + b, 0);
    if (!best || total > best.total) best = { game: g, total };
  }
  return best ? { game: best.game, diff: mine.total - best.total } : null;
}

// De fem faste milepælene, hver med dagnummeret den ble nådd (eller null). Det som nås etter dag `days` er null.
export function milestones(sessions, gameId, now, days = 30) {
  const d1 = firstDay(sessions, gameId);
  const none = [['first', 'First session'], ['week5', 'First 5 hours in a week'], ['streak7', 'Played 7 days in a row'], ['sessions10', 'First 10 sessions'], ['hours20', 'First 20 hours']];
  if (d1 === null) return none.map(([id, label]) => ({ id, label, day: null }));
  const n = dayNumber(d1, now, days);
  const per = perDay(sessions, gameId, d1, n);
  let week5 = null, streak7 = null, hours20 = null;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += per[i];
    if (hours20 === null && sum >= 20 * HOUR) hours20 = i + 1;
    if (week5 === null && i >= 0 && per.slice(Math.max(0, i - 6), i + 1).reduce((a, b) => a + b, 0) >= 5 * HOUR) week5 = i + 1;
    if (streak7 === null && i >= 6 && per.slice(i - 6, i + 1).every((ms) => ms > 0)) streak7 = i + 1;
  }
  const starts = own(sessions, gameId).map((s) => s.start).sort((a, b) => a - b);
  let sessions10 = null;
  if (starts.length >= 10) {
    const d = rawDay(d1, starts[9]);
    if (d <= n) sessions10 = d;
  }
  const days_ = { first: 1, week5, streak7, sessions10, hours20 };
  return none.map(([id, label]) => ({ id, label, day: days_[id] }));
}

// Spillet med nyeste første økt (blant spill i listen med økter), eller null.
export function defaultGame(sessions, games) {
  let best = null;
  for (const g of games || []) {
    const list = own(sessions, g.id);
    if (!list.length) continue;
    const first = Math.min(...list.map((s) => s.start));
    if (!best || first > best.first) best = { id: g.id, first };
  }
  return best ? best.id : null;
}
