import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render } from './helpers/render.mjs';
import { countOf } from '../src/labels.js';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('Today shelf is a single scrollable row with fading edges', () => {
  assert.match(rule('.today-shelf'), /flex-wrap:\s*nowrap/);
  assert.match(rule('.today-shelf'), /overflow-x:\s*auto/);
  assert.match(css, /\.today-shelf[^{}]*\{[^}]*mask-image:/);
});
const rule = (sel) => css.match(new RegExp(`${sel.replace(/[.>+*:()]/g, '\\$&')}\\s*\\{([^}]+)\\}`))?.[1] || '';

test('Today shelf: long names stay readable when the time needs its own line (#545)', async () => {
  const names = ['Petit Planet', 'Hearthgrove Valley'];
  const cards = names.map((name, i) => ({ game: { id: 'game-' + i, name }, ms: 111 * 3600000 + 44 * 60000 }));
  const html = await render('../../src/pages/Home.jsx', { cards }, 'TodayShelf');
  for (const name of names) {
    assert.ok(html.includes(`<span class="label">${name}</span>`));
    assert.ok(html.includes(`aria-label="${name}, 111h 44m played"`));
  }
  const label = rule('.today-shelf .label');
  assert.doesNotMatch(label, /ellipsis|overflow:\s*(hidden|clip)/);
  assert.match(label, /white-space:\s*normal/);
  assert.match(label, /overflow-wrap:\s*anywhere/);
  assert.match(rule('.today-shelf .game-meta'), /flex-wrap:\s*wrap/);
  assert.match(rule('.today-shelf .game-row:focus-visible'), /outline:/);
});

test('countOf: singular for one, plural otherwise', () => {
  assert.equal(countOf(1, 'session'), '1 session');
  assert.equal(countOf(0, 'session'), '0 sessions');
  assert.equal(countOf(77, 'session'), '77 sessions');
  assert.equal(countOf(2, 'entry', 'entries'), '2 entries');
});

test('Overview says "1 session" for a single session', async () => {
  const start = Date.now() - 24 * 3600000;
  const html = await render('../../src/pages/Stats.jsx', { game: { id: 'test' }, list: [{ game: 'test', start, end: start + 240000 }] });
  assert.match(html, /1 session · since/);
  assert.match(html, /class="chip">1 session</);
  assert.doesNotMatch(html, /1 sessions/);
});

test('Best fits rows have their own four columns, not the six plan columns', () => {
  const jsx = readFileSync(new URL('../src/pages/GearArtifacts.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /className="plan-row fit-row"/);
  const cols = rule('.plan-row.fit-row').match(/grid-template-columns:\s*([^;]+)/)?.[1] || '';
  assert.match(cols, /^40px minmax\(0, 1fr\)/);
  assert.equal(cols.split(/\s+(?![^(]*\))/).length, 4);
});

test('Daily check-in buttons move under the text instead of breaking in two', () => {
  const jsx = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /className="widget checkin-widget"/);
  assert.match(rule('.checkin-widget .set-row'), /flex-wrap:\s*wrap/);
  assert.match(rule('.checkin-widget .set-buttons'), /white-space:\s*nowrap/);
});

test('Profile facts drop to one column in a narrow panel', () => {
  const grid = rule('.kv-grid');
  assert.match(grid, /repeat\(auto-fit, minmax\(210px, 1fr\)\)/);
  assert.match(rule('.kv-grid .kv2 > span:last-child'), /overflow-wrap:\s*anywhere/);
});

test('long chips in a stat cell wrap inside the cell instead of sticking out', () => {
  const chip = rule('.stat .chip');
  assert.match(chip, /white-space:\s*normal/);
  assert.match(chip, /max-width:\s*100%/);
});

test('Settings uses the shared side menu and page width (idea 171)', () => {
  assert.doesNotMatch(css, /\.set-(menu|layout|count)\b/);
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/\.settings(?![\w-])/.test(selector)) assert.doesNotMatch(body, /max-width/, selector.trim());
  }
});

test('compact density adds no extra space above the Settings menu', () => {
  assert.ok(css.indexOf('.app.compact .settings { gap: 0; }') > css.indexOf('.app.compact .page { gap: 10px; }'));
});

// Small section labels (Daily, Next 24 hours, Later) must be readable on a panel: axe found
// them at the dimmest grey after Coming up was merged into one list.
test('section labels inside a panel meet 4.5:1 contrast on every surface', () => {
  const token = (name) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))[1];
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const used = rule('.check-sub').match(/(?:^|;)\s*color:\s*var\(--([a-z-]+)\)/)?.[1];
  assert.ok(used, '.check-sub sets its colour from a token');
  for (const surface of ['bg', 'surface', 'raised']) {
    assert.ok(contrast(token(used), token(surface)) >= 4.5, `--${used} on --${surface} is ${contrast(token(used), token(surface)).toFixed(2)}:1`);
  }
  assert.ok(contrast(token('dim'), token('surface')) < 4.5, 'the dimmest grey stays too weak for text, so the check is real');
});

// Beside the Settings side menu, two Privacy columns leave a 90 px text column in a 1000 px window.
test('Privacy stacks to one column at 1000 px, where the side menu leaves too little room for two', () => {
  const max = Number(css.match(/@media \(max-width: (\d+)px\) \{ \.priv-grid \{ grid-template-columns: 1fr; \} \}/)?.[1]);
  assert.ok(max >= 1000, `one column from ${max}px`);
});
