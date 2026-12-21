// Sporingsregler (spec 206): hva som teller som spilletid. Reglene endrer bare det Atlas viser og teller;
// lagrede økter, korrigert spilletid (away) og journal skrives aldri om. Ren logikk, delt av main og rendereren.
const { sessionKey } = require('./journal.cjs');
const { cutSessions, cutRanges } = require('./away.cjs');
const { mergeSessions, gapMs } = require('./sessionmerge.cjs');

const MINUTE = 60_000;
const MIN_CHOICES = [1, 2, 3, 5, 10];
const IDLE_CHOICES = [0, 5, 10, 15, 30];
const IDLE_MIN = 5 * MINUTE; // kortere stille strekk lagres ikke
const MAX_STRETCHES = 20;
const MAX_ENTRIES = 5000;
const PREVIEW_DAYS = 30;

const SETTINGS = {
  defaults: { minSession: 1, idleTimeout: 0 },
  valid: {
    minSession: (v) => MIN_CHOICES.includes(v),
    idleTimeout: (v) => IDLE_CHOICES.includes(v),
  },
};

const real = (s) => s && !s.demo && typeof s.game === 'string' && Number.isFinite(s.start) && Number.isFinite(s.end);

// Sorterte, sammenslåtte strekk klippet til økten, minst IDLE_MIN lange, høyst MAX_STRETCHES. Ugyldig input gir [].
function cleanStretches(session, list) {
  if (!session || !Number.isFinite(session.start) || !Number.isFinite(session.end) || !Array.isArray(list)) return [];
  const clipped = [];
  for (const r of list) {
    if (!r || !Number.isFinite(r.from) || !Number.isFinite(r.to)) continue;
    const from = Math.max(session.start, r.from);
    const to = Math.min(session.end, r.to);
    if (to > from) clipped.push({ from, to });
  }
  clipped.sort((a, b) => a.from - b.from);
  const joined = [];
  for (const r of clipped) {
    const last = joined[joined.length - 1];
    if (last && r.from <= last.to) last.to = Math.max(last.to, r.to);
    else joined.push({ ...r });
  }
  return joined.filter((r) => r.to - r.from >= IDLE_MIN).slice(0, MAX_STRETCHES);
}

const startOf = (key) => Number(String(key).slice(String(key).lastIndexOf(':') + 1));

// Bare oppføringer der en ekte, lagret økt finnes (demo-økter lagres aldri). Eldste faller bort over taket.
function cleanIdle(all, sessions) {
  if (!all || typeof all !== 'object' || Array.isArray(all) || !Array.isArray(sessions)) return {};
  const byKey = new Map();
  for (const s of sessions) if (real(s)) byKey.set(sessionKey(s.game, s.start), s);
  const kept = [];
  for (const [key, value] of Object.entries(all)) {
    const s = byKey.get(key);
    const list = s && cleanStretches(s, value);
    if (list && list.length) kept.push([key, list]);
  }
  kept.sort((a, b) => startOf(a[0]) - startOf(b[0]));
  return Object.fromEntries(kept.slice(-MAX_ENTRIES));
}

// Nytt `idle`-objekt med strekkene til én økt. Ingen strekk legger ingenting til. Eldste oppføringer faller bort over taket.
function addIdle(all, session, stretches) {
  const base = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  const list = cleanStretches(session, stretches);
  if (!list.length) return { ...base };
  const next = { ...base, [sessionKey(session.game, session.start)]: list };
  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) {
    keys.sort((a, b) => startOf(a) - startOf(b));
    for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) delete next[k];
  }
  return next;
}

// Strekk som kuttes bort med en timeout på `minutes`: telling stopper N minutter etter siste tastetrykk eller musebevegelse.
// Strekk på N minutter eller kortere endres ikke. 0 = av.
function idleCuts(session, stretches, minutes) {
  if (!(minutes > 0)) return [];
  const limit = minutes * MINUTE;
  const out = [];
  for (const r of cleanStretches(session, stretches)) {
    if (r.to - r.from > limit) out.push({ from: r.from + limit, to: r.to });
  }
  return out;
}

const keysOf = (s) => [s.start, ...(s.starts || []), s.rec?.start, ...(s.recs || []).map((r) => r?.start)].filter(Number.isFinite);
// En økt med journalnotat eller korrigert spilletid vises alltid, uansett minstelengde.
const protectedSession = (s, journal) => !!(s.rec || s.recs || (journal && keysOf(s).some((t) => journal[sessionKey(s.game, t)])));

// Det vinduet får se: 1. korrigert spilletid og stille tid kuttes ut, 2. korte pauser slås sammen, 3. for korte økter utelates.
// rules: { mergeGap, minSession, idleTimeout } i minutter. Input røres ikke.
function applyRules(sessions, { away, idle, journal, rules } = {}) {
  const r = { mergeGap: 15, minSession: SETTINGS.defaults.minSession, idleTimeout: 0, ...rules };
  let list = cutSessions(Array.isArray(sessions) ? sessions : [], away);
  if (r.idleTimeout > 0 && idle && typeof idle === 'object') {
    list = cutRanges(list, (s) => {
      const base = s.rec?.start ?? s.start; // biter etter et strekk hører til den lagrede økten
      const stretches = idle[sessionKey(s.game, base)];
      return Array.isArray(stretches) ? idleCuts(s, stretches, r.idleTimeout) : null;
    }, false);
  }
  list = mergeSessions(list, gapMs(r.mergeGap));
  if (!(r.minSession > 1)) return list;
  const min = r.minSession * MINUTE;
  return list.filter((s) => s.end - s.start >= min || protectedSession(s, journal));
}

function stats(list) {
  const lengths = list.map((s) => s.end - s.start).sort((a, b) => a - b);
  const n = lengths.length;
  const median = !n ? 0 : n % 2 ? lengths[(n - 1) / 2] : (lengths[n / 2 - 1] + lengths[n / 2]) / 2;
  const days = new Set(list.map((s) => dayKey(s.start))).size;
  return { ms: lengths.reduce((a, b) => a + b, 0), sessions: n, median, days };
}

const pad = (n) => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function perDay(list) {
  const out = new Map();
  for (const s of list) {
    const k = `${dayKey(s.start)}|${s.game}`;
    out.set(k, (out.get(k) || 0) + (s.end - s.start));
  }
  return out;
}

// Hva reglene gjør med de siste 30 dagene (fra lokal midnatt 29 dager tilbake til nå): lagrede regler mot utkastet.
function preview(sessions, { away, idle, journal } = {}, saved, draft, now = Date.now()) {
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  d0.setDate(d0.getDate() - (PREVIEW_DAYS - 1));
  const from = d0.getTime();
  const inRange = (Array.isArray(sessions) ? sessions : []).filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.start >= from && s.start <= now);
  const run = (rules) => applyRules(inRange, { away, idle, journal, rules });
  const before = run(saved);
  const after = run(draft);
  // Enkelttall for utkastet. Hver måles mot en kjøring uten den ene regelen, så de ikke blandes.
  const bare = { mergeGap: 0, minSession: 1, idleTimeout: 0 };
  const noIdle = stats(run({ ...bare })).ms;
  const withIdleCut = stats(run({ ...bare, idleTimeout: draft.idleTimeout })).ms;
  const pieces = run({ ...bare, idleTimeout: draft.idleTimeout, mergeGap: 0 }).length;
  const joinedCount = run({ ...bare, idleTimeout: draft.idleTimeout, mergeGap: draft.mergeGap }).length;
  const unfiltered = run({ ...draft, minSession: 1 }).length;
  const withIdle = inRange.filter((s) => idle && Array.isArray(idle[sessionKey(s.game, s.start)]) && idle[sessionKey(s.game, s.start)].length).length;
  const b = perDay(before);
  const a = perDay(after);
  const biggest = [...new Set([...b.keys(), ...a.keys()])]
    .map((k) => ({ k, before: b.get(k) || 0, after: a.get(k) || 0 }))
    .filter((r) => r.before !== r.after)
    .sort((x, y) => Math.abs(y.after - y.before) - Math.abs(x.after - x.before) || (x.k < y.k ? 1 : -1))
    .slice(0, 3)
    .map((r) => { const [day, game] = r.k.split('|'); return { day, game, before: r.before, after: r.after }; });
  return {
    from,
    before: stats(before),
    after: stats(after),
    idleRemoved: Math.max(0, noIdle - withIdleCut),
    joined: Math.max(0, pieces - joinedCount),
    short: Math.max(0, unfiltered - after.length),
    withIdle,
    total: inRange.length,
    biggest,
  };
}

module.exports = { MIN_CHOICES, IDLE_CHOICES, IDLE_MIN, MAX_STRETCHES, MAX_ENTRIES, SETTINGS, cleanStretches, cleanIdle, addIdle, idleCuts, applyRules, preview };
