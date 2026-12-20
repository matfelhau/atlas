// Saved gear for the halves of one setup (Genshin › Account › Teams › Gear check, docs/specs/134.md). Shared by main (set-loadout)
// and the renderer (src/gearConflicts.js, src/App.jsx), so there is one cleaner.
// Stored shape (store key "loadouts"): { [gameId]: { [slotKey]: { at, gear: { [charId]: { at: ms|null, relics: [relic] } } } } }.
const { cleanRelic } = require('./gear.cjs');

const MAX_SLOTS = 8;
const MAX_CHARS = 4;
const MAX_RELICS = 5;
const MAX_ID = 64;
const KEY = /^[A-Za-z][A-Za-z0-9]{0,23}$/;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const safeKey = (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';

// One relic per gear slot, at most five. strict: any invalid relic or repeated gear slot makes the whole entry invalid.
function cleanRelics(list, strict) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const relic = cleanRelic(raw);
    if (!relic || seen.has(relic.slot)) {
      if (strict) return null;
      continue;
    }
    seen.add(relic.slot);
    out.push(relic);
  }
  return out.length && out.length <= MAX_RELICS ? out : null;
}

// Cleans one saved half. Gives null when nothing usable is left (strict: when anything is invalid).
function cleanLoadout(value, strict = false) {
  if (!plain(value) || !num(value.at) || !plain(value.gear)) return null;
  const gear = {};
  for (const [id, entry] of Object.entries(value.gear)) {
    if (!safeKey(id) || id.length === 0 || id.length > MAX_ID || !plain(entry)) {
      if (strict) return null;
      continue;
    }
    const relics = cleanRelics(entry.relics, strict);
    if (!relics) {
      if (strict) return null;
      continue;
    }
    if (Object.keys(gear).length >= MAX_CHARS) {
      if (strict) return null;
      break;
    }
    gear[id] = { at: num(entry.at) ? entry.at : null, relics };
  }
  return Object.keys(gear).length ? { at: value.at, gear } : null;
}

function cleanLoadouts(all) {
  const out = {};
  if (!plain(all)) return out;
  for (const [gameId, slots] of Object.entries(all)) {
    if (!safeKey(gameId) || !plain(slots)) continue;
    const kept = {};
    for (const key of Object.keys(slots)) {
      if (!KEY.test(key) || !safeKey(key) || Object.keys(kept).length >= MAX_SLOTS) continue;
      const clean = cleanLoadout(slots[key]);
      if (clean) kept[key] = clean;
    }
    if (Object.keys(kept).length) out[gameId] = kept;
  }
  return out;
}

// Gives the new map, or null when the game, the slot key or the value is invalid (nothing is stored then). value null removes the slot.
function applyLoadout(all, gameIds, gameId, slot, value) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !safeKey(gameId) || typeof slot !== 'string' || !KEY.test(slot) || !safeKey(slot)) return null;
  const base = cleanLoadouts(all);
  const mine = { ...(base[gameId] || {}) };
  if (value === null) {
    delete mine[slot];
  } else {
    const clean = cleanLoadout(value, true);
    if (!clean) return null;
    if (!Object.hasOwn(mine, slot) && Object.keys(mine).length >= MAX_SLOTS) return null;
    mine[slot] = clean;
  }
  const next = { ...base };
  if (Object.keys(mine).length) next[gameId] = mine;
  else delete next[gameId];
  return next;
}

module.exports = { MAX_SLOTS, MAX_CHARS, cleanLoadout, cleanLoadouts, applyLoadout };
