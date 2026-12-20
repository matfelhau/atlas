// Side menu: closed sections per menu (a game id or "insights"). Shared by main (settings) and renderer.
const MAX_MENUS = 60;
const MAX_KEYS = 12;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const keyOk = (k) => typeof k === 'string' && /^[a-z0-9-]{1,30}$/.test(k);
const idOk = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 60;
const keysOk = (keys) => Array.isArray(keys) && keys.length <= MAX_KEYS && new Set(keys).size === keys.length && keys.every(keyOk);

function closedOk(map) {
  return isObj(map) && Object.keys(map).length <= MAX_MENUS && Object.entries(map).every(([id, keys]) => idOk(id) && keysOk(keys));
}

// New map with the closed keys of one menu replaced. The same map when nothing changed.
// null when id or keys are invalid or the map is full (nothing should be stored).
function withClosed(map, id, keys) {
  if (!idOk(id) || !keysOk(keys)) return null;
  const base = isObj(map) ? map : {};
  const has = Object.hasOwn(base, id);
  if (!keys.length) {
    if (!has) return base;
    const { [id]: _drop, ...rest } = base;
    return rest;
  }
  if (has && Array.isArray(base[id]) && base[id].length === keys.length && base[id].every((k, i) => k === keys[i])) return base;
  if (!has && Object.keys(base).length >= MAX_MENUS) return null;
  return { ...base, [id]: [...keys] };
}

const SETTINGS = { defaults: { menuClosed: {} }, valid: { menuClosed: closedOk } };

module.exports = { MAX_MENUS, MAX_KEYS, keyOk, keysOk, closedOk, withClosed, SETTINGS };
