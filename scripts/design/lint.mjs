// Designsjekk (docs/DESIGN.md): fanger engangsknapper, grå hex-farger utenfor :root,
// og skriftstørrelser/hjørneradier utenfor skalaen. Kjøres av test/design.test.mjs og `npm run design:check`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUTTON_CLASSES, FONT_SIZES, RADII, BIG_UNKNOWN_TODO } from '../../src/design.js';

// Den åpne <button ...>-taggen fra posisjon i, med klammer telt slik at `=>` i onClick ikke avslutter den.
export function openTag(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0 && src[j - 1] !== '=') return src.slice(i, j + 1);
  }
  return src.slice(i);
}

// className-verdien i en tagg: literal eller uttrykk. Gir alle klassenavn som står som tekst i den.
export function classTokens(tag) {
  const m = /\sclassName=/.exec(tag);
  if (!m) return [];
  let rest = tag.slice(m.index + m[0].length);
  let text;
  if (rest[0] === '"' || rest[0] === "'") text = rest.slice(1, rest.indexOf(rest[0], 1));
  else {
    let depth = 0, end = 0;
    for (; end < rest.length; end++) {
      if (rest[end] === '{') depth++;
      else if (rest[end] === '}' && --depth === 0) break;
    }
    const expr = rest.slice(1, end);
    // Bare tekst inni anførselstegn/backticks teller; variabler og ${…}-kode gjør det ikke.
    // Sammenligninger (x === 'file') er ikke klasser; fjern dem først.
    const parts = strings(expr.replace(/[=!]==?\s*(['"])[^'"]*\1/g, ' '));
    text = parts.join(' ');
  }
  return text.split(/[^A-Za-z0-9_-]+/).filter((t) => /^[a-z][\w-]*$/.test(t));
}

// Teksten i alle strenglitteraler i et JS-uttrykk, også inni ${…} i template-strenger.
export function strings(expr) {
  const out = [];
  let i = 0;
  const code = (stop) => {
    while (i < expr.length) {
      const c = expr[i];
      if (c === stop) { i++; return; }
      if (c === "'" || c === '"') { const j = expr.indexOf(c, i + 1); out.push(expr.slice(i + 1, j === -1 ? undefined : j)); i = j === -1 ? expr.length : j + 1; }
      else if (c === '`') { i++; tpl(); }
      else if (c === '{') { i++; code('}'); }
      else i++;
    }
  };
  const tpl = () => {
    let buf = '';
    while (i < expr.length) {
      const c = expr[i];
      if (c === '`') { i++; break; }
      if (c === '$' && expr[i + 1] === '{') { buf += ' '; i += 2; code('}'); continue; }
      buf += c; i++;
    }
    out.push(buf);
  };
  code();
  return out;
}

const ALLOWED = new Set(Object.values(BUTTON_CLASSES).flatMap((g) => Object.keys(g)));

// Alle <button> i én fil: klasser som ikke står i registeret i src/design.js.
export function auditButtons(src, file = '') {
  const out = [];
  for (let i = src.indexOf('<button'); i !== -1; i = src.indexOf('<button', i + 1)) {
    if (!/[\s>]/.test(src[i + 7] || '')) continue;
    const bad = classTokens(openTag(src, i)).filter((t) => !ALLOWED.has(t));
    if (bad.length) out.push({ file, line: src.slice(0, i).split('\n').length, classes: bad });
  }
  return out;
}

// Elementer med klassen big eller stat-value som har ordet "Unknown" i innholdet (docs/specs/224.md): bruk Dash/StatValue i src/Missing.jsx.
export function auditUnknown(src, file = '') {
  const out = [];
  // Names that hold the word: const UNKNOWN = 'Unknown', const per = (n) => (n === null ? 'Unknown' : ...), const unknown = <span>Unknown</span>.
  const holders = new Set(['unknown', 'UNKNOWN']);
  for (const h of src.matchAll(/(?:const|let|function)\s+(\w+)[^\n]*?(?:['"`]Unknown['"`]|>Unknown<)/g)) holders.add(h[1]);
  const holds = (code) => [...holders].some((n) => new RegExp(`(^|[^\\w.])${n}\\b`).test(code));
  for (const m of src.matchAll(/<([A-Za-z][\w.]*)\s[^<]*?className=/g)) {
    const tag = openTag(src, m.index);
    if (!classTokens(tag).some((t) => t === 'big' || t === 'stat-value')) continue;
    if (tag.endsWith('/>')) continue;
    const name = m[1]; let depth = 1; let end = src.length;
    for (const t of src.slice(m.index + tag.length).matchAll(new RegExp(`<(/?)${name.replace('.', '\\.')}(?=[\\s>/])[^>]*?(/?)>`, 'g'))) {
      if (t[2] === '/') continue;
      depth += t[1] ? -1 : 1;
      if (depth === 0) { end = m.index + tag.length + t.index; break; }
    }
    const body = src.slice(m.index + tag.length, end);
    if (/Unknown/.test(body) || holds(body)) out.push({ file, line: src.slice(0, m.index).split('\n').length });
  }
  return out;
}

const OVERLAY = /^#(000|fff)([0-9a-f])?$|^#(000000|ffffff)([0-9a-f]{2})?$/i;

// CSS: hex-farger kun i :root (svart/hvitt med gjennomsiktighet er lov som skygge/glans),
// skriftstørrelser og radier fra skalaen.
export function auditCss(css) {
  const out = [];
  const lines = css.split('\n');
  let inRoot = false;
  lines.forEach((line, n) => {
    if (/^:root\s*\{/.test(line)) inRoot = true;
    const at = n + 1;
    const code = line.replace(/\/\*.*?\*\//g, '');
    if (!inRoot) {
      for (const h of code.match(/#[0-9a-fA-F]{3,8}\b/g) || []) if (!OVERLAY.test(h)) out.push({ line: at, kind: 'colour', value: h });
    }
    for (const m of code.matchAll(/font-size:\s*([^;}]+)/g)) {
      const v = m[1].trim();
      if (/^[\d.]+px$/.test(v) && !FONT_SIZES.includes(parseFloat(v))) out.push({ line: at, kind: 'font-size', value: v });
    }
    for (const m of code.matchAll(/border-radius:\s*([^;}]+)/g)) {
      for (const v of m[1].trim().split(/\s+/)) {
        if (/^[\d.]+px$/.test(v) && !RADII.includes(parseFloat(v))) out.push({ line: at, kind: 'radius', value: v });
      }
    }
    if (inRoot && /^\}/.test(line)) inRoot = false;
  });
  return out;
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function auditRepo(root) {
  const buttons = walk(join(root, 'src')).filter((f) => f.endsWith('.jsx'))
    .flatMap((f) => auditButtons(readFileSync(f, 'utf8'), relative(root, f).split('\\').join('/')));
  const css = auditCss(readFileSync(join(root, 'src/styles.css'), 'utf8'));
  const all = walk(join(root, 'src')).filter((f) => f.endsWith('.jsx'))
    .flatMap((f) => auditUnknown(readFileSync(f, 'utf8'), relative(root, f).split('\\').join('/')));
  const unknown = all.filter((u) => !BIG_UNKNOWN_TODO.includes(u.file));
  return { buttons, css, unknown, all };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { buttons, css, unknown } = auditRepo(process.cwd());
  for (const u of unknown) console.log(`${u.file}:${u.line}  large "Unknown" in a stat: use StatValue from src/Missing.jsx`);
  for (const b of buttons) console.log(`${b.file}:${b.line}  button class not in src/design.js: ${b.classes.join(', ')}`);
  for (const c of css) console.log(`src/styles.css:${c.line}  ${c.kind} ${c.value} is outside the design scale (docs/DESIGN.md)`);
  if (buttons.length || css.length || unknown.length) process.exit(1);
  console.log('Design check passed.');
}
