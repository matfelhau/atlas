// Rene hjelpere over sammenslåtte builds (electron/scanner.cjs mergeBuilds) for rostertabell,
// mål, sammenligning og tidslinje. Testes i test/roster.test.mjs.
import { totalCrit } from './character.js';

const DAY = 86_400_000;

// Crit value for hele builden: 2 × CRIT Rate + CRIT DMG fra substats på alle artefakter.
export const buildCritValue = (build) => totalCrit(build?.relics);

// Hvor mange hele dager siden builden sist ble skannet, eller null hvis den aldri er skannet.
export function scanAge(build, now = Date.now()) {
  const at = build?.scanned;
  if (!at) return null;
  return Math.max(0, Math.floor((now - at) / DAY));
}

// Én rad per karakter som har en build. characters: [{ id, name, element, rarity, enka? }];
// builds er nøklet på spillets id (enka). Karakterer uten build tas ikke med.
export function rosterRows(characters, builds, { now = Date.now(), enkaOf = (c) => c.enka } = {}) {
  const rows = [];
  for (const c of characters || []) {
    const b = builds?.[enkaOf(c)];
    if (!b) continue;
    rows.push({
      id: c.id,
      name: c.name,
      element: c.element || null,
      rarity: c.rarity || null,
      level: b.level ?? null,
      cons: b.cons ?? 0,
      talents: b.talents || null,
      weapon: b.weapon?.name || null,
      refinement: b.weapon?.refinement ?? null,
      cv: buildCritValue(b),
      er: b.stats?.er ?? null,
      age: scanAge(b, now),
    });
  }
  return rows;
}

// Sorter rader på en kolonne. Tomme verdier havner alltid sist; likt sorteres på navn.
export function sortRows(rows, by = 'name', dir = 'asc') {
  const sign = dir === 'desc' ? -1 : 1;
  const val = (r) => (by === 'talents' ? (r.talents ? r.talents.reduce((a, b) => a + b, 0) : null) : r[by]);
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const ex = x === null || x === undefined;
    const ey = y === null || y === undefined;
    if (ex !== ey) return ex ? 1 : -1;
    if (!ex && x !== y) return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sign;
    return a.name.localeCompare(b.name);
  });
}
