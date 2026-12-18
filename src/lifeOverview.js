import { uiDate } from './labels.js';
// Ren logikk for Overview i life-sim-spill (#92): Today, Goals og Last session. Testes i test/life-overview.test.mjs.
// Ingen gacha-ord her, og ingen oppgaver som ikke står i spillets config.
import { overview, resetTime, resetLabel } from './checklist.js';
import { measure, progress, series, pace, unitOf, STATE_LABEL, STATE_TONE } from './goals.js';
import { entryFor } from './journal.js';
import { clock, duration } from './time.js';

export const isLifeSim = (game) => game?.genre === 'life-sim';

// Today-kortet: daglige oppgaver først, så ukentlige. Null når spillet ikke har en sjekkliste.
// Hver rad: { id, label, kind, done, sub } der sub har faste nullstillingstider (ingen nedtelling).
export function todayCard(game, checklist, now = Date.now()) {
  const row = game ? overview([game], checklist, now).rows[0] : null;
  if (!row) return null;
  const daily = row.daily.map((i) => ({ id: i.id, label: i.label, kind: 'daily', done: i.done, sub: `Daily. Resets ${resetTime(row.dailyReset)}` }));
  const weekly = row.weekly.map((i) => ({ id: i.id, label: i.label, kind: 'weekly', done: i.done, sub: `Weekly. Resets ${resetLabel(row.weeklyReset)}` }));
  const rows = [...daily, ...weekly];
  return { rows, left: rows.filter((r) => !r.done).length };
}

const num = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 1 });

// Goals-kortet: opptil `max` aktive mål, tidligste frist først (uten frist sist, så tittel).
// ctx = { sessions, owned }. active teller alle aktive mål. pct er 0-100.
export function goalsCard(goals, ctx = {}, now = Date.now(), max = 3) {
  const active = (Array.isArray(goals) ? goals : []).filter((g) => g && g.status === 'active')
    .sort((a, b) => (a.deadline ? (b.deadline ? (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0) : -1) : (b.deadline ? 1 : 0)) || String(a.title).localeCompare(String(b.title)));
  const rows = active.slice(0, Math.max(0, max)).map((g) => {
    const v = measure(g, ctx, now);
    const p = pace(g, v, series(g, ctx, now), now);
    const unit = unitOf(g);
    return {
      id: g.id, title: g.title,
      text: `${num(v)} of ${num(g.target)}${unit ? ` ${unit}` : ''}`,
      pct: Math.round(progress(g, v).pct * 100),
      label: STATE_LABEL[p.state],
      tone: STATE_TONE[p.state] || '',
    };
  });
  return { active: active.length, rows };
}

// Siste ferdige økt (størst end), med notat og merkelapper fra journalen. Demo-økter har aldri notat. Null uten økter.
export function lastSession(sessions, journal) {
  const list = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.end > s.start);
  if (!list.length) return null;
  const s = list.reduce((best, x) => (x.end > best.end ? x : best));
  const entry = entryFor(journal, s);
  return { start: s.start, end: s.end, ms: s.end - s.start, note: entry?.note || '', tags: entry?.tags || [] };
}

// "Tuesday · 19:30 · 1h 5m" (fast starttidspunkt og varighet).
export const sessionNote = (s) => `${uiDate(s.start, { weekday: 'long' })} · ${clock(s.start)} · ${duration(s.ms)}`;
