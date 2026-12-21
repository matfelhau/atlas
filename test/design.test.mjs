// Designsystemet (docs/DESIGN.md): knapper fra registeret, farger som tokens, skala for skrift og radier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { auditButtons, auditCss, auditRepo, classTokens, openTag } from '../scripts/design/lint.mjs';
import { BUTTON_CLASSES, FONT_SIZES, RADII } from '../src/design.js';

const root = fileURLToPath(new URL('..', import.meta.url));

test('the whole app follows the design system', () => {
  const { buttons, css } = auditRepo(root);
  assert.deepEqual(buttons, [], 'one-off button classes: use .btn/.icon-btn/.chip/.toggle/.text-btn or register the class in src/design.js');
  assert.deepEqual(css, [], 'colours must be tokens in :root, sizes and radii from the scale in src/design.js');
});

test('openTag skips arrow functions inside braces', () => {
  const src = '<button className="btn" onClick={() => go(a > b)}>Go</button>';
  assert.equal(openTag(src, 0), '<button className="btn" onClick={() => go(a > b)}>');
});

test('classTokens reads literals, expressions and templates', () => {
  assert.deepEqual(classTokens('<button className="btn primary">'), ['btn', 'primary']);
  assert.deepEqual(classTokens("<button className={on ? 'on' : ''}>"), ['on']);
  assert.deepEqual(classTokens('<button className={`chip${x ? \' strong\' : \'\'}`}>').sort(), ['chip', 'strong']);
  assert.deepEqual(classTokens("<button className={use === 'file' ? 'on' : ''}>"), ['on'], 'comparisons are not classes');
  assert.deepEqual(classTokens('<button onClick={f}>'), []);
});

test('auditButtons flags one-off button classes with file and line', () => {
  const src = 'a\n<button className="btn">ok</button>\n<button className="fancy-x">×</button>';
  assert.deepEqual(auditButtons(src, 'X.jsx'), [{ file: 'X.jsx', line: 3, classes: ['fancy-x'] }]);
  assert.deepEqual(auditButtons('<buttons className="x">'), [], 'only real <button> tags');
});

test('auditCss allows hex only in :root, plus black/white overlays', () => {
  const css = ':root {\n  --bg: #0e1013;\n}\n.a { color: #123456; box-shadow: 0 0 4px #0008; background: #ffffff14; }';
  assert.deepEqual(auditCss(css), [{ line: 4, kind: 'colour', value: '#123456' }]);
});

test('auditCss checks font sizes and every radius corner', () => {
  const css = '.a { font-size: 12.5px; }\n.b { font-size: 1.2em; border-radius: 6px 6px 7px 6px; }\n.c { border-radius: 50%; }';
  assert.deepEqual(auditCss(css), [
    { line: 1, kind: 'font-size', value: '12.5px' },
    { line: 2, kind: 'radius', value: '7px' },
  ]);
});

test('the scales stay sorted and include the documented sizes', () => {
  assert.deepEqual([...FONT_SIZES].sort((a, b) => a - b), FONT_SIZES);
  for (const n of [11, 13, 14, 22, 26]) assert.ok(FONT_SIZES.includes(n));
  for (const n of [5, 6, 8, 10]) assert.equal(RADII.includes(n), n !== 5, `radius ${n}`);
});

test('every registered button class has a reason and the base set is the documented one', () => {
  for (const group of Object.values(BUTTON_CLASSES)) for (const [k, why] of Object.entries(group)) assert.ok(why.length > 3, k);
  assert.deepEqual(Object.keys(BUTTON_CLASSES.base), ['btn', 'icon-btn', 'chip', 'toggle', 'text-btn']);
});

test('styles.css defines every token it uses', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  // Satt fra JS per side/spill/karakter.
  for (const k of ['--accent', '--el', '--ui-scale', '--pad', '--c', '--tone', '--weeks']) defined.add(k);
  const missing = [...used].filter((k) => !defined.has(k));
  assert.deepEqual(missing, []);
});

test('shared rows are defined once and never rebuilt per page', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const cls of ['kv-row', 'set-row', 'row-btn']) {
    const rebuilt = css.split('\n').filter((l) => new RegExp(`\\S\\s+\\.${cls}\\s*\\{[^}]*display:`).test(l));
    assert.deepEqual(rebuilt, [], `.${cls} is shared: scope may only adjust padding or wrapping`);
    assert.equal(css.split('\n').filter((l) => l.startsWith(`.${cls} {`)).length, 1, `.${cls} base rule`);
  }
});

test('the picked chip has one look: .chip.on is defined once, not per page', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rules = css.split('\n').filter((l) => /(^|[\s,])[^{]*\.chip\.on\s*[{,]/.test(l) && !/status-chip|demo-chip/.test(l));
  assert.deepEqual(rules.filter((l) => !l.startsWith('.chip.on {')), [], 'style the picked chip only in the shared rule');
  assert.equal(rules.filter((l) => l.startsWith('.chip.on {')).length, 1);
});

test('a clickable picture is a shared shaped control', () => {
  assert.match(BUTTON_CLASSES.shaped['tile-btn'], /picture/);
});

// Kolonner som bare har ett spor må kunne krympe (minmax(0, 1fr)); ellers gjør et bredt panel kolonnen bredere
// enn plassen sin, og det havner oppå nabopanelet (Sessions og Overview, 2026-12-19).
test('stats columns and stat bars can shrink, so panels never overlap', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.side, \.feed \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.versions \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.statbar \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.when \.statbar \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
});

// "When you play": overskriften er én linje; notatet står under rutenettet og brekker heller enn å kuttes (Mathias 2026-12-20).
test('When you play keeps its heading on one line and wraps the note under the grid', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.when \.heat-note \{[^}]*white-space: normal/);
  assert.match(css, /\.area-empty \{/);
});

// Pages without data (docs/specs/224.md): no new large "Unknown" in a stat.
test('auditUnknown flags a big or stat-value element with the word Unknown, also nested', async () => {
  const { auditUnknown } = await import('../scripts/design/lint.mjs');
  const src = 'a\n<div className="big muted">Unknown</div>\n<div className="big">{x ? <span className="muted">Unknown</span> : 1}</div>\n<b className="stat-value">{v ?? \'Unknown\'}</b>\n<div className="big">12</div>\n<span className="chip">Unknown owner</span>\n<div className={v ? \'big\' : \'big muted\'}><Dash /></div>';
  assert.deepEqual(auditUnknown(src, 'X.jsx'), [{ file: 'X.jsx', line: 2 }, { file: 'X.jsx', line: 3 }, { file: 'X.jsx', line: 4 }]);
  assert.deepEqual(auditUnknown('<div className="big"><div className="x">1</div></div>\n<p>Unknown</p>'), []);
});

test('auditUnknown also flags a dynamic Unknown: a constant, an UNKNOWN name or a helper that returns it', async () => {
  const { auditUnknown } = await import('../scripts/design/lint.mjs');
  const consts = "const unknown = 'Unknown';\nconst U = 'Unknown';\nconst per = (n) => (n === null ? 'Unknown' : n.toFixed(2));\n<div className=\"big\">{value ?? unknown}</div>\n<div className=\"big\">{a ? hours(a) : UNKNOWN}</div>\n<div className=\"big\">{x ?? U}</div>\n<div className=\"big\">{per(total)}</div>\n<div className=\"big\">{n}</div>\n<div className=\"big\">{unknownCount}</div>";
  assert.deepEqual(auditUnknown(consts, 'X.jsx').map((u) => u.line), [4, 5, 6, 7]);
});

test('no file outside BIG_UNKNOWN_TODO has a large Unknown, and every file in it still does', async () => {
  const { BIG_UNKNOWN_TODO } = await import('../src/design.js');
  const { unknown, all } = auditRepo(root);
  assert.deepEqual(unknown, [], 'use Dash and StatValue from src/Missing.jsx instead of a large Unknown');
  const files = new Set(all.map((u) => u.file));
  for (const f of BIG_UNKNOWN_TODO) assert.ok(files.has(f), `${f} no longer has a large Unknown: remove it from BIG_UNKNOWN_TODO`);
});

test('every select uses the shared look: select.btn, or select.search inside a form', async () => {
  const { readdirSync } = await import('node:fs');
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(`${dir}/${e.name}`) : e.name.endsWith('.jsx') ? [`${dir}/${e.name}`] : []);
  const odd = [];
  for (const file of files(root + 'src')) {
    const src = readFileSync(file, 'utf8');
    for (let i = src.indexOf('<select'); i !== -1; i = src.indexOf('<select', i + 1)) {
      const classes = classTokens(openTag(src, i));
      if (!classes.includes('btn') && !classes.includes('search')) odd.push(`${file.slice(root.length)}:${src.slice(0, i).split('\n').length}`);
    }
  }
  assert.deepEqual(odd, [], 'a select is select.btn, or select.search next to form fields (docs/DESIGN.md §4.2 rule 12)');
  const css = readFileSync(root + 'src/styles.css', 'utf8');
  const own = css.split('\n').filter((l) => /(^|[\s,>])select(?![.\w-])[^{]*\{/.test(l.split('{')[0] + '{') && !l.startsWith('select') && /background|border|color|font/.test(l));
  assert.deepEqual(own, [], 'a page may place a select but never gives it its own look');
});
