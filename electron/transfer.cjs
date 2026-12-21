// Eksport og import av Atlas-data (ren logikk, brukes av main.cjs og testes i test/transfer.test.cjs).
// Filen er JSON: { format, schema, app, exported, scope, data, builds, settings }. Demo-data er
// aldri med: eksporten leser bare det som er lagret, og `demo` fjernes fra innstillingene.
// Import: sjekk filen (parse), vis hva som skjer (preview), og så slå sammen (merge) uten tap.
const settingsLib = require('./settings.cjs');

const FORMAT = 'atlas-export';
const SCHEMA = 1;
const EXT = 'atlas';

// Nøkler i atlas-data.json som tas med. sessions er en liste, resten er objekter per spill.
const LIST_KEYS = ['sessions'];
const MAP_KEYS = ['owned', 'wishlist', 'notes', 'plan', 'obtained', 'pulls', 'teams', 'teamNeeds', 'loadouts', 'targets', 'savings', 'spending', 'journal', 'away', 'idle', 'events', 'sessionPlan', 'breaks', 'homeJournal'];
const CHAR_KEYS = ['owned', 'wishlist', 'plan', 'obtained', 'targets', 'teams', 'teamNeeds'];
const SCOPES = ['all', 'characters'];
const SKIP_SETTINGS = ['demo', 'startWithWindows', 'scanner', 'scannerOptIn']; // local choices only

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const safeKey = (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const clone = (v) => structuredClone(v);

function cleanSession(s) {
  return isObj(s) && typeof s.game === 'string' && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end >= s.start
    ? { game: s.game, start: s.start, end: s.end, ...(s.paused === true ? { paused: true } : {}) } : null;
}

// Fjern ugyldige nøkler fra et objekt, uten å røre verdiene.
function plain(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) if (safeKey(k)) out[k] = v;
  return out;
}

function cleanBuilds(b) {
  const out = {};
  for (const [id, v] of Object.entries(b)) if (safeKey(id) && isObj(v) && !v.demo) out[id] = v;
  return out;
}

// Innstillingene som er gyldige og tillatt flyttet.
function cleanSettings(s) {
  const out = {};
  for (const [k, v] of Object.entries(s)) if (!SKIP_SETTINGS.includes(k) && settingsLib.valid(k, v)) out[k] = v;
  return out;
}

// Lag fila. data: store.data (bare ekte data), builds: skannede karakterer, settings: innstillingene.
function buildExport({ data, builds, settings, version, now = Date.now(), scope = 'all' }) {
  if (!SCOPES.includes(scope)) throw new Error('Unknown export scope');
  const keys = scope === 'all' ? [...LIST_KEYS, ...MAP_KEYS] : CHAR_KEYS;
  const out = { format: FORMAT, schema: SCHEMA, app: String(version || ''), exported: new Date(now).toISOString(), scope, data: {} };
  for (const k of keys) {
    if (k === 'sessions') out.data.sessions = (data.sessions || []).map(cleanSession).filter(Boolean);
    else if (isObj(data[k])) out.data[k] = clone(plain(data[k]));
  }
  out.builds = cleanBuilds(builds || {});
  if (scope === 'all') out.settings = cleanSettings(settings || {});
  return out;
}

function cleanHomeJournal(all) {
  const { cleanProjects } = require('./homejournal.cjs');
  const { stripDemoHomeJournal } = require('./demo.cjs');
  const out = {};
  for (const [g, l] of Object.entries(all)) if (safeKey(g) && Array.isArray(l)) out[g] = cleanProjects(stripDemoHomeJournal(l));
  return out;
}

function cleanTeamNeeds(all) {
  const { cleanNeeds } = require('./teamcheck.cjs');
  const out = {};
  for (const [g, v] of Object.entries(all)) if (safeKey(g)) out[g] = cleanNeeds(v);
  return out;
}

// Les og sjekk en fil. Gir { ok: true, file } med bare gyldige deler, eller { ok: false, error }.
function parse(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This is not an Atlas file (it could not be read as JSON).' };
  }
  if (!isObj(raw) || raw.format !== FORMAT) return { ok: false, error: 'This is not an Atlas export file.' };
  if (!Number.isInteger(raw.schema) || raw.schema < 1) return { ok: false, error: 'This file has an unknown format version.' };
  if (raw.schema > SCHEMA) return { ok: false, error: `This file was made by a newer Atlas (format ${raw.schema}). Update Atlas and try again.` };
  const data = {};
  const src = isObj(raw.data) ? raw.data : {};
  if (Array.isArray(src.sessions)) data.sessions = src.sessions.map(cleanSession).filter(Boolean);
  for (const k of MAP_KEYS) if (isObj(src[k])) data[k] = plain(src[k]);
  if (data.teamNeeds) data.teamNeeds = cleanTeamNeeds(data.teamNeeds);
  // Home journal: rens hvert spills prosjektliste (form, grenser, skjermbilde-stier) og dropp demo-prosjekter.
  if (data.homeJournal) data.homeJournal = cleanHomeJournal(data.homeJournal);
  const file = {
    format: FORMAT,
    schema: raw.schema,
    app: typeof raw.app === 'string' ? raw.app : '',
    exported: typeof raw.exported === 'string' && !Number.isNaN(Date.parse(raw.exported)) ? raw.exported : null,
    scope: SCOPES.includes(raw.scope) ? raw.scope : 'all',
    data,
    builds: isObj(raw.builds) ? cleanBuilds(raw.builds) : {},
    settings: isObj(raw.settings) ? cleanSettings(raw.settings) : {},
  };
  return { ok: true, file };
}

// Når en build sist ble lest eller lagt inn for hånd.
const stamp = (b) => Math.max(Number(b?.updated) || 0, Number(b?.manual?.at) || 0);
const sessionKey = (s) => `${s.game}|${s.start}`;
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Fyll inn det som mangler i mine fra fila, til dybde `depth`. Det som finnes hos meg beholdes.
function fill(mine, theirs, depth) {
  const out = { ...mine };
  let added = 0;
  for (const [k, v] of Object.entries(theirs)) {
    if (!safeKey(k)) continue;
    if (!Object.hasOwn(out, k)) { out[k] = clone(v); added += 1; continue; }
    if (depth > 1 && isObj(out[k]) && isObj(v)) {
      const r = fill(out[k], v, depth - 1);
      out[k] = r.value;
      added += r.added;
    }
  }
  return { value: out, added };
}

const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

// owned/wishlist: id-lister per spill, slått sammen uten duplikater.
function mergeLists(mine, theirs) {
  const out = { ...mine };
  let added = 0;
  for (const [g, ids] of Object.entries(theirs)) {
    if (!safeKey(g) || !Array.isArray(ids)) continue;
    const list = union(out[g], ids.filter((x) => typeof x === 'string'));
    added += list.length - (Array.isArray(out[g]) ? out[g].length : 0);
    out[g] = list;
  }
  return { value: out, added };
}

function mergeSection(key, mine, theirs) {
  // Team numbers are filled per character: game, team slot, character.
  if (key !== 'breaks') return fill(mine, theirs, key === 'teamNeeds' ? 3 : 2);
  const { cleanBreaks, MAX_REST } = require('./breaks.cjs');
  const games = require('./games/index.cjs').map(g => g.id);
  const a = cleanBreaks(mine, games, true);
  const b = cleanBreaks(theirs, games, true);
  const rest = union(a.rest, b.rest).slice(0, MAX_REST);
  // IDs are local to an installation. Keep both plans on collision, and
  // recognise a previously renamed copy when the same file is imported again.
  const trips = [...a.trips];
  for (const trip of b.trips) {
    const samePlan = t => t.name === trip.name && t.game === trip.game && t.from === trip.from && t.to === trip.to;
    if (trips.some(t => samePlan(t) && (t.id === trip.id || t.id.startsWith(trip.id + '-import-')))) continue;
    let id = trip.id, n = 0;
    while (trips.some(t => t.id === id)) id = trip.id + '-import-' + (++n);
    trips.push({ ...trip, id });
  }
  const value = cleanBreaks({ rest, trips }, games, true);
  return { value, added: value.rest.length + value.trips.length - a.rest.length - a.trips.length };
}

function mergeSessions(mine, theirs) {
  const seen = new Set(mine.map(sessionKey));
  const extra = [];
  for (const s of theirs) {
    const k = sessionKey(s);
    if (!seen.has(k)) { seen.add(k); extra.push(s); }
  }
  return { value: [...mine, ...extra].sort((a, b) => a.start - b.start), added: extra.length, duplicates: theirs.length - extra.length };
}

// Status for hver build i fila mot det som er lagret: new, newer, same eller older.
function buildStatus(mine, theirs) {
  if (!mine) return 'new';
  const a = stamp(theirs);
  const b = stamp(mine);
  if (a > b) return 'newer';
  if (a < b) return 'older';
  return sameJson(theirs, mine) ? 'same' : 'older';
}

// Hva en import vil gjøre, uten å endre noe. current: { data, builds, settings }. opts.nameOf: id -> visningsnavn.
function preview(file, current, { nameOf = (id) => id } = {}) {
  const data = current.data || {};
  const myBuilds = current.builds || {};
  const out = {
    app: file.app,
    exported: file.exported,
    scope: file.scope,
    sessions: { inFile: 0, add: 0, duplicate: 0 },
    lists: {},
    sections: [],
    builds: [],
    settings: [],
  };
  if (file.data.sessions) {
    const r = mergeSessions(Array.isArray(data.sessions) ? data.sessions : [], file.data.sessions);
    out.sessions = { inFile: file.data.sessions.length, add: r.added, duplicate: r.duplicates };
  }
  for (const k of ['owned', 'wishlist']) {
    if (file.data[k]) out.lists[k] = mergeLists(isObj(data[k]) ? data[k] : {}, file.data[k]).added;
  }
  for (const k of MAP_KEYS.filter((x) => !['owned', 'wishlist'].includes(x))) {
    if (file.data[k]) out.sections.push({ key: k, add: mergeSection(k, isObj(data[k]) ? data[k] : {}, file.data[k]).added });
  }
  for (const [id, b] of Object.entries(file.builds)) {
    const mine = myBuilds[id];
    out.builds.push({ id, name: nameOf(id), status: buildStatus(mine, b), file: brief(b), mine: mine ? brief(mine) : null });
  }
  const order = { newer: 0, new: 1, older: 2, same: 3 };
  out.builds.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  const cur = current.settings || {};
  for (const [k, v] of Object.entries(file.settings)) if (!sameJson(cur[k], v)) out.settings.push({ key: k, from: cur[k], to: v });
  return out;
}

const brief = (b) => ({ level: b.level ?? null, cons: b.cons ?? null, talents: Array.isArray(b.talents) ? b.talents : null, updated: stamp(b) || null });

// Sjekk valgene fra vinduet. Gir { mode, settings, choices } eller null hvis noe er galt.
function cleanOpts(o) {
  if (!isObj(o)) return null;
  const mode = o.mode === undefined ? 'merge' : o.mode;
  if (mode !== 'merge' && mode !== 'replace') return null;
  if (o.settings !== undefined && typeof o.settings !== 'boolean') return null;
  const choices = {};
  if (o.choices !== undefined) {
    if (!isObj(o.choices)) return null;
    for (const [k, v] of Object.entries(o.choices)) {
      if (!safeKey(k) || (v !== 'file' && v !== 'mine')) return null;
      choices[k] = v;
    }
  }
  return { mode, settings: o.settings === true, choices };
}

// Slå sammen. Gir det som skal skrives: { data: { nøkkel: ny verdi }, builds, settings } og en telling.
// merge: økter slås sammen på spill+start, lister forenes, ellers vinner det jeg har; builds beholder
// den nyeste (etter skanntid) hvis ikke et valg sier noe annet. replace: det som er i fila erstatter.
function merge(file, current, opts) {
  const o = cleanOpts(opts);
  if (!o) throw new Error('Invalid import options');
  const data = current.data || {};
  const out = { data: {}, builds: null, settings: null, counts: { sessions: 0, builds: 0, other: 0, settings: 0 } };
  const replace = o.mode === 'replace';
  if (file.data.sessions) {
    const r = replace ? { value: file.data.sessions.slice().sort((a, b) => a.start - b.start), added: file.data.sessions.length } : mergeSessions(Array.isArray(data.sessions) ? data.sessions : [], file.data.sessions);
    out.data.sessions = r.value;
    out.counts.sessions = r.added;
  }
  for (const k of MAP_KEYS) {
    if (!file.data[k]) continue;
    const mine = isObj(data[k]) ? data[k] : {};
    if (replace) { out.data[k] = clone(file.data[k]); out.counts.other += Object.keys(file.data[k]).length; continue; }
    const r = (k === 'owned' || k === 'wishlist') ? mergeLists(mine, file.data[k]) : mergeSection(k, mine, file.data[k]);
    out.data[k] = r.value;
    out.counts.other += r.added;
  }
  if (Object.keys(file.builds).length) {
    const builds = replace ? {} : { ...(current.builds || {}) };
    for (const [id, b] of Object.entries(file.builds)) {
      const mine = builds[id];
      const status = buildStatus(mine, b);
      const take = replace || (o.choices[id] ? o.choices[id] === 'file' : status === 'new' || status === 'newer');
      if (take) { builds[id] = clone(b); if (!sameJson(mine, b)) out.counts.builds += 1; }
    }
    out.builds = builds;
  }
  if (o.settings && Object.keys(file.settings).length) {
    out.settings = file.settings;
    out.counts.settings = Object.keys(file.settings).length;
  }
  return out;
}

// CSV: ett felt som tekst. Anførselstegn rundt felt med komma, anførselstegn eller linjeskift;
// tekst som starter med = + - @ får ' foran så regneark ikke tolker den som formel.
function csvField(v) {
  let s = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Økter som CSV: spill, start og slutt (ISO, UTC) og minutter. nameOf: spill-id -> navn.
function sessionsCsv(sessions, nameOf = (id) => id) {
  const rows = (sessions || []).map(cleanSession).filter(Boolean).sort((a, b) => a.start - b.start);
  const lines = [['game', 'start', 'end', 'minutes'].join(',')];
  for (const s of rows) lines.push([nameOf(s.game), new Date(s.start).toISOString(), new Date(s.end).toISOString(), Math.round((s.end - s.start) / 60000)].map(csvField).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

// Lokal dato i filnavnet (ikke UTC, som ga gårsdagens dato rett etter midnatt).
const localDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fileName = (now = Date.now(), ext = EXT, scope = 'all') => `atlas${scope === 'characters' ? '-characters' : ''}-${localDay(now)}.${ext}`;

module.exports = { FORMAT, SCHEMA, EXT, SCOPES, buildExport, parse, preview, merge, cleanOpts, sessionsCsv, csvField, fileName, stamp };
