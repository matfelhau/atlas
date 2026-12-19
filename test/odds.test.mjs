import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateCurve, chanceWithin, chanceSeries, pullsFor, guaranteeKnown, oddsSummary, reserveOdds } from '../src/odds.js';
import { PULLS as G } from '../src/games/genshin-pulls.js';
import { PULLS as H } from '../src/games/hsr-pulls.js';

const C = G.character;
const near = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('rate curve: base until soft pity, rising by step, 1 at hard pity', () => {
  const r = rateCurve(C);
  assert.equal(r.length, 90);
  near(r[0], 0.006, 1e-9);
  near(r[72], 0.006, 1e-9); // pull 73
  near(r[73], 0.066, 1e-9); // pull 74
  near(r[74], 0.126, 1e-9); // pull 75
  assert.equal(r[89], 1);
  assert.ok(r.every((x, i) => i === 0 || x >= r[i - 1]));
});

test('hard pity with a guarantee is certain, with 50/50 it is 50%', () => {
  assert.equal(chanceWithin(1, 89, true, C), 1);
  assert.equal(chanceWithin(1, 90, true, C), 1, 'a counter at the hard cap still means the next pull is the 5-star');
  near(chanceWithin(1, 89, false, C), 0.5, 1e-9);
  near(chanceWithin(2, 89, false, C), 0.5 + 0.5 * 0.006, 1e-9);
  assert.equal(chanceWithin(91, 89, false, C), 1);
});

test('zero pulls or no pity gives 0', () => {
  assert.equal(chanceWithin(0, 0, false, C), 0);
  assert.equal(chanceWithin(0, 89, true, C), 0);
  assert.equal(chanceWithin(-5, 10, true, C), 0);
  assert.equal(chanceWithin(NaN, 10, true, C), 0);
});

test('the curve is monotonic in pulls', () => {
  for (const g of [true, false]) for (const pity of [0, 40, 73, 89]) {
    const s = chanceSeries(200, pity, g, C);
    assert.equal(s.length, 201);
    for (let i = 1; i < s.length; i++) assert.ok(s[i] >= s[i - 1], `pity ${pity} pull ${i}`);
    assert.ok(s[200] <= 1);
  }
});

test('soft pity start changes the result: hand-computed values for 74/90', () => {
  // From pity 73, guaranteed: pull 74 hits at 6.6%, pull 75 at 12.6%.
  near(chanceWithin(1, 73, true, C), 0.066, 1e-9);
  near(chanceWithin(2, 73, true, C), 1 - (1 - 0.066) * (1 - 0.126), 1e-9); // 0.183684
  // Without soft pity (starts past hard) the same two pulls are just the base rate.
  const flat = { ...C, softStart: 91 };
  near(chanceWithin(2, 73, true, flat), 1 - 0.994 * 0.994, 1e-9);
  // Soft pity at 63 instead of 74 gives a higher chance at pity 73.
  assert.ok(chanceWithin(5, 73, true, { ...C, softStart: 63 }) > chanceWithin(5, 73, true, C));
  // Guaranteed, from pity 0, 90 pulls is certain (hard pity).
  assert.equal(chanceWithin(90, 0, true, C), 1);
  // 50/50 from 0: certain only after two hard pities.
  assert.ok(chanceWithin(90, 0, false, C) < 1);
  assert.equal(chanceWithin(180, 0, false, C), 1);
});

test('pullsFor finds the smallest count reaching the target', () => {
  assert.equal(pullsFor(0, 0, true, C), 0);
  assert.equal(pullsFor(1, 89, true, C), 1);
  assert.equal(pullsFor(0.5, 89, false, C), 1);
  const n = pullsFor(0.9, 0, false, C);
  assert.ok(chanceWithin(n, 0, false, C) >= 0.9);
  assert.ok(chanceWithin(n - 1, 0, false, C) < 0.9);
  assert.equal(pullsFor(1, 0, true, C), 90);
  // No guarantee and a bad rate cannot be reached inside the cap.
  assert.equal(pullsFor(0.9, 0, false, { base: 0, softStart: 91, step: 0, hard: 2, featured: 0, guaranteeAfterLoss: false }), null);
});

test('weapon banner uses its own curve', () => {
  const w = G.weapon;
  assert.equal(rateCurve(w).length, 80);
  near(chanceWithin(1, 79, false, w), 0.75, 1e-9);
  assert.notEqual(chanceWithin(20, 40, false, w), chanceWithin(20, 40, false, C));
});

const game = {
  id: 'genshin', accent: '#fff', pulls: { rate: 160, banners: [{ id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true }, { id: 'weapon', name: 'Weapon banner', hard: 80, soft: 63, guarantee: true }] },
  savings: { income: [{ id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] },
  patches: { cycle: 42, known: [['1.0', '2026-12-31']] }, rates: G,
};
const NOW = new Date(2026, 11, 21, 12).getTime(); // 10 days before the patch

test('unknown guarantee returns both branches and never picks one', () => {
  const s = oddsSummary(game, { pity: { character: 73 }, wallet: { currency: 0, items: 3 } }, {}, { id: 'x', name: 'Furina' }, NOW);
  assert.equal(guaranteeKnown({ pity: { character: 73 } }, 'character', C), false);
  assert.equal(s.known, false);
  assert.equal(s.now, null);
  assert.equal(s.guaranteed, null);
  near(s.branches.guaranteed.now, chanceWithin(3, 73, true, C), 1e-9);
  near(s.branches.fifty.now, chanceWithin(3, 73, false, C), 1e-9);
  assert.ok(s.branches.guaranteed.now > s.branches.fifty.now);
  assert.ok(s.branches.guaranteed.byPatch >= s.branches.guaranteed.now);
});

test('known guarantee: from the log or the flag', () => {
  const log = [{ banner: 'character', name: 'A', pity: 70, won5050: false, date: '2026-01-01' }];
  assert.equal(guaranteeKnown({ log }, 'character', C), true);
  assert.equal(guaranteeKnown({ log }, 'weapon', C), false, 'a log for another banner says nothing');
  assert.equal(guaranteeKnown({ guaranteed: { character: true } }, 'character', C), true);
  const s = oddsSummary(game, { log, pity: { character: 73 }, guaranteed: { character: true }, wallet: { currency: 1600, items: 0 } }, {}, { id: 'x', name: 'Furina' }, NOW);
  assert.equal(s.branches, undefined);
  assert.equal(s.guaranteed, true);
  assert.equal(s.have, 10);
  near(s.now, chanceWithin(10, 73, true, C), 1e-9);
  assert.equal(s.pullsByPatch, 10 + 10); // 10 days of 160 currency
  near(s.byPatch, chanceWithin(20, 73, true, C), 1e-9);
  assert.equal('atGoal' in s, false, 'there is no savings goal, so no third number');
  assert.equal(s.need50, pullsFor(0.5, 73, true, C));
});

test('no pulls and no pity means 0% now; no patch date leaves byPatch empty', () => {
  const g = { ...game, patches: undefined };
  const s = oddsSummary(g, { guaranteed: { character: true }, wallet: { currency: 0, items: 0 } }, {}, { id: 'x', name: 'F' }, NOW);
  assert.equal(s.now, 0);
  assert.equal(s.byPatch, null);
  assert.equal(s.pullsByPatch, null);
});

test('Q35: a patch without a savings model still uses the available pulls on each track', () => {
  const hsr = { ...game, id: 'hsr', rates: H, savings: undefined, patches: { cycle: 42, known: [['4.8', '2026-12-23']] } };
  for (const track of ['character', 'weapon']) {
    const s = oddsSummary(hsr, { guaranteed: { [track]: true }, wallet: { currency: 160, items: 2 } }, {}, { track }, NOW);
    assert.equal(s.patch?.version, '4.8');
    assert.equal(s.pullsByPatch, 3);
    assert.equal(s.byPatch, s.now);
    const empty = oddsSummary(hsr, {}, {}, { track }, NOW);
    assert.equal(empty.patch?.version, '4.8');
    assert.equal(empty.pullsByPatch, null);
    assert.equal(empty.branches.fifty.byPatch, null);
  }
});

test('HSR character and Light Cone pity never mix', () => {
  const hsr = { ...game, id: 'hsr', rates: H };
  const state = { pity: { character: 80, weapon: 10 }, guaranteed: { character: true }, log: [{ banner: 'weapon', name: 'L', pity: 60, won5050: true, date: '2026-01-01' }], wallet: { currency: 0, items: 8 } };
  const c = oddsSummary(hsr, state, {}, { id: 'c', name: 'C', track: 'character' }, NOW);
  const l = oddsSummary(hsr, state, {}, { id: 'l', name: 'L', track: 'weapon' }, NOW);
  assert.equal(c.pity, 80);
  assert.equal(l.pity, 10);
  near(c.now, chanceWithin(8, 80, true, H.character), 1e-9);
  near(l.now, chanceWithin(8, 10, false, H.weapon), 1e-9);
  assert.equal(c.known, true);
  assert.equal(l.known, true);
  const lOnlyCharPity = oddsSummary(hsr, { pity: { character: 80 }, guaranteed: { character: true }, wallet: { items: 8 } }, {}, { id: 'l', name: 'L', track: 'weapon' }, NOW);
  assert.equal(lOnlyCharPity.pity, 0);
  assert.equal(lOnlyCharPity.known, false, 'the character flag does not make the Light Cone guarantee known');
});

test('unknown track or missing rates gives null', () => {
  assert.equal(oddsSummary(game, {}, {}, { id: 'x', name: 'X', track: 'nope' }, NOW), null);
  assert.equal(oddsSummary({ ...game, rates: null }, {}, {}, { id: 'x', name: 'X' }, NOW), null);
});

test('only games with checked rates list the odds feature', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const games = require('../electron/games/index.cjs');
  const has = (id) => games.find((g) => g.id === id).features.includes('odds');
  assert.equal(has('genshin'), true);
  assert.equal(has('hsr'), true);
  assert.equal(has('zzz'), false);
});

test('no wallet: have is null, now and byPatch are null (never 0), pity numbers stay', () => {
  const s = oddsSummary(game, { pity: { character: 10 }, guaranteed: { character: true } }, {}, { name: 'X' }, NOW);
  assert.equal(s.have, null);
  assert.equal(s.now, null);
  assert.equal(s.byPatch, null);
  assert.equal(s.pullsByPatch, null);
  assert.ok(s.need50 > 0);
  const z = oddsSummary(game, { guaranteed: { character: true }, wallet: { currency: 0, items: 0 } }, {}, { name: 'X' }, NOW);
  assert.equal(z.have, 0, 'a typed zero is a known zero');
  assert.equal(z.now, 0);
});

test('no wallet and unknown guarantee: both branches have null now', () => {
  const s = oddsSummary(game, { pity: { character: 73 } }, {}, { name: 'X' }, NOW);
  assert.equal(s.have, null);
  assert.equal(s.branches.guaranteed.now, null);
  assert.equal(s.branches.fifty.byPatch, null);
});

test('reserveOdds: known guarantee equals chanceWithin, unknown gives both branches, missing input gives null', () => {
  const game = { pulls: { banners: [{ id: 'character', name: 'Character banner' }] }, rates: G };
  const target = { id: 'furina', name: 'Furina', track: 'character' };
  const known = { pity: { character: 40 }, guaranteed: { character: true } };
  const r = reserveOdds(game, known, target, 60);
  assert.equal(r.known, true);
  assert.equal(r.name, 'Furina');
  near(r.chance, chanceWithin(60, 40, true, C), 1e-12);
  const unk = reserveOdds(game, {}, target, 60);
  assert.equal(unk.known, false);
  assert.equal(unk.chance, null);
  near(unk.branches.guaranteed, chanceWithin(60, 0, true, C), 1e-12);
  near(unk.branches.fifty, chanceWithin(60, 0, false, C), 1e-12);
  assert.ok(unk.branches.guaranteed > unk.branches.fifty);
  assert.equal(reserveOdds(game, known, target, null), null);
  assert.equal(reserveOdds(game, known, null, 60), null);
  assert.equal(reserveOdds({ ...game, rates: {} }, known, target, 60), null);
  assert.equal(reserveOdds(game, known, target, 0).chance, 0);
});

import { featuredLine, featuredBranches } from '../src/odds.js';

test('M24: 100% with 60 pity, known guarantee and 30 free pulls only shows with the "is featured" condition', () => {
  const game = { id: 'genshin', pulls: { banners: [{ id: 'character', name: 'Character banner' }] }, rates: { character: C } };
  const state = { pity: { character: 60 }, guaranteed: { character: true } };
  // A limited character that is not on the current banner: the chance still computes to 100%.
  const r = reserveOdds(game, state, { id: 'x', name: 'Skirk', track: 'character' }, 30);
  assert.equal(r.known, true);
  assert.equal(r.chance, 1);
  const line = featuredLine(r.name, r.chance, 30);
  assert.equal(line, 'If Skirk is featured: 100% with 30 pulls');
  assert.doesNotMatch(line, /^\d+%/);
  assert.doesNotMatch(line, /[–—-]/);
  assert.match(featuredLine('Skirk', 0.4, 10, 'by 4.8'), /^If Skirk is featured: 40% with 10 pulls by 4\.8$/);
  assert.match(featuredBranches('Skirk', { guaranteed: 1, fifty: 0.5 }, 30), /^Guarantee unknown\. If Skirk is featured and guaranteed: 100% with 30 pulls\. If Skirk is featured and 50\/50: 50% with 30 pulls\.$/);
});

test('splitLabel reads the featured rate of the banner: 50/50 for characters, 75/25 for Light Cones and weapons', async () => {
  const { splitLabel, featuredBranches } = await import('../src/odds.js');
  assert.equal(splitLabel(H.character), '50/50');
  assert.equal(splitLabel(H.weapon), '75/25');
  assert.equal(splitLabel({ featured: 0.625 }), '63/37');
  assert.equal(splitLabel(undefined), '50/50');
  assert.match(featuredBranches('X', { guaranteed: 1, fifty: 0.5 }, 5, '75/25'), /featured and 75\/25: 50%/);
  assert.match(featuredBranches('X', { guaranteed: 1, fifty: 0.5 }, 5), /featured and 50\/50: 50%/);
});

test('oddsSummary carries the split of its own track', () => {
  const game = { pulls: { rate: 160, banners: [{ id: 'character', name: 'Character banner' }, { id: 'weapon', name: 'Light Cone banner' }] }, rates: H };
  assert.equal(oddsSummary(game, {}, {}, { id: 'x', name: 'X', track: 'weapon' }).split, '75/25');
  assert.equal(oddsSummary(game, {}, {}, { id: 'x', name: 'X', track: 'character' }).split, '50/50');
});
