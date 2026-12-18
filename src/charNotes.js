import { uiDate } from './labels.js';
import shared from '../electron/charnotes.cjs';

export const { TIERS, MAX_NOTE, cleanCharNotes, applyCharNote } = shared;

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
