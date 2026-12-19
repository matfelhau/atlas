import shared from '../electron/ranks.cjs';

export const { cleanRanks } = shared;

export function rankOf(charId, builds, stored) {
  const cons = builds?.[charId]?.cons;
  if (Number.isInteger(cons) && cons >= 0) return { rank: cons, source: 'build' };
  const rank = stored?.[charId]?.rank;
  if (Number.isInteger(rank) && rank >= 0) return { rank, source: 'manual' };
  return { rank: null, source: null };
}

const byRank = (a, b) => (b.rank ?? -1) - (a.rank ?? -1) || a.name.localeCompare(b.name);

export function rankRows(characters, owned, builds, stored, words) {
  const have = new Set(owned);
  return characters.filter(c => have.has(c.id)).map(({ id, name }) => {
    const { rank, source } = rankOf(id, builds, stored);
    const maxed = rank === words.max;
    const text = rank === null ? 'Unknown' : maxed ? 'Maxed' : `Next ${words.short}${rank + 1} needs 1 copy`;
    return { id, name, rank, source, text, maxed };
  }).sort(byRank);
}

export function filterRows(rows, filter) {
  if (filter === 'copies') return rows.filter(row => row.rank > 0);
  if (filter === 'zero') return rows.filter(row => row.rank === 0);
  return rows;
}

export function rankStats(rows, max) {
  const stats = { total: 0, zero: 0, some: 0, maxed: 0, unknown: 0 };
  for (const { rank } of rows) {
    if (rank === null) stats.unknown++;
    else if (rank === 0) stats.zero++;
    else if (rank === max) stats.maxed++;
    else stats.some++;
    stats.total += rank ?? 0;
  }
  return stats;
}

export function closest(rows, max, limit = 3) {
  return rows.filter(({ rank }) => rank > 0 && rank < max).sort(byRank).slice(0, limit)
    .map(({ id, name, rank }) => ({ id, name, left: max - rank }));
}

export function step(rank, dir, max) {
  if (dir !== -1 && dir !== 1) return null;
  if (rank === null) return dir === 1 ? 0 : null;
  if (!Number.isInteger(rank) || rank < 0 || rank > max) return null;
  const next = rank + dir;
  return next >= 0 && next <= max ? next : null;
}
