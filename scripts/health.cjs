#!/usr/bin/env node
// Kodehelse-rapport (rutine 5 i docs/ROUTINES.md): eksporter ingen bruker, filer ingen importerer
// og filer som har blitt for store. Bare en rapport; den endrer ingenting. Brukes av den ukentlige
// kodehelse-agenten, som sjekker hvert funn med grep før noe fjernes.
//   npm run health            tekstrapport
//   npm run health -- --json  samme som JSON
// Ren logikk (parseImports, parseExports, analyze) testes i test/health.test.cjs.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIRS = ['src', 'electron', 'scripts', 'test'];
const EXT = /\.(c|m)?jsx?$/;
const MAX_LINES = 400;
// Startpunkter: det Electron, Vite og npm-skriptene laster direkte.
const ENTRIES = ['electron/main.cjs', 'electron/preload.cjs', 'src/main.jsx'];
const isTest = (f) => f.startsWith('test/');
const isScript = (f) => f.startsWith('scripts/');

const IDENT = /^[A-Za-z_$][\w$]*$/;
const names = (list) => list.split(',').map((s) => s.trim().split(/\s+as\s+/)).filter((p) => p[0]);

// Alle importer i en fil: { from, names: [...], ns: navn på hele modulen (eller null), all: bool }
function parseImports(text) {
  const out = [];
  let m;
  const esm = /import\s+([^'"]*?)\s+from\s+['"]([^'"]+)['"]/g;
  while ((m = esm.exec(text))) {
    const spec = m[1];
    const imp = { from: m[2], names: [], ns: null, all: false };
    const braces = /\{([^}]*)\}/.exec(spec);
    if (braces) imp.names = names(braces[1]).map((p) => p[0]);
    const star = /\*\s+as\s+([\w$]+)/.exec(spec);
    const def = /^([\w$]+)\s*(,|$)/.exec(spec.trim());
    if (star) imp.ns = star[1];
    else if (def) imp.ns = def[1]; // default-import av en CJS-modul gir hele module.exports
    out.push(imp);
  }
  const reexp = /export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
  while ((m = reexp.exec(text))) out.push({ from: m[2], names: names(m[1]).map((p) => p[0]), ns: null, all: false });
  const bare = /import\s+['"]([^'"]+)['"]/g;
  while ((m = bare.exec(text))) out.push({ from: m[1], names: [], ns: null, all: false });
  const dyn = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = dyn.exec(text))) out.push({ from: m[1], names: [], ns: null, all: true });
  // require(`./${id}.cjs`): alle filer som starter slik, regnes som brukt i sin helhet.
  const tpl = /(?:require|import)\(\s*`([^`$]*)\$\{/g;
  while ((m = tpl.exec(text))) out.push({ from: m[1], names: [], ns: null, all: true, prefix: true });
  const req = /(?:(?:const|let|var)\s+(\{[^}]*\}|[\w$]+)\s*=\s*)?require\(\s*['"]([^'"]+)['"]\s*\)(\.[\w$]+)?/g;
  while ((m = req.exec(text))) {
    const imp = { from: m[2], names: [], ns: null, all: false };
    if (m[3]) imp.names = [m[3].slice(1)];
    else if (m[1]?.startsWith('{')) imp.names = m[1].slice(1, -1).split(',').map((s) => s.split(':')[0].trim()).filter(Boolean);
    else if (m[1]) imp.ns = m[1];
    else imp.all = true; // require('x') uten binding: brukt for sin effekt eller sendt videre
    out.push(imp);
  }
  return out;
}

// Toppnivånøklene i `module.exports = { ... }` (nøstede objekter hoppes over).
function topKeys(text) {
  const start = /module\.exports\s*=\s*\{/.exec(text);
  if (!start) return [];
  const keys = [];
  let depth = 1, cur = '';
  for (let i = start.index + start[0].length; i < text.length && depth > 0; i++) {
    const c = text[i];
    if ('{[('.includes(c)) depth++;
    else if ('}])'.includes(c)) depth--;
    if (depth === 1 && c === ',') { keys.push(cur); cur = ''; } else if (depth >= 1) cur += depth === 1 ? c : ' ';
  }
  keys.push(cur);
  return keys.map((p) => p.split(':')[0].trim()).filter((k) => IDENT.test(k));
}

// Navngitte eksporter i en fil (default/hele-modul-eksporter regnes ikke).
function parseExports(text) {
  const out = new Set();
  let m;
  const decl = /export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g;
  while ((m = decl.exec(text))) out.add(m[1]);
  const list = /export\s*\{([^}]*)\}(?!\s*from)/g;
  while ((m = list.exec(text))) for (const p of names(m[1])) out.add(p[1] || p[0]);
  const reexp = /export\s*\{([^}]*)\}\s*from/g;
  while ((m = reexp.exec(text))) for (const p of names(m[1])) out.add(p[1] || p[0]);
  for (const k of topKeys(text)) out.add(k);
  const prop = /(?:module\.)?exports\.([\w$]+)\s*=/g;
  while ((m = prop.exec(text))) out.add(m[1]);
  return [...out].filter((n) => n !== 'default');
}

// Finner filen en relativ import peker på blant de kjente filene.
function resolve(from, spec, known) {
  if (!spec.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  for (const c of [base, `${base}.js`, `${base}.jsx`, `${base}.cjs`, `${base}.mjs`, `${base}/index.js`, `${base}/index.cjs`]) {
    if (known.has(c)) return c;
  }
  return null;
}

// files: { 'src/a.js': tekst }. Gir { unusedExports, testOnlyExports, unimported, large }.
function analyze(files, { entries = ENTRIES, maxLines = MAX_LINES } = {}) {
  const known = new Set(Object.keys(files));
  const used = new Map(); // fil -> { prod: Set, test: Set, all: bool }
  const mark = (file, name, test) => {
    const u = used.get(file) || used.set(file, { prod: new Set(), test: new Set(), all: false, allTest: false }).get(file);
    if (name === '*') { if (test) u.allTest = true; else u.all = true; }
    else (test ? u.test : u.prod).add(name);
  };
  const edges = new Map();
  for (const [file, text] of Object.entries(files)) {
    const test = isTest(file);
    edges.set(file, []);
    for (const imp of parseImports(text)) {
      if (imp.prefix) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), imp.from));
        for (const k of known) if (k.startsWith(base) && k !== file) { edges.get(file).push(k); mark(k, '*', test); }
        continue;
      }
      const to = resolve(file, imp.from, known);
      if (!to) continue;
      edges.get(file).push(to);
      if (imp.all) mark(to, '*', test);
      for (const n of imp.names) mark(to, n, test);
      if (imp.ns) {
        // ns.X teller som bruk av X; ns brukt på annen måte (sendt videre, spredt) teller som alt.
        const esc = imp.ns.replace(/\$/g, '\\$');
        let m;
        const member = new RegExp(`\\b${esc}(?:\\?)?\\.([\\w$]+)`, 'g');
        while ((m = member.exec(text))) mark(to, m[1], test);
        const other = new RegExp(`\\b${esc}\\b(?!\\s*(?:\\?)?\\.)`, 'g');
        const hits = (text.match(other) || []).length;
        // Én treff er selve bindingen (import X / const X = require).
        if (hits > 1) mark(to, '*', test);
      }
    }
  }
  const unusedExports = [];
  const testOnlyExports = [];
  for (const [file, text] of Object.entries(files)) {
    if (isTest(file) || isScript(file) || entries.includes(file)) continue;
    const u = used.get(file) || { prod: new Set(), test: new Set(), all: false, allTest: false };
    if (u.all) continue;
    for (const name of parseExports(text)) {
      if (u.prod.has(name)) continue;
      // Brukt i samme fil (utenom selve eksporten) er ikke død kode, bare en unødvendig eksport.
      const own = (text.match(new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`, 'g')) || []).length;
      // Én forekomst er selve eksporten; én til betyr at filen bruker navnet selv.
      const entry = { file, name, usedInFile: own > 1 };
      if (u.test.has(name) || u.allTest) { if (!entry.usedInFile) testOnlyExports.push(entry); }
      else unusedExports.push(entry);
    }
  }
  // Filer som ikke nås fra startpunktene eller npm-skriptene (testene teller ikke).
  const seen = new Set();
  const stack = [...entries.filter((e) => known.has(e)), ...[...known].filter(isScript)];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const to of edges.get(f) || []) stack.push(to);
  }
  const unimported = [...known].filter((f) => !seen.has(f) && !isTest(f) && !isScript(f)).sort();
  const large = Object.entries(files)
    .map(([file, text]) => ({ file, lines: text.split('\n').length }))
    .filter((x) => x.lines > maxLines && !isTest(x.file))
    .sort((a, b) => b.lines - a.lines);
  return { unusedExports, testOnlyExports, unimported, large };
}

function readTree(root = ROOT) {
  const files = {};
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const p = path.posix.join(rel, e.name);
      if (e.isDirectory()) { if (e.name !== 'fixtures' && e.name !== 'node_modules') walk(p); }
      else if (EXT.test(e.name)) files[p] = fs.readFileSync(path.join(root, p), 'utf8');
    }
  };
  for (const d of DIRS) if (fs.existsSync(path.join(root, d))) walk(d);
  return files;
}

function format(r) {
  const lines = [];
  const sec = (title, list, fn) => { lines.push(`${title} (${list.length})`); for (const x of list) lines.push(`  ${fn(x)}`); lines.push(''); };
  sec('Unused exports (no other file uses them)', r.unusedExports, (x) => `${x.file}: ${x.name}${x.usedInFile ? '  (used inside the file: drop the export only)' : ''}`);
  sec('Code only tests use (not used by the app itself)', r.testOnlyExports, (x) => `${x.file}: ${x.name}`);
  sec('Files nothing imports', r.unimported, (x) => x);
  sec(`Files over ${MAX_LINES} lines`, r.large, (x) => `${x.file}: ${x.lines}`);
  return lines.join('\n');
}

if (require.main === module) {
  const r = analyze(readTree());
  console.log(process.argv.includes('--json') ? JSON.stringify(r, null, 1) : format(r));
}

module.exports = { MAX_LINES, ENTRIES, topKeys, parseImports, parseExports, resolve, analyze, readTree, format };
