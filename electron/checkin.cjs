// Daily check-in reminder (spec 129). Shared by main (set-checkin), electron/notify.cjs and src/checkin.js.
// Atlas never contacts the check-in site: it only stores the days the user marked, and the page is opened in the browser.
// Stored form (store key "checkin"): { [gameId]: { since: 'YYYY-MM-DD', days: ['YYYY-MM-DD', ...] } }. A game with no days has no entry.
const { gameDay, validReset } = require('./checklist.cjs');
const { validDay } = require('./pulls.cjs');
const { isSafeExternal } = require('./links.cjs');

const MAX_DAYS = 400;
const HOST = /(^|\.)(hoyolab|hoyoverse)\.com$/;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Config in electron/games/<id>.cjs: { name, url: null | https address on hoyolab.com or hoyoverse.com, reset: { hour, utcOffset } }.
function validateConfig(c, bad) {
  if (!isObj(c)) bad('checkin must be an object');
  if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 60) bad('checkin.name must be 1 to 60 characters');
  if (c.url !== null) {
    let ok = false;
    try { ok = typeof c.url === 'string' && isSafeExternal(c.url) && new URL(c.url).protocol === 'https:' && HOST.test(new URL(c.url).hostname); } catch { ok = false; }
    if (!ok) bad('checkin.url must be null or an https address on hoyolab.com or hoyoverse.com');
  }
  if (!validReset(c.reset)) bad('checkin.reset must be { hour: 0-23, utcOffset: -12..14 }');
}

// Cleaned store value. Unknown games, games without checkin, bad or duplicate keys and days after today are dropped; input is not changed.
function read(all, games, now) {
  const out = {};
  if (!isObj(all)) return out;
  for (const g of Array.isArray(games) ? games : []) {
    if (!g || !g.checkin || !isObj(all[g.id])) continue;
    const today = gameDay(now, g.checkin.reset);
    const e = all[g.id];
    const days = [...new Set((Array.isArray(e.days) ? e.days : []).filter((d) => validDay(d) && (today === null || d <= today)))].sort().slice(-MAX_DAYS);
    if (!days.length) continue;
    out[g.id] = { since: validDay(e.since) && e.since <= days[0] ? e.since : days[0], days };
  }
  return out;
}

// New store value with today's check-in day marked or unmarked. null for an unknown game, a game without checkin or a non-boolean done.
function applyCheckin(all, games, gameId, done, now) {
  const g = (Array.isArray(games) ? games : []).find((x) => x && x.id === gameId);
  if (!g || !g.checkin || typeof done !== 'boolean') return null;
  const today = gameDay(now, g.checkin.reset);
  if (today === null) return null;
  const next = { ...read(all, games, now) };
  const cur = next[gameId];
  const days = new Set(cur ? cur.days : []);
  if (done) days.add(today); else days.delete(today);
  if (!days.size) delete next[gameId];
  else next[gameId] = { since: cur ? cur.since : today, days: [...days].sort().slice(-MAX_DAYS) };
  return next;
}

module.exports = { MAX_DAYS, validateConfig, read, applyCheckin };
