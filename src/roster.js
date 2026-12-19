// Rene hjelpere over sammenslåtte builds (electron/scanner.cjs mergeBuilds) for rostertabell,
// mål, sammenligning og tidslinje. Testes i test/roster.test.mjs.
import { totalCrit, setBonuses, buildFor } from './character.js';

const DAY = 86_400_000;
export const STALE_DAYS = 14;

// Om en skann er gammel nok til å vises dempet. Aldri skannet (null) regnes ikke som gammel.
export const stale = (age, limit = STALE_DAYS) => age !== null && age !== undefined && age > limit;

// Use elapsed time for freshness. Only the displayed age rounds down to whole days.
export const scanTime = (build) => Number.isFinite(build?.scanned) && build.scanned > 0 ? build.scanned : null;
export const staleScan = (at, now, days = STALE_DAYS) => at !== null && stale((now - at) / DAY, days);

// Skannealder som tekst: "Today", "1 day ago", "3 weeks ago", "2 months ago". null gir "Never".
export function ageText(age) {
  if (age === null || age === undefined) return 'Never';
  if (age < 1) return 'Today';
  const n = (v, unit) => `${v} ${unit}${v === 1 ? '' : 's'} ago`;
  if (age < 14) return n(age, 'day');
  if (age < 60) return n(Math.floor(age / 7), 'week');
  return n(Math.floor(age / 30), 'month');
}

// Settene til en build som tekst ("Golden Troupe 4", flere skilles med " + "). sets: { id: { name } }.
export function setsText(build, sets = {}) {
  const parts = setBonuses(build?.relics, sets, build?.sets).map((s) => `${s.name} ${s.pieces}`);
  return parts.join(' + ');
}

// Builds nøklet på karakterens id i stedet for spillets id. detailsOf(c) gir detaljene som bærer id-en (enka).
export function buildsByChar(characters, builds, detailsOf) {
  const out = {};
  for (const c of characters || []) {
    const b = buildFor(builds, detailsOf?.(c));
    if (b) out[c.id] = b;
  }
  return out;
}

// Crit value for hele builden: 2 × CRIT Rate + CRIT DMG fra substats på alle artefakter.
export const buildCritValue = (build) => totalCrit(build?.relics);

// Hvor mange hele dager siden builden sist ble skannet, eller null hvis den aldri er skannet.
export function scanAge(build, now = Date.now()) {
  const at = scanTime(build);
  if (!at) return null;
  return Math.max(0, Math.floor((now - at) / DAY));
}

// Én rad per karakter som har en build. characters: [{ id, name, element, rarity, enka? }];
// builds er nøklet på spillets id (enka). Karakterer uten build tas ikke med.
export function rosterRows(characters, builds, { now = Date.now(), enkaOf = (c) => c.enka, sets = {} } = {}) {
  const rows = [];
  for (const c of characters || []) {
    const b = builds?.[enkaOf(c)];
    if (!b) continue;
    // mergeBuilds fyller inn Lv. 1 og C0 når skanningen ikke leste dem. cover sier hva som faktisk er lest.
    const noLevel = b.cover?.attributes === false && (b.level == null || b.level === 1);
    const noCons = b.cover?.cons === false && !b.cons;
    rows.push({
      id: c.id,
      name: c.name,
      element: c.element || null,
      rarity: c.rarity || null,
      level: noLevel ? null : b.level ?? null,
      cons: noCons ? null : b.cons ?? 0,
      talents: b.talents || null,
      weapon: b.weapon?.name || null,
      refinement: b.weapon?.refinement ?? null,
      sets: setsText(b, sets),
      cv: buildCritValue(b),
      er: b.stats?.er ?? null,
      age: scanAge(b, now),
      stale: staleScan(scanTime(b), now),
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
