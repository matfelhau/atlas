import shared from '../electron/story.cjs';

export const SHOWS = ['all', 'open', 'done', 'story', 'hangout'];
const ORDER = ['started', 'none', 'locked', 'done'];

export function statusOf(quest, entry) {
  if (entry?.locked) return 'locked';
  if (entry?.done === quest.parts) return 'done';
  return entry?.done ? 'started' : 'none';
}

export const toggle = (done, part) => part === done ? done - 1 : part;

export function storyRows(quests, story, characters, show = 'all') {
  const clean = shared.cleanStory(story, quests);
  const byId = new Map(characters.map(c => [c.id, c]));
  return quests.map(q => {
    const c = byId.get(q.char);
    const e = clean[q.id];
    return { ...q, name: c?.name || q.char, icon: c?.icon || c?.remote, done: e?.done || 0, status: statusOf(q, e), at: e?.at ?? null };
  }).filter(r => {
    if (show === 'open') return r.status !== 'done';
    if (show === 'done') return r.status === 'done';
    return !['story', 'hangout'].includes(show) || r.kind === show;
  }).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.name.localeCompare(b.name));
}

export function kpis(rows) {
  const count = status => rows.filter(r => r.status === status).length;
  return { done: count('done'), total: rows.length, started: count('started'), locked: count('locked') };
}

export function missing(quests, characters) {
  const known = new Set(quests.map(q => q.char));
  return characters.filter(c => !known.has(c.id)).length;
}
