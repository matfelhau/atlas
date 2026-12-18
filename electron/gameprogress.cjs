const { UNSURE } = require('./scan-confidence.cjs');

const MAX_CATEGORIES = 80;
const MAX_LOG = 120;
const valid = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const validTime = at => Number.isFinite(at) && at >= 0 && at <= 8.64e15;
const validConf = conf => conf === null || valid(conf, 100);
const slug = name => typeof name === 'string' ? name.toLowerCase().replace(/[^\p{L}]+/gu, '-').replace(/^-|-$/g, '') : '';
const dayOf = at => {
  const d = new Date(at);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};

function category(input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!slug(name) || name.length > 60 || !valid(input.total, 9999) || !valid(input.done, input.total)) return null;
  return { name, done: input.done, total: input.total };
}

function metadata(row) {
  if (!validTime(row?.at) || !validConf(row.conf) || !['scan', 'manual'].includes(row.src)) return null;
  return { at: row.at, conf: row.conf, src: row.src };
}

function cleanProgress(value) {
  const ach = {}, map = {};
  for (const [key, row] of Object.entries(value?.ach || {})) {
    const clean = category(row);
    if (!clean || slug(clean.name) !== key || !metadata(row)) continue;
    ach[key] = { ...clean, ...metadata(row) };
    if (Object.keys(ach).length === MAX_CATEGORIES) break;
  }
  for (const [key, row] of Object.entries(value?.map || {})) {
    if (/^[a-z0-9-]+$/.test(key) && valid(row?.pct, 100) && metadata(row)) map[key] = { pct: row.pct, ...metadata(row) };
  }
  const days = new Map();
  for (const row of Array.isArray(value?.log) ? value.log : []) {
    if (!valid(row?.done, MAX_CATEGORIES * 9999) || !/^\d{4}-\d{2}-\d{2}$/.test(row.day)) continue;
    const date = Date.parse(row.day);
    if (Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.day) days.set(row.day, row.done);
  }
  const log = [...days.keys()].sort().slice(-MAX_LOG).map(day => ({ day, done: days.get(day) }));
  return { ach, map, log };
}

// Each save updates one local day. No entry for days with only map data.
function finish(all, gameId, data, now) {
  if (Object.keys(data.ach).length || data.log.length) {
    const day = dayOf(now);
    const done = Object.values(data.ach).reduce((sum, row) => sum + row.done, 0);
    const log = data.log.filter(r => r.day !== day).concat({ day, done });
    data.log = log.sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_LOG);
  }
  return { ...all, [gameId]: data };
}

function setValue(all, gameIds, gameId, value, now, regions = []) {
  if (!gameIds.includes(gameId) || !validTime(now) || !!value?.ach === !!value?.map) return null;
  const data = cleanProgress(all?.[gameId]);
  const stamp = { src: 'manual', at: now, conf: null };
  if (value.ach) {
    const input = value.ach;
    if (input.remove === true) {
      if (typeof input.slug !== 'string' || !Object.hasOwn(data.ach, input.slug)) return null;
      delete data.ach[input.slug];
    } else {
      const row = category(input);
      if (!row) return null;
      const key = slug(row.name);
      // Punctuation and digits disappear in slugs. Never replace a different category.
      if (Object.hasOwn(data.ach, key)) {
        if (data.ach[key].name.toLowerCase() !== row.name.toLowerCase()) return null;
      } else if (Object.keys(data.ach).length >= MAX_CATEGORIES) return null;
      data.ach[key] = { ...row, ...stamp };
    }
  } else {
    const { region, pct } = value.map;
    if (!regions.some(r => r.id === region)) return null;
    if (pct === null) delete data.map[region];
    else if (valid(pct, 100)) data.map[region] = { pct, ...stamp };
    else return null;
  }
  return finish(all, gameId, data, now);
}

// Keep sample removals transient. Manual inputs never inherit unrelated sample counts.
function editProgress(all, preview, gameIds, gameId, value, now, regions) {
  const sample = preview && (value?.ach?.remove === true || value?.map?.pct === null);
  const source = sample ? { [gameId]: preview } : all;
  const next = setValue(source, gameIds, gameId, value, now, regions);
  if (!next) return null;
  return sample ? { all, preview: next[gameId] } : { all: next, preview: null };
}

// Pure validation only. Screen capture and logging are deferred until the scanner is ready.
function applyRead(all, gameIds, gameId, reading, now, regions = []) {
  if (!gameIds.includes(gameId) || !validTime(now) || !['ach', 'map'].includes(reading?.kind)) return null;
  const { kind, conf, done, total, name, region, pct } = reading;
  const key = kind === 'ach' ? slug(name) : region;
  if (!key || (kind === 'map' && !regions.some(r => r.id === key))) return null;
  const field = kind + '.' + key;
  const unsure = { all, status: 'unsure', field };
  if (!validConf(conf) || (conf !== null && conf < UNSURE)) return unsure;
  const old = cleanProgress(all?.[gameId])[kind][key];
  if (kind === 'ach' ? !category(reading) || done < old?.done : !valid(pct, 100) || pct < old?.pct) return unsure;
  const value = kind === 'ach' ? { ach: { name, done, total } } : { map: { region, pct } };
  const next = setValue(all, gameIds, gameId, value, now, regions);
  if (!next) return unsure;
  Object.assign(next[gameId][kind][key], { src: 'scan', conf });
  const same = kind === 'ach' ? old?.done === done && old?.total === total : old?.pct === pct;
  return { all: next, field, status: same ? 'unchanged' : 'saved' };
}

module.exports = { slug, cleanProgress, setValue, editProgress, applyRead, MAX_CATEGORIES, MAX_LOG };
