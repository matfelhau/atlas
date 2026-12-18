// Livestream day (spec 104): stream date from the game file (config), and the codes and reveals the user types in (store key
// "livestream"). One implementation of the validation, used by main.cjs (set-livestream), electron/games/index.cjs and src/livestream.js.
// Stored shape: { [gameId]: { [version]: { codes: [{ code, used }], reveals: [{ id, name, verdict, note }] } } }, at most 20 versions per game (the newest are kept).
const { VERSION, cmp } = require('./updateday.cjs');
const { validDay } = require('./pulls.cjs');
const { cleanNote } = require('./versionNotes.cjs');

const MAX_VERSIONS = 20;
const MAX_CODES = 10;
const MAX_REVEALS = 30;
const MAX_NAME = 60;
const CODE = /^[A-Z0-9]{6,20}$/;
const ID = /^[a-z0-9-]{1,40}$/;
const AT = /^\d{1,2}:\d{2} UTC[+-]\d{1,2}$/;
const VERDICTS = ['want', 'maybe', 'skip'];

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Checks the optional config field `livestream` of a game file; throws through bad(why).
function validateConfig(l, bad) {
  if (!isObj(l) || !Array.isArray(l.known)) bad('livestream.known must be an array');
  const seen = new Set();
  for (const k of l.known) {
    if (!isObj(k)) bad(`bad livestream entry ${JSON.stringify(k)}`);
    if (typeof k.version !== 'string' || !VERSION.test(k.version)) bad(`livestream version ${JSON.stringify(k.version)} is not a version`);
    if (seen.has(k.version)) bad(`livestream ${k.version} is listed twice`);
    seen.add(k.version);
    if (!validDay(k.date)) bad(`livestream ${k.version}: date must be a real day (YYYY-MM-DD)`);
    if (k.at !== undefined && !(typeof k.at === 'string' && AT.test(k.at))) bad(`livestream ${k.version}: at must look like "20:00 UTC+8"`);
    if (k.confirmed !== undefined && typeof k.confirmed !== 'boolean') bad(`livestream ${k.version}: confirmed must be true or false`);
    if (k.confirmed !== undefined && k.at === undefined) bad(`livestream ${k.version}: confirmed needs at`);
    for (const key of Object.keys(k)) if (!['version', 'date', 'at', 'confirmed'].includes(key)) bad(`livestream ${k.version}: unknown field ${key}`);
  }
}

// A typed code: trimmed, uppercased, 6 to 20 letters and digits. null when not valid.
function cleanCode(text) {
  if (typeof text !== 'string') return null;
  const c = text.trim().toUpperCase();
  return CODE.test(c) ? c : null;
}

// Cleans one board (more than 10 codes or 30 reveals are cut), or null when it is not an object or anything in it is invalid (nothing is guessed or repaired).
function cleanBoard(raw) {
  if (!isObj(raw)) return null;
  const rawCodes = raw.codes === undefined ? [] : raw.codes;
  const rawReveals = raw.reveals === undefined ? [] : raw.reveals;
  if (!Array.isArray(rawCodes) || !Array.isArray(rawReveals)) return null;
  const codes = [];
  for (const c of rawCodes.slice(0, MAX_CODES)) {
    if (!isObj(c)) return null;
    const code = cleanCode(c.code);
    if (!code || (c.used !== undefined && typeof c.used !== 'boolean') || codes.some((x) => x.code === code)) return null;
    codes.push({ code, used: c.used === true });
  }
  const reveals = [];
  for (const r of rawReveals.slice(0, MAX_REVEALS)) {
    if (!isObj(r) || typeof r.id !== 'string' || !ID.test(r.id) || reveals.some((x) => x.id === r.id)) return null;
    const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim() : '';
    if (!name || name.length > MAX_NAME) return null;
    const verdict = r.verdict === undefined || r.verdict === null ? null : r.verdict;
    if (verdict !== null && !VERDICTS.includes(verdict)) return null;
    const note = r.note === undefined ? '' : cleanNote(r.note);
    if (note === null) return null;
    reveals.push({ id: r.id, name, verdict, note });
  }
  return { codes, reveals };
}

const isEmpty = (b) => !b.codes.length && !b.reveals.length;

// Cleans the stored value. Invalid boards and empty boards are dropped; the 20 newest versions per game are kept.
function read(all) {
  const out = {};
  if (!isObj(all)) return out;
  for (const [g, versions] of Object.entries(all)) {
    if (!isObj(versions)) continue;
    const clean = {};
    for (const [v, raw] of Object.entries(versions)) {
      if (!VERSION.test(v)) continue;
      const b = cleanBoard(raw);
      if (b && !isEmpty(b)) clean[v] = b;
    }
    const keep = Object.keys(clean).sort(cmp).slice(-MAX_VERSIONS);
    if (keep.length) out[g] = Object.fromEntries(keep.map((v) => [v, clean[v]]));
  }
  return out;
}

// Version names of a game, newest first: patches.known together with livestream.known, no duplicates.
function versionList(game) {
  const names = new Set();
  for (const k of game?.patches?.known || []) if (Array.isArray(k) && typeof k[0] === 'string') names.add(k[0]);
  for (const k of game?.livestream?.known || []) if (k && typeof k.version === 'string') names.add(k.version);
  return [...names].sort((a, b) => cmp(b, a));
}

// New state after one board is saved, or null for an unknown game, a version not in the list or an invalid board.
// An empty board removes the version. The input is never changed.
function applyBoard(all, games, gameId, version, board) {
  if (!Array.isArray(games) || typeof gameId !== 'string' || typeof version !== 'string') return null;
  const game = games.find((g) => g && g.id === gameId);
  if (!game || !versionList(game).includes(version)) return null;
  const b = cleanBoard(board);
  if (!b) return null;
  const cur = read(all);
  const versions = { ...cur[gameId] };
  if (isEmpty(b)) delete versions[version]; else versions[version] = b;
  return read({ ...cur, [gameId]: versions });
}

module.exports = { MAX_VERSIONS, MAX_CODES, MAX_REVEALS, MAX_NAME, VERDICTS, validateConfig, cleanCode, cleanBoard, read, applyBoard, versionList };
