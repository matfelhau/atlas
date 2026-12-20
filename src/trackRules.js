// Sporingsregler (spec 206): ren logikk for Settings › Tracking. Teksten og tallene i kortene bygges her, ikke i komponenten.
import { duration } from './time.js';
import trackRules from '../electron/trackrules.cjs';
import { GAP_CHOICES } from '../electron/sessionmerge.cjs';

const KEYS = ['mergeGap', 'minSession', 'idleTimeout'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const choice = (value, label) => ({ value, label });

// De tre velgerne med tekst og valg. draft: { mergeGap, minSession, idleTimeout }.
export function ruleRows(draft) {
  return [
    { key: 'mergeGap', title: 'Join short breaks', text: 'Sessions in the same game with a shorter break than this show as one session, break included. A pause is never joined.',
      value: draft.mergeGap, choices: GAP_CHOICES.map((m) => choice(m, m ? `Under ${m} min` : 'Off')) },
    { key: 'minSession', title: 'Minimum session', text: 'Shorter sessions are left out of totals and lists. Sessions with a note or a correction always show.',
      value: draft.minSession, choices: trackRules.MIN_CHOICES.map((m) => choice(m, `${m} min`)) },
    { key: 'idleTimeout', title: 'Idle timeout', text: 'Stop counting after this long with no keyboard or mouse input. Works for sessions recorded from now on. Controller play may look idle.',
      value: draft.idleTimeout, choices: trackRules.IDLE_CHOICES.map((m) => choice(m, m ? `${m} min` : 'Off')) },
  ];
}

// Rader med før og etter for forhåndsvisningen. Tom liste uten rapport.
export function previewRows(report) {
  if (!report) return [];
  const { before: b, after: a } = report;
  return [
    { label: 'Sessions', before: String(b.sessions), after: String(a.sessions) },
    { label: 'Median session', before: duration(b.median), after: duration(a.median) },
    { label: 'Days played', before: String(b.days), after: String(a.days) },
  ];
}

// Enkelttall for utkastet.
export function singleRows(report) {
  if (!report) return [];
  return [
    { label: 'Idle time removed', value: duration(report.idleRemoved) },
    { label: 'Sessions joined', value: String(report.joined) },
    { label: 'Short launches left out', value: String(report.short) },
  ];
}

// Chip over forskjellen i total spilletid. Vanlig chip: Atlas vurderer ikke mer eller mindre spilling.
export function changeChip(report) {
  if (!report) return '';
  const diff = report.after.ms - report.before.ms;
  if (Math.round(Math.abs(diff) / 60_000) === 0) return 'No change';
  return diff < 0 ? `${duration(-diff)} less` : `${duration(diff)} more`;
}

export function dayLabel(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${DAY_NAMES[date.getDay()]} ${d} ${MONTH_NAMES[m - 1]}`;
}

// Opptil tre dager med størst forskjell.
export function biggestRows(report, games = []) {
  if (!report) return [];
  const name = (id) => games.find((g) => g.id === id)?.name || id;
  return (report.biggest || []).map((r) => ({ key: `${r.day}|${r.game}`, label: `${dayLabel(r.day)} · ${name(r.game)}`, value: `${duration(r.before)} to ${duration(r.after)}` }));
}

// Alle prosesser for alle spill. counted er false for et spill som er slått av under Games.
export function programRows(games, disabledGames = []) {
  const off = new Set(disabledGames);
  return (games || []).flatMap((g) => (g.processes || []).map((exe) => ({ exe, game: g.name, counted: !off.has(g.id) })));
}

export const dirty = (saved, draft) => KEYS.some((k) => saved?.[k] !== draft?.[k]);

// Under Idle timeout når ingen økt har stille-data. Bare når en timeout er valgt.
export function idleHint(report, draft) {
  if (!report || report.withIdle > 0) return '';
  return draft && !(draft.idleTimeout > 0) ? '' : 'No session has idle data yet.';
}

export const idleNote = (report) => (report ? `${report.withIdle} of ${report.total} sessions have idle data` : '');

export const savedRules = (settings) => ({ mergeGap: settings.mergeGap, minSession: settings.minSession, idleTimeout: settings.idleTimeout });
