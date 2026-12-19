// Ren logikk for Home journal (idé 72). Testes i test/home-journal.test.mjs.
// Validering og lagring er delt med main-prosessen (electron/homejournal.cjs). Funksjonene endrer aldri input.
import shared from '../electron/homejournal.cjs';
import { timeByTag, entryFor } from './journal.js';
import { dayKey, parseDay } from './time.js';

export const {
  MAX_PROJECTS, MAX_STEPS, MAX_NEED, MAX_SHOTS, MAX_NAME, MAX_STEP, MAX_ITEM, MAX_COUNT, SHOT_EXT,
  validShotPath, cleanShot, cleanProject, cleanProjects, applyHomeJournal, finishedOf,
} = shared;

export const TAG = 'Decorating';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-12-18" -> "18 Dec 2026". Tom streng ved ugyldig dag.
export function dayText(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// Hvor langt et prosjekt er: { done, total, pct, state: 'empty' | 'not-started' | 'active' | 'finished' }.
export function projectState(p) {
  const steps = Array.isArray(p?.steps) ? p.steps : [];
  const total = steps.length;
  const done = steps.filter((s) => s && s.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const state = !total ? 'empty' : !done ? 'not-started' : done < total ? 'active' : 'finished';
  return { done, total, pct, state };
}

// Teksten på en rad i Projects: "Not started", "{done} of {total} steps" eller "Finished {date}".
export function stateText(p) {
  const s = projectState(p);
  if (s.state === 'finished') return `Finished ${dayText(p.finished || finishedOf(p.steps))}`;
  if (s.state === 'active') return `${s.done} of ${s.total} steps`;
  return 'Not started';
}

const withSteps = (p, steps) => ({ ...p, steps, finished: finishedOf(steps) });

// Kryss av (setter dagens dato) eller fra (fjerner datoen). Ukjent steg gir prosjektet uendret.
export function toggleStep(p, stepId, today) {
  if (!p || !p.steps.some((s) => s.id === stepId)) return p;
  return withSteps(p, p.steps.map((s) => (s.id === stepId ? { ...s, done: s.done ? null : today } : s)));
}

export function addStep(p, label, id) {
  const text = typeof label === 'string' ? label.replace(/\s+/g, ' ').trim() : '';
  if (!p || !text || text.length > MAX_STEP || p.steps.length >= MAX_STEPS) return p;
  if (typeof id !== 'string' || !id || id.length > 40 || p.steps.some((s) => s.id === id)) return p;
  return withSteps(p, [...p.steps, { id, label: text, done: null }]);
}

export function removeStep(p, stepId) {
  if (!p || !p.steps.some((s) => s.id === stepId)) return p;
  return withSteps(p, p.steps.filter((s) => s.id !== stepId));
}

// Antall må være et helt tall fra 1 til 999. Navnet er fritekst (Atlas kjenner ikke spillets ting).
export function addNeed(p, name, count) {
  const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  const n = typeof count === 'string' && count.trim() ? Number(count) : count;
  if (!p || !text || text.length > MAX_ITEM || !Number.isInteger(n) || n < 1 || n > MAX_COUNT || p.need.length >= MAX_NEED) return p;
  return { ...p, need: [...p.need, { name: text, count: n }] };
}

export function removeNeed(p, index) {
  if (!p || !Number.isInteger(index) || index < 0 || index >= p.need.length) return p;
  return { ...p, need: p.need.filter((_, i) => i !== index) };
}

// Samme sti to ganger legges ikke til. Filen slettes aldri, bare stien fjernes fra prosjektet.
export function addShot(p, shot) {
  const clean = cleanShot(shot);
  if (!p || p.shots.length >= MAX_SHOTS || !clean || p.shots.some((s) => s.path === clean.path)) return p;
  return { ...p, shots: [...p.shots, clean] };
}

export function removeShot(p, index) {
  if (!p || !Number.isInteger(index) || index < 0 || index >= p.shots.length) return p;
  return { ...p, shots: p.shots.filter((_, i) => i !== index) };
}

// Eldste bilde er "Before", nyeste er "Now", resten ligger imellom. Hvert bilde har `index` i prosjektets shots
// (til removeShot). Like datoer: det som ble lagt til først er eldst.
export function beforeNow(shots) {
  const all = (Array.isArray(shots) ? shots : []).map((s, index) => ({ ...s, index }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.index - b.index));
  if (!all.length) return { before: null, now: null, rest: [] };
  if (all.length === 1) return { before: all[0], now: null, rest: [] };
  return { before: all[0], now: all.at(-1), rest: all.slice(1, -1) };
}

// Ferdige prosjekter sist (rekkefølgen ellers uendret).
export function sortProjects(list) {
  const l = Array.isArray(list) ? list : [];
  return [...l.filter((p) => !p.finished), ...l.filter((p) => p.finished)];
}

// Det første uferdige prosjektet, ellers det første, ellers null.
export function defaultProject(list) {
  const l = Array.isArray(list) ? list : [];
  return l.find((p) => !p.finished) || l[0] || null;
}

// Nytt prosjekt, eller null ved tomt eller for langt navn eller når grensen er nådd. Id-en er "p-<tid>" og unik i listen.
export function newProject(list, name, today, now) {
  const l = Array.isArray(list) ? list : [];
  const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  if (!text || text.length > MAX_NAME || l.length >= MAX_PROJECTS) return null;
  let n = Number.isFinite(now) ? Math.floor(now) : 0;
  while (l.some((p) => p.id === `p-${n}`)) n += 1;
  return { id: `p-${n}`, name: text, started: today, finished: null, steps: [], need: [], shots: [] };
}

// Id til et nytt steg: unik i prosjektet.
export function stepId(p, now) {
  let n = Math.floor(now);
  while ((p?.steps || []).some((s) => s.id === `s-${n}`)) n += 1;
  return `s-${n}`;
}

const afterDay = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d + 1).getTime(); };
const real = (sessions) => (Array.isArray(sessions) ? sessions : []).filter((s) => s && !s.demo && s.end > s.start);

// Tid merket "Decorating" i spillet og all spilletid: { ms, total }. ms er null når ingenting er merket (aldri 0).
// `sessions` er ett spills økter. Umerket tid og demo-økter telles aldri som Decorating.
export function homeTime(sessions, journal, tag = TAG) {
  const rows = timeByTag(real(sessions), journal);
  const total = rows.reduce((a, r) => a + r.ms, 0);
  const ms = rows.find((r) => r.tag === tag)?.ms || 0;
  return { ms: ms > 0 ? ms : null, total };
}

// Antall økter merket "Decorating" fra startdagen til ferdigdagen (eller til nå). Hele dagene teller.
export function projectSessions(sessions, journal, p, now, tag = TAG) {
  if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.started || '')) return 0;
  const from = parseDay(p.started);
  const to = p.finished ? afterDay(p.finished) : now;
  return real(sessions).filter((s) => s.start >= from && s.start < to && (entryFor(journal, s)?.tags || []).includes(tag)).length;
}

export { dayKey };
