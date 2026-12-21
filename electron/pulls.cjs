// Delt validering for pulls (premiumvaluta, pity og 5★-logg): brukes av main.cjs (set-pulls) og av renderen
// (src/pulls.js), så klient og lagring ikke divergerer. Ingen avhengigheter.
// Lagret form per spill: { wallet: { currency, items }, pity: { banner: n }, guaranteed: { banner: true }, path: { banner: { points, name } }, log: [...] }
// log-oppføring: { date: 'YYYY-MM-DD', name, pity, banner, won5050: true | false | null }
const MAX_LOG = 200;
const MAX_WALLET = 1e7;
const MAX_PATH_NAME = 60;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// Ekte kalenderdato (2026-02-30 avvises).
function validDay(s) {
  const m = typeof s === 'string' && DAY.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

// Rens én loggoppføring mot spillets config (cfg = pulls-feltet fra electron/games/<id>.cjs). null hvis ugyldig.
function cleanEntry(e, cfg) {
  if (!e || typeof e !== 'object') return null;
  const banner = cfg.banners.find((b) => b.id === e.banner);
  const name = typeof e.name === 'string' ? e.name.trim().slice(0, 60) : '';
  if (!banner || !name || !validDay(e.date) || !isInt(e.pity, 1, banner.hard)) return null;
  const won5050 = e.won5050 === true || e.won5050 === false ? e.won5050 : null;
  return { date: e.date, name, pity: e.pity, banner: banner.id, won5050 };
}

// Rens hele verdien for ett spill. Gir null når det ikke er noe igjen (tomt = fjern).
function cleanPulls(value, cfg) {
  if (!value || typeof value !== 'object' || !cfg || !Array.isArray(cfg.banners)) return null;
  const out = {};
  const w = value.wallet;
  if (w && typeof w === 'object') {
    const wallet = {};
    for (const k of ['currency', 'items']) if (isInt(w[k], 0, MAX_WALLET)) wallet[k] = w[k];
    if (Object.keys(wallet).length) out.wallet = wallet;
  }
  const pity = {};
  const guaranteed = {};
  for (const b of cfg.banners) {
    const n = value.pity?.[b.id];
    if (isInt(n, 0, b.hard - 1) && n > 0) pity[b.id] = n;
    if (b.guarantee && value.guaranteed?.[b.id] === true) guaranteed[b.id] = true;
  }
  if (Object.keys(pity).length) out.pity = pity;
  if (Object.keys(guaranteed).length) out.guaranteed = guaranteed;
  // Path points and the chosen item (spec 173), only for a banner whose path.max is known. points 0 is kept: 0 is not unknown.
  // Bad points drop that banner's entry, the rest of the value stays.
  const path = {};
  for (const b of cfg.banners) {
    const max = b.path?.max;
    const p = value.path?.[b.id];
    if (!Number.isInteger(max) || !p || typeof p !== 'object' || (p.points !== undefined && !isInt(p.points, 0, max))) continue;
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, MAX_PATH_NAME) : '';
    const entry = { ...(p.points !== undefined && { points: p.points }), ...(name && { name }) };
    if (Object.keys(entry).length) path[b.id] = entry;
  }
  if (Object.keys(path).length) out.path = path;
  const log = (Array.isArray(value.log) ? value.log : []).map((e) => cleanEntry(e, cfg)).filter(Boolean).slice(0, MAX_LOG);
  if (log.length) out.log = log;
  return Object.keys(out).length ? out : null;
}

// Ny pulls-tabell ({ gameId: {...} }) etter at ett spill er satt, uten å endre inndata. Tom verdi fjerner spillet.
// Gir null for ukjent spill, spill uten pulls-config eller ugyldig verdi (games = liste fra electron/games/).
function applyPulls(all, games, gameId, value) {
  const cfg = Array.isArray(games) ? games.find((g) => g.id === gameId)?.pulls : null;
  if (!cfg || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const next = { ...(all || {}) };
  const clean = cleanPulls(value, cfg);
  if (clean) next[gameId] = clean;
  else delete next[gameId];
  return next;
}

// Tar bort det som fortsatt er demo-verdier (d) fra en pulls-rad før lagring, felt for felt: hver lommebokverdi, hvert
// pity- og garantitall og hver loggoppføring for seg. Brukes av main (electron/demo.cjs stripDemoPulls) og av vinduet
// (src/pulls.js), så skjermen etter lagring viser det samme som etter omstart. Gir null når ingenting eget er igjen.
// typed (eget siste argument, ligger aldri i verdien) lister feltene spilleren selv skrev inn: 'wallet.currency',
// 'wallet.items', 'pity.<id>', 'guaranteed.<id>' og 'log' (siste oppføring er ny). De beholdes selv om de er lik demo-tallet.
function stripDemoEntry(value, d, typed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const out = { ...value };
  if (!d || typeof d !== 'object') return value;
  const own = new Set(Array.isArray(typed) ? typed : []);
  if (out.wallet && typeof out.wallet === 'object' && d.wallet) {
    const wallet = { ...out.wallet };
    for (const k of Object.keys(d.wallet)) if (wallet[k] === d.wallet[k] && !own.has(`wallet.${k}`)) delete wallet[k];
    if (Object.keys(wallet).length) out.wallet = wallet; else delete out.wallet;
  }
  // Every banner key the sample has: a counter that still holds the sample number goes, one the player changed or typed stays.
  const drop = (key) => {
    if (!out[key] || typeof out[key] !== 'object' || !d[key]) return;
    const rest = { ...out[key] };
    for (const id of Object.keys(d[key])) if (rest[id] === d[key][id] && !own.has(`${key}.${id}`)) delete rest[id];
    if (Object.keys(rest).length) out[key] = rest; else delete out[key];
  };
  drop('pity');
  drop('guaranteed');
  // Each sample log entry goes (the sample is a fixed list); an entry the player added never matches by position when typed.
  if (Array.isArray(out.log) && Array.isArray(d.log)) {
    const sample = d.log.map((e) => JSON.stringify(e));
    const last = own.has('log') ? out.log.length - 1 : -1;
    const log = out.log.filter((e, i) => i === last || !sample.includes(JSON.stringify(e)));
    if (log.length) out.log = log; else delete out.log;
  }
  return Object.keys(out).length ? out : null;
}

module.exports = { MAX_LOG, MAX_WALLET, MAX_PATH_NAME, validDay, cleanEntry, cleanPulls, applyPulls, stripDemoEntry };
