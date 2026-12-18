// Delt mellom main.cjs (settings.cjs) og rendereren (src/overview.js): validering av oversiktsvalgene per spill.
//   overviewMode  { spill-id: 'compact' | 'rich' }  (spill uten oppføring bruker standard)
//   lastPage      { spill-id: 'side' | 'side/visning' }  siste side som ble besøkt i spillet
//   dismissedVersion { spill-id: '7.4' }  versjonen der Update day-blokken (#93) er lukket
const MODES = ['compact', 'rich'];
const DEFAULT_MODE = 'rich';
const MAX_GAMES = 50;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const idOk = (k) => typeof k === 'string' && k.length > 0 && k.length <= 60;
const validMode = (m) => MODES.includes(m);
const PAGE = /^[a-z0-9-]{1,30}(\/[a-z0-9-]{1,30})?$/;
const validPage = (p) => typeof p === 'string' && PAGE.test(p);
const VERSION = /^\d+\.\d+$/;
const validVersion = (v) => typeof v === 'string' && VERSION.test(v);

const mapOk = (v, ok) => isObj(v) && Object.keys(v).length <= MAX_GAMES && Object.entries(v).every(([k, x]) => idOk(k) && ok(x));
const modesOk = (v) => mapOk(v, validMode);
const lastOk = (v) => mapOk(v, validPage);
const dismissedOk = (v) => mapOk(v, validVersion);

// Ny samling med ett spill endret. null ved ugyldig input (ingenting skal lagres).
function withEntry(map, game, value, ok) {
  if (!idOk(game) || !ok(value)) return null;
  const base = isObj(map) ? map : {};
  if (base[game] === value) return base;
  if (!Object.hasOwn(base, game) && Object.keys(base).length >= MAX_GAMES) return null;
  return { ...base, [game]: value };
}
const withMode = (modes, game, mode) => withEntry(modes, game, mode, validMode);
const withLast = (last, game, page) => withEntry(last, game, page, validPage);
const withDismissed = (map, game, version) => withEntry(map, game, version, validVersion);

const SETTINGS = {
  defaults: { overviewMode: {}, lastPage: {}, dismissedVersion: {} },
  valid: { overviewMode: modesOk, lastPage: lastOk, dismissedVersion: dismissedOk },
};

module.exports = { MODES, DEFAULT_MODE, validMode, validPage, validVersion, modesOk, lastOk, dismissedOk, withMode, withLast, withDismissed, SETTINGS };
