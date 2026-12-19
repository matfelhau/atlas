import shared from '../electron/dex.cjs';

// Rene hjelpere for Collections (docs/specs/70.md). Testes i test/dex.test.mjs.
export const { cleanDex, applyRead, setCount, MAX_COUNT, MAX_LOG } = shared;

const dayOf = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

// Radene i config-rekkefølge. dex: { cats, log } for ett spill. have og total er null når de aldri er lest eller skrevet inn.
// share er 0 til 1 og finnes bare med kjent total.
export function rows(dex, categories) {
  return (categories || []).map((c) => {
    const e = dex?.cats?.[c.id];
    const have = e ? e.have : null;
    const total = e ? e.total : null;
    return { id: c.id, label: c.label, have, total, share: have !== null && total ? Math.min(1, have / total) : null, at: e ? e.at : null, src: e ? e.src : null };
  });
}

// Tallene øverst. Sum og prosent bruker bare kategorier med kjent total (counted). Uten noen er have, total og pct null.
// newSince: summen av to minus from for loggradene på den nyeste dagen (lokal), null uten logg. lastAt: nyeste lesing eller innskriving.
export function kpis(dex, categories) {
  const list = rows(dex, categories);
  const known = list.filter((r) => r.have !== null && r.total !== null);
  const have = known.reduce((n, r) => n + r.have, 0);
  const total = known.reduce((n, r) => n + r.total, 0);
  const ids = new Set((categories || []).map((c) => c.id));
  const log = (dex?.log || []).filter((r) => ids.has(r.cat));
  let newSince = null;
  if (log.length) {
    const day = Math.max(...log.map((r) => dayOf(r.at)));
    newSince = { n: log.filter((r) => dayOf(r.at) === day).reduce((n, r) => n + (r.to - r.from), 0), day };
  }
  const ats = list.map((r) => r.at).filter((t) => t !== null);
  return {
    have: known.length ? have : null,
    total: known.length ? total : null,
    counted: known.length,
    categories: list.length,
    pct: known.length && total > 0 ? Math.round((have / total) * 100) : null,
    newSince,
    lastAt: ats.length ? Math.max(...ats) : null,
  };
}

// De siste endringene, nyeste først: [{ label, from, to, diff, at }]. diff er to minus from.
export function changes(dex, categories, max = 6) {
  const label = Object.fromEntries((categories || []).map((c) => [c.id, c.label]));
  return (dex?.log || [])
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => label[r.cat])
    .sort((a, b) => b.r.at - a.r.at || b.i - a.i)
    .slice(0, max)
    .map(({ r }) => ({ label: label[r.cat], from: r.from, to: r.to, diff: r.to - r.from, at: r.at }));
}

// Er det lagret noe for noen kategori?
export const hasValues = (dex) => Object.keys(dex?.cats || {}).length > 0;
