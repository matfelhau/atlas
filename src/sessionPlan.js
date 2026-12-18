// Ren logikk for Session plan (idé 113) og Routine time (idé 125). Testes i test/session-plan.test.mjs.
// Validering og lagring er delt med main-prosessen (electron/sessionplan.cjs). Alle tider er faste klokkeslett, ingen timere.
// "value" er ett spills lagrede plan: { template?, plans } (eller undefined). Funksjonene endrer aldri input.
import shared from '../electron/sessionplan.cjs';
import { items as checklistItems, isDone } from './checklist.js';

export const { MAX_ITEMS, MAX_PLANS, MAX_LABEL, MAX_MINUTES, planDay, dayRange, cleanItem, cleanItems, cleanSessionPlan, applySessionPlan, stampCheck } = shared;

const MIN = 60e3;
const DAY = 86400e3;
const ROUTINE_GAP = 10 * MIN; // en avkrysning får komme høyst 10 min etter at økten sluttet
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const plans = (value) => (value && Array.isArray(value.plans) ? value.plans : []);
const template = (value) => (value && Array.isArray(value.template) ? value.template : []);
const real = (sessions, game) => (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.game === game?.id && !s.demo && Number.isFinite(s.start) && Number.isFinite(s.end));
const overlap = (s, from, to) => Math.max(0, Math.min(s.end, to) - Math.max(s.start, from));

// Sjekklisteoppgaven et punkt er koblet til, eller null (vanlig punkt, eller oppgaven finnes ikke lenger i spillfilen).
const linked = (game, item) => (item && item.check ? checklistItems(game).find((c) => c.id === item.check) || null : null);

// Dato fra "YYYY-MM-DD" (UTC, så tidssonen ikke spiller inn).
const utc = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const keyOf = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (day, n) => keyOf(utc(day) + n * DAY);
export const weekdayOf = (day) => new Date(utc(day)).getUTCDay();
export const dayTitle = (day) => { const d = new Date(utc(day)); return `${SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
export const weekdayName = (n) => (Number.isInteger(n) && n >= 0 && n <= 6 ? WEEKDAYS[n] : null);

export const todayPlan = (game, value, now) => {
  const day = planDay(game, now);
  return day ? plans(value).find((p) => p.day === day) || null : null;
};

// Neste plan: siste mal, ellers sjekklistens daglige oppgaver, ellers tom. carried = id-er som ikke ble gjort sist.
// skipped = koblede ukentlige punkter som allerede er gjort denne uka (de tas ikke med når planen starter).
export function suggest(game, value, checks, now) {
  const tpl = template(value);
  const dailies = checklistItems(game).filter((i) => i.kind === 'daily').map((i) => ({ id: i.id, label: i.label, check: i.id }));
  const list = tpl.length ? tpl : dailies;
  const source = tpl.length ? 'template' : dailies.length ? 'checklist' : 'empty';
  const today = planDay(game, now);
  const prev = plans(value).filter((p) => today && p.day < today).at(-1);
  const carried = prev ? prev.items.filter((i) => !itemDone(game, prev, i, checks, now)).map((i) => i.id).filter((id) => list.some((x) => x.id === id)) : [];
  const skipped = list.filter((i) => skip(game, i, checks, now)).map((i) => i.id);
  return { items: list.map((i) => ({ ...i })), source, carried, skipped };
}

// Ukentlige koblede punkter som allerede er gjort for perioden hører ikke hjemme i dagens plan.
function skip(game, item, checks, now) {
  const c = linked(game, item);
  return !!c && c.kind === 'weekly' && isDone(c, checks, now);
}

// Starter dagens plan: kopierer punktene, lagrer dem som mal og hopper over ukentlige punkter som allerede er gjort.
// Én plan per dag: er den startet, beholdes den (og startedAt).
export function start(game, value, list, checks, now) {
  const day = planDay(game, now);
  const items = cleanItems(list);
  if (!day || !items.length) return value;
  if (todayPlan(game, value, now)) return value;
  const mine = items.filter((i) => !skip(game, i, checks, now));
  const next = { template: items, plans: plans(value).map((p) => p) };
  if (mine.length) next.plans = [...next.plans, { day, startedAt: now, items: mine, done: {} }].slice(-MAX_PLANS);
  return next;
}

// Er punktet gjort? Koblet punkt: sjekklisten (så en avkrysning på Home teller), og i en eldre plan også tidspunktet i plan.done.
export function itemDone(game, plan, item, checks, now) {
  if (!plan || !item) return false;
  const stamped = Number.isFinite(plan.done?.[item.id]);
  const c = linked(game, item);
  if (!c) return stamped;
  const range = dayRange(game, plan.day);
  const current = !range || (now >= range[0] && now < range[1]);
  return current ? isDone(c, checks, now) : stamped || isDone(c, checks, range[0]);
}

// Kryss av eller fra et vanlig punkt i dagens plan. Koblede punkter går via setCheck, ukjent id gir uendret verdi.
export function toggle(game, value, itemId, now) {
  const plan = todayPlan(game, value, now);
  const item = plan && plan.items.find((i) => i.id === itemId);
  if (!item || linked(game, item)) return value;
  const done = { ...plan.done };
  if (Number.isFinite(done[itemId])) delete done[itemId];
  else done[itemId] = Math.max(now, plan.startedAt);
  return { ...value, plans: plans(value).map((p) => (p === plan ? { ...p, done } : p)) };
}

// Lagrer malen. Er dagens plan startet, får den de nye punktene og beholder avkrysningene til punkter som står igjen.
export function saveTemplate(game, value, list, now) {
  const items = cleanItems(list);
  const next = { ...(value || {}), plans: plans(value) };
  if (items.length) next.template = items;
  else delete next.template;
  const plan = todayPlan(game, value, now);
  if (plan && items.length) {
    const done = {};
    for (const i of items) if (Number.isFinite(plan.done?.[i.id])) done[i.id] = plan.done[i.id];
    next.plans = next.plans.map((p) => (p === plan ? { ...p, items, done } : p));
  }
  return next;
}

// { done, total, minutes (sum av punkter med minutter, eller null), noTime (punkter uten minutter) }
export function progress(game, plan, checks, now) {
  const list = plan?.items || [];
  const timed = list.filter((i) => Number.isInteger(i.minutes));
  return {
    done: list.filter((i) => itemDone(game, plan, i, checks, now)).length,
    total: list.length,
    minutes: timed.length ? timed.reduce((n, i) => n + i.minutes, 0) : null,
    noTime: list.length - timed.length,
  };
}

// Spilletid (ms) i planvinduet: fra startedAt til slutten av spilldagen. Bare ekte økter i dette spillet.
export function playedMs(game, plan, sessions) {
  const range = plan && dayRange(game, plan.day);
  if (!range) return 0;
  return real(sessions, game).reduce((n, s) => n + overlap(s, plan.startedAt, range[1]), 0);
}

// Forrige plan (nyeste før i dag): hva som ble gjort mot tiden du spilte. null uten en tidligere plan.
export function lastTime(game, value, sessions, checks, now) {
  const today = planDay(game, now);
  const plan = plans(value).filter((p) => today && p.day < today).at(-1);
  if (!plan) return null;
  const p = progress(game, plan, checks, now);
  const played = playedMs(game, plan, sessions);
  const mins = Math.round(played / MIN);
  return {
    day: plan.day, done: p.done, total: p.total, playedMs: played, minutes: p.minutes,
    overMin: p.minutes !== null && played > 0 ? mins - p.minutes : null,
    notDone: plan.items.filter((i) => !itemDone(game, plan, i, checks, now)).map((i) => i.label),
  };
}

// Rutinetid (ms) for en plan: fra starten av økten til siste daglige er krysset av. Et anslag; null når det ikke kan vites.
export function routineMs(game, plan, sessions) {
  if (!plan) return null;
  const dailies = plan.items.filter((i) => linked(game, i)?.kind === 'daily');
  if (!dailies.length) return null;
  const times = dailies.map((i) => plan.done?.[i.id]);
  if (!times.every((t) => Number.isFinite(t))) return null;
  const end = Math.max(...times);
  const list = real(sessions, game);
  const inside = list.filter((s) => s.start <= end && end <= s.end).sort((a, b) => b.start - a.start)[0];
  const after = list.filter((s) => s.end <= end && end - s.end <= ROUTINE_GAP).sort((a, b) => b.end - a.end)[0];
  const s = inside || after;
  return s ? end - s.start : null;
}

// De siste n dagene, eldste først: [{ day, tick, title, ms (null = ukjent), now }].
export function routineSeries(game, value, sessions, now, n = 14) {
  const today = planDay(game, now);
  if (!today) return [];
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const plan = plans(value).find((p) => p.day === day);
    out.push({ day, tick: String(Number(day.slice(8))), title: dayTitle(day), ms: plan ? routineMs(game, plan, sessions) : null, now: i === 0 });
  }
  return out;
}

const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;

// Nøkkeltall: { avg (siste 30 dager), prev (30 dager før), diffMin (positivt = tregere), slowest (0-6, søndag = 0) }.
// Hvert tall er null når det er ukjent: gjennomsnitt trenger 3 kjente dager, tregeste ukedag en ukedag med 2 kjente dager.
export function routineStats(game, value, sessions, now) {
  const today = planDay(game, now);
  const none = { avg: null, prev: null, diffMin: null, slowest: null };
  if (!today) return none;
  const known = plans(value).map((p) => ({ day: p.day, ms: routineMs(game, p, sessions) })).filter((p) => p.ms !== null);
  const within = (from, to) => known.filter((p) => p.day >= addDays(today, from) && p.day <= addDays(today, to));
  const cur = within(-29, 0);
  const old = within(-59, -30);
  const avg = cur.length >= 3 ? mean(cur.map((p) => p.ms)) : null;
  const prev = old.length >= 3 ? mean(old.map((p) => p.ms)) : null;
  if (avg === null) return { ...none, prev };
  let slowest = null, top = -1;
  for (let w = 0; w < 7; w++) {
    const list = cur.filter((p) => weekdayOf(p.day) === w);
    if (list.length >= 2 && mean(list.map((p) => p.ms)) > top) { top = mean(list.map((p) => p.ms)); slowest = w; }
  }
  return { avg, prev, diffMin: prev === null ? null : Math.round((avg - prev) / MIN), slowest };
}

// Teksten under "Last time": "Played 52 min. 7 min over plan." osv.
export function playedText(lt) {
  if (!lt || !lt.playedMs) return 'No play time recorded.';
  const m = Math.round(lt.playedMs / MIN);
  const head = `Played ${m} min.`;
  if (lt.overMin === null) return head;
  return lt.overMin > 0 ? `${head} ${lt.overMin} min over plan.` : lt.overMin < 0 ? `${head} ${-lt.overMin} min under plan.` : `${head} Right on plan.`;
}

// "About 45 min" eller "About 45 min, 1 without a time"; tom tekst når ingen punkter har minutter.
export function totalText(p) {
  if (!p || p.minutes === null) return '';
  return p.noTime ? `About ${p.minutes} min, ${p.noTime} without a time` : `About ${p.minutes} min`;
}

export const compareText = (diffMin) => (diffMin === null || diffMin === undefined ? 'Unknown' : diffMin < 0 ? `${-diffMin} min faster` : diffMin > 0 ? `${diffMin} min slower` : 'No change');
export const avgText = (ms) => (ms === null || ms === undefined ? 'Unknown' : `${Math.round(ms / MIN)} min`);

// Heltall 1 til 600 fra et tekstfelt (større tall settes til 600), ellers undefined.
export function parseMinutes(text) {
  const n = Math.floor(Number(String(text ?? '').trim()));
  return Number.isFinite(n) && n >= 1 ? Math.min(MAX_MINUTES, n) : undefined;
}

// Ny id fra en tekst ("Clear the map" gir "clear-the-map"), unik i listen.
export function newId(list, label) {
  const base = String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'item';
  const taken = new Set(list.map((i) => i.id));
  let id = base, n = 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  return id;
}
