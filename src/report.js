import { daily, duration } from './time.js';
import { realSessions } from './achievements.js';

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const pad2 = (n) => String(n).padStart(2, '0');
const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);

// "2026-12" -> { key, year, month (0-11), from, to, days } i lokal tid, eller null ved ugyldig input.
export function parseMonth(key) {
  const m = MONTH_RE.exec(String(key ?? ''));
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]) - 1;
  const from = new Date(year, month, 1).getTime();
  const to = new Date(year, month + 1, 1).getTime();
  return { key: `${m[1]}-${m[2]}`, year, month, from, to, days: new Date(year, month + 1, 0).getDate() };
}

export const monthKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };

// Måneden før/etter (n = -1 / +1). Ugyldig nøkkel gir null.
export function shiftMonth(key, n) {
  const p = parseMonth(key);
  return p ? monthKey(new Date(p.year, p.month + n, 1)) : null;
}

export const monthLabel = (key) => { const p = parseMonth(key); return p ? fmt(p.from, { month: 'long', year: 'numeric' }) : ''; };

const clean = (sessions) => realSessions(sessions).filter((s) => s.end > s.start && s.game);

// Antall dager av måneden som har vært (inkl. i dag). 0 for en måned som ikke har begynt.
function elapsedDays(p, now) {
  if (now < p.from) return 0;
  if (now >= p.to) return p.days;
  return new Date(now).getDate();
}

// Sum per dag (dag 1..n) for måneden, fra økter delt ved midnatt.
function perDay(map, p) {
  const out = [];
  for (let i = 0; i < p.days; i++) {
    const day = new Date(p.year, p.month, i + 1).getTime();
    out.push({ day, ms: map.get(day)?.ms || 0, by: map.get(day)?.by || {} });
  }
  return out;
}

// Månedsrapport på tvers av spill. Økter som krysser midnatt eller månedsskifte deles slik at hver måned
// bare får sin egen del. Demo-økter telles bare når det ikke finnes ekte økter (som i achievements).
export function monthReport(sessions, key, now = Date.now()) {
  const p = parseMonth(key);
  if (!p) return null;
  const list = clean(sessions);
  const map = daily(list);
  const days = perDay(map, p);
  const pk = shiftMonth(p.key, -1);
  const pp = parseMonth(pk);
  const prevDays = perDay(map, pp);

  const inside = list.filter((s) => s.end > p.from && s.start < p.to)
    .map((s) => ({ ...s, start: Math.max(s.start, p.from), end: Math.min(s.end, p.to) }));
  const byGame = {};
  for (const s of inside) byGame[s.game] = (byGame[s.game] || 0) + s.end - s.start;
  const total = days.reduce((a, d) => a + d.ms, 0);
  const played = days.filter((d) => d.ms > 0);
  let longest = null;
  for (const s of inside) if (!longest || s.end - s.start > longest.end - longest.start) longest = s;

  // Sammenlign de første n dagene i begge måneder, så en pågående måned ikke måles mot en hel.
  const elapsed = elapsedDays(p, now);
  const n = Math.min(elapsed, pp.days);
  const sum = (arr, k) => arr.slice(0, k).reduce((a, d) => a + d.ms, 0);
  const prevTotal = prevDays.reduce((a, d) => a + d.ms, 0);
  const cmp = n > 0 && sum(prevDays, n) > 0
    ? { days: n, current: sum(days, n), previous: sum(prevDays, n), delta: (sum(days, n) - sum(prevDays, n)) / sum(prevDays, n) }
    : null;

  const r = {
    key: p.key, from: p.from, to: p.to, daysInMonth: p.days, elapsed, prevKey: pk,
    total, sessions: inside.length, daysPlayed: played.length,
    longest: longest && { ms: longest.end - longest.start, start: longest.start, game: longest.game },
    avgPerPlayedDay: played.length ? total / played.length : 0,
    avgPerDay: elapsed ? total / elapsed : 0,
    byGame: Object.entries(byGame).sort((a, b) => b[1] - a[1]).map(([game, ms]) => ({ game, ms })),
    perDay: days.map((d, i) => ({ ...d, prev: prevDays[i]?.ms ?? null })),
    prevTotal, cmp,
  };
  return r;
}

// Noen få setninger som bare gjengir tallene (ingen tolkning). names: { spillId: navn }.
export function sentences(r, names = {}) {
  if (!r) return [];
  const label = monthLabel(r.key);
  if (!r.total) return [`No play time was recorded in ${label}.`];
  const out = [];
  out.push(`You played ${duration(r.total)} in ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'} on ${r.daysPlayed} of ${r.elapsed} ${r.elapsed === 1 ? 'day' : 'days'}.`);
  out.push(`On the days you played, you averaged ${duration(r.avgPerPlayedDay)}.`);
  if (r.longest) {
    const g = names[r.longest.game];
    out.push(`Your longest session was ${duration(r.longest.ms)} on ${fmt(r.longest.start, { day: 'numeric', month: 'long' })}${g ? ` in ${g}` : ''}.`);
  }
  if (r.byGame.length > 1) {
    const top = r.byGame[0];
    out.push(`${names[top.game] || top.game} made up ${Math.round((top.ms / r.total) * 100)}% of your play time.`);
  }
  if (r.cmp) {
    const pct = Math.round(Math.abs(r.cmp.delta) * 100);
    const same = r.cmp.days === r.daysInMonth ? '' : `, counting the first ${r.cmp.days} days of each`;
    const pm = fmt(parseMonth(r.prevKey).from, { month: 'long' });
    out.push(pct === 0
      ? `That is about the same as ${pm}${same}.`
      : `That is ${pct}% ${r.cmp.delta > 0 ? 'more' : 'less'} than ${pm}${same}.`);
  }
  return out;
}

// Måneder som kan velges: fra første økt (eller denne måneden) til og med nåværende måned.
export function monthRange(sessions, now = Date.now()) {
  const list = clean(sessions);
  const first = list.length ? Math.min(...list.map((s) => s.start)) : now;
  const out = [];
  for (let k = monthKey(Math.min(first, now)); k && k <= monthKey(now); k = shiftMonth(k, 1)) out.push(k);
  return out;
}
