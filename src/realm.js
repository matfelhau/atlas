import { uiDate } from './labels.js';
import shared from '../electron/realm.cjs';
import checklist from '../electron/checklist.cjs';
import { current, fullAt, format } from './stamina.js';

// Rene hjelpere for Realm currency (docs/specs/120.md). Testes i test/realm.test.mjs.
// Lagret er bare siste skanning. "Nå" regnes ut her fra trust rank-raten, og merkes alltid som anslag.
export const { cleanRealm, applyCoins, applyShop } = shared;

export const STALE = 7 * 24 * 3600e3;
export const UNKNOWN_HINT = 'Open Serenitea Pot in game to read your coins.';

const day = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export const fmtCoins = grouped;

// Bekreftet rate (coins per time) for trust rank, eller null. cfg = game.realm ({ ranks: { [rank]: { perHour } } }).
export function rateFor(cfg, rank) {
  const r = rank == null ? undefined : cfg?.ranks?.[rank]?.perHour;
  return Number.isFinite(r) && r > 0 ? r : null;
}

// Coins-kortet: { state, value, cap, exact, text, full }.
// state: 'unknown' (aldri sett), 'exact' (siste avlesning), 'estimate' (avlesning pluss hele regenererte punkter), 'stale' (eldre enn 7 dager).
// Uten bekreftet rate eller trust rank vises bare det som ble lest. value er aldri over cap. full er en fast tekst eller ''.
export function coinsNow(entry, now, cfg) {
  const ok = entry && Number.isInteger(entry.value) && Number.isInteger(entry.cap) && entry.cap > 0 && entry.value >= 0 && Number.isFinite(entry.at) && entry.at > 0;
  if (!ok) return { state: 'unknown', value: null, cap: null, exact: false, text: UNKNOWN_HINT, full: '' };
  const value = Math.min(entry.value, entry.cap);
  const seen = `Seen ${format(entry.at, now)}`;
  if (now - entry.at > STALE) {
    return { state: 'stale', value, cap: entry.cap, exact: true, text: `Last seen ${day(entry.at)}, open the teapot to refresh.`, full: '' };
  }
  const rate = rateFor(cfg, entry.rank);
  if (rate === null) {
    return { state: 'exact', value, cap: entry.cap, exact: true, text: seen, full: value >= entry.cap ? `Seen full ${day(entry.at)}` : '' };
  }
  const tick = { max: entry.cap, minutes: 60 / rate };
  const est = current(value, entry.at, now, tick);
  const t = fullAt(value, entry.at, tick);
  const full = t <= now ? `Full since ${format(t, now)}` : `Full ${format(t, now)}`;
  return { state: 'estimate', value: est, cap: entry.cap, exact: false, text: `About ${grouped(est)} now, estimate from trust rank ${entry.rank}. ${seen}.`, full };
}

// Ukens butikkrader: gyldig bare når lagret uke er denne spillukas start. Ellers 'old' (vises dempet, aldri som kjøpt eller ikke kjøpt).
export function shopRows(entry, now, reset) {
  if (!entry || !Array.isArray(entry.items)) return [];
  const week = checklist.gameWeek(now, reset);
  const fresh = week !== null && entry.week === week;
  return entry.items.map((i) => ({ name: i.name, qty: i.qty ?? null, state: !fresh ? 'old' : i.soldOut ? 'bought' : 'not' }));
}
