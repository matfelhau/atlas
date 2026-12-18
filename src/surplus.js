import { bookTier, valid } from './upgrades.js';
import { staleScan } from './roster.js';
import { uiDate } from './labels.js';

// Only direct neighbours in the same talent book series can be crafted.
export function bookConversions(materials) {
  const series = new Map();
  for (const [id, material] of Object.entries(materials || {})) {
    const name = /^(?:Teachings of|Guide to|Philosophies of) (.+)$/.exec(material?.name)?.[1];
    if (!name) continue;
    if (!series.has(name)) series.set(name, {});
    series.get(name)[bookTier(id, materials)] = id;
  }
  const pairs = [];
  for (const books of series.values()) {
    for (const tier of [1, 3]) {
      const from = books[tier], to = books[tier * 3];
      if (from && to) pairs.push({ from, to, ratio: 3 });
    }
  }
  return pairs;
}

export function surplusState(queue, details, stepCost) {
  return (queue || []).some(step => valid(step) && stepCost(step, details).unknown) ? 'unknown' : 'ok';
}

const priority = { needed: 0, optional: 1, rescan: 2 };
function compare(a, b) {
  const group = priority[a.state] - priority[b.state];
  if (group) return group;
  const amount = a.state === 'needed' ? b.toShort - a.toShort : a.state === 'optional' ? b.crafts - a.crafts : 0;
  return amount || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

// Always read the original counts. Suggested crafts never feed a second conversion.
export function surplusRows(bag, needs, materials, conversions, now = Date.now()) {
  const rows = [];
  const items = bag?.items || {};
  for (const { from: id, to, ratio } of conversions || []) {
    const source = items[id];
    if (!source || !materials?.[id] || !materials[to] || !(ratio > 0)) continue;
    const { count: have, at } = source;
    const need = needs?.[id] ?? 0;
    const left = have - need;
    if (left < ratio) continue;
    const toShort = Math.max(0, (needs?.[to] ?? 0) - (items[to]?.count ?? 0));
    const reason = bag.held?.[id] ? 'held' : staleScan(at, now) ? 'old' : null;
    const state = reason ? 'rescan' : toShort ? 'needed' : 'optional';
    rows.push({ id, name: materials[id].name, have, need, left, to, toName: materials[to].name,
      ratio, crafts: Math.floor(left / ratio), toShort, state, at, reason });
  }
  return rows.sort(compare);
}

const labels = { needed: 'Needed', optional: 'Optional', rescan: 'Scan again' };
export function surplusText(row) {
  const have = row.need ? `${row.left} of ${row.have}` : String(row.have);
  const action = row.state !== 'rescan' ? `Can make ${row.crafts} ${row.toName}`
    : row.reason === 'held' ? 'Count is unsure.'
    : `Count is from ${uiDate(row.at, { day: 'numeric', month: 'short' })}.`;
  return { have, action, chip: labels[row.state] };
}
