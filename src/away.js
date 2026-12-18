// Ren logikk for "Correct play time" i Journal: lesing av klokkeslett, spilt tid og forhåndsvisning.
// Validering og lagring er delt med main-prosessen (electron/away.cjs). Testes i test/away-ui.test.mjs.
import shared from '../electron/away.cjs';
import { startOfDay, clock } from './time.js';
export const { ERR, MAX_STRETCHES, checkRanges, cleanRanges, cleanAway, applyAway, cutSessions } = shared;

const MINUTE = 60_000;

// "HH:MM" som første slike klokkeslett ved eller etter øktens start, i ms. Null når teksten ikke er et klokkeslett
// eller tidspunktet ligger utenfor økten. Fungerer også for økter over midnatt.
export function parseClock(session, text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim());
  if (!m || !session || !Number.isFinite(session.start) || !Number.isFinite(session.end)) return null;
  const h = +m[1], min = +m[2];
  if (h > 23 || min > 59) return null;
  const day = new Date(startOfDay(session.start));
  const floor = Math.floor(session.start / MINUTE) * MINUTE;
  // Alle tidspunkt der veggklokka viser h:min, på øktens startdag og dagen etter. Et klokkeslett som ikke finnes
  // (vårens hopp, 02:15 i Oslo) gir ingen treff; et som finnes to ganger (høstens 02:xx) gir begge, og vi tar det første ved eller etter øktens start.
  const hits = [];
  for (const add of [0, 1]) {
    const base = new Date(day.getFullYear(), day.getMonth(), day.getDate() + add, h, min).getTime();
    for (let k = -4; k <= 4; k++) {
      const t = base + k * 30 * MINUTE, d = new Date(t);
      if (d.getHours() === h && d.getMinutes() === min && t >= floor) hits.push(t);
    }
  }
  const t = Math.min(...hits);
  return Number.isFinite(t) && t <= session.end + MINUTE - 1 ? t : null;
}

// Spilt tid i økten når strekkene er trukket fra (ms).
export function played(session, ranges) {
  const total = Math.max(0, session.end - session.start);
  const away = (ranges || []).reduce((n, r) => n + Math.max(0, Math.min(r.to, session.end) - Math.max(r.from, session.start)), 0);
  return Math.max(0, total - away);
}

const mondayOf = (t) => {
  const d = new Date(startOfDay(t));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
};

// Spilt tid av [start, end] som ligger i perioden [from, to), strekk (og lagrede korreksjoner) i samme periode trukket fra.
const overlap = (a, b, from, to) => Math.max(0, Math.min(b, to) - Math.max(a, from));
function playedIn(s, from, to) {
  const span = s.end - s.start;
  const inside = overlap(s.start, s.end, from, to);
  if (!(span > 0) || !inside) return 0;
  if (Array.isArray(s.away)) return Math.max(0, inside - s.away.reduce((n, r) => n + overlap(r.from, r.to, from, to), 0));
  const value = Number.isFinite(s.played) ? s.played : span;
  return value * (inside / span); // rader med spilt tid uten strekk: fordelt jevnt over økten
}

// Før/etter for økten, dagen økten startet og uka (man til søn). `sessions` er spillets økter med lagrede korrigeringer
// allerede trukket fra (rader med `played`, ellers end minus start); `session` selv regnes ut fra `saved` før og `ranges` etter.
// Hver periode teller bare den delen av økten og strekkene som ligger i perioden (en økt over midnatt deles mellom dagene).
export function preview(sessions, session, ranges, saved = []) {
  const others = (Array.isArray(sessions) ? sessions : []).filter((s) => s && (!s.game || s.game === session.game) && s.start !== session.start && s.rec?.start !== session.start);
  const day = startOfDay(session.start);
  const monday = mondayOf(session.start);
  const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7).getTime();
  const d = new Date(day), nextDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const period = (from, to) => {
    const rest = others.reduce((n, s) => n + playedIn(s, from, to), 0);
    const mine = (r) => Math.max(0, overlap(session.start, session.end, from, to) - (r || []).reduce((n, x) => n + overlap(Math.max(x.from, session.start), Math.min(x.to, session.end), from, to), 0));
    return { from, before: rest + mine(saved), after: rest + mine(ranges) };
  };
  const before = played(session, saved), after = played(session, ranges);
  return {
    session: { before, after },
    day: period(day, nextDay),
    week: period(+monday, nextMonday),
  };
}

// "Away 18:20 to 19:05", flere strekk skilles med komma.
export function awayText(ranges) {
  const list = (ranges || []).filter((r) => r && Number.isFinite(r.from) && Number.isFinite(r.to));
  return list.length ? `Away ${list.map((r) => `${clock(r.from)} to ${clock(r.to)}`).join(', ')}` : '';
}

// Tiden i et felt i korrigeringspanelet. Står teksten uendret fra det lagrede strekket, brukes det lagrede tidspunktet
// (med sekunder), så en lagring uten endringer aldri flytter grensene. Ellers leses teksten som et nytt klokkeslett.
export function fieldTime(session, text, stored, shown) {
  if (Number.isFinite(stored) && text === shown(stored)) return stored;
  return text ? parseClock(session, text) : null;
}
