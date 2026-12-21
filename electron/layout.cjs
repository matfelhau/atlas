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

// Widgets that were merged into one: { tab: { newId: [oldIds] } }. Each idea that merges widgets adds one line here.
// migrateList below is the only code that reads it, so a merge needs no other change to saved layouts.
const MERGED = {
  today: {
    coming: ['next24'],
    'today-list': ['streak-warning', 'round', 'checklist'],
  },
};

const RANK = { S: 0, M: 1, L: 2 };
const idOf = (e) => (isObj(e) && typeof e.id === 'string' ? e.id : null);

// Merge one group. Without an old id in the list the same list comes back.
// The merged entry takes the place of the first member that is shown (the first member when all are hidden),
// is hidden only when every member is hidden, and gets the largest size among the shown members (all members when none is shown).
function mergeGroup(list, target, olds) {
  if (!list.some((e) => olds.includes(idOf(e)))) return list;
  const members = list.filter((e) => idOf(e) === target || olds.includes(idOf(e)));
  const shown = members.filter((e) => !(isObj(e) && e.hidden === true));
  const pool = shown.length ? shown : members;
  const sizes = pool.map((e) => e.size).filter((s) => SIZES.includes(s));
  const size = sizes.length ? sizes.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : undefined;
  const merged = { id: target, ...(size ? { size } : {}), hidden: shown.length === 0 };
  const anchor = pool[0];
  const out = [];
  for (const e of list) {
    if (e === anchor) out.push(merged);
    else if (!members.includes(e)) out.push(e);
  }
  return out;
}

// Saved layout list for a tab, with merged widgets replaced by their new id. Pure: reading never writes.
// A value that is not a list, and a tab without merges, come back unchanged.
function migrateList(tab, list) {
  const groups = MERGED[tab];
  if (!Array.isArray(list) || !groups) return list;
  return Object.entries(groups).reduce((l, [target, olds]) => mergeGroup(l, target, olds), list);
}

const SETTINGS = {
  defaults: { homeLayout: {} },
  valid: { homeLayout: layoutOk },
};

module.exports = { SIZES, TABS, MAX_ENTRIES, MERGED, migrateList, entryOk, listOk, layoutOk, SETTINGS };
