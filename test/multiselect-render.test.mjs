// Render-test for multi-select (#232): delte klasser og tekster fra docs/specs/88.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/SelectBar.jsx';
const none = () => {};
const chars = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `Char ${i}`, rarity: 5, element: 'Hydro', icon: 'x.png' }));

test('0 picked: "0 selected" and every button, Clear included, is disabled', async () => {
  const html = await render(page, { count: 0, onClear: none }, 'SelectBar');
  assert.match(html, /0 selected/);
  const buttons = [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)];
  assert.equal(buttons.length, 5);
  for (const [, attrs, text] of buttons) assert.match(attrs, /disabled/, text);
});

test('mixed picks show the add texts, all owned and wished show the undo texts', async () => {
  const mixed = await render(page, { count: 2 }, 'SelectBar');
  assert.match(mixed, /Add to wishlist/);
  assert.match(mixed, /Mark as owned/);
  assert.match(mixed, /2 selected/);
  const all = await render(page, { count: 2, allOwned: true, allWished: true }, 'SelectBar');
  assert.match(all, /Remove from wishlist/);
  assert.match(all, /Mark as not owned/);
});

test('missing setWish or builds hides those buttons', async () => {
  const html = await render(page, { count: 1, canWish: false, canBuilds: false }, 'SelectBar');
  assert.equal(html.includes('wishlist'), false);
  assert.equal(html.includes('Copy builds'), false);
  assert.match(html, /Mark as owned/);
  const noOwn = await render(page, { count: 1, canOwn: false }, 'SelectBar');
  assert.equal(noOwn.includes('owned'), false);
});

test('41 picked disables Export image with the title text, 40 does not', async () => {
  const over = await render(page, { count: 41 }, 'SelectBar');
  assert.match(over, /<button[^>]*disabled=""[^>]*title="Pick 40 or fewer to export"[^>]*>Export image|<button[^>]*title="Pick 40 or fewer to export"[^>]*disabled=""[^>]*>Export image/);
  const ok = await render(page, { count: 40 }, 'SelectBar');
  assert.equal(ok.includes('Pick 40 or fewer'), false);
  assert.doesNotMatch(ok, /<button[^>]*disabled=""[^>]*>Export image/);
});

test('result line shows as muted text, not a chip', async () => {
  const html = await render(page, { count: 1, result: '1 marked as owned' }, 'SelectBar');
  assert.match(html, /<span class="muted"[^>]*>1 marked as owned<\/span>/);
  assert.equal(classes(html).has('chip'), false);
});

test('the row uses select-bar, btn, small and ghost, and no primary', async () => {
  const c = classes(await render(page, { count: 1 }, 'SelectBar'));
  for (const k of ['select-bar', 'btn', 'small', 'ghost']) assert.ok(c.has(k), k);
  assert.equal(c.has('primary'), false);
});

test('ExportSheet uses widget, w-head, w-note, cards and card with exactly one primary', async () => {
  const html = await render(page, { name: 'Genshin Impact', picked: chars(3), owned: ['c0'], saved: true }, 'ExportSheet');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'cards', 'card', 'btn']) assert.ok(c.has(k), k);
  assert.equal((html.match(/class="[^"]*\bprimary\b/g) || []).length, 1);
  assert.match(html, /Genshin Impact<span class="w-note">3 characters<\/span>/);
  assert.match(html, />Save image</);
  assert.match(html, />Close</);
  assert.match(html, /Image saved/);
  assert.equal((html.match(/class="card /g) || []).length, 3);
  assert.equal((html.match(/ owned"/g) || []).length, 1);
  assert.equal(render(page, { picked: [] }, 'ExportSheet') instanceof Promise, true);
});

test('the characters/select link opens the full grid in select mode, not a search for "select"', async () => {
  const mod = { characters: chars(3), elements: [], label: (n) => n };
  const html = await render('../../src/pages/Characters.jsx', { gameId: 'genshin', mod, owned: [], query: 'select' });
  for (const i of [0, 1, 2]) assert.ok(html.includes(`Char ${i}`), `Char ${i} is shown`);
  assert.match(html, /0 selected/);
  assert.equal(/value="select"/.test(html), false, 'the search box stays empty');
});

test('export sheet shows the feedback text it is given', async () => {
  const msg = 'Could not export: the sheet is outside the window. Enlarge the window and try again.';
  const html = await render(page, { name: 'Genshin', picked: chars(2), saved: msg }, 'ExportSheet');
  assert.ok(html.includes(msg));
  assert.match(html, /role="status"/);
  const none2 = await render(page, { name: 'Genshin', picked: chars(2) }, 'ExportSheet');
  assert.doesNotMatch(none2, /role="status"/);
});

test('M29: the bar shows how many selected cards are hidden by filters', async () => {
  const hidden = await render(page, { count: 2, hidden: 1 }, 'SelectBar');
  assert.match(hidden, /2 selected · 1 hidden by filters/);
  const shown = await render(page, { count: 2, hidden: 0 }, 'SelectBar');
  assert.match(shown, /2 selected</);
  assert.doesNotMatch(shown, /hidden by filters/);
});

test('Clear is enabled as soon as one character is picked', async () => {
  const html = await render(page, { count: 1, onClear: none }, 'SelectBar');
  const clear = [...html.matchAll(/<button([^>]*)>Clear<\/button>/g)][0];
  assert.ok(clear);
  assert.equal(/disabled/.test(clear[1]), false);
});
