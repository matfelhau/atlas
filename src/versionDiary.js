// Versjonsdagbok (Home > Week): alle spillenes versjoner på én tidsakse. Ren logikk, testet i test/version-diary.test.mjs.
// Datoene kommer fra game.patches via versionsFrom; notatene er brukerens egne (electron/versionNotes.cjs).
import shared from '../electron/versionNotes.cjs';
import { versionsFrom, splitByVersion } from './versions.js';
import { startOfDay } from './time.js';

export const { MAX_NOTE, noteKey, cleanNote, applyVersionNote } = shared;

const FALLBACK_DAYS = 90;
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

// Aksen: { from, to, ticks: [ts], today }. `rows` er versjoner ({ start, end }). Fra tidligste start til seneste slutt
// (åpne versjoner slutter i dag). Færre enn 2 versjoner gir 90 dager rundt i dag. Tikk er første dag i hver måned.
export function diaryAxis(rows, now) {
  const today = startOfDay(now);
  const list = (rows || []).filter((r) => r && Number.isFinite(r.start));
  let from = today, to = today;
  if (list.length >= 2) {
    from = Math.min(today, ...list.map((r) => r.start));
    to = Math.max(today, ...list.map((r) => (Number.isFinite(r.end) ? r.end : today)));
  }
  if (list.length < 2 || to <= from) {
    from = addDays(today, -FALLBACK_DAYS / 2);
    to = addDays(today, FALLBACK_DAYS / 2);
  }
  const ticks = [];
  const d = new Date(from);
  d.setDate(1); d.setHours(0, 0, 0, 0);
  if (d.getTime() < from) d.setMonth(d.getMonth() + 1);
  for (; d.getTime() <= to; d.setMonth(d.getMonth() + 1)) ticks.push(d.getTime());
  return { from, to, ticks, today };
}

// Akse og baner i ett: { axis, lanes }. Se diaryLanes.
export function diaryView(games, sessions, notes, now) {
  const mine = (games || []).filter((g) => g?.patches?.known?.length)
    .map((game) => ({ game, versions: versionsFrom(game, now) })).filter((l) => l.versions.length);
  const axis = diaryAxis(mine.flatMap((l) => l.versions), now);
  const span = axis.to - axis.from;
  const frac = (t) => Math.min(1, Math.max(0, (t - axis.from) / span));
  const lanes = mine.map(({ game, versions }) => {
    const own = (sessions || []).filter((s) => s && !s.demo && s.game === game.id);
    const rows = splitByVersion(own, versions);
    const saved = notes?.[game.id];
    return {
      game,
      versions: rows.map((v) => {
        const end = Number.isFinite(v.end) ? v.end : axis.to;
        const left = frac(v.start);
        const named = v.name !== null;
        const note = named && saved && Object.hasOwn(saved, noteKey(v.name)) ? saved[noteKey(v.name)] : '';
        return { name: v.name, start: v.start, end, now: v.now, estimated: !named, ms: v.ms, note, left, width: Math.max(0, frac(end) - left) };
      }),
    };
  });
  return { axis, lanes };
}

// Én bane per spill med patches: [{ game, versions: [{ name, start, end, now, estimated, ms, note, left, width }] }].
// left og width er brøker (0 til 1) av aksen.
export const diaryLanes = (games, sessions, notes, now) => diaryView(games, sessions, notes, now).lanes;
