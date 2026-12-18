// Rerun forecast: when a wishlist character is likely to get a banner again. Pure logic, tested in
// test/rerun.test.mjs. It is always an estimate, built only from banner history the app already has.
// Runs: { start, end } in ms (start can be null for a run known only from its end time).
import { DAY } from './banners.js';

// Runs closer than this are one run (the same character on phase 1 and straight into phase 2).
const MERGE = 2 * DAY;
// The game-wide typical gap needs at least this many gaps to mean anything.
export const MIN_TYPICAL = 3;

const inBanner = (b, id) => (b.featured || []).includes(id) || (b.featuredRare || []).includes(id);

// Every run of every character: { id: [{ start, end }] } sorted by end, merged and de-duplicated.
// list = banner list (recent and upcoming), runs = { id: [{ start, end }] } from the whole history,
// last = { id: { end } } (the old "last banner" record, which has no start).
export function runsByCharacter(list = [], runs = {}, last = {}) {
  const all = {};
  const add = (id, start, end) => { (all[id] ||= []).push({ start, end }); };
  for (const b of list || []) for (const id of [...(b.featured || []), ...(b.featuredRare || [])]) add(id, b.start, b.end);
  for (const [id, rs] of Object.entries(runs || {})) for (const r of rs || []) if (Number.isFinite(r?.end)) add(id, Number.isFinite(r.start) ? r.start : null, r.end);
  for (const [id, r] of Object.entries(last || {})) if (Number.isFinite(r?.end)) add(id, null, r.end);
  const out = {};
  for (const [id, rs] of Object.entries(all)) {
    const sorted = rs.sort((a, b) => a.end - b.end || (b.start ?? 0) - (a.start ?? 0));
    const merged = [];
    for (const r of sorted) {
      const p = merged[merged.length - 1];
      const same = p && (p.end === r.end || (r.start != null && r.start <= p.end + MERGE) || (r.start == null && r.end - p.end < MERGE));
      if (same) {
        p.end = Math.max(p.end, r.end);
        p.start = p.start == null ? r.start : r.start == null ? p.start : Math.min(p.start, r.start);
      } else merged.push({ ...r });
    }
    out[id] = merged;
  }
  return out;
}

// Gaps in ms between the end of one run and the start of the next. Runs without a start are skipped.
export function gapsOf(runs) {
  const gaps = [];
  for (let i = 1; i < runs.length; i++) {
    if (runs[i].start == null) continue;
    const g = runs[i].start - runs[i - 1].end;
    if (g > 0) gaps.push(g);
  }
  return gaps;
}

const quantile = (sorted, q) => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
};

// The game's typical rerun gap over all characters (only runs that have ended before now count, so a
// scheduled banner does not shape the history). Gives { gap, lo, hi, n } in ms, or null with too little data.
export function typicalGap(byChar, now) {
  const gaps = [];
  for (const rs of Object.values(byChar)) gaps.push(...gapsOf(rs.filter((r) => r.end <= now || (r.start != null && r.start <= now))));
  if (gaps.length < MIN_TYPICAL) return null;
  gaps.sort((a, b) => a - b);
  return { gap: quantile(gaps, 0.5), lo: quantile(gaps, 0.25), hi: quantile(gaps, 0.75), n: gaps.length };
}

// Local calendar day (00:00 local time) of a timestamp, shifted by whole local days.
export function localDay(t, plusDays = 0) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plusDays).getTime();
}

const LEVELS = ['low', 'medium', 'high'];
const days = (ms) => Math.round(ms / DAY);

// Forecast for one character id (the banner data's id, "hu_tao").
// byChar = runsByCharacter(...), typical = typicalGap(...). Returns one of:
//   { kind: 'now', end }                  on a banner right now
//   { kind: 'next', start }               a banner is already scheduled (not an estimate)
//   { kind: 'none' }                      no history: "No reruns yet", never a guess
//   { kind: 'unknown', runs }             history, but not enough data (no personal gap and no game-wide gap)
//   { kind: 'estimate', from, to, confidence, basis, overdue, runs }  window in local dates
export function forecast(id, byChar, typical, now) {
  const rs = byChar[id] || [];
  const cur = rs.find((r) => r.start != null && r.start <= now && now < r.end);
  if (cur) return { kind: 'now', end: cur.end };
  const next = rs.filter((r) => r.start != null && r.start > now).sort((a, b) => a.start - b.start)[0];
  if (next) return { kind: 'next', start: next.start };
  const past = rs.filter((r) => r.end <= now);
  if (!past.length) return { kind: 'none' };
  const lastEnd = past[past.length - 1].end;
  const own = gapsOf(past);

  let lo; let hi; let confidence; let basis;
  if (own.length >= 2) {
    const mean = own.reduce((a, b) => a + b, 0) / own.length;
    const min = Math.min(...own);
    const max = Math.max(...own);
    const spread = (max - min) / mean;
    // Never narrower than +-10% of the mean, so a tight pattern is not shown as one exact day.
    lo = Math.min(min, mean * 0.9);
    hi = Math.max(max, mean * 1.1);
    confidence = spread <= 0.25 ? 'high' : spread <= 0.6 ? 'medium' : 'low';
    basis = `${past.length} past runs, gaps ${days(min)}-${days(max)} days`;
  } else if (own.length === 1 && typical) {
    const near = Math.abs(own[0] - typical.gap) / typical.gap <= 0.3;
    lo = Math.min(own[0], typical.gap) * 0.9;
    hi = Math.max(own[0], typical.gap) * 1.1;
    confidence = near ? 'medium' : 'low';
    basis = `2 past runs, gap ${days(own[0])} days, typical gap ${days(typical.gap)} days`;
  } else if (own.length === 1) {
    lo = own[0] * 0.8;
    hi = own[0] * 1.2;
    confidence = 'low';
    basis = `2 past runs, gap ${days(own[0])} days`;
  } else if (typical) {
    lo = typical.lo;
    hi = typical.hi;
    confidence = 'low';
    basis = `${past.length} past ${past.length === 1 ? 'run' : 'runs'}, typical gap ${days(typical.gap)} days`;
  } else {
    return { kind: 'unknown', runs: past.length };
  }

  let from = lastEnd + lo;
  let to = lastEnd + hi;
  // The window has already passed without a banner: say so, and look from today instead.
  const overdue = to < now;
  if (overdue) {
    from = now;
    to = now + (hi - lo);
    confidence = LEVELS[Math.max(0, LEVELS.indexOf(confidence) - 1)];
  } else if (from < now) from = now;
  return { kind: 'estimate', from: localDay(from), to: localDay(to), confidence, basis, overdue, runs: past.length };
}
