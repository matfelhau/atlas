import shared from '../electron/gear.cjs';
import defaultGear from './games/genshin-gear.js';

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
  const added = new Set(stored.map(row => row.companion));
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

// Demo copies never enter IPC. Owner changes keep their existing optimistic update.
// Real weapon changes wait for main's IDs, including the first add over sample rows.
export function planGearChange(state, gameId, value) {
  const action = shared.rendererAction(state.games, gameId, value);
  if (!action) return null;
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
  return async (state, gameId, value) => {
    const change = planGearChange(state, gameId, value);
    if (!change) return false;
    const companion = 'addCompanion' in value || 'editCompanion' in value || 'removeCompanion' in value;
    const field = companion ? 'companions' : 'owner' in value ? 'last' : 'worn' in value ? 'worn' : 'weapons';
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
