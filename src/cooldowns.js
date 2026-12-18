// Rene hjelpere for Cooldowns (spec 126). Validering og lagring ligger i electron/cooldowns.cjs (delt med main).
// Alle tider er faste klokkeslett i brukerens tid. Ingen nedtelling, ingen "om n timer".
import cooldowns from '../electron/cooldowns.cjs';
import { items, isDone, nextReset } from './checklist.js';

export const { applyCooldown, cleanEntry } = cooldowns;
export const read = cooldowns.read;

const HOUR = 3600e3;
export const STALE = 7 * 24 * HOUR;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');
const num = (v) => typeof v === 'number' && Number.isFinite(v);

// "Thu 18 Dec 14:20" i maskinens tid. '' ved ugyldig tid.
export function stamp(ms) {
  if (!num(ms)) return '';
  const d = new Date(ms);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// unknown (ingen avlesning), running (klar senere), ready (klar for under en uke siden), stale (eldre), idle (hentet, ikke startet igjen).
export function cooldownState(entry, now) {
  if (!entry || !num(now)) return 'unknown';
  if (entry.readyAt === null) return 'idle';
  if (!num(entry.readyAt)) return 'unknown';
  if (entry.readyAt > now) return 'running';
  return now - entry.readyAt < STALE ? 'ready' : 'stale';
}

// Kortene for ett spill i rekkefølgen fra spillfilen. entries = lagret { id: entry } for spillet, checks = sjekklistens avkrysninger.
export function cards(game, entries, checks, now) {
  const out = [];
  for (const c of Array.isArray(game?.cooldowns) ? game.cooldowns : []) {
    if (Array.isArray(c.hours)) {
      const e = entries?.[c.id];
      out.push({ id: c.id, name: c.name, kind: 'timer', state: cooldownState(e, now), readyAt: e?.readyAt ?? null, at: e?.at ?? null, hours: c.hours });
    } else if (c.checklist) {
      const item = items(game).find((i) => i.id === c.checklist && i.kind === 'weekly');
      if (!item) continue;
      const done = isDone(item, checks, now);
      out.push({ id: c.id, name: c.name, kind: 'checklist', state: done ? 'done' : 'open', done, resetAt: nextReset(now, item.reset, item.day), readyAt: null, at: null, hours: [] });
    }
  }
  return out;
}

// "Last confirmed Thu 18 Dec 14:20", eller '' når det ikke finnes noen avlesning.
export const confirmedText = (card) => (card?.kind === 'timer' && num(card.at) ? `Last confirmed ${stamp(card.at)}` : '');

// Statuslinjen i kortet. Faste klokkeslett, aldri relativ tid.
export function readyText(card, now) {
  if (!card) return '';
  if (card.kind === 'checklist') return card.resetAt === null ? '' : `Resets ${stamp(card.resetAt)}`;
  switch (card.state) {
    case 'running': return `Ready ${stamp(card.readyAt)}`;
    case 'ready': return `Ready since ${stamp(card.readyAt)}. Collect it in game, then mark it here.`;
    case 'stale': return 'Last confirmed more than a week ago.';
    case 'idle': return `Collected ${stamp(card.at)}. Not started again.`;
    default: return card.hours?.length ? 'Start it in game, then press Started now.' : 'The length is not confirmed yet.';
  }
}
