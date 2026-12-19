// Season board (spec 69): pure helpers for the page. Validation lives in electron/seasonboard.cjs (shared with main).
// Days are 'YYYY-MM-DD' strings; "today" is dayKey(now) from the caller. Every function that changes a value returns a new one, or null when it is not valid.
import board from '../electron/seasonboard.cjs';
import { parseDay, dayKey } from './time.js';

export const { MAX_SEASONS, MAX_TODOS, MAX_NAME, MAX_TEXT, cleanBoard, applyBoard, applyOp, applyBoardOp, stripDemo } = board;

const DAY = 86_400_000;
const EMPTY = { seasons: [], todos: [] };
const safe = (value) => cleanBoard(value) || EMPTY;
// Whole calendar days between two day keys (rounded, so a daylight saving change does not move the count).
const between = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);
const byStart = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0);

let counter = 0;
export const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export const statusOf = (season, today) => (season.end < today ? 'past' : season.start > today ? 'next' : 'now');

export function dayOf(season, today) {
  return { n: between(season.start, today) + 1, len: between(season.start, season.end) + 1 };
}

const todoState = (t, status) => (t.doneDay ? 'done' : t.missable ? (status === 'past' ? 'missed' : 'missable') : 'open');

export function seasonList(value, today) {
  const v = safe(value);
  return [...v.seasons].sort(byStart).map((s) => {
    const mine = v.todos.filter((t) => t.season === s.id);
    return { ...s, status: statusOf(s, today), len: dayOf(s, today).len, done: mine.filter((t) => t.doneDay).length, total: mine.length };
  });
}

// The now season, else the first next season, else the last past season.
export function defaultSeason(value, today) {
  const list = seasonList(value, today);
  return (list.find((s) => s.status === 'now') || list.find((s) => s.status === 'next') || list[list.length - 1] || {}).id || null;
}

const ORDER = { missable: 0, open: 1, missed: 2, done: 3 };

export function todoRows(value, seasonId, today) {
  const v = safe(value);
  const season = v.seasons.find((s) => s.id === seasonId);
  if (!season) return [];
  const status = statusOf(season, today);
  return v.todos.filter((t) => t.season === seasonId)
    .map((t, i) => ({ id: t.id, text: t.text, missable: t.missable, doneDay: t.doneDay, state: todoState(t, status), i }))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'done' ? (a.doneDay < b.doneDay ? 1 : a.doneDay > b.doneDay ? -1 : 0) : 0) || a.i - b.i)
    .map(({ i, ...row }) => row);
}

// now and next ignore the selection. done, total, missable, missed and end are for the selected season.
export function kpis(value, seasonId, today) {
  const list = seasonList(value, today);
  const now = list.find((s) => s.status === 'now');
  const next = list.find((s) => s.status === 'next');
  const rows = todoRows(value, seasonId, today);
  const sel = list.find((s) => s.id === seasonId);
  return {
    now: now ? { name: now.name, n: dayOf(now, today).n, len: now.len } : null,
    next: next ? { name: next.name, start: next.start } : null,
    done: rows.filter((r) => r.state === 'done').length,
    total: rows.length,
    missable: rows.filter((r) => r.state === 'missable').length,
    missed: rows.filter((r) => r.state === 'missed').length,
    end: sel ? sel.end : null,
  };
}

// The error line for a season form, or null. ignoreId is the season being edited.
export function seasonError(value, { name, start, end }, ignoreId = null) {
  if (!String(name ?? '').trim()) return 'Give the season a name.';
  if (!start || !end) return 'Pick the first and last day.';
  if (end < start) return 'The last day is before the first day.';
  const clash = safe(value).seasons.find((s) => s.id !== ignoreId && s.start <= end && start <= s.end);
  return clash ? `These dates overlap ${clash.name}.` : null;
}

export function addSeason(value, { name, start, end }) {
  const v = safe(value);
  return cleanBoard({ ...v, seasons: [...v.seasons, { id: newId(), name, start, end }] });
}

export function editSeason(value, id, patch) {
  const v = safe(value);
  if (!v.seasons.some((s) => s.id === id)) return null;
  const { name, start, end } = patch || {};
  const change = Object.fromEntries(Object.entries({ name, start, end }).filter(([, x]) => x !== undefined));
  return cleanBoard({ ...v, seasons: v.seasons.map((s) => (s.id === id ? { ...s, ...change } : s)) });
}

export function removeSeason(value, id) {
  const v = safe(value);
  if (!v.seasons.some((s) => s.id === id)) return null;
  return cleanBoard({ seasons: v.seasons.filter((s) => s.id !== id), todos: v.todos.filter((t) => t.season !== id) });
}

export function addTodo(value, seasonId, { text, missable }) {
  const v = safe(value);
  return cleanBoard({ ...v, todos: [...v.todos, { id: newId(), season: seasonId, text, missable: missable === true, doneDay: null }] });
}

export function toggleTodo(value, id, today) {
  const v = safe(value);
  if (!v.todos.some((t) => t.id === id)) return null;
  return cleanBoard({ ...v, todos: v.todos.map((t) => (t.id === id ? { ...t, doneDay: t.doneDay ? null : today } : t)) });
}

// Ticks with the day of the click itself (not the day the page was opened), so a page left open past midnight stamps the right day.
export function toggleTodoAt(value, id, now) {
  return toggleTodo(value, id, dayKey(now));
}

export function removeTodo(value, id) {
  const v = safe(value);
  if (!v.todos.some((t) => t.id === id)) return null;
  return cleanBoard({ ...v, todos: v.todos.filter((t) => t.id !== id) });
}

// The Remove confirmation belongs to the season it was opened for. confirm is that season id (or null), shownId is the season the page
// shows now; when they differ (another chip, or midnight moved the default season) the confirmation is dropped, never moved.
export const keepConfirm = (confirm, shownId) => (confirm && confirm === shownId ? confirm : null);
