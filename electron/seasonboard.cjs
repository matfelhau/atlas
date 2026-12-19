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

// The page never sends a whole board for a change: it sends one operation and main applies it to the stored value, so two quick
// changes (or a delete followed by a tick) never work from a stale copy. Returns the new cleaned board for the game, or null when
// the operation is unknown, names something that is not stored, or would make the board invalid.
//   { op: 'addSeason', id, name, start, end } | { op: 'editSeason', id, patch: { name?, start?, end? } } | { op: 'removeSeason', id, seen }
//   seen = the ids of the to-dos the user saw in that season when pressing Remove (or confirming). Main compares them to the stored ids
//   (a count is not enough: one deleted plus one added keeps it), so a to-do the user never saw never goes without confirmation.
//   { op: 'addTodo', id, season, text, missable } | { op: 'toggleTodo', id, day } | { op: 'removeTodo', id }
const seasonTodoIds = (v, id) => v.todos.filter((t) => t.season === id).map((t) => t.id);
const unseenTodos = (v, op) => {
  const seen = new Set(Array.isArray(op.seen) ? op.seen : []);
  return seasonTodoIds(v, op.id).filter((x) => !seen.has(x)).length;
};

// For a removeSeason op: the stored number of to-dos in the season when any of them is not in op.seen, else 0. Main answers
// { confirm: n, seen: ids } instead of deleting, and the page asks again with the ids it now sees.
function removeNeedsConfirm(all, gameId, op) {
  if (!isObj(op) || op.op !== 'removeSeason' || !isObj(all)) return 0;
  const v = cleanBoard(all[gameId]);
  if (!v || !v.seasons.some((s) => s.id === op.id)) return 0;
  return unseenTodos(v, op) > 0 ? seasonTodoIds(v, op.id).length : 0;
}

// The stored to-do ids of a season, for the answer to a Remove that needs a new confirmation.
function storedTodoIds(all, gameId, seasonId) {
  const v = isObj(all) ? cleanBoard(all[gameId]) : null;
  return v ? seasonTodoIds(v, seasonId) : [];
}

function applyOp(stored, op) {
  if (!isObj(op)) return null;
  const v = stored === undefined ? { seasons: [], todos: [] } : cleanBoard(stored);
  if (!v) return null;
  const has = (list, id) => list.some((x) => x.id === id);
  switch (op.op) {
    case 'addSeason':
      if (!validId(op.id)) return null;
      return cleanBoard({ ...v, seasons: [...v.seasons, { id: op.id, name: op.name, start: op.start, end: op.end }] });
    case 'editSeason': {
      if (!has(v.seasons, op.id) || !isObj(op.patch)) return null;
      const change = {};
      for (const k of ['name', 'start', 'end']) if (op.patch[k] !== undefined) change[k] = op.patch[k];
      return cleanBoard({ ...v, seasons: v.seasons.map((s) => (s.id === op.id ? { ...s, ...change } : s)) });
    }
    case 'removeSeason':
      if (!has(v.seasons, op.id)) return null;
      if (unseenTodos(v, op) > 0) return null; // more to-dos stored than the user saw: needs a fresh confirmation (removeNeedsConfirm)
      return cleanBoard({ seasons: v.seasons.filter((s) => s.id !== op.id), todos: v.todos.filter((t) => t.season !== op.id) });
    case 'addTodo':
      if (!validId(op.id)) return null;
      return cleanBoard({ ...v, todos: [...v.todos, { id: op.id, season: op.season, text: op.text, missable: op.missable === true, doneDay: null }] });
    case 'toggleTodo':
      if (!has(v.todos, op.id) || !validDay(op.day)) return null;
      return cleanBoard({ ...v, todos: v.todos.map((t) => (t.id === op.id ? { ...t, doneDay: t.doneDay ? null : op.day } : t)) });
    case 'removeTodo':
      if (!has(v.todos, op.id)) return null;
      return cleanBoard({ ...v, todos: v.todos.filter((t) => t.id !== op.id) });
    default: return null;
  }
}

// The new table with the operation applied to one game's stored board, or null (unknown game, bad operation).
function applyBoardOp(all, gameIds, gameId, op) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId)) return null;
  const next = applyOp(isObj(all) ? all[gameId] : undefined, op);
  return next ? { ...(isObj(all) ? all : {}), [gameId]: next } : null;
}

module.exports = { removeNeedsConfirm, storedTodoIds, applyOp, applyBoardOp, stripDemo, MAX_SEASONS, MAX_TODOS, MAX_NAME, MAX_TEXT, cleanBoard, applyBoard };
