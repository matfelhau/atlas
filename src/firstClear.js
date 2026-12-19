import log from '../electron/endgame-log.cjs';
import { uiDate } from './labels.js';

export const { cleanTargets, applyTarget, MAX_TARGETS, MAX_ATTEMPTS, NAME_MAX, NOTE_MAX } = log;
export const isCleared = target => !!target?.attempts?.some(a => a.won);

function compare(fail, win) {
  const before = new Set(fail?.team?.filter(Boolean));
  const after = new Set(win?.team?.filter(Boolean));
  if (!before.size || !after.size) return null;
  return { in: [...after].filter(id => !before.has(id)), out: [...before].filter(id => !after.has(id)) };
}

export function summary(target) {
  const dates = new Set();
  let attempts = 0, fail = null, win = null;
  for (const attempt of target?.attempts || []) {
    attempts++;
    dates.add(new Date(attempt.at).toDateString());
    if (attempt.won) {
      win = attempt;
      break;
    }
    fail = attempt;
  }
  return { attempts, days: dates.size, fail, win, changed: compare(fail, win) };
}

export function changedText(changed, nameOf) {
  if (!changed) return 'Unknown. One of the two attempts has no saved team.';
  if (!changed.in.length && !changed.out.length) return 'Same four characters as the last failed attempt.';
  const names = ids => ids.map(nameOf).join(', ') || 'None';
  return `In: ${names(changed.in)}. Out: ${names(changed.out)}.`;
}

export const attemptTitle = (n, attempt) => `Attempt ${n} · ${uiDate(attempt.at, { day: 'numeric', month: 'short' })}`;

export function slotChoices(teamsCfg) {
  return (teamsCfg?.groups || []).flatMap(group => group.slots.map(slot => ({
    key: slot.key, label: group.slots.length === 1 ? group.title : `${group.title}: ${slot.title}`,
  })));
}
