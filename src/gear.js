import { propName } from './character.js';
import shared from '../electron/gear.cjs';
import defaultGear from './games/genshin-gear.js';
import checklist from '../electron/checklist.cjs';
import parse from '../electron/scan-parse.cjs';

// Rene hjelpere for Gear › Artifacts: hvem en nyskannet artefakt passer til (docs/specs/130.md). Testes i test/gear.test.mjs.
// builds er nøklet på karakterens id: { [id]: { relics: [{ slot, set, ... }], sets? } }.
export const { cleanWeapon, cleanGear, applyGear, signature, pieceId } = shared;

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

// One owner state per piece, shared by the scan card and the inventory table so they cannot disagree.
// piece: { relic, char (character it was read on), owner (confirmed "Mark as", or null) }. Gives { owner, known, uncertain }:
// owner is a character id or null; known is false for "Unknown owner"; uncertain means we cannot tell whether the piece
// is free (never Fodder, never removable). known with no owner means nobody wears it.
// Three states: known owner, confirmed unused (known, no owner, not uncertain) and unknown (uncertain). Only confirmed unused
// may be Remove or Fodder.
// A confirmed owner is trusted only when no build contradicts it: another build wearing the piece, the owner's own
// same slot holding another piece, or the character it was read on now holding another piece in that slot.
export function pieceOwner(piece, allBuilds, gearDemo, sample = gearDemo?.last) {
  const builds = artifactBuilds(allBuilds, gearDemo, sample);
  const relic = piece?.relic;
  const sig = relic ? signature(relic) : null;
  if (!sig) return { owner: null, known: false, uncertain: true };
  const wearers = Object.entries(builds || {}).filter(([, b]) => (b?.relics || []).some((r) => signature(r) === sig)).map(([c]) => c);
  const other = (char) => { const mine = char ? pieceIn(builds?.[char], relic.slot) : null; return !!mine && signature(mine) !== sig; };
  if (piece.owner) {
    const clash = wearers.some((c) => c !== piece.owner) || other(piece.owner) || (!!piece.char && piece.char !== piece.owner && other(piece.char));
    return clash ? { owner: null, known: false, uncertain: true } : { owner: piece.owner, known: true, uncertain: false };
  }
  // Two builds hold the same signature: no unique owner, so never pick one by order.
  if (wearers.length > 1) return { owner: null, known: false, uncertain: true };
  if (wearers.length) return { owner: wearers[0], known: true, uncertain: false };
  // Confirmed unused: no build holds it and nothing contradicts that. A piece read on a character screen is contradicted
  // once that character no longer wears it (moved on, or no build loaded to tell), so we do not know who has it: unknown.
  return piece.char || piece.unknown ? { owner: null, known: false, uncertain: true } : { owner: null, known: true, uncertain: false };
}

export function ownerStatus(last, builds) {
  if (!last?.relic) return { owner: null, known: false };
  const { owner, known } = pieceOwner(last, builds);
  // A piece nobody wears still shows no owner on the card.
  return { owner, known: known && !!owner };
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
  if (builds && !builds.demo) return { builds, weapons: saved };
  return saved.length ? { builds: null, weapons: saved } : { builds, weapons };
}

export const gearWords = mod => mod?.gear ?? defaultGear;
export const rarityText = (words, n) => n == null ? 'Unknown' : words.rarity?.[n] ?? `${n}-star`;
export const rankText = (words, n) => n == null ? 'Unknown' : `${words.weapon.rankShort}${n}`;

const capitalize = text => text[0].toUpperCase() + text.slice(1);

export function weaponLabels(words) {
  const { one, many, title, rank } = words.weapon;
  const five = rarityText(words, 5);
  return {
    known: `${capitalize(many)} known`, equipped: 'Equipped', unused: 'Unused', unusedFive: `Unused ${five}`,
    title, sorted: 'Sorted by rarity', all: 'All', five,
    weapon: capitalize(one), rarity: 'Rarity', rank, lv: 'Lv.', level: 'Level', usedBy: 'Used by',
    actions: 'Actions', add: `Add ${one}`, edit: 'Edit', remove: 'Remove', save: 'Save', cancel: 'Cancel',
    unknown: 'Unknown', note: `Equipped ${many} come from your character builds. Correct those on the character page.`,
    empty: `No ${many} known yet`, hint: words.hint ?? 'Add one by hand.', noMatch: `No ${many} match.`,
  };
}

export function companionRows(stored = [], details, words) {
  return stored.map(({ id, companion, level, squad }) => {
    const info = details?.companions?.[companion];
    return { key: id, id, companion, name: info?.name ?? `Unknown ${words?.companion?.one ?? 'companion'}`,
      rarity: info?.rarity ?? null, level, squad };
  }).sort((a, b) => b.squad - a.squad || b.rarity - a.rarity || b.level - a.level || a.name.localeCompare(b.name));
}

export function companionStats(rows) {
  return { known: rows.length, squad: rows.filter(row => row.squad).length };
}

export function companionChoices(details, stored = []) {
  // A sample row is never a personal duplicate, even after a local edit.
  const added = new Set(stored.filter(row => !row.id?.startsWith('demo-')).map(row => row.companion));
  return Object.entries(details?.companions ?? {})
    .filter(([id]) => !added.has(Number(id)))
    .map(([id, { name, rarity }]) => ({ id: Number(id), name, rarity }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function weaponRows(stored = [], builds, details, nameOf = id => id, words = defaultGear) {
  const rows = [];
  const matched = new Set();
  function add(w, char) {
    const info = details?.weapons?.[w.weapon];
    rows.push({ key: char ? 'char-' + char : 'item-' + w.id, id: w.id ?? null, weapon: w.weapon,
      name: info?.name ?? `Unknown ${words.weapon.one}`, rarity: info?.rarity ?? null, icon: info?.icon ?? null,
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

// --- Artifact inventory (idea 96, docs/specs/96.md) ---

// A signature can occur in both the player's gear and the sample builds.
export function artifactBuilds(builds, gearDemo, sample) {
  if (!builds) return undefined;
  // buildsByChar also tags each sample build. Keep that protection for callers
  // with just the character map and no outer demo flag.
  const matches = b => !!(gearDemo?.builds || b?.demo) === !!sample;
  if (Object.values(builds).every(matches)) return builds;
  return Object.fromEntries(Object.entries(builds).filter(([, b]) => matches(b)));
}

// Every artifact Atlas knows: pieces read by the scanner plus the equipped pieces of the builds, one row each.
// builds is keyed by character id (buildsByChar). Rows: [{ id, relic, wearer, wearerKnown, at, removable }], newest first.
// wearer is a character id or null. wearerKnown is false only for "Unknown owner": the stored wearer no longer wears the piece.
// last (optional) is the last scan: a confirmed owner that contradicts the builds makes that piece's owner uncertain.
export function inventory(pieces = [], builds = {}, nameOf = (id) => id, last = null, gearDemo = {}) {
  const lastSig = last?.relic ? signature(last.relic) : null;
  const stateOf = (p, sample) => {
    const same = sample === !!gearDemo.last && lastSig && signature(p.relic) === lastSig;
    return pieceOwner({
      relic: p.relic, char: p.char ?? null, unknown: p.unknown === true || (same && last.unknown === true),
      owner: same ? last.owner ?? null : null,
    }, builds, gearDemo, sample);
  };
  const worn = new Map();
  for (const [char, build] of Object.entries(builds || {})) {
    for (const relic of build?.relics || []) {
      const sig = signature(relic);
      if (sig && !worn.has(sig)) worn.set(sig, { char, relic, sample: !!(gearDemo.builds || build.demo), at: Number.isFinite(build.scanned) ? build.scanned : 0 });
    }
  }
  const rows = [];
  const seen = new Set();
  const push = (id, relic, at, st) => rows.push({ id, relic, wearer: st.owner, wearerName: st.owner ? nameOf(st.owner) : null, wearerKnown: st.known, ownerUncertain: st.uncertain, at, removable: !st.owner && !st.uncertain });
  for (const p of pieces) {
    const sig = signature(p.relic);
    if (seen.has(sig)) continue;
    seen.add(sig);
    push(p.id, p.relic, p.at, stateOf(p, p.id.startsWith('demo-')));
  }
  for (const [sig, w] of worn) {
    if (seen.has(sig)) continue;
    const id = (w.sample ? 'demo-' : '') + pieceId(w.relic);
    push(id, w.relic, w.at, stateOf({ relic: w.relic, char: w.char }, w.sample));
  }
  return rows.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
}

// Verdict for one row, first match wins. Candidates are owned characters with at least one target.
// targetsFor(id) gives { stat: { min, max } }. Atlas suggests; nothing is changed in the game.
export function verdict(row, builds, owned, targetsFor, nameOf = (id) => id) {
  if (row.wearer && row.wearerKnown) return { kind: 'keep', reason: 'In use' };
  // An uncertain owner is never judged: it is neither Fodder nor removable.
  if (row.ownerUncertain) return { kind: 'unknown', reason: 'Owner unknown: scan the character to judge this piece' };
  const candidates = [...new Set(owned || [])].filter((id) => Object.keys(targetsFor(id) || {}).length);
  const top = rankFits(row.relic, builds, candidates, targetsFor, 1, nameOf)[0];
  if (top?.kind === 'upgrade') return { kind: 'keep', reason: `Upgrade for ${nameOf(top.char)}` };
  if (!candidates.length) return { kind: 'unknown', reason: 'Add a build target to judge this piece' };
  if (row.relic.rarity != null && row.relic.rarity <= 4) return { kind: 'fodder', reason: '4-star or lower' };
  const used = candidates.some((id) => Object.keys(targetsFor(id) || {}).some((key) => slotValue(row.relic, key) > 0));
  return used ? { kind: 'maybe', reason: 'Might fit later' } : { kind: 'fodder', reason: 'No target uses these stats' };
}

// Substat props that any candidate's target uses (shown as strong chips).
export function usedProps(owned, targetsFor) {
  const out = new Set();
  for (const id of new Set(owned || [])) for (const key of Object.keys(targetsFor(id) || {})) if (PROP[key]) out.add(PROP[key]);
  return out;
}

export const FILTERS = [['all', 'All pieces'], ['keep', 'Keep'], ['maybe', 'Maybe'], ['fodder', 'Fodder']];
export const PAGE = 50;

// Items are { row, verdict }. "All pieces" shows everything, including pieces with no verdict.
export const filterInventory = (items, filter) => (filter === 'all' ? items : items.filter((i) => i.verdict.kind === filter));

// Counts for the stats row. verdicts is parallel to rows. "Unused" is every row nobody wears whose owner is certain:
// "Unknown owner" rows are never counted as Unused. "fodder" counts the Fodder verdicts.
export function invStats(rows, verdicts) {
  const equipped = rows.filter((r) => r.wearer).length;
  const unused = rows.filter((r) => !r.wearer && !r.ownerUncertain).length;
  return { read: rows.length, equipped, unused, fodder: verdicts.filter((v) => v?.kind === 'fodder').length };
}

// Runs logged and 5-star pieces per run. perRun is null with no runs.
export function runStats(runs = []) {
  const n = runs.length;
  return { runs: n, perRun: n ? runs.reduce((sum, r) => sum + r.five, 0) / n : null };
}

// The last `weeks` game weeks, oldest first: [{ week, runs, perRun }]. week is the date the game week started (reset = game.checklist.reset).
export function runsByWeek(runs = [], reset, now, weeks = 8) {
  const current = checklist.gameWeek(now, reset);
  if (!current) return [];
  const start = Date.parse(current + 'T00:00:00Z');
  const keys = Array.from({ length: weeks }, (_, i) => new Date(start - (weeks - 1 - i) * 7 * 86_400_000).toISOString().slice(0, 10));
  const by = new Map(keys.map((k) => [k, []]));
  for (const r of runs) by.get(checklist.gameWeek(r.at, reset))?.push(r);
  return keys.map((week) => ({ week, ...runStats(by.get(week)) }));
}

// Runs per domain, most runs first, "Unknown" (no domain read) last. Names are grouped with norm; the newest spelling is shown.
export function runsByDomain(runs = []) {
  const groups = new Map();
  for (const r of [...runs].sort((a, b) => a.at - b.at)) {
    const key = r.domain ? parse.norm(r.domain) || 'unknown' : 'unknown';
    const g = groups.get(key) || { name: 'Unknown', list: [] };
    if (key !== 'unknown') g.name = r.domain;
    g.list.push(r);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({ name: g.name, unknown: key === 'unknown', ...runStats(g.list) }))
    .sort((a, b) => a.unknown - b.unknown || b.runs - a.runs || a.name.localeCompare(b.name))
    .map(({ unknown, ...rest }) => rest);
}

// Capture the source from the rendered row. The latest state can already be in another demo mode.
export function followSource(state, gameId, rowId) {
  if (rowId == null) return state.gearDemo?.last ? 'demo' : 'personal';
  if (rowId.startsWith('demo-')) return 'demo';
  const stored = state.gear?.[gameId]?.pieces?.some(p => p.id === rowId);
  return !stored && state.builds?.[gameId]?.demo ? 'demo' : 'personal';
}

// Demo copies never enter IPC. Owner changes keep their existing optimistic update.
// Real weapon changes wait for main's IDs, including the first add over sample rows.
export function planGearChange(state, gameId, value, source) {
  const action = shared.rendererAction(state.games, gameId, value);
  if (!action) return null;
  if (['follow', 'link', 'reject', 'unfollow'].includes(action)) {
    if (action === 'follow' && source !== 'demo' && source !== 'personal') return null;
    const sample = action === 'follow' ? source === 'demo' : value[action].startsWith('demo-');
    if (!sample) return { persist: true, gear: null };
    if (state.settings?.demo === false) return null;
    const gear = applyGear(state.gear, [gameId], gameId, value);
    if (!gear) return null;
    if (action === 'follow') {
      const t = gear[gameId].tracked.at(-1);
      t.id = 'demo-' + t.id;
    }
    return { persist: false, gear };
  }
  if (action === 'removePiece' || action === 'removeRun') {
    const sample = action === 'removePiece' ? value.removePiece.startsWith('demo-') : !!state.gearDemo?.runs;
    const gear = applyGear(state.gear, [gameId], gameId, value, state.owned?.[gameId]);
    return gear && { persist: !sample, gear };
  }
  if (action === 'worn') {
    const owned = state.owned?.[gameId];
    if (state.sampleOwned?.includes(gameId) || !Array.isArray(owned) || !owned.includes(value.worn.char)) return null;
    return { persist: true, gear: null };
  }
  const id = value.editWeapon?.id ?? value.editCompanion?.id ?? value.removeWeapon ?? value.removeCompanion;
  const demo = id?.startsWith('demo-');
  if (action !== 'owner' && !demo) return { persist: true, gear: null };
  const gear = applyGear(state.gear, [gameId], gameId, value, state.owned?.[gameId]);
  return gear && { persist: !demo, gear };
}

function withGearField(state, gameId, field, value) {
  const entry = { ...state.gear?.[gameId], [field]: value };
  return { ...state, gear: { ...state.gear, [gameId]: entry } };
}

export function withSavedWeapons(state, gameId, weapons) {
  return Array.isArray(weapons) ? withGearField(state, gameId, 'weapons', weapons) : state;
}

// Main returns the whole saved collection. Apply only that field to the latest
// state, so an intervening scan or a change in another collection survives.
export function createGearSync(call, setState) {
  let issued = 0;
  const shown = new Map();
  return async (state, gameId, value, source) => {
    const change = planGearChange(state, gameId, value, source);
    if (!change) return false;
    const history = ['follow', 'link', 'reject', 'unfollow'].some(k => k in value);
    const companion = 'addCompanion' in value || 'editCompanion' in value || 'removeCompanion' in value;
    const field = history ? 'tracked' : companion ? 'companions' : 'owner' in value ? 'last' : 'worn' in value ? 'worn'
      : 'removePiece' in value ? 'pieces' : 'removeRun' in value ? 'runs' : 'weapons';
    if (change.gear) {
      setState(prev => withGearField(prev, gameId, field, change.gear[gameId][field]));
    }
    if (!change.persist) return true;
    const ticket = ++issued;
    const reply = await call(gameId, value);
    if (change.gear) return reply !== false;
    const worn = 'worn' in value;
    if (worn ? !reply || typeof reply !== 'object' || Array.isArray(reply) : !Array.isArray(reply)) return false;
    const key = gameId + ':' + field;
    if (ticket <= (shown.get(key) ?? 0)) return true;
    shown.set(key, ticket);
    setState(prev => {
      if (history) return withGearField(prev, gameId, 'tracked', reply);
      if (!worn) {
        const other = companion ? 'weapons' : 'companions';
        const rows = prev.gear?.[gameId]?.[other];
        const next = withGearField(prev, gameId, field, reply);
        return rows?.some(row => row.id.startsWith('demo-'))
          ? withGearField(next, gameId, other, rows.filter(row => !row.id.startsWith('demo-'))) : next;
      }
      if (prev.sampleOwned?.includes(gameId)) return prev;
      return withGearField(prev, gameId, 'worn', reply);
    });
    return true;
  };
}

// Substat rolls (spec 61). A display value can fit several counts. Only a unique fit is useful.
export function rollsFor(value, steps, percent) {
  if (!Number.isFinite(value) || value <= 0 || !Array.isArray(steps) || !steps.length ||
      !steps.every(n => Number.isFinite(n) && n > 0)) return null;
  const tolerance = (percent ?? steps.some(n => !Number.isInteger(n))) ? 0.05 : 0.5;
  const low = steps[0], high = steps.at(-1);
  const epsilon = Number.EPSILON * Math.max(1, value) * 4;
  let count = null;
  for (let n = 1; n <= 6; n++) {
    if (value < n * low - tolerance - epsilon || value > n * high + tolerance + epsilon) continue;
    if (count !== null) return null;
    count = n;
  }
  return count;
}

// A build is the result of buildsByChar for one character. Manual entries are keyed by character then slot.
export function wornPieces(charId, schema, build, worn) {
  const fromBuild = schema.source === 'builds';
  const pieces = [];
  for (const { id: slot } of schema.slots) {
    const p = fromBuild ? pieceIn(build, slot) : worn?.[charId]?.[slot];
    if (!p) continue;
    const name = fromBuild && typeof p.set === 'number'
      ? p.setName ?? build.relics.find(r => r.set === p.set && r.setName)?.setName ?? null
      : p.setName ?? p.set ?? null;
    const subs = (p.subs || []).map(({ prop, value = null, rolls }) => {
      const steps = schema.steps?.[p.rarity]?.[prop];
      const percent = schema.props.find(stat => stat.id === prop)?.percent;
      return { prop, value, rolls: rolls ?? rollsFor(value, steps, percent) };
    });
    const at = p.at ?? (fromBuild ? build.scanned : null);
    pieces.push({
      slot, level: p.level ?? null, set: name, main: { prop: p.main?.prop ?? null, value: p.main?.value ?? null }, subs,
      rarity: p.rarity ?? null, at: at ?? null, src: fromBuild ? 'scan' : p.src,
    });
  }
  return pieces;
}

export function rollMatrix(pieces, schema) {
  const ordered = schema.slots.map(s => pieces.find(p => p.slot === s.id));
  const cols = schema.slots.map(({ id, label }, i) => {
    const p = ordered[i];
    const main = p?.main?.prop ?? null;
    return { slot: id, label, main, level: p?.level ?? null, filled: !!p };
  });
  const rows = [];
  for (const { id, label, crit } of schema.props) {
    const stats = ordered.map(p => p?.subs?.find(s => s.prop === id));
    if (!stats.some(Boolean)) continue;
    const cells = stats.map(s => s ? s.rolls ?? 'unknown' : null);
    const values = stats.map(s => s?.value ?? null);
    const total = cells.includes('unknown') ? null : cells.reduce((sum, n) => sum + (n ?? 0), 0);
    rows.push({ prop: id, label, crit: !!crit, cells, values, total });
  }
  rows.sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  return { cols, rows };
}

export function setCounts(pieces) {
  const counts = new Map();
  for (const { set } of pieces) {
    const name = set?.trim();
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({ name, pieces: n >= 4 ? 4 : 2 }));
}

export function critSummary({ cols, rows }) {
  if (!rows.length || rows.some(r => r.total === null)) {
    return { crit: null, total: null, most: null, weakest: null };
  }
  let crit = 0, total = 0, most = null, weakest = null;
  for (const [i, { slot, label, filled }] of cols.entries()) {
    if (!filled) continue;
    let count = 0, critCount = 0;
    for (const row of rows) {
      const n = row.cells[i] ?? 0;
      count += n;
      if (row.crit) critCount += n;
    }
    total += count;
    crit += critCount;
    if (!most || count > most.count) most = { slot, label, count };
    if (!weakest || critCount < weakest.count) weakest = { slot, label, count: critCount };
  }
  return { crit, total, most, weakest };
}

// Editor fields can still be strings. Empty optional fields represent unknown numbers.
const blank = v => v == null || (typeof v === 'string' && !v.trim());
const fieldNumber = v => typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN;
const invalidValue = v => !blank(v) && !(Number.isFinite(fieldNumber(v)) && fieldNumber(v) >= 0);

export function pieceError(form, schema) {
  const main = form?.main?.prop;
  if (!schema.props.some(p => p.id === main)) return 'Pick a main stat';
  const level = fieldNumber(form.level);
  if (!blank(form.level) && (!Number.isInteger(level) || level < 0 || level > schema.maxLevel)) {
    return `Level must be 0 to ${schema.maxLevel}`;
  }
  if (form.set?.trim().length > 60) return 'Set must be at most 60 characters';
  if (invalidValue(form.main.value)) return 'Enter a valid value';
  const subs = (form.subs || []).filter(s => s?.prop);
  if (subs.length > 4) return 'Pick at most 4 substats';
  const seen = new Set([main]);
  let total = 0;
  for (const { prop, value, rolls } of subs) {
    if (seen.has(prop)) return 'A stat can only be used once';
    seen.add(prop);
    if (!schema.props.some(p => p.id === prop && p.sub)) return 'Pick a valid substat';
    if (invalidValue(value)) return 'Enter a valid value';
    if (blank(rolls)) continue;
    const n = fieldNumber(rolls);
    if (!Number.isInteger(n) || n < 1 || n > 6) return 'Rolls must be 1 to 6';
    total += n;
  }
  return total > 9 ? 'At most 9 rolls per piece' : null;
}

// Keep the editor open on a rejected write or a disconnected IPC bridge.
export async function savePiece(write, close, showError) {
  let saved = false;
  try { saved = await write(); } catch { /* report the failure below */ }
  if (saved) close();
  else showError('Could not save changes. Try again.');
}

export const { MAX_TRACKED, rollLevel, pendingId } = shared;

// Only equal measurements on both sides prove a value at an unread roll level.
export function historyRows(tracked) {
  const snaps = tracked?.snaps || [];
  if (!snaps.length) return { cols: [], rows: [], firstLevel: null };
  const cols = snaps.at(-1).subs.map(s => s.prop);
  const firstLevel = rollLevel(snaps[0].level);
  const rows = [];
  let previous = null;
  for (const snap of snaps) {
    const level = rollLevel(snap.level);
    const current = new Map(snap.subs.map(s => [s.prop, s.value]));
    if (previous) {
      for (let missed = previous.level + 4; missed < level; missed += 4) {
        const cells = cols.map(prop => {
          const value = previous.values.get(prop);
          return value !== undefined && value === current.get(prop)
            ? { prop, value, state: 'value' } : { prop, value: null, state: 'unknown' };
        });
        rows.push({ level: missed, read: false, cells });
      }
    }
    const changed = previous && level === previous.level + 4
      ? cols.filter(prop => current.has(prop) && current.get(prop) !== previous.values.get(prop)) : [];
    const rolled = changed.length === 1 ? changed[0] : null;
    const cells = cols.map(prop => ({
      prop, value: current.get(prop) ?? null,
      state: !current.has(prop) ? 'none' : prop === rolled ? 'rolled' : 'value',
    }));
    rows.push({ level, read: true, cells });
    previous = { level, values: current };
  }
  return { cols, rows, firstLevel };
}

export function followRequest(relic, char, known) {
  return known ? { follow: relic, char } : { follow: relic };
}

export function wearerLines(tracked, nameOf = id => id) {
  const name = w => w.unknown ? 'Unknown owner' : w.char ? nameOf(w.char) : 'Not equipped';
  return {
    now: name(tracked.wearers.at(-1)),
    earlier: tracked.wearers.slice(0, -1).map(w => ({ name: name(w), until: w.last })),
  };
}

export function trackedTitle({ base, snaps }) {
  return [base.setName || 'Unknown set', slotName(base.slot), propName(snaps.at(-1).main.prop)].join(' \u00b7 ');
}

export function followState(relic, tracked = []) {
  if (shared.matchRead(tracked, relic).some(m => m.kind === 'same')) return 'following';
  return tracked.length >= MAX_TRACKED ? 'full' : 'free';
}

export function pendingText({ pending }, nameOf = id => id) {
  if (!pending) return '';
  const wearer = pending.char ? ' on ' + nameOf(pending.char) : '';
  return `Read at level ${pending.relic.level}${wearer}. Is this the same piece?`;
}
