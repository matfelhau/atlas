// Vennskapsnivå (companionship) per eid karakter, lest av skanneren (idé 119). Aldri gjettet:
// uten cover.friendship er nivået ukjent, selv om builden har en standardverdi. Testet i test/friendship.test.mjs.
export const MAX_FRIENDSHIP = 10;

const GROUP = { close: 0, rest: 1, done: 2, unknown: 3 };

// builds: state.builds[game]. teams: { slot: [id|null] }. Sortert: nærmest 10 først, ferdige, så ukjente;
// likt nivå: karakterer i et lag, sjeldenhet, navn.
export function friendshipRows(characters, owned, builds, teams, { enkaOf = (c) => c.enka } = {}) {
  if (!builds || builds.demo === true) return [];
  const have = new Set(owned || []);
  const teamed = new Set(Object.values(teams || {}).flat().filter(Boolean));
  const rows = [];
  for (const c of characters || []) {
    if (!have.has(c.id)) continue;
    const b = builds.chars?.[enkaOf(c)];
    const read = b?.cover?.friendship === true && Number.isInteger(b.friendship) && b.friendship >= 0 && b.friendship <= MAX_FRIENDSHIP;
    const level = read ? b.friendship : null;
    rows.push({
      id: c.id,
      name: c.name,
      rarity: c.rarity || 0,
      level,
      togo: level === null ? null : MAX_FRIENDSHIP - level,
      group: level === null ? 'unknown' : level >= MAX_FRIENDSHIP ? 'done' : level >= 8 ? 'close' : 'rest',
      inTeam: teamed.has(c.id),
    });
  }
  rows.sort((a, b) => GROUP[a.group] - GROUP[b.group] || (b.level ?? 0) - (a.level ?? 0)
    || Number(b.inTeam) - Number(a.inTeam) || b.rarity - a.rarity || a.name.localeCompare(b.name));
  return rows.map(({ rarity, ...r }) => r);
}

// Opptil n karakterer på nivå 8 eller 9, i rekkefølgen de allerede har.
export const closest = (rows, n = 3) => (rows || []).filter((r) => r.group === 'close').slice(0, n);
