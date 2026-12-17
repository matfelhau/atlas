const DAY = 86_400_000;
const HOUR = 3_600_000;

export function duration(ms) {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

export function hours(ms) {
  const h = ms / HOUR;
  return h >= 10 ? `${Math.round(h)}h` : h >= 1 ? `${h.toFixed(1)}h` : `${Math.round(ms / 60_000)}m`;
}

export function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function ago(t) {
  if (!t) return 'Never';
  const days = Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function clock(t) {
  return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);

// Samlet statistikk per spill, beregnet fra lagrede økter.
export function stats(sessions, gameId) {
  const list = sessions.filter((s) => s.game === gameId);
  const weekAgo = Date.now() - 7 * DAY;
  let total = 0, week = 0, last = 0, longest = 0;
  for (const s of list) {
    const len = s.end - s.start;
    total += len;
    if (s.end > weekAgo) week += len;
    if (s.end > last) last = s.end;
    if (len > longest) longest = len;
  }
  return { list, total, week, last, longest, count: list.length, avg: list.length ? total / list.length : 0 };
}

// Hvor mye av en økt som faller innenfor [from, to)
const overlap = (s, from, to) => Math.max(0, Math.min(s.end, to) - Math.max(s.start, from));

export const PERIODS = [['7d', '7D'], ['30d', '30D'], ['90d', '90D'], ['all', 'All']];

// Søyler for valgt periode: dager (7D/30D), uker (90D) eller måneder (All).
export function buckets(list, period) {
  const today = startOfDay(Date.now());
  const out = [];
  if (period === '7d' || period === '30d') {
    const n = period === '7d' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const from = new Date(today); from.setDate(from.getDate() - i);
      const to = new Date(from); to.setDate(to.getDate() + 1);
      out.push({
        from: +from, to: +to, now: i === 0,
        tick: n === 7 ? (i === 0 ? 'Today' : fmt(from, { weekday: 'short' })) : (i % 5 === 0 ? (i === 0 ? 'Today' : fmt(from, { day: 'numeric', month: 'short' })) : ''),
        title: fmt(from, { weekday: 'short', day: 'numeric', month: 'short' }),
      });
    }
  } else if (period === '90d') {
    const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    for (let i = 12; i >= 0; i--) {
      const from = new Date(monday); from.setDate(from.getDate() - i * 7);
      const to = new Date(from); to.setDate(to.getDate() + 7);
      out.push({ from: +from, to: +to, now: i === 0, tick: i % 2 === 0 ? (i === 0 ? 'This week' : fmt(from, { day: 'numeric', month: 'short' })) : '', title: 'Week of ' + fmt(from, { day: 'numeric', month: 'short' }) });
    }
  } else {
    const first = list.reduce((m, s) => Math.min(m, s.start), Date.now());
    const now = new Date(today);
    const span = Math.max(5, (now.getFullYear() - new Date(first).getFullYear()) * 12 + now.getMonth() - new Date(first).getMonth());
    for (let i = span; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      out.push({ from: +from, to: +to, now: i === 0, tick: fmt(from, from.getMonth() === 0 || i === span ? { month: 'short', year: '2-digit' } : { month: 'short' }), title: fmt(from, { month: 'long', year: 'numeric' }) });
    }
  }
  for (const b of out) b.ms = list.reduce((n, s) => n + overlap(s, b.from, b.to), 0);
  return out;
}

// Sum for perioden og samme lengde rett før (for sammenligning).
export function summary(list, period, bars) {
  const from = bars[0].from, to = bars[bars.length - 1].to;
  const total = bars.reduce((n, b) => n + b.ms, 0);
  const days = Math.max(1, Math.round((Math.min(to, Date.now()) - from) / DAY));
  let previous = null;
  if (period !== 'all') {
    const len = to - from;
    previous = list.reduce((n, s) => n + overlap(s, from - len, from), 0);
  }
  const inside = list.filter((s) => overlap(s, from, to) > 0);
  return { total, perDay: total / days, previous, sessions: inside.length, from };
}

// Ukedag (man–søn) × time på døgnet, i millisekunder.
export function rhythm(list, from = 0) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const s of list) {
    let t = Math.max(s.start, from);
    while (t < s.end) {
      const d = new Date(t);
      const next = new Date(d); next.setMinutes(0, 0, 0); next.setHours(next.getHours() + 1);
      const end = Math.min(s.end, +next);
      grid[(d.getDay() + 6) % 7][d.getHours()] += end - t;
      t = end;
    }
  }
  return grid;
}

// En "pen" øvre grense for y-aksen, i timer.
export function niceMax(ms) {
  const h = ms / HOUR;
  for (const v of [0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 120, 160, 200, 300, 400, 500])
    if (h <= v) return v * HOUR;
  return Math.ceil(h / 100) * 100 * HOUR;
}

export function groupByDay(list) {
  const groups = [];
  for (const s of [...list].sort((a, b) => b.start - a.start)) {
    const day = startOfDay(s.start);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) groups.push((g = { day, items: [], ms: 0 }));
    g.items.push(s);
    g.ms += s.end - s.start;
  }
  return groups;
}

// Plassering av øktene på dagens 24-timers linje, som andeler (0–1). Økter over midnatt kuttes ved dagens slutt.
export function dayBlocks(day, items) {
  return items.map((s) => {
    const a = Math.max(0, Math.min(1, (s.start - day) / DAY));
    const b = Math.max(a, Math.min(1, (s.end - day) / DAY));
    return { s, left: a, width: b - a };
  });
}

export { DAY, HOUR };

// Antall ulike dager med spilling innenfor [from, to)
export function activeDays(list, from, to) {
  const days = new Set();
  for (const s of list) {
    if (s.end <= from || s.start >= to) continue;
    for (let t = startOfDay(Math.max(s.start, from)); t < Math.min(s.end, to); t += DAY) days.add(startOfDay(t));
  }
  return days.size;
}

// Kumulativ spilletid per dag fra første økt til i dag, ett punkt per dag.
export function cumulative(list) {
  if (!list.length) return [];
  const first = startOfDay(Math.min(...list.map((s) => s.start)));
  const today = startOfDay(Date.now());
  const n = Math.round((today - first) / DAY) + 1;
  const end = startOfDay(today + DAY + 12 * HOUR);
  const sorted = [...list].sort((a, b) => a.end - b.end);
  const pts = [];
  let i = 0, sum = 0;
  for (let d = 0; d <= n; d++) {
    // Kalenderdager, så sommertid ikke flytter dagsgrensene.
    const t = Math.min(startOfDay(first + (d + 1) * DAY + 12 * HOUR), end);
    while (i < sorted.length && sorted[i].end <= t) sum += sorted[i].end - sorted[i++].start;
    pts.push({ t, v: sum });
    if (t >= end) break;
  }
  return pts;
}
