import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenOverrides, applyTokens, chartKey, swatchStyle, contrastRatio, contrastRows, grade, PALETTES, PATTERNS, HIGH_CONTRAST } from '../src/a11y.js';

const games = [
  { id: 'genshin', name: 'Genshin Impact', accent: '#aaaaaa' },
  { id: 'hsr', name: 'Honkai: Star Rail', accent: '#bbbbbb' },
  { id: 'zzz', name: 'Zenless Zone Zero', accent: '#cccccc' },
];

test('token overrides: default is scale 1 and no colours', () => {
  assert.deepEqual(tokenOverrides({}), { '--ui-scale': '1' });
  assert.deepEqual(tokenOverrides(), { '--ui-scale': '1' });
});

test('token overrides: text sizes and unknown values', () => {
  assert.equal(tokenOverrides({ textSize: 'small' })['--ui-scale'], '0.92');
  assert.equal(tokenOverrides({ textSize: 'large' })['--ui-scale'], '1.1');
  assert.equal(tokenOverrides({ textSize: 'larger' })['--ui-scale'], '1.2');
  assert.equal(tokenOverrides({ textSize: 'huge' })['--ui-scale'], '1');
});

test('high contrast adds brighter tokens only when true', () => {
  const on = tokenOverrides({ highContrast: true });
  for (const k of Object.keys(HIGH_CONTRAST)) assert.equal(on[k], HIGH_CONTRAST[k]);
  assert.equal('--text' in tokenOverrides({ highContrast: 'yes' }), false);
  assert.equal('--text' in tokenOverrides({ highContrast: false }), false);
});

test('applyTokens sets and removes variables', () => {
  const store = {};
  const el = { style: { setProperty: (k, v) => { store[k] = v; }, removeProperty: (k) => { delete store[k]; } } };
  applyTokens(el, { textSize: 'large', highContrast: true });
  assert.equal(store['--ui-scale'], '1.1');
  assert.equal(store['--text'], '#ffffff');
  applyTokens(el, { textSize: 'default', highContrast: false });
  assert.equal(store['--ui-scale'], '1');
  assert.equal('--text' in store, false);
});

test('chart key off keeps the game accent, no letters or patterns', () => {
  const k = chartKey(games, 'off');
  assert.deepEqual(k.genshin, { color: '#aaaaaa', pattern: 'solid', letter: null });
  assert.deepEqual(chartKey(games, 'bogus').hsr.letter, null);
});

test('colour-blind key gives distinct colour, pattern and letter per game', () => {
  for (const mode of ['deuteranopia', 'tritanopia']) {
    const k = chartKey(games, mode);
    const vals = games.map((g) => k[g.id]);
    assert.equal(new Set(vals.map((v) => v.color)).size, 3);
    assert.equal(new Set(vals.map((v) => v.pattern)).size, 3);
    assert.equal(new Set(vals.map((v) => v.letter)).size, 3);
    assert.equal(vals[0].color, PALETTES[mode][0]);
  }
});

test('letters are unique even when names start alike', () => {
  const same = [{ id: 'a', name: 'Star' }, { id: 'b', name: 'Star' }, { id: 'c', name: 'Star' }, { id: 'd', name: 'Star' }];
  const letters = Object.values(chartKey(same, 'deuteranopia')).map((v) => v.letter);
  assert.equal(new Set(letters).size, 4);
  assert.deepEqual(letters.slice(0, 3), ['S', 'T', 'A']);
});

test('letters fall back for nameless games and wrap for many games', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `g${i}`, name: '' }));
  const k = chartKey(many, 'deuteranopia');
  assert.equal(new Set(Object.values(k).map((v) => v.letter)).size, 8);
  assert.equal(k.g6.color, PALETTES.deuteranopia[0]);
  assert.equal(k.g6.pattern, PATTERNS[0]);
  assert.deepEqual(chartKey([], 'deuteranopia'), {});
});

test('swatchStyle: solid is colour only, patterns add an image', () => {
  assert.deepEqual(swatchStyle('#fff', 'solid'), { background: '#fff' });
  assert.match(swatchStyle('#fff', 'stripes').backgroundImage, /repeating-linear-gradient/);
  assert.equal(swatchStyle('#fff', 'dots').backgroundSize, '6px 6px');
  assert.deepEqual(swatchStyle('#fff', 'nope'), { background: '#fff' });
});

test('contrast ratio: black on white is 21, same colour is 1, bad input is null', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
  assert.equal(contrastRatio('red', '#fff'), null);
  assert.equal(grade(null), '');
  assert.deepEqual([grade(8), grade(5), grade(3.5), grade(2)], ['AAA', 'AA', 'AA large', 'Fail']);
});

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*(#[\da-f]{6});/gi)].map(([, name, value]) => [name, value]));

test('unowned character names meet AA contrast on the card surface', () => {
  const fg = css.match(/\.card:not\(\.owned\) \.card-name\s*\{[^}]*color:\s*var\((--[\w-]+)\)/)?.[1];
  const bg = css.match(/\.card\s*\{[^}]*background:\s*var\((--[\w-]+)\)/)?.[1];
  for (const theme of [tokens, { ...tokens, ...HIGH_CONTRAST }]) {
    const ratio = contrastRatio(theme[fg], theme[bg]);
    assert.ok(ratio >= 4.5, 'card name contrast was ' + ratio);
  }
});

test('keyboard focus is visible on the title bar input itself', () => {
  const focus = css.match(/\.search-box input:focus-visible\s*\{([^}]+)\}/)?.[1] || '';
  assert.match(focus, /outline:\s*2px solid var\(--select\)/);
  assert.ok(contrastRatio(tokens['--select'], tokens['--surface']) >= 3);
});

test('high contrast improves every contrast row', () => {
  const base = contrastRows({});
  const hc = contrastRows({ highContrast: true });
  assert.equal(base.length, 3);
  hc.forEach((r, i) => assert.ok(r.ratio > base[i].ratio, r.label));
  assert.ok(hc.every((r) => r.grade === 'AAA' || r.grade === 'AA'));
});
