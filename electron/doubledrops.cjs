const { validDay } = require('./goals.cjs');
const { patchStart } = require('./notify.cjs');
const { validReset, gameDay } = require('./checklist.cjs');

const idOk = id => typeof id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id !== 'constructor';
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const within = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const MAX_EVENTS = 20;

function validateConfig(list, bad = message => { throw new Error(message); }) {
  if (!Array.isArray(list)) return bad('doubleDrops must be a list');
  const ids = new Set();
  for (const e of list) {
    if (!idOk(e?.id) || ids.has(e.id) || e.id === 'demo-double') return bad('doubleDrops needs unique notice ids');
    ids.add(e.id);
    if (typeof e.name !== 'string' || !e.name.trim()) return bad('doubleDrops needs an event name');
    if (!['domain', 'leyline'].includes(e.source)) return bad('doubleDrops has an unknown source');
    const keys = e.sourceIds;
    if (keys !== undefined && (!Array.isArray(keys) || !keys.length || !keys.every(idOk) || new Set(keys).size !== keys.length)) return bad('doubleDrops needs unique source ids');
    if (!validDay(e.start) || !validDay(e.end) || e.end <= e.start) return bad('doubleDrops needs a valid date range');
    const time = /^([01]\d|2[0-3]):[0-5]\d UTC([+-]\d{1,2})$/.exec(e.at);
    if (typeof e.at !== 'string' || !time || +time[2] < -12 || +time[2] > 14) return bad('doubleDrops needs a valid time and offset');
    if (e.dailyCap !== null && (!within(e.dailyCap, 10) || !e.dailyCap)) return bad('doubleDrops dailyCap must be 1 to 10 or null');
  }
}

function cleanDoubleDrops(value) {
  const out = {};
  if (!record(value)) return out;
  for (const [game, rows] of Object.entries(value)) {
    if (!idOk(game) || !record(rows)) continue;
    const valid = Object.entries(rows).filter(([key, r]) => idOk(key) && record(r) && validDay(r.day) && within(r.used, 10));
    if (valid.length) out[game] = Object.fromEntries(valid.slice(-MAX_EVENTS).map(([id, { day, used }]) => [id, { day, used }]));
  }
  return out;
}

function activeEvents(game, now) {
  const reset = game?.checklist?.reset;
  if (!validReset(reset) || !Array.isArray(game.doubleDrops)) return [];
  return game.doubleDrops.map(e => ({
    ...e, reset, startAt: patchStart(e.start, e.at), endAt: patchStart(e.end, e.at),
  })).filter(e => e.startAt !== null && e.startAt <= now && now < e.endAt).sort((a, b) => a.endAt - b.endAt);
}

function applyUsed(all, games, gameId, eventId, used, now) {
  const game = games.find(g => g.id === gameId);
  const event = activeEvents(game, now).find(e => e.id === eventId);
  if (!event || event.dailyCap === null || (used !== null && !within(used, event.dailyCap))) return null;
  const next = cleanDoubleDrops(all);
  const rows = next[gameId] || {};
  delete rows[eventId];
  if (used !== null) {
    // Make room first. Integer-like keys enumerate before other keys regardless of write order.
    const ids = Object.keys(rows);
    if (ids.length >= MAX_EVENTS) {
      const oldest = ids.reduce((a, b) => rows[b].day < rows[a].day ? b : a);
      delete rows[oldest];
    }
    rows[eventId] = { day: gameDay(now, event.reset), used };
  }
  next[gameId] = rows;
  return cleanDoubleDrops(next);
}

function isSamplePlan(list) {
  return Array.isArray(list) && list.length > 0 && list.every(i => typeof i?.id === 'string' && i.id.startsWith('demo-'));
}

// Only an in-memory plan may receive a sample notice. Personal counters stay separate.
function snapshot(games, stored, demoOn, plan, sample, sampleUsed, now) {
  const doubleDrops = cleanDoubleDrops(stored);
  const doubleDropsDemo = {};
  if (demoOn && sample) {
    const game = games.find(g => g.id === sample.gameId);
    const list = plan?.[sample.gameId];
    if (game && isSamplePlan(list) && !activeEvents(game, now).length) {
      doubleDropsDemo[game.id] = sample;
      doubleDrops[game.id] = sampleUsed[game.id] || {};
    }
  }
  return { doubleDrops, doubleDropsDemo };
}

function createState() {
  let sampleUsed = {};
  function read(data, { games, demoOn, plan, sample, now }) {
    return snapshot(games, data.doubleDrops, demoOn, plan, sample, sampleUsed, now);
  }
  function write(store, context, gameId, eventId, used) {
    const sample = read(store.data, context).doubleDropsDemo[gameId];
    const game = context.games.find(g => g.id === gameId);
    if (!game) return false;
    const source = sample ? { ...game, doubleDrops: [sample] } : game;
    const next = applyUsed(sample ? sampleUsed : store.data.doubleDrops, [source], gameId, eventId, used, context.now);
    if (!next) return false;
    if (sample) sampleUsed = next;
    else {
      store.data.doubleDrops = next;
      store.save();
    }
    return true;
  }
  return { read, write };
}

module.exports = { validateConfig, cleanDoubleDrops, activeEvents, applyUsed, snapshot, createState, isSamplePlan };
