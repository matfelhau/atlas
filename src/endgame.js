import { uiDate as dm } from './labels.js';
// Rene hjelpere for Next cycle readiness (Progress › Endgame og Home › Week). Testes i test/endgame.test.mjs.
// Ingen React og ingen spillnavn her: modusene og lagplassene kommer fra spillmodulen (mod.endgame).
import { resetEvents, serverTime, parseDay, clock } from './time.js';
import shared from '../electron/endgame-log.cjs';
import { mergeTargets, targetRows } from './targets.js';

const DAY = 86_400_000;
export const LOOK_AHEAD = 45 * DAY;
export const HOME_DAYS = 7;
export const TEAM_SIZE = 4;
export const WISH_MAX = 50;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const validDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDay(s)) && new Date(parseDay(s)).getDate() === Number(s.slice(8, 10));

// Gyldige sykluser: ukjent modus, ugyldig dato, ukjent plass og fiender uten navn fjernes.
export function cleanCycles(raw, modes, elementNames) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const c of raw) {
    const mode = (modes || []).find((m) => m.name === c?.mode);
    if (!mode || !validDay(str(c.start)) || !Array.isArray(c.halves)) continue;
    const halves = [];
    for (const h of c.halves) {
      if (!mode.halves.some((x) => x.slot === h?.slot)) continue;
      const enemies = (Array.isArray(h.enemies) ? h.enemies : []).filter((e) => str(e?.name)).map((e) => ({ name: str(e.name), boss: e.boss === true }));
      const elements = (Array.isArray(h.elements) ? h.elements : []).map(str).filter((e) => e && (!elementNames || elementNames.includes(e)));
      halves.push({ slot: h.slot, enemies, ...(elements.length ? { elements } : {}) });
    }
    if (halves.length) out.push({ mode: mode.name, start: str(c.start), source: str(c.source), halves });
  }
  return out;
}

// Neste nullstilling for en modus etter `now`, eller null (ukjent modus eller spill uten resets).
export function nextReset(game, modeName, now) {
  const at = resetEvents(game, now, now + LOOK_AHEAD).find((e) => e.name === modeName && e.at > now)?.at;
  return at ? { at } : null;
}

const resetSpec = (game, modeName) => (game.resets || []).find((r) => r.name === modeName)?.at;

// Syklusen som hører til neste nullstilling, ellers den som går nå. { cycle, at, when: 'next' | 'current' } eller null.
export function pickCycle(cycles, game, mode, now) {
  const spec = resetSpec(game, mode);
  const mine = (cycles || []).filter((c) => c.mode === mode);
  const startsAt = (c) => serverTime(parseDay(c.start), spec);
  const next = nextReset(game, mode, now);
  if (next) {
    const cycle = mine.find((c) => startsAt(c) === next.at);
    if (cycle) return { cycle, at: next.at, when: 'next' };
  }
  const prev = resetEvents(game, now - LOOK_AHEAD, now).filter((e) => e.name === mode && e.at <= now).pop();
  const cycle = prev && mine.find((c) => startsAt(c) === prev.at);
  return cycle ? { cycle, at: prev.at, when: 'current' } : null;
}

const round1 = (n) => Math.round(n * 10) / 10;
const val = (s, n) => (s.pct ? `${round1(n)}%` : Math.round(n).toLocaleString('en-US'));

// Status for én halvdel. team = fire id-er eller null. ctx = { owned: Set, chars: { id: { name, element, rarity } }, rows: { id: targetRows } }.
export function halfStatus(half, team, ctx) {
  const ids = Array.isArray(team) ? team.slice(0, TEAM_SIZE) : [];
  if (ids.length < TEAM_SIZE || ids.some((id) => !id)) return { status: 'notReady', reason: 'No full team saved' };
  const name = (id) => ctx.chars?.[id]?.name || id;
  const gone = ids.find((id) => !ctx.owned?.has(id));
  if (gone) return { status: 'notReady', reason: `${name(gone)} is not owned` };
  const rowsOf = (id) => ctx.rows?.[id] || [];
  if (!ids.some((id) => rowsOf(id).length)) return { status: 'unknown', reason: 'No build targets for this team' };
  for (const id of ids) if (rowsOf(id).some((r) => r.current === null)) return { status: 'unknown', reason: `${name(id)} is not scanned` };

  const misses = [];
  for (const id of ids) {
    for (const r of rowsOf(id)) {
      if (r.status === 'under') misses.push(`${name(id)} ${r.short} ${val(r, r.current)} of ${val(r, r.target.min)}`);
      else if (r.status === 'over') misses.push(`${name(id)} ${r.short} ${val(r, r.current)}, target up to ${val(r, r.target.max)}`);
    }
  }
  const want = half?.elements || [];
  if (want.length && !ids.some((id) => want.includes(ctx.chars?.[id]?.element))) misses.push(`No ${want.join(' or ')} character`);
  if (!misses.length) return { status: 'ready', reason: '' };
  return { status: misses.length >= 3 ? 'notReady' : 'close', reason: misses[0] };
}

// Andel av målene som er nådd (ukjent teller som 0). Uten mål: 0.
export function share(rows) {
  return rows?.length ? rows.filter((r) => r.status === 'met').length / rows.length : 0;
}

// Fire eide figurer til en halvdel eller boss: element i `elements` (ikke i `avoid`), så andel mål nådd, så sjeldenhet, så navn. null med færre enn fire.
export function suggestTeam(half, ctx, used = new Set()) {
  const want = half?.elements || [];
  const skip = half?.avoid || [];
  const pool = [...(ctx.owned || [])].filter((id) => ctx.chars?.[id] && !used.has(id) && !skip.includes(ctx.chars[id].element));
  const key = (id) => [want.includes(ctx.chars[id].element) ? 1 : 0, share(ctx.rows?.[id]), ctx.chars[id].rarity || 0];
  pool.sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return ctx.chars[a].name.localeCompare(ctx.chars[b].name);
  });
  return pool.length >= TEAM_SIZE ? pool.slice(0, TEAM_SIZE) : null;
}

// Figurer man ikke eier med et av elementene kilden nevner: sjeldenhet, så navn. Tom uten `elements`.
export function unownedFits(half, ctx, limit = 3) {
  const want = half?.elements || [];
  if (!want.length) return [];
  return Object.keys(ctx.chars || {})
    .filter((id) => !ctx.owned?.has(id) && want.includes(ctx.chars[id].element))
    .sort((a, b) => (ctx.chars[b].rarity || 0) - (ctx.chars[a].rarity || 0) || ctx.chars[a].name.localeCompare(ctx.chars[b].name))
    .slice(0, limit);
}

// Ønskelisten med id lagt til. Samme liste (===) når ingenting endres: allerede med, tom id eller full.
export function addWish(ids, id, max = WISH_MAX) {
  const list = Array.isArray(ids) ? ids : [];
  if (typeof id !== 'string' || !id || list.includes(id) || list.length >= max) return list;
  return [...list, id];
}

// Verste status først: Not ready, Not scanned, Close, Ready.
const WORST = ['notReady', 'unknown', 'close', 'ready'];
export function worst(statuses) {
  const list = statuses || [];
  return WORST.find((s) => list.includes(s)) || null;
}

// Home-linjen for en modus: { mode, at, status } eller null når nullstillingen er mer enn 7 dager unna.
// picked = pickCycle(...) eller null (ukjent lineup). statuses = status per halvdel.
export function homeLine(game, mode, picked, statuses, now) {
  const next = nextReset(game, mode, now);
  if (!next || next.at - now > HOME_DAYS * DAY) return null;
  return { mode, at: next.at, status: picked?.when === 'next' ? worst(statuses) : null };
}

// Modusen med nærmeste nullstilling (ikke bare syv dager), for Home. modes = ENDGAME.modes.
export function nearestMode(game, modes, now) {
  let best = null;
  for (const m of modes || []) {
    const r = nextReset(game, m.name, now);
    if (r && (!best || r.at < best.at)) best = { mode: m.name, at: r.at };
  }
  return best;
}

// Tekster. Fast klokkeslett, aldri nedtelling.
export const weekday = (at) => dm(at, { weekday: 'short' });
export const resetText = (at) => `${weekday(at)} ${dm(at, { day: 'numeric' })} ${dm(at, { month: 'short' })} ${clock(at)}`;
export const homeResetText = (at) => `${weekday(at)} ${clock(at)}`;

export const STATUS = {
  ready: { label: 'Ready', chip: 'up' },
  close: { label: 'Close', chip: 'strong' },
  notReady: { label: 'Not ready', chip: 'down' },
  unknown: { label: 'Not scanned', chip: '' },
};

// Fiender med bosser først, så navn.
export const sortEnemies = (enemies) => [...(enemies || [])].sort((a, b) => Number(b.boss) - Number(a.boss) || a.name.localeCompare(b.name));

// Grunnlaget for statusene: eide figurer, figurdata og målrader per figur.
// details = loadDetails(); builds = state.builds[game]; targets = state.targets[game]; presets = mod.targetPresets.
export function buildContext({ characters, owned, builds, details, targets, presets, buildsByChar }) {
  const chars = Object.fromEntries((characters || []).map((c) => [c.id, { name: c.name, element: c.element, rarity: c.rarity }]));
  const byChar = buildsByChar(characters, builds, (c) => details?.characters?.[c.id]);
  const rows = {};
  for (const c of characters || []) {
    const t = mergeTargets(presets, targets, c.id).targets;
    rows[c.id] = Object.keys(t).length ? targetRows(byChar[c.id]?.stats, t) : [];
  }
  return { owned: new Set(owned || []), chars, rows };
}

// Én kort per modus: hvilken syklus, og per halvdel status, forslag og ueide treff.
export function evaluate({ game, endgame, teams, ctx, now }) {
  return endgame.modes.map((mode) => {
    const picked = pickCycle(endgame.cycles, game, mode.name, now);
    const used = new Set();
    const halves = picked ? mode.halves.map((h) => {
      const data = picked.cycle.halves.find((x) => x.slot === h.slot);
      if (!data) return null;
      const team = teams?.[h.slot] || [];
      const { status, reason } = halfStatus(data, team, ctx);
      const suggestion = suggestTeam(data, ctx, used);
      for (const id of suggestion || []) used.add(id);
      const same = !!suggestion && team.length === TEAM_SIZE && suggestion.every((id) => team.includes(id));
      return { slot: h.slot, title: h.title, enemies: sortEnemies(data.enemies), elements: data.elements || [], team, status, reason, suggestion, same, fits: unownedFits(data, ctx) };
    }).filter(Boolean) : [];
    return { mode: mode.name, picked, halves };
  });
}

// --- Results (idea 100): the endgame result log, one row per cycle and mode. Pure, tested in test/endgame.test.mjs. ---
export const { cleanLog, cleanRun, record, applyRun, hasRuns, MAX_RUNS, REPEAT } = shared;

// The cycle a time falls in, { start, end } (ms, both fixed reset times), or null when the mode or its resets are unknown.
export function cycleOf(game, modeName, at) {
  if (!Number.isFinite(at)) return null;
  const events = resetEvents(game, at - LOOK_AHEAD, at + LOOK_AHEAD).filter((e) => e.name === modeName).map((e) => e.at ?? e.day).sort((a, b) => a - b);
  const start = events.filter((t) => t <= at).pop();
  const end = events.find((t) => t > at);
  return start === undefined || end === undefined ? null : { start, end };
}

const depthRank = (d) => (d?.floor ? d.floor * 10 + d.chamber : d?.act ? d.act : -1);
const starsOf = (r) => (r.stars === null ? -1 : r.stars);
// Best sure run first: most stars, then deepest, then newest.
const bestFirst = (a, b) => starsOf(b) - starsOf(a) || depthRank(b.depth) - depthRank(a.depth) || b.at - a.at;

// One row per cycle for a mode, newest cycle first: the best sure run of the cycle, or when the cycle only has unsure runs the
// newest one. latest is the newest sure run of the cycle (null when there is none), which can differ from run. Runs outside any
// known cycle are left out. [{ cycle: { start, end }, run, sure, latest }]
export function resultRows(runs, game, modeName) {
  const byCycle = new Map();
  for (const run of Array.isArray(runs) ? runs : []) {
    if (run?.mode !== modeName) continue;
    const cycle = cycleOf(game, modeName, run.at);
    if (!cycle) continue;
    if (!byCycle.has(cycle.start)) byCycle.set(cycle.start, { cycle, runs: [] });
    byCycle.get(cycle.start).runs.push(run);
  }
  return [...byCycle.values()].sort((a, b) => b.cycle.start - a.cycle.start).map(({ cycle, runs: list }) => {
    const sure = list.filter((r) => r.sure).sort(bestFirst);
    const run = sure[0] || [...list].sort((a, b) => b.at - a.at)[0];
    const latest = [...sure].sort((a, b) => b.at - a.at)[0] || null;
    return { cycle, run, sure: sure.length > 0, latest };
  });
}

// Stats for the picked mode. stars: this cycle's best sure run, streak: cycles in a row at starsMax (counted back from the newest
// cycle with a sure run, ended by a cycle that is not full, has no sure run or has no run at all), depth: of the newest sure run (the
// latest reliable read, not the best one).
// null means Unknown.
export function resultStats(rows, starsMax, game, modeName, now) {
  const list = Array.isArray(rows) ? rows : [];
  const cur = cycleOf(game, modeName, now);
  const mine = cur && list.find((r) => r.cycle.start === cur.start);
  const stars = mine?.sure && mine.run.stars !== null ? mine.run.stars : null;
  let streak = null;
  if (Number.isInteger(starsMax)) {
    streak = 0;
    let prev = null;
    for (const r of list.slice(Math.max(0, list.findIndex((x) => x.sure)))) {
      if (!r.sure || r.run.stars !== starsMax || (prev && prev.cycle.start !== r.cycle.end)) break;
      streak++;
      prev = r;
    }
  }
  const newest = list.find((r) => r.sure);
  return { stars, streak, depth: newest ? (newest.latest || newest.run).depth : null };
}

export function depthText(depth) {
  if (depth?.floor && depth?.chamber) return `Floor ${depth.floor}, chamber ${depth.chamber}`;
  if (depth?.act) return `Act ${depth.act}`;
  return 'Unknown';
}

// "16 Dec to 15 Jan": the cycle's first day to its last day (the day before the next reset).
export function cycleText(cycle) {
  if (!cycle) return 'Unknown';
  const last = new Date(cycle.end);
  last.setDate(last.getDate() - 1);
  const day = (t) => `${dm(t, { day: 'numeric' })} ${dm(t, { month: 'short' })}`;
  return `${day(cycle.start)} to ${day(last)}`;
}

// "36/36", or "Unknown" when the run has no stars.
export const starsText = (run) => (run?.stars === null || run?.stars === undefined ? 'Unknown' : run.starsMax ? `${run.stars}/${run.starsMax}` : String(run.stars));

// The "Read" cell: unsure runs are "Check", otherwise High (85 and up), Medium (70 to 84) or Not rated (no confidence).
export function readLevel(run) {
  if (!run?.sure) return { label: 'Check', chip: 'down' };
  if (run.conf === null || run.conf === undefined) return { label: 'Not rated', chip: '' };
  return run.conf >= 85 ? { label: 'High', chip: 'up' } : { label: 'Medium', chip: '' };
}

// The read date as muted text, "18 Dec".
export const readDate = (at) => `${dm(at, { day: 'numeric' })} ${dm(at, { month: 'short' })}`;
