// Ren logikk for "Reset lanes" på Home › Week: to uker, ett spor per spill, med bannere (felt),
// og merker for event-slutt, patch, ukentlig/endgame-nullstilling på samme dagakse. Testes i test/lanes.test.mjs.
// Gjenbruker eksisterende data (gameEvents, resetEvents, nextReset, banners, events); ingen nye kilder.
// Alt regnes i lokale kalenderdager, så sommertid (23/25-timers døgn) ikke forskyver noe.
import { build, open, listed } from './events.js';
import expiring from '../electron/expiring.cjs';
import { nextReset, items } from './checklist.js';
import { withPhases } from './banners.js';
import { capRows } from './weeklyCaps.js';
import { gameEvents, resetEvents, startOfDay, clock, DAY } from './time.js';

export const WINDOW_DAYS = 14;

// Lokal midnatt `n` kalenderdager etter `from` (from er en lokal midnatt).
const addDays = (from, n) => { const d = new Date(from); d.setDate(d.getDate() + n); return d.getTime(); };

// Antall hele lokale kalenderdager fra `from` til `t` (negativt før).
function dayIndex(from, t) {
  const a = new Date(from), b = new Date(t);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
}

// Vinduet: fra lokal midnatt i dag, `days` kalenderdager, to er eksklusiv.
export function windowOf(now, days = WINDOW_DAYS) {
  const from = startOfDay(now);
  return { from, to: addDays(from, days), days: Array.from({ length: days }, (_, i) => addDays(from, i)) };
}

// Hvilke ukentlige nullstillinger (ms) som faller i [from, to). Spillets nullstilling har fast tidssone, så de er nøyaktig 7 døgn fra hverandre.
export function weeklyResets(game, from, to) {
  const w = items(game).find((i) => i.kind === 'weekly');
  if (!w) return [];
  const out = [];
  for (let t = nextReset(from - 1, w.reset, w.day); t !== null && t < to; t += 7 * DAY) out.push(t);
  return out;
}

// Legger felt i så få rader som mulig uten overlapp.
function rows(bars) {
  const ends = [];
  return bars.map((b) => {
    let r = ends.findIndex((e) => e < b.from);
    if (r < 0) r = ends.length;
    ends[r] = b.to;
    return { ...b, row: r };
  });
}

const DEADLINE = new Set(['banner-end', 'event', 'claim', 'shop', 'patch', 'reset']);

// Ett spor: { game, bars, marks, daily, caps, empty }.
//  bars:  bannerfelt { from, to (indeks, inklusiv), label, row, cutStart, cutEnd }
//  marks: merker per dag { index, day, items: [{ kind, label, at? }] } (banner-end, event, patch, reset)
//  caps:  ukentlige tak (spec 141), rader fra capRows(); tomt for spill uten weeklyCaps
//  daily: klokkeslett for daglig nullstilling (lokalt), eller null. Vises som tekst, regnes ikke som frist.
export function lane(game, state, now, win = windowOf(now)) {
  const n = win.days.length;
  const bars = [];
  const marks = new Map();
  const mark = (t, kind, label, at, text) => {
    const i = dayIndex(win.from, t);
    if (i < 0 || i >= n) return;
    if (!marks.has(i)) marks.set(i, { index: i, day: win.days[i], items: [] });
    marks.get(i).items.push({ kind, label, ...(at ? { at } : {}), ...(text ? { text } : {}) });
  };

  const banners = withPhases((Array.isArray(state?.banners?.[game.id]) ? state.banners[game.id] : []).filter((b) => b && typeof b === 'object'))
    .filter((b) => Number.isFinite(b?.start) && Number.isFinite(b?.end) && b.end > b.start && b.end > win.from && b.start < win.to)
    .sort((a, b) => a.start - b.start);
  const cells = banners.map((b) => {
    const s = dayIndex(win.from, b.start), e = dayIndex(win.from, b.end);
    return { from: Math.max(0, s), to: Math.min(n - 1, e), cutStart: s < 0, cutEnd: e > n - 1,
      label: b.version ? `Banner ${b.version}${b.phase > 1 || banners.some((x) => x !== b && x.version === b.version) ? ` phase ${b.phase}` : ''}` : 'Banner' };
  });
  bars.push(...rows(cells));
  for (const b of banners) mark(b.end, 'banner-end', 'Banner ends', b.end);

  let list = [];
  try { list = build(game.id, state?.eventFeed?.[game.id], state?.events?.[game.id], now); } catch { list = []; }
  for (const e of open(list, now)) if (e.end >= win.from && e.end < win.to) mark(e.end, 'event', e.name, e.end);
  // Claim- og shop-frister (idé 136): bare de brukeren har lagt inn, og bare de som ikke er over.
  for (const e of listed(list, now)) {
    if (e.claim > now) mark(e.claim, 'claim', e.name, e.claim, `Claim ${e.name}`);
    if (e.shop > now) mark(e.shop, 'shop', e.name, e.shop, `Shop ${e.name}`);
  }
  for (const x of expiring.dates(game, now, win.to - 1)) mark(x.at, x.kind, x.name, x.at, `${x.kind === 'shop' ? 'Shop' : 'Claim'} ${x.name}`);

  try {
    for (const p of gameEvents(game, win.to)) if (p.kind === 'update' && p.day >= win.from && p.day < win.to) mark(p.day, 'patch', `${p.expected ? 'Expected ' : ''}${p.version ?? 'Update'}`, p.at || undefined);
  } catch { /* spill uten patchdata */ }

  for (const t of weeklyResets(game, win.from, win.to)) mark(t, 'reset', 'Weekly reset', t);
  for (const r of resetEvents(game, win.from, win.to - 1)) mark(r.at ?? r.day, 'reset', r.name, r.at || undefined);

  const d = items(game).find((i) => i.kind === 'daily');
  const dailyAt = d ? nextReset(win.from - 1, d.reset) : null;
  const list2 = [...marks.values()].sort((a, b) => a.index - b.index);
  const caps = capRows(game, state?.weeklyCaps, state?.checklist?.checks, now);
  return { game, bars, marks: list2, daily: dailyAt === null ? null : clock(dailyAt), caps, empty: !bars.length && !list2.length && dailyAt === null && !caps.length };
}

// Alle spor + travle dager (2 eller flere spill med frist samme dag).
// state = { games, banners, events, eventFeed }. Gir { from, to, days: [{ day, index, today, busy }], lanes, busy: [{ index, day, games, items }] }.
export function lanes(state, now = Date.now(), days = WINDOW_DAYS) {
  const win = windowOf(now, days);
  const games = Array.isArray(state?.games) ? state.games : [];
  const ls = games.map((g) => lane(g, state, now, win));
  const busy = [];
  const out = win.days.map((day, index) => {
    const hit = [];
    for (const l of ls) {
      const m = l.marks.find((x) => x.index === index);
      const its = m ? m.items.filter((i) => DEADLINE.has(i.kind)) : [];
      if (its.length) hit.push({ game: l.game.id, items: its });
    }
    const isBusy = hit.length >= 2;
    if (isBusy) busy.push({ index, day, games: hit.map((h) => h.game), items: hit.flatMap((h) => h.items.map((i) => ({ ...i, game: h.game }))) });
    return { day, index, today: index === 0, busy: isBusy };
  });
  return { from: win.from, to: win.to, days: out, lanes: ls, busy };
}
