import shared from '../electron/bag.cjs';
import { groupBySource } from './sharedFarming.js';

// Rene hjelpere for Progress › Plan › Bag (docs/specs/99.md). Testes i test/bag.test.mjs.
export const { cleanBag, applyRead, setCount, MAX_ITEMS, MAX_COUNT } = shared;

// Behov per materiale fra oppgraderingskøen: { [materialId]: need }. EXP og Mora er ikke med.
export function needByMaterial(queue, details) {
  const out = {};
  for (const g of groupBySource(queue, details)) {
    for (const { materialId, need } of g.items) {
      if (materialId === 'exp') continue;
      out[materialId] = (out[materialId] || 0) + need;
    }
  }
  return out;
}

const levelOf = (item) => (!item ? null : item.src === 'manual' ? 'typed' : item.conf === null ? 'unrated' : item.conf >= 85 ? 'high' : 'medium');
const nameOf = (details, id) => details?.materials?.[id]?.name || `Material ${id}`;

// Radene i tabellen. bag: { items, held } for ett spill. Gir ett rad per materiale som er lest, holdt eller trengt.
// Rekkefølge: mangler (størst mangel først), holdte verdier, trengte uten tall, resten etter navn.
export function rows(bag, needs, details) {
  const items = bag?.items || {};
  const held = bag?.held || {};
  const need = needs || {};
  const ids = new Set([...Object.keys(items), ...Object.keys(held), ...Object.keys(need).filter((id) => need[id] > 0)]);
  const out = [...ids].map((id) => {
    const item = items[id] || null;
    const have = item ? item.count : null;
    const n = need[id] > 0 ? need[id] : 0;
    const state = have === null ? 'not-read' : n === 0 ? 'not-needed' : have < n ? 'short' : 'enough';
    return {
      id, name: nameOf(details, id), have, need: n, short: state === 'short' ? n - have : 0, state,
      level: levelOf(item), at: item ? item.at : null, held: held[id] || null,
    };
  });
  const group = (r) => (r.state === 'short' ? 0 : r.held ? 1 : r.state === 'not-read' && r.need > 0 ? 2 : 3);
  return out.sort((a, b) => group(a) - group(b) || (group(a) === 0 ? b.short - a.short : 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function kpis(list) {
  return {
    items: list.filter((r) => r.have !== null).length,
    short: list.filter((r) => r.state === 'short').length,
    check: list.filter((r) => r.held).length,
  };
}

// Tallet Shared farming viser under en gruppe: { count, at } eller null. Holdte verdier og uleste materialer gir null.
export function bagHint(bag, materialId) {
  const item = bag?.items?.[materialId];
  return item ? { count: item.count, at: item.at } : null;
}
