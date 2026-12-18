// Pass dates are game-day keys, never local midnight timestamps.
const { gameDay, dayNum, keyOf, validReset } = require('./checklist.cjs');
const { validDay } = require('./pulls.cjs');

const MAX_LEFT = 400;
const MAX_DAYS = 400;
const CONFIRM_DAYS = 7;
const object = value => value && typeof value === 'object' && !Array.isArray(value);

function validateConfig(list, game, bad) {
  if (!validReset(game?.checklist?.reset)) return bad('passes require a checklist reset');
  if (!Array.isArray(list) || !list.length) return bad('passes must be a non-empty list');
  const ids = new Set();
  for (const p of list) {
    if (typeof p?.id !== 'string' || !/^[a-z0-9-]+$/.test(p.id) || ids.has(p.id)) return bad('passes need unique lowercase ids');
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 60) return bad('pass names must be 1 to 60 characters');
    ids.add(p.id);
  }
}

function read(all, games, now) {
  const out = {};
  if (!object(all)) return out;
  for (const game of Array.isArray(games) ? games : []) {
    if (!Array.isArray(game?.passes) || !object(all[game.id])) continue;
    const reset = game.checklist?.reset;
    const today = gameDay(now, reset);
    if (!today) continue;
    const latest = keyOf(dayNum(now, reset) + MAX_LEFT);
    for (const pass of game.passes) {
      const entry = all[game.id][pass.id];
      if (!object(entry) || !validDay(entry.last) || entry.last > latest) continue;
      const days = Array.isArray(entry.days) ? entry.days.filter(d => validDay(d) && d <= today) : [];
      out[game.id] ??= {};
      out[game.id][pass.id] = { last: entry.last, days: [...new Set(days)].sort().slice(-MAX_DAYS) };
    }
  }
  return out;
}

function applyPass(all, games, gameId, passId, change, now) {
  const game = Array.isArray(games) && games.find(g => g?.id === gameId);
  if (!Array.isArray(game?.passes) || !game.passes.some(p => p.id === passId)) return null;
  const reset = game.checklist?.reset;
  const today = gameDay(now, reset);
  if (!today || !object(change) || Object.keys(change).length !== 1) return null;
  const next = read(all, games, now);
  const entry = next[gameId]?.[passId];
  if (Object.hasOwn(change, 'daysLeft')) {
    const n = change.daysLeft;
    if (!Number.isInteger(n) || n < 0 || n > MAX_LEFT) return null;
    if (n === 0) {
      if (next[gameId]) delete next[gameId][passId];
      if (!Object.keys(next[gameId] || {}).length) delete next[gameId];
    } else {
      next[gameId] ??= {};
      next[gameId][passId] = { last: keyOf(dayNum(now, reset) + n - 1), days: entry?.days || [] };
    }
  } else {
    if (!Object.hasOwn(change, 'collected') || typeof change.collected !== 'boolean' || !entry || today > entry.last) return null;
    entry.days = entry.days.filter(d => d !== today);
    if (change.collected) entry.days = [...entry.days, today].slice(-MAX_DAYS);
  }
  return next;
}

// Sample collection and removal are reversible in memory only. An explicit
// duration starts a personal record without copying sample dates or other games.
function changePass(all, sample, games, gameId, passId, change, now) {
  const demo = sample && !(change?.daysLeft > 0);
  const base = sample && !demo ? {} : all;
  const passes = applyPass(base, games, gameId, passId, change, now);
  return passes && { passes, demo };
}

module.exports = { changePass, MAX_LEFT, MAX_DAYS, CONFIRM_DAYS, validateConfig, read, applyPass };
