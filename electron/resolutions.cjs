// Isolated until the Insights integration moves these validators into goals.cjs.
const MAX_RESOLUTIONS = 8;
const LIMITS = { 'max-hours-month': 744, 'min-hours-week': 168, 'min-days-week': 7, 'no-late': 23 };
const RULES = Object.keys(LIMITS);
const validId = id => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);
const validGame = game => typeof game === 'string' && game.length <= 80 && game.trim().length > 0;

function cleanResolution(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const { id, created, kind, game, goal, rule, n } = r;
  if (!validId(id) || !Number.isSafeInteger(created) || created <= 0 || created > 8640000000000000) return null;
  if (kind === 'goal') return validGame(game) && validId(goal) ? { id, created, kind, game, goal } : null;
  if (kind !== 'rule' || !RULES.includes(rule) || (game !== null && !validGame(game))) return null;
  if (!Number.isInteger(n) || (rule === 'no-late' ? ![22, 23, 0, 1, 2, 3, 4].includes(n) : n < 1 || n > LIMITS[rule])) return null;
  return { id, created, kind, rule, game, n };
}

const sameRule = (a, b) => a.kind === 'rule' && b.kind === 'rule' && a.rule === b.rule && a.game === b.game && a.n === b.n;

function cleanResolutions(list) {
  if (!Array.isArray(list) || list.length > MAX_RESOLUTIONS) return null;
  const out = [];
  for (const value of list) {
    const r = cleanResolution(value);
    if (!r || out.some(x => x.id === r.id || sameRule(x, r))) return null;
    out.push(r);
  }
  return out;
}

function applyResolutions(all, games, year, list) {
  if (!['string', 'number'].includes(typeof year) || !/^[1-9]\d{3}$/.test(year) || !Array.isArray(games)) return null;
  const clean = cleanResolutions(list);
  if (!clean || clean.some(r => r.game !== null && !games.some(g => g?.id === r.game))) return null;
  const next = { ...all };
  if (clean.length) next[year] = clean;
  else delete next[year];
  return next;
}

module.exports = { RULES, MAX_RESOLUTIONS, cleanResolution, cleanResolutions, applyResolutions, sameRule };
