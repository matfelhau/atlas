// Bosses and suggested teams (#165): pure helpers, no React and no game words. Tested in test/bosses.test.mjs.
// The suggestion itself is suggestTeam from src/endgame.js; nothing is ranked twice.
import { suggestTeam, unownedFits, weekday, evaluate } from './endgame.js';
import { bossesFor } from './weeklyBosses.js';
import { wishStatus, bannerId } from './banners.js';
import { uiDate as dm } from './labels.js';

const KINDS = ['weekly', 'world'];
const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const NO_WEAKNESS = 'Atlas has no weakness data for this boss yet';
export const NO_HALF_ELEMENT = 'The source names no element for this half';
export const TOO_FEW = 'Fewer than four owned characters to choose from';
export const NO_MATCH = 'No owned match for the recommended element';

// Valid entries of the boss file: missing id or name, unknown kind and duplicate ids are dropped.
// Unknown element names are removed, and an element in both lists stays only in `elements`.
export function cleanBosses(raw, elementNames) {
  if (!Array.isArray(raw)) return [];
  const known = new Set(elementNames || []);
  const list = (v) => [...new Set((Array.isArray(v) ? v : []).map(str).filter((e) => known.has(e)))];
  const seen = new Set();
  const out = [];
  for (const b of raw) {
    const id = str(b?.id), name = str(b?.name);
    if (!id || !name || !KINDS.includes(b.kind) || seen.has(id)) continue;
    seen.add(id);
    const elements = list(b.elements);
    const avoid = list(b.avoid).filter((e) => !elements.includes(e));
    out.push({ id, name, kind: b.kind, ...(elements.length ? { elements } : {}), ...(avoid.length ? { avoid } : {}), source: str(b.source) });
  }
  return out;
}

// One row per boss: weekly (name order, advice added by id), world (by name), then endgame (mode, half, name).
// weekly = [{ id, name }], list = cleaned boss file, modes = evaluate() result.
// known = the game's element names: unknown elements are dropped from every row, so a typo or a foreign element never makes a team.
export function bossRows(weekly, list, modes, known) {
  const keep = (l) => (known ? (l || []).filter((e) => known.includes(e)) : l || []);
  const entries = Array.isArray(list) ? list : [];
  const advice = (b) => ({ elements: keep(b?.elements), avoid: keep(b?.avoid) });
  const rows = (Array.isArray(weekly) ? weekly : []).map((w) => ({
    key: `weekly:${w.id}`, id: w.id, name: w.name, kind: 'weekly', where: '', ...advice(entries.find((b) => b.kind === 'weekly' && b.id === w.id)), team: undefined,
  }));
  const world = entries.filter((b) => b.kind === 'world').sort((a, b) => a.name.localeCompare(b.name))
    .map((b) => ({ key: `world:${b.id}`, id: b.id, name: b.name, kind: 'world', where: '', ...advice(b), team: undefined }));
  const endgame = [];
  for (const m of modes || []) {
    if (!m.picked) continue;
    for (const h of m.halves || []) {
      const bosses = (h.enemies || []).filter((e) => e.boss).map((e) => e.name).sort((a, b) => a.localeCompare(b));
      for (const name of bosses) {
        endgame.push({ key: `endgame:${m.mode}:${h.slot}:${name}`, id: name, name, kind: 'endgame', where: `${m.mode} · ${h.title}`, elements: keep(h.elements), avoid: [], team: h.suggestion });
      }
    }
  }
  return [...rows, ...world, ...endgame];
}

// `match` is false when the source names elements and nobody in the (still shown) fallback team has one of them.
const withMatch = (team, elements, ctx) => ({ team, match: !elements.length || team.some((id) => elements.includes(ctx.chars?.[id]?.element)) });

// { team: [id], match } or { team: null, reason }. First matching reason wins.
export function bossTeam(row, ctx, known) {
  const keep = (l) => (known ? (l || []).filter((e) => known.includes(e)) : l || []);
  const elements = keep(row?.elements), avoid = keep(row?.avoid);
  if (row?.kind === 'endgame') {
    if (!elements.length) return { team: null, reason: NO_HALF_ELEMENT };
    return row.team ? withMatch(row.team, elements, ctx) : { team: null, reason: TOO_FEW };
  }
  if (!elements.length && !avoid.length) return { team: null, reason: NO_WEAKNESS };
  const team = suggestTeam({ elements, avoid }, ctx);
  return team ? withMatch(team, elements, ctx) : { team: null, reason: TOO_FEW };
}

// Unowned characters of a named element on a banner that is up now or known to come: [{ id, kind, at }].
// Now before next, then earlier date, then rarity, then name.
export function bannerFits(row, ctx, banners, now, limit = 3) {
  if (!Array.isArray(banners) || !banners.length) return [];
  const fits = unownedFits(row, ctx, Infinity).flatMap((id) => {
    const s = wishStatus(bannerId(id), banners, null, now);
    return s.kind === 'now' ? [{ id, kind: 'now', at: s.end }] : s.kind === 'next' ? [{ id, kind: 'next', at: s.start }] : [];
  });
  const c = ctx.chars;
  return fits.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'now' ? -1 : 1) || a.at - b.at || (c[b.id].rarity || 0) - (c[a.id].rarity || 0) || c[a.id].name.localeCompare(c[b.id].name)).slice(0, limit);
}

// "Wed 16 Dec", a fixed date and never a countdown.
export const dateText = (at) => `${weekday(at)} ${dm(at, { day: 'numeric' })} ${dm(at, { month: 'short' })}`;

// Everything that depends on the clock (cycle pick, banner status), computed from `now` on every render.
// Only ctx and known are memoized by the page; they do not depend on time.
export function bossModel({ game, mod, details, teams, ctx, known, banners, now }) {
  const modes = evaluate({ game, endgame: mod.endgame, teams, ctx, now });
  const rows = bossRows(bossesFor(game, details), mod.bosses.list, modes, known).map((r) => ({ ...r, ...bossTeam(r, ctx, known) }));
  const fits = Object.fromEntries(rows.map((r) => [r.key, bannerFits(r, ctx, banners, now)]));
  return { rows, fits };
}
