const { validDay } = require('./goals.cjs');

const MAX_NAME = 40;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validYear = year => (typeof year === 'string' || Number.isInteger(year)) && /^\d{4}$/.test(year) && Number(year) >= 1970;

function cleanSeasons(value, year) {
  if (!record(value) || Object.keys(value).some(k => !['names', 'splits', 'merges'].includes(k))) return null;
  const { names = {}, splits = [], merges = [] } = value;
  if (!record(names) || Object.keys(names).length > 52) return null;
  const withinYear = day => {
    if (!validDay(day)) return false;
    if (year === undefined) year = day.slice(0, 4);
    return validYear(year) && day.startsWith(String(year));
  };
  const clean = {};
  for (const [day, name] of Object.entries(names)) {
    if (!withinYear(day) || typeof name !== 'string' || !name.trim() || name.trim().length > MAX_NAME) return null;
    clean[day] = name.trim();
  }
  for (const days of [splits, merges]) {
    if (!Array.isArray(days) || days.length > 52 || new Set(days).size !== days.length) return null;
    for (const day of days) if (!withinYear(day)) return null;
  }
  if (splits.some(day => merges.includes(day))) return null;
  return { names: clean, splits: [...splits], merges: [...merges] };
}

function applySeasons(all, year, value) {
  if (!validYear(year)) return null;
  const edits = cleanSeasons(value, year);
  if (!edits) return null;
  const next = { ...all };
  if (Object.keys(edits.names).length || edits.splits.length || edits.merges.length) next[year] = edits;
  else delete next[year];
  return next;
}

// Keep sample edits in memory and reject forms from a different session source.
function seasonState() {
  let samples = {};
  const usingSamples = (data, demo) => !!demo && !data.sessions.length;
  return {
    read(data, demo) {
      const seasonsDemo = usingSamples(data, demo);
      return { seasonsDemo, seasons: seasonsDemo ? samples : data.seasons };
    },
    write(store, demo, year, value, fromSample) {
      if (fromSample !== usingSamples(store.data, demo)) return false;
      const next = applySeasons(fromSample ? samples : store.data.seasons, year, value);
      if (!next) return false;
      if (fromSample) samples = next;
      else {
        store.data.seasons = next;
        store.save();
      }
      return true;
    },
  };
}

module.exports = { MAX_NAME, cleanSeasons, applySeasons, seasonState };
