// Ren statistikk for Compare-siden: to spill eller to måneder side om side (testes i test/comparestats.test.mjs).
import { dayKey, dayStart, periodFrom, startOfDay } from './time.js';

export const LATE_HOUR = 23; // økter som starter kl. 23:00 lokal tid eller senere teller som sene kvelder
export const LATE_END = 5; // ... og fram til 05:00: en økt som starter 00:16 er også en sen kveld

// Lokal månedsgrense [fra, til) for år og måned (0-basert)
export function monthRange(year, m) {
  return { from: new Date(year, m, 1).getTime(), to: new Date(year, m + 1, 1).getTime() };
}

// Antall økter som starter sent på kvelden: fra og med 23:00 til 05:00 lokal tid (også etter midnatt)
export const isLate = (start) => { const h = new Date(start).getHours(); return h >= LATE_HOUR || h < LATE_END; };
export function lateNights(sessions) {
  return sessions.filter((s) => isLate(s.start)).length;
}

// Statistikk for økter som passer filteret { game?, from?, to? } (to er eksklusiv).
// Økter som krysser grensen kuttes, så tid og dager bare teller innenfor perioden.
export function periodStats(sessions, filter = {}) {
  const { game, from = -Infinity, to = Infinity } = filter;
  const inside = [];
  for (const s of sessions || []) {
    if (!s || !(s.end > s.start)) continue;
    if (game && s.game !== game) continue;
    if (s.end <= from || s.start >= to) continue;
    inside.push({ ...s, start: Math.max(s.start, from), end: Math.min(s.end, to), began: s.start });
  }
  let total = 0, longest = 0;
  const days = new Set();
  for (const s of inside) {
    const len = s.end - s.start;
    total += len;
    if (len > longest) longest = len;
    // Én dagnøkkel per kalenderdag øktene berører, også over midnatt
    for (let t = startOfDay(s.start); t < s.end; ) {
      days.add(dayKey(t));
      const d = new Date(t); d.setDate(d.getDate() + 1); t = d.getTime();
    }
  }
  // Sen kveld følger den opprinnelige starten, og bare i perioden økten startet i: en økt som krysser
  // månedsgrensen kuttes til 00:00 for spilletid, men skal ikke bli en sen kveld i begge måneder (eller i feil måned).
  const late = lateNights(inside.filter((s) => s.began >= from && s.began < to).map((s) => ({ start: s.began })));
  return { count: inside.length, total, days: days.size, avg: inside.length ? total / inside.length : 0, longest, late, perDay: days.size ? total / days.size : 0 };
}

// For disse er lavest best; ellers høyest
const LOWER = new Set(['late']);

// Hvilken side som er best for en nøkkel: 'a', 'b' eller null (likt, eller en side uten økter).
export function better(a, b, key) {
  if (!a?.count || !b?.count) return null;
  const x = a[key], y = b[key];
  if (!Number.isFinite(x) || !Number.isFinite(y) || x === y) return null;
  return (x > y) !== LOWER.has(key) ? 'a' : 'b';
}

// Måneder (nyeste først) der det finnes økter, som { year, m, from, to } for velgeren
export function monthsWithPlay(sessions) {
  const seen = new Map();
  for (const s of sessions || []) {
    const d = new Date(s.start);
    seen.set(d.getFullYear() * 12 + d.getMonth(), [d.getFullYear(), d.getMonth()]);
  }
  return [...seen.entries()].sort((x, y) => y[0] - x[0]).map(([, [year, m]]) => ({ year, m, ...monthRange(year, m) }));
}

export const ROWS = [
  ['total', 'Play time'], ['days', 'Days played'], ['avg', 'Avg session'], ['longest', 'Longest session'], ['late', 'Late nights'],
];

// Tidsvindu for 7D/30D/90D (inkludert i dag) eller alle (ubegrenset)
export function periodRange(period, now = Date.now()) {
  if (period === '1y') return { from: periodFrom('1y', now), to: now + 1 };
  const n = { '7d': 7, '30d': 30, '90d': 90 }[period];
  if (!n) return {};
  return { from: dayStart(now, -(n - 1)), to: now + 1 };
}
