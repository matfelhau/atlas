// Cooldowns (spec 126): ting i spillet med egen ventetid (ekspedisjoner, Parametric Transformer) og ukentlige bounties.
// Delt mellom main (set-cooldown), electron/notify.cjs og src/cooldowns.js. Testes i test/cooldowns-store.test.cjs.
// Lagret form: { [gameId]: { [cooldownId]: { readyAt: ms | null, at: ms, src: 'manual' | 'scan' } } }.
// readyAt null = "Collected" (ikke startet igjen). Bounties lagres aldri her: de følger sjekklisten.

// Own groups hold { list: [{ at, label, readyAt, src }] } instead of a single reading.
const OWN_MAX = 12;
const LABEL_MAX = 40;
const HOUR = 3600e3;
const SKEW = 5 * 60e3; // litt klokkeavvik er greit, men ikke avlesninger fra fremtiden
const MAX_LENGTH = 720 * HOUR;
const SRC = ['manual', 'scan'];

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v) => typeof v === 'number' && Number.isFinite(v);

// Valideringen av `cooldowns` i en spillfil (electron/games/index.cjs). weeklyIds = ids i game.checklist.weekly.
function validateConfig(list, weeklyIds, bad) {
  if (!Array.isArray(list) || !list.length) bad('cooldowns must be a non-empty list');
  const ids = new Set();
  for (const c of list) {
    if (!plain(c) || typeof c.id !== 'string' || !/^[a-z0-9-]+$/.test(c.id)) bad(`cooldown id must be lowercase letters, digits and dashes: ${JSON.stringify(c?.id)}`);
    if (ids.has(c.id)) bad(`cooldown ${c.id} is listed twice`);
    ids.add(c.id);
    if (typeof c.name !== 'string' || !c.name.trim()) bad(`cooldown ${c.id} needs a name`);
    const hasHours = Object.hasOwn(c, 'hours');
    const hasList = Object.hasOwn(c, 'checklist');
    if (Object.hasOwn(c, 'own')) {
      if (c.own !== true || hasHours || hasList) bad('own must be true and cannot be combined with hours or checklist');
      continue;
    }
    if (hasHours === hasList) bad(`cooldown ${c.id} needs either hours or checklist, not both, unless own is true`);
    if (hasHours && (!Array.isArray(c.hours) || c.hours.some((h) => !Number.isInteger(h) || h < 1 || h > 720) || new Set(c.hours).size !== c.hours.length)) bad(`cooldown ${c.id}: hours must be unique whole numbers from 1 to 720`);
    if (hasList && !(Array.isArray(weeklyIds) && weeklyIds.includes(c.checklist))) bad(`cooldown ${c.id}: checklist "${c.checklist}" is not a weekly checklist item`);
  }
}

// Én lagret avlesning renset, eller null. now = tid for sjekk mot fremtiden.
function cleanEntry(raw, now = Date.now(), idOffset = 0) {
  if (!plain(raw) || !num(raw.at) || raw.at <= 0 || raw.at > now + SKEW) return null;
  if (!SRC.includes(raw.src)) return null;
  if (raw.readyAt === null) return { readyAt: null, at: Math.round(raw.at), src: raw.src };
  if (!num(raw.readyAt) || raw.readyAt < raw.at - idOffset || raw.readyAt - raw.at > MAX_LENGTH) return null;
  return { readyAt: Math.round(raw.readyAt), at: Math.round(raw.at), src: raw.src };
}

function cleanOwn(raw, now = Date.now()) {
  if (!Array.isArray(raw?.list)) return null;
  const seen = new Set();
  const list = [];
  for (const item of raw.list) {
    // Simultaneous timers increment at for unique IDs, even past a very close deadline.
    const entry = cleanEntry(item, now, OWN_MAX - 1);
    if (!entry || entry.readyAt === null || seen.has(entry.at)) continue;
    seen.add(entry.at);
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, LABEL_MAX) : '';
    list.push({ ...entry, label });
  }
  list.sort((a, b) => a.readyAt - b.readyAt);
  return list.length ? { list: list.slice(0, OWN_MAX) } : null;
}

// Iterate only stored timers. Checklist entries have their own weekly reset.
function flat(game, rows) {
  const out = [];
  for (const c of Array.isArray(game?.cooldowns) ? game.cooldowns : []) {
    const row = rows?.[c.id];
    if (c.own && Array.isArray(row?.list)) {
      for (const entry of row.list) out.push({ id: c.id, name: entry.label || c.name, entry });
    } else if (Array.isArray(c.hours) && row) out.push({ id: c.id, name: c.name, entry: row });
  }
  return out;
}

// Config for ett spills timere, som { id: entry }.
const timers = (game) => Object.fromEntries((Array.isArray(game?.cooldowns) ? game.cooldowns : []).filter((c) => c.own || Array.isArray(c.hours)).map((c) => [c.id, c]));
const gameOf = (games, id) => (Array.isArray(games) ? games.find((g) => g && g.id === id) : null);

// Renset lager: ukjente spill, ukjente ids og checklist-ids droppes. Gir alltid et nytt objekt.
function read(all, games, now = Date.now()) {
  const out = {};
  if (!plain(all)) return out;
  for (const g of Array.isArray(games) ? games : []) {
    const known = timers(g);
    const rows = plain(all[g.id]) ? all[g.id] : {};
    const clean = {};
    for (const [id, raw] of Object.entries(rows)) {
      if (!Object.hasOwn(known, id)) continue;
      const e = known[id].own ? cleanOwn(raw, now) : cleanEntry(raw, now);
      if (e) clean[id] = e;
    }
    if (Object.keys(clean).length) out[g.id] = clean;
  }
  return out;
}

// Setter eller fjerner én avlesning. action: { start: timer } (må stå i hours), { collected: true } eller null (fjern).
// Ren funksjon, endrer ikke input. null ved ugyldig spill, id, handling eller lengde.
function applyCooldown(all, games, gameId, id, action, now = Date.now(), src = 'manual') {
  const g = typeof gameId === 'string' ? gameOf(games, gameId) : null;
  if (!g || typeof id !== 'string' || !num(now) || !SRC.includes(src)) return null;
  const known = timers(g);
  if (!Object.hasOwn(known, id)) return null;
  const cfg = known[id];
  const rows = { ...(plain(all?.[gameId]) ? all[gameId] : {}) };
  if (cfg.own) {
    if (!plain(action) || Object.keys(action).length !== 1) return null;
    const list = cleanOwn(rows[id], now)?.list || [];
    if (Object.hasOwn(action, 'add') && plain(action.add)) {
      const { label, readyAt } = action.add;
      if (!num(readyAt) || readyAt <= now || readyAt > now + MAX_LENGTH || list.length >= OWN_MAX) return null;
      let at = now;
      while (list.some(i => i.at === at)) at++;
      rows[id] = cleanOwn({ list: [...list, { at, label, readyAt, src }] }, now);
    } else if (Object.hasOwn(action, 'remove')) {
      const index = list.findIndex(i => i.at === action.remove);
      if (index < 0) return null;
      list.splice(index, 1);
      if (list.length) rows[id] = { list };
      else delete rows[id];
    } else return null;
  } else if (action === null) delete rows[id];
  else if (plain(action) && Object.keys(action).length === 1 && Object.hasOwn(action, 'start')) {
    if (!Number.isInteger(action.start) || !cfg.hours.includes(action.start)) return null;
    rows[id] = { readyAt: now + action.start * HOUR, at: now, src };
  } else if (plain(action) && Object.keys(action).length === 1 && action.collected === true) {
    rows[id] = { readyAt: null, at: now, src };
  } else return null;
  const out = { ...(plain(all) ? all : {}) };
  if (Object.keys(rows).length) out[gameId] = rows;
  else delete out[gameId];
  return out;
}

module.exports = { OWN_MAX, LABEL_MAX, MAX_LENGTH, cleanOwn, flat, validateConfig, cleanEntry, read, applyCooldown, SKEW };
