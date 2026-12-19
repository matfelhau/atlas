// Eventarkiv for Version recap (#105) og Event history (#127). Delt av main.cjs (archiveEvents) og src/recap.js.
// Lagret form: { [gameId]: [{ id, name, end, reward, claimed }] }, eldste end først.
//   id       som i electron/events.cjs; name maks 80 tegn; end er millisekunder; reward er heltall 0 til 100000 eller null (ukjent).
//   claimed  true når brukeren hakket av eventet.
// reward og claimed oppdateres ved hver kjøring så lenge eventet fortsatt står i feeden eller blant de manuelle, og fryses etterpå.
const { cleanEvents, isId, isReward, MAX_NAME } = require('./events.cjs');

const MAX_PER_GAME = 300;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Én arkivrad, eller null hvis den er ugyldig.
function cleanRow(e) {
  if (!plain(e) || !isId(e.id)) return null;
  const name = typeof e.name === 'string' ? e.name.trim().slice(0, MAX_NAME) : '';
  if (!name || !Number.isFinite(e.end) || e.end <= 0) return null;
  return { id: e.id, name, end: Math.round(e.end), reward: isReward(e.reward) ? e.reward : null, claimed: e.claimed === true };
}

// Eldste end først, så id; maks MAX_PER_GAME (de eldste faller bort); ingen duplikater på id (første vinner).
function cleanList(value) {
  const seen = new Set();
  const rows = [];
  for (const e of Array.isArray(value) ? value : []) {
    const r = cleanRow(e);
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    rows.push(r);
  }
  rows.sort((a, b) => a.end - b.end || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return rows.slice(-MAX_PER_GAME);
}

// Hele arkivet. Feil type gir {}; spill uten gyldige rader utelates.
function cleanEventLog(value) {
  const out = {};
  if (!plain(value)) return out;
  for (const id of Object.keys(value)) {
    const list = cleanList(value[id]);
    if (list.length) out[id] = list;
  }
  return out;
}

// Hentet liste + brukerens egne, som `build` i src/events.js (samme regler for gyldige rader).
function joined(feed, user, now) {
  const v = cleanEvents(user, now);
  const claimed = new Set(v.claimed);
  const seen = new Set();
  const rows = [];
  for (const e of Array.isArray(feed) ? feed : []) {
    if (!plain(e) || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue;
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, MAX_NAME) : '';
    if (!name || !Number.isFinite(e.end) || e.end <= 0) continue;
    seen.add(e.id);
    rows.push({ id: e.id, name, end: e.end, reward: v.rewards[e.id] ?? null });
  }
  for (const e of v.manual) { seen.add(e.id); rows.push({ id: e.id, name: e.name, end: e.end, reward: e.reward }); }
  // Lagrede frister for events som feeden har sluppet (som i src/events.js).
  for (const [id, d] of Object.entries(v.deadlines)) if (!seen.has(id)) { seen.add(id); rows.push({ id, name: d.name, end: d.end, reward: v.rewards[id] ?? null }); }
  return rows.map((e) => ({ ...e, claimed: claimed.has(e.id) }));
}

// Legger alle ferdige events (end <= now) i arkivet, eller oppdaterer dem etter id.
// Gir nytt objekt for alle spill, eller null ved ukjent spill eller når ingenting endres.
function archiveEnded(all, gameIds, gameId, feed, user, now) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId) || !Number.isFinite(now)) return null;
  const before = cleanEventLog(all);
  const list = new Map((before[gameId] || []).map((e) => [e.id, e]));
  for (const e of joined(feed, user, now)) {
    if (e.end > now) continue;
    const row = cleanRow(e);
    if (row) list.set(row.id, row);
  }
  const next = { ...before };
  const clean = cleanList([...list.values()]);
  if (clean.length) next[gameId] = clean;
  else delete next[gameId];
  return JSON.stringify(next) === JSON.stringify(before) ? null : next;
}

module.exports = { MAX_PER_GAME, cleanEventLog, archiveEnded };
