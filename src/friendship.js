// Vennskapsnivå (companionship) per eid karakter, lest av skanneren (idé 119). Aldri gjettet:
// uten cover.friendship er nivået ukjent, selv om builden har en standardverdi. Testet i test/friendship.test.mjs.
import { BOND } from './games/genshin-bond.js';

export const MAX_FRIENDSHIP = BOND.max;

const GROUP = { close: 0, rest: 1, done: 2, unknown: 3 };

// builds: state.builds[game]. teams: { slot: [id|null] }. Sortert: nærmest maks først, ferdige, så ukjente;
// likt nivå: karakterer i et lag, sjeldenhet, navn.
export function friendshipRows(characters, owned, builds, teams, { enkaOf = (c) => c.enka ?? c.id, max = MAX_FRIENDSHIP, close = max - 2 } = {}) {
  if (builds?.demo === true) return [];
  // Ids are compared as strings: the game module may store owned and team ids as strings.
  const have = new Set((owned || []).map(String));
  const teamed = new Set(Object.values(teams || {}).flat().filter(Boolean).map(String));
  const rows = [];
  for (const c of characters || []) {
    if (!have.has(String(c.id))) continue;
    const b = builds?.chars?.[enkaOf(c)];
    const read = b?.cover?.friendship === true && Number.isInteger(b.friendship) && b.friendship >= 0 && b.friendship <= max;
    const level = read ? b.friendship : null;
    rows.push({
      id: c.id,
      name: c.name,
      rarity: c.rarity || 0,
      level,
      togo: level === null ? null : max - level,
      group: level === null ? 'unknown' : level >= max ? 'done' : level >= close ? 'close' : 'rest',
      inTeam: teamed.has(String(c.id)),
    });
  }
  rows.sort((a, b) => GROUP[a.group] - GROUP[b.group] || (b.level ?? 0) - (a.level ?? 0)
    || Number(b.inTeam) - Number(a.inTeam) || b.rarity - a.rarity || a.name.localeCompare(b.name));
  return rows.map(({ rarity, ...r }) => r);
}

// Opptil n karakterer fra close-nivået til maks - 1, i rekkefølgen de allerede har.
export const closest = (rows, n = 3) => (rows || []).filter((r) => r.group === 'close').slice(0, n);

const lower = (t) => t.toLowerCase();

// All words on the page, from the game's bond field. No bond: the default strings from genshin-bond.js.
export function bondText(bond) {
  const b = bond || BOND;
  const { name, level, max, close, tab } = b;
  return {
    mode: name,
    heading: name,
    sub: `${level} per character and who is closest to level ${max}.`,
    top: `Closest to level ${max}`,
    none: `No one is at level ${close} or higher yet.`,
    togo: (n) => `${n} ${n === 1 ? 'level' : 'levels'} to level ${max}`,
    hint: (character) => `Open ${character} and look at ${tab}.`,
    demo: `Demo data has no ${lower(name)} levels.`,
    noOwned: `Mark characters as owned to see ${lower(name)} levels.`,
  };
}
