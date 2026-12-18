import { bannerId, wishStatus } from './banners.js';
import { uiDate } from './labels.js';

// mergeBuilds falls back to 1 on partial scans. Older builds have no coverage flag.
function rosterLevel(build) {
  if (build?.level === 1 && build.cover?.attributes === false) return null;
  return Number.isFinite(build?.level) ? build.level : null;
}

export function status(c, owned, builds, builtLevel) {
  if (!owned.includes(c.id)) return 'missing';
  const level = rosterLevel(builds?.[c.id]);
  if (level == null) return 'unread';
  return level >= builtLevel ? 'built' : 'owned';
}

export function cellState(cell) {
  if (cell.built.length) return 'built';
  return cell.owned.length || cell.unread.length || cell.missing.length ? 'gap' : 'none';
}

export function matrix(characters, owned, builds, roles, elements) {
  const cells = {}, unknownRole = [], byId = {};
  let noElement = 0;
  for (const [role] of roles.list) {
    cells[role] = {};
    for (const [element] of elements) {
      cells[role][element] = { state: 'none', built: [], owned: [], unread: [], missing: [] };
    }
  }
  for (const c of characters) {
    const kind = status(c, owned, builds, roles.builtLevel);
    byId[c.id] = { name: c.name, kind, level: rosterLevel(builds?.[c.id]) };
    if (!c.element) { noElement++; continue; }
    const keys = roles.of(c.id);
    if (!keys.length) unknownRole.push(c.id);
    for (const key of keys) {
      const cell = cells[key]?.[c.element];
      if (!cell) continue;
      cell[kind].push(c.id);
      cell.state = cellState(cell);
    }
  }
  return { cells, unknownRole, noElement, byId, hasOwned: owned.length > 0 };
}

const priority = ['owned', 'now', 'next', 'past', 'unknown'];
const rank = f => priority.indexOf(f.kind);
const dateOrder = f => f.kind === 'past' ? -f.at : f.at;

export function fillFor(ids, m, banners, last, now, nameOf = id => m.byId[id].name) {
  const candidates = [...new Set(ids)].filter(id => m.byId[id].kind !== 'built');
  const mine = candidates.filter(id => m.byId[id].kind !== 'missing');
  if (mine.length) {
    const [id] = mine.sort((a, b) => (m.byId[b].level ?? -1) - (m.byId[a].level ?? -1) || nameOf(a).localeCompare(nameOf(b)));
    return { kind: 'owned', id, level: m.byId[id].level };
  }
  const options = candidates.map(id => {
    const s = wishStatus(bannerId(id), banners, last, now);
    return { kind: s.kind, id, at: s.start ?? s.end, version: s.version };
  }).filter(f => f.kind !== 'unknown');
  return options.sort((a, b) => rank(a) - rank(b) || dateOrder(a) - dateOrder(b))[0] ?? { kind: 'unknown' };
}

const available = cell => [...cell.owned, ...cell.unread, ...cell.missing];

export function biggestGaps(m, roles, elements, banners, last, now, max = 6) {
  const groups = [], singles = [];
  const fill = ids => fillFor(ids, m, banners, last, now);
  const grouped = new Set();
  for (const [element] of elements) {
    const column = roles.list.map(([role]) => m.cells[role][element]);
    if (column.some(c => c.state === 'built') || !column.some(c => c.state === 'gap')) continue;
    grouped.add(element);
    groups.push({ key: element, element, role: null, fill: fill(column.flatMap(available)) });
  }
  // Stable sort keeps role order, then element order within the same fill kind.
  for (const [role] of roles.list) {
    for (const [element] of elements) {
      const cell = m.cells[role][element];
      if (grouped.has(element) || cell.state !== 'gap') continue;
      singles.push({ key: role + ':' + element, element, role, fill: fill(available(cell)) });
    }
  }
  return groups.concat(singles.sort((a, b) => rank(a.fill) - rank(b.fill))).slice(0, max);
}

export function firstCell(m, gaps) {
  const gap = gaps[0];
  if (gap?.role) return { role: gap.role, element: gap.element };
  for (const [role, row] of Object.entries(m.cells)) {
    for (const [element, cell] of Object.entries(row)) {
      if (gap ? element === gap.element && cell.state === 'gap' : cell.state === 'built') return { role, element };
    }
  }
  return null;
}

export function gapKpis(m) {
  const cells = Object.values(m.cells).flatMap(row => Object.values(row)).filter(c => c.state !== 'none');
  const filled = cells.filter(c => c.state === 'built').length;
  return { built: new Set(cells.flatMap(c => c.built)).size, gaps: cells.length - filled, filled, cells: cells.length };
}

export const gapDate = at => uiDate(at, { day: 'numeric', month: 'short' });

export function fillText(fill, name) {
  switch (fill.kind) {
    case 'owned': return fill.level == null ? name + ' is owned. Level unknown.' : name + ' is owned at level ' + fill.level + '. Not built.';
    case 'now': return name + ' is on a banner now. Ends ' + gapDate(fill.at) + '.';
    case 'next': return name + ' is on the next banner. Starts ' + gapDate(fill.at) + '.';
    case 'past': return name + ' was last on a banner ' + (fill.version ? 'in version ' + fill.version : 'on ' + gapDate(fill.at)) + '.';
    default: return 'No banner known.';
  }
}
