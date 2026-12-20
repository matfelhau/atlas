import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepSummary, farmStrip, prepHeadline, stripCells, shortDate } from '../src/prep.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const GAME = {
  id: 'g', pulls: { rate: 160, item: 'Wish', currency: 'Gems', banners: [{ id: 'c', name: 'Char', hard: 90, soft: 74, guarantee: true }] },
  savings: { income: [{ id: 'daily', name: 'Daily', amount: 60, unit: 'currency', per: 'day' }] },
  patches: { cycle: 42, known: [['7.4', '2027-01-27']] },
};
// Boktype som bare åpner mandag og torsdag; nivåoppgaver kan alltid gjøres.
const MOD = {
  characters: [{ id: 'a', name: 'Alice' }],
  find: (id) => ({ id, name: id === 'a' ? 'Alice' : id }),
  plan: { unit: 'resin', source: 'domain', openAllDay: 0, notCounted: 'mora and weapon materials', perDay: 160, weekdays: [], stepCost: (i) => ({ resin: i.cost, days: i.days || null }) },
};
const item = (id, cost, days) => ({ id, char: 'a', kind: 'level', from: 1, to: 2, cost, days });
// valid() krever ekte plan-felt; stepCost her leser cost/days fra oppgaven.
const state = (o = {}) => ({ game: GAME, pulls: { wallet: { currency: 16000 } }, wishlist: ['a'], plan: [item('p1', 320)], ...o });

test('no patch date gives an empty summary', () => {
  assert.deepEqual(prepSummary({ ...state(), game: { ...GAME, patches: undefined } }, MOD, at(2026, 12, 20)), { patch: null });
  assert.deepEqual(prepSummary(null, MOD, 1), { patch: null });
});

test('empty plan and empty wishlist are flagged, not invented', () => {
  const p = prepSummary(state({ plan: [], wishlist: [] }), MOD, at(2026, 12, 20));
  assert.equal(p.resin.need, 0);
  assert.equal(p.resin.enough, true);
  assert.deepEqual(p.farm, []);
  assert.deepEqual(p.pulls.targets, []);
  const ids = p.checklist.map((c) => c.id);
  assert.ok(ids.includes('wishlist') && ids.includes('plan') && ids.includes('other'));
});

test('patch tomorrow: one day of resin, one strip day', () => {
  const p = prepSummary(state({ plan: [item('p1', 100)] }), MOD, at(2027, 1, 26));
  assert.equal(p.daysLeft, 1);
  assert.equal(p.resin.available, 160);
  assert.equal(p.resin.enough, true);
  assert.equal(p.strip.length, 1);
  const q = prepSummary(state({ plan: [item('p1', 200)] }), MOD, at(2027, 1, 26));
  assert.equal(q.resin.short, 40);
  assert.ok(q.checklist.some((c) => c.id === 'resin'));
  // Being short is not a fault (DESIGN.md §4.2 rule 10): the line is plain, never red.
  assert.equal(q.checklist.find((c) => c.id === 'resin').tone, 'warn');
});

test('on patch day the next patch is a later one', () => {
  const p = prepSummary(state(), MOD, at(2027, 1, 27));
  assert.notEqual(p.patch, null); // neste patch etter i dag er en senere en (ingen kjent) -> estimert syklus
  assert.ok(p.daysLeft > 0);
});

test('day strip across a week: Monday/Thursday domain plus Sunday', () => {
  // 2027-01-24 er søndag; patch 27. januar gir 24 (søn), 25 (man), 26 (tir).
  const items = [item('b', 60, [1, 4])];
  const strip = farmStrip(items, [{ resin: 60, days: [1, 4] }], at(2027, 1, 24, 22), at(2027, 1, 27), 0);
  assert.deepEqual(strip.map((d) => d.weekday), [0, 1, 2]);
  assert.deepEqual(strip.map((d) => d.any), [true, true, false]);
  // Hele uken fra mandag: man, tor og søn åpne.
  const week = farmStrip(items, [{ resin: 60, days: [1, 4] }], at(2027, 1, 18), at(2027, 1, 25), 0);
  assert.deepEqual(week.filter((d) => d.any).map((d) => d.weekday), [1, 4, 0]);
});

test('items without weekdays or resin never light the strip; a closed domain is flagged', () => {
  assert.deepEqual(farmStrip([item('x', 40)], [{ resin: 40, days: null }], at(2027, 1, 20), at(2027, 1, 23)).map((d) => d.any), [false, false, false]);
  // 25. og 26. januar er mandag og tirsdag; domene kun onsdag/fredag (3/5): aldri åpent.
  const p = prepSummary(state({ plan: [item('c', 60, [3, 5])] }), MOD, at(2027, 1, 25));
  assert.equal(p.farm[0].openDays, 0);
  assert.ok(p.checklist.some((c) => c.id === 'days-c'));
  // A source that never opens before the patch is a real blocker, so it stays red.
  assert.equal(p.checklist.find((c) => c.id === 'days-c').tone, 'down');
});

test('enough vs short pulls', () => {
  const enough = prepSummary(state({ pulls: { wallet: { currency: 160 * 200 } } }), MOD, at(2026, 12, 20));
  assert.equal(enough.pulls.short, 0);
  assert.ok(!enough.checklist.some((c) => c.id === 'pulls'));
  const poor = prepSummary(state({ pulls: { wallet: { currency: 0 } } }), MOD, at(2026, 12, 20));
  assert.ok(poor.pulls.short > 0);
  assert.ok(poor.checklist.some((c) => c.id === 'pulls'));
  assert.equal(poor.checklist.find((c) => c.id === 'pulls').tone, 'warn');
});

test('module without plan config gives no resin or strip', () => {
  const p = prepSummary(state(), { ...MOD, plan: undefined }, at(2026, 12, 20));
  assert.equal(p.resin.need, 0);
  assert.deepEqual(p.strip, []);
});

test('a game without Genshin terms gets neither resin, domain nor Sunday rules', () => {
  const other = { ...MOD, plan: { unit: 'stamina', perDay: 100, weekdays: [], stepCost: (i) => ({ resin: i.cost, days: i.days || null }) } };
  const p = prepSummary(state({ plan: [item('c', 60, [3, 5]), item('big', 5000)] }), other, at(2027, 1, 25));
  const text = p.checklist.map((c) => c.text).join(' ');
  assert.ok(!/resin|domain|mora|weapon|artifact/i.test(text));
  assert.ok(p.checklist.some((c) => c.id === 'resin' && /stamina short/.test(c.text)));
  assert.ok(!p.checklist.some((c) => c.id === 'other'));
  const empty = prepSummary(state({ plan: [] }), other, at(2027, 1, 25));
  assert.ok(!/resin|domain/i.test(empty.checklist.map((c) => c.text).join(' ')));
});

test('the all-open weekday comes from the module, not from Sunday', () => {
  const items = [item('c', 60, [3])];
  const costs = [{ resin: 60, days: [3] }];
  const from = at(2027, 1, 24), to = at(2027, 1, 31); // Sun 24 .. Sat 30
  assert.equal(farmStrip(items, costs, from, to).filter((d) => d.any).length, 1); // only Wednesday
  assert.equal(farmStrip(items, costs, from, to, 0).filter((d) => d.any).length, 2); // Sunday and Wednesday
  assert.equal(farmStrip(items, costs, from, to, 6).find((d) => d.weekday === 0).any, false);
  const withSun = { ...MOD, plan: { ...MOD.plan, openAllDay: 0, source: 'domain' } };
  const p = prepSummary(state({ plan: [item('c', 60, [3])] }), withSun, at(2027, 1, 24));
  assert.equal(p.strip.find((d) => d.weekday === 0).any, true);
});

test('the Genshin plan module supplies the prep terms', async () => {
  const { PLAN } = await import('../src/games/genshin-plan.js');
  assert.equal(PLAN.openAllDay, 0);
  assert.equal(PLAN.source, 'domain');
  assert.ok(PLAN.farmLabel && PLAN.notCounted);
  const p = prepSummary(state({ plan: [item('x', 9999)] }), { ...MOD, plan: { ...MOD.plan, ...PLAN, stepCost: MOD.plan.stepCost } }, at(2027, 1, 25));
  assert.ok(p.checklist.some((c) => c.id === 'other' && /mora/.test(c.text)));
});

// ---- Headline, chips and strip cells (D5A) ----
const MODG = { ...MOD, plan: { ...MOD.plan, farmItem: 'talent books' } };
const head = (st, mod, now, game = GAME) => prepHeadline(prepSummary(st, mod, now), mod, now, game);
const tag = (h) => Object.fromEntries(h.chips.map((c) => [c.id, c]));
// 2026-12-20 er søndag; boktyper åpner man og tor (+ søndag), patch 27. jan.
const BOOKS = () => state({ plan: [item('b', 60, [1, 4])], pulls: { wallet: { currency: 160 * 200 } } });

test('headline: next farm day, pulls on track', () => {
  const now = at(2027, 1, 19); // tirsdag
  const h = head(BOOKS(), MODG, now);
  assert.equal(h.headline, 'Farm talent books on Thursday');
  assert.equal(h.label, 'Before game 7.4 · Wed 27 Jan'); // game uten short/name-felt bruker "game"
  assert.equal(tag(h).pulls.text, 'Pulls · on track');
  assert.equal(tag(h).pulls.tone, 'up');
  assert.match(tag(h).materials.text, /^Materials · \d+ farm days? left$/);
  assert.equal(h.days, 8);
  assert.match(h.note, /^Thu 21 Jan is the next talent book day/);
  assert.equal(h.nextFarm, 'Thu 21 Jan');
});

test('headline: today, tomorrow and far-away farm days', () => {
  assert.equal(head(BOOKS(), MODG, at(2027, 1, 21)).headline, 'Farm talent books today');
  assert.equal(head(BOOKS(), MODG, at(2027, 1, 19)).headline, 'Farm talent books on Thursday');
  assert.equal(head(BOOKS(), MODG, at(2027, 1, 20)).headline, 'Farm talent books tomorrow');
  assert.equal(head(BOOKS(), MODG, at(2027, 1, 24, 22)).headline, 'Farm talent books today'); // søndag er åpen for alle
  assert.equal(head(BOOKS(), MODG, at(2027, 1, 18)).headline, 'Farm talent books today'); // mandag
  const tmr = head(state({ plan: [item('b', 60, [2])], pulls: { wallet: { currency: 160 * 200 } } }), MODG, at(2027, 1, 18));
  assert.equal(tmr.headline, 'Farm talent books tomorrow');
  const far = head(state({ plan: [item('b', 60, [5])], pulls: { wallet: { currency: 160 * 200 } } }), MODG, at(2027, 1, 5)); // tir; fredag 8. er 3 dager unna, men søndag 10...
  assert.equal(far.headline, 'Farm talent books on Friday');
  const later = head(state({ plan: [item('b', 60, [5])], pulls: { wallet: { currency: 160 * 200 } } }), { ...MODG, plan: { ...MODG.plan, openAllDay: null } }, at(2027, 1, 9)); // lørdag -> fredag 15. er 6 dager unna
  assert.equal(later.headline, 'Farm talent books on Friday');
});

test('headline: pulls short shows gold chip with the number', () => {
  const h = head(state({ plan: [item('b', 60, [1, 4])], pulls: { wallet: { currency: 0 } } }), MODG, at(2027, 1, 20));
  assert.match(tag(h).pulls.text, /^Pulls · short by \d+$/);
  assert.equal(tag(h).pulls.tone, 'strong');
  assert.match(h.note, /Pulls are \d+ short/);
});

test('headline: no farm days left and everything covered', () => {
  // Bare nivåoppgaver (ingen ukedager): ingen bokdager, men planen er dekket.
  const rich = state({ plan: [item('l', 40)], pulls: { wallet: { currency: 160 * 200 } } });
  const h = head(rich, MODG, at(2027, 1, 20));
  assert.equal(h.headline, "You're ready for 7.4");
  assert.equal(tag(h).materials.text, 'Materials · ready');
  assert.equal(tag(h).materials.tone, 'up');
  assert.equal(h.note, 'Everything in your plan is ready before Wed 27 Jan.');
  assert.equal(h.nextFarm, null);
  assert.equal(h.legend, null);
});

test('headline: singular farm day, short resin and empty plan are not invented', () => {
  const one = head(state({ plan: [item('b', 60, [4])], pulls: { wallet: { currency: 160 * 200 } } }), { ...MODG, plan: { ...MODG.plan, openAllDay: null } }, at(2027, 1, 20));
  assert.equal(tag(one).materials.text, 'Materials · 1 farm day left');
  assert.match(one.note, /the only one before Wed 27 Jan\.$/);
  const bad = head(state({ plan: [item('b', 99999, [1])], pulls: { wallet: { currency: 160 * 200 } } }), MODG, at(2027, 1, 25));
  assert.equal(tag(bad).materials.tone, 'strong');
  assert.match(tag(bad).materials.text, /short by .* resin/);
  const empty = head(state({ plan: [], pulls: { wallet: { currency: 160 * 200 } } }), MODG, at(2027, 1, 20));
  assert.equal(empty.headline, 'Nothing planned for 7.4 yet');
  assert.equal(tag(empty).materials.text, 'Materials · no plan');
  const noList = head(state({ wishlist: [], plan: [] }), MODG, at(2027, 1, 20));
  assert.equal(tag(noList).pulls.text, 'Pulls · no wishlist');
});

test('headline: no patch date gives null; patch without version uses neutral wording', () => {
  assert.equal(prepHeadline({ patch: null }, MODG, 1, GAME), null);
  assert.equal(prepHeadline(null, MODG, 1, GAME), null);
  const named = head(BOOKS(), MODG, at(2027, 1, 20), { ...GAME, short: 'Genshin' });
  assert.equal(named.label, 'Before Genshin 7.4 · Wed 27 Jan');
  const s = prepSummary(BOOKS(), MODG, at(2027, 1, 20));
  const noVer = prepHeadline({ ...s, patch: { ...s.patch, version: undefined } }, MODG, at(2027, 1, 20), GAME);
  assert.match(noVer.label, /^Before next patch · /);
});

test('non-Genshin module gets neutral wording', () => {
  const plain = { ...MOD, plan: { ...MOD.plan, unit: 'energy' } }; // ingen farmItem
  const texts = (h) => [h.headline, h.note, h.legend, ...h.chips.map((c) => c.text)].join(' | ').toLowerCase();
  for (const st of [BOOKS(), state({ plan: [item('b', 99999, [1])] }), state({ plan: [] }), state({ plan: [item('l', 40)] })]) {
    const t = texts(head(st, plain, at(2027, 1, 20)));
    assert.ok(!t.includes('talent book') && !t.includes('resin') && !t.includes('genshin'), t);
  }
  assert.equal(head(BOOKS(), plain, at(2027, 1, 19)).headline, 'Farm materials on Thursday');
});

test('date formatting at month and year boundaries', () => {
  assert.equal(shortDate(at(2026, 12, 31)), 'Thu 31 Dec');
  assert.equal(shortDate(at(2027, 1, 1)), 'Fri 1 Jan');
  assert.equal(shortDate(at(2028, 2, 29)), 'Tue 29 Feb');
  const g = { ...GAME, patches: { cycle: 42, known: [['7.4', '2027-01-05']] } };
  const now = at(2026, 12, 18);
  const st = { ...BOOKS(), game: g };
  const h = head(st, MODG, now, g);
  assert.equal(h.label, 'Before game 7.4 · Tue 5 Jan');
  assert.equal(h.days, 18);
  const cells = stripCells(prepSummary(st, MODG, now), now);
  assert.equal(cells.length, 19); // 18 dager + patchdagen
  assert.deepEqual(cells.slice(0, 3).map((c) => c.num), ['18', '19', '20']);
  assert.deepEqual(cells.slice(13, 15).map((c) => c.num), ['31', '1']); // månedsskiftet
  assert.equal(cells[0].letter, 'F');
  assert.equal(cells[0].today, true);
  assert.equal(cells.filter((c) => c.next).length, 1);
  assert.deepEqual(cells[18], { ...cells[18], patch: true, num: '7.4', letter: 'T', farm: false });
});

test('strip cells: farm days marked, none when there is no patch', () => {
  assert.deepEqual(stripCells({ patch: null }, 1), []);
  const now = at(2027, 1, 20);
  const cells = stripCells(prepSummary(BOOKS(), MODG, now), now);
  assert.deepEqual(cells.filter((c) => c.farm).map((c) => c.letter + c.num), ['T21', 'S24', 'M25']);
  assert.equal(cells.find((c) => c.next).num, '21');
});

// ---- Honesty (M2): unknown is not 0, and never "ready" ----
const MODU = { ...MOD, plan: { ...MOD.plan, farmItem: 'talent books', stepCost: (i) => (i.unknown ? { resin: null, days: null, unknown: true } : { resin: i.cost, days: i.days || null }) } };
const unk = (id) => ({ ...item(id, 0), unknown: true });
const RICH = { wallet: { currency: 160 * 200 } };
const NOW = at(2026, 12, 20);

test('an unknown cost is counted apart: need excludes it, enough and ready are false', () => {
  const p = prepSummary(state({ plan: [item('a', 100), unk('u')], pulls: RICH }), MODU, NOW);
  assert.equal(p.resin.need, 100);
  assert.equal(p.resin.unknown, 1);
  assert.equal(p.resin.enough, false);
  assert.equal(p.ready, false);
  assert.ok(p.checklist.some((c) => c.id === 'unknown' && c.tone === 'warn' && /1 upgrade has no cost data yet: Alice\./.test(c.text)));
  const h = prepHeadline(p, MODU, NOW, GAME);
  assert.equal(h.chips.find((c) => c.id === 'materials').text, 'Materials · 1 unknown');
  assert.equal(h.chips.find((c) => c.id === 'materials').tone, '');
  assert.ok(!/ready/i.test(h.headline + h.chips.map((c) => c.text).join(' ')));
});

test('a missing wallet is unknown pulls: not ready, plain chip, warning line', () => {
  const p = prepSummary(state({ pulls: undefined }), MODU, NOW);
  assert.equal(p.pulls.have, null);
  assert.equal(p.pulls.byPatch, null);
  assert.equal(p.pulls.short, null);
  assert.equal(p.ready, false);
  assert.ok(p.checklist.some((c) => c.id === 'wallet' && c.tone === 'warn' && c.text === 'Your pulls are not entered yet, so they are not counted.'));
  assert.ok(!p.checklist.some((c) => c.id === 'pulls'));
  const h = prepHeadline(p, MODU, NOW, GAME);
  const chip = h.chips.find((c) => c.id === 'pulls');
  assert.deepEqual([chip.text, chip.tone], ['Pulls · unknown', '']);
  assert.ok(p.pulls.targets.every((t) => t.now === 'unknown' && t.patch === 'unknown'));
});

test('unknowns give the fill in the gaps headline once nothing is left to farm', () => {
  // 2027-01-26 er tirsdag, dagen før patch: ingen bokdag igjen.
  const p = prepSummary(state({ pulls: undefined, plan: [item('a', 100)] }), MODU, at(2027, 1, 26));
  assert.equal(prepHeadline(p, MODU, at(2027, 1, 26), GAME).headline, 'Fill in the gaps before 7.4');
});

test('everything known and covered is ready, with the ready chip and headline', () => {
  const now = at(2027, 1, 26);
  const p = prepSummary(state({ pulls: RICH, plan: [item('a', 100)] }), MODU, now);
  assert.equal(p.ready, true);
  assert.equal(p.resin.unknown, 0);
  const h = prepHeadline(p, MODU, now, GAME);
  assert.equal(h.chips.find((c) => c.id === 'materials').text, 'Materials · ready');
  assert.equal(h.chips.find((c) => c.id === 'materials').tone, 'up');
  assert.equal(h.headline, "You're ready for 7.4");
});

test('not ready when short, with nothing planned or without a patch', () => {
  const now = at(2027, 1, 26);
  assert.equal(prepSummary(state({ pulls: RICH, plan: [item('a', 500)] }), MODU, now).ready, false);
  assert.equal(prepSummary(state({ pulls: { wallet: { currency: 0 } } }), MODU, now).ready, false);
  assert.equal(prepSummary(state({ pulls: RICH, plan: [], wishlist: [] }), MODU, now).ready, false);
});

test('an event id clash in the income model is not double counted through prepSummary', () => {
  const game = { ...GAME, savings: { income: [...GAME.savings.income, { id: 'ev1', name: 'Event', amount: 1600, unit: 'currency', per: 'day' }] } };
  const base = prepSummary(state({ game, pulls: { wallet: { currency: 0 } } }), MODU, NOW);
  const guarded = prepSummary(state({ game, pulls: { wallet: { currency: 0 } }, events: [{ id: 'ev1', reward: 1600 }] }), MODU, NOW);
  assert.ok(guarded.pulls.byPatch < base.pulls.byPatch);
  const same = prepSummary(state({ game: GAME, pulls: { wallet: { currency: 0 } } }), MODU, NOW);
  assert.equal(guarded.pulls.byPatch, same.pulls.byPatch);
});
