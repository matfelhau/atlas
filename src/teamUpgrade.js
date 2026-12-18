// Team to next upgrade (M3): one concrete suggestion from a character's known build. Pure, tested in test/team-upgrade.test.mjs.
// Rule constants (levelCaps, talentGoal, kinds) come from the game module's `plan` config, never from here.
import { valid, MAX_ITEMS } from './upgrades.js';

const isLevel = (n) => Number.isInteger(n) && n > 0;

// Two plan items overlap when they are the same character, kind and (for talents) slot, and the ranges intersect.
export function overlaps(a, b) {
  if (!a || !b || a.char !== b.char || a.kind !== b.kind) return false;
  if (a.kind === 'talent' && a.slot !== b.slot) return false;
  return a.from < b.to && b.from < a.to;
}

const kindName = (cfg, slot) => cfg.kinds?.find(([k]) => k === String(slot))?.[1] || '';

// build: { level }, bases: [normal, skill, burst] talent levels without constellation bonus (talentLevels(...).base).
function candidate(build, bases, cfg) {
  const top = Math.max(...cfg.levelCaps);
  const goal = cfg.talentGoal;
  const level = build?.level;
  if (!isLevel(level)) return null;
  if (level < top) {
    const to = Math.min(...cfg.levelCaps.filter((c) => c > level));
    return { item: { kind: 'level', from: level, to }, reason: `Level ${level} → ${to}: next ascension cap, before level ${top}.` };
  }
  if (!Array.isArray(bases) || bases.length < 3 || !bases.slice(0, 3).every(isLevel)) return null;
  const low = [1, 2].filter((s) => bases[s] < goal).sort((x, y) => bases[x] - bases[y] || x - y)[0];
  if (low !== undefined) {
    return { item: { kind: 'talent', slot: low, from: bases[low], to: goal }, reason: `${kindName(cfg, low)} ${bases[low]} → ${goal}: lowest of skill and burst below ${goal}.` };
  }
  if (bases[0] < goal) {
    return { item: { kind: 'talent', slot: 0, from: bases[0], to: goal }, reason: `${kindName(cfg, 0)} ${bases[0]} → ${goal}: skill and burst are already at ${goal}.` };
  }
  return { done: true };
}

// -> { status: 'ready', item, reason } | { status: 'done' | 'unknown' | 'inPlan' | 'full', text }
export function nextUpgrade(charId, build, bases, plan, cfg) {
  if (!charId || !build || !cfg?.levelCaps?.length || !cfg.talentGoal) return { status: 'unknown', text: 'Level and talents unknown' };
  const c = candidate(build, bases, cfg);
  if (!c) return { status: 'unknown', text: 'Level and talents unknown' };
  if (c.done) return { status: 'done', text: `Nothing left to suggest: level ${Math.max(...cfg.levelCaps)} and talents at ${cfg.talentGoal}.` };
  const item = { char: charId, ...c.item };
  const list = Array.isArray(plan) ? plan : [];
  if (list.some((p) => overlaps(item, p))) return { status: 'inPlan', text: 'Already in plan' };
  if (list.length >= MAX_ITEMS) return { status: 'full', text: `The plan is full (${MAX_ITEMS} upgrades).` };
  return { status: 'ready', item, reason: c.reason };
}

// Appends the item (lowest priority). Gives the new plan, or null when the item is invalid or the plan is full.
export function addToPlan(plan, item, id) {
  const list = Array.isArray(plan) ? plan : [];
  if (list.length >= MAX_ITEMS || !id || !item) return null;
  const next = { id, ...item };
  return valid(next) ? [...list, next] : null;
}
