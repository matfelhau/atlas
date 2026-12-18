import { uiDate } from './labels.js';
import shared from '../electron/charnotes.cjs';

export const { TIERS, MAX_NOTE, cleanCharNotes, applyCharNote } = shared;

// Match main's stored baseline as soon as the user adds a real note or tier.
export function editCharNotes(state, gameId, value, now) {
  const replaceDemo = state.charNotesDemo === gameId && (value.tier?.tier || value.note?.text?.trim());
  const base = replaceDemo ? { ...state.charNotes, [gameId]: {} } : state.charNotes;
  const charNotes = applyCharNote(base, state.games.map(g => g.id), gameId, value, now);
  if (!charNotes) return state;
  return { ...state, charNotes, charNotesDemo: replaceDemo ? null : state.charNotesDemo };
}

export function tierRows(characters, owned, tiers = {}) {
  const mine = new Set(owned);
  const sorted = characters.filter(c => mine.has(c.id))
    .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
  return [...TIERS, null].map(tier => ({
    tier, chars: sorted.filter(c => (TIERS.includes(tiers[c.id]) ? tiers[c.id] : null) === tier),
  }));
}

export const firstPick = rows => rows.find(r => r.chars.length)?.chars[0].id ?? null;
export const noteFor = (notes, id) => notes?.[id] ?? null;
export const writtenText = at => at ? 'Written ' + uiDate(at, { day: 'numeric', month: 'short' }) : '';
