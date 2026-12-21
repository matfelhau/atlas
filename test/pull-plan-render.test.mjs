// Render test for the Banner plan view (#186): shared classes and the UI text of the spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const hsr = games.find((g) => g.id === 'hsr');
const zzz = games.find((g) => g.id === 'zzz');
const zzzPair = { ...zzz, features: [...zzz.features, 'pair'], pulls: { ...zzz.pulls, pair: { first: 'character', second: 'weapon' } } };
const page = '../../src/pages/PullPlan.jsx';
const full = { wallet: { currency: 24000, items: 0 }, pity: { character: 41, weapon: 23 }, guaranteed: { character: false, weapon: true }, log: [] };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('filled view: shared classes, the two banner widgets, the spec numbers and statuses', async () => {
  const html = await render(page, { game: hsr, value: full });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row', 'meter', 'roster', 'roster-wrap', 'pulls-cols', 'num', 'chip', 'up']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(html.includes('chip down'), false);
  assert.equal(html.includes('btn primary'), false);
  const t = text(html);
  assert.match(t, /Character banner/);
  assert.match(t, /Light cone banner/);
  assert.match(html, /41<span class="muted"> \/ 90<\/span>/);
  assert.match(t, /Soft pity at 74/);
  assert.match(html, /<div class="big">139<\/div><div class="label">Worst case, Character<\/div>/);
  assert.match(html, /<div class="big">196<\/div><div class="label">Worst case, both<\/div>/);
  assert.match(html, /<div class="big">150<\/div><div class="label">Pulls to spend<\/div>/);
  assert.match(html, /Character banner alone<\/span><span class="chip up">Covered<\/span>/);
  assert.match(t, /Left for the light cone 11 pulls/);
  assert.match(t, /Both banners 46 short/);
  assert.match(t, /Two banners, one budget\. Worst cases come from your pity\. Chances are estimates\./);
  assert.match(html, /Not guaranteed/);
  assert.match(html, /Guaranteed/);
});

test('chances widget: estimate note, featured sentence, the three rows, no chip, shared Both column', async () => {
  const html = await render(page, { game: hsr, value: full, wish: [], mod: {} });
  const t = text(html);
  assert.match(t, /Chances Estimate if featured/);
  assert.match(t, /If your target is featured: \d+% with 150 pulls\./);
  assert.match(html, /<th>Order<\/th><th class="num">Character<\/th><th class="num">Light cone<\/th><th class="num">Both<\/th>/);
  assert.match(t, /Character first/);
  assert.match(t, /Even split, 75 and 75/);
  assert.match(t, /Light cone first/);
  assert.match(t, /Every chance assumes the target is featured on its banner\. Rates are community estimates\./);
  const rows = [...html.matchAll(/<tr><td>([^<]+)<\/td><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td><\/tr>/g)];
  assert.equal(rows.length, 3);
  assert.equal(rows[0][3], rows[0][4], 'second column equals Both in the first row');
  assert.equal(rows[0][4], rows[2][4], 'both order rows show the same Both');
  assert.equal(/\bbest\b|recommend|skip|countdown/i.test(html), false, 'no verdict');
  const chancesPart = html.slice(html.indexOf('w-head">Chances'));
  assert.equal(chancesPart.includes('class="chip'), false, 'no chip on a chance');
});

test('the wishlist character names the target', async () => {
  const html = await render(page, { game: hsr, value: full, wish: ['asta'], mod: { characters: [{ id: 'asta', name: 'Asta' }] } });
  assert.match(text(html), /If Asta is featured: /);
});

test('unknown guarantee: ranges, the guarantee note, a two case sentence', async () => {
  const html = await render(page, { game: hsr, value: { ...full, guaranteed: { weapon: true } } });
  const t = text(html);
  assert.match(t, /Worst case, Character/);
  assert.match(html, /<div class="big">49 to 139<\/div>/);
  assert.match(t, /Left for the light cone 11 to 101 pulls/);
  assert.match(t, /Guarantee unknown on the Character banner\. Each range runs from not guaranteed to guaranteed\./);
  assert.match(html, /<span>Guarantee<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
  assert.match(t, /Guarantee unknown\. If your target is featured and guaranteed: .* and 50\/50: /);
  assert.match(html, /<td class="num">\d+% to \d+%<\/td>/);
});

test('unknown pity: a muted dash read as Unknown, the reason, no meter, the note names the banner', async () => {
  const html = await render(page, { game: hsr, value: { wallet: { items: 20 }, pity: { weapon: 23 }, guaranteed: { weapon: true } } });
  const t = text(html);
  assert.match(html, /<div class="big muted" aria-label="Unknown">—<\/div>/);
  assert.match(t, /Pity unknown\. Enter it on the Pity page\./);
  assert.match(t, /Pity unknown on the Character banner\. Counted as 0, so the real worst case is the same or lower and the real chance the same or higher\./);
  assert.equal((html.match(/class="meter"/g) || []).length, 1, 'only the banner with known pity has a meter');
  assert.equal(/<div class="big">0/.test(html), false);
});

test('no wallet: Pulls to spend is unknown with the hint, every status Unknown, no Chances widget', async () => {
  const html = await render(page, { game: hsr, value: { pity: { character: 3, weapon: 4 }, guaranteed: { character: true, weapon: true } } });
  const t = text(html);
  assert.match(html, /<div class="big muted" aria-label="Unknown">—<\/div><div class="label">Pulls to spend<\/div>/);
  assert.match(t, /Enter your pulls on the Pity page\./);
  assert.match(html, /Character banner alone<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
  assert.match(html, /Both banners<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
  assert.equal(html.includes('w-head">Chances'), false);
  assert.equal(classes(html).has('roster'), false);
});

test('reserve line and budget when a reserve applies', async () => {
  const game = { ...hsr, features: [...hsr.features, 'savings'] };
  const html = await render(page, { game, value: { ...full, wallet: { currency: 3840, items: 0 } }, settings: { reserve: 10 } });
  assert.match(text(html), /24 pulls now\. 10 reserved\. The plan uses the 14 before your reserve\./);
  assert.match(html, /<div class="big">14<\/div><div class="label">Pulls to spend<\/div>/);
  const none = await render(page, { game: hsr, value: full, settings: { reserve: 10 } });
  assert.equal(text(none).includes('reserved'), false, 'a game without the savings feature has no reserve');
});

test('a sample wallet with a personal reserve ignores the reserve; the sample reserve counts', async () => {
  const game = { ...hsr, features: [...hsr.features, 'savings'] };
  const mine = await render(page, { game, value: full, settings: { reserve: 10 }, demoPulls: true });
  assert.equal(text(mine).includes('reserved'), false);
  const sample = await render(page, { game, value: full, settings: { reserve: 10, demoReserve: true }, demoPulls: true });
  assert.match(text(sample), /10 reserved/);
});

test('a sample wallet next to the player\'s own wishlist shows the empty state, never sample maths', async () => {
  const html = await render(page, { game: hsr, value: full, demoPulls: true, wish: ['asta'], wishlistDemo: false });
  assert.match(html, /No pulls entered\./);
});

test('empty state: one line, a muted hint and one button to the Pity page', async () => {
  for (const value of [undefined, {}, null]) {
    const html = await render(page, { game: hsr, value });
    const c = classes(html);
    assert.ok(c.has('empty'));
    assert.match(html, /<span>No pulls entered\.<\/span><span class="muted">Enter your pulls and pity on the Pity page\.<\/span>/);
    assert.match(html, /<a class="btn" href="#\/game\/hsr\/pulls\/pity">Open pity<\/a>/);
    assert.equal(c.has('widget'), false);
    assert.equal(c.has('primary'), false);
  }
});

test('a game with no pair renders the empty state, not a crash', async () => {
  const html = await render(page, { game: zzz, value: full });
  assert.match(html, /No pulls entered\./);
});

test('ZZZ without a curve: no Chances widget and no percent sign', async () => {
  const html = await render(page, { game: zzzPair, value: { wallet: { currency: 15360, items: 0 }, pity: { character: 58, weapon: 31 }, guaranteed: { character: true } } });
  const t = text(html);
  assert.equal(html.includes('w-head">Chances'), false);
  assert.equal(t.includes('%'), false, 'no percent sign in the text');
  assert.equal(t.includes('not available'), false);
  assert.match(t, /Agent banner/);
  assert.match(t, /W-Engine banner/);
  assert.match(html, /<div class="big">32<\/div><div class="label">Worst case, Agent<\/div>/);
  assert.match(html, /<div class="big">81 to 161<\/div><div class="label">Worst case, both<\/div>/);
  assert.match(t, /Left for the W-Engine 64 pulls/);
  assert.match(html, /Covered if guaranteed\. 65 short if not\./);
  assert.match(html, /<span>Guarantee<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
});

test('a banner with its own pull item shows the item line, no budget row, and never moves the numbers', async () => {
  const withItem = { ...zzzPair, pulls: { ...zzzPair.pulls, banners: [...zzzPair.pulls.banners, { id: 'bangboo', name: 'Bangboo banner', hard: 80, soft: 60, guarantee: true, item: 'Test ticket' }] } };
  const value = { wallet: { currency: 15360, items: 0 }, pity: { character: 58, weapon: 31, bangboo: 12 }, guaranteed: { character: true } };
  const html = await render(page, { game: withItem, value });
  const t = text(html);
  assert.match(t, /Bangboo banner/);
  assert.match(t, /Uses Test tickets\. Not part of your pull budget\./);
  assert.match(t, /Two channels, one budget\. Other channels use their own pull item and are left out\./);
  assert.equal((t.match(/Bangboo banner/g) || []).length, 1, 'no budget row for it');
  const without = await render(page, { game: zzzPair, value });
  const strip = (h) => h.slice(h.indexOf('class="widget"', h.indexOf('Budget') - 60));
  assert.equal(strip(html), strip(without).replace(/Two banners[^<]*/, ''), 'Budget widget is identical');
  assert.equal(html.includes('class="widget"'), true);
});

// Genshin (#173). path.max 2 and the carry values below are made up, not game data.
const genshin = games.find((g) => g.id === 'genshin');
const filled = (max, carry) => ({ ...genshin, pulls: { ...genshin.pulls, banners: genshin.pulls.banners.map((b) => ({ ...b, ...(carry && { carry }), ...(b.path && { path: { ...b.path, max } }) })) } });
const wish52 = { wallet: { currency: 8320, items: 0 }, pity: { character: 38, weapon: 44 }, guaranteed: { character: true } };
const widget = (html, head) => html.split('<section class="widget">').find((s) => s.startsWith(`<div class="w-head">${head}`)).split('</section>')[0];

test('Genshin before the data task: muted dashes with labels, costs, no table, no invented rule', async () => {
  const html = await render(page, { game: genshin, value: wish52 });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(html.includes('chip down'), false);
  assert.equal(c.has('primary'), false);
  assert.equal(classes(html).has('roster'), false, 'no table in Chances');
  assert.match(html, /<div class="big">52<\/div><div class="muted small">8,320 Primogems<\/div><div class="label">Worst case, Character<\/div>/);
  assert.match(html, /<div class="big muted" aria-label="Unknown">—<\/div><div class="label">Worst case, both<\/div>/);
  assert.match(html, /Character banner alone<\/span><span class="chip up">Covered<\/span>/);
  assert.match(text(html), /Left for the weapon 0 pulls/);
  const path = widget(html, 'Epitomized Path');
  assert.match(path, /You type it/);
  assert.match(path, /<span>Chosen weapon<\/span><span class="muted" aria-label="Not set">—<\/span>/);
  assert.match(path, /<span>Fate Points<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
  assert.match(path, /<span>Worst case to your chosen weapon<\/span><span class="muted" aria-label="Unknown">—<\/span>/);
  assert.match(path, /The rule for Epitomized Path is not confirmed yet, so the worst case is unknown\./);
  assert.equal(path.includes('meter'), false);
  const radiance = widget(html, 'Capturing Radiance');
  assert.match(text(radiance), /Applies to Character banner only Lost in a row —/);
  assert.match(radiance, /Not part of the estimate\. It does not apply to the Weapon banner\./);
  assert.equal(/Radiance/.test(path + widget(html, 'Weapon banner')), false);
  const carry = widget(html, 'When a banner ends');
  assert.equal((carry.match(/aria-label="Unknown">—/g) || []).length, 5);
  assert.equal(/>(Unknown|Not set)</.test(html), false, 'the words are never a row value');
  assert.match(text(html), /If your target is featured: \d+% with 52 pulls\./);
  assert.equal(text(html).includes('Pity unknown on the Weapon banner'), false);
});

test('Genshin with known values: path rows, meter, costs, loss streak, carry chips', async () => {
  const value = { ...wish52, path: { weapon: { points: 1, name: 'Test weapon' } }, log: [
    { banner: 'character', won5050: true, date: '2026-01-01' }, { banner: 'character', won5050: false, date: '2026-02-01' }, { banner: 'character', won5050: false, date: '2026-03-01' },
  ] };
  const html = await render(page, { game: filled(2, { pity: true, guarantee: false, path: true }), value });
  const path = widget(html, 'Epitomized Path');
  assert.match(path, /<b>Test weapon<\/b>/);
  assert.match(path, /<span class="chip">1 of 2<\/span>/);
  assert.match(path, /class="meter"><i style="width:50%"/);
  assert.match(text(path), /Worst case to Test weapon 116 pulls/);
  assert.match(html, /<div class="big">168<\/div><div class="muted small">26,880 Primogems<\/div><div class="label">Worst case, both<\/div>/);
  assert.match(text(widget(html, 'Capturing Radiance')), /Lost in a row 2 /);
  const carry = widget(html, 'When a banner ends');
  assert.match(carry, /Carries over/);
  assert.match(carry, /Resets/);
  assert.equal(carry.includes('not confirmed'), false);
});

test('Genshin with unknown points: a range, the Pity page hint, and no guarantee wording for it', async () => {
  const html = await render(page, { game: filled(2), value: { ...wish52, wallet: { currency: 16000, items: 0 } } });
  const path = widget(html, 'Epitomized Path');
  assert.match(text(path), /Worst case to your chosen weapon 36 to 196 pulls/);
  assert.match(path, /Fate Points unknown\. Enter them under Edit counters on the Pity page\./);
  assert.match(text(html), /Both banners 0 to 148 short/);
});

test('Genshin reserve: 24 pulls, 10 reserved, 14 to spend', async () => {
  const html = await render(page, { game: genshin, value: { wallet: { currency: 3840, items: 0 }, pity: { character: 47 }, guaranteed: { character: true } }, settings: { reserve: 10, demoReserve: true }, demoPulls: true });
  assert.match(text(html), /24 pulls now\. 10 reserved\. The plan uses the 14 before your reserve\./);
  assert.match(html, /47<span class="muted"> \/ 90<\/span>/);
});

test('Pity page inputs: hidden until path.max is known', async () => {
  const form = '../../src/pages/Pulls.jsx';
  const before = await render(form, { cfg: genshin.pulls, value: {} }, 'EditForm');
  assert.equal(before.includes('Fate Points'), false);
  const after = await render(form, { cfg: filled(2).pulls, value: { path: { weapon: { points: 0 } } } }, 'EditForm');
  assert.match(after, /Fate Points<input class="search" type="number" min="0" max="2" value="0"/);
  assert.match(after, /Chosen weapon<input class="search" maxLength="60"/);
});
