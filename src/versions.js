// Spilletid per spillversjon (patch) og "patch rhythm": snitt minutter per versjonsdag.
// Rene funksjoner; datoene kommer fra game.patches (se electron/games/index.cjs).
// Grenser er lokal midnatt på patchdagen, og dagsindeks telles i kalenderdager (ikke 24 t),
// slik at sommertid ikke flytter tid over på feil dag.
import { parseDay, startOfDay } from './time.js';

const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
// Hele kalenderdager fra a til b (lokal tid; klokkeslettet teller ikke, og sommertid påvirker ikke).
const dayDiff = (a, b) => {
  const u = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((u(b) - u(a)) / 86_400_000);
};

// Versjoner som har startet innen `now`: [{ name, start, end, days, elapsed, now }].
// Kjente patcher gir navn; med "cycle" fortsetter listen uten navn (name: null) siden vi ikke gjetter versjonsnummer.
// Uten cycle er siste versjon åpen (end: null, days: dager til nå). Spill uten patches gir [].
export function versionsFrom(game, now) {
  const p = game?.patches;
  if (!p?.known?.length || !Number.isFinite(now)) return [];
  const starts = p.known.map(([name, date]) => ({ name, start: parseDay(date) }));
  if (p.cycle) {
    let last = starts[starts.length - 1].start;
    for (;;) {
      last = addDays(last, p.cycle);
      if (last > now) break;
      starts.push({ name: null, start: last });
    }
  }
  const out = starts.filter((v) => v.start <= now).map((v, i, all) => {
    const next = all[i + 1]?.start ?? (p.cycle ? addDays(v.start, p.cycle) : null);
    return { name: v.name, start: v.start, end: next, days: 0, elapsed: 0, now: false };
  });
  for (const v of out) {
    const open = v.end === null || v.end > now;
    v.now = open && v === out[out.length - 1];
    const so = dayDiff(v.start, now) + 1; // dager til og med i dag
    v.days = v.end === null ? so : dayDiff(v.start, v.end);
    v.elapsed = Math.min(v.days, so);
  }
  return out;
}

// Én økt kuttes ved hver versjonsgrense: { v: indeks i versions, start, end }[].
function cut(s, versions) {
  const out = [];
  versions.forEach((v, i) => {
    const a = Math.max(s.start, v.start), b = Math.min(s.end, v.end ?? Infinity);
    if (b > a) out.push({ v: i, start: a, end: b });
  });
  return out;
}

// Kutter en bit ved lokal midnatt: { day: dagsindeks fra versjonsstart, ms }[].
function perDay(piece, version) {
  const out = [];
  let day = dayDiff(version.start, piece.start);
  let t = piece.start;
  while (t < piece.end) {
    const next = Math.min(piece.end, addDays(version.start, day + 1));
    if (next <= t) break;
    out.push({ day, ms: next - t });
    t = next;
    day++;
  }
  return out;
}

// Økter (alle for ett spill) fordelt på versjoner: [{ ...versjon, ms, sessions, byDay: Map(dagsindeks -> ms) }].
// "sessions" teller økter som har tid i versjonen; en økt over en grense teller i begge.
export function splitByVersion(sessions, versions) {
  const rows = versions.map((v) => ({ ...v, ms: 0, sessions: 0, byDay: new Map() }));
  for (const s of sessions || []) {
    if (!s || !(s.end > s.start)) continue;
    for (const piece of cut(s, versions)) {
      const r = rows[piece.v];
      r.sessions++;
      for (const { day, ms } of perDay(piece, versions[piece.v])) {
        r.ms += ms;
        r.byDay.set(day, (r.byDay.get(day) || 0) + ms);
      }
    }
  }
  return rows;
}

// Tabellrader med dager spilt, snitt per økt og andel av total tid.
export function versionTable(sessions, versions) {
  const rows = splitByVersion(sessions, versions);
  const total = rows.reduce((n, r) => n + r.ms, 0);
  return rows.map((r) => ({
    ...r,
    played: r.byDay.size,
    avg: r.sessions ? r.ms / r.sessions : 0,
    share: total ? r.ms / total : 0,
  }));
}

// Snitt ms per versjonsdag (indeks 0 = patchdagen) over avsluttede versjoner, mot inneværende versjon så langt.
// Bare versjoner som startet etter første registrerte økt teller i snittet, ellers trekker tomme dager det ned.
// Returnerer { avg: number[], current: (number|null)[], past: antall versjoner i snittet, len }.
export function rhythm(sessions, versions, len = 42) {
  const rows = splitByVersion(sessions, versions);
  const first = Math.min(...(sessions || []).filter((s) => s && s.end > s.start).map((s) => s.start));
  const past = rows.filter((r) => !r.now && r.end !== null && r.start >= startOfDay(first));
  const cur = rows.find((r) => r.now);
  // Dag d snittes bare over versjoner som faktisk har en dag d (patcher kan være kortere enn len).
  const avg = Array.from({ length: len }, (_, d) => {
    const has = past.filter((r) => d < r.days);
    return has.length ? has.reduce((n, r) => n + (r.byDay.get(d) || 0), 0) / has.length : 0;
  });
  const upto = cur ? Math.min(len, cur.elapsed) : 0;
  const current = Array.from({ length: len }, (_, d) => (cur && d < upto ? cur.byDay.get(d) || 0 : null));
  return { avg, current, past: past.length, len };
}

// Andel av tiden i gjennomsnittsversjonen som faller på de 7 første dagene (0 uten data).
export function firstWeekShare(rh) {
  const all = rh.avg.reduce((n, v) => n + v, 0);
  return all ? rh.avg.slice(0, 7).reduce((n, v) => n + v, 0) / all : 0;
}
