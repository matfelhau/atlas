import shared from '../electron/gameprogress.cjs';

export function categoryRows(progress) {
  const { ach } = shared.cleanProgress(progress);
  return Object.entries(ach).map(([slug, { name, done, total, at, src }]) => ({
    slug, name, done, total, left: total - done, share: total ? Math.round(done * 100 / total) : 0, at, src,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

export function mapRows(progress, regions) {
  const { map } = shared.cleanProgress(progress);
  return regions.map(({ id, name }) => {
    const row = map[id];
    return { id, name, pct: row?.pct ?? null, at: row?.at ?? null, src: row?.src ?? null };
  });
}

export function kpis(progress, config) {
  const { ach, map, log } = shared.cleanProgress(progress);
  const rows = Object.values(ach);
  const categories = rows.length;
  const done = rows.reduce((sum, row) => sum + row.done, 0);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const left = total - done;
  const reward = config?.minReward;
  const minPrimos = categories && Number.isFinite(reward) && reward > 0 ? left * reward : null;
  const prior = log.at(-2);
  const newSince = prior ? { day: prior.day, n: Math.max(0, log.at(-1).done - prior.done) } : null;
  const reads = rows.concat(Object.values(map)).filter(row => row.src === 'scan').map(row => row.at);
  return { done, total, categories, left, minPrimos, newSince, lastAt: reads.length ? Math.max(...reads) : null };
}

// Exploration (#71). kinds is the game's exploration.kinds: [{ id, label }].
const ids = kinds => kinds.map(k => k.id);
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const percent = (done, total) => Math.round(done * 100 / total);

export function areaRows(progress, kinds) {
  const { areas } = shared.cleanProgress(progress, ids(kinds));
  const rows = Object.entries(areas).map(([slug, { name, counts, at }]) => {
    const cells = kinds.map(({ id, label }) => {
      const c = counts[id];
      return { kind: id, label, done: c?.done ?? null, total: c?.total ?? null, share: c?.total ? percent(c.done, c.total) : null };
    });
    const known = cells.filter(c => c.total !== null);
    const finished = cells.length > 0 && known.length === cells.length && cells.every(c => c.done === c.total);
    const found = sum(known, c => c.done), all = sum(known, c => c.total);
    return { slug, name, cells, pct: known.length ? percent(found, all) : null, ratio: known.length ? found / all : -1, finished, at };
  });
  return rows.sort((a, b) => b.ratio - a.ratio || a.name.localeCompare(b.name));
}

export function areaKpis(progress, kinds) {
  const { areaLog } = shared.cleanProgress(progress, ids(kinds));
  const rows = areaRows(progress, kinds);
  const cells = rows.flatMap(r => r.cells);
  const typed = cells.filter(c => c.done !== null);
  const known = cells.filter(c => c.total !== null);
  const done = typed.length ? sum(typed, c => c.done) : null;
  const total = sum(known, c => c.total);
  const knownDone = sum(known, c => c.done);
  const left = known.length ? total - knownDone : null;
  // percent and left only see kinds with a known total; partial tells the UI to say so.
  const partial = cells.some(c => c.total === null);
  const prior = areaLog.at(-2);
  const diff = prior ? areaLog.at(-1).done - prior.done : -1;
  return {
    pct: known.length ? percent(knownDone, total) : null, done, total, left,
    knownDone, unknownDone: done === null ? null : done - knownDone, partial,
    areas: rows.length, started: rows.filter(r => r.cells.some(c => c.done > 0)).length, finished: rows.filter(r => r.finished).length,
    since: diff >= 0 ? { n: diff, day: prior.day } : null,
  };
}

export function nearlyDone(progress, kinds, max = 3) {
  return areaRows(progress, kinds).flatMap(r => r.cells.filter(c => c.total !== null && c.total > c.done)
    .map(c => ({ slug: r.slug, name: r.name, kind: c.kind, label: c.label, left: c.total - c.done, share: c.share, done: c.done, total: c.total })))
    .sort((a, b) => a.left - b.left || b.done * a.total - a.done * b.total || a.name.localeCompare(b.name))
    .slice(0, max).map(({ done, total, ...r }) => r); // exact ratio decides ties; rounded share is display only
}
