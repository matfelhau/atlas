import shared from '../electron/gear.cjs';
import { propName } from './character.js';
import { slotName } from './gear.js';
import { scanTime } from './roster.js';

// Pure helpers for Gear check on Teams (docs/specs/134.md). Tested in test/gear-conflicts.test.mjs.
// Piece identity is the one from the artifact inventory (#96) and the artifact history (#156): signature() and canFollow().
const { signature, canFollow, SLOTS } = shared;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_CHARS = 4;

// a and b are { relic, at: ms|null, demo }. inInventory: the inventory has an entry with the signature of a.relic.
// Gives 'shared' | 'check' | 'none'. First match wins.
export function comparePieces(a, b, inInventory) {
  if (!!a.demo !== !!b.demo) return 'none';
  const same = signature(a.relic) === signature(b.relic);
  if (same && a.at != null && a.at === b.at) return 'none';
  if (same && (a.relic.set == null || a.relic.level == null)) return 'check';
  if (same && inInventory) return 'shared';
  if (same) return 'check';
  if (canFollow(a.relic, b.relic) || canFollow(b.relic, a.relic)) return 'check';
  return 'none';
}

// The gear to compare for the members of one half. saved is the saved loadout of that half or null.
// Saved gear wins over gear now. A member without gear is left out. builds is keyed by character id (buildsByChar).
export function teamGear(ids, builds, saved) {
  const out = {};
  for (const id of ids || []) {
    if (!id) continue;
    const kept = saved?.gear?.[id];
    if (kept?.relics?.length) {
      out[id] = { relics: kept.relics, at: kept.at ?? null, from: 'saved', demo: saved.demo === true };
      continue;
    }
    const build = builds?.[id];
    if (build?.relics?.length) out[id] = { relics: build.relics, at: scanTime(build), from: 'scan', demo: !!build.demo };
  }
  return out;
}

// Sample teams use the sample builds and the sample saved gear only, never the player's own (spec 134).
// Real teams use everything. builds is keyed by character id, loadouts by slot key.
export function gearSources(sample, builds = {}, loadouts = {}) {
  if (!sample) return { builds, loadouts };
  const keep = (map) => Object.fromEntries(Object.entries(map || {}).filter(([, v]) => v?.demo === true));
  return { builds: keep(builds), loadouts: keep(loadouts) };
}

// slots: [{ key, title, ids }]. loadouts: { [slotKey]: loadout } of this game. pieces: the inventory (state.gear[gameId].pieces).
export function setupCheck({ slots = [], builds = {}, loadouts = {}, pieces = [] }) {
  const members = slots.map((s) => (s.ids || []).filter(Boolean));
  const ready = slots.length >= 2 && members.every((m) => m.length > 0);
  const gear = slots.map((s) => teamGear(s.ids, builds, loadouts?.[s.key]));
  const unknown = [];
  members.forEach((ids, i) => ids.forEach((id) => { if (!gear[i][id] && !unknown.includes(id)) unknown.push(id); }));
  const noGear = gear.every((g) => !Object.keys(g).length);
  const entry = (relic, demo) => {
    const sig = signature(relic);
    return pieces.find((p) => signature(p.relic) === sig && String(p.id).startsWith('demo-') === demo);
  };
  const rows = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      for (const ca of members[i]) for (const cb of members[j]) {
        const ga = gear[i][ca], gb = gear[j][cb];
        if (!ga || !gb) continue;
        for (const ra of ga.relics) for (const rb of gb.relics) {
          if (ra.slot !== rb.slot) continue;
          const found = entry(ra, ga.demo);
          const status = comparePieces({ relic: ra, at: ga.at, demo: ga.demo }, { relic: rb, at: gb.at, demo: gb.demo }, !!found);
          if (status === 'none') continue;
          rows.push({ id: `${slots[i].key}:${ca}:${slots[j].key}:${cb}:${ra.slot}`, status, relic: ra,
            a: { char: ca, slot: slots[i].key }, b: { char: cb, slot: slots[j].key },
            seenOn: found && !found.unknown ? found.char ?? null : null });
        }
      }
    }
  }
  const rank = (r) => (r.status === 'shared' ? 0 : 1) * 10 + SLOTS.indexOf(r.relic.slot);
  rows.sort((x, y) => rank(x) - rank(y));
  return { ready, noGear, rows, shared: rows.filter((r) => r.status === 'shared').length, check: rows.filter((r) => r.status === 'check').length, unknown };
}

// words: { piece: 'Artifact', pieces: 'Artifacts' } from game.gear.
export function headNote({ shared: n, check }, words) {
  const piece = words.piece.toLowerCase(), pieces = words.pieces.toLowerCase();
  const base = n === 0 ? `No shared ${pieces}` : `${n} shared ${n === 1 ? piece : pieces}`;
  return check > 0 ? `${base}. ${check} to check.` : base;
}

export const rowTitle = (relic) => [relic.setName || 'Unknown set', slotName(relic.slot), propName(relic.main.prop)].join(' \u00b7 ');

// The value for set-loadout: the gear now of the members that have a build with pieces. null when nobody has.
export function snapshot(ids, builds, now) {
  const gear = {};
  for (const id of ids || []) {
    if (!id || Object.keys(gear).length >= MAX_CHARS || builds?.[id]?.demo === true) continue;
    const seen = new Set();
    const relics = (builds?.[id]?.relics || []).map((r) => shared.cleanRelic(r)).filter((r) => r && !seen.has(r.slot) && seen.add(r.slot));
    if (relics.length) gear[id] = { at: scanTime(builds[id]), relics };
  }
  return Object.keys(gear).length ? { at: now, gear } : null;
}

// "18 Dec 21:40" in local time.
export const dateText = (ms) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const savedText = (loadout) => (loadout ? `Saved ${dateText(loadout.at)}.` : 'Not saved. Using the latest scan.');
