// Ren logikk for Attention shift: spilletid per måned og spill, andel av spilletiden nå mot før. Lokal tid.
// Testes i test/shift.test.mjs.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const nameOf = (g) => g.short || g.name || g.id;

// Spilletid per måned: Map 'YYYY-MM' -> { [gameId]: ms }. Økter over månedsskifte deles. Ukjente spill og ugyldige økter hoppes over.
export function byMonth(sessions, games) {
  const known = new Set((games || []).map((g) => g.id));
  const out = new Map();
  for (const s of sessions || []) {
    if (!s || !known.has(s.game) || !Number.isFinite(s.start) || !Number.isFinite(s.end) || s.end <= s.start) continue;
    let t = s.start;
    while (t < s.end) {
      const d = new Date(t);
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      const to = Math.min(s.end, next);
      const k = mkey(d.getFullYear(), d.getMonth());
      const by = out.get(k) || {};
      by[s.game] = (by[s.game] || 0) + (to - t);
      out.set(k, by);
      t = to;
    }
  }
  return out;
}

// Måneden hvert spill fikk sin første økt: { [gameId]: 'YYYY-MM' }. Spill uten økter er ikke med.
export function firstMonths(sessions, games) {
  const known = new Set((games || []).map((g) => g.id));
  const first = {};
  for (const s of sessions || []) {
    if (!s || !known.has(s.game) || !Number.isFinite(s.start) || !Number.isFinite(s.end) || s.end <= s.start) continue;
    if (first[s.game] === undefined || s.start < first[s.game]) first[s.game] = s.start;
  }
  return Object.fromEntries(Object.entries(first).map(([id, t]) => [id, mkey(new Date(t).getFullYear(), new Date(t).getMonth())]));
}

// 12 søyler for StackChart, januar til desember. Måneder etter nåværende måned er future.
export function monthlyBars(sessions, games, year, now = Date.now()) {
  const per = byMonth(sessions, games);
  const first = firstMonths(sessions, games);
  const cur = new Date(now);
  const curIdx = cur.getFullYear() * 12 + cur.getMonth();
  return MONTHS.map((name, m) => {
    const key = mkey(year, m);
    const by = per.get(key) || {};
    const ms = Object.values(by).reduce((a, b) => a + b, 0);
    const firsts = games.filter((g) => first[g.id] === key).map((g) => `${nameOf(g)} first session`);
    return { key, tick: name.slice(0, 3), title: name, ms, by, now: year * 12 + m === curIdx, future: year * 12 + m > curIdx, note: firsts.join('. ') };
  });
}

// Siste tre måneder som slutter med nåværende måned (for tidligere år: oktober til desember), og de tre før.
export function periods(year, now = Date.now()) {
  const cur = new Date(now);
  const end = year < cur.getFullYear() || year > cur.getFullYear() ? year * 12 + 11 : year * 12 + cur.getMonth();
  const span = (last) => {
    const first = last - 2;
    const at = (i) => [Math.floor(i / 12), ((i % 12) + 12) % 12];
    const [fy, fm] = at(first);
    const [ly, lm] = at(last);
    return { from: new Date(fy, fm, 1).getTime(), to: new Date(ly, lm + 1, 1).getTime(), label: `${MONTHS[fm].slice(0, 3)} to ${MONTHS[lm].slice(0, 3)}` };
  };
  return { now: span(end), before: span(end - 3) };
}

const total = (by) => Object.values(by).reduce((a, b) => a + b, 0);

// Spilletid per spill i en periode (økter klippes til perioden).
function inPeriod(sessions, games, p) {
  const known = new Set(games.map((g) => g.id));
  const by = {};
  for (const s of sessions || []) {
    if (!s || !known.has(s.game) || !Number.isFinite(s.start) || !Number.isFinite(s.end)) continue;
    const ms = Math.min(s.end, p.to) - Math.max(s.start, p.from);
    if (ms > 0) by[s.game] = (by[s.game] || 0) + ms;
  }
  return by;
}

// Andel per spill: [{ game, before, now, delta, isNew }]. before/now er hele prosent, eller null når hele perioden er uten spill.
// Spill uten tid i begge perioder er ikke med.
export function shares(sessions, games, ps) {
  const b = inPeriod(sessions, games, ps.before);
  const n = inPeriod(sessions, games, ps.now);
  const tb = total(b), tn = total(n);
  return games.filter((g) => b[g.id] || n[g.id]).map((game) => {
    const before = tb ? Math.round(((b[game.id] || 0) / tb) * 100) : null;
    const now = tn ? Math.round(((n[game.id] || 0) / tn) * 100) : null;
    const isNew = tb > 0 && !b[game.id] && !!n[game.id];
    return { game, before, now, delta: before !== null && now !== null && !isNew ? now - before : null, isNew };
  });
}

// Antall måneder med spill, på tvers av alle år.
export const playMonths = (sessions, games) => [...byMonth(sessions, games).values()].filter((by) => total(by) > 0).length;

// Hva som flyttet seg: størst endring først, jevn endring etter spillrekkefølge, bare endringer på min poeng eller mer.
export function moved(rows, max = 3, min = 5) {
  return rows
    .filter((r) => r.now !== null && r.before !== null)
    .map((r, i) => ({ r, i, change: r.isNew ? r.now : r.delta }))
    .filter((x) => Math.abs(x.change) >= min)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.i - b.i)
    .slice(0, max)
    .map(({ r }) => ({ game: r.game, text: r.isNew ? `${nameOf(r.game)} is new. It took ${r.now}% of your play time.` : `${nameOf(r.game)} went from ${r.before}% to ${r.now}% of your play time.` }));
}

// Teksten i delta-brikken. Alltid vanlig chip; "New" er strong.
export function deltaChip(row) {
  if (row.isNew) return { text: 'New', strong: true };
  if (row.delta === null) return null;
  if (row.delta >= 1) return { text: `${row.delta} points up` };
  if (row.delta <= -1) return { text: `${-row.delta} points down` };
  return { text: 'No change' };
}
