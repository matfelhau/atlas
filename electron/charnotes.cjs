const TIERS = ['S', 'A', 'B', 'C'];
const MAX_NOTE = 280;
const LIMIT = 500;
const record = v => v && typeof v === 'object' && !Array.isArray(v);
const exact = (v, keys) => record(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 64 && !Object.hasOwn(Object.prototype, id);
const trim = text => text.trim().slice(0, MAX_NOTE).trimEnd();
const timestamp = at => Number.isSafeInteger(at) && at > 0 && at <= 8640000000000000;

function cleanCharNotes(value, known = null) {
  const out = {};
  if (!record(value)) return out;
  for (const [game, data] of Object.entries(value)) {
    if (!validId(game) || !record(data) || (known && !Object.hasOwn(known, game))) continue;
    const allowed = id => validId(id) && (!known || known[game].has(id));
    const tiers = {}, notes = {};
    let count = 0;
    for (const [id, tier] of Object.entries(record(data.tiers) ? data.tiers : {})) {
      if (!allowed(id) || !TIERS.includes(tier)) continue;
      tiers[id] = tier;
      if (++count === LIMIT) break;
    }
    count = 0;
    for (const [id, n] of Object.entries(record(data.notes) ? data.notes : {})) {
      if (!allowed(id) || typeof n?.text !== 'string') continue;
      const text = trim(n.text);
      if (!text) continue;
      notes[id] = { text, at: timestamp(n.at) ? n.at : null };
      if (++count === LIMIT) break;
    }
    out[game] = { tiers, notes };
  }
  return out;
}

function applyCharNote(all, gameIds, gameId, value, now) {
  if (!validId(gameId) || !gameIds.includes(gameId)) return null;
  const next = cleanCharNotes(all);
  const data = next[gameId] ??= { tiers: {}, notes: {} };
  if (exact(value, ['resetTiers']) && value.resetTiers === true) {
    data.tiers = {};
  } else if (exact(value, ['tier']) && exact(value.tier, ['char', 'tier'])) {
    const { char, tier } = value.tier;
    if (!validId(char) || !(tier === null || TIERS.includes(tier))) return null;
    if (tier === null) delete data.tiers[char];
    else data.tiers[char] = tier;
  } else if (exact(value, ['note']) && exact(value.note, ['char', 'text'])) {
    const { char, text } = value.note;
    if (!validId(char) || typeof text !== 'string' || !timestamp(now)) return null;
    const body = trim(text);
    if (body) data.notes[char] = { text: body, at: now };
    else delete data.notes[char];
  } else return null;
  if (Object.keys(data.tiers).length > LIMIT || Object.keys(data.notes).length > LIMIT) return null;
  return next;
}

// Check persisted ownership at write time, even if the renderer predates a Replace import.
function ownedChange(data, known, gameId, value, now) {
  if (typeof gameId !== 'string' || !Object.hasOwn(known, gameId)) return null;
  const owned = data.owned?.[gameId];
  if (!Array.isArray(owned) || !owned.some(id => known[gameId].has(id))) return null;
  const id = value?.tier?.char ?? value?.note?.char;
  if (id !== undefined && (!known[gameId].has(id) || !owned.includes(id))) return null;
  const next = applyCharNote(data.charNotes, Object.keys(known), gameId, value, now);
  return next && cleanCharNotes(next, known);
}

module.exports = { TIERS, MAX_NOTE, cleanCharNotes, applyCharNote, ownedChange };
