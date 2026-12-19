// Delt validering av mål (Goals): brukes av main.cjs (set-goals) og av renderen (src/goals.js).
// Lagret form: { [gameId]: [goal] }. Et mål måles alltid mot data appen allerede har (spilletid, dager,
// streak, eide karakterer), så det finnes ingen manuell framdrift. Testes i test/goals.test.cjs.
const MAX_GOALS = 30;
const MAX_TARGET = 100000;
const MAX_IDS = 500;
const KINDS = ['hours', 'days', 'streak', 'owned', 'set'];
const STATUSES = ['active', 'done', 'dropped'];

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const str = (v, max) => typeof v === 'string' && v.trim() !== '' && v.length <= max;
const num = (v) => typeof v === 'number' && Number.isFinite(v);

// "YYYY-MM-DD" som finnes i kalenderen (ingen 31. februar).
function validDay(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function cleanMetric(m) {
  if (!plain(m) || !KINDS.includes(m.kind)) return null;
  if (m.kind !== 'set') return { kind: m.kind };
  if (!Array.isArray(m.ids) || !m.ids.length || m.ids.length > MAX_IDS || !m.ids.every((i) => str(i, 80))) return null;
  return { kind: 'set', ids: [...new Set(m.ids)] };
}

// Ett rensket mål, eller null hvis det er ugyldig.
function cleanGoal(g) {
  if (!plain(g)) return null;
  if (!/^[a-z0-9-]{1,40}$/.test(g.id || '')) return null;
  if (!str(g.title, 80) || !str(g.template, 40)) return null;
  const metric = cleanMetric(g.metric);
  if (!metric) return null;
  if (!Number.isInteger(g.target) || g.target < 1 || g.target > MAX_TARGET) return null;
  if (!Number.isInteger(g.created) || g.created <= 0) return null;
  if (g.deadline !== null && g.deadline !== undefined && !validDay(g.deadline)) return null;
  if (!num(g.baseline) || g.baseline < 0 || g.baseline > MAX_TARGET) return null;
  const status = g.status === undefined ? 'active' : g.status;
  if (!STATUSES.includes(status)) return null;
  if (g.doneAt !== undefined && (!Number.isInteger(g.doneAt) || g.doneAt <= 0)) return null;
  const ms = g.milestones === undefined ? [] : g.milestones;
  if (!Array.isArray(ms) || ms.length > 8) return null;
  let prev = 0;
  for (const m of ms) {
    if (!Number.isInteger(m) || m <= prev || m >= g.target) return null;
    prev = m;
  }
  const out = { id: g.id, template: g.template, title: g.title.trim(), metric, target: g.target, created: g.created, deadline: g.deadline || null, baseline: g.baseline, status, milestones: [...ms] };
  if (status === 'done' && g.doneAt) out.doneAt = g.doneAt;
  return out;
}

// Rensket liste (ugyldig mål, duplikat-id eller for mange gir null).
function cleanGoals(list) {
  if (!Array.isArray(list) || list.length > MAX_GOALS) return null;
  const out = [];
  const ids = new Set();
  for (const g of list) {
    const c = cleanGoal(g);
    if (!c || ids.has(c.id)) return null;
    ids.add(c.id);
    out.push(c);
  }
  return out;
}

// Ny tabell etter at ett spills mål er satt, uten å endre input. Tom liste fjerner spillet.
// games = spilloppføringer; spillet må ha featuren 'goals'. Null for ukjent spill eller ugyldig liste.
function applyGoals(all, games, gameId, list) {
  const g = Array.isArray(games) ? games.find((x) => x && x.id === gameId) : null;
  if (typeof gameId !== 'string' || !g || !(g.features || []).includes('goals')) return null;
  const clean = cleanGoals(list);
  if (!clean) return null;
  const next = { ...(plain(all) ? all : {}) };
  if (clean.length) next[gameId] = clean;
  else delete next[gameId];
  return next;
}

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

function applyResolutions(all, games, year, list, currentYear = new Date().getFullYear()) {
  if (!['string', 'number'].includes(typeof year) || !/^[1-9]\d{3}$/.test(year) || !Array.isArray(games)) return null;
  const clean = cleanResolutions(list);
  if (!clean || clean.some(r => r.game !== null && !games.some(g => g?.id === r.game))) return null;
  // Only deletions are allowed after year end, including saves from a stale review.
  if (Number(year) < currentYear && clean.length) {
    const previous = cleanResolutions(all?.[year]);
    if (!previous) return null;
    const retained = previous.filter(row => clean.some(item => item.id === row.id));
    if (JSON.stringify(retained) !== JSON.stringify(clean)) return null;
  }
  const next = { ...all };
  if (clean.length) next[year] = clean;
  else delete next[year];
  return next;
}

module.exports = { RULES, MAX_RESOLUTIONS, cleanResolution, cleanResolutions, applyResolutions, sameRule, MAX_GOALS, MAX_TARGET, KINDS, STATUSES, validDay, cleanGoal, cleanGoals, applyGoals };
