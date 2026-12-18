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
