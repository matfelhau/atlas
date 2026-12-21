import { valid } from './upgrades.js';
import { buildFor, talentLevels } from './character.js';

const costsFor = (details, char) => details?.characters?.[char]?.costs?.talent;
const amount = (cost, id) => cost.find(([key]) => String(key) === id)?.[1] ?? 0;

export function capLevel(details, char, id) {
  let first = null;
  for (const [key, cost] of Object.entries(costsFor(details, char) || {})) {
    const level = Number(key.slice(3));
    if (/^lvl\d+$/.test(key) && Array.isArray(cost) && amount(cost, id) && (first === null || level < first)) first = level;
  }
  return first;
}

export function capNeed(item, details, id) {
  if (!valid(item) || item.kind !== 'talent') return 0;
  const costs = costsFor(details, item.char);
  let need = 0;
  for (let level = item.from + 1; level <= item.to; level++) {
    const cost = costs?.['lvl' + level];
    if (!Array.isArray(cost)) return null;
    need += amount(cost, id);
  }
  return need;
}

export function queue(plan, details, id, stepCost) {
  const rows = [];
  for (const item of plan) {
    const need = capNeed(item, details, id);
    if (!need) continue;
    const { char, slot, from, to } = item;
    const level = capLevel(details, char, id);
    const ready = from === level - 1;
    const before = ready ? 0 : stepCost({ ...item, to: level - 1 }, details).resin ?? null;
    rows.push({ id: item.id, char, slot, from, to, need, ready, before });
  }
  return rows;
}

export function allocate(rows, have) {
  let left = have;
  return rows.map(row => {
    if (left == null) return { ...row, state: 'none', short: 0 };
    const short = Math.max(0, row.need - left);
    left = Math.max(0, left - row.need);
    return { ...row, state: short ? 'short' : 'covered', short };
  });
}

export function baseLevels(builds, character) {
  const build = buildFor(builds, character);
  if (!build) return null;
  const levels = talentLevels(build, character).map(({ base }) => Number.isInteger(base) && base > 0 ? base : null);
  return levels.some(n => n !== null) ? levels : null;
}

export function waiting(characters, builds, details, id) {
  let read = 0, talents = 0;
  for (const char of characters) {
    const levels = baseLevels(builds, details.characters[char.id]);
    if (!levels) continue;
    read++;
    const level = capLevel(details, char.id, id);
    if (level !== null) talents += levels.filter(n => n === level - 1).length;
  }
  return { talents: read ? talents : null, read };
}

export function capKpis(plan, details, id, have) {
  let planned = 0, unknown = 0;
  for (const item of plan) {
    const need = capNeed(item, details, id);
    if (need === null) unknown++;
    else planned += need;
  }
  return { have, planned, unknown, toFind: have == null ? null : Math.max(0, planned - have) };
}

export function capNotes({ unknown }, { read }) {
  const notes = [];
  if (unknown === 1) notes.push('1 planned step has no cost data and is not counted.');
  else if (unknown) notes.push(`${unknown} planned steps have no cost data and are not counted.`);
  if (!read) notes.push('No scanned builds yet, so waiting talents are not counted.');
  return notes;
}
