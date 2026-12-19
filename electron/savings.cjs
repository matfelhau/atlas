// Delt validering for Savings-innstillinger (Welkin av/på og ekstra inntekt): brukes av main.cjs (set-savings)
// og av renderen (src/savings.js). Lagret form: { [gameId]: { welkin?: true, extra?: heltall per dag, reserve?: heltall 1..MAX_RESERVE pulls }.
// Standardverdier (welkin av, extra 0) lagres ikke. Testes i test/savings-store.test.cjs.
const MAX_EXTRA = 10000;
const MAX_RESERVE = 2000; // pulls spilleren vil beholde

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Én rensket verdi, eller null hvis den er ugyldig. Tom verdi ({}) er gyldig og betyr "ingen valg".
function cleanSavings(value) {
  if (!plain(value)) return null;
  const out = {};
  if (value.welkin !== undefined && typeof value.welkin !== 'boolean') return null;
  if (value.welkin) out.welkin = true;
  if (value.extra !== undefined && value.extra !== null && value.extra !== '') {
    if (!Number.isInteger(value.extra) || value.extra < 0 || value.extra > MAX_EXTRA) return null;
    if (value.extra > 0) out.extra = value.extra;
  }
  if (value.reserve !== undefined && value.reserve !== null && value.reserve !== '') {
    if (!Number.isInteger(value.reserve) || value.reserve < 0 || value.reserve > MAX_RESERVE) return null;
    if (value.reserve > 0) out.reserve = value.reserve;
  }
  return out;
}

// Ny tabell etter at ett spill er satt, uten å endre input. Tomt resultat fjerner spillet.
// games = spilloppføringer med `savings`-konfig. Gir null for ukjent spill, spill uten savings eller ugyldig verdi.
function applySavings(all, games, gameId, value) {
  const g = Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null;
  if (typeof gameId !== 'string' || !g || !g.savings) return null;
  const clean = cleanSavings(value);
  if (!clean) return null;
  const next = { ...(plain(all) ? all : {}) };
  if (Object.keys(clean).length) next[gameId] = clean;
  else delete next[gameId];
  return next;
}

// Rens spillets inntektsmodell (game.savings) ved oppstart. Kaster via bad().
// income: [{ id, name, amount, unit: 'currency'|'pull', per: 'day'|'month', on?: [dag i måneden], toggle?: 'welkin' }]
function validateModel(s, bad) {
  if (!plain(s) || !Array.isArray(s.income) || !s.income.length) bad('savings.income needs at least one item');
  const ids = new Set();
  for (const i of s.income) {
    if (!plain(i) || !/^[a-z0-9-]+$/.test(i.id || '') || ids.has(i.id) || !i.name || typeof i.name !== 'string') bad(`bad savings item ${JSON.stringify(i)}`);
    ids.add(i.id);
    if (!Number.isInteger(i.amount) || i.amount <= 0) bad(`savings ${i.id}: amount must be a positive whole number`);
    if (!['currency', 'pull'].includes(i.unit)) bad(`savings ${i.id}: unit must be currency or pull`);
    if (!['day', 'month'].includes(i.per)) bad(`savings ${i.id}: per must be day or month`);
    if (i.per === 'month' && !(Array.isArray(i.on) && i.on.length && i.on.every((d) => Number.isInteger(d) && d >= 1 && d <= 28))) bad(`savings ${i.id}: on needs days 1-28`);
    if (i.toggle !== undefined && i.toggle !== 'welkin') bad(`savings ${i.id}: unknown toggle`);
  }
}

// Fjerner demo-reserven før lagring: bare en reserve merket demoReserve: true. Merket lagres aldri.
// Delt av main (electron/demo.cjs) og vinduet (src/savings.js), så skjermen etter lagring er lik den etter omstart.
function stripDemoReserve(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('demoReserve' in value)) return value;
  const { demoReserve, reserve, ...rest } = value;
  return demoReserve === true ? rest : { ...rest, ...(reserve === undefined ? {} : { reserve }) };
}

module.exports = { MAX_EXTRA, MAX_RESERVE, cleanSavings, applySavings, validateModel, stripDemoReserve };
