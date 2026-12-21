// Pure model for the Banner plan view (#186, shared with #188 and #173): two banners, one pull budget.
// Worst cases come from the pity rules in the game config, chances from the accepted curves (src/odds.js). Tested in test/pull-plan.test.mjs.
// No React, no game words: banner names, the pair and the rules all come from the game config (electron/games/<id>.cjs, pulls.pair).
import { totalPulls, recent } from './pulls.js';
import { needFor, reserveStatus } from './savings.js';
import { chanceSeries, chanceWithin, guaranteeKnown } from './odds.js';

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const cap = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
const logOf = (s) => (Array.isArray(s?.log) ? s.log : []);

// The two banners of the pair as { first, second } (config objects), or null without a valid pulls.pair.
export function pairOf(game) {
  const banners = game?.pulls?.banners;
  const pair = game?.pulls?.pair;
  if (!Array.isArray(banners) || !pair) return null;
  const first = banners.find((b) => b.id === pair.first);
  const second = banners.find((b) => b.id === pair.second);
  return first && second && first !== second ? { first, second } : null;
}

// Is the pity counter known? A stored number, or a top-rank pull logged on the banner (the counter is then 0).
export function pityKnown(pullsState, track) {
  return isNum(pullsState?.pity?.[track]) || logOf(pullsState).some((e) => e?.banner === track);
}

const shortName = (name) => String(name ?? '').replace(/ banner$/i, '');
// Lower case in a sentence unless it has a capital after its first letter ("light cone", "W-Engine").
export const inSentence = (short) => (/[A-Z]/.test(String(short).slice(1)) ? short : String(short).toLowerCase());

// Everything the view needs about one banner. guaranteed: true, false, or null (unknown). pity is 0 when unknown (a bound, not a guess).
export function trackState(game, pullsState, track, rates = null) {
  const b = (game?.pulls?.banners || []).find((x) => x.id === track);
  if (!b) return null;
  const cfg = rates?.[track] || null;
  const known = pityKnown(pullsState, track);
  const hasGuarantee = !!b.guarantee;
  const gKnown = !hasGuarantee || (cfg ? guaranteeKnown(pullsState, track, cfg) : logOf(pullsState).some((e) => e?.banner === track) || pullsState?.guaranteed?.[track] !== undefined);
  const points = pullsState?.path?.[track]?.points;
  const chosen = pullsState?.path?.[track]?.name;
  return {
    points: Number.isInteger(b.path?.max) && Number.isInteger(points) && points >= 0 && points <= b.path.max ? points : null,
    chosen: typeof chosen === 'string' && chosen.trim() ? chosen.trim() : null,
    track, name: b.name, short: shortName(b.name), hard: b.hard, soft: b.soft, hasGuarantee,
    pity: known ? cap(Math.floor(pullsState?.pity?.[track] || 0), 0, b.hard - 1) : 0,
    pityKnown: known,
    guaranteed: !hasGuarantee ? false : gKnown ? !!pullsState?.guaranteed?.[track] : null,
    cfg, item: b.item || null, path: b.path || null, carry: b.carry || null,
  };
}

// Worst case pulls to the chosen item on a banner with a path rule (#173) as { low, high }. path.max = the points at which the
// next top-rank pull is the chosen one. Unknown points: from points at max to 0 points. null until path.max is known.
export function pathWorst(banner, pity, points) {
  const max = banner?.path?.max;
  if (!Number.isInteger(max) || max < 1) return null;
  const p = cap(Math.floor(isNum(pity) ? pity : 0), 0, banner.hard - 1);
  const at = (n) => (max - n + 1) * banner.hard - p;
  return Number.isInteger(points) && points >= 0 && points <= max ? { low: at(points), high: at(points) } : { low: at(max), high: at(0) };
}

// Top-rank pulls lost in a row on one banner, newest first back to the last win. Entries without a result are skipped.
// null without any logged result on that banner (never a made-up 0).
export function lossStreak(log, track) {
  const list = recent(logOf({ log }).filter((e) => e?.banner === track && (e.won5050 === true || e.won5050 === false)), Infinity);
  if (!list.length) return null;
  const win = list.findIndex((e) => e.won5050 === true);
  return win === -1 ? list.length : win;
}

// What carries over when a banner ends, one row per rule. carries is true, false or null (not confirmed).
export function carryRows(game) {
  return (game?.pulls?.banners || []).filter((b) => b.carry || b.path).flatMap((b) => ['pity', 'guarantee', 'path']
    .filter((what) => (what === 'guarantee' ? !!b.guarantee : what === 'path' ? !!b.path : true))
    .map((what) => ({ banner: b.id, what, label: what === 'path' ? b.path.points : `${b.name} ${what}`, carries: typeof b.carry?.[what] === 'boolean' ? b.carry[what] : null })));
}

// Worst case pulls to the target as { low, high }. Known guarantee: low === high. Unknown: low is the guaranteed case.
// A banner with a path rule follows pathWorst: its own guarantee flag does not change it.
export function worstCase(t) {
  if (!t) return null;
  if (t.path) return pathWorst(t, t.pity, t.points);
  const b = { hard: t.hard, soft: t.soft, guarantee: t.hasGuarantee };
  if (t.guaranteed === null) return { low: needFor(b, t.pity, true).worst, high: needFor(b, t.pity, false).worst };
  const w = needFor(b, t.pity, t.guaranteed).worst;
  return { low: w, high: w };
}

// Does the budget cover a worst case? status 'unknown' | 'covered' | 'depends' | 'short'. short = { low, high } pulls missing (0 floor) or null when covered.
export function coverage(budget, worst) {
  if (!isNum(budget) || !worst) return { status: 'unknown', short: null };
  if (budget >= worst.high) return { status: 'covered', short: null };
  const short = { low: Math.max(0, worst.low - budget), high: worst.high - budget };
  return { status: budget < worst.low ? 'short' : 'depends', short };
}

// Chance (index k) that the target drops exactly on pull k. Index 0 is 0. Sums to chanceWithin.
export function hitSeries(maxPulls, pity, guaranteed, cfg) {
  const s = chanceSeries(maxPulls, pity, guaranteed, cfg);
  return s.map((c, k) => (k === 0 ? 0 : Math.max(0, c - s[k - 1])));
}

// Chance (0 to 1) to get both targets within `pulls`, first target first, then the rest on the second banner.
// The two pity counters are separate, so the sum over the pull k where the first target drops is exact. Symmetric in a and b.
export function bothWithin(pulls, a, b) {
  const n = isNum(pulls) ? Math.max(0, Math.floor(pulls)) : 0;
  if (!n) return 0;
  const hit = hitSeries(n, a.pity, a.guaranteed, a.cfg);
  const rest = chanceSeries(n, b.pity, b.guaranteed, b.cfg);
  let p = 0;
  for (let k = 1; k <= n; k++) p += hit[k] * rest[n - k];
  return Math.min(1, p);
}

// The three ways to spend `pulls`: first banner first, even split, second banner first. Each row: the chance for the first
// target, the second target and both. In "first" the second column is "both" (it only gets pulls after the first target).
export function strategies(pulls, a, b) {
  const n = isNum(pulls) ? Math.max(0, Math.floor(pulls)) : 0;
  const both = bothWithin(n, a, b);
  const x = Math.ceil(n / 2);
  const y = Math.floor(n / 2);
  const one = (t, k) => chanceWithin(k, t.pity, t.guaranteed, t.cfg);
  return [
    { key: 'first', pulls: [n, 0], first: one(a, n), second: both, both },
    { key: 'even', pulls: [x, y], first: one(a, x), second: one(b, y), both: one(a, x) * one(b, y) },
    { key: 'second', pulls: [0, n], first: both, second: one(b, n), both },
  ];
}

// Name of the target in a sentence: the wishlist name, else "your target" (first banner) or "your target {short}" (second).
// {short} is lower case unless it has a capital after its first letter ("light cone", "W-Engine").
export function targetName(banner, wishName = null, second = false) {
  if (wishName) return wishName;
  if (!second) return 'your target';
  const short = banner?.short ?? shortName(banner?.name);
  return `your target ${inSentence(short)}`;
}

const cases = (t) => (t.guaranteed === null ? [false, true] : [t.guaranteed]);
const range = (xs) => ({ low: Math.min(...xs), high: Math.max(...xs) });
const sum = (a, b) => (a && b ? { low: a.low + b.low, high: a.high + b.high } : null);

// Everything the view shows. pullsState is the (demo-safe) stored value for the game; rates = pullRates(game.id) or null;
// reserve = pulls to keep. null without a valid pair. budget is null without a wallet (never 0).
// chances is null without a budget or a curve for both banners. When the second banner has a path rule, only the first curve is
// needed and chances has `alone` but no rows (the second curve gives a featured item, not the chosen one).
export function pairPlan(game, pullsState, { rates = null, wishName = null, reserve = 0 } = {}) {
  const pair = pairOf(game);
  if (!pair || pair.first.item || pair.second.item) return null;
  const first = trackState(game, pullsState, pair.first.id, rates);
  const second = trackState(game, pullsState, pair.second.id, rates);
  first.target = targetName(first, wishName);
  second.target = second.path ? second.chosen || `your chosen ${inSentence(second.short)}` : targetName(second, null, true);
  const have = totalPulls(pullsState?.wallet, game.pulls.rate || 160);
  const r = reserveStatus(have, reserve);
  const budget = r.free;
  const w1 = worstCase(first);
  const w2 = worstCase(second);
  const wBoth = sum(w1, w2);
  const left = isNum(budget) && w1 ? { low: Math.max(0, budget - w1.high), high: Math.max(0, budget - w1.low) } : null;
  let chances = null;
  const alone = () => range(cases(first).map((g) => chanceWithin(budget, first.pity, g, first.cfg)));
  if (isNum(budget) && first.cfg && !first.path && second.path) chances = { alone: alone() };
  else if (isNum(budget) && first.cfg && second.cfg && !first.path) {
    const combos = cases(first).flatMap((ga) => cases(second).map((gb) => strategies(budget, { ...first, guaranteed: ga }, { ...second, guaranteed: gb })));
    chances = {
      alone: alone(),
      rows: combos[0].map((row, i) => {
        const col = (k) => range(combos.map((c) => c[i][k]));
        return { key: row.key, pulls: row.pulls, first: col('first'), second: col('second'), both: col('both') };
      }),
    };
  }
  return {
    have, budget, reserve: r.set ? r.reserve : 0, first, second,
    alone: { worst: w1, ...coverage(budget, w1) },
    left,
    both: { worst: wBoth, ...coverage(budget, wBoth) },
    chances,
    pityAssumed: [first, second].filter((t) => !t.pityKnown).map((t) => t.name),
  };
}
