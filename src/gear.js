import shared from '../electron/gear.cjs';

// Rene hjelpere for Gear › Artifacts: hvem en nyskannet artefakt passer til (docs/specs/130.md). Testes i test/gear.test.mjs.
// builds er nøklet på karakterens id: { [id]: { relics: [{ slot, set, ... }], sets? } }.
export const { cleanWeapon, cleanGear, applyGear, signature } = shared;

// Målstat -> artefaktens stat. Prosent-ATK/HP/DEF har ingen plass her: de har ingen grunnstat å regne mot.
const PROP = {
  cr: 'FIGHT_PROP_CRITICAL', cd: 'FIGHT_PROP_CRITICAL_HURT', er: 'FIGHT_PROP_CHARGE_EFFICIENCY', em: 'FIGHT_PROP_ELEMENT_MASTERY',
  atk: 'FIGHT_PROP_ATTACK', hp: 'FIGHT_PROP_HP', def: 'FIGHT_PROP_DEFENSE',
};
export const NOT_SCORED = 'Percent ATK, HP and DEF are not scored.';
const SLOT_NAME = { flower: 'Flower', plume: 'Plume', sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' };
export const slotName = (slot) => SLOT_NAME[slot] || '';

const clamp = (n) => Math.max(-1, Math.min(1, n));

// Hva artefakten gir av en målstat (hovedstat + substats). Ingen artefakt, eller en stat som ikke telles, gir 0.
export function slotValue(relic, statKey) {
  const prop = PROP[statKey];
  if (!relic || !prop) return 0;
  let sum = relic.main?.prop === prop ? relic.main.value : 0;
  for (const s of relic.subs || []) if (s.prop === prop) sum += s.value;
  return sum;
}

// Poengsum for én karakter: snittet av (ny verdi minus nåværende verdi) / min over målstatene med min, hver klemt til -1..1, ganger 100.
// counted er antall målstater som telte; uten noen er score 0.
export function fitScore(relic, current, targets) {
  let total = 0, counted = 0;
  for (const [key, t] of Object.entries(targets || {})) {
    if (!PROP[key] || !(t?.min > 0)) continue;
    total += clamp((slotValue(relic, key) - slotValue(current, key)) / t.min);
    counted++;
  }
  return { score: counted ? Math.round((total / counted) * 100) || 0 : 0, counted };
}

// Settet karakteren har fire deler av (fra build.sets eller fra delene), ellers null.
export function fourPiece(build) {
  const fromSets = (build?.sets || []).find((s) => s.pieces >= 4);
  if (fromSets) return fromSets.id;
  const count = {};
  for (const r of build?.relics || []) if (r.set != null) count[r.set] = (count[r.set] || 0) + 1;
  const hit = Object.keys(count).find((k) => count[k] >= 4);
  return hit === undefined ? null : Number(hit);
}

const pieceIn = (build, slot) => (build?.relics || []).find((r) => r.slot === slot) || null;

// Rangerer eide karakterer med minst ett mål. Gir [{ char, score, label, kind, counted }], beste først (poeng, så navn), maks limit.
// Karakterer uten kjente deler (score null) kommer sist. targetsFor(id) gir { stat: { min, max } }.
export function rankFits(relic, builds, owned, targetsFor, limit = 3, nameOf = (id) => id) {
  if (!relic) return [];
  const rows = [];
  for (const char of new Set(owned || [])) {
    const targets = targetsFor(char) || {};
    if (!Object.keys(targets).length) continue;
    const build = builds?.[char];
    if (!build?.relics?.length) { rows.push({ char, score: null, label: 'Not scanned', kind: 'unscanned', counted: 0 }); continue; }
    const current = pieceIn(build, relic.slot);
    const { score, counted } = fitScore(relic, current, targets);
    const four = fourPiece(build);
    let label, kind;
    if (current && signature(current) === signature(relic)) [label, kind] = ['Wears it now', 'wears'];
    else if (four !== null && relic.set != null && relic.set !== four) [label, kind] = ['Wrong set', 'wrong-set'];
    else if (score > 0) [label, kind] = [`Upgrade of ${score} points`, 'upgrade'];
    else [label, kind] = ['No gain', 'none'];
    rows.push({ char, score, label, kind, counted });
  }
  rows.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || nameOf(a.char).localeCompare(nameOf(b.char)));
  return rows.slice(0, limit);
}

// Hvem som har artefakten nå: { owner, known }. Et merke fra brukeren vinner. Ellers er det karakteren den ble lest på,
// så lenge hennes del i den slotten fortsatt er den samme; ellers er eieren ukjent.
export function ownerStatus(last, builds) {
  if (!last?.relic) return { owner: null, known: false };
  if (last.owner) return { owner: last.owner, known: true };
  const piece = last.char ? pieceIn(builds?.[last.char], last.relic.slot) : null;
  if (piece && signature(piece) === signature(last.relic)) return { owner: last.char, known: true };
  return { owner: null, known: false };
}

const HALVES = [['abyssA', 1, 'first'], ['abyssB', 2, 'second']];

// Bruker eieren artefakten i et av Abyss-lagene, og står den som skal få den også i et av dem? Gir { team, half } for eierens lag, ellers null.
// Ukjent eier, eller at eieren selv er den rangerte, gir aldri en advarsel.
export function teamConflict(fitChar, owner, teams) {
  if (!fitChar || !owner || fitChar === owner) return null;
  const inTeam = (key, c) => (teams?.[key] || []).includes(c);
  if (!HALVES.some(([key]) => inTeam(key, fitChar))) return null;
  const mine = HALVES.find(([key]) => inTeam(key, owner));
  return mine ? { team: mine[1], half: mine[2] } : null;
}

// Linjen under den rangerte karakteren.
export const conflictText = (ownerName, c) => `${ownerName} uses it in team ${c.team}, Spiral Abyss ${c.half} half`;

// Teamlinjer for "Your Abyss teams": [{ team, half, ids }].
export const abyssTeams = (teams) => HALVES.map(([key, team, half]) => ({ team, half, ids: (teams?.[key] || []).filter(Boolean) }));

// Demo is selected separately for builds and gear. Show only one source in a collection.
export function collectionSources(builds, weapons = []) {
  const saved = weapons.filter(w => !w.id.startsWith('demo-'));
  if (!builds?.demo) return { builds, weapons: saved };
  return saved.length ? { builds: null, weapons: saved } : { builds, weapons };
}

export function weaponRows(stored = [], builds, details, nameOf = id => id) {
  const rows = [];
  const matched = new Set();
  function add(w, char) {
    const info = details?.weapons?.[w.weapon];
    rows.push({ key: char ? 'char-' + char : 'item-' + w.id, id: w.id ?? null, weapon: w.weapon,
      name: info?.name ?? 'Unknown weapon', rarity: info?.rarity ?? null, icon: info?.icon ?? null,
      refinement: w.refinement, level: w.level, char, charName: char ? nameOf(char) : null, stored: !char });
  }
  for (const [char, build] of Object.entries(builds || {})) {
    const weapon = build?.weapon;
    if (!weapon) continue;
    const w = { weapon: weapon.id, level: weapon.level ?? null, refinement: weapon.refinement ?? null };
    const copy = stored.find(x => !matched.has(x.id) && shared.sameWeapon(x, w));
    if (copy) matched.add(copy.id);
    add(w, char);
  }
  for (const w of stored) if (!matched.has(w.id)) add(w, null);
  return rows;
}

export const sortWeapons = rows => [...rows].sort((a, b) =>
  b.rarity - a.rarity || b.level - a.level || a.name.localeCompare(b.name));

export function filterWeapons(rows, filter) {
  if (filter === 'equipped') return rows.filter(r => r.char);
  if (filter === 'unused') return rows.filter(r => !r.char);
  if (filter === 'five') return rows.filter(r => r.rarity === 5);
  return rows;
}

export function weaponStats(rows) {
  const unused = filterWeapons(rows, 'unused');
  return { known: rows.length, equipped: rows.length - unused.length, unused: unused.length,
    unusedFive: filterWeapons(unused, 'five').length };
}

// Demo copies never enter IPC. Owner changes keep their existing optimistic update.
// Real weapon changes wait for main's IDs, including the first add over sample rows.
export function planGearChange(state, gameId, value) {
  const action = shared.rendererAction(state.games, gameId, value);
  if (!action) return null;
  const id = action === 'editWeapon' ? value.editWeapon.id : value.removeWeapon;
  const demo = id?.startsWith('demo-');
  if (action !== 'owner' && !demo) return { persist: true, gear: null };
  const gear = applyGear(state.gear, [gameId], gameId, value, state.owned?.[gameId]);
  return gear && { persist: !demo, gear };
}

export function withSavedWeapons(state, gameId, weapons) {
  if (!Array.isArray(weapons)) return state;
  const entry = { ...state.gear?.[gameId], weapons };
  return { ...state, gear: { ...state.gear, [gameId]: entry } };
}
