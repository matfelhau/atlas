import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCycles, nextReset, pickCycle, halfStatus, suggestTeam, unownedFits, addWish, homeLine, worst, nearestMode, evaluate, buildContext, share, sortEnemies, resetText, homeResetText } from '../src/endgame.js';

const MODES = [
  { name: 'Spiral Abyss', halves: [{ slot: 'abyssA', title: 'First half' }, { slot: 'abyssB', title: 'Second half' }] },
  { name: 'Imaginarium Theater', halves: [{ slot: 'theater', title: 'Team' }] },
];
const game = { id: 'genshin', resets: [{ name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' }, { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' }] };
const at = (y, m, d, h = 3) => Date.UTC(y, m - 1, d, h); // 04:00 UTC+1 = 03:00 UTC
const half = (extra) => ({ slot: 'abyssA', enemies: [{ name: 'Ruin Guard', boss: false }], ...extra });
const cyc = (mode, start, halves = [half()]) => ({ mode, start, source: 'https://example.invalid/news', halves });

test('cleanCycles keeps a valid cycle and drops unknown mode, bad date, unknown slot and nameless enemies', () => {
  const ok = cyc('Spiral Abyss', '2026-12-16', [half({ elements: ['Pyro'], enemies: [{ name: ' Ruin Guard ', boss: true }, { name: '', boss: true }, { boss: false }, null] })]);
  assert.deepEqual(cleanCycles([ok], MODES), [{ mode: 'Spiral Abyss', start: '2026-12-16', source: 'https://example.invalid/news', halves: [{ slot: 'abyssA', enemies: [{ name: 'Ruin Guard', boss: true }], elements: ['Pyro'] }] }]);
  assert.equal(cleanCycles([cyc('Nope', '2026-12-16')], MODES).length, 0);
  assert.equal(cleanCycles([cyc('Spiral Abyss', '2026-02-30')], MODES).length, 0);
  assert.equal(cleanCycles([cyc('Spiral Abyss', '16 Dec')], MODES).length, 0);
  assert.equal(cleanCycles([cyc('Spiral Abyss', '2026-12-16', [half({ slot: 'theater' })])], MODES).length, 0, 'slot of another mode');
  assert.equal(cleanCycles([cyc('Spiral Abyss', '2026-12-16', [half({ slot: 'zzz' })])], MODES).length, 0);
  const two = cleanCycles([cyc('Spiral Abyss', '2026-12-16', [half({ slot: 'zzz' }), half()])], MODES);
  assert.equal(two[0].halves.length, 1, 'only the bad half goes');
  assert.equal(cleanCycles([{ mode: 'Spiral Abyss', start: '2026-12-16' }], MODES).length, 0, 'no halves array');
  for (const bad of [null, undefined, {}, 'x', 5]) assert.deepEqual(cleanCycles(bad, MODES), []);
  assert.deepEqual(cleanCycles([null, 3, 'x'], MODES), []);
});

test('nextReset picks the first reset after now, across a month boundary', () => {
  assert.equal(nextReset(game, 'Spiral Abyss', at(2026, 12, 18, 12)).at, at(2027, 1, 16));
  assert.equal(nextReset(game, 'Imaginarium Theater', at(2026, 12, 18, 12)).at, at(2027, 1, 1));
  assert.equal(nextReset(game, 'Imaginarium Theater', at(2026, 12, 31, 23)).at, at(2027, 1, 1));
  assert.equal(nextReset(game, 'Spiral Abyss', at(2026, 12, 16) - 1).at, at(2026, 12, 16), 'just before the reset');
  assert.equal(nextReset(game, 'Spiral Abyss', at(2026, 12, 16)).at, at(2027, 1, 16), 'at the reset the next one counts');
  assert.equal(nextReset(game, 'Nope', at(2026, 12, 18)), null);
  assert.equal(nextReset({ id: 'x' }, 'Spiral Abyss', at(2026, 12, 18)), null, 'a game without resets');
});

test('pickCycle matches by server time and falls back to the running cycle', () => {
  const now = at(2026, 12, 18, 12);
  const next = cyc('Spiral Abyss', '2027-01-16');
  const cur = cyc('Spiral Abyss', '2026-12-16');
  assert.deepEqual(pickCycle([cur, next], game, 'Spiral Abyss', now), { cycle: next, at: at(2027, 1, 16), when: 'next' });
  assert.deepEqual(pickCycle([cur], game, 'Spiral Abyss', now), { cycle: cur, at: at(2026, 12, 16), when: 'current' });
  assert.equal(pickCycle([cyc('Spiral Abyss', '2026-11-16')], game, 'Spiral Abyss', now), null, 'an old cycle is not the running one');
  assert.equal(pickCycle([cyc('Spiral Abyss', '2027-01-17')], game, 'Spiral Abyss', now), null, 'a cycle on another day does not match');
  assert.equal(pickCycle([], game, 'Spiral Abyss', now), null);
  assert.equal(pickCycle([next], game, 'Imaginarium Theater', now), null, 'a cycle of another mode');
  assert.equal(pickCycle([next], { id: 'x' }, 'Spiral Abyss', now), null);
});

// Figurer: a b c d e f g h er eid. rows = målrader per figur.
const row = (key, status, current, target, short = key.toUpperCase(), pct = false) => ({ key, short, pct, status, current, target });
const chars = {
  a: { name: 'Alba', element: 'Pyro', rarity: 5 }, b: { name: 'Bram', element: 'Hydro', rarity: 4 }, c: { name: 'Cleo', element: 'Pyro', rarity: 4 },
  d: { name: 'Dax', element: 'Geo', rarity: 5 }, e: { name: 'Eve', element: 'Cryo', rarity: 4 }, f: { name: 'Fay', element: 'Pyro', rarity: 5 },
  g: { name: 'Gus', element: 'Pyro', rarity: 4 }, h: { name: 'Hal', element: 'Hydro', rarity: 5 },
};
const met = (n) => row('er', 'met', 150, { min: 120 }, 'ER', true);
const ctxOf = (owned, rows = {}) => ({ owned: new Set(owned), chars, rows });
const team = ['a', 'b', 'c', 'd'];
const scanned = Object.fromEntries(team.map((id) => [id, [met()]]));

test('halfStatus: Not ready for empty slots and unowned members, before anything else', () => {
  assert.deepEqual(halfStatus(half(), [], ctxOf(team, scanned)), { status: 'notReady', reason: 'No full team saved' });
  assert.deepEqual(halfStatus(half(), ['a', 'b', 'c', null], ctxOf(team, scanned)), { status: 'notReady', reason: 'No full team saved' });
  assert.deepEqual(halfStatus(half(), undefined, ctxOf(team)).status, 'notReady');
  assert.deepEqual(halfStatus(half(), team, ctxOf(['a', 'b', 'c'], scanned)), { status: 'notReady', reason: 'Dax is not owned' });
});

test('halfStatus: Not scanned when nobody has targets or a row has no value, never Not ready', () => {
  assert.equal(halfStatus(half(), team, ctxOf(team, {})).status, 'unknown');
  const unscanned = { ...scanned, b: [row('er', null, null, { min: 120 }, 'ER', true)] };
  assert.deepEqual(halfStatus(half(), team, ctxOf(team, unscanned)), { status: 'unknown', reason: 'Bram is not scanned' });
  const noTargetsForOne = { a: [met()] };
  assert.equal(halfStatus(half(), team, ctxOf(team, noTargetsForOne)).status, 'ready', 'a member without targets is skipped');
});

test('halfStatus: counts misses, 0 ready, 1 or 2 close, 3 or more not ready', () => {
  const under = (k) => row(k, 'under', 100, { min: 120 }, 'ER', true);
  const rows = (n) => ({ ...scanned, a: Array.from({ length: n }, (_, i) => under(`k${i}`)).concat([met()]) });
  assert.equal(halfStatus(half(), team, ctxOf(team, scanned)).status, 'ready');
  assert.equal(halfStatus(half(), team, ctxOf(team, scanned)).reason, '');
  assert.equal(halfStatus(half(), team, ctxOf(team, rows(1))).status, 'close');
  assert.equal(halfStatus(half(), team, ctxOf(team, rows(2))).status, 'close');
  assert.equal(halfStatus(half(), team, ctxOf(team, rows(3))).status, 'notReady');
});

test('halfStatus: over counts as a miss and the reasons name the stat and numbers', () => {
  const r1 = { ...scanned, b: [row('er', 'under', 98.46, { min: 120 }, 'ER', true)] };
  assert.deepEqual(halfStatus(half(), team, ctxOf(team, r1)), { status: 'close', reason: 'Bram ER 98.5% of 120%' });
  const r2 = { ...scanned, a: [row('atk', 'over', 2400.4, { max: 2000 }, 'ATK')] };
  assert.deepEqual(halfStatus(half(), team, ctxOf(team, r2)), { status: 'close', reason: 'Alba ATK 2,400, target up to 2,000' });
  // The first miss is in team order.
  const r3 = { ...scanned, a: [row('atk', 'over', 3000, { max: 2000 }, 'ATK')], b: [row('hp', 'under', 1, { min: 2 }, 'HP')] };
  assert.match(halfStatus(half(), team, ctxOf(team, r3)).reason, /^Alba ATK/);
});

test('halfStatus: a missing source element is one miss, and no elements adds none', () => {
  const geo = halfStatus(half({ elements: ['Electro', 'Dendro'] }), team, ctxOf(team, scanned));
  assert.deepEqual(geo, { status: 'close', reason: 'No Electro or Dendro character' });
  assert.equal(halfStatus(half({ elements: ['Pyro'] }), team, ctxOf(team, scanned)).status, 'ready');
  assert.equal(halfStatus(half({ elements: [] }), team, ctxOf(team, scanned)).status, 'ready');
  assert.equal(halfStatus(half(), team, ctxOf(team, scanned)).status, 'ready');
  // Element miss plus two stat misses is three.
  const two = { ...scanned, a: [row('er', 'under', 1, { min: 2 }, 'ER'), row('cr', 'under', 1, { min: 2 }, 'CR')] };
  assert.equal(halfStatus(half({ elements: ['Electro'] }), team, ctxOf(team, two)).status, 'notReady');
  assert.match(halfStatus(half({ elements: ['Electro'] }), team, ctxOf(team, two)).reason, /^Alba ER/, 'stat misses come before the element miss');
});

const all = Object.keys(chars);
test('suggestTeam: element beats build, build beats rarity, name breaks ties', () => {
  // Element first: Pyro a, c, f, g come before the rest, whatever their build.
  const rows = { b: [met()], h: [met()] };
  assert.deepEqual(suggestTeam(half({ elements: ['Pyro'] }), ctxOf(all, rows)), ['a', 'f', 'c', 'g']);
  // Build next: without elements, b and h (targets met) lead, then rarity 5 by name, then rarity 4.
  assert.deepEqual(suggestTeam(half(), ctxOf(all, rows)), ['h', 'b', 'a', 'd']);
  // Unknown counts as 0, and a half met beats nothing.
  const partial = { e: [met(), row('cr', 'under', 1, { min: 2 }, 'CR')], g: [row('cr', null, null, { min: 2 }, 'CR')] };
  assert.deepEqual(suggestTeam(half(), ctxOf(all, partial)).slice(0, 1), ['e']);
  // Rarity, then name.
  assert.deepEqual(suggestTeam(half(), ctxOf(all)), ['a', 'd', 'f', 'h']);
});

test('suggestTeam: used characters are excluded and fewer than four give null', () => {
  assert.deepEqual(suggestTeam(half(), ctxOf(all), new Set(['a', 'd'])), ['f', 'h', 'b', 'c']);
  assert.equal(suggestTeam(half(), ctxOf(['a', 'b', 'c'])), null);
  assert.equal(suggestTeam(half(), ctxOf(all), new Set(['a', 'b', 'c', 'd', 'e'])), null);
  assert.equal(suggestTeam(half(), ctxOf(['a', 'b', 'c', 'd', 'zzz'])).includes('zzz'), false, 'unknown ids are not suggested');
  assert.equal(suggestTeam(half(), ctxOf([])), null);
});

test('unownedFits: only unowned characters of the named elements, limited, empty without elements', () => {
  const ctx = ctxOf(['a', 'b']);
  assert.deepEqual(unownedFits(half({ elements: ['Pyro'] }), ctx), ['f', 'c', 'g'], 'a is owned; rarity then name');
  assert.deepEqual(unownedFits(half({ elements: ['Pyro', 'Hydro'] }), ctx), ['f', 'h', 'c']);
  assert.deepEqual(unownedFits(half({ elements: ['Pyro'] }), ctx, 1), ['f']);
  assert.deepEqual(unownedFits(half({ elements: ['Anemo'] }), ctx), []);
  assert.deepEqual(unownedFits(half(), ctx), []);
  assert.deepEqual(unownedFits(half({ elements: [] }), ctx), []);
});

test('addWish adds once, ignores duplicates, stops at 50 and keeps the same array when unchanged', () => {
  const list = ['a'];
  assert.deepEqual(addWish(list, 'b'), ['a', 'b']);
  assert.notEqual(addWish(list, 'b'), list);
  assert.equal(addWish(list, 'a'), list);
  assert.equal(addWish(list, ''), list);
  assert.equal(addWish(list, null), list);
  const full = Array.from({ length: 50 }, (_, i) => `c${i}`);
  assert.equal(addWish(full, 'new'), full);
  assert.equal(addWish(full.slice(1), 'new').length, 50);
  assert.deepEqual(addWish(undefined, 'a'), ['a']);
  assert.deepEqual(addWish(list, 'x', 1), list, 'custom max');
});

test('worst picks Not ready, then Not scanned, then Close, then Ready', () => {
  assert.equal(worst(['ready', 'close', 'unknown', 'notReady']), 'notReady');
  assert.equal(worst(['ready', 'close', 'unknown']), 'unknown');
  assert.equal(worst(['ready', 'close']), 'close');
  assert.equal(worst(['ready']), 'ready');
  assert.equal(worst([]), null);
  assert.equal(worst(undefined), null);
});

test('homeLine: only within 7 days, the worst status, unknown lineup gives no status', () => {
  const now = at(2026, 12, 14, 12);
  const picked = { when: 'next' };
  assert.deepEqual(homeLine(game, 'Spiral Abyss', picked, ['ready', 'close'], now), { mode: 'Spiral Abyss', at: at(2026, 12, 16), status: 'close' });
  assert.deepEqual(homeLine(game, 'Spiral Abyss', null, [], now), { mode: 'Spiral Abyss', at: at(2026, 12, 16), status: null });
  assert.equal(homeLine(game, 'Spiral Abyss', { when: 'current' }, ['ready'], now).status, null, 'the running cycle is not the coming lineup');
  assert.equal(homeLine(game, 'Spiral Abyss', picked, ['ready'], at(2026, 12, 8, 12)), null, 'more than 7 days');
  assert.notEqual(homeLine(game, 'Spiral Abyss', picked, ['ready'], at(2026, 12, 9, 3)), null, 'exactly 7 days');
  assert.equal(homeLine(game, 'Nope', picked, ['ready'], now), null);
});

test('nearestMode takes the mode with the nearest reset', () => {
  assert.deepEqual(nearestMode(game, MODES, at(2026, 12, 18)), { mode: 'Imaginarium Theater', at: at(2027, 1, 1) });
  assert.deepEqual(nearestMode(game, MODES, at(2026, 12, 2)), { mode: 'Spiral Abyss', at: at(2026, 12, 16) });
  assert.equal(nearestMode({ id: 'x' }, MODES, at(2026, 12, 2)), null);
  assert.equal(nearestMode(game, [], at(2026, 12, 2)), null);
});

test('evaluate: statuses per half, no suggested character in both halves, saved team best fit', () => {
  const now = at(2026, 12, 18, 12);
  const cycle = cyc('Spiral Abyss', '2027-01-16', [half({ slot: 'abyssA', enemies: [{ name: 'Zed', boss: false }, { name: 'Boss', boss: true }] }), half({ slot: 'abyssB' })]);
  const ctx = ctxOf(all);
  const out = evaluate({ game, endgame: { modes: MODES, cycles: [cycle] }, teams: { abyssA: ['a', 'd', 'f', 'h'] }, ctx, now });
  const [abyss, theater] = out;
  assert.equal(theater.picked, null);
  assert.deepEqual(theater.halves, []);
  assert.equal(abyss.picked.when, 'next');
  assert.deepEqual(abyss.halves.map((h) => h.status), ['unknown', 'notReady']);
  assert.equal(abyss.halves[1].reason, 'No full team saved');
  assert.deepEqual(abyss.halves[0].enemies.map((e) => e.name), ['Boss', 'Zed']);
  assert.equal(abyss.halves[0].same, true, 'the saved team is the suggestion');
  const [a, b] = abyss.halves.map((h) => h.suggestion);
  assert.equal(a.some((id) => b.includes(id)), false);
  assert.deepEqual(b, ['b', 'c', 'e', 'g']);
  // Few owned characters: no suggestion for the second half.
  const few = evaluate({ game, endgame: { modes: MODES, cycles: [cycle] }, teams: {}, ctx: ctxOf(all.slice(0, 5)), now })[0];
  assert.equal(few.halves[1].suggestion, null);
  assert.equal(few.halves[1].same, false);
  // A cycle half missing from the data is skipped.
  const one = evaluate({ game, endgame: { modes: MODES, cycles: [cyc('Spiral Abyss', '2027-01-16')] }, teams: {}, ctx, now })[0];
  assert.equal(one.halves.length, 1);
});

test('buildContext reads targets from user or preset and builds by character', () => {
  const characters = [{ id: 'a', name: 'Alba', element: 'Pyro', rarity: 5 }, { id: 'b', name: 'Bram', element: 'Hydro', rarity: 4 }];
  const builds = { 'enka-a': { stats: { er: 100 } } };
  const buildsByChar = (cs, b, detailsOf) => Object.fromEntries(cs.filter((c) => b[detailsOf(c)?.enka]).map((c) => [c.id, b[detailsOf(c).enka]]));
  const details = { characters: { a: { enka: 'enka-a' }, b: { enka: 'enka-b' } } };
  const ctx = buildContext({ characters, owned: ['a'], builds, details, targets: {}, presets: { a: { er: { min: 120 } }, b: { cr: { min: 50 } } }, buildsByChar });
  assert.equal(ctx.owned.has('a'), true);
  assert.deepEqual(ctx.chars.a, { name: 'Alba', element: 'Pyro', rarity: 5 });
  assert.equal(ctx.rows.a[0].status, 'under');
  assert.equal(ctx.rows.b[0].current, null, 'no scan is unknown, not a miss');
  const mine = buildContext({ characters, owned: [], builds, details, targets: { a: { er: { min: 90 } } }, presets: { a: { er: { min: 120 } } }, buildsByChar });
  assert.equal(mine.rows.a[0].status, 'met');
  const none = buildContext({ characters, builds: {}, details: null, targets: {}, presets: {}, buildsByChar });
  assert.deepEqual(none.rows, { a: [], b: [] });
  assert.equal(none.owned.size, 0);
});

test('helpers: share, enemy order and fixed clock texts', () => {
  assert.equal(share([met(), row('cr', 'under', 1, {})]), 0.5);
  assert.equal(share([]), 0);
  assert.equal(share(undefined), 0);
  assert.deepEqual(sortEnemies([{ name: 'b', boss: false }, { name: 'z', boss: true }, { name: 'a', boss: false }, { name: 'c', boss: true }]).map((e) => e.name), ['c', 'z', 'a', 'b']);
  assert.deepEqual(sortEnemies(undefined), []);
  const t = new Date(2026, 11, 16, 4, 0).getTime(); // local time, as the page shows it
  assert.equal(resetText(t), 'Wed 16 Dec 04:00');
  assert.equal(homeResetText(t), 'Wed 04:00');
  assert.equal(/[+▲]|\s[–—-]\s/.test(resetText(t) + homeResetText(t)), false);
});

test('suggestTeam leaves out avoid elements, and without avoid gives the same team as before', () => {
  const all = Object.fromEntries([['a', 'Pyro'], ['b', 'Hydro'], ['c', 'Hydro'], ['d', 'Electro'], ['e', 'Electro'], ['f', 'Cryo']].map(([id, element]) => [id, { name: id, element, rarity: 5 }]));
  const ctx = { owned: new Set(Object.keys(all)), chars: all, rows: {} };
  assert.deepEqual(suggestTeam({ elements: [] }, ctx), ['a', 'b', 'c', 'd']);
  assert.deepEqual(suggestTeam({ elements: [], avoid: [] }, ctx), ['a', 'b', 'c', 'd']);
  assert.equal(suggestTeam({ avoid: ['Pyro', 'Hydro'] }, ctx), null, 'only three left');
  assert.deepEqual(suggestTeam({ avoid: ['Pyro'] }, ctx), ['b', 'c', 'd', 'e']);
  assert.deepEqual(suggestTeam({ elements: ['Electro'], avoid: ['Hydro'] }, ctx), ['d', 'e', 'a', 'f']);
});

test('cleanCycles removes elements the game does not have when given the element names', () => {
  const [c] = cleanCycles([cyc('Spiral Abyss', '2026-12-16', [half({ elements: ['Imaginary', 'Pyro'] })])], MODES, ['Pyro', 'Hydro']);
  assert.deepEqual(c.halves[0].elements, ['Pyro']);
  const [d] = cleanCycles([cyc('Spiral Abyss', '2026-12-16', [half({ elements: ['Imaginary'] })])], MODES, ['Pyro', 'Hydro']);
  assert.equal('elements' in d.halves[0], false);
});
