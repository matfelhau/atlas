// Render-test for Next cycle readiness (#132): bare delte klasser, spec-tekstene og ingen "+", "▲" eller tankestrek i setninger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Readiness.jsx';
const chars = Object.fromEntries(['a', 'b', 'c', 'd', 'x', 'y'].map((id, i) => [id, { id, name: `Char ${id}`, element: 'Pyro', rarity: i % 2 ? 4 : 5, icon: `${id}.png` }]));
const AT = new Date(2026, 11, 16, 4, 0).getTime();
const mkHalf = (extra) => ({
  slot: 'abyssA', title: 'First half', enemies: [{ name: 'Azhdaha', boss: true }, { name: 'Ruin Guard', boss: false }], elements: ['Pyro'],
  team: ['a', 'b', 'c', 'd'], status: 'close', reason: 'Char b ER 98.5% of 120%', suggestion: ['x', 'y', 'a', 'b'], same: false, fits: ['x'], ...extra,
});
const modes = [
  { mode: 'Spiral Abyss', picked: { when: 'next', at: AT }, halves: [mkHalf(), mkHalf({ slot: 'abyssB', title: 'Second half', status: 'notReady', reason: 'No full team saved', team: ['a', null, null, null], elements: [], same: true, fits: [] })] },
  { mode: 'Imaginarium Theater', picked: null, halves: [] },
];
const base = { game: { id: 'genshin' }, modes, chars, shares: { a: 1, b: 0.5 }, include: false, setInclude() {}, onWish() {}, hasSavings: true, wish: [], pulls: {} };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('cards are widgets with the reset in the w-note, shared chips, buttons and the Toggle', async () => {
  const html = await render(page, base, 'ReadinessView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kv-row', 'chip', 'toggle', 'btn', 'meter', 'team-slots', 'team-slot']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal([...c].some((k) => k.startsWith('eg-') || k === 'primary'), false);
  assert.match(html, /Next cycle readiness/);
  assert.match(html, /The next lineup against your saved teams, so you know what to prepare before reset\./);
  assert.match(html, /Spiral Abyss · First half<span class="w-note">Resets Wed 16 Dec 04:00<\/span>/);
  assert.match(html, /<span class="chip strong">Boss<\/span>/);
  assert.match(html, /<span class="chip strong">Close<\/span>/);
  assert.match(html, /<span class="chip down">Not ready<\/span>/);
  assert.match(html, /Source names Pyro/);
  assert.match(html, /No element advice for this half/);
  assert.match(html, /Ranked by element and build targets only/);
  assert.match(html, /Your saved team is the best fit/);
  assert.match(html, /Char b ER 98\.5% of 120%/);
  assert.match(html, /<a class="btn ghost small" href="#\/game\/genshin\/pulls\/savings">Open savings<\/a>/);
});

test('bosses come first, and Open teams shows only when no full team is saved', async () => {
  const html = await render(page, base, 'ReadinessView');
  assert.ok(html.indexOf('Azhdaha') < html.indexOf('Ruin Guard'), 'boss first');
  assert.equal((html.match(/Open teams/g) || []).length, 1);
  assert.match(html, /<a class="btn" href="#\/game\/genshin\/teams">Open teams<\/a>/);
});

test('unowned characters appear only with the toggle on, with Not owned and Add to wishlist', async () => {
  const off = await render(page, base, 'ReadinessView');
  assert.equal(off.includes('Char x <span class="chip">Not owned'), false);
  assert.equal(off.includes('Add to wishlist'), false);
  const on = await render(page, { ...base, include: true }, 'ReadinessView');
  assert.match(on, /Char x <span class="chip">Not owned<\/span>/);
  assert.match(on, /<button class="btn small">Add to wishlist<\/button>/);
  assert.match(on, /No element advice, so nothing to suggest/);
  assert.match(on, /role="switch" aria-checked="true"/);
});

test('a wishlisted row shows On wishlist and the pull line, short pulls in chip strong, never red', async () => {
  const props = { ...base, include: true, wish: ['x'] };
  const fine = await render(page, { ...props, pulls: { x: { id: 'x', best: 74, worst: 180, short: 0 } } }, 'ReadinessView');
  assert.match(fine, /<span class="chip">On wishlist<\/span>/);
  assert.match(fine, /Best 74, worst 180 pulls/);
  assert.equal(fine.includes('pulls short'), false);
  assert.equal(fine.includes('Add to wishlist'), false);
  const short = await render(page, { ...props, pulls: { x: { id: 'x', best: 74, worst: 180, short: 12 } } }, 'ReadinessView');
  assert.match(short, /<span class="chip strong">12 pulls short<\/span>/);
  const nosav = await render(page, { ...props, hasSavings: false, pulls: {} }, 'ReadinessView');
  assert.match(nosav, /On wishlist/);
  assert.equal(nosav.includes('Best '), false);
  assert.equal(nosav.includes('Open savings'), false);
});

test('without a known lineup the section shows one empty state and no button', async () => {
  const html = await render(page, { ...base, modes: [{ mode: 'Spiral Abyss', picked: null, halves: [] }, { mode: 'Imaginarium Theater', picked: null, halves: [] }] }, 'ReadinessView');
  assert.equal((html.match(/class="empty"/g) || []).length, 1);
  assert.match(html, /<span>Next lineup not known yet<\/span><span class="muted">Atlas adds it in the weekly data update\. Nothing is guessed\.<\/span>/);
  assert.equal(html.includes('Open teams'), false);
});

test('a running cycle says Current cycle', async () => {
  const cur = [{ mode: 'Spiral Abyss', picked: { when: 'current', at: AT }, halves: [mkHalf()] }];
  const html = await render(page, { ...base, modes: cur }, 'ReadinessView');
  assert.match(html, /<span class="w-note">Current cycle<\/span>/);
  assert.equal(html.includes('Resets Wed'), false);
});

test('page text has no plus sign, up-triangle or dash inside a sentence', async () => {
  const html = text(await render(page, { ...base, include: true }, 'ReadinessView'));
  assert.equal(/[+▲]|\s[–—-]\s/.test(html), false, html);
});

test('Home line: a row in a widget with the Next cycle head, linking to Endgame', async () => {
  const g = { id: 'genshin' };
  const rows = [{ game: g, mode: 'Spiral Abyss', at: AT, status: 'ready' }, { game: g, mode: 'Imaginarium Theater', at: AT, status: null }, { game: g, mode: 'Spiral Abyss', at: AT, status: 'unknown' }];
  const html = await render('../../src/pages/NextCycle.jsx', { rows }, 'NextCycleView');
  assert.match(html, /<div class="w-head">Next cycle<\/div>/);
  assert.match(html, /href="#\/game\/genshin\/endgame"/);
  assert.match(html, /Resets Wed 04:00/);
  assert.match(html, /<span class="chip up">Ready<\/span>/);
  assert.match(html, /<span class="chip">Lineup not known<\/span>/);
  assert.match(html, /<span class="chip">Not scanned<\/span>/);
  assert.equal(await render('../../src/pages/NextCycle.jsx', { rows: [] }, 'NextCycleView'), '');
});
