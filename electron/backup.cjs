// Automatisk backup av dataene dine. Én gang per dag (og før en ny Atlas-versjon tar over
// dataene) lagres en kopi av brukerfilene i <datamappe>/backups som én JSON-fil (en «pakke»).
// Pakken er med vilje et eget, selvstendig format, så den senere kan lastes opp til skylagring.
// Bare egne data tas med; cache som banners.json og events.json hentes på nytt av seg selv.
const fs = require('fs');
const { isDeepStrictEqual } = require('node:util');
const crypto = require('crypto');
const path = require('path');
const { EMPTY, validSession } = require('./migrate.cjs');

const FORMAT = 1;
const FILES = ['atlas-data.json', 'history.json', 'scans.json'];
const DIR = 'backups';
const KEEP = { daily: 14, update: 5, manual: 10, restore: 5 };
const KINDS = Object.keys(KEEP);
// Daily files have no time. Older backups have HHmm, newer ones HHmmssSSS and an optional tie-breaker.
const NAME = /^atlas-backup-(\d{4}-\d{2}-\d{2})(?:-(?:\d{4}|\d{9}(?:_(\d{6}))?)-(update|manual|restore))?\.json$/;

const pad = (n) => String(n).padStart(2, '0');
// Lokal dato, så «i dag» følger klokka på maskinen.
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const timeKey = (t) => {
  const d = new Date(t);
  return pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + String(d.getMilliseconds()).padStart(3, '0');
};

function fileName(kind, at) {
  if (!KINDS.includes(kind)) throw new Error(`unknown backup kind: ${kind}`);
  return kind === 'daily' ? `atlas-backup-${dayKey(at)}.json` : `atlas-backup-${dayKey(at)}-${timeKey(at)}-${kind}.json`;
}

function parseName(name) {
  const m = NAME.exec(String(name));
  return m ? { name, day: m[1], kind: m[3] || 'daily' } : null;
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Samler brukerfilene i dir. Filer som mangler eller ikke kan leses, hoppes over (en ødelagt
// fil skal aldri skrive over en god backup).
function bundle(dir, { at = Date.now(), version = '', daily = false } = {}) {
  const files = {};
  for (const f of FILES) {
    try { files[f] = readJson(path.join(dir, f)); } catch (err) {
      // Ved lesefeil må dagskopien vente til neste forsøk. Manglende filer og ugyldig JSON hoppes over.
      if (daily && err.code !== 'ENOENT' && !(err instanceof SyntaxError)) return null;
    }
  }
  return { format: FORMAT, at, version: String(version), files };
}

// En pakke er gyldig hvis den har riktig format og minst atlas-data.json som et objekt.
function valid(b) {
  return !!b && typeof b === 'object' && b.format === FORMAT && !!b.files && typeof b.files === 'object' &&
    !!b.files['atlas-data.json'] && typeof b.files['atlas-data.json'] === 'object' && !Array.isArray(b.files['atlas-data.json']);
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// Lager en backup av gitt type. Gir filnavnet, eller null hvis det ikke finnes data å ta vare på.
function create(dir, kind, { at = Date.now(), version = '', preserve = [] } = {}) {
  if (folderState(dir) === 'unsafe') return null; // a link would lead outside Atlas' folder: write nothing
  const b = bundle(dir, { at, version, daily: kind === 'daily' });
  if (!valid(b)) return null;
  // Ikke erstatt dagens fil eller bruk en plass i kvoten med en kopi som ikke kan gjenopprettes.
  if (kind === 'daily' && (!inspect(b).ok || !preservesEntries(b.files, preserve))) return null;
  let name = fileName(kind, at);
  if (kind !== 'daily') {
    const folder = path.join(dir, DIR);
    // A repeated clock time must sort after earlier copies even once prune removes the first.
    fs.mkdirSync(folder, { recursive: true });
    const suffix = '-' + kind + '.json';
    const prefix = name.slice(0, -suffix.length);
    const latest = fs.readdirSync(folder).filter((n) => n.startsWith(prefix) && parseName(n)?.kind === kind).sort().pop();
    if (latest) {
      const next = Number(NAME.exec(latest)[2] || 0) + 1;
      if (next > 999999) throw new Error('Backup sequence exhausted');
      name = prefix + '_' + String(next).padStart(6, '0') + suffix;
    }
  }
  writeAtomic(path.join(dir, DIR, name), JSON.stringify(b));
  if (!load(dir, name)) throw new Error('Could not read the new backup');
  prune(dir, name, kind === 'update' ? fileName('daily', at) : null);
  return name;
}

// Idé 163: the backups folder itself (and the data folder it lives in) must be a real directory before
// anything is listed, read, pruned or deleted. A symlink or junction would lead outside Atlas' folder.
// Gives 'ok', 'missing' (nothing there yet) or 'unsafe' (a link, not a directory, or cannot be checked).
function folderState(dir) {
  for (const p of [path.resolve(dir), path.join(path.resolve(dir), DIR)]) {
    try {
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink() || !st.isDirectory()) return 'unsafe';
    } catch (err) { return err.code === 'ENOENT' ? 'missing' : 'unsafe'; }
  }
  return 'ok';
}

// Alle backuper, nyeste først. Leser hver pakke for å vise når, versjon og antall økter.
function list(dir) {
  let names = [];
  if (folderState(dir) !== 'ok') return [];
  try { names = fs.readdirSync(path.join(dir, DIR)); } catch { return []; }
  const out = [];
  for (const n of names) {
    const p = parseName(n);
    if (!p) continue;
    try {
      if (!fs.lstatSync(path.join(dir, DIR, n)).isFile()) continue; // symlinks are not backups
      const b = readJson(path.join(dir, DIR, n));
      if (!valid(b)) continue;
      const { sessions = [] } = b.files['atlas-data.json'];
      out.push({ ...p, at: Number(b.at) || 0, version: b.version || '', sessions: Array.isArray(sessions) ? sessions.length : null });
    } catch { /* ødelagt backup: vises ikke */ }
  }
  return out.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

// Idé 163: one validated read per backup file. state is 'ok' (restorable: inspect() accepts it),
// 'bad' (missing, not JSON or not restorable) or 'unknown' (the read itself failed, for example EIO).
// 'unknown' is never treated as "not restorable": nothing is deleted while any copy is unknown.
// Only regular files are backups: lstat first, so a symlink or folder is never read, protected or counted.
function probe(dir, name) {
  let pack;
  try {
    if (!fs.lstatSync(path.join(dir, DIR, name)).isFile()) return { name, state: 'ignored', pack: null };
    pack = readJson(path.join(dir, DIR, name));
  } catch (err) {
    return { name, state: err.code === 'ENOENT' || err instanceof SyntaxError ? 'bad' : 'unknown', pack: null };
  }
  return { name, state: valid(pack) && inspect(pack).ok ? 'ok' : 'bad', pack };
}

function snapshot(dir) {
  const folder = folderState(dir);
  if (folder === 'unsafe') return { entries: [], uncertain: true, unsafe: true };
  if (folder === 'missing') return { entries: [], uncertain: false };
  let names;
  try { names = fs.readdirSync(path.join(dir, DIR)); } catch (err) {
    return { entries: [], uncertain: err.code !== 'ENOENT' };
  }
  const entries = names.filter((n) => parseName(n)).map((n) => probe(dir, n)).filter((e) => e.state !== 'ignored');
  return { entries, uncertain: false };
}

// The newest restorable backup of any kind and the newest restorable "Before restore" copy.
// The storage panel cannot delete them and prune never removes them. uncertain: a read failed
// or the folder could not be listed, so the names may be wrong and nothing may be deleted.
function protectionOf(snap) {
  const ok = snap.entries.filter((e) => e.state === 'ok')
    .map((e) => ({ name: e.name, kind: parseName(e.name).kind, at: Number(e.pack.at) || 0 }))
    .sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
  const names = [];
  if (ok[0]) names.push(ok[0].name);
  const r = ok.find((b) => b.kind === 'restore');
  if (r && !names.includes(r.name)) names.push(r.name);
  return { names, unsafe: !!snap.unsafe, uncertain: snap.uncertain || snap.entries.some((e) => e.state === 'unknown') };
}

const protectedState = (dir) => protectionOf(snapshot(dir));
const protectedNames = (dir) => protectedState(dir).names;

// Den nye kopien teller innenfor kvoten også når klokka er stilt tilbake.
// One snapshot decides protection and retention. With any uncertain read nothing is deleted.
function prune(dir, protectedName = null, dailyName = null) {
  const snap = snapshot(dir);
  const prot = protectionOf(snap);
  if (prot.uncertain) return 0;
  const state = new Map(snap.entries.map((e) => [e.name, e.state]));
  let removed = 0;
  const kept = prot.names; // never removed, not even by retention
  for (const kind of KINDS) {
    // Navnene sorterer kronologisk (dato, så klokkeslett).
    const mine = snap.entries.map((e) => e.name).filter((n) => parseName(n).kind === kind).sort().reverse();
    if (mine.length <= KEEP[kind]) continue;
    // Only restorable copies count against the quota. Leave damaged ones for recovery.
    const restorable = (name) => state.get(name) === 'ok';
    // An update may prune before auto() has checked today's daily copy.
    const keep = kind === 'daily' && dailyName ? dailyName : protectedName;
    const pinned = new Set(kept.filter((n) => mine.includes(n)));
    if (mine.includes(keep) && restorable(keep)) pinned.add(keep);
    let remaining = Math.max(0, KEEP[kind] - pinned.size);
    for (const n of mine) {
      if (n === keep || pinned.has(n) || !restorable(n)) continue;
      if (remaining > 0) {
        remaining--;
        continue;
      }
      fs.rmSync(path.join(dir, DIR, n), { force: true });
      removed++;
    }
  }
  return removed;
}

// En delvis skadet kopi kan fortsatt ha den eneste lesbare historikken.
function preservesEntries(files, preserve) {
  return preserve.every(([file, chars]) => file in files && Object.entries(chars).every(
    ([id, entry]) => isDeepStrictEqual(files[file].chars?.[id], entry)
  ));
}

// list() kan vise pakker som ikke kan gjenopprettes. Les dagens fil direkte
// for å skille manglende eller ødelagt innhold fra midlertidige lesefeil.
// null betyr ingen skriving. Ellers må erstatningen ha alle lesbare tilleggsfiler.
function dailyRequirements(dir, at) {
  let pack;
  try {
    pack = readJson(path.join(dir, DIR, fileName('daily', at)));
  } catch (err) {
    return err.code === 'ENOENT' || err instanceof SyntaxError ? [] : null;
  }
  const { ok, problems } = inspect(pack);
  if (ok) return null;
  if (!isObj(pack?.files)) return [];
  return OPTIONAL.filter(f => f in pack.files && !problems.some(p => p.file === f))
    .map(f => [f, pack.files[f].chars ?? {}]);
}

// Kalles ved oppstart (før dataene lastes) og jevnlig mens Atlas kjører.
// - Ny Atlas-versjon siden forrige backup: ta en «update»-backup av dataene slik de var.
// - Ingen daglig backup for i dag: ta en.
// Gir navnene på backupene som ble laget.
function auto(dir, { at = Date.now(), version = '' } = {}) {
  const made = [];
  if (folderState(dir) === 'unsafe') return made; // checked before any read or write
  const all = list(dir);
  const last = all[0];
  // Versjonen i pakken er den som tok backupen, så neste oppstart på samme versjon ikke lager en ny.
  if (last && version && last.version && last.version !== String(version)) {
    const n = create(dir, 'update', { at, version });
    if (n) made.push(n);
  }
  const preserve = dailyRequirements(dir, at);
  if (preserve !== null) {
    const n = create(dir, 'daily', { at, version, preserve });
    if (n) made.push(n);
  }
  return made;
}

// Idé 169: sant når en kopi ikke KAN tas: usikker mappe, eller datafiler som ikke lar seg pakke og gjenopprette.
// En mappe uten datafiler er ikke blokkert (ny profil).
function blocked(dir, opts = {}) {
  if (folderState(dir) === 'unsafe') return true;
  const hasData = FILES.some((f) => {
    try { fs.statSync(path.join(dir, f)); return true; } catch (err) { return err.code !== 'ENOENT'; }
  });
  if (!hasData) return false;
  const b = bundle(dir, { ...opts, daily: true }); // daily: en lesefeil gir null
  return !valid(b) || !inspect(b).ok;
}

// Utfallet av en backup-kjøring: 'failed', 'made' eller 'none' (ingen kopi var nødvendig).
function backupOutcome(made, threw, isBlocked) {
  if (threw || (!made.length && isBlocked)) return 'failed';
  return made.length ? 'made' : 'none';
}

// health.backupFailed etter en kjøring: 'none' endrer ingenting.
const failedAfter = (before, outcome) => (outcome === 'none' ? before : outcome === 'failed');

// Leser en pakke ved navn. Bare navn som følger mønsteret godtas (ingen stier).
function load(dir, name) {
  if (!parseName(name) || folderState(dir) !== 'ok') return null;
  try {
    const b = readJson(path.join(dir, DIR, name));
    return valid(b) ? b : null;
  } catch {
    return null;
  }
}

// Gjenoppretter en backup: tar først en «restore»-backup av det som er nå (så gjenopprettingen
// kan angres), og skriver så filene fra pakken. Filer som ikke var med i pakken, røres ikke.
// pack: en pakke som allerede er lest og sjekket; da leses ikke filen på nytt.
function restoredValue(file, value) {
  if (file !== 'atlas-data.json' || value?.settings?.scannerOptIn === undefined) return value;
  const settings = { ...value.settings, scanner: false };
  delete settings.scannerOptIn;
  return { ...value, settings };
}

function restore(dir, name, { at = Date.now(), version = '', pack } = {}) {
  if (folderState(dir) === 'unsafe') return false; // no safety backup possible: overwrite nothing
  const b = pack || load(dir, name);
  if (!b || !valid(b)) return false;
  create(dir, 'restore', { at, version });
  for (const f of FILES) {
    if (f in b.files) writeAtomic(path.join(dir, f), JSON.stringify(restoredValue(f, b.files[f])));
  }
  return true;
}

// Gjenoppretting slik appen gjør den: sjekker backupen før noe stoppes, kaller stop() (avslutt
// sporing og skriv dataene), gjenoppretter, og kaller resume() hvis gjenopprettingen feiler.
// pack: en allerede lest og sjekket pakke; den gjenopprettes uendret selv om filen byttes under stop().
function restoreSafely(dir, name, { stop = () => {}, resume = () => {}, at = Date.now(), version = '', pack } = {}) {
  const b = pack || (load(dir, name) && raw(dir, name));
  if (!b || !valid(b) || !inspect(b).ok) return false; // aldri stopp sporing for en pakke som ikke kan gjenopprettes
  stop();
  let ok = false;
  // Uten pack leses filen på nytt, som før.
  try { ok = restore(dir, name, { at, version, pack }); } catch { ok = false; }
  if (!ok) resume();
  return ok;
}

// ---- Forhåndsvisning av gjenoppretting (idé 155). Rent lesende: skriver aldri noe. ----

const kindOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const isObj = (v) => kindOf(v) === 'object';
// Samme JSON uavhengig av nøkkelrekkefølge.
const stable = (v) => JSON.stringify(v, (_k, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const same = (a, b) => stable(a) === stable(b);
const sessionKey = (s) => `${s.game}|${s.start}`;
// Seksjoner som endrer seg ved hver oppstart og aldri er noe å varsle om.
const TRANSIENT = ['version', 'sessions', 'active', 'visit'];
const UNHASHED = ['version', 'active', 'visit']; // left out of the confirmation fingerprint
// Toppnivånøkler i atlas-data.json som er delt opp per spill-id.
// Seksjoner i atlas-data.json som er nøklet på spill-id ({ genshin: ... }). test/backup.test.cjs krever at hver
// nøkkel i EMPTY (electron/migrate.cjs) står i én av listene under, så en ny seksjon må plasseres her.
const GAME_SECTIONS = ['modeRuns', 'ranks', 'owned', 'doubleDrops', 'wishlist', 'goals', 'teams', 'loadouts', 'targets', 'obtained', 'plan', 'pulls', 'stamina', 'savings', 'spending', 'played', 'shelf', 'gear', 'bag', 'charNotes', 'checkin', 'cooldowns', 'walletLog', 'passes',
  'updateDay', 'events', 'versionNotes', 'weeklyBosses', 'story', 'eventLog', 'sessionPlan', 'progress', 'resinLog', 'realm', 'livestream', 'welcome', 'homeJournal', 'dex', 'seasonBoard', 'dailyRead', 'endgameLog', 'gallery', 'weeklyCaps', 'scanned'];
// Nøklet på "<spill>:<øktstart>" (Journal-notater og korrigert spilletid).
const SESSION_SECTIONS = ['journal', 'away', 'idle'];
// Avkrysninger ligger under checklist.checks.<spill>.
const NESTED_SECTIONS = { checklist: 'checks' };
// Ikke spilldata per spill: innstillinger, profil, varsler, økter (telles for seg), kalender og karakter-nøklede ting.
const OTHER_SECTIONS = ['version', 'sessions', 'active', 'notes', 'seasons', 'notified', 'profile', 'inbox', 'pins', 'visit', 'scanlog', 'review', 'valuehist', 'settings', 'breaks', 'customGames', 'customGamesRemoved',
  // Nøklet på år ({ "2026": [regler] }), ikke på spill-id: skal aldri telle som spill.
  'resolutions'];
const OPTIONAL = ['history.json', 'scans.json'];

// Leser en pakke ved navn uten å sjekke innholdet (valid). Gir pakken, eller { error: 'unreadable' }.
function raw(dir, name) {
  if (!parseName(name) || folderState(dir) !== 'ok') return { error: 'unreadable' };
  try { return readJson(path.join(dir, DIR, name)); } catch { return { error: 'unreadable' }; }
}

// Forklarer hva som er galt med en pakke, så brukeren ser hvorfor den ikke kan gjenopprettes.
// Gir { ok, problems: [{ file, key?, count?, reason }] } der reason er unreadable, format, type eller sessions.
function inspect(b) {
  const problems = [];
  if (!isObj(b) || b.error === 'unreadable') return { ok: false, problems: [{ file: 'backup', reason: 'unreadable' }] };
  if (b.format !== FORMAT) problems.push({ file: 'backup', reason: 'format' });
  const files = isObj(b.files) ? b.files : null;
  if (!files) problems.push({ file: 'backup', reason: 'unreadable' });
  const data = files ? files['atlas-data.json'] : undefined;
  if (files && !isObj(data)) problems.push({ file: 'atlas-data.json', reason: 'unreadable' });
  if (isObj(data)) {
    for (const [key, v] of Object.entries(data)) {
      if (key in EMPTY && kindOf(v) !== kindOf(EMPTY[key])) problems.push({ file: 'atlas-data.json', key, reason: 'type' });
    }
    if (Array.isArray(data.sessions)) {
      const bad = data.sessions.filter((x) => !validSession(x)).length;
      if (bad) problems.push({ file: 'atlas-data.json', key: 'sessions', count: bad, reason: 'sessions' });
    }
  }
  if (files) for (const f of OPTIONAL) if (f in files && !isObj(files[f])) problems.push({ file: f, reason: 'unreadable' });
  // scans.json og history.json er { chars: { id: ... } } (Scanner.save / history). Feil form i chars er en ødelagt fil.
  if (files) for (const f of ['scans.json', 'history.json']) if (isObj(files[f]) && 'chars' in files[f] && !isObj(files[f].chars)) problems.push({ file: f, reason: 'unreadable' });
  return { ok: problems.length === 0, problems };
}

const itemCount = (v) => {
  if (Array.isArray(v)) return v.length;
  if (!isObj(v)) return null;
  return Object.values(v).reduce((n, x) => n + (Array.isArray(x) ? x.length : 1), 0);
};
const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
const group = () => ({ games: { count: 0, rows: [] }, sessions: { count: 0, rows: [] }, builds: { count: 0, rows: [] }, sections: { count: 0, rows: [] } });
const unknown = (g, kinds) => { for (const k of kinds) g[k] = { count: null, rows: [] }; };
const gamesIn = (data) => {
  const out = new Set();
  for (const s of Array.isArray(data.sessions) ? data.sessions : []) if (validSession(s)) out.add(s.game);
  const add = (obj, idOf = (k) => k) => { if (isObj(obj)) for (const [k, v] of Object.entries(obj)) if (!isEmpty(v) && idOf(k)) out.add(idOf(k)); };
  for (const k of GAME_SECTIONS) add(data[k]);
  for (const k of SESSION_SECTIONS) add(data[k], (key) => key.split(':')[0]);
  for (const [k, inner] of Object.entries(NESTED_SECTIONS)) if (isObj(data[k])) add(data[k][inner]);
  return out;
};

// Sessions keep their multiplicity: identical rows match one to one first, then leftovers with the same
// game+start pair up as replacements (sorted, so row order never changes the verdict); the rest is removed/added.
function diffSessions(mine, theirs) {
  const bucket = (list) => { const m = new Map(); for (const s of list) { const k = sessionKey(s); (m.get(k) || m.set(k, []).get(k)).push(s); } return m; };
  const mb = bucket(mine);
  const tb = bucket(theirs);
  const out = { removed: [], replaced: [], added: [] };
  const byEnd = (x, y) => (x.end < y.end ? -1 : x.end > y.end ? 1 : 0);
  for (const k of new Set([...mb.keys(), ...tb.keys()])) {
    let m = mb.get(k) || [];
    let t = tb.get(k) || [];
    for (const s of [...t]) {
      const i = m.findIndex((x) => same(x, s));
      if (i >= 0) { m.splice(i, 1); t.splice(t.indexOf(s), 1); }
    }
    m = m.sort(byEnd);
    t = t.sort(byEnd);
    const n = Math.min(m.length, t.length);
    out.replaced.push(...t.slice(0, n));
    out.removed.push(...m.slice(n));
    out.added.push(...t.slice(n));
  }
  return out;
}

// Hva en gjenoppretting ville fjernet, byttet ut og lagt til. current: { data, builds, history, recovered }
// (det Atlas har i minnet; en del som mangler eller har feil type regnes som ukjent).
function compare(b, current = {}, { nameOf = (id) => id, gameName = (id) => id, max = 5 } = {}) {
  const check = inspect(b);
  const base = { ok: check.ok, problems: check.problems, at: Number(b?.at) || 0, version: String(b?.version || '') };
  if (!check.ok) return base;
  const files = b.files;
  const groups = { removed: group(), replaced: group(), added: group() };
  const untouched = OPTIONAL.filter((f) => !(f in files));
  const currentUnknown = [];
  const dataOk = !current.recovered && isObj(current.data) && Object.entries(current.data).every(([k, v]) => k === 'version' || !(k in EMPTY) || kindOf(v) === kindOf(EMPTY[k]));
  if (!dataOk) currentUnknown.push('atlas-data.json');
  if (!isObj(current.builds)) currentUnknown.push('scans.json');
  if (!isObj(current.history)) currentUnknown.push('history.json');
  const put = (g, kind, rows) => { groups[g][kind] = { count: rows.length, rows: rows.slice(0, max) }; };

  if (!dataOk) {
    for (const g of Object.values(groups)) unknown(g, ['games', 'sessions', 'sections']);
  } else {
    const mine = current.data;
    const theirs = files['atlas-data.json'];
    const row = (s) => ({ game: s.game, start: s.start, end: s.end });
    const newest = (a, c) => c.start - a.start || (a.game < c.game ? -1 : 1);
    const { removed, replaced, added } = diffSessions((Array.isArray(mine.sessions) ? mine.sessions : []).filter(validSession), Array.isArray(theirs.sessions) ? theirs.sessions : []);
    put('removed', 'sessions', removed.map(row).sort(newest));
    put('added', 'sessions', added.map(row).sort(newest));
    put('replaced', 'sessions', replaced.map(row).sort(newest));

    const mineG = gamesIn(mine);
    const theirG = gamesIn(theirs);
    const gameRows = (ids) => [...ids].map((id) => ({ id, name: gameName(id) })).sort((x, y) => x.name.localeCompare(y.name));
    put('removed', 'games', gameRows([...mineG].filter((id) => !theirG.has(id))));
    put('added', 'games', gameRows([...theirG].filter((id) => !mineG.has(id))));

    const rows = { removed: [], replaced: [], added: [] };
    const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
    for (const key of [...keys].sort()) {
      if (TRANSIENT.includes(key)) continue;
      const now = mine[key] ?? EMPTY[key];
      const then = theirs[key] ?? EMPTY[key];
      if (same(now, then)) continue;
      const r = { key, from: itemCount(now), to: itemCount(then) };
      rows[isEmpty(then) ? 'removed' : isEmpty(now) ? 'added' : 'replaced'].push(r);
    }
    for (const g of Object.keys(rows)) put(g, 'sections', rows[g]);
  }

  // Byggehistorikken (history.json) skrives også tilbake, så en forskjell der er en endring som må vises.
  if (!untouched.includes('history.json') && isObj(current.history) && dataOk) {
    const now = itemCount(isObj(current.history.chars) ? current.history.chars : {});
    const then = itemCount(isObj(files['history.json'].chars) ? files['history.json'].chars : {});
    if (!same(current.history, files['history.json'])) {
      const g = !then ? 'removed' : !now ? 'added' : 'replaced';
      const rows = [...groups[g].sections.rows, { key: 'buildHistory', from: now, to: then }];
      groups[g].sections = { count: groups[g].sections.count + 1, rows: rows.slice(0, max) };
    }
  }

  if (!untouched.includes('scans.json')) {
    if (!isObj(current.builds)) {
      for (const g of Object.values(groups)) unknown(g, ['builds']);
    } else {
      const mineB = current.builds;
      const theirB = isObj(files['scans.json'].chars) ? files['scans.json'].chars : {}; // samme form som Scanner.save()
      const br = (ids) => ids.map((id) => ({ id, name: nameOf(id) })).sort((x, y) => x.name.localeCompare(y.name));
      put('removed', 'builds', br(Object.keys(mineB).filter((id) => !(id in theirB))));
      put('added', 'builds', br(Object.keys(theirB).filter((id) => !(id in mineB))));
      put('replaced', 'builds', br(Object.keys(theirB).filter((id) => id in mineB && !same(mineB[id], theirB[id]))));
    }
  }
  // Binder bekreftelsen til det som ble vist: pakkens innhold og de sammenlignede delene av det som er nå.
  // active/visit/version change on every tracker poll while a game runs; they never decide what a restore replaces,
  // so leaving them out keeps the confirmation valid while playing. Sessions still count.
  const steady = current.data && typeof current.data === 'object' && !Array.isArray(current.data)
    ? Object.fromEntries(Object.entries(current.data).filter(([k]) => !UNHASHED.includes(k))) : current.data;
  const fingerprint = crypto.createHash('sha256').update(stable({ backup: b, now: { data: steady, builds: current.builds, history: current.history, recovered: !!current.recovered } }) || '').digest('hex');
  return { ...base, groups, untouched, currentUnknown, fingerprint };
}

// Gjenoppretting slik hovedprosessen kjører den. Uten confirmed spør confirm() først (den gamle
// Restore-knappen); med confirmed er forhåndsvisningen bekreftelsen, men bare en lesbar pakke godtas.
// fingerprint (fra compare) sendes med en bekreftelse: er pakken eller dataene endret siden forhåndsvisningen,
// skrives ingenting og svaret er { stale: true, preview } med en ny sammenligning. current() gir det som er nå.
async function restoreFlow(dir, name, { confirmed = false, confirm = async () => false, fingerprint, current = () => ({}), compareOpts = {}, ...opts } = {}) {
  // Pakken leses og sjekkes én gang og holdes i minnet: det er nøyaktig denne som gjenopprettes,
  // også hvis filen byttes ut under samme navn av stop() eller mens dialogen er åpen.
  if (!load(dir, name)) return false;
  const pack = raw(dir, name);
  if (!valid(pack) || !inspect(pack).ok) return false;
  if (confirmed && fingerprint !== undefined) {
    const fresh = compare(pack, current(), compareOpts);
    if (fresh.fingerprint !== fingerprint) return { stale: true, preview: fresh };
  }
  if (!confirmed && !(await confirm())) return false;
  return restoreSafely(dir, name, { ...opts, pack });
}

// Nyeste brukbare kopi av en fil (for når filen på disk er ødelagt). Gir { name, data } eller null.
function latest(dir, file = 'atlas-data.json') {
  for (const b of list(dir)) {
    const pack = load(dir, b.name);
    const data = restoredValue(file, pack?.files[file]);
    if (data && typeof data === 'object') return { name: b.name, data };
  }
  return null;
}

module.exports = { GAME_SECTIONS, SESSION_SECTIONS, NESTED_SECTIONS, OTHER_SECTIONS, FORMAT, FILES, DIR, KEEP, dayKey, fileName, parseName, bundle, valid, create, list, prune, protectedNames, protectedState, folderState, snapshot, protectionOf, probe, auto, load, restore, restoreSafely, latest, raw, inspect, compare, restoreFlow, blocked, backupOutcome, failedAfter };
