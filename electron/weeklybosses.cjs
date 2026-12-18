// Ukentlige bosser (Genshin › Progress › Endgame): hvilke bosser som er tatt denne uka. Delt mellom main (toggle) og
// renderer (src/weeklyBosses.js), så validering og ukenøkkel finnes ett sted. Testes i test/weekly-bosses.test.mjs.
// Lagret form (store-nøkkel "weeklyBosses"): { [spillId]: { week: 'YYYY-MM-DD', done: [bossId] } }
// week er datoen uka startet (mandag, nullstilling 04:00 servertid). Når uka skifter, er de gamle avkrysningene ugyldige.
const Checklist = require('./checklist.cjs');

const MAX_BOSSES = 40;
const MAX_ID = 80;
const KEY = /^\d{4}-\d{2}-\d{2}$/;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const validBoss = (id) => typeof id === 'string' && id.length > 0 && id.length <= MAX_ID;

// Spillets nullstilling (checklist.reset) eller null når spillet ikke har en.
const resetOf = (games, gameId) => {
  const g = Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null;
  return g && Checklist.validReset(g.checklist?.reset) ? g.checklist.reset : null;
};

// Uka "now" er i (mandag som start), som 'YYYY-MM-DD'; null ved ugyldig input.
const weekKey = (now, reset) => Checklist.gameWeek(now, reset, 1);

// Renser lagret data mot uka "now" er i: ukjente spill, ugyldige former og gamle uker forsvinner. Endrer ikke input.
function read(all, games, now) {
  const out = {};
  if (!plain(all)) return out;
  for (const [gameId, e] of Object.entries(all)) {
    const reset = resetOf(games, gameId);
    const week = reset ? weekKey(now, reset) : null;
    if (!week || !plain(e) || e.week !== week || !Array.isArray(e.done)) continue;
    const done = [...new Set(e.done.filter(validBoss))].slice(0, MAX_BOSSES);
    if (done.length) out[gameId] = { week, done };
  }
  return out;
}

// Krysser en boss av eller fra for denne uka. Gir hele det nye objektet, eller null ved ukjent spill/ugyldig input.
function applyToggle(all, games, gameId, bossId, now) {
  const reset = resetOf(games, gameId);
  const week = reset ? weekKey(now, reset) : null;
  if (!week || !validBoss(bossId)) return null;
  const next = read(all, games, now);
  const done = next[gameId]?.done || [];
  const has = done.includes(bossId);
  if (!has && done.length >= MAX_BOSSES) return null;
  const list = has ? done.filter((b) => b !== bossId) : [...done, bossId];
  if (list.length) next[gameId] = { week, done: list };
  else delete next[gameId];
  return next;
}

module.exports = { MAX_BOSSES, KEY, validBoss, resetOf, weekKey, read, applyToggle };
