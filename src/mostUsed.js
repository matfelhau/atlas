import { cleanTeams } from './teams.js';
import { parseDay } from './time.js';

export const BUILT_LEVEL = 80;
export const PERIODS = ['7D', '30D', '90D', 'All'];

function tally(slots) {
  const counts = new Map();
  let total = 0;
  for (const slot of slots) {
    if (!Array.isArray(slot)) continue;
    const members = new Set(slot.filter(id => typeof id === 'string' && id));
    if (!members.size) continue;
    total++;
    for (const id of members) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return { total, counts: Object.fromEntries(counts) };
}

export function tallyTeams(teams, keys, known) {
  return tally(Object.values(cleanTeams(teams, keys, known)));
}

export function builtIds(byId, min = BUILT_LEVEL) {
  return new Set(Object.keys(byId || {}).filter(id => Number.isFinite(byId[id]?.level) && byId[id].level >= min));
}

export function rank({ total, counts }, characters, owned, built) {
  const mine = new Set(owned);
  const rows = [];
  for (const { id, name } of characters) {
    const count = Object.hasOwn(counts, id) ? counts[id] : 0;
    if (!count && !(mine.has(id) && built.has(id))) continue;
    rows.push({ id, name, count, total, share: total ? Math.round(count * 100 / total) : 0, bench: count === 0 });
  }
  return rows.sort((a, b) => Number(a.bench) - Number(b.bench) || b.share - a.share || a.name.localeCompare(b.name, 'en'));
}

export function reasonText(row, source) {
  if (row.bench) return 'Level ' + row.level + (source === 'play' ? ', not seen in the party' : ', not in any team');
  const count = row.count + ' of ' + row.total;
  if (source === 'play') return 'In party in ' + count + (row.total === 1 ? ' read' : ' reads');
  const kind = source === 'teams' ? ' saved' : ' endgame';
  return 'In ' + count + kind + (row.total === 1 ? ' team' : ' teams');
}

// Pure readers only. The live page offers Teams until the scanner sources are ready.
export function defaultSource(available, has) {
  return ['play', 'endgame', 'teams'].find(key => available.includes(key) && has[key]) || 'teams';
}

export function periodRange(period, now = Date.now()) {
  const d = new Date(now);
  const midnight = offset => +new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset);
  return { from: period === 'All' ? null : midnight(1 - parseInt(period, 10)), to: midnight(1) };
}

const inside = (at, from, to) => Number.isFinite(at) && (from === null || at >= from) && at < to;

export function tallyEndgame(runs, from, to) {
  return tally((runs || []).filter(run => inside(run?.at, from, to)).flatMap(run => Object.values(run.teams || {})));
}

export function tallyParty(days, from, to) {
  let total = 0;
  const counts = new Map();
  for (const [day, read] of Object.entries(days || {})) {
    if (!inside(parseDay(day), from, to) || !Number.isInteger(read?.n) || read.n <= 0) continue;
    total += read.n;
    for (const [id, n] of Object.entries(read.chars || {})) {
      if (Number.isInteger(n) && n > 0 && n <= read.n) counts.set(id, (counts.get(id) || 0) + n);
    }
  }
  return { total, counts: Object.fromEntries(counts) };
}
