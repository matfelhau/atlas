// Delt validering for Spending (manuell logg over kjøp med ekte penger): brukes av main.cjs (set-spending)
// og av renderen (src/spending.js). Lagret form: { [gameId]: { budget?: heltall, log: [{ id, date, type, name, amount, pulls?, note? }] } }.
// Penger lagres som heltall i minste enhet (øre). Testes i test/spending-store.test.cjs.
const { validDay } = require('./pulls.cjs');

const TYPES = ['pass', 'battle-pass', 'top-up', 'bundle', 'other'];
const MAX_LOG = 500;
const MAX_AMOUNT = 100000000;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// Én rensket oppføring, eller null hvis den er ugyldig. Ukjent type blir 'other'.
function cleanEntry(e) {
  if (!plain(e)) return null;
  const name = typeof e.name === 'string' ? e.name.trim().slice(0, 60) : '';
  if (typeof e.id !== 'string' || !/^[a-z0-9]{6,16}$/.test(e.id) || !validDay(e.date) || !name || !isInt(e.amount, 1, MAX_AMOUNT)) return null;
  const out = { id: e.id, date: e.date, type: TYPES.includes(e.type) ? e.type : 'other', name, amount: e.amount };
  if (e.pulls !== undefined && e.pulls !== null && e.pulls !== '') {
    if (!isInt(e.pulls, 1, 2000)) return null;
    out.pulls = e.pulls;
  }
  const note = typeof e.note === 'string' ? e.note.trim().slice(0, 80) : '';
  if (note) out.note = note;
  return out;
}

// Rens verdien for ett spill: ugyldige oppføringer og doble id-er faller bort, sortert på dato og id, de 500 nyeste beholdes.
// Gir null når verken logg eller budsjett er igjen (spillnøkkelen fjernes da).
function cleanSpending(value) {
  if (!plain(value)) return null;
  const seen = new Set();
  const log = [];
  for (const raw of Array.isArray(value.log) ? value.log : []) {
    const e = cleanEntry(raw);
    if (!e || seen.has(e.id)) continue;
    seen.add(e.id);
    log.push(e);
  }
  log.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const out = {};
  if (isInt(value.budget, 1, MAX_AMOUNT)) out.budget = value.budget;
  out.log = log.slice(-MAX_LOG);
  return out.budget || out.log.length ? out : null;
}

// Ny tabell etter at ett spill er satt, uten å endre input. Tom verdi fjerner spillet.
// games = spilloppføringer. Gir null for ukjent spill, spill uten pulls eller verdi som ikke er et objekt.
function applySpending(all, games, gameId, value) {
  const g = Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null;
  if (typeof gameId !== 'string' || !g || !g.pulls) return null;
  if (value !== null && value !== undefined && !plain(value)) return null;
  const clean = cleanSpending(value);
  const next = { ...(plain(all) ? all : {}) };
  if (clean) next[gameId] = clean;
  else delete next[gameId];
  return next;
}

// Rens spillets forslag (game.spending) ved oppstart. Bare navn og type, aldri pris. Kaster via bad().
// presets: [{ id, type, name }]
function validatePresets(s, bad) {
  if (!plain(s) || !Array.isArray(s.presets) || !s.presets.length) bad('spending.presets needs at least one preset');
  const ids = new Set();
  for (const p of s.presets) {
    if (!plain(p) || !/^[a-z0-9-]+$/.test(p.id || '') || ids.has(p.id)) bad(`bad spending preset ${JSON.stringify(p)}`);
    ids.add(p.id);
    if (Object.keys(p).some((k) => !['id', 'type', 'name'].includes(k))) bad(`spending preset ${p.id}: only id, type and name are allowed, never a price`);
    if (!TYPES.includes(p.type)) bad(`spending preset ${p.id}: type must be one of ${TYPES.join(', ')}`);
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 60) bad(`spending preset ${p.id}: name must be 1-60 characters`);
  }
}

module.exports = { TYPES, MAX_LOG, MAX_AMOUNT, cleanEntry, cleanSpending, applySpending, validatePresets };
