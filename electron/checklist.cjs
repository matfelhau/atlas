// Delt logikk for sjekklisten (daglige og ukentlige oppgaver). Brukes av main.cjs (set-check) og av src/checklist.js,
// så validering og periodenøkler finnes ett sted. Ingen avhengigheter, ingen timere: en avkrysning huskes med
// nøkkelen til spilldagen/spilluka den ble gjort i, og utløper av seg selv når nøkkelen ikke lenger er dagens.
// Lagret form (store-nøkkel "checklist"): { checks: { <spill>: { <oppgave>: periodenøkkel } }, days: ['YYYY-MM-DD', ...] }
// der days er spilldagene der alle daglige oppgaver var gjort (grunnlaget for streaken).
const HOUR = 3600e3;
const DAY = 24 * HOUR;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 400;
const MAX_ITEMS = 12;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// reset: { hour: 0-23, utcOffset: -12..14 }. Spillets nullstilling, f.eks. 04:00 på servertid (Europa: UTC+1).
function validReset(r) {
  return isObj(r) && Number.isInteger(r.hour) && r.hour >= 0 && r.hour <= 23 && Number.isInteger(r.utcOffset) && r.utcOffset >= -12 && r.utcOffset <= 14;
}

const validNow = (now) => typeof now === 'number' && Number.isFinite(now) && Math.abs(now) < 8.64e15 / 2;

// Antall hele spilldager siden 1970 (dagen skifter ved nullstillingen, ikke ved midnatt).
const dayNum = (now, reset) => Math.floor((now + reset.utcOffset * HOUR - reset.hour * HOUR) / DAY);
const keyOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const weekday = (n) => (((n + 4) % 7) + 7) % 7; // 1970-01-01 var en torsdag; 0 = søndag
const validStart = (d) => Number.isInteger(d) && d >= 0 && d <= 6;
// Hvor mange dager siden uka startet (uke starter på "start", 1 = mandag).
const back = (n, start) => (weekday(n) - start + 7) % 7;

// Spilldagen "now" er i, som "YYYY-MM-DD"; null ved ugyldig input.
function gameDay(now, reset) {
  return validNow(now) && validReset(reset) ? keyOf(dayNum(now, reset)) : null;
}

// Spilluka "now" er i, som datoen uka startet (mandag som standard; start 0-6 med 0 = søndag).
function gameWeek(now, reset, start = 1) {
  if (!validNow(now) || !validReset(reset) || !validStart(start)) return null;
  const n = dayNum(now, reset);
  return keyOf(n - back(n, start));
}

// Alle oppgavene til ett spill som flat liste, med periode og nullstilling på hver. Spill uten sjekkliste gir [].
function items(game) {
  const c = game && game.checklist;
  if (!c || !validReset(c.reset)) return [];
  const one = (kind) => (Array.isArray(c[kind]) ? c[kind] : []).filter((i) => isObj(i) && typeof i.id === 'string' && ID.test(i.id) && typeof i.label === 'string' && i.label)
    .map((i) => ({ gameId: game.id, id: i.id, label: i.label, kind, day: kind === 'weekly' && validStart(i.day) ? i.day : 1, reset: c.reset }));
  return [...one('daily'), ...one('weekly')];
}

// Nøkkelen til perioden "now" er i for denne oppgaven.
const periodKey = (item, now) => (item.kind === 'weekly' ? gameWeek(now, item.reset, item.day) : gameDay(now, item.reset));

// Er oppgaven krysset av i denne perioden? checks = { spill: { oppgave: nøkkel } }.
function isDone(item, checks, now) {
  if (!isObj(item) || !isObj(checks) || !isObj(checks[item.gameId])) return false;
  const key = periodKey(item, now);
  return key !== null && Object.hasOwn(checks[item.gameId], item.id) && checks[item.gameId][item.id] === key;
}

// Renser lagret data: bare kjente former beholdes, uten å endre inndata.
function read(all) {
  const checks = {};
  if (isObj(all) && isObj(all.checks)) {
    for (const [g, list] of Object.entries(all.checks)) {
      if (!isObj(list)) continue;
      const clean = {};
      for (const [id, key] of Object.entries(list)) if (ID.test(id) && typeof key === 'string' && KEY.test(key)) clean[id] = key;
      if (Object.keys(clean).length) checks[g] = clean;
    }
  }
  const days = isObj(all) && Array.isArray(all.days)
    ? [...new Set(all.days.filter((d) => typeof d === 'string' && KEY.test(d) && keyOf(Date.parse(d) / DAY) === d))].sort().slice(-MAX_DAYS)
    : [];
  return { checks, days };
}

// Nytt sjekklistebilde etter at én oppgave er krysset av eller fra. Gir null ved ukjent spill/oppgave eller ugyldig input.
// games = spillregisteret (med checklist). Dagen regnes som fullført når alle daglige oppgaver i alle spill er gjort;
// den telles etter det første spillets nullstilling, og fjernes igjen hvis man angrer.
function applyCheck(all, games, gameId, itemId, checked, now) {
  if (!Array.isArray(games) || typeof gameId !== 'string' || typeof itemId !== 'string' || typeof checked !== 'boolean' || !validNow(now)) return null;
  const game = games.find((g) => g && g.id === gameId);
  const item = items(game).find((i) => i.id === itemId);
  if (!item) return null;
  const cur = read(all);
  const checks = { ...cur.checks, [gameId]: { ...cur.checks[gameId] } };
  if (checked) checks[gameId][itemId] = periodKey(item, now);
  else delete checks[gameId][itemId];
  if (!Object.keys(checks[gameId]).length) delete checks[gameId];
  const rows = games.flatMap(items);
  const dailies = rows.filter((i) => i.kind === 'daily');
  const day = gameDay(now, rows[0].reset);
  const complete = dailies.every((i) => isDone(i, checks, now));
  const days = cur.days.filter((d) => d !== day);
  if (complete) days.push(day);
  return { checks, days: days.sort().slice(-MAX_DAYS) };
}

// Sjekker sjekklisten i en spillfil (kalles fra games/index.cjs validate); kaster med årsaken.
function validateChecklist(c, bad) {
  if (!isObj(c)) bad('checklist must be an object');
  if (!validReset(c.reset)) bad('checklist.reset needs hour (0-23) and utcOffset (-12 to 14)');
  const seen = new Set();
  for (const kind of ['daily', 'weekly']) {
    const list = c[kind] === undefined ? [] : c[kind];
    if (!Array.isArray(list) || list.length > MAX_ITEMS) bad(`checklist.${kind} must be a list of at most ${MAX_ITEMS} items`);
    for (const i of list) {
      if (!isObj(i) || typeof i.id !== 'string' || !ID.test(i.id)) bad(`checklist.${kind} item needs an id of lowercase letters, digits and dashes`);
      if (typeof i.label !== 'string' || !i.label.trim()) bad(`checklist item ${i.id} needs a label`);
      if (seen.has(i.id)) bad(`checklist item id ${i.id} is used twice`);
      seen.add(i.id);
      if (i.day !== undefined && (kind !== 'weekly' || !validStart(i.day))) bad(`checklist item ${i.id}: day (0-6, 0 = Sunday) is only for weekly items`);
    }
  }
  if (!seen.size) bad('checklist needs at least one item');
}

module.exports = { MAX_DAYS, MAX_ITEMS, validReset, gameDay, gameWeek, items, periodKey, isDone, read, applyCheck, validateChecklist, dayNum, keyOf, weekday, back };
