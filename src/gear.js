import shared from '../electron/gear.cjs';

// Rene hjelpere for Gear › Artifacts: hvem en nyskannet artefakt passer til (docs/specs/130.md). Testes i test/gear.test.mjs.
// builds er nøklet på karakterens id: { [id]: { relics: [{ slot, set, ... }], sets? } }.
export const { cleanGear, applyGear, signature } = shared;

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
