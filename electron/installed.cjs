// Finn installerte spill (spec 68): leser bare launcher-filer på denne PC-en (Steam, Epic, HoYoPlay).
// Alt som leses fra disk er upålitelig. Modulen leser bare (lstat, readdir, readFile), starter ingenting,
// bruker ikke nettverk og skriver ikke noe. Stier forlater aldri main: raden som sendes til vinduet har bare en kort mappetekst.
// Rene funksjoner er testet i test/installed.test.cjs; scan() får fsp og env inn, så testene bruker et falskt filsystem.

const path = require('path');
const CG = require('./customgames.cjs');

const W = path.win32;
const MAX_FILE = 1024 * 1024; // 1 MB
const MAX_LIBRARIES = 16;
const MAX_MANIFESTS = 500;
const MAX_ENTRIES = 200;
const MAX_FOUND = 300;
const MAX_MS = 10_000;
const MAX_DEPTH = 8;
const MAX_TOKENS = 20_000;
const DIR_MAX = 240;
const SEGMENT_MAX = 120;
const FOLDER_SHOWN = 60;
const SOURCES = ['steam', 'epic', 'hoyoplay'];
const NOT_GAME = /unins|crash|report|setup|redist|helper|launcher|vc_?redist|dxsetup|easyanticheat|eac|be(service|client)/i;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// ---- parsing ----

// Liten parser for Valve-tekstformatet: "nøkkel" "verdi" og "nøkkel" { ... }. Bygger objekter uten prototype. null ved alt ugyldig.
function parseVdf(text) {
  if (typeof text !== 'string') return null;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (tokens.length >= MAX_TOKENS) return null;
    if (c === '{' || c === '}') { tokens.push(c); i++; continue; }
    if (c !== '"') return null;
    let out = '';
    i++;
    for (;;) {
      if (i >= s.length) return null;
      const d = s[i];
      if (d === '"') { i++; break; }
      if (d === '\\') {
        const n = s[i + 1];
        if (n === undefined) return null;
        out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
        i += 2;
        continue;
      }
      out += d;
      i++;
    }
    tokens.push({ s: out });
  }
  let pos = 0;
  const block = (depth) => {
    if (depth > MAX_DEPTH) return undefined;
    const obj = Object.create(null);
    while (pos < tokens.length) {
      const k = tokens[pos];
      if (k === '}') return obj;
      if (typeof k !== 'object') return undefined;
      pos++;
      const v = tokens[pos];
      if (v === undefined) return undefined;
      if (v === '{') {
        pos++;
        const child = block(depth + 1);
        if (child === undefined || tokens[pos] !== '}') return undefined;
        pos++;
        obj[k.s] = child;
      } else if (typeof v === 'object') {
        pos++;
        obj[k.s] = v.s;
      } else return undefined;
    }
    return depth === 0 ? obj : undefined; // en blokk som ikke er lukket
  };
  const root = block(0);
  if (root === undefined || pos !== tokens.length) return null;
  return root;
}

// Nøkler i en VDF-fil skiller ikke på store og små bokstaver.
const pick = (obj, name) => {
  if (!obj || typeof obj !== 'object') return undefined;
  const k = Object.keys(obj).find((x) => x.toLowerCase() === name.toLowerCase());
  return k === undefined ? undefined : obj[k];
};

// En stasjonssti, normalisert. UNC, enhetsstier, relative stier, '..' og kontrolltegn gir null.
function safeDir(p) {
  if (typeof p !== 'string' || !p || p.length > DIR_MAX) return null;
  if (/[\x00-\x1f]/.test(p)) return null;
  if (/^[\\/]{2}/.test(p)) return null; // \\server\share, \\?\ og \\.\
  const flat = p.replace(/\//g, '\\').replace(/\\{2,}/g, '\\');
  if (!/^[A-Za-z]:\\/.test(flat)) return null;
  if (flat.split('\\').includes('..')) return null;
  return W.normalize(flat);
}

// Ett mappenavn (installdir eller undermappe).
function safeSegment(s) {
  if (typeof s !== 'string' || s.length < 1 || s.length > SEGMENT_MAX) return null;
  if (/[\\/:*?"<>|\x00-\x1f]/.test(s)) return null;
  if (s === '.' || s === '..' || /[. ]$/.test(s)) return null;
  return s;
}

// Mapper med Steam-spill: rotmappen først, så hver `path` i libraryfolders.vdf. Ingen dubletter (store/små like), maks 16.
function steamLibraryInfo(vdf, root) {
  const out = [];
  const seen = new Set();
  let capped = false;
  const add = (p) => {
    const d = safeDir(p);
    if (!d) return;
    const k = d.replace(/\\+$/, '').toLowerCase();
    if (seen.has(k)) return;
    if (out.length >= MAX_LIBRARIES) { capped = true; return; } // et 17. gyldig bibliotek: skanningen er ufullstendig
    seen.add(k);
    out.push(d.replace(/\\+$/, '') || d);
  };
  add(root);
  const tree = typeof vdf === 'string' ? parseVdf(vdf) : vdf;
  const folders = pick(tree, 'libraryfolders');
  if (isObj(folders)) {
    for (const k of Object.keys(folders).filter((x) => /^\d+$/.test(x)).sort((a, b) => a - b)) {
      const block = folders[k];
      if (isObj(block) && typeof block.path === 'string') add(block.path);
    }
  }
  return { dirs: out, capped };
}
const steamLibraries = (vdf, root) => steamLibraryInfo(vdf, root).dirs;

// { appid, name, installdir } fra en appmanifest (tekst eller allerede lest), ellers null.
function steamApp(acf) {
  const tree = typeof acf === 'string' ? parseVdf(acf) : acf;
  const st = pick(tree, 'AppState');
  if (!isObj(st)) return null;
  const appid = pick(st, 'appid');
  const name = CG.cleanName(pick(st, 'name'));
  const installdir = safeSegment(pick(st, 'installdir'));
  if (typeof appid !== 'string' || !/^\d{1,10}$/.test(appid) || !name || !installdir) return null;
  return { appid, name, installdir };
}

// { name, dir, exe } fra en Epic-manifest (tekst eller objekt). exe er filnavnet fra LaunchExecutable, eller null.
function epicApp(json) {
  let o = json;
  if (typeof json === 'string') { try { o = JSON.parse(json); } catch { return null; } }
  if (!isObj(o)) return null;
  if (o.bIsApplication === false) return null;
  if (!Array.isArray(o.AppCategories) || !o.AppCategories.includes('games')) return null;
  if (typeof o.DisplayName !== 'string' || typeof o.InstallLocation !== 'string' || typeof o.LaunchExecutable !== 'string') return null;
  const name = CG.cleanName(o.DisplayName);
  const dir = safeDir(o.InstallLocation);
  if (!name || !dir) return null;
  const l = o.LaunchExecutable;
  const base = l.slice(Math.max(l.lastIndexOf('\\'), l.lastIndexOf('/')) + 1);
  return { name, dir, exe: CG.cleanProcess(base) };
}

// Prosesskandidater fra filnavn: bare .exe, uten installasjons- og hjelpeprogrammer, A til Å, uten dubletter.
function exeCandidates(fileNames) {
  if (!Array.isArray(fileNames)) return [];
  const seen = new Set();
  const out = [];
  for (const f of fileNames) {
    if (typeof f !== 'string' || !/\.exe$/i.test(f) || NOT_GAME.test(f)) continue;
    const p = CG.cleanProcess(f);
    if (!p || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
  }
  return out.sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
}

// Merker rader som allerede finnes i Atlas: en kandidat er lik en prosess hos et spill i `games` (store/små bokstaver likegyldig).
function match(found, games) {
  const byProcess = new Map();
  for (const g of Array.isArray(games) ? games : []) for (const p of g?.processes || []) if (!byProcess.has(String(p).toLowerCase())) byProcess.set(String(p).toLowerCase(), g.id);
  return (Array.isArray(found) ? found : []).map((r) => {
    let knownId = null;
    for (const p of r.processes || []) if (byProcess.has(String(p).toLowerCase())) { knownId = byProcess.get(String(p).toLowerCase()); break; }
    return { ...r, knownId };
  });
}

// Det vinduet får se: aldri en full sti.
function publicRow(row) {
  return {
    key: String(row.key),
    source: row.source,
    name: row.name,
    folder: shorten(row.folder),
    processes: Array.isArray(row.processes) ? [...row.processes] : [],
    knownId: row.knownId ?? null,
  };
}
function shorten(s) {
  const t = String(s ?? '').replace(/[\x00-\x1f\x7f]/g, '');
  return t.length > FOLDER_SHOWN ? `…${t.slice(t.length - (FOLDER_SHOWN - 1))}` : t;
}

// ---- scan ----

const EMPTY = (scanId = 1) => ({ scanId, found: [], sources: [], partial: false });

// scanId knytter hver rad til denne skanningen: en nøkkel fra en eldre skanning kan aldri treffe en rad i en nyere.
async function scan({ fsp, env = {}, platform = process.platform, now = Date.now, games = [], scanId = 1 } = {}) {
  if (platform !== 'win32' || !fsp) return EMPTY(scanId);
  const start = now();
  const state = { partial: false };
  // Tidsbudsjettet sjekkes før hvert nytt oppslag mot disken: når det er brukt opp, gjøres ingen flere kall.
  const late = () => { if (now() - start > MAX_MS) { state.partial = true; return true; } return false; };
  const rows = [];
  const sources = [];
  const full = () => rows.length >= MAX_FOUND;
  const keyOf = (p) => p.replace(/\\+$/, '').toLowerCase();

  // lstat med minne per skanning. null når budsjettet er brukt opp eller stien ikke finnes.
  const memo = new Map();
  const info = async (p) => {
    const k = keyOf(p);
    if (memo.has(k)) return memo.get(k);
    if (late()) return null;
    let st = null;
    try { st = await fsp.lstat(p); } catch { st = null; }
    if (late()) return null; // ferdig etter budsjettet: svaret forkastes og lagres ikke
    const out = st ? { link: !!st.isSymbolicLink(), dir: !!st.isDirectory(), file: !!st.isFile(), size: Number(st.size) || 0 } : null;
    memo.set(k, out);
    return out;
  };
  // lstat på hver del av stien fra kjent rot og ned. En lenke (symlenke eller junction) eller en fil midt i stien gir null.
  // Gir info om siste ledd når alle foreldre er vanlige mapper.
  const chain = async (root, target) => {
    const rel = W.relative(root, target);
    if (rel.startsWith('..') || W.isAbsolute(rel)) return null;
    const parts = rel ? rel.split('\\') : [];
    let cur = root;
    let node = await info(cur);
    for (let i = 0; ; i++) {
      if (!node || node.link) return null;
      if (i === parts.length) return node;
      if (!node.dir) return null;
      cur = W.join(cur, parts[i]);
      node = await info(cur);
    }
  };
  const driveOf = (p) => W.parse(p).root;

  // Leser én fil: vanlig fil, ingen lenke på veien, høyst 1 MB. { text } | { skip: true }.
  const readText = async (root, file) => {
    try {
      const st = await chain(root, file);
      if (!st || !st.file) return { skip: true };
      if (st.size > MAX_FILE) { state.partial = true; return { skip: true }; }
      if (late()) return { skip: true };
      const text = await fsp.readFile(file, 'utf8');
      if (late()) return { skip: true };
      return typeof text === 'string' ? { text } : { skip: true };
    } catch { late(); return { skip: true }; } // feil etter budsjettet teller også som delvis
  };
  // Mappe uten lenke på veien.
  const isRealDir = async (root, dir) => { const st = await chain(root, dir); return !!st && st.dir; };
  // Navn i en mappe (høyst `limit`). null når den ikke kan leses eller en lenke ligger på veien.
  const names = async (root, dir, limit) => {
    if (!(await isRealDir(root, dir))) return null;
    if (late()) return null;
    let list;
    try { list = await fsp.readdir(dir); } catch { late(); return null; }
    if (late() || !Array.isArray(list)) return null;
    const strings = list.filter((n) => typeof n === 'string');
    if (strings.length > limit) state.partial = true;
    return strings.slice(0, limit);
  };
  // .exe-navn i en spillmappe: bare vanlige filer, kun navnene.
  const exesIn = async (root, dir) => {
    const list = await names(root, dir, MAX_ENTRIES);
    if (!list) return [];
    const files = [];
    for (const n of list) {
      if (!/\.exe$/i.test(n)) continue;
      const st = await info(W.join(dir, n));
      if (st && !st.link && st.file) files.push(n);
      if (late()) break;
    }
    return exeCandidates(files);
  };
  const push = (source, name, folder, processes) => {
    if (full()) { state.partial = true; return; }
    rows.push({ source, name, folder, processes });
  };

  // Steam
  try {
    for (const base of [env['ProgramFiles(x86)'], env.ProgramFiles]) {
      const rootDir = safeDir(base);
      if (!rootDir) continue;
      const root = W.join(rootDir, 'Steam');
      const lib = await readText(rootDir, W.join(root, 'steamapps', 'libraryfolders.vdf'));
      if (lib.skip) continue;
      sources.push('steam');
      const libs = steamLibraryInfo(parseVdf(lib.text), root);
      if (libs.capped) state.partial = true;
      for (const library of libs.dirs) {
        if (late()) break;
        if (full()) { state.partial = true; break; }
        // Rotmappen er kjent fra miljøet; bibliotek fra en fil starter ved stasjonsroten.
        const libRoot = keyOf(library) === keyOf(root) ? rootDir : driveOf(library);
        const apps = W.join(library, 'steamapps');
        const common = W.join(apps, 'common');
        const list = await names(libRoot, apps, Number.MAX_SAFE_INTEGER);
        if (!list) continue;
        const manifests = list.filter((n) => /^appmanifest_\d{1,10}\.acf$/i.test(n)).sort();
        if (manifests.length > MAX_MANIFESTS) state.partial = true;
        for (const m of manifests.slice(0, MAX_MANIFESTS)) {
          if (late()) break;
          if (full()) { state.partial = true; break; }
          const f = await readText(libRoot, W.join(apps, m));
          if (f.skip) continue;
          const app = steamApp(f.text);
          if (!app) continue;
          const folder = W.join(common, app.installdir);
          const rel = W.relative(common, folder);
          if (!rel || rel.startsWith('..') || W.isAbsolute(rel)) continue;
          if (!(await isRealDir(libRoot, folder))) continue;
          push('steam', app.name, library, await exesIn(libRoot, folder));
        }
      }
      break; // første Steam-mappe som finnes
    }
  } catch { /* kilden hoppes over */ }
  if (!sources.includes('steam') && rows.some((r) => r.source === 'steam')) sources.push('steam');

  // Epic
  try {
    const pd = safeDir(env.ProgramData);
    if (pd && !late()) {
      const dir = W.join(pd, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
      const list = await names(pd, dir, Number.MAX_SAFE_INTEGER);
      if (list) {
        sources.push('epic');
        const items = list.filter((n) => /\.item$/i.test(n)).sort();
        if (items.length > MAX_MANIFESTS) state.partial = true;
        for (const n of items.slice(0, MAX_MANIFESTS)) {
          if (late()) break;
          if (full()) { state.partial = true; break; }
          const f = await readText(pd, W.join(dir, n));
          if (f.skip) continue;
          const app = epicApp(f.text);
          if (!app) continue;
          push('epic', app.name, W.dirname(app.dir), app.exe ? [app.exe] : []);
        }
      }
    }
  } catch { /* kilden hoppes over */ }

  // HoYoPlay
  try {
    const pf = safeDir(env.ProgramFiles);
    if (pf && !late()) {
      const dir = W.join(pf, 'HoYoPlay', 'games');
      const list = await names(pf, dir, MAX_ENTRIES);
      if (list) {
        sources.push('hoyoplay');
        for (const n of list.sort()) {
          if (late()) break;
          if (full()) { state.partial = true; break; }
          const seg = safeSegment(n);
          const name = seg && CG.cleanName(seg);
          if (!name) continue;
          const sub = W.join(dir, seg);
          if (!(await isRealDir(pf, sub))) continue;
          push('hoyoplay', name, dir, await exesIn(pf, sub));
        }
      }
    }
  } catch { /* kilden hoppes over */ }

  const order = (r) => SOURCES.indexOf(r.source);
  rows.sort((a, b) => order(a) - order(b) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  const found = match(rows.map((r, i) => ({ key: `${scanId}:f${i + 1}`, ...r })), games).map(publicRow);
  return { scanId, found, sources, partial: state.partial };
}

// ---- legge til ----

// Legger valgte rader fra siste skanning til som egne spill (#67). picks: [{ key, template, process }].
// Hver rad går gjennom CustomGames.add (som validerer alt på nytt). En dårlig rad stopper ikke de andre.
// Gir { added: [id], skipped: [{ key, error }] }. Navnet kommer alltid fra skanningen, aldri fra vinduet.
function addPicked(data, builtIn, games, last, picks, now) {
  const byKey = new Map((last?.found || []).map((r) => [r.key, r]));
  const list = games.map((g) => g);
  const added = [];
  const addedKeys = [];
  const skipped = [];
  let full = false;
  const prefix = `${last?.scanId}:`;
  for (const p of Array.isArray(picks) ? picks : []) {
    const key = isObj(p) && typeof p.key === 'string' ? p.key : '';
    const row = byKey.get(key);
    // Et valg fra en eldre skanning (annen scanId) avvises, selv om nøkkelen skulle likne.
    if (!row || !key.startsWith(prefix)) { skipped.push({ key, error: key && /^\d+:/.test(key) && last && !key.startsWith(prefix) ? 'stale' : 'unknown' }); continue; }
    if (full) { skipped.push({ key, error: 'limit' }); continue; }
    if (match([row], list)[0].knownId) { skipped.push({ key, error: 'known' }); continue; }
    const typed = typeof p.process === 'string' ? p.process : '';
    const scanned = row.processes.find((x) => x.toLowerCase() === typed.trim().toLowerCase());
    const process = scanned || CG.cleanProcess(typed);
    if (!process) { skipped.push({ key, error: 'process' }); continue; }
    const index = list.filter((g) => g.custom).length;
    const accent = CG.ACCENTS[index % CG.ACCENTS.length].hex;
    const r = CG.add(data, builtIn, list, { name: row.name, process, template: p.template, accent }, now, row.source);
    if (!r.ok) {
      if (r.field === 'limit') full = true;
      skipped.push({ key, error: r.field === 'limit' ? 'limit' : r.error });
      continue;
    }
    added.push(r.id);
    addedKeys.push(key);
    list.push({ id: r.id, name: row.name, processes: [process], custom: true });
  }
  return { added, addedKeys, skipped };
}

module.exports = { SOURCES, MAX_FILE, MAX_LIBRARIES, MAX_MANIFESTS, MAX_ENTRIES, MAX_FOUND, MAX_MS, parseVdf, safeDir, safeSegment, steamLibraries, steamLibraryInfo, steamApp, epicApp, exeCandidates, match, publicRow, scan, addPicked };
