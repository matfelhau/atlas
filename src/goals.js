import { restDays } from './breaks.js';
// Ren logikk for Goals (Plan › Goals): framdrift, tempo, prognose og maler. Testes i test/goals.test.mjs.
// Validering er delt med main (electron/goals.cjs). Et mål måles alltid mot data appen allerede har:
// spilletid, spilte dager, streak og eide karakterer. Ingen manuell framdrift, ingen tikkende tid.
import shared from '../electron/goals.cjs';
import { startOfDay, dayKey, parseDay, activeDays, streak, cumulative } from './time.js';
export const { MAX_GOALS, MAX_TARGET, validDay, cleanGoal, cleanGoals, applyGoals } = shared;

const DAY = 86400000;
const HOUR = 3600000;
const WINDOW = 28; // tempoet regnes fra de siste 28 dagene
const AHEAD_DAYS = 7; // minst så mange dager før fristen for å regnes som "ahead"

export const UNITS = { hours: 'h', days: 'days', streak: 'days', owned: 'characters', set: 'characters' };
export const unitOf = (goal) => UNITS[goal?.metric?.kind] || '';

// Hele kalenderdager fra a til b (negativt hvis b er før a). Round gjør at sommertid ikke gir 23/25-timers feil.
export const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); };
const round1 = (n) => Math.round(n * 10) / 10;

// Nåverdi. ctx = { sessions: spillets økter, owned: eide karakter-id-er }.
// days og streak teller fra dagen målet ble laget; hours og karakterer er totalt.
export function measure(goal, ctx = {}, now = Date.now()) {
  const sessions = Array.isArray(ctx.sessions) ? ctx.sessions : [];
  const owned = Array.isArray(ctx.owned) ? ctx.owned : [];
  const from = startOfDay(goal.created);
  switch (goal.metric?.kind) {
    case 'hours': return round1(sessions.reduce((n, s) => n + Math.max(0, Math.min(s.end, now) - s.start), 0) / HOUR);
    case 'days': return activeDays(sessions, from, now + 1);
    case 'streak': return streak(sessions.filter((s) => s.end > from), now, restDays(ctx.breaks, ctx.gameId ?? sessions[0]?.game)).best;
    case 'owned': return new Set(owned).size;
    case 'set': { const mine = new Set(owned); return goal.metric.ids.filter((id) => mine.has(id)).length; }
    default: return 0;
  }
}

// Punkter { t, v } i stigende tid, fra opprettelsen til nå. Spilletid og dager har ekte historikk fra øktene;
// streak og karakterer har bare start og nå (vi lagrer ikke når hver karakter kom til).
export function series(goal, ctx = {}, now = Date.now()) {
  const sessions = (Array.isArray(ctx.sessions) ? ctx.sessions : []).filter((s) => s.start < now);
  const value = measure(goal, ctx, now);
  const kind = goal.metric?.kind;
  let pts = [];
  if (kind === 'hours' && sessions.length) {
    pts = cumulative(sessions).filter((p) => p.t <= now).map((p) => ({ t: p.t, v: round1(p.v / HOUR) }));
  } else if (kind === 'days') {
    const from = startOfDay(goal.created);
    const days = [...new Set(sessions.filter((s) => s.end > from).flatMap((s) => {
      const out = [];
      for (let t = startOfDay(Math.max(s.start, from)); t < Math.min(s.end, now + 1); t = addDays(t, 1)) out.push(t);
      return out;
    }))].sort((a, b) => a - b);
    pts = [{ t: from, v: 0 }, ...days.map((t, i) => ({ t, v: i + 1 }))];
  } else {
    pts = [{ t: goal.created, v: goal.baseline }];
  }
  if (!pts.length || pts[pts.length - 1].t < now) pts.push({ t: now, v: value });
  return pts;
}

// Verdi på tidspunkt t (trappetrinn: siste punkt på eller før t).
function valueAt(pts, t) {
  let v = pts[0].v;
  for (const p of pts) { if (p.t <= t) v = p.v; else break; }
  return v;
}

// Enheter per dag over de siste 28 dagene (eller siden første punkt). Null uten minst en dag med data.
export function rate(pts, now = Date.now()) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const start = Math.max(now - WINDOW * DAY, pts[0].t);
  const days = (now - start) / DAY;
  if (days < 1) return null;
  const gain = valueAt(pts, now) - valueAt(pts, start);
  return Math.max(0, gain) / days;
}

// Framdrift: { value, target, pct (0-1), done, milestones: [{ value, done }] }. Delmål er verdier før målet.
export function progress(goal, value) {
  const v = Math.max(0, Number(value) || 0);
  return {
    value: v,
    target: goal.target,
    pct: goal.target > 0 ? Math.min(1, v / goal.target) : 0,
    done: v >= goal.target,
    milestones: [...(goal.milestones || []), goal.target].map((m) => ({ value: m, done: v >= m })),
  };
}

// Tempo mot fristen. state: done | overdue | no-data | open (ingen frist) | behind | on-track | ahead.
// { state, rate (per dag), projected (ms eller null), behindDays, daysLeft, needPerDay, needPerWeek, ratePerWeek, catchUp }
export function pace(goal, value, pts, now = Date.now()) {
  const remaining = Math.max(0, goal.target - value);
  const r = rate(pts, now);
  const hasRate = r !== null;
  const projectedDays = hasRate && r > 0 ? Math.ceil(remaining / r) : null;
  const projected = projectedDays === null ? null : addDays(now, projectedDays);
  const out = { state: 'no-data', rate: hasRate ? r : null, ratePerWeek: hasRate ? round1(r * 7) : null, projected, behindDays: 0, daysLeft: null, needPerDay: null, needPerWeek: null, catchUp: null };
  if (remaining === 0) return { ...out, state: 'done', projected: null };
  if (!goal.deadline) return { ...out, state: hasRate ? 'open' : 'no-data' };
  const daysLeft = dayDiff(now, parseDay(goal.deadline));
  out.daysLeft = daysLeft;
  if (daysLeft < 0) return { ...out, state: 'overdue', behindDays: -daysLeft };
  const need = remaining / Math.max(daysLeft, 1);
  out.needPerDay = need;
  out.needPerWeek = round1(need * 7);
  if (!hasRate) return out;
  out.catchUp = round1(Math.max(0, need - r) * 7);
  if (projectedDays === null) return { ...out, state: 'behind', behindDays: null }; // tempo 0: når aldri målet
  const delta = projectedDays - Math.max(daysLeft, 1); // fristen i dag gir én dag igjen å spille
  if (delta > 0) return { ...out, state: 'behind', behindDays: delta };
  return { ...out, state: delta <= -AHEAD_DAYS ? 'ahead' : 'on-track' };
}

export const STATE_LABEL = { done: 'Done', overdue: 'Past deadline', 'no-data': 'No pace yet', open: 'Open-ended', behind: 'Behind', 'on-track': 'On track', ahead: 'Ahead' };
export const STATE_TONE = { done: 'up', overdue: 'down', behind: 'down', 'on-track': 'up', ahead: 'up' };

// Kort tekst for tempo-merket: "Behind 9 days", "On track", "Behind, no recent progress".
export function paceLabel(p) {
  if (p.state === 'behind') return p.behindDays === null ? 'Behind, no recent progress' : `Behind ${p.behindDays} ${p.behindDays === 1 ? 'day' : 'days'}`;
  if (p.state === 'overdue') return `Past deadline by ${p.behindDays} ${p.behindDays === 1 ? 'day' : 'days'}`;
  return STATE_LABEL[p.state];
}

// Delmål med forventet dato (ved dagens tempo). Bare ikke-nådde delmål får dato, og bare når tempoet er over null.
export function milestoneList(goal, value, r, now = Date.now()) {
  return progress(goal, value).milestones.map((m, i, all) => ({
    value: m.value, done: m.done, last: i === all.length - 1,
    eta: !m.done && r > 0 ? addDays(now, Math.ceil((m.value - value) / r)) : null,
  }));
}

// Data til grafen: faktisk linje, prognose (stiplet) fra nå til målet, og fristlinje. Null uten minst to punkter.
export function chartModel(goal, value, pts, p, now = Date.now()) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const projection = p.rate > 0 && value < goal.target ? [{ t: now, v: value }, { t: p.projected, v: goal.target }] : [];
  const deadline = goal.deadline ? parseDay(goal.deadline) : null;
  const ts = [pts[0].t, now, deadline, ...projection.map((q) => q.t)].filter((t) => t !== null);
  const tMin = Math.min(...ts);
  const tMax = Math.max(...ts, tMin + DAY);
  return { points: pts, projection, deadline, tMin, tMax, target: goal.target };
}

// Fullførte mål: aktive mål som har nådd målverdien blir "done" med dato. Gir ny liste, eller samme liste uendret.
export function settle(goals, ctxFor, now = Date.now()) {
  let changed = false;
  const next = (goals || []).map((g) => {
    if (g.status !== 'active') return g;
    if (measure(g, ctxFor(g), now) < g.target) return g;
    changed = true;
    return { ...g, status: 'done', doneAt: now };
  });
  return changed ? next : goals;
}

// Gjenåpne: dropped-mål kan alltid åpnes igjen. Et nådd (done) mål kan bare åpnes igjen hvis verdien nå er under målet
// (ellers ville settle() satt det til done igjen med en gang). Gir nytt mål, eller det samme uendret.
export function canReopen(goal, value) {
  if (goal.status === 'dropped') return true;
  return goal.status === 'done' && value < goal.target;
}
export function reopenGoal(goal, value) {
  if (!canReopen(goal, value)) return goal;
  const { doneAt, ...rest } = goal;
  return { ...rest, status: 'active' };
}

// Sammendrag for toppstripen: antall aktive, i rute, bak og neste frist.
export function summary(goals, ctxFor, now = Date.now()) {
  const active = (goals || []).filter((g) => g.status === 'active');
  let onTrack = 0;
  const behind = [];
  let next = null;
  for (const g of active) {
    const ctx = ctxFor(g);
    const v = measure(g, ctx, now);
    const p = pace(g, v, series(g, ctx, now), now);
    if (['on-track', 'ahead', 'open'].includes(p.state)) onTrack++;
    if (p.state === 'behind' || p.state === 'overdue') behind.push(g);
    if (g.deadline && p.state !== 'overdue' && (!next || g.deadline < next.deadline)) next = g;
  }
  return { active: active.length, done: (goals || []).filter((g) => g.status === 'done').length, onTrack, behind, next };
}

/* ---------- maler ---------- */

// Maler for spillet. Bare maler hvis fremdrift appen kan måle for dette spillet vises:
// spilletid, dager og streak finnes alltid; karakterer krever 'characters'; regioner krever codex;
// spillspesifikke sett kommer fra mod.goals (src/games/<id>-goals.js).
export function templatesFor(game, mod, feats = []) {
  const out = [
    { id: 'hours', category: 'Play time', label: 'Reach X hours', blurb: 'Total play time in this game', source: 'Play time', metric: { kind: 'hours' }, unit: 'h', targets: [50, 100, 250, 500, 1000] },
    { id: 'days', category: 'Play time', label: 'Play N days', blurb: 'Days played from today', source: 'Play time', metric: { kind: 'days' }, unit: 'days', targets: [7, 14, 30, 60, 100] },
    { id: 'streak', category: 'Play time', label: 'Keep a streak', blurb: 'Days in a row from today', source: 'Play time', metric: { kind: 'streak' }, unit: 'days', targets: [3, 7, 14, 30, 60] },
  ];
  if (feats.includes('characters') && mod?.characters?.length) {
    const n = mod.characters.length;
    out.push({ id: 'owned', category: 'Characters', label: 'Grow your roster', blurb: 'Characters you own', source: 'Characters', metric: { kind: 'owned' }, unit: 'characters', targets: [10, 20, 30, 50, n].filter((x, i, a) => x <= n && a.indexOf(x) === i) });
    for (const t of mod.goals?.templates?.(mod.characters) || []) out.push(setTemplate(t, 'Characters'));
    for (const r of mod.codex?.regions || []) {
      if (!(r.characters || []).length) continue;
      out.push(setTemplate({ id: `region-${r.id}`, label: `Collect ${r.name}`, blurb: `Every ${r.name} character`, ids: r.characters }, 'Collection'));
    }
  }
  return out;
}

function setTemplate(t, category) {
  return { id: t.id, category, label: t.label, blurb: t.blurb, source: 'Characters', metric: { kind: 'set', ids: t.ids }, unit: 'characters', targets: [t.ids.length] };
}

export const categoriesOf = (templates) => [...new Set(templates.map((t) => t.category))];

export const DEADLINES = [['3m', '3 months'], ['6m', '6 months'], ['year', 'End of year'], ['none', 'No deadline']];

// Fristforslag som dagnøkkel (YYYY-MM-DD), eller null for ingen frist.
export function deadlineFor(choice, now = Date.now()) {
  const d = new Date(startOfDay(now));
  // Måneder frem, men aldri forbi månedens siste dag (30. nov + 3 md = 28. feb, ikke 2. mars).
  const add = (n) => { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); };
  if (choice === '3m') add(3);
  else if (choice === '6m') add(6);
  else if (choice === 'year') { d.setMonth(11, 31); if (d.getTime() <= startOfDay(now) + 30 * DAY) d.setFullYear(d.getFullYear() + 1); }
  else return null;
  return dayKey(d.getTime());
}

// Delmål som fyller ut malen: 25/50/75 % av veien fra nåverdien til målet, som hele tall mellom nåverdi og mål.
export function autoMilestones(current, target) {
  if (target < 4) return [];
  const out = [];
  for (const f of [0.25, 0.5, 0.75]) {
    const m = Math.round(target * f);
    if (m > current && m < target && !out.includes(m)) out.push(m);
  }
  return out;
}

// Standardmål: det første forslaget over nåverdien (eller det siste hvis alt er passert).
export function defaultTarget(tpl, current) {
  return tpl.targets.find((t) => t > current) ?? tpl.targets[tpl.targets.length - 1];
}

// Lager et ferdig utfylt mål fra en mal. title er valgfri. Gir null hvis resultatet ikke er gyldig.
export function fromTemplate(tpl, { id, game, target, deadline = null, title, ctx = {}, now = Date.now() }) {
  const goal = { id, template: tpl.id, title: '', metric: tpl.metric, target, created: now, deadline, baseline: 0, status: 'active', milestones: [] };
  goal.baseline = measure(goal, ctx, now);
  goal.milestones = autoMilestones(goal.baseline, target);
  goal.title = (title || defaultTitle(tpl, target, game)).trim();
  return cleanGoal(goal);
}

export function defaultTitle(tpl, target, game) {
  const name = game?.name || 'this game';
  switch (tpl.metric.kind) {
    case 'hours': return `Play ${target}h in ${name}`;
    case 'days': return `Play ${target} days in ${name}`;
    case 'streak': return `${target}-day streak in ${name}`;
    case 'owned': return `Own ${target} characters`;
    default: return tpl.label;
  }
}

// Ny id som ikke finnes fra før.
export function newId(goals, now = Date.now()) {
  const taken = new Set((goals || []).map((g) => g.id));
  let n = now.toString(36);
  let id = `g-${n}`;
  for (let i = 1; taken.has(id); i++) id = `g-${n}-${i}`;
  return id;
}
