// Ren logikk for Pulls-siden: pity, 50/50-statistikk og redigering. Testes i test/pulls.test.mjs.
// Validering og lagring er delt med main-prosessen (electron/pulls.cjs).
import shared from '../electron/pulls.cjs';
export const { MAX_LOG, MAX_PATH_NAME, validDay, cleanEntry, cleanPulls, applyPulls, stripDemoEntry } = shared;
// Live pulls after a save, the same as main (set-pulls): while the shown row is the demo one, demo wallet, pity and
// guarantee are dropped, so odds after an edit match a reload. isDemo: the row on screen is demo data.
export const pullsAfterSave = (pulls, games, gameId, value, isDemo, typed) =>
  applyPulls(pulls, games, gameId, isDemo ? stripDemoEntry(value, pulls?.[gameId], typed) || {} : value);

// Antall pulls lommeboken rekker. rate = valuta per pull (160 for Genshin, HSR og ZZZ).
// Gir null (ukjent, ikke 0) når lommeboken mangler eller verken currency eller items er et tall.
// Flertall av gjenstandsnavnet: "Intertwined Fates", "Star Rail Special Passes".
export const itemPlural = (name) => { const n = String(name ?? '').trim(); return !n ? '' : /(s|x|ch|sh)$/i.test(n) ? `${n}es` : `${n}s`; };

export function totalPulls(wallet, rate = 160) {
  if (!Number.isFinite(wallet?.currency) && !Number.isFinite(wallet?.items)) return null;
  const n = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const r = Number.isFinite(rate) && rate > 0 ? rate : 160;
  return n(wallet?.items) + Math.floor(n(wallet?.currency) / r);
}

// Status for en pity-teller mot bannerets config { hard, soft }. left = pulls igjen til garantert 5★.
export function pityStatus(pity, cfg) {
  const hard = cfg.hard;
  const p = Number.isFinite(pity) ? Math.min(Math.max(Math.floor(pity), 0), hard) : 0;
  return {
    pity: p, hard, soft: cfg.soft,
    inSoft: p >= cfg.soft,
    atHard: p >= hard,
    left: hard - p,
    pct: (p / hard) * 100,
    softPct: (cfg.soft / hard) * 100,
  };
}

// Statistikk for 5★-loggen. 50/50 teller bare treff med won5050 true/false (null = garantert, hoppes over).
// Gir rate null når ingen 50/50 er logget, og avg null når loggen er tom.
export function stats(log) {
  const list = Array.isArray(log) ? log : [];
  const won = list.filter((e) => e?.won5050 === true).length;
  const lost = list.filter((e) => e?.won5050 === false).length;
  const pities = list.map((e) => e?.pity).filter((p) => Number.isFinite(p) && p > 0);
  return {
    count: list.length,
    won, lost,
    rate: won + lost ? won / (won + lost) : null,
    avg: pities.length ? pities.reduce((a, b) => a + b, 0) / pities.length : null,
  };
}

// Samlet over flere spill: { gameId: { log } } -> samme form som stats().
export function combined(all, ids) {
  return stats(ids.flatMap((id) => all?.[id]?.log || []));
}

// Siste 5★ først (dato, så senere tillegg først ved lik dato).
export function recent(log, n = 4) {
  return (Array.isArray(log) ? log : []).map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : j - i)).slice(0, n).map(([e]) => e);
}

// Feltene en logget pull gjør til spillerens egne (eget argument typed): oppføringen selv, og garantien når pullen lar den stå på banneret.
// Uten dette fjernes en tapt 50/50 på demo-banneret igjen ved lagring fordi garantien er lik demo-verdien.
export const typedForLog = (next, entry) => ['log', ...(next?.guaranteed?.[entry?.banner] === true ? [`guaranteed.${entry.banner}`] : [])];

// The path inputs of the Pity page as stored values: an empty or invalid points field means unknown (never 0),
// and only banners with a known path.max are written. typed = { [banner]: { points: string, name: string } }.
export function pathFromForm(typed, cfg) {
  const out = {};
  for (const b of cfg.banners) {
    const max = b.path?.max;
    if (!Number.isInteger(max)) continue;
    const raw = typed?.[b.id] || {};
    const n = String(raw.points ?? '').trim() === '' ? null : Number(raw.points);
    const name = String(raw.name ?? '').trim();
    const entry = { ...(Number.isInteger(n) && n >= 0 && n <= max && { points: n }), ...(name && { name }) };
    if (Object.keys(entry).length) out[b.id] = entry;
  }
  return out;
}

// Legg til en 5★: telleren for banneret nullstilles. Tapt 50/50 gir garanti neste gang, vunnet fjerner den,
// ukjent (null) lar flagget stå. Gir null hvis oppføringen er ugyldig.
export function addPull(value, entry, cfg) {
  const e = cleanEntry(entry, cfg);
  if (!e) return null;
  const v = value || {};
  const guaranteed = { ...(v.guaranteed || {}) };
  if (e.won5050 === false) guaranteed[e.banner] = true;
  else if (e.won5050 === true) delete guaranteed[e.banner];
  else if (guaranteed[e.banner]) delete guaranteed[e.banner]; // garantert 5★ brukte garantien
  // On a path banner Atlas cannot know which item dropped, so the points become unknown. The chosen name stays.
  const path = { ...(v.path || {}) };
  if (path[e.banner] && cfg.banners.find((b) => b.id === e.banner).path) {
    const { points, ...rest } = path[e.banner];
    if (Object.keys(rest).length) path[e.banner] = rest; else delete path[e.banner];
  }
  return { ...v, ...(v.path && { path }), pity: { ...(v.pity || {}), [e.banner]: 0 }, guaranteed, log: [...(v.log || []), e].slice(-MAX_LOG) };
}
