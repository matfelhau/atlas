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

// --- Results widget (idea 100) ---
const rpage = '../../src/pages/EndgameResults.jsx';
const RGAME = { id: 'genshin', resets: [{ name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' }, { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' }] };
const MODES = [
  { name: 'Spiral Abyss', halves: [{ slot: 'abyssA', title: 'First half' }, { slot: 'abyssB', title: 'Second half' }] },
  { name: 'Imaginarium Theater', halves: [{ slot: 'theater', title: 'Team' }] },
];
const READS = { 'Spiral Abyss': { starsMax: 36 }, 'Imaginarium Theater': { starsMax: null } };
const NOWR = Date.UTC(2026, 11, 20, 12);
const cyc = (y, m) => Date.UTC(y, m - 1, 16, 5);
const run = (when, o = {}) => ({ at: when, mode: 'Spiral Abyss', stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 92, sure: true, teams: { abyssA: ['raiden-shogun', 'xiangling'], abyssB: [] }, ...o });
const find = (id) => ({ raiden: { name: 'Raiden', icon: '/r.png' } }[id] || (id === 'raiden-shogun' ? { name: 'Raiden Shogun', icon: '/r.png' } : undefined));
const view = (props = {}) => render(rpage, { game: RGAME, modes: MODES, reads: READS, runs: [], find, scannerOn: true, now: NOWR, ...props }, 'ResultsView');
const demoRuns = [run(cyc(2026, 12), { stars: 33, conf: 62, sure: false }), run(cyc(2026, 11)), run(cyc(2026, 10))];

test('results: one widget with the head, the note, the kpis and a roster table, and only shared classes', async () => {
  const html = await view({ runs: demoRuns });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'chip', 'roster', 'btn', 'small', 'ghost', 'sf-chars']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(html.includes('primary'), false, 'no .btn.primary');
  assert.equal([...c].some((k) => k.startsWith('eg-')), false);
  assert.match(html, /<div class="w-head">Results<span class="w-note">Read from the result screen\. Teams are the ones saved in Atlas at that time\.<\/span><\/div>/);
  for (const t of ['This cycle', 'Full clears in a row', 'Deepest, last read']) assert.match(html, new RegExp(`<div class="label">${t}</div>`));
  for (const t of ['Cycle', 'Stars', 'Deepest', 'First half', 'Second half', 'Read']) assert.match(html, new RegExp(`<th>${t}</th>`));
});

test('results: demo-like rows show a full clear as chip up, High, and one lower unsure result as Check with Confirm and Remove', async () => {
  const html = await view({ runs: demoRuns });
  assert.equal((html.match(/<span class="chip up">36\/36<\/span>/g) || []).length, 2);
  assert.match(html, /<td>33\/36<\/td>/, 'a lower result is plain text');
  assert.equal((html.match(/<span class="chip up">High<\/span>/g) || []).length, 2);
  assert.match(html, /<span class="chip down">Check<\/span>/);
  assert.equal((html.match(/>Confirm<\/button>/g) || []).length, 1);
  assert.equal((html.match(/>Remove<\/button>/g) || []).length, 3);
  assert.match(html, /<button class="btn small">Confirm<\/button>/);
  assert.match(html, /<button class="btn ghost small">Remove<\/button>/);
  assert.match(html, /Floor 12, chamber 3/);
});

test('results: this cycle stays Unknown until the unsure run is confirmed, then shows the stars', async () => {
  const unsure = await view({ runs: demoRuns });
  assert.match(unsure, /<div class="big">Unknown<\/div><div class="label">This cycle<\/div>/);
  assert.match(unsure, /<div class="big">2<\/div><div class="label">Full clears in a row<\/div>/);
  const sure = await view({ runs: [run(cyc(2026, 12), { stars: 33 }), ...demoRuns.slice(1)] });
  assert.match(sure, /<div class="big">33\/36<\/div><div class="label">This cycle<\/div>/);
  assert.equal(sure.includes('Confirm'), false, 'no Confirm button on sure rows');
});

test('results: a team slot with nothing saved shows Unknown, and saved characters show as portraits with the name as title', async () => {
  const html = await view({ runs: [run(cyc(2026, 12))] });
  assert.match(html, /<span class="sf-chars"><img src="\/r\.png" alt="Raiden Shogun" title="Raiden Shogun"\/><span class="ph" title="xiangling"><\/span><\/span>/);
  assert.match(html, /<td><span class="muted">Unknown<\/span><\/td>/, 'the empty second half');
});

test('results: no stars shows Unknown in the Stars cell and Unknown for the streak when starsMax is null', async () => {
  const theater = run(Date.UTC(2026, 11, 5), { mode: 'Imaginarium Theater', stars: null, starsMax: null, depth: { act: 8 }, teams: { theater: [] } });
  const html = await view({ runs: [theater] });
  assert.match(html, /chip on" aria-pressed="true">Spiral Abyss/, 'the first mode is picked first');
  const picked = await render(rpage, { game: RGAME, modes: [MODES[1]], reads: READS, runs: [theater], find, scannerOn: true, now: NOWR }, 'ResultsView');
  assert.match(picked, /<td><span class="muted">Unknown<\/span><\/td><td>Act 8<\/td>/);
  assert.match(picked, /<div class="big">Unknown<\/div><div class="label">Full clears in a row<\/div>/);
  assert.match(picked, /<th>Team<\/th>/);
  assert.match(picked, /<div class="big">Act 8<\/div><div class="label">Deepest, last read<\/div>/);
});

test('results: the mode picker is chip buttons with aria-pressed, hidden with one mode', async () => {
  const two = await view({ runs: demoRuns });
  assert.match(two, /<button class="chip on" aria-pressed="true">Spiral Abyss<\/button><button class="chip" aria-pressed="false">Imaginarium Theater<\/button>/);
  const one = await render(rpage, { game: RGAME, modes: [MODES[0]], reads: READS, runs: demoRuns, find, scannerOn: true, now: NOWR }, 'ResultsView');
  assert.equal(one.includes('aria-pressed'), false);
});

test('results: no runs shows .empty with both hints and no button, and a game without modes shows nothing', async () => {
  const on = await view();
  assert.match(on, /<div class="empty"><span>No results read yet<\/span><span class="muted">Open the result summary in the game after a run with the scanner on\.<\/span><\/div>/);
  const off = await view({ scannerOn: false });
  assert.match(off, /Turn on the scanner in Settings to read results\./);
  assert.equal(on.includes('<button class="btn') || on.includes('primary'), false);
  assert.equal(await render(rpage, { game: RGAME, modes: [], reads: {}, runs: [], now: NOWR }, 'ResultsView'), '');
});

test('results: a run with no confidence is Not rated, a 75 is Medium, each with the read date', async () => {
  const html = await view({ runs: [run(cyc(2026, 12), { conf: null }), run(cyc(2026, 11), { conf: 75 })] });
  assert.match(html, /<span class="chip">Not rated<\/span> <span class="muted">\d{1,2} \w{3}<\/span>/);
  assert.match(html, /<span class="chip">Medium<\/span>/);
});

test('Endgame page renders the Results widget between the weekly bosses and the readiness part', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/pages/Endgame.jsx', import.meta.url), 'utf8');
  const order = [src.indexOf('<WeeklyBosses'), src.indexOf('<EndgameResults'), src.indexOf('<Readiness')];
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
  const mod = { endgame: { modes: [{ name: 'Fixture', halves: [] }] } };
  assert.doesNotMatch(await render(page, { game: {}, mod }), /No results read yet/);
  assert.match(await render(page, { game: { endgameRead: { Fixture: { starsMax: 3 } } }, mod }), /No results read yet/);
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
