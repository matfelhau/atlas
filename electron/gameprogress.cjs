const { UNSURE } = require('./scan-confidence.cjs');

const MAX_CATEGORIES = 80;
const MAX_LOG = 120;
const MAX_AREAS = 40;
const MAX_FOUND = MAX_AREAS * 20 * 9999;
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

// One counter: found is 0 to 9999, total is 1 to 9999 (not below found) or null when unknown.
function counter(input) {
  if (!valid(input?.done, 9999)) return null;
  if (input.total === null) return { done: input.done, total: null };
  return valid(input.total, 9999) && input.total >= 1 && input.done <= input.total ? { done: input.done, total: input.total } : null;
}

// kindIds filters the kinds. Without it every well formed kind id is kept.
function cleanCounts(counts, kindIds) {
  const out = {};
  for (const [kind, row] of Object.entries(counts && typeof counts === 'object' ? counts : {})) {
    if (!/^[a-z0-9-]+$/.test(kind) || (Array.isArray(kindIds) && !kindIds.includes(kind))) continue;
    const clean = counter(row);
    if (clean) out[kind] = clean;
  }
  return out;
}

function cleanAreas(value, kindIds) {
  const areas = {};
  for (const [key, row] of Object.entries(value && typeof value === 'object' ? value : {})) {
    const name = typeof row?.name === 'string' ? row.name.trim() : '';
    if (!slug(name) || name.length > 60 || slug(name) !== key || !validTime(row.at) || row.src !== 'manual') continue;
    areas[key] = { name, counts: cleanCounts(row.counts, kindIds), at: row.at, src: 'manual' };
    if (Object.keys(areas).length === MAX_AREAS) break;
  }
  return areas;
}

function cleanDays(value, max) {
  const days = new Map();
  for (const row of Array.isArray(value) ? value : []) {
    if (!valid(row?.done, max) || typeof row.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.day)) continue;
    const date = Date.parse(row.day);
    if (Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === row.day) days.set(row.day, row.done);
  }
  return [...days.keys()].sort().slice(-MAX_LOG).map(day => ({ day, done: days.get(day) }));
}

function cleanProgress(value, kindIds) {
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
  const log = cleanDays(value?.log, MAX_CATEGORIES * 9999);
  return { ach, map, log, areas: cleanAreas(value?.areas, kindIds), areaLog: cleanDays(value?.areaLog, MAX_FOUND) };
}

const areaFound = areas => Object.values(areas).reduce((sum, a) => sum + Object.values(a.counts).reduce((n, c) => n + c.done, 0), 0);

// Districts typed by the user (#71). value is { name, counts, slug? } to add (no slug) or replace (slug of an
// existing district), or { slug, remove: true }. Returns the new table, or null when anything is invalid.
function setArea(all, gameIds, gameId, value, kindIds, now) {
  if (!gameIds.includes(gameId) || !Array.isArray(kindIds) || !kindIds.length || !validTime(now) || !value || typeof value !== 'object') return null;
  const data = cleanProgress(all?.[gameId], kindIds);
  if (value.remove === true) {
    if (typeof value.slug !== 'string' || !Object.hasOwn(data.areas, value.slug)) return null;
    delete data.areas[value.slug];
  } else {
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    const key = slug(name);
    if (!key || name.length > 60) return null;
    const counts = {};
    const input = value.counts && typeof value.counts === 'object' ? value.counts : {};
    for (const [kind, row] of Object.entries(input)) {
      const clean = kindIds.includes(kind) && counter(row);
      if (!clean) return null;
      counts[kind] = clean;
    }
    if (value.slug === undefined) {
      if (Object.hasOwn(data.areas, key) || Object.keys(data.areas).length >= MAX_AREAS) return null;
    } else if (value.slug !== key || !Object.hasOwn(data.areas, key)) return null;
    data.areas[key] = { name, counts, at: now, src: 'manual' };
  }
  const day = dayOf(now);
  data.areaLog = data.areaLog.filter(r => r.day !== day).concat({ day, done: areaFound(data.areas) }).slice(-MAX_LOG);
  return { ...all, [gameId]: data };
}

// Removing a sample district stays in memory. A typed district always starts from the real store.
function editAreas(all, preview, gameIds, gameId, value, kindIds, now) {
  const sample = !!preview && value?.remove === true;
  const next = setArea(sample ? { [gameId]: preview } : all, gameIds, gameId, value, kindIds, now);
  if (!next) return null;
  return sample ? { all, preview: next[gameId] } : { all: next, preview: null };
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

module.exports = { slug, cleanProgress, setValue, editProgress, applyRead, setArea, editAreas, MAX_CATEGORIES, MAX_LOG, MAX_AREAS };
