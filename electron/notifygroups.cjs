// Bell filter groups (spec 126). A `.seg` holds at most six choices, so the bell filters are groups of notification
// types, not one filter per type. A new notification type joins ONE existing group here and never adds a filter.
// Pure and shared: src/inbox.js builds FILTERS from this, tests check it against TYPES in electron/notify.cjs.
// Grouping only changes the bell. Settings › Notifications keeps one row per type (TYPE_INFO in notify.cjs).

const MAX_FILTERS = 6;

// [filter id, label, types]. The All filter has types null and is always first.
const GROUPS = [
  ['all', 'All', null],
  ['play', 'Play', ['session', 'stamina']],
  ['resets', 'Resets', ['reset', 'cooldown', 'checkin']],
  ['versions', 'Versions', ['wish', 'version', 'events']],
  ['scanner', 'Scanner', ['scan', 'check']],
];

// A group may name a type that is not in notify.cjs TYPES yet (checkin, spec 129): the group is ready for the spec that adds it.
const ids = () => GROUPS.map(([id]) => id);

// Filter id for a notification type, or null when the type is in no group.
function groupOf(type, groups = GROUPS) {
  const g = groups.find(([, , types]) => Array.isArray(types) && types.includes(type));
  return g ? g[0] : null;
}

// Does an item of this type show under this filter? Unknown filter ids behave like All.
function matches(filter, type, groups = GROUPS) {
  const g = groups.find(([id]) => id === filter);
  if (!g || g[2] === null) return true;
  return g[2].includes(type);
}

// Problems in a group table against the real list of types: [] when it is valid.
// Rules: at most MAX_FILTERS filters, the first is All (types null), unique ids, every type is in exactly one group.
function problems(types, groups = GROUPS) {
  const out = [];
  if (groups.length > MAX_FILTERS) out.push(`more than ${MAX_FILTERS} filters`);
  if (!groups.length || groups[0][0] !== 'all' || groups[0][2] !== null) out.push('the first filter must be All with types null');
  if (new Set(groups.map(([id]) => id)).size !== groups.length) out.push('filter ids must be unique');
  for (const t of types) {
    const n = groups.filter(([, , list]) => Array.isArray(list) && list.includes(t)).length;
    if (n !== 1) out.push(`type ${t} is in ${n} groups`);
  }
  return out;
}

module.exports = { GROUPS, MAX_FILTERS, groupOf, matches, problems, ids };
