// Update day: avkrysninger per spill og versjon (store-nøkkel "updateDay"). Delt av main.cjs (set-update-day) og
// src/updateDay.js, så validering finnes ett sted. Ingen timere; ingenting leses fra spillet, brukeren krysser av selv.
// Lagret form: { [gameId]: { [version]: { [itemId]: true } } }, høyst 20 versjoner per spill (de nyeste beholdes).
const ITEM_IDS = ['download', 'compensation', 'event-primos', 'scan-roster'];
const MAX_VERSIONS = 20;
const VERSION = /^\d{1,3}(\.\d{1,3}){1,2}$/;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
// "7.10" er nyere enn "7.9": sammenlign tall for tall.
const cmp = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

// Renser lagret data: bare kjente former beholdes. Tomme versjoner og spill fjernes.
function read(all) {
  const out = {};
  if (!isObj(all)) return out;
  for (const [g, versions] of Object.entries(all)) {
    if (!isObj(versions)) continue;
    const clean = {};
    for (const [v, items] of Object.entries(versions)) {
      if (!VERSION.test(v) || !isObj(items)) continue;
      const ticks = {};
      for (const id of ITEM_IDS) if (items[id] === true) ticks[id] = true;
      if (Object.keys(ticks).length) clean[v] = ticks;
    }
    const keep = Object.keys(clean).sort(cmp).slice(-MAX_VERSIONS);
    if (keep.length) out[g] = Object.fromEntries(keep.map((v) => [v, clean[v]]));
  }
  return out;
}

// Ny tilstand etter at ett punkt er krysset av eller fra, eller null ved ukjent spill, versjon eller punkt.
// Versjonen må være en kjent patch i spillet (patches.known), så en ny versjon starter med tom liste.
function applyTick(all, games, gameId, version, itemId, done) {
  if (!Array.isArray(games) || typeof gameId !== 'string' || typeof version !== 'string' || typeof itemId !== 'string' || typeof done !== 'boolean') return null;
  const game = games.find((g) => g && g.id === gameId);
  if (!game || !VERSION.test(version) || !ITEM_IDS.includes(itemId)) return null;
  if (!(game.patches?.known || []).some((k) => Array.isArray(k) && k[0] === version)) return null;
  const cur = read(all);
  const items = { ...(cur[gameId]?.[version] || {}) };
  if (done) items[itemId] = true;
  else delete items[itemId];
  const versions = { ...cur[gameId] };
  if (Object.keys(items).length) versions[version] = items;
  else delete versions[version];
  return read({ ...cur, [gameId]: versions });
}

// Sjekker valgfrie per-versjonsfelter i en spillfil (patches.known[i][2]); kaster med årsaken.
const TIME = /^\d{1,2}:\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function validateExtra(version, extra, bad) {
  if (!isObj(extra)) bad(`patch ${version}: the third value must be an object`);
  for (const k of Object.keys(extra)) if (!['maintenance', 'compensation', 'predownload'].includes(k)) bad(`patch ${version}: unknown field ${k}`);
  const m = extra.maintenance;
  if (m !== undefined) {
    if (!isObj(m) || !TIME.test(m.start || '') || !TIME.test(m.end || '') || typeof m.confirmed !== 'boolean') bad(`patch ${version}: maintenance needs start and end ("HH:MM", server time) and confirmed (true/false)`);
  }
  if (extra.compensation !== undefined && !(Number.isInteger(extra.compensation) && extra.compensation >= 0 && extra.compensation <= 100000)) bad(`patch ${version}: compensation must be a whole number`);
  if (extra.predownload !== undefined && !DAY.test(extra.predownload)) bad(`patch ${version}: predownload must be YYYY-MM-DD`);
}

module.exports = { ITEM_IDS, MAX_VERSIONS, VERSION, read, applyTick, validateExtra, cmp };
