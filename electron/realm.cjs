// Realm currency (Genshin › Play › Today): siste leste coins og ukens butikkvarer fra teapot-skjermene.
// Delt mellom main (skanneren) og renderer (src/realm.js), så validering finnes ett sted. Testes i test/realm-store.test.cjs.
// Lagret form (store-nøkkel "realm"):
//   { [spillId]: { coins: { value, cap, rank: number|null, at }, shop: { week: 'YYYY-MM-DD', items: [{ name, qty, soldOut }], at } } }
// Bare siste skanning lagres. Verdien nå regnes ut i src/realm.js, aldri lagret.
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const int = (v) => Number.isInteger(v);
const SKEW = 5 * 60_000; // litt klokkeavvik er greit, men ikke avlesninger fra fremtiden
const MAX_ITEMS = 40;
const MAX_NAME = 80;
const WEEK = /^\d{4}-\d{2}-\d{2}$/;

const okAt = (at, now) => num(at) && at > 0 && at <= now + SKEW;

function cleanCoins(raw, now) {
  if (!plain(raw) || !int(raw.value) || !int(raw.cap) || raw.cap <= 0 || raw.value < 0 || raw.value > raw.cap) return null;
  if (!okAt(raw.at, now)) return null;
  const rank = raw.rank == null ? null : raw.rank;
  if (rank !== null && !(int(rank) && rank >= 1 && rank <= 99)) return null;
  return { value: raw.value, cap: raw.cap, rank, at: Math.round(raw.at) };
}

function cleanItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS) return null;
  const out = [];
  for (const i of items) {
    if (!plain(i) || typeof i.name !== 'string' || !i.name.trim() || i.name.length > MAX_NAME) return null;
    if (!(i.qty === null || i.qty === undefined || (int(i.qty) && i.qty >= 0)) || typeof i.soldOut !== 'boolean') return null;
    out.push({ name: i.name.trim(), qty: i.qty ?? null, soldOut: i.soldOut });
  }
  return out;
}

function cleanShop(raw, now) {
  if (!plain(raw) || typeof raw.week !== 'string' || !WEEK.test(raw.week) || !okAt(raw.at, now)) return null;
  const items = cleanItems(raw.items);
  return items ? { week: raw.week, items, at: Math.round(raw.at) } : null;
}

// Hele lagrede data. Ugyldige deler droppes; et spill uten gyldige deler forsvinner.
function cleanRealm(raw, now = Date.now()) {
  const out = {};
  if (!plain(raw)) return out;
  for (const [gameId, e] of Object.entries(raw)) {
    if (!gameId || !plain(e)) continue;
    const coins = cleanCoins(e.coins, now);
    const shop = cleanShop(e.shop, now);
    if (!coins && !shop) continue;
    out[gameId] = { ...(coins ? { coins } : {}), ...(shop ? { shop } : {}) };
  }
  return out;
}

// Ny coins-avlesning { value, cap, rank } erstatter forrige. En lavere verdi enn beregnet er gyldig (du hentet coins).
// Gir hele det nye objektet, eller null ved ugyldig spill eller verdi. Endrer ikke input.
function applyCoins(all, gameId, reading, now = Date.now()) {
  if (typeof gameId !== 'string' || !gameId || !plain(reading)) return null;
  const coins = cleanCoins({ ...reading, at: now }, now);
  if (!coins) return null;
  const base = cleanRealm(all, now);
  return { ...base, [gameId]: { ...(base[gameId] || {}), coins } };
}

// Ny butikkliste for uka `week` erstatter forrige uke helt. Null ved ugyldig input.
function applyShop(all, gameId, items, week, now = Date.now()) {
  if (typeof gameId !== 'string' || !gameId) return null;
  const shop = cleanShop({ week, items, at: now }, now);
  if (!shop) return null;
  const base = cleanRealm(all, now);
  return { ...base, [gameId]: { ...(base[gameId] || {}), shop } };
}

module.exports = { cleanRealm, applyCoins, applyShop, MAX_ITEMS };
