// Lommebokloggen (idé 124): hver gang lommeboken lagres på Pulls-siden legges en avlesning til, per spill.
// Delt mellom main (set-pulls) og renderen (src/savings.js). Ingen avhengigheter utover electron/pulls.cjs.
// Lagret form: { [gameId]: [{ at: ms, currency: int, items: int, src: 'manual' | 'scan' }] }, sortert på at.
const { MAX_WALLET } = require('./pulls.cjs');

const MAX_READINGS = 400;
const KEEP = 730; // dager
const DAY_MS = 86400000;
const REPLACE_MS = 10 * 60 * 1000; // en ny lagring innen 10 minutter erstatter forrige (skrivefeil)
const FUTURE_MS = 5 * 60 * 1000;
const SRC = ['manual', 'scan'];

const isInt = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_WALLET;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Én avlesning, eller null. Mangler currency eller items teller det som 0 når den andre er satt.
function cleanReading(raw, now) {
  if (!isObj(raw)) return null;
  const { at, currency, items, src } = raw;
  if (!Number.isFinite(at) || at <= 0 || at > now + FUTURE_MS) return null;
  if (!SRC.includes(src)) return null;
  if (currency === undefined && items === undefined) return null;
  if (currency !== undefined && !isInt(currency)) return null;
  if (items !== undefined && !isInt(items)) return null;
  return { at, currency: currency ?? 0, items: items ?? 0, src };
}

// Ren liste: ugyldige fjernes, sortert på at, eldre enn KEEP dager fjernes, de nyeste MAX_READINGS beholdes.
function cleanLog(list, now) {
  if (!Array.isArray(list)) return [];
  const min = now - KEEP * DAY_MS;
  return list
    .map((r) => cleanReading(r, now))
    .filter((r) => r && r.at >= min)
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_READINGS);
}

// Ny hel logg etter en lagring av lommeboken. Uten tall i lommeboken, eller med samme verdi som sist, uendret.
// Innen 10 minutter etter forrige avlesning erstattes den. Gir et nytt objekt ellers.
function appendReading(all, gameId, wallet, src, now) {
  const base = isObj(all) ? all : {};
  if (!isObj(wallet) || (wallet.currency === undefined && wallet.items === undefined)) return all;
  const reading = cleanReading({ at: now, currency: wallet.currency, items: wallet.items, src }, now);
  if (!reading) return all;
  const list = cleanLog(base[gameId], now);
  const last = list[list.length - 1];
  if (last && last.currency === reading.currency && last.items === reading.items) return all;
  const next = last && reading.at - last.at >= 0 && reading.at - last.at < REPLACE_MS ? [...list.slice(0, -1), reading] : [...list, reading];
  return { ...base, [gameId]: cleanLog(next, now) };
}

// Ren logg for ett spill.
const readLog = (all, gameId, now) => cleanLog(isObj(all) ? all[gameId] : null, now);

module.exports = { MAX_READINGS, KEEP, REPLACE_MS, cleanReading, cleanLog, appendReading, readLog };
