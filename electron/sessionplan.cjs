// Delt validering og lagring for Session plan (idé 113 med 125): brukes av main.cjs (set-session-plan, set-check)
// og av renderen (src/sessionPlan.js). Lagret form (store-nøkkel "sessionPlan"):
//   { [spill]: { template?: [item], plans: [{ day, startedAt, items: [item], done: { [itemId]: ms } }] } }
// item = { id, label, minutes?, check? }. Ingen timere og ingen anslag: minutter skriver spilleren selv.
// Testes i test/session-plan-store.test.cjs.
const Checklist = require('./checklist.cjs');
const { validDay } = require('./goals.cjs');

const MAX_ITEMS = 12;
const MAX_PLANS = 120;
const MAX_LABEL = 60;
const MAX_MINUTES = 600;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DAY = 86400e3;
const HOUR = 3600e3;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const gameOf = (games, id) => (Array.isArray(games) ? games.find((g) => g && g.id === id) || null : null);
const pad = (n) => String(n).padStart(2, '0');

// Planens dag: spilldagen (nullstilling) når spillet har sjekkliste, ellers lokal kalenderdag. null ved ugyldig tid.
function planDay(game, now) {
  if (!finite(now) || Math.abs(now) > 8.64e15 / 2) return null;
  const reset = game && game.checklist && game.checklist.reset;
  if (Checklist.validReset(reset)) return Checklist.gameDay(now, reset);
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// [fra, til) i ms for en plandag ("YYYY-MM-DD"). null ved ugyldig dag.
function dayRange(game, day) {
  if (!validDay(day)) return null;
  const reset = game && game.checklist && game.checklist.reset;
  const [y, m, d] = day.split('-').map(Number);
  if (Checklist.validReset(reset)) {
    const from = Date.UTC(y, m - 1, d) + reset.hour * HOUR - reset.utcOffset * HOUR;
    return [from, from + DAY];
  }
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}

// Ett rensket punkt, eller null. Et koblet punkt (check) bruker sjekklisteid-en som sin egen id.
function cleanItem(i) {
  if (!plain(i) || typeof i.id !== 'string' || !ID.test(i.id) || typeof i.label !== 'string') return null;
  const label = i.label.trim();
  if (!label || label.length > MAX_LABEL) return null;
  const out = { id: i.id, label };
  if (i.minutes !== undefined && i.minutes !== null) {
    if (!Number.isInteger(i.minutes) || i.minutes < 1 || i.minutes > MAX_MINUTES) return null;
    out.minutes = i.minutes;
  }
  if (i.check !== undefined && i.check !== null) {
    if (typeof i.check !== 'string' || i.check !== i.id || !ID.test(i.check)) return null;
    out.check = i.check;
  }
  return out;
}

// En liste punkter: ugyldige og doble id-er droppes, høyst 12. Gir alltid en liste.
function cleanItems(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const i = cleanItem(raw);
    if (!i || seen.has(i.id)) continue;
    seen.add(i.id);
    out.push(i);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

function cleanPlan(p) {
  if (!plain(p) || !validDay(p.day) || !finite(p.startedAt) || p.startedAt < 0) return null;
  const items = cleanItems(p.items);
  if (!items.length) return null;
  const done = {};
  if (plain(p.done)) for (const i of items) if (Object.hasOwn(p.done, i.id) && finite(p.done[i.id]) && p.done[i.id] >= p.startedAt) done[i.id] = p.done[i.id];
  return { day: p.day, startedAt: p.startedAt, items, done };
}

// Renser ett spills lagrede plan: ugyldige punkter og planer droppes, dager er unike, sortert, de 120 nyeste beholdes.
// Gir null når ingenting er igjen. Endrer ikke input.
function cleanSessionPlan(value) {
  if (!plain(value)) return null;
  const template = cleanItems(value.template);
  const days = new Set();
  const plans = [];
  for (const raw of Array.isArray(value.plans) ? value.plans : []) {
    const p = cleanPlan(raw);
    if (!p || days.has(p.day)) continue;
    days.add(p.day);
    plans.push(p);
  }
  plans.sort((a, b) => (a.day < b.day ? -1 : 1));
  const out = {};
  if (template.length) out.template = template;
  out.plans = plans.slice(-MAX_PLANS);
  return template.length || out.plans.length ? out : null;
}

// Et punkt som peker på en sjekklisteoppgave spillfilen ikke har lenger, blir et vanlig punkt (beholder teksten).
function relink(game, value) {
  const ids = new Set(Checklist.items(game).map((i) => i.id));
  const fix = (i) => {
    if (!i.check || ids.has(i.check)) return i;
    const { check, ...rest } = i;
    return rest;
  };
  const out = { ...value, plans: value.plans.map((p) => ({ ...p, items: p.items.map(fix) })) };
  if (value.template) out.template = value.template.map(fix);
  return out;
}

// Nytt lagringsobjekt etter at ett spills plan er satt. null (ingenting lagres) ved ukjent spill eller en verdi som ikke er et objekt.
// En tom verdi (null) fjerner spillet.
function applySessionPlan(all, games, gameId, value) {
  const game = typeof gameId === 'string' ? gameOf(games, gameId) : null;
  if (!game) return null;
  if (value !== null && value !== undefined && !plain(value)) return null;
  const clean = value === null || value === undefined ? null : cleanSessionPlan(value);
  const next = { ...(plain(all) ? all : {}) };
  if (clean) next[gameId] = relink(game, clean);
  else delete next[gameId];
  return next;
}

// Stempler tidspunktet når en sjekklisteoppgave krysses av eller fra, men bare når dagens plan for spillet har et punkt koblet til den.
// Ellers gis inndata tilbake uendret (samme objekt).
function stampCheck(all, games, gameId, itemId, checked, now) {
  const game = gameOf(games, gameId);
  const day = game ? planDay(game, now) : null;
  const entry = plain(all) ? all[gameId] : null;
  if (!day || !plain(entry) || !Array.isArray(entry.plans) || typeof itemId !== 'string' || typeof checked !== 'boolean') return all;
  const at = entry.plans.findIndex((p) => plain(p) && p.day === day && Array.isArray(p.items) && p.items.some((i) => plain(i) && i.check === itemId));
  if (at < 0) return all;
  const plan = entry.plans[at];
  const item = plan.items.find((i) => i.check === itemId);
  const done = { ...(plain(plan.done) ? plan.done : {}) };
  if (checked) {
    if (finite(done[item.id])) return all;
    done[item.id] = Math.max(now, plan.startedAt);
  } else if (Object.hasOwn(done, item.id)) delete done[item.id];
  else return all;
  const plans = entry.plans.slice();
  plans[at] = { ...plan, done };
  return { ...all, [gameId]: { ...entry, plans } };
}

module.exports = { MAX_ITEMS, MAX_PLANS, MAX_LABEL, MAX_MINUTES, planDay, dayRange, cleanItem, cleanItems, cleanSessionPlan, applySessionPlan, stampCheck };
