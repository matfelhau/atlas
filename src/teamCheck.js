// Pure logic for the team stat check (spec 184): a character screen stat against a number the player set.
// Game words and the stat key come from the game module (mod.teams.check).
import shared from '../electron/teamcheck.cjs';
import { gap } from './targets.js';
import { scanTime } from './roster.js';

export const { cleanNeed, cleanNeeds, applyNeed } = shared;

const positive = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const round1 = (n) => Math.round(n * 10) / 10;

// Text field: a number, null when empty, false when invalid.
export function parseNeed(text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (!/^\d+([.,]\d+)?$/.test(s)) return false;
  return cleanNeed(Number(s.replace(',', '.'))) ?? false;
}

// The number typed for this team wins over the player's own saved build target (its minimum).
export function needFor(needs, targets, slot, charId, stat = 'er') {
  const typed = cleanNeed(needs?.[slot]?.[charId]);
  if (typed !== null) return { value: typed, source: 'team' };
  const min = positive(targets?.[charId]?.[stat]?.min);
  return min === null ? null : { value: min, source: 'target' };
}

export function memberRow(charId, slot, build, needs, targets, stat = 'er') {
  const scanned = positive(build?.stats?.[stat]);
  const found = needFor(needs, targets, slot, charId, stat);
  const need = found?.value ?? null;
  const both = scanned !== null && need !== null;
  const short = both ? round1(gap(scanned, { min: need })) : null;
  return {
    id: charId,
    scanned,
    scannedAt: scanned === null ? null : scanTime(build),
    need,
    source: found?.source ?? null,
    status: !both ? 'unknown' : short > 0 ? 'short' : 'met',
    gap: short,
    share: both ? Math.min(1, scanned / need) : null,
    reason: both ? null : scanned === null && need === null ? 'both' : scanned === null ? 'scan' : 'number',
  };
}

// One row per team with at least one member, in the module's group order. teams: cleaned with cleanTeams.
export function teamRows(cfg, teams, needs, targets, buildOf, stat = 'er') {
  const rows = [];
  for (const group of cfg?.groups || []) {
    for (const slot of group.slots) {
      const members = (teams?.[slot.key] || []).filter(Boolean)
        .map((id) => memberRow(id, slot.key, buildOf(id), needs, targets, stat));
      if (!members.length) continue;
      const short = members.filter((m) => m.status === 'short').length;
      const unknown = members.filter((m) => m.status === 'unknown').length;
      rows.push({
        slot: slot.key,
        title: group.slots.length > 1 ? `${group.title} · ${slot.title}` : group.title,
        members, short, unknown,
        status: short ? 'short' : unknown ? 'unknown' : 'met',
      });
    }
  }
  return rows;
}

export function summary(rows) {
  return {
    teams: rows.length,
    met: rows.filter((r) => r.status === 'met').length,
    short: rows.reduce((n, r) => n + r.short, 0),
    unknown: rows.reduce((n, r) => n + r.unknown, 0),
  };
}
