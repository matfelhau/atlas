// First clear (#157). The result reader (#100) owns runs, never attempts.
const { cleanTeams } = require('./teams.cjs');

const MAX_TARGETS = 20;
const MAX_ATTEMPTS = 200;
const NAME_MAX = 60;
const NOTE_MAX = 120;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const validTime = t => Number.isSafeInteger(t) && t >= 0 && t <= 8640000000000000;
const nameOf = text => typeof text === 'string' ? text.trim().slice(0, NAME_MAX) : '';

function cleanAttempt(a) {
  if (!record(a) || !validTime(a.at) || typeof a.won !== 'boolean') return null;
  const team = cleanTeams({ t: a.team }, ['t']).t;
  const note = typeof a.note === 'string' ? a.note.trim().slice(0, NOTE_MAX) : '';
  return { at: a.at, won: a.won, team, note };
}

function cleanTargets(list) {
  const targets = [];
  const seen = new Set();
  for (const t of Array.isArray(list) ? list : []) {
    if (!record(t) || typeof t.id !== 'string' || !/^t\d+$/.test(t.id) || seen.has(t.id)) continue;
    const name = nameOf(t.name);
    if (!name) continue;
    seen.add(t.id);
    const attempts = (Array.isArray(t.attempts) ? t.attempts : []).map(cleanAttempt).filter(Boolean)
      .sort((a, b) => a.at - b.at).slice(0, MAX_ATTEMPTS);
    targets.push({ id: t.id, name, attempts });
    if (targets.length === MAX_TARGETS) break;
  }
  return targets;
}

function cleanLog(value) {
  if (!record(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => record(entry)).map(([id, entry]) =>
    [id, { runs: Array.isArray(entry.runs) ? entry.runs : [], targets: cleanTargets(entry.targets) }]));
}

function applyTarget(all, gameIds, gameId, value, now, teams) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !record(value) || Object.keys(value).length !== 1) return null;
  const key = Object.keys(value)[0];
  const input = value[key];
  const entry = record(all) && Object.hasOwn(all, gameId) && record(all[gameId]) ? all[gameId] : {};
  const targets = cleanTargets(entry.targets);
  if (key === 'add') {
    const name = nameOf(input);
    if (!name || targets.length >= MAX_TARGETS || !validTime(now)) return null;
    let n = now;
    while (targets.some(t => t.id === 't' + n)) n++;
    targets.push({ id: 't' + n, name, attempts: [] });
  } else {
    const id = key === 'attempt' ? input?.id : input;
    const index = targets.findIndex(t => t.id === id);
    if (index < 0) return null;
    const { attempts } = targets[index];
    if (key === 'remove') targets.splice(index, 1);
    else if (key === 'undo') {
      if (!attempts.length) return null;
      attempts.pop();
    } else if (key === 'attempt') {
      if (!record(input) || !record(teams) || typeof input.slot !== 'string' || !Object.hasOwn(teams, input.slot) ||
          attempts.length >= MAX_ATTEMPTS || attempts.some(a => a.won)) return null;
      const attempt = cleanAttempt({ at: now, won: input.won, team: teams[input.slot], note: input.note });
      // Undo pops the latest entry. Do not backdate an attempt or fabricate a later time.
      if (!attempt || (attempts.length && attempt.at < attempts.at(-1).at)) return null;
      attempts.push(attempt);
    } else return null;
  }
  return { ...(record(all) ? all : {}), [gameId]: { ...entry, runs: Array.isArray(entry.runs) ? entry.runs : [], targets } };
}

module.exports = { MAX_TARGETS, MAX_ATTEMPTS, NAME_MAX, NOTE_MAX, cleanAttempt, cleanTargets, cleanLog, applyTarget };
