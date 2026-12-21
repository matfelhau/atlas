// Team stat check (spec 184): the player's own numbers per team and character. Shared by main (set-team-need) and
// renderer (src/teamCheck.js). Stored form: { [gameId]: { [slotKey]: { [charId]: number } } }.
const MIN = 100;
const MAX = 999;
const MAX_SLOTS = 8;
const MAX_CHARS = 16;
const MAX_ID = 64;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const validId = (v) => typeof v === 'string' && v.length <= MAX_ID && /^[\w-]+$/.test(v) && !RESERVED.has(v);

// A number inside the limits, stored with one decimal. Anything else is null.
function cleanNeed(v, min = MIN, max = MAX) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : null;
}

// One game's numbers: bad slot keys, ids and values are dropped, slots and characters are capped.
function cleanNeeds(raw) {
  const out = {};
  if (!plain(raw)) return out;
  for (const slot of Object.keys(raw)) {
    if (Object.keys(out).length >= MAX_SLOTS) break;
    if (!validId(slot) || !plain(raw[slot])) continue;
    const chars = {};
    for (const [id, v] of Object.entries(raw[slot])) {
      if (Object.keys(chars).length >= MAX_CHARS) break;
      const n = cleanNeed(v);
      if (validId(id) && n !== null) chars[id] = n;
    }
    if (Object.keys(chars).length) out[slot] = chars;
  }
  return out;
}

// Sets (or with null removes) one number. Returns the new teamNeeds object without touching the input,
// or null for a bad game id, slot, character id or value, and when a cap is full.
function applyNeed(all, gameId, slot, charId, value) {
  const need = value === null ? null : cleanNeed(value);
  if (!validId(gameId) || !validId(slot) || !validId(charId) || (value !== null && need === null)) return null;
  const game = cleanNeeds(plain(all) ? all[gameId] : null);
  const chars = { ...game[slot] };
  if (need === null) delete chars[charId];
  else {
    if (!game[slot] && Object.keys(game).length >= MAX_SLOTS) return null;
    if (!(charId in chars) && Object.keys(chars).length >= MAX_CHARS) return null;
    chars[charId] = need;
  }
  if (Object.keys(chars).length) game[slot] = chars; else delete game[slot];
  return { ...(plain(all) ? all : {}), [gameId]: game };
}

module.exports = { MIN, MAX, MAX_SLOTS, MAX_CHARS, cleanNeed, cleanNeeds, applyNeed };
