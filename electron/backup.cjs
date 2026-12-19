// Automatisk backup av dataene dine. Én gang per dag (og før en ny Atlas-versjon tar over
// dataene) lagres en kopi av brukerfilene i <datamappe>/backups som én JSON-fil (en «pakke»).
// Pakken er med vilje et eget, selvstendig format, så den senere kan lastes opp til skylagring.
// Bare egne data tas med; cache som banners.json og events.json hentes på nytt av seg selv.
const fs = require('fs');
const path = require('path');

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
function bundle(dir, { at = Date.now(), version = '' } = {}) {
  const files = {};
  for (const f of FILES) {
    try { files[f] = readJson(path.join(dir, f)); } catch { /* mangler eller ødelagt */ }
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
function create(dir, kind, { at = Date.now(), version = '' } = {}) {
  const b = bundle(dir, { at, version });
  if (!valid(b)) return null;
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

// Alle backuper, nyeste først. Leser hver pakke for å vise når, versjon og antall økter.
function list(dir) {
  let names = [];
  try { names = fs.readdirSync(path.join(dir, DIR)); } catch { return []; }
  const out = [];
  for (const n of names) {
    const p = parseName(n);
    if (!p) continue;
    try {
      const b = readJson(path.join(dir, DIR, n));
      if (!valid(b)) continue;
      const data = b.files['atlas-data.json'];
      out.push({ ...p, at: Number(b.at) || 0, version: b.version || '', sessions: Array.isArray(data.sessions) ? data.sessions.length : 0 });
    } catch { /* ødelagt backup: vises ikke */ }
  }
  return out.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

// Den nye kopien teller innenfor kvoten også når klokka er stilt tilbake.
function prune(dir, protectedName = null, dailyName = null) {
  let names = [];
  try { names = fs.readdirSync(path.join(dir, DIR)); } catch { return 0; }
  let removed = 0;
  for (const kind of KINDS) {
    // Navnene sorterer kronologisk (dato, så klokkeslett).
    const mine = names.filter((n) => parseName(n)?.kind === kind).sort().reverse();
    if (mine.length <= KEEP[kind]) continue;
    // Unreadable copies must not evict a usable backup. Leave them for recovery.
    // An update may prune before auto() has checked today's daily copy.
    const keep = kind === 'daily' && dailyName ? dailyName : protectedName;
    let remaining = KEEP[kind] - (mine.includes(keep) && load(dir, keep) ? 1 : 0);
    for (const n of mine) {
      if (n === keep || !load(dir, n)) continue;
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

// list() skips unreadable files. Only replace a missing or demonstrably broken daily copy.
function needsDaily(dir, at) {
  try {
    return !valid(readJson(path.join(dir, DIR, fileName('daily', at))));
  } catch (err) {
    return err.code === 'ENOENT' || err instanceof SyntaxError;
  }
}

// Kalles ved oppstart (før dataene lastes) og jevnlig mens Atlas kjører.
// - Ny Atlas-versjon siden forrige backup: ta en «update»-backup av dataene slik de var.
// - Ingen daglig backup for i dag: ta en.
// Gir navnene på backupene som ble laget.
function auto(dir, { at = Date.now(), version = '' } = {}) {
  const made = [];
  const all = list(dir);
  const last = all[0];
  // Versjonen i pakken er den som tok backupen, så neste oppstart på samme versjon ikke lager en ny.
  if (last && version && last.version && last.version !== String(version)) {
    const n = create(dir, 'update', { at, version });
    if (n) made.push(n);
  }
  if (!all.some((b) => b.kind === 'daily' && b.day === dayKey(at)) && needsDaily(dir, at)) {
    const n = create(dir, 'daily', { at, version });
    if (n) made.push(n);
  }
  return made;
}

// Leser en pakke ved navn. Bare navn som følger mønsteret godtas (ingen stier).
function load(dir, name) {
  if (!parseName(name)) return null;
  try {
    const b = readJson(path.join(dir, DIR, name));
    return valid(b) ? b : null;
  } catch {
    return null;
  }
}

// Gjenoppretter en backup: tar først en «restore»-backup av det som er nå (så gjenopprettingen
// kan angres), og skriver så filene fra pakken. Filer som ikke var med i pakken, røres ikke.
function restore(dir, name, { at = Date.now(), version = '' } = {}) {
  const b = load(dir, name);
  if (!b) return false;
  create(dir, 'restore', { at, version });
  for (const f of FILES) {
    if (f in b.files) writeAtomic(path.join(dir, f), JSON.stringify(b.files[f]));
  }
  return true;
}

// Gjenoppretting slik appen gjør den: sjekker backupen før noe stoppes, kaller stop() (avslutt
// sporing og skriv dataene), gjenoppretter, og kaller resume() hvis gjenopprettingen feiler.
function restoreSafely(dir, name, { stop = () => {}, resume = () => {}, at = Date.now(), version = '' } = {}) {
  if (!load(dir, name)) return false;
  stop();
  let ok = false;
  try { ok = restore(dir, name, { at, version }); } catch { ok = false; }
  if (!ok) resume();
  return ok;
}

// Nyeste brukbare kopi av en fil (for når filen på disk er ødelagt). Gir { name, data } eller null.
function latest(dir, file = 'atlas-data.json') {
  for (const b of list(dir)) {
    const pack = load(dir, b.name);
    const data = pack?.files[file];
    if (data && typeof data === 'object') return { name: b.name, data };
  }
  return null;
}

module.exports = { FORMAT, FILES, DIR, KEEP, dayKey, fileName, parseName, bundle, valid, create, list, prune, auto, load, restore, restoreSafely, latest };
