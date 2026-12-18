// Livestream day (spec 104): pure helpers for Versions › Livestream. Validation lives in electron/livestream.cjs (shared with main).
// No timers: everything is computed from the game file and the board. Atlas never projects a stream date.
import livestream from '../electron/livestream.cjs';
import notify from '../electron/notify.cjs';

export const { MAX_CODES, MAX_REVEALS, MAX_NAME, versionList, cleanBoard, cleanCode, applyBoard, read } = livestream;

export const emptyBoard = () => ({ codes: [], reveals: [] });

// What the game file says about the stream of one version.
// state: 'unknown' (no entry), 'date' (date only, time unknown), 'estimated' (time given, not confirmed), 'confirmed'.
// date is "YYYY-MM-DD" or null; at is ms (the start) or null.
export function streamInfo(game, version) {
  const k = (game?.livestream?.known || []).find((x) => x && x.version === version);
  if (!k) return { state: 'unknown', date: null, at: null, server: null };
  const at = k.at ? notify.patchStart(k.date, k.at) : null;
  if (at === null) return { state: 'date', date: k.date, at: null, server: null };
  return { state: k.confirmed === true ? 'confirmed' : 'estimated', date: k.date, at, server: k.at };
}

const ORDER = { want: 0, maybe: 1, skip: 3 };
const rank = (r) => (r.verdict in ORDER ? ORDER[r.verdict] : 2);

// Want first, then Maybe, then no verdict, then Skip. Stable: the order added is kept inside each group.
export const sortReveals = (reveals) => reveals.map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([r]) => r);

// Board with the code added, or the same board when the code is invalid, a duplicate, or the limit is reached.
export function addCode(board, text) {
  const code = cleanCode(text);
  if (!code || board.codes.length >= MAX_CODES || board.codes.some((c) => c.code === code)) return board;
  return { ...board, codes: [...board.codes, { code, used: false }] };
}

export const toggleUsed = (board, code) => ({ ...board, codes: board.codes.map((c) => (c.code === code ? { ...c, used: !c.used } : c)) });
export const removeCode = (board, code) => ({ ...board, codes: board.codes.filter((c) => c.code !== code) });

const idFrom = (board, name) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'reveal';
  let id = base;
  for (let n = 2; board.reveals.some((r) => r.id === id); n++) id = `${base}-${n}`;
  return id;
};

// Board with a reveal added (verdict none, empty note), or the same board for an empty name or at the limit.
export function addReveal(board, name) {
  const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  if (!clean || board.reveals.length >= MAX_REVEALS) return board;
  return { ...board, reveals: [...board.reveals, { id: idFrom(board, clean), name: clean, verdict: null, note: '' }] };
}

// Sets the verdict. Pressing the selected one again clears it (pass the same verdict).
export const setVerdict = (board, id, verdict) => ({ ...board, reveals: board.reveals.map((r) => (r.id === id ? { ...r, verdict: r.verdict === verdict ? null : verdict } : r)) });
export const setNote = (board, id, note) => ({ ...board, reveals: board.reveals.map((r) => (r.id === id ? { ...r, note: String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 140) } : r)) });
export const removeReveal = (board, id) => ({ ...board, reveals: board.reveals.filter((r) => r.id !== id) });

export function counts(board) {
  const r = board?.reveals || [];
  const n = (v) => r.filter((x) => x.verdict === v).length;
  return { want: n('want'), maybe: n('maybe'), skip: n('skip'), open: r.filter((x) => !x.verdict).length, codesLeft: (board?.codes || []).filter((c) => !c.used).length };
}
