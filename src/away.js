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
  let t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, min).getTime();
  const floor = Math.floor(session.start / MINUTE) * MINUTE;
  if (t < floor) t = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, h, min).getTime();
  return t <= session.end + MINUTE - 1 ? t : null;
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

// Før/etter for økten, dagen økten startet og uka (man til søn). `sessions` er spillets økter med lagrede korrigeringer
// allerede trukket fra (rader med `played`, ellers end minus start); `session` selv regnes ut fra `saved` før og `ranges` etter.
export function preview(sessions, session, ranges, saved = []) {
  const value = (s) => (Number.isFinite(s.played) ? s.played : s.end - s.start);
  const others = (Array.isArray(sessions) ? sessions : []).filter((s) => s && (!s.game || s.game === session.game) && s.start !== session.start && s.rec?.start !== session.start);
  const day = startOfDay(session.start);
  const monday = mondayOf(session.start);
  const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7).getTime();
  const sum = (from, to) => others.filter((s) => s.start >= from && s.start < to).reduce((n, s) => n + value(s), 0);
  const d = new Date(day), nextDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const dayRest = sum(day, nextDay), weekRest = sum(+monday, nextMonday);
  const before = played(session, saved), after = played(session, ranges);
  return {
    session: { before, after },
    day: { from: day, before: dayRest + before, after: dayRest + after },
    week: { from: +monday, before: weekRest + before, after: weekRest + after },
  };
}

// "Away 18:20 to 19:05", flere strekk skilles med komma.
export function awayText(ranges) {
  const list = (ranges || []).filter((r) => r && Number.isFinite(r.from) && Number.isFinite(r.to));
  return list.length ? `Away ${list.map((r) => `${clock(r.from)} to ${clock(r.to)}`).join(', ')}` : '';
}
