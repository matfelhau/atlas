import { uiDate as fmt, shortGame } from './labels.js';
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

// Spec 194: the player's day start (hour 0-23). A play day runs from that hour to the same hour the next calendar day.
// A module value because about 40 call sites sum play time by day; App.jsx sets it from the setting before pages render.
// It moves play-time days only, never game resets or deadlines.
let DAY_START = 0;
export function setDayStart(hour) { DAY_START = Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 0; }
export const getDayStart = () => DAY_START;

// Instant when the play day named by the date of `day` begins (local clock DAY_START:00 on that date).
const playStart = (day, n = 0) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, DAY_START).getTime(); };

// Local midnight of the date the play day containing t is named by.
export function playDay(t) {
  const d = new Date(t);
  return d.getHours() < DAY_START ? dayStart(t, -1) : startOfDay(t);
}

// The instant the play day containing t ends (and the next one starts).
export const nextPlayDay = (t) => playStart(playDay(t), 1);

export function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Lokal midnatt n kalenderdager fra datoen til t. Hver grense regnes ut for seg (new Date(å, m, d)),
// så en dag uten midnatt (sommertid) ikke gir de andre dagene feil klokkeslett.
export function dayStart(t, n = 0) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
}

export function ago(t, now = Date.now()) {
  if (!t) return 'Never';
  const days = Math.round((startOfDay(now) - startOfDay(t)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return fmt(t, { day: 'numeric', month: 'short' });
}

export function clock(t) {
  return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}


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

export const PERIODS = [['7d', '7D'], ['30d', '30D'], ['90d', '90D'], ['1y', '1Y'], ['all', 'All']];

// Start på valgt periode i ms (lokal tid): 7D/30D = midnatt 6/29 dager tilbake, 90D = mandagen 12 uker tilbake,
// 1Y = den 1. i måneden for 11 måneder siden, All = 0. Samme start som første søyle i buckets().
export function periodFrom(period, now = Date.now()) {
  const today = new Date(now);
  if (period === '7d' || period === '30d') return playStart(dayStart(playDay(now), period === '7d' ? -6 : -29));
  if (period === '90d') return dayStart(now, -((today.getDay() + 6) % 7) - 84);
  if (period === '1y') return +new Date(today.getFullYear(), today.getMonth() - 11, 1);
  return 0;
}

// Søyler for valgt periode: dager (7D/30D), uker (90D) eller måneder (All).
export function buckets(list, period, now = Date.now()) {
  const today = startOfDay(now);
  const out = [];
  if (period === '7d' || period === '30d') {
    const pd = playDay(now);
    const n = period === '7d' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const from = new Date(playStart(dayStart(pd, -i)));
      const to = playStart(dayStart(pd, -i + 1));
      out.push({
        from: +from, to, now: i === 0,
        tick: n === 7 ? (i === 0 ? 'Today' : fmt(from, { weekday: 'short' })) : (i % 5 === 0 ? (i === 0 ? 'Today' : fmt(from, { day: 'numeric', month: 'short' })) : ''),
        title: fmt(from, { weekday: 'short', day: 'numeric', month: 'short' }),
      });
    }
  } else if (period === '90d') {
    const mondayOffset = -((new Date(today).getDay() + 6) % 7);
    for (let i = 12; i >= 0; i--) {
      const from = new Date(dayStart(today, mondayOffset - i * 7));
      const to = dayStart(today, mondayOffset - i * 7 + 7);
      out.push({ from: +from, to, now: i === 0, tick: i % 2 === 0 ? (i === 0 ? 'This week' : fmt(from, { day: 'numeric', month: 'short' })) : '', title: 'Week of ' + fmt(from, { day: 'numeric', month: 'short' }) });
    }
  } else {
    const first = list.reduce((m, s) => Math.min(m, s.start), now);
    const cur = new Date(today);
    const span = period === '1y' ? 11 : Math.max(5, (cur.getFullYear() - new Date(first).getFullYear()) * 12 + cur.getMonth() - new Date(first).getMonth());
    for (let i = span; i >= 0; i--) {
      const from = new Date(cur.getFullYear(), cur.getMonth() - i, 1);
      const to = new Date(cur.getFullYear(), cur.getMonth() - i + 1, 1);
      out.push({ from: +from, to: +to, now: i === 0, tick: fmt(from, from.getMonth() === 0 || i === span ? { month: 'short', year: '2-digit' } : { month: 'short' }), title: fmt(from, { month: 'long', year: 'numeric' }) });
    }
  }
  for (const b of out) b.ms = list.reduce((n, s) => n + overlap(s, b.from, b.to), 0);
  return out;
}

// Spilletid de siste n kalenderdagene, i dag medregnet (samme vindu som 7D/30D-panelet).
export function playedLast(list, n, now = Date.now()) {
  const from = playStart(dayStart(playDay(now), -(n - 1)));
  return list.reduce((sum, s) => sum + overlap(s, from, now), 0);
}

// Sum for perioden og samme lengde rett før (for sammenligning).
export function summary(list, period, bars) {
  const from = bars[0].from, to = bars[bars.length - 1].to;
  const total = bars.reduce((n, b) => n + b.ms, 0);
  const days = Math.max(1, Math.round((Math.min(to, Date.now()) - from) / DAY));
  let previous = null;
  if (period !== 'all') {
    // Forrige periode i kalenderdager/-måneder (ikke faste ms), så sommertid og skuddår ikke flytter grensen.
    const f = new Date(from);
    const back = dayStart(from, -(period === '90d' ? 7 : 1) * bars.length);
    const start = period === '1y' ? +new Date(f.getFullYear(), f.getMonth() - bars.length, f.getDate()) : (period === '90d' ? back : playStart(back));
    previous = list.reduce((n, s) => n + overlap(s, start, from), 0);
  }
  const inside = list.filter((s) => overlap(s, from, to) > 0);
  return { total, perDay: total / days, previous, sessions: inside.length, from };
}

// Første tidspunkt i (a, b] der UTC-forskjellen er en annen enn ved a (binærsøk, ms-presist).
function offsetChange(a, b) {
  const off = new Date(a).getTimezoneOffset();
  let lo = a, hi = b;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (new Date(mid).getTimezoneOffset() === off) lo = mid; else hi = mid;
  }
  return hi;
}

// Spec 194: the next change of the PC's UTC offset within `days` days: { at, day, minutes } or null.
// minutes is positive when the local clocks move forward. A zone without daylight saving gives null.
export function nextClockChange(now = Date.now(), days = 14) {
  if (!Number.isFinite(now)) return null;
  const end = now + days * DAY;
  for (let t = now; t < end; t += DAY) {
    const to = Math.min(t + DAY, end);
    if (new Date(t).getTimezoneOffset() === new Date(to).getTimezoneOffset()) continue;
    const at = offsetChange(t, to);
    return { at, day: startOfDay(at), minutes: new Date(at - 1).getTimezoneOffset() - new Date(at).getTimezoneOffset() };
  }
  return null;
}

// Ukedag (man–søn) × time på døgnet, i millisekunder.
export function rhythm(list, from = 0) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const s of list) {
    let t = Math.max(s.start, from);
    while (t < s.end) {
      const d = new Date(t);
      // Neste hele klokketime etter lokal veggklokke (minutt/sekund), så 30-minutters sommertid (Lord Howe) havner i riktig time.
      const toNext = HOUR - (d.getMinutes() * 60_000 + d.getSeconds() * 1000 + d.getMilliseconds());
      let end = Math.min(s.end, t + toNext);
      // Hvis klokka stilles inne i bøtta (f.eks. Chatham, +45 min), deles ved selve hoppet.
      if (new Date(end).getTimezoneOffset() !== d.getTimezoneOffset()) end = offsetChange(t, end);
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

// Journal edits a stored session by its original start, even across play days.
export function groupByStart(list) {
  const groups = [];
  for (const s of [...list].sort((a, b) => b.start - a.start)) {
    const day = playDay(s.start);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) groups.push((g = { day, items: [], ms: 0 }));
    g.items.push(s);
    g.ms += s.end - s.start;
  }
  return groups;
}

// Stats shows just the portion of each session in the period and play day.
export function groupByDay(list, from = -Infinity, to = Infinity) {
  const parts = [];
  for (const s of list) {
    let start = Math.max(s.start, from);
    const until = Math.min(s.end, to);
    while (start < until) {
      const end = Math.min(until, nextPlayDay(start));
      if (!(end > start)) break;
      parts.push(start === s.start && end === s.end ? s : { ...s, start, end });
      start = end;
    }
  }
  return groupByStart(parts);
}

// A shared clock scale would place the wrong hour on a short or long day.
export function timelineTicks(days) {
  if (days.some(day => playStart(day, 1) - playStart(day) !== DAY))
    return ['0%', '25%', '50%', '75%', '100%'];
  return [0, 6, 12, 18, 24].map(h => h === 24 && !DAY_START ? '24' : pad2((DAY_START + h) % 24));
}

// Fractions of the actual play day, including clock changes.
export function dayBlocks(day, items) {
  return items.map((s) => {
    const from = playStart(day); // the play day runs from the day start, 23 to 25 hours when clocks change
    const len = playStart(day, 1) - from;
    const a = Math.max(0, Math.min(1, (s.start - from) / len));
    const b = Math.max(a, Math.min(1, (s.end - from) / len));
    return { s, left: a, width: b - a };
  });
}

export { DAY, HOUR };

// Antall ulike dager med spilling innenfor [from, to)
export function activeDays(list, from, to) {
  const days = new Set();
  for (const s of list) {
    if (s.end <= from || s.start >= to) continue;
    for (let t = playDay(Math.max(s.start, from)); playStart(t) < Math.min(s.end, to); t = nextDay(t)) days.add(t);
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

/* ---------- på tvers av spill: dager, streaks, rekorder, kalender og Wrapped ---------- */

const pad2 = (n) => String(n).padStart(2, '0');

// "YYYY-MM-DD" i lokal tid. Brukes som nøkkel for notater og kalenderdager.
export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// "YYYY-MM-DD" -> lokal midnatt (ms)
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

// Neste lokale midnatt etter t (tåler sommertid, der et døgn ikke er 24 t).
function nextDay(t) {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0); // der midnatt hoppes over (f.eks. Santiago) starter dagen 01:00; neste dag starter 00:00
  return d.getTime();
}

// Spilletid per kalenderdag, delt ved midnatt: Map(dag -> { ms, by: { spill: ms } }).
export function daily(sessions) {
  const out = new Map();
  for (const s of sessions) {
    let t = s.start;
    while (t < s.end) {
      const day = playDay(t);
      const end = Math.min(s.end, nextPlayDay(t));
      let d = out.get(day);
      if (!d) out.set(day, (d = { ms: 0, by: {} }));
      d.ms += end - t;
      d.by[s.game] = (d.by[s.game] || 0) + end - t;
      t = end;
    }
  }
  return out;
}

// Dager på rad. "current" lever videre ut i dag selv om du ikke har spilt ennå i dag.
export function streak(sessions, now = Date.now(), rest = null) {
  const days = [...daily(sessions).keys()].sort((a, b) => a - b);
  // Count only unplayed dates strictly between the endpoints. Stop at the first miss.
  function bridge(from, to) {
    if (from === null || from > to) return null;
    let count = 0;
    for (let t = nextDay(from); t < to; t = nextDay(t)) {
      if (!rest?.has(t)) return null;
      count++;
    }
    return count;
  }
  let best = 0, bestEnd = 0, run = 0, prev = null, rested = 0;
  for (const d of days) {
    const gap = bridge(prev, d);
    run = gap === null ? 1 : run + 1;
    rested = gap === null ? 0 : rested + gap;
    if (run >= best) { best = run; bestEnd = d; } // ved likt vinner den siste rekken
    prev = d;
  }
  const today = playDay(now);
  const tail = bridge(prev, today);
  const current = tail === null ? 0 : run;
  return { current, best, bestEnd, playedToday: prev === today, rested: current ? rested + tail : 0 };
}

// Stripe over de siste n dagene (eldst først, siste er i dag) for ett spill:
// hver dag har on (spilt) og run (del av streaken som pågår nå).
export function streakStrip(sessions, n = 30, now = Date.now(), rest = null) {
  const played = daily(sessions);
  const st = streak(sessions, now, rest);
  const today = playDay(now);
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push(startOfDay(d.getTime()));
  }
  // Rekken slutter i dag, eller i går hvis du ikke har spilt ennå i dag.
  const end = st.playedToday ? n - 1 : n - 2;
  const cells = days.map((day, i) => ({
    day,
    on: played.has(day),
    rest: !played.has(day) && !!rest?.has(day),
    run: played.has(day) && i <= end && i > end - st.current - st.rested,
  }));
  return { ...st, cells };
}

// Rekorder på tvers av alle spill.
export function records(sessions) {
  let longest = null;
  for (const s of sessions) if (!longest || s.end - s.start > longest.end - longest.start) longest = s;
  let bestDay = null;
  for (const [day, d] of daily(sessions)) if (!bestDay || d.ms > bestDay.ms) bestDay = { day, ms: d.ms };
  // Lengste streak der minst ett spill ble spilt hver dag.
  const st = streak(sessions);
  const bestStreak = st.best ? { days: st.best, end: st.bestEnd, ongoing: st.current === st.best } : null;
  const total = sessions.reduce((n, s) => n + s.end - s.start, 0);
  return { longest, bestDay, bestStreak, total, milestone: milestone(total) };
}

const MILESTONES = [10, 25, 50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000];

// Neste runde antall timer totalt og hvor mye som gjenstår.
export function milestone(ms) {
  const h = ms / HOUR;
  const next = MILESTONES.find((m) => m > h) ?? (Math.floor(h / 1000) + 1) * 1000;
  return { hours: next, left: next * HOUR - ms };
}

// Mandag til søndag i uken som inneholder "now", med tid per spill hver dag.
export function week(sessions, now = Date.now(), offset = 0) {
  const monday = new Date(playDay(now));
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + offset * 7);
  const days = daily(sessions);
  const today = playDay(now);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const t = d.getTime();
    const v = days.get(t) || { ms: 0, by: {} };
    return { day: t, ms: v.ms, by: v.by, now: t === today, future: t > today };
  });
}

// Kjente patcher og de neste forventede (hver "cycle" dag etter siste kjente).
export function patches(game, until) {
  const p = game.patches;
  if (!p?.known?.length) return [];
  const out = p.known.map(([version, date]) => ({ game: game.id, version, day: parseDay(date), expected: false }));
  let last = out[out.length - 1].day;
  while (p.cycle) {
    const d = new Date(last);
    d.setDate(d.getDate() + p.cycle);
    if (d.getTime() > until) break;
    last = d.getTime();
    out.push({ game: game.id, version: null, day: last, expected: true });
  }
  return out;
}

// Én måned som vanlig kalender: hele uker (mandag først), med dager fra nabomånedene i kantene.
export function month(year, m) {
  const first = new Date(year, m, 1);
  const d = new Date(first);
  d.setDate(d.getDate() - ((first.getDay() + 6) % 7));
  const out = [];
  do {
    for (let i = 0; i < 7; i++) {
      out.push({ day: d.getTime(), inMonth: d.getMonth() === m });
      d.setDate(d.getDate() + 1);
    }
  } while (d.getMonth() === m && d.getFullYear() === year);
  return out;
}

// "11:00 UTC+8" på en gitt dag -> tidspunkt (ms). Serverne bruker fast tidssone uten sommertid.
export function serverTime(day, spec) {
  const m = /^(\d{1,2}):(\d{2}) UTC([+-]\d{1,2})$/.exec(spec || '');
  if (!m) return null;
  const d = new Date(day);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]) - Number(m[3]), Number(m[2]));
}

// Kalenderhendelser for et spill: ny versjon (og bannerfase 1) og bannerfase 2.
export function gameEvents(game, until) {
  const cfg = game.patches || {};
  const out = [];
  for (const p of patches(game, until)) {
    // Datoene er serverens; med klokkeslett legges hendelsen på den lokale dagen den faktisk skjer.
    const at = serverTime(p.day, cfg.open);
    out.push({ game: game.id, kind: 'update', version: p.version, day: at ? startOfDay(at) : p.day, expected: p.expected, at });
    if (cfg.phase2) {
      const d = new Date(p.day);
      d.setDate(d.getDate() + cfg.phase2);
      const at2 = serverTime(d.getTime(), cfg.phase2At);
      if (d.getTime() <= until) out.push({ game: game.id, kind: 'phase2', version: p.version, day: at2 ? startOfDay(at2) : d.getTime(), expected: p.expected, at: at2 });
    }
  }
  return out.sort((a, b) => a.day - b.day);
}

// Endgame-nullstillinger mellom from og until (begge ms), som kalenderhendelser.
// "monthly" er en fast dag i måneden; "every" teller dager fremover fra en kjent nullstilling
// (bakover vet vi ikke om syklusen var den samme, så der vises ingenting).
export function resetEvents(game, from, until) {
  const out = [];
  for (const r of game.resets || []) {
    const days = [];
    if (r.monthly) {
      const d = new Date(from); d.setDate(1); d.setMonth(d.getMonth() - 1);
      // The server can already be in the next month. Filter by the exact reset instant below.
      const end = new Date(until);
      const limit = new Date(end.getFullYear(), end.getMonth() + 2, 1);
      for (; d < limit; d.setMonth(d.getMonth() + 1)) days.push(new Date(d.getFullYear(), d.getMonth(), r.monthly).getTime());
    } else if (r.every > 0 && r.from) {
      const base = parseDay(r.from);
      const d = new Date(base);
      for (; d.getTime() <= until + DAY; d.setDate(d.getDate() + r.every)) days.push(d.getTime());
    }
    // until: ingen syklus som starter på eller etter datoen. Gamle sykluser finnes fortsatt (cycleOf).
    const stop = r.until ? parseDay(r.until) : null;
    for (const day of days) {
      if (stop != null && day >= stop) continue;
      const at = serverTime(day, r.at);
      const t = at ?? day;
      if (t < from || t > until) continue;
      out.push({ game: game.id, kind: 'reset', name: r.name, day: at ? startOfDay(at) : day, at });
    }
  }
  return out.sort((a, b) => a.day - b.day);
}

// Tittel i "Coming up": "Star Rail 4.8", "Genshin phase 2 banners", "Spiral Abyss resets".
export function eventTitle(e, g) {
  const name = shortGame(g);
  if (e.title) return e.title;
  if (e.kind === 'reset') return `${e.name} resets`;
  if (e.kind === 'phase2') return `${name} phase 2 banners`;
  return `${name} ${e.version ?? 'update'}`;
}

// Listen i "Coming up": patcher, bannere og ønskelisten først (opptil `main`), og
// endgame-nullstillinger fyller opp til `n`. Sortert på tid.
export function comingUp(events, n = 6, main = 4) {
  const byTime = (a, b) => a.day - b.day || (a.at || 0) - (b.at || 0);
  const first = events.filter((e) => e.kind !== 'reset').sort(byTime).slice(0, main);
  const resets = events.filter((e) => e.kind === 'reset').sort(byTime);
  return [...first, ...resets].slice(0, n).sort(byTime);
}

// Oppsummering for en periode [from, to): totalt, per spill, rekorder og vaner.
export function wrapped(sessions, from, to) {
  const inside = sessions
    .filter((s) => s.end > from && s.start < to)
    .map((s) => ({ ...s, start: Math.max(s.start, from), end: Math.min(s.end, to) }));
  const days = daily(inside);
  const byGame = {};
  for (const s of inside) byGame[s.game] = (byGame[s.game] || 0) + s.end - s.start;
  const total = Object.values(byGame).reduce((a, b) => a + b, 0);
  const grid = rhythm(inside);
  const weekday = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const hourly = Array.from({ length: 24 }, (_, h) => grid.reduce((n, r) => n + r[h], 0));
  let bestDay = null;
  for (const [day, d] of days) if (!bestDay || d.ms > bestDay.ms) bestDay = { day, ms: d.ms };
  let longest = null;
  for (const s of inside) if (!longest || s.end - s.start > longest.end - longest.start) longest = s;
  return {
    total,
    sessions: inside.length,
    daysPlayed: days.size,
    byGame: Object.entries(byGame).sort((a, b) => b[1] - a[1]).map(([game, ms]) => ({ game, ms })),
    bestDay,
    longest,
    streak: streak(inside, to - 1).best,
    topWeekday: total ? weekday.indexOf(Math.max(...weekday)) : null,
    topHour: total ? hourly.indexOf(Math.max(...hourly)) : null,
    first: inside.length ? Math.min(...inside.map((s) => s.start)) : null,
  };
}
