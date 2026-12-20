// Delt validering for pulls (premiumvaluta, pity og 5★-logg): brukes av main.cjs (set-pulls) og av renderen
// (src/pulls.js), så klient og lagring ikke divergerer. Ingen avhengigheter.
// Lagret form per spill: { wallet: { currency, items }, pity: { banner: n }, guaranteed: { banner: true }, log: [...] }
// log-oppføring: { date: 'YYYY-MM-DD', name, pity, banner, won5050: true | false | null }
const MAX_LOG = 200;
const MAX_WALLET = 1e7;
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

// Tar bort det som fortsatt er demo-verdier (d) fra en pulls-rad før lagring: samme lommebok, og pity/garanti med
// demo-figuren. Brukes av main (electron/demo.cjs stripDemoPulls) og av vinduet (src/pulls.js), så skjermen etter
// lagring viser det samme som etter omstart. Gir null når ingenting eget er igjen.
// typed: wallet-feltene brukeren selv har skrevet i skjemaet ('currency', 'items'). De beholdes alltid; de andre
// feltene fjernes hver for seg når de fortsatt er demo-verdien (Codex på #512).
function stripDemoEntry(value, d, typed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  if (!d || typeof d !== 'object') return value;
  const out = { ...value };
  if (out.wallet && typeof out.wallet === 'object' && d.wallet) {
    const own = Array.isArray(typed) ? typed : [];
    const wallet = { ...out.wallet };
    for (const k of ['currency', 'items']) if (!own.includes(k) && wallet[k] === d.wallet[k]) delete wallet[k];
    if (Object.keys(wallet).length) out.wallet = wallet; else delete out.wallet;
  }
  const drop = (key) => {
    if (!out[key] || typeof out[key] !== 'object' || !d[key] || out[key].character !== d[key].character) return;
    const { character, ...rest } = out[key];
    if (Object.keys(rest).length) out[key] = rest; else delete out[key];
  };
  drop('pity');
  drop('guaranteed');
  return Object.keys(out).length ? out : null;
}

module.exports = { MAX_LOG, MAX_WALLET, validDay, cleanEntry, cleanPulls, applyPulls, stripDemoEntry };
