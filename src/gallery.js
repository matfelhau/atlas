import shared from '../electron/gallery.cjs';
import { clock, startOfDay, dayKey } from './time.js';

export const { cleanGallery, MAX_FOLDERS } = shared;
export const TABS = [['all', 'All'], ['highlights', 'Highlights'], ['pulls', 'Pulls'], ['endgame', 'Endgame'], ['untagged', 'Untagged']];
export const TAGS = [[null, 'None'], ['pull', 'Pull'], ['endgame', 'Endgame'], ['character', 'Character'], ['scenery', 'Scenery']];

export function groupByDay(files, sessions, gameId) {
  const own = (sessions || []).filter(s => s.game === gameId).sort((a, b) => b.start - a.start);
  const days = new Map();
  for (const file of [...(files || [])].sort((a, b) => b.at - a.at)) {
    const day = startOfDay(file.at);
    if (!days.has(day)) days.set(day, { day, sessions: [], loose: [] });
    const group = days.get(day);
    const match = own.find(s => !!s.demo === !!file.demo && s.start <= file.at && file.at <= s.end);
    if (!match) { group.loose.push(file); continue; }
    const { start, end } = match;
    let row = group.sessions.find(s => s.start === start);
    if (!row) {
      row = { start, end, ms: end - start, files: [] };
      group.sessions.push(row);
    }
    row.files.push(file);
  }
  return [...days.values()];
}

export function filterFiles(files, tags, tab) {
  return (files || []).filter(file => {
    const tag = tags?.[file.key]?.tag;
    if (tab === 'highlights') return file.auto;
    if (tab === 'untagged') return !file.kind && !tag;
    if (tab === 'pulls') return file.kind === 'pull' || tag === 'pull';
    if (tab === 'endgame') return file.kind === 'endgame' || tag === 'endgame';
    return true;
  });
}

export function captionOf(file, tag, characters = []) {
  const kind = tag?.tag || file.kind;
  if (kind === 'character') return characters.find(c => c.id === tag.char)?.name || clock(file.at);
  return ({ pull: '5★ pull', endgame: 'Endgame result', scenery: 'Scenery' })[kind] || clock(file.at);
}

// Atlas pull logs already contain only the top rank.
export function pullHint(file, log) {
  const day = dayKey(file.at);
  return log?.find(entry => entry.date === day) || null;
}
