// Text fixtures only. No screen capture until the regions for spec 102 are measured.
const { findName } = require('./scan-parse.cjs');

function confidence(words, line) {
  const scores = (Array.isArray(words) ? words : [])
    .filter(w => Number.isFinite(w?.conf) && w.text && line.includes(w.text)).map(w => w.conf);
  return scores.length ? Math.round(Math.min(...scores)) : null;
}

function parseAchievements(text, words) {
  const rows = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    const match = /^(.{1,60}?)\s+(\d{1,4})\s*\/\s*(\d{1,4})$/.exec(line);
    if (!match || !/\p{L}/u.test(match[1])) continue;
    rows.push({ name: match[1].trim(), done: Number(match[2]), total: Number(match[3]), conf: confidence(words, line) });
  }
  return rows;
}

function parseMapProgress(text, words, regions) {
  const raw = String(text ?? '');
  const match = /(?:^|\s)(\d{1,3})\s*%/.exec(raw);
  if (!match || Number(match[1]) > 100) return null;
  const region = findName(raw.split(/\r?\n/), regions);
  if (!region) return null;
  return { region: region.id, pct: Number(match[1]), conf: confidence(words, raw) };
}

module.exports = { parseAchievements, parseMapProgress };
