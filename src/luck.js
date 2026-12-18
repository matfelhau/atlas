// Ren logikk for Luck-visningen: pity-fordeling, 50/50-rekord og snitt mot spillets soft/hard pity.
// Tar 5★-loggen fra src/pulls.js og pulls-configen til spillet. Testes i test/luck.test.mjs.

export const MIN_FOR_VERDICT = 3; // færre 5★ enn dette gir ingen vurdering, bare tallene
export const BUCKET = 10;

const valid = (e) => e && Number.isFinite(e.pity) && e.pity > 0;

// Pity-fordeling: kasser på BUCKET pulls opp til høyeste hard pity i configen. Pity over hard (ugyldig) hoppes over.
export function buckets(log, cfg) {
  const hard = Math.max(...(cfg?.banners || []).map((b) => b.hard), 0);
  const out = [];
  for (let from = 1; from <= hard; from += BUCKET) out.push({ from, to: Math.min(from + BUCKET - 1, hard), count: 0, pct: 0 });
  for (const e of Array.isArray(log) ? log : []) {
    if (!valid(e)) continue;
    const b = out[Math.floor((e.pity - 1) / BUCKET)];
    if (b) b.count += 1;
  }
  const max = Math.max(...out.map((b) => b.count), 0);
  for (const b of out) b.pct = max ? (b.count / max) * 100 : 0;
  return out;
}

// 50/50-rekord: won/lost/guaranteed (null = garantert). rate bare når minst ett 50/50 er logget.
export function record(log) {
  const list = Array.isArray(log) ? log : [];
  const won = list.filter((e) => e?.won5050 === true).length;
  const lost = list.filter((e) => e?.won5050 === false).length;
  const guaranteed = list.filter((e) => e && e.won5050 !== true && e.won5050 !== false).length;
  return { won, lost, guaranteed, rate: won + lost ? won / (won + lost) : null };
}

// Rapport for ett spill. per banner: snitt-pity mot soft/hard. verdict er null til det er nok data.
// verdict: 'early' (snittet under soft pity) eller 'late' (snittet i eller over soft pity), ellers null.
export function luckReport(log, cfg) {
  const list = (Array.isArray(log) ? log : []).filter(valid);
  const banners = (cfg?.banners || []).map((b) => {
    const mine = list.filter((e) => e.banner === b.id);
    const avg = mine.length ? mine.reduce((a, e) => a + e.pity, 0) / mine.length : null;
    const enough = mine.length >= MIN_FOR_VERDICT;
    return {
      id: b.id, name: b.name, soft: b.soft, hard: b.hard, count: mine.length, avg, enough,
      verdict: enough ? (avg < b.soft ? 'early' : 'late') : null,
      softHits: mine.filter((e) => e.pity >= b.soft).length,
      hardHits: mine.filter((e) => e.pity >= b.hard).length,
    };
  });
  const known = new Set(banners.map((b) => b.id));
  const counted = list.filter((e) => known.has(e.banner));
  const latest = [...counted].map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : j - i)).slice(0, 5).map(([e]) => e);
  const avg = counted.length ? counted.reduce((a, e) => a + e.pity, 0) / counted.length : null;
  return {
    sample: counted.length,
    enough: counted.length >= MIN_FOR_VERDICT,
    avg, buckets: buckets(counted, cfg), record: record(counted), latest, banners,
  };
}
