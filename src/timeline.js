import { shortGame } from './labels.js';
// Ren logikk for Timeline-siden: hele året som ett spor per spill (spilletid per uke) pluss milepæler.
// Alt regnes i lokal tid. Testes i test/timeline.test.mjs.
import { realSessions } from './achievements.js';
import { daily, dayKey, parseDay, startOfDay } from './time.js';

// Hele kalenderdager fra a til b (lokal tid; sommertid påvirker ikke).
const dayDiff = (a, b) => {
  const u = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((u(b) - u(a)) / 86_400_000);
};
const validYear = (y) => Number.isInteger(y) && y >= 1970 && y <= 9999;

// Ukene i et år. Uke 0 er mandagen på eller før 1. januar (kan starte året før); siste uke inneholder 31. desember.
// Gir [{ from, to }] (lokal midnatt, to er eksklusiv). Et år kan dermed få 53 eller 54 uker.
export function yearWeeks(year) {
  if (!validYear(year)) return [];
  const jan1 = new Date(year, 0, 1);
  const lead = (jan1.getDay() + 6) % 7; // dager siden mandag
  const next = new Date(year + 1, 0, 1).getTime();
  const out = [];
  for (let i = 0; ; i++) {
    const from = new Date(year, 0, 1 - lead + 7 * i).getTime();
    if (from >= next) break;
    out.push({ from, to: new Date(year, 0, 1 - lead + 7 * (i + 1)).getTime() });
  }
  return out;
}

// Spilletid per uke og spill: { year, weeks, tracks: [{ game, weeks: [ms], total, max }] }.
// Økter klippes til året og deles ved ukeskifte (mandag 00:00). Demo-økter telles bare uten ekte data.
export function weeklyTracks(sessions, year) {
  const weeks = yearWeeks(year);
  if (!weeks.length) return { year, weeks, tracks: [] };
  const y0 = new Date(year, 0, 1).getTime();
  const y1 = new Date(year + 1, 0, 1).getTime();
  const lead = (new Date(year, 0, 1).getDay() + 6) % 7;
  const by = new Map();
  for (const s of realSessions(sessions)) {
    let t = Math.max(s.start, y0);
    const end = Math.min(s.end, y1);
    while (t < end) {
      const i = Math.floor((dayDiff(y0, t) + lead) / 7);
      const stop = Math.min(end, weeks[i].to);
      if (!by.has(s.game)) by.set(s.game, weeks.map(() => 0));
      by.get(s.game)[i] += stop - t;
      t = stop;
    }
  }
  const tracks = [...by.entries()].map(([game, w]) => {
    const total = w.reduce((a, b) => a + b, 0);
    return { game, weeks: w, total, max: Math.max(...w) };
  }).filter((t) => t.total > 0).sort((a, b) => b.total - a.total || String(a.game).localeCompare(String(b.game)));
  return { year, weeks, tracks };
}

// Milepæler i året, sortert på tid. state = { games, notes, achievements, collection }:
// achievements = evaluate() fra src/achievements.js, collection = collectionItems() fra src/collection.js,
// games = [{ id, name, short, patches: { known } }], notes = { 'YYYY-MM-DD': tekst }.
// Figurer uten kjent dato er utelatt; med bare måned brukes månedens første dag (est: true).
export function milestones(state = {}, year) {
  if (!validYear(year)) return [];
  const y0 = new Date(year, 0, 1).getTime();
  const y1 = new Date(year + 1, 0, 1).getTime();
  const out = [];
  const add = (kind, at, label, extra = {}) => {
    if (Number.isFinite(at) && at >= y0 && at < y1) out.push({ kind, at, label, ...extra });
  };
  for (const a of state.achievements || []) if (a?.done) add('achievement', a.at, a.title, { id: a.id });
  for (const c of state.collection || []) {
    const at = Number.isFinite(c?.at) ? c.at : (/^\d{4}-\d{2}$/.test(c?.month || '') ? parseDay(`${c.month}-01`) : null);
    add('character', at, c?.name, { game: c?.gameId, est: !Number.isFinite(c?.at) });
  }
  for (const g of state.games || []) {
    for (const [version, date] of g?.patches?.known || []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date || '')) add('version', parseDay(date), `${shortGame(g)} ${version}`, { game: g.id });
    }
  }
  for (const [day, text] of Object.entries(state.notes || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof text === 'string' && text.trim()) add('note', parseDay(day), text.trim());
  }
  const order = { version: 0, character: 1, achievement: 2, note: 3 };
  return out.sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind] || String(a.label).localeCompare(String(b.label)));
}

// "For en måned siden": dagen 30 dager før `now` (lokal kalenderdag) med spilletid per spill, notat og milepæler den dagen.
// state = { sessions, notes, ...som milepæler }. Gir { day, at, played: [{ game, ms }], total, note, milestones }.
export function monthAgo(state = {}, now = Date.now()) {
  if (!Number.isFinite(now)) return null;
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() - 30);
  const at = d.getTime();
  const day = dayKey(at);
  const entry = daily(realSessions(state.sessions)).get(at);
  const played = Object.entries(entry?.by || {}).map(([game, ms]) => ({ game, ms })).sort((a, b) => b.ms - a.ms);
  const raw = state.notes?.[day];
  const note = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  const marks = milestones(state, d.getFullYear()).filter((m) => dayKey(m.at) === day && m.kind !== 'note');
  return { day, at, played, total: entry?.ms || 0, note, milestones: marks };
}

// Fargenivå 0-4 for en uke relativt til sporets travleste uke (0 = ingenting spilt).
export function heatLevel(ms, max) {
  if (!(ms > 0) || !(max > 0)) return 0;
  return Math.min(4, Math.max(1, Math.ceil((ms / max) * 4)));
}

// "One month ago" hører til i år: på eldre år ville den vist noe fra et annet år enn siden.
export const showMonthAgo = (year, now = Date.now()) => year === new Date(now).getFullYear();
