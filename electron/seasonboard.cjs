// Season board (spec 69): a game's own in-game seasons and to-dos, all typed by the user. One implementation of the validation,
// used by main.cjs (set-season-board) and src/seasonBoard.js. Not related to #82 Seasons (store key "seasons").
// Stored shape: { [gameId]: { seasons: [{ id, name, start, end }], todos: [{ id, season, text, missable, doneDay }] } }
const { validDay } = require('./goals.cjs');

const MAX_SEASONS = 12;
const MAX_TODOS = 60;
const MAX_NAME = 30;
const MAX_TEXT = 80;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const validId = (v) => typeof v === 'string' && v.length >= 1 && v.length <= 40;

// Cleans one game's board (names and texts trimmed), or null when anything in it is not valid. Nothing is guessed or repaired.
function cleanBoard(value) {
  if (!isObj(value)) return null;
  const rawSeasons = value.seasons === undefined ? [] : value.seasons;
  const rawTodos = value.todos === undefined ? [] : value.todos;
  if (!Array.isArray(rawSeasons) || !Array.isArray(rawTodos) || rawSeasons.length > MAX_SEASONS || rawTodos.length > MAX_TODOS) return null;
  const seasons = [];
  for (const s of rawSeasons) {
    if (!isObj(s) || !validId(s.id) || seasons.some((x) => x.id === s.id)) return null;
    const name = typeof s.name === 'string' ? s.name.trim() : '';
    if (!name || name.length > MAX_NAME || !validDay(s.start) || !validDay(s.end) || s.end < s.start) return null;
    seasons.push({ id: s.id, name, start: s.start, end: s.end });
  }
  const byStart = [...seasons].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  for (let i = 1; i < byStart.length; i++) if (byStart[i].start <= byStart[i - 1].end) return null;
  const todos = [];
  for (const t of rawTodos) {
    if (!isObj(t) || !validId(t.id) || todos.some((x) => x.id === t.id) || !seasons.some((s) => s.id === t.season)) return null;
    const text = typeof t.text === 'string' ? t.text.trim() : '';
    if (!text || text.length > MAX_TEXT || typeof t.missable !== 'boolean') return null;
    const doneDay = t.doneDay === undefined ? null : t.doneDay;
    if (doneDay !== null && !validDay(doneDay)) return null;
    todos.push({ id: t.id, season: t.season, text, missable: t.missable, doneDay });
  }
  return { seasons, todos };
}

// The new table with one game's value replaced, or null for an unknown game or an invalid value. Other games are kept as they are.
function applyBoard(all, gameIds, gameId, value) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId)) return null;
  const clean = cleanBoard(value);
  if (!clean) return null;
  return { ...(isObj(all) ? all : {}), [gameId]: clean };
}

// Demo rows have an id that starts with "demo-". Drops them (and the to-dos of a demo season) before a save, so demo is never stored.
function stripDemo(value) {
  if (!isObj(value)) return value;
  const demo = (x) => typeof x?.id === 'string' && x.id.startsWith('demo-');
  const seasons = Array.isArray(value.seasons) ? value.seasons.filter((s) => !demo(s)) : value.seasons;
  const gone = new Set((Array.isArray(value.seasons) ? value.seasons : []).filter(demo).map((s) => s.id));
  const todos = Array.isArray(value.todos) ? value.todos.filter((t) => !demo(t) && !gone.has(t?.season)) : value.todos;
  return { ...value, seasons, todos };
}

module.exports = { stripDemo, MAX_SEASONS, MAX_TODOS, MAX_NAME, MAX_TEXT, cleanBoard, applyBoard };
