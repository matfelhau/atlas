// Delt mellom main.cjs (settings.cjs) og rendereren (src/layout.js): validering av Home-oppsettet.
//   homeLayout  { today: [{ id, size, hidden }], week: [...] }  (fane uten oppføring bruker standardoppsettet)
// Ukjente widget-id-er avvises ikke her (en eldre versjon kan ha lagret dem); src/layout.js dropper dem når oppsettet leses.
const SIZES = ['S', 'M', 'L'];
const TABS = ['today', 'week'];
const MAX_ENTRIES = 30;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const idOk = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,40}$/.test(id);
const entryOk = (e) => isObj(e) && idOk(e.id) && SIZES.includes(e.size) && typeof e.hidden === 'boolean';
const listOk = (l) => Array.isArray(l) && l.length <= MAX_ENTRIES && l.every(entryOk) && new Set(l.map((e) => e.id)).size === l.length;
const layoutOk = (v) => isObj(v) && Object.entries(v).every(([tab, list]) => TABS.includes(tab) && listOk(list));

const SETTINGS = {
  defaults: { homeLayout: {} },
  valid: { homeLayout: layoutOk },
};

module.exports = { SIZES, TABS, MAX_ENTRIES, entryOk, listOk, layoutOk, SETTINGS };
