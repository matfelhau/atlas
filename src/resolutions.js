import shared from '../electron/goals.cjs';
import { activeDays, startOfDay, HOUR } from './time.js';
import { measure, progress, pace, paceLabel, series } from './goals.js';

export const { RULES, MAX_RESOLUTIONS, cleanResolution, cleanResolutions, applyResolutions } = shared;
const date = (y, m, d = 1, h = 0) => +new Date(y, m, d, h);
const played = (sessions, from, to) => sessions.reduce((ms, s) =>
  ms + Math.max(0, Math.min(to, s.end) - Math.max(from, s.start)), 0);

// Zero-based months, local calendar boundaries, exclusive ends (also on DST weekends).
export function monthState(res, sessions, year, month, now = Date.now()) {
  const from = date(year, month), end = date(year, month + 1);
  if (from > now || res.created >= end || res.created > now || res.kind !== 'rule') return 'none';
  const { rule, game, n } = res;
  const until = Math.min(now, date(year, month + 1, 7));
  const relevant = sessions.filter(s => (!game || s.game === game) && s.end > from && s.start < until && s.end > s.start);
  if (rule === 'max-hours-month') {
    if (played(relevant, from, Math.min(end, now)) > n * HOUR) return 'missed';
  } else if (rule === 'no-late') {
    for (let day = 1; date(year, month, day) < end; day++) {
      const start = date(year, month, day, n);
      const stop = Math.min(now, date(year, month, day + (n >= 22 ? 1 : 0), 5));
      if (start < stop && relevant.some(s => s.start < stop && s.end > start)) return 'missed';
    }
  } else {
    let counted = false;
    const firstMonday = 1 + (8 - new Date(from).getDay()) % 7;
    for (let day = firstMonday; date(year, month, day) < end; day += 7) {
      const monday = date(year, month, day), next = date(year, month, day + 7);
      if (monday < startOfDay(res.created) || next > now) continue;
      counted = true;
      const value = rule === 'min-days-week' ? activeDays(relevant, monday, next) : played(relevant, monday, next) / HOUR;
      if (value < n) return 'missed';
    }
    if (!counted) return 'none';
  }
  return now < end ? 'open' : 'kept';
}

export function yearRow(res, sessions, year, now = Date.now()) {
  const months = Array.from({ length: 12 }, (_, m) => monthState(res, sessions, year, m, now));
  const kept = months.filter(s => s === 'kept').length;
  const counted = kept + months.filter(s => s === 'missed').length;
  return { months, kept, counted, verdict: !counted ? null : kept * 4 >= counted * 3 ? 'kept' : 'missed' };
}

export function goalRow(res, goalsByGame, ctxFor, year, now = Date.now()) {
  const goal = goalsByGame?.[res.game]?.find(g => g.id === res.goal);
  if (!goal) return { goal: null, value: 0, pct: 0, label: 'Unknown goal', verdict: null };
  const ctx = ctxFor(res.game);
  const value = measure(goal, ctx, now);
  const { pct } = progress(goal, value);
  const label = paceLabel(pace(goal, value, series(goal, ctx, now), now));
  const done = goal.status === 'done' && goal.doneAt >= date(year, 0) && goal.doneAt < date(year, 12);
  return { goal, value, pct, label, verdict: done ? 'kept' : 'missed' };
}

export function titleOf(res, games) {
  const game = games.find(g => g.id === res.game)?.name || '';
  const { n } = res;
  switch (res.rule) {
    case 'max-hours-month': return `Keep ${game || 'play time'} under ${n}h a month`;
    case 'min-hours-week': return `Play ${n}h${game ? ' of ' + game : ''} every week`;
    case 'min-days-week': return `Play ${game ? game + ' ' : ''}${n} days every week`;
    case 'no-late': return `No ${game ? game + ' ' : ''}sessions after ${String(n).padStart(2, '0')}:00`;
    default: return res.title || 'Unknown goal';
  }
}

export function review(rows, sessions, year, now = Date.now()) {
  const from = date(year, 0), to = Math.min(now, date(year, 12));
  const decisions = rows.filter(row => row.verdict);
  // A month contributes once to a stretch even if several rules were missed.
  let toughest = null, run = 0;
  for (let m = 0; m < 12; m++) {
    run = rows.some(row => row.months?.[m] === 'missed') ? run + 1 : 0;
    if (run > (toughest?.missed || 0)) toughest = { from: m - run + 1, to: m, missed: run };
  }
  return { show: now >= date(year, 11), kept: decisions.filter(row => row.verdict === 'kept').length,
    total: decisions.length, hours: Math.round(played(sessions, from, to) / HOUR), daysPlayed: activeDays(sessions, from, to), toughest };
}

export const alreadyAdded = (list, rule) => list.some(x => shared.sameRule(x, rule));

export function carryOver(list, nextList) {
  if (nextList.length >= MAX_RESOLUTIONS) return [];
  return list.filter(r => r.kind === 'rule' && !alreadyAdded(nextList, r));
}

function create(list, fields, now) {
  let i = 0;
  while (list.some(x => x.id === 'r-' + now + '-' + i)) i++;
  const r = cleanResolution({ ...fields, created: now, id: 'r-' + now + '-' + i });
  return r && cleanResolutions([...list, r]) ? r : null;
}

export const newRule = (list, { rule, game, n }, now = Date.now()) =>
  create(list, { kind: 'rule', rule, game, n }, now);

const sampleId = id => typeof id === 'string' && id.startsWith('demo-');
export const linkGoal = (list, game, goal, now = Date.now()) =>
  sampleId(goal) ? null : create(list, { kind: 'goal', game, goal }, now);

// State and save are injected. No IPC or mutation of the current snapshot.
export function resolutionModel(state, year, save, now = Date.now()) {
  const current = new Date(now).getFullYear();
  const pastDestination = year + 1 < current;
  const { games = [], goals = {}, resolutions = {} } = state;
  const validYears = Object.keys(resolutions).filter(y => /^[1-9]\d{3}$/.test(y) && cleanResolutions(resolutions[y])?.length);
  const entries = validYears.includes(String(year)) ? resolutions[year] : [];
  const personal = entries.filter(r => !sampleId(r.id) && !sampleId(r.goal));
  const sample = entries.length > 0 && entries.every(r => sampleId(r.id));
  const list = sample ? entries : personal;
  // Rules, linked goal pace and the annual totals must all use the same history.
  const sessions = (state.sessions || []).filter(s => !!s.demo === sample);
  const nextList = validYears.includes(String(year + 1)) ? resolutions[year + 1] : [];
  const ctxFor = game => ({ sessions: sessions.filter(s => s.game === game),
    owned: state.sampleOwned?.includes(game) ? [] : state.owned?.[game] || [],
    breaks: state.breaks, gameId: game });
  const rows = list.map(res => {
    if (res.kind === 'rule') return { res, title: titleOf(res, games), ...yearRow(res, sessions, year, now) };
    const row = goalRow(res, goals, ctxFor, year, now);
    return { res, title: row.goal?.title || 'Unknown goal', ...row };
  });
  const links = games.flatMap(game => (goals[game.id] || [])
    .filter(g => !sampleId(g.id) && !personal.some(r => r.kind === 'goal' && r.goal === g.id && r.game === game.id))
    .map(g => ({ game: game.id, goal: g.id, title: game.name + ' · ' + g.title })));
  const stats = review(rows, sessions, year, now);
  const created = Math.max(now, date(year, 0));
  function append(item) {
    if (year < current || !item) return false;
    save(year, [...personal, item]);
    return true;
  }
  return {
    year, games, rows, links, nextList, past: year < current, pastDestination, review: stats,
    years: [...new Set([current, year, ...validYears.map(Number)])].sort((a, b) => a - b),
    remove: id => save(year, list.filter(r => r.id !== id)),
    add: fields => append(newRule(personal, fields, created)),
    link: item => append(linkGoal(personal, item.game, item.goal, created)),
    carry(res) {
      if (pastDestination || !stats.show || !carryOver(list, nextList).includes(res)) return;
      const copy = newRule(nextList, res, date(year + 1, 0));
      if (copy && res.id.startsWith('demo-')) copy.id = 'demo-' + copy.id;
      if (copy) save(year + 1, [...nextList, copy]);
    },
  };
}
