// Render-test for Weekly bosses (#117): siden bruker de delte klassene fra docs/specs/117.md, ikke egne .eg-* stiler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Endgame.jsx';
const base = { game: { id: 'genshin' }, left: 2, name: (id) => id, who: (id) => id, toggle() {} };
const rows = [
  { bossId: 'signora', name: 'La Signora', state: 'needed', price: 30, needs: { materials: [{ id: 'molten-moment' }], chars: ['raiden-shogun'] } },
  { bossId: 'stormterror', name: 'Stormterror', state: 'skip', price: 30, needs: null },
  { bossId: 'azhdaha', name: 'Azhdaha', state: 'done', price: 30, needs: null },
  { bossId: 'unknown', name: 'Source unknown', state: 'skip', price: 60, needs: null },
];

test('boss rows are plan rows in one widget, with the runs left in the w-note', async () => {
  const html = await render(page, { ...base, rows, empty: false }, 'WeeklyBosses');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'plan-row', 'plan-what', 'plan-cost', 'chip']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal([...c].some((k) => k.startsWith('eg-')), false, 'no one-off .eg-* classes');
  assert.match(html, /<span class="w-note">2 of 3 discounted runs left this week · resets Monday 04:00<\/span>/);
  assert.equal((html.match(/class="plan-row/g) || []).length, 4);
});

test('state chips use the shared variants: Needed strong, Skip plain, Done up', async () => {
  const html = await render(page, { ...base, rows, empty: false }, 'WeeklyBosses');
  assert.match(html, /<span class="chip strong">Needed<\/span>/);
  assert.match(html, /<span class="chip">Skip<\/span>/);
  assert.match(html, /<span class="chip up">Done<\/span>/);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 3, 'every boss but Source unknown has the checklist tick');
  assert.match(html, /checked=""[^>]*aria-label="Azhdaha done this week"|aria-label="Azhdaha done this week"[^>]*checked=""/);
});

test('empty state is .empty with the spec text and one plain button', async () => {
  const html = await render(page, { ...base, rows: [], empty: true }, 'WeeklyBosses');
  assert.match(html, /<div class="empty"><span>No build targets yet\. Every boss shows Skip\.<\/span>/);
  assert.match(html, /<a class="btn" href="#\/game\/genshin\/characters">Open characters<\/a>/);
  assert.equal(html.includes('primary'), false);
});

test('long name lists use words, never "+"', async () => {
  const { list } = await import('../src/pages/Endgame.jsx');
  assert.equal(list(['a', 'b', 'c', 'd', 'e']), 'a, b, c and 2 more');
  assert.equal(list(['a', 'b']), 'a, b');
});

// ---- #151 Echo of War ----
const echoRules = { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power' };
const hsr = { id: 'hsr', checklist: { reset: { hour: 4, utcOffset: 1 } } };
const openRows = [
  { bossId: 'a', name: 'Boss A', state: 'open', price: 40, noRuns: false, needs: null },
  { bossId: 'b', name: 'Boss B', state: 'open', price: null, noRuns: false, needs: null },
  { bossId: 'c', name: 'Boss C', state: 'open', price: null, noRuns: true, needs: null },
  { bossId: 'd', name: 'Boss D', state: 'done', price: 40, noRuns: false, needs: null },
];

test('Star Rail widget: head, unit, Unknown chip and prices come from the rules', async () => {
  const note = 'Runs per week unknown · resets Monday 04:00';
  const html = await render(page, { game: hsr, rows: openRows, empty: false, rules: { ...echoRules, runs: 3 }, needsKnown: false, note, name: (id) => id, who: (id) => id, toggle() {} }, 'WeeklyBosses');
  assert.match(html, /<div class="w-head">Echo of War<span class="w-note">Runs per week unknown · resets Monday 04:00<\/span>/);
  assert.match(html, /<span class="chip">Unknown<\/span>/);
  assert.match(html, /<span class="chip up">Done<\/span>/);
  assert.match(html, /<div class="plan-cost"><b>40<\/b><span class="muted">power<\/span><\/div>/);
  assert.match(html, /<div class="plan-cost"><span class="muted">Unknown<\/span><\/div>/);
  assert.match(html, /<div class="plan-cost"><span class="muted">No runs left<\/span><\/div>/);
  assert.match(html, /Atlas has no upgrade plan for this game yet/);
  assert.equal(html.includes('Skip'), false);
  assert.equal(html.includes('resin'), false);
  assert.equal(html.includes('Weekly bosses'), false);
  assert.equal(html.includes('primary'), false);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 4);
});

test('empty boss list shows "Boss list unknown" with a hint and no button, head still shows', async () => {
  const html = await render(page, { game: hsr, rows: [], empty: false, rules: echoRules, needsKnown: false, note: 'Runs per week unknown · resets Monday 04:00', name: (id) => id, who: (id) => id, toggle() {} }, 'WeeklyBosses');
  assert.match(html, /<div class="empty"><span>Boss list unknown<\/span><span class="muted">Atlas has no boss list for this game yet\.<\/span><\/div>/);
  assert.match(html, /<div class="w-head">Echo of War/);
  assert.equal(html.includes('<a '), false);
  assert.equal(html.includes('btn'), false);
  assert.equal(html.includes('primary'), false);
  assert.equal(html.includes('No build targets'), false);
  assert.equal(html.includes('Skip'), false);
  assert.equal(html.includes('plan-row'), false);
});

test('while details load there is no empty state', async () => {
  const html = await render(page, { ...base, rows: [], empty: false, loading: true }, 'WeeklyBosses');
  assert.equal(html.includes('class="empty"'), false);
});

test('default rules keep the Genshin head, unit and prices', async () => {
  const html = await render(page, { ...base, rows, empty: false }, 'WeeklyBosses');
  assert.match(html, /<div class="w-head">Weekly bosses<span class="w-note">/);
  assert.match(html, /<div class="plan-cost"><b>30<\/b><span class="muted">resin<\/span><\/div>/);
  assert.match(html, /<div class="plan-cost"><b>60<\/b><span class="muted">resin<\/span><\/div>/);
});

test('the Endgame page does not crash for a game with weeklyBosses and no module', async () => {
  const game = { ...hsr, weeklyBosses: { ...echoRules, bosses: [] } };
  const html = await render(page, { game, mod: null, plan: [], weekly: null, toggle() {}, state: {}, wish: [], setWish() {} });
  assert.match(html, /Echo of War/);
  assert.match(html, /Boss list unknown/);
  assert.match(html, /Runs per week unknown · resets Monday 04:00/);
});

test('the Endgame page shows no Genshin widget for a game without weeklyBosses', async () => {
  const game = { id: 'zzz', checklist: { reset: { hour: 4, utcOffset: 1 } } };
  const html = await render(page, { game, mod: null, plan: [], weekly: null, toggle() {}, state: {}, wish: [], setWish() {} });
  assert.equal(html.includes('Weekly bosses'), false);
  assert.equal(html.includes('resin'), false);
  assert.equal(html.includes('widget'), false);
});

test('no Star Rail word in the shared page or module', async () => {
  const fs = await import('node:fs');
  for (const f of ['../src/pages/Endgame.jsx', '../src/weeklyBosses.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.equal(/star rail|echo of war|hsr/i.test(src), false, f);
  }
});
