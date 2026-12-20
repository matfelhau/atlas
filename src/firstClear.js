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

// Main pushes authoritative IDs, times and teams on success. Keep run updates
// independent, including when an optimistic change has to be rolled back.
function withTargets(state, gameId, targets, sample) {
  const entry = state.endgameLog?.[gameId] || { runs: [] };
  const demos = (state.endgameTargetsDemo || []).filter(id => id !== gameId);
  if (sample) demos.push(gameId);
  return { ...state, endgameTargetsDemo: demos, endgameLog: {
    ...state.endgameLog, [gameId]: { ...entry, targets },
  } };
}

export function createTargetSync(write, setState) {
  const pending = new Set();
  return async (state, gameId, value) => {
    if (pending.has(gameId)) return false;
    const sample = state.endgameTargetsDemo?.includes(gameId);
    const local = sample && !Object.hasOwn(value, 'add');
    const before = state.endgameLog?.[gameId]?.targets || [];
    // A successful reply can arrive before the state push with main's ID.
    // Never issue another edit using a provisional list.
    if (before.some(t => t.pendingId)) return false;
    const base = sample && !local ? {} : state.endgameLog;
    const teams = state.sampleTeams?.[gameId] ? null : state.teams?.[gameId];
    const next = log.saveTarget(base, state.games, gameId, value, Date.now(), teams);
    if (!next) return false;
    const targets = next[gameId].targets;
    // Renderer only. The pushed state replaces this provisional row, even
    // when the two clocks happened to generate the same ID.
    if (Object.hasOwn(value, 'add')) targets.at(-1).pendingId = true;
    setState(prev => withTargets(prev, gameId, targets, local));
    if (local) return true;
    pending.add(gameId);
    try {
      if (await write(gameId, value)) return true;
    } catch {
      // A disconnected IPC bridge is also a failed save.
    } finally {
      pending.delete(gameId);
    }
    setState(prev => prev.endgameLog?.[gameId]?.targets === targets
      ? withTargets(prev, gameId, before, sample) : prev);
    return false;
  };
}
