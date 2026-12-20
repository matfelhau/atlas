// Korrigert spilletid: strekk der spillet sto på mens brukeren var borte. De lagrede øktene endres aldri;
// strekkene ligger i store.data.away og kuttes ut av øktene i state() (main.cjs) før de slås sammen.
// Én implementasjon av valideringen, brukt av både main.cjs (set-away) og rendereren (src/away.js).
const { sessionKey } = require('./journal.cjs');

const MINUTE = 60_000;
const MAX_STRETCHES = 5;
const MAX_ENTRIES = 2000;

const ERR = {
  outside: 'Pick a time inside the session.',
  order: 'The end must be after the start.',
  noPlay: 'At least one minute of play must remain.',
  many: `A session can have at most ${MAX_STRETCHES} away stretches.`,
};

const real = (s) => s && !s.demo && typeof s.game === 'string' && Number.isFinite(s.start) && Number.isFinite(s.end);

// Renser strekkene for én økt. Gir { ranges } (sortert, sammenslått, klippet til økten) eller { error }.
function checkRanges(session, ranges) {
  if (!session || !Number.isFinite(session.start) || !Number.isFinite(session.end)) return { error: ERR.outside };
  if (!Array.isArray(ranges) || !ranges.length) return { ranges: [] };
  if (ranges.length > MAX_STRETCHES) return { error: ERR.many };
  const list = [];
  for (const r of ranges) {
    if (!r || !Number.isFinite(r.from) || !Number.isFinite(r.to)) return { error: ERR.outside };
    if (r.to <= r.from) return { error: ERR.order };
    // Grensene er hele minutter. Selve øktens start/slutt (med sekunder) beholdes, så et lagret strekk renses til samme svar
    // på nytt (idempotent). En avrundet start før økten klippes til øktens start og en slutt etter økten til øktens slutt, men en slutt inne i økten forlenges aldri; "17:41" på en økt som starter 17:40:45
    // blir 17:41:00 og trekker fra 60 sekunder, ikke 75.
    const a = r.from === session.start ? session.start : Math.max(session.start, Math.round(r.from / MINUTE) * MINUTE);
    const rt = Math.round(r.to / MINUTE) * MINUTE;
    const b = r.to === session.end ? session.end : Math.min(session.end, rt);
    if (b - a < MINUTE) return { error: ERR.outside };
    list.push({ from: a, to: b });
  }
  list.sort((x, y) => x.from - y.from);
  const joined = [];
  for (const r of list) {
    const last = joined[joined.length - 1];
    if (last && r.from <= last.to) last.to = Math.max(last.to, r.to);
    else joined.push({ ...r });
  }
  const away = joined.reduce((n, r) => n + (r.to - r.from), 0);
  if (session.end - session.start - away < MINUTE) return { error: ERR.noPlay };
  return { ranges: joined };
}

// Samme som checkRanges, men null når en grense brytes.
const cleanRanges = (session, ranges) => checkRanges(session, ranges).ranges || null;

// Bare oppføringer der en ekte, lagret økt finnes. Strekkene renses på nytt mot økten.
function cleanAway(all, sessions) {
  const out = {};
  if (!all || typeof all !== 'object' || Array.isArray(all) || !Array.isArray(sessions)) return out;
  const byKey = new Map();
  for (const s of sessions) if (real(s)) byKey.set(sessionKey(s.game, s.start), s);
  for (const [key, value] of Object.entries(all)) {
    const s = byKey.get(key);
    const ranges = s && cleanRanges(s, value);
    if (ranges && ranges.length) out[key] = ranges;
  }
  return out;
}

// Lagrer strekkene for én økt i `all` (store.data.away). Gir nytt objekt, eller null når spillet er ukjent, økten ikke
// finnes blant de ekte lagrede øktene (demo-økter lagres aldri) eller strekkene bryter en grense. Tom liste fjerner oppføringen.
function applyAway(all, games, sessions, gameId, start, ranges) {
  const game = Array.isArray(games) ? games.find((g) => g.id === gameId) : null;
  if (!game || !Number.isFinite(start) || !Array.isArray(sessions)) return null;
  const session = sessions.find((s) => real(s) && s.game === gameId && s.start === start);
  if (!session) return null;
  const clean = cleanRanges(session, ranges);
  if (!clean) return null;
  const key = sessionKey(gameId, start);
  const next = { ...(all || {}) };
  if (clean.length) {
    if (!(key in next) && Object.keys(next).length >= MAX_ENTRIES) return null;
    next[key] = clean;
  } else delete next[key];
  return next;
}

// Kutter strekk ut av øktene. rangesFor(s) gir sorterte, ikke overlappende strekk inne i økten (eller null/tom for ingen kutt).
// Gir en ny liste med biter; input røres ikke. Hver bit etter et strekk har cut: true
// (mergeSessions slår den aldri sammen med biten før). Biten før et strekk som går ut økten har endCut: true
// (mergeSessions slår den aldri sammen med økten som kommer etterpå). Med withRec husker biten den lagrede økten den kommer fra (`rec`, for journalen).
function cutRanges(sessions, rangesFor, withRec = true) {
  const out = [];
  for (const s of sessions) {
    const ranges = rangesFor(s);
    if (!ranges || !ranges.length) { out.push(s); continue; }
    const rec = withRec ? { rec: { start: s.start, end: s.end, away: ranges } } : {};
    let cursor = s.start, cut = false;
    for (const r of ranges) {
      if (r.from > cursor) out.push({ ...s, start: cursor, end: r.from, ...rec, ...(cut ? { cut: true } : {}) });
      cursor = r.to;
      cut = true;
    }
    if (cursor < s.end) out.push({ ...s, start: cursor, end: s.end, ...rec, cut: true });
    else if (out.length) out[out.length - 1].endCut = true; // strekket går ut økten: neste økt skal heller ikke fylle det igjen
  }
  return out;
}

// Kutter de lagrede strekkene (store.data.away) ut av øktene.
function cutSessions(sessions, all) {
  if (!Array.isArray(sessions)) return [];
  if (!all || typeof all !== 'object') return sessions.slice();
  return cutRanges(sessions, (s) => (real(s) && Array.isArray(all[sessionKey(s.game, s.start)]) ? cleanRanges(s, all[sessionKey(s.game, s.start)]) : null));
}

module.exports = { ERR, MAX_STRETCHES, MAX_ENTRIES, checkRanges, cleanRanges, cleanAway, applyAway, cutSessions, cutRanges };
