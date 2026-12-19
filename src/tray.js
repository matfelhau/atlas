// Ren logikk for tray-panelet (#/tray): tall og hurtigvalg. Ingen tikkende verdier.
import { week, startOfDay, gameEvents, resetEvents, comingUp, eventTitle } from './time.js';
import { doNow } from './doNow.js';
import { busyDay, isOn } from './busyDay.js';

// Spilletid i dag og denne uken (mandag til søndag), i ms.
export function totals(sessions, now = Date.now()) {
  const days = week(sessions || [], now);
  return { today: days.find((d) => d.now)?.ms || 0, week: days.reduce((n, d) => n + d.ms, 0) };
}

// Spillene sortert etter sist spilt (nyeste først), maks n. `last` er 0 om spillet aldri er målt.
export function quickGames(games, sessions, n = 3) {
  const last = {};
  for (const s of sessions || []) if (s.end > (last[s.game] || 0)) last[s.game] = s.end;
  return (games || [])
    .map((g, i) => ({ g, last: last[g.id] || 0, i }))
    .sort((a, b) => b.last - a.last || a.i - b.i)
    .slice(0, n)
    .map(({ g, last: l }) => ({ game: g, last: l }));
}

// Neste hendelser (patch, bannerfase, nullstilling) på tvers av spill, ferdig med tittel.
// Samme kilder som "Coming up" på Library, men uten ønskeliste for å holde panelet lite.
export function upcoming(games, now = Date.now(), n = 3) {
  const today = startOfDay(now);
  const until = new Date(today + 1000 * 3600 * 24 * 100).getTime();
  const list = (games || []).flatMap((g) => [...gameEvents(g, until), ...resetEvents(g, today, until)]
    .filter((e) => e.day >= today).map((e) => ({ ...e, title: eventTitle(e, g) })));
  return comingUp(list, n, n).map((e) => ({ title: e.title, game: e.game, day: e.day, at: e.at || null, expected: !!e.expected }));
}

// "Do now" i tray-panelet (spec 164): første rad per spill fra samme liste og rekkefølge som Home › Today.
// Med Busy day på brukes Busy day-listen. Ingenting scores eller filtreres her, og ukjent status vises aldri som ferdig.
// Gir { rows: [{ key, game, kind, title, reason }], more, calm, hidden, busy }.
export function leftToday(state, mods = {}, now = Date.now(), details = {}, max = 3) {
  const d = doNow(state, mods, now, Infinity, details);
  if (d.hidden) return { rows: [], more: 0, calm: false, hidden: true, busy: false };
  let busy = false;
  let list = d.rows;
  if (isOn(state?.settings?.busyDay, now)) {
    const b = busyDay(state, mods, now, details);
    if (b.available) { busy = true; list = b.rows; }
  }
  const seen = new Set();
  const rows = [];
  for (const r of list) {
    if (seen.has(r.game)) continue;
    seen.add(r.game);
    if (rows.length < max) rows.push({ key: r.key, game: r.game, kind: r.kind, title: r.title, reason: r.reason });
  }
  return { rows, more: list.length - rows.length, calm: list.length === 0, hidden: false, busy };
}

export const moreText = (more) => `${more} more in Atlas`;

// Explicit Home Today route. "#/" counts as no route, so a start page would override it.
export const HOME_TODAY_HREF = '#/home';
