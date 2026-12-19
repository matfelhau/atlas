// Hvilke eide karakterer som er skannet helt, delvis eller ikke (idé 75, og friendship-trinnet til 119).
// Dekningen kommer fra den rå skannposten (`cover` i electron/scanner.cjs mergeBuilds), aldri fra
// standardverdiene (nivå 1, cons 0). Rene funksjoner, testet i test/scan-roster.test.mjs.
import { scanTime, staleScan } from './roster.js';

export const STEPS = [
  { key: 'attributes', tab: 'Attributes' },
  { key: 'weapon', tab: 'Weapon' },
  { key: 'artifacts', tab: 'Artifacts' },
  { key: 'talents', tab: 'Talents' },
  { key: 'cons', tab: 'Constellation' },
];
export const FRIENDSHIP_STEP = { key: 'friendship', tab: 'Profile' };

const RANK = { partial: 0, none: 1, complete: 2 };

// builds: state.builds[game] ({ chars: { [enka]: build }, demo? }). Demo-builds har ingen dekning: ingen rader.
// Uten builds er eide karakterer likevel eid, men ikke skannet (state 'none').
// Rekkefølge: Partial (færrest manglende først), Not scanned, Complete; likt: sjeldenhet, så navn.
export function rosterStatus(characters, owned, builds, { now = Date.now(), enkaOf = (c) => c.enka, withFriendship = false, bondTab = FRIENDSHIP_STEP.tab } = {}) {
  if (builds?.demo === true) return [];
  const have = new Set((owned || []).map(String));
  const steps = withFriendship ? [...STEPS, { ...FRIENDSHIP_STEP, tab: bondTab }] : STEPS;
  const rows = [];
  for (const c of characters || []) {
    if (!have.has(String(c.id))) continue;
    const b = builds?.chars?.[enkaOf(c)];
    const cover = b?.cover || {};
    const done = steps.filter((s) => cover[s.key] === true).map((s) => s.key);
    const missing = steps.filter((s) => cover[s.key] !== true).map((s) => s.key);
    const scanned = scanTime(b);
    rows.push({
      id: c.id,
      name: c.name,
      rarity: c.rarity || 0,
      state: !missing.length ? 'complete' : done.length ? 'partial' : 'none',
      done,
      missing,
      hand: (cover.hand || []).filter((k) => done.includes(k)),
      scanned,
      stale: staleScan(scanned, now),
    });
  }
  rows.sort((a, b) => RANK[a.state] - RANK[b.state]
    || (a.state === 'partial' ? a.missing.length - b.missing.length : 0)
    || b.rarity - a.rarity || a.name.localeCompare(b.name));
  return rows.map(({ rarity, ...r }) => r);
}

const tabOf = (key, bondTab) => (key === FRIENDSHIP_STEP.key ? bondTab : STEPS.find((s) => s.key === key).tab);

// Første karakter som ikke er ferdig, med fanene som mangler. null når alt er skannet (eller listen er tom).
export function nextUp(rows, bondTab = FRIENDSHIP_STEP.tab) {
  const r = (rows || []).find((x) => x.state !== 'complete');
  return r ? { id: r.id, name: r.name, tabs: r.missing.map((k) => tabOf(k, bondTab)) } : null;
}

export function tally(rows) {
  const t = { complete: 0, partial: 0, none: 0, total: 0 };
  for (const r of rows || []) { t[r.state]++; t.total++; }
  return t;
}

// "Attributes, Weapon and Talents"
export const tabList = (tabs) => (tabs.length < 2 ? tabs.join('') : `${tabs.slice(0, -1).join(', ')} and ${tabs[tabs.length - 1]}`);
