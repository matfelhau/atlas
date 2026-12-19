// Ukentlige bosser (src/weeklyBosses.js, electron/weeklybosses.cjs): ukenøkkel, rabatt, rader og lagring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { weekKey, discountLeft, bossNeeds, bossList, allBosses, read, applyToggle, UNKNOWN } from '../src/weeklyBosses.js';

const require = createRequire(import.meta.url);
const Store = require('../electron/store.cjs');

const reset = { hour: 4, utcOffset: 1 }; // 04:00 servertid (Europa, UTC+1)
const games = [{ id: 'genshin', checklist: { reset } }, { id: 'bare' }];
// Mandag 2026-12-14 04:00 i UTC+1 = 03:00 UTC.
const MON = Date.UTC(2026, 11, 14, 3, 0);
const details = {
  materials: {
    113001: { name: 'Hurricane Seed', boss: { id: 'dvalin', name: 'Stormterror' } },
    113002: { name: 'Lightning Prism', boss: { id: 'dvalin', name: 'Stormterror' } },
    113003: { name: 'Basalt Pillar', boss: { id: 'regisvine', name: 'Regisvine' } },
    113004: { name: 'Mystery Part' },
    113005: { name: 'Unused Drop', boss: { id: 'andrius', name: 'Andrius' } },
    104301: { name: 'Teachings' },
  },
  characters: {
    a: { costs: { talent: { lvl7: [[104301, 4], [113001, 1]], lvl8: [[113001, 1], [113002, 1]], lvl9: [[113003, 2]] } } },
    b: { costs: { talent: { lvl7: [[113001, 1]], lvl8: [[113004, 1]] } } },
  },
};
const step = (char, from, to) => ({ id: `${char}${from}`, char, kind: 'talent', slot: 0, from, to });

test('week resets on Monday 04:00 server time and not before', () => {
  assert.equal(weekKey(MON, reset), '2026-12-14');
  assert.equal(weekKey(MON - 1, reset), '2026-12-07');
  assert.equal(weekKey(Date.UTC(2026, 11, 14, 2, 59, 59), reset), '2026-12-07');
  assert.equal(weekKey(Date.UTC(2026, 11, 20, 22, 59), reset), '2026-12-14'); // Sun night
  assert.equal(weekKey(Date.UTC(2026, 11, 21, 3, 0), reset), '2026-12-21');
  assert.equal(weekKey(NaN, reset), null);
  assert.equal(weekKey(MON, null), null);
});

test('discounted runs left is 3 minus the ticks, never below 0', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(discountLeft), [3, 2, 1, 0, 0, 0]);
  assert.equal(discountLeft(undefined), 3);
});

test('a boss whose materials are not needed is marked skip', () => {
  const needs = bossNeeds([step('a', 6, 8)], details);
  const rows = bossList(needs, allBosses(details), []);
  assert.deepEqual(rows.map((r) => [r.bossId, r.state]), [['dvalin', 'needed'], ['andrius', 'skip'], ['regisvine', 'skip']]);
  assert.equal(rows.at(-1).state, 'skip');
  // Lvl 9 now needed too: regisvine becomes needed.
  const more = bossList(bossNeeds([step('a', 6, 9)], details), allBosses(details), []);
  assert.equal(more.find((r) => r.bossId === 'regisvine').state, 'needed');
});

test('needs add up materials and characters per boss', () => {
  const [d] = bossNeeds([step('a', 6, 8), step('b', 6, 7)], details);
  assert.equal(d.bossId, 'dvalin');
  assert.deepEqual(d.materials, [{ id: 113001, need: 3 }, { id: 113002, need: 1 }]);
  assert.deepEqual(d.chars, ['a', 'b']);
  assert.deepEqual(bossNeeds([{ id: 'x', char: 'a', kind: 'level', from: 1, to: 80 }], details), []);
  assert.deepEqual(bossNeeds(null, details), []);
  assert.deepEqual(bossNeeds([step('ghost', 1, 5)], details), []);
});

test('an unknown boss for a material is grouped as unknown', () => {
  const needs = bossNeeds([step('b', 6, 8)], details);
  const unknown = needs.find((n) => n.bossId === UNKNOWN);
  assert.equal(unknown.name, 'Source unknown');
  assert.deepEqual(unknown.materials, [{ id: 113004, need: 1 }]);
  const rows = bossList(needs, allBosses(details), []);
  assert.equal(rows.find((r) => r.bossId === UNKNOWN).state, 'needed');
  assert.equal(rows.findIndex((r) => r.bossId === UNKNOWN) > rows.findIndex((r) => r.bossId === 'dvalin'), true);
});

test('sorting and prices: more needed first, skip last, full price after three ticks', () => {
  const needs = bossNeeds([step('a', 6, 9), step('b', 6, 7)], details);
  const rows = bossList(needs, allBosses(details), []);
  assert.deepEqual(rows.map((r) => r.bossId), ['dvalin', 'regisvine', 'andrius']);
  assert.deepEqual(rows.map((r) => r.price), [30, 30, 30]);
  const three = bossList(needs, [...allBosses(details), { id: 'x1', name: 'X1' }, { id: 'x2', name: 'X2' }], ['andrius', 'x1', 'x2']);
  assert.deepEqual(three.filter((r) => r.state === 'done').map((r) => r.price), [30, 30, 30]);
  assert.deepEqual(three.filter((r) => r.state !== 'done').map((r) => r.price), [60, 60]);
  const four = bossList(needs, allBosses(details), ['andrius', 'dvalin', 'regisvine']);
  assert.ok(four.every((r) => r.state === 'done'));
});

test('a ticked boss stays done and never shows as needed again', () => {
  const needs = bossNeeds([step('a', 6, 8)], details);
  const rows = bossList(needs, allBosses(details), ['dvalin']);
  const d = rows.find((r) => r.bossId === 'dvalin');
  assert.equal(d.state, 'done');
  assert.equal(rows[0].bossId, 'dvalin'); // no other needed boss: done comes before skip
  assert.equal(rows.at(-1).state, 'skip');
  // A ticked boss the data no longer knows still shows as done.
  assert.equal(bossList([], [], ['gone'])[0].state, 'done');
  // Without targets every boss is skip.
  assert.ok(bossList([], allBosses(details), []).every((r) => r.state === 'skip'));
});

test('toggle ticks and unticks, and rejects bad input', () => {
  const a = applyToggle({}, games, 'genshin', 'dvalin', MON);
  assert.deepEqual(a, { genshin: { week: '2026-12-14', done: ['dvalin'] } });
  const b = applyToggle(a, games, 'genshin', 'andrius', MON + 1000);
  assert.deepEqual(b.genshin.done, ['dvalin', 'andrius']);
  assert.deepEqual(applyToggle(b, games, 'genshin', 'dvalin', MON + 2000).genshin.done, ['andrius']);
  assert.deepEqual(applyToggle(a, games, 'genshin', 'dvalin', MON), {});
  assert.equal(applyToggle(a, games, 'bare', 'dvalin', MON), null); // game without reset
  assert.equal(applyToggle(a, games, 'nope', 'dvalin', MON), null);
  assert.equal(applyToggle(a, games, 'genshin', '', MON), null);
  assert.equal(applyToggle(a, games, 'genshin', 5, MON), null);
  assert.equal(applyToggle(a, games, 'genshin', 'dvalin', NaN), null);
  assert.deepEqual(a, { genshin: { week: '2026-12-14', done: ['dvalin'] } }, 'input is not changed');
});

test('ticks are cleared after the weekly reset, and bad stored data is dropped', () => {
  const saved = { genshin: { week: '2026-12-14', done: ['dvalin', 'dvalin', 7, ''] }, nope: { week: '2026-12-14', done: ['x'] }, bare: { week: '2026-12-14', done: ['x'] } };
  assert.deepEqual(read(saved, games, MON + 3 * 864e5), { genshin: { week: '2026-12-14', done: ['dvalin'] } });
  assert.deepEqual(read(saved, games, MON + 7 * 864e5 - 1), { genshin: { week: '2026-12-14', done: ['dvalin'] } });
  assert.deepEqual(read(saved, games, MON + 7 * 864e5), {}, 'next Monday 04:00 clears');
  assert.deepEqual(read(null, games, MON), {});
  assert.deepEqual(read({ genshin: 'x' }, games, MON), {});
  // Ticking in a new week starts from empty.
  assert.deepEqual(applyToggle(saved, games, 'genshin', 'andrius', MON + 7 * 864e5).genshin, { week: '2026-12-21', done: ['andrius'] });
});

test('ticks survive an app restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wb-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.weeklyBosses, {});
  s.data.weeklyBosses = applyToggle(s.data.weeklyBosses, games, 'genshin', 'dvalin', MON + 1000);
  s.flush();
  const again = new Store(dir);
  assert.deepEqual(read(again.data.weeklyBosses, games, MON + 2 * 864e5), { genshin: { week: '2026-12-14', done: ['dvalin'] } });
  assert.deepEqual(read(again.data.weeklyBosses, games, MON + 7 * 864e5), {});
});

test('the shipped game data links every weekly boss material to a real boss', async () => {
  const { readFile } = await import('node:fs/promises');
  const { bossNeeds, allBosses, bossList } = await import('../src/weeklyBosses.js');
  const { isBoss } = await import('../src/upgrades.js');
  const details = JSON.parse(await readFile(new URL('../src/data/genshin-details.json', import.meta.url), 'utf8'));
  // Talentene bruker bare ukeboss-materialer; alle disse skal ha en boss (normale bosser er også 113xxx, men brukes ikke her).
  const talentMats = new Set();
  for (const c of Object.values(details.characters)) for (const lvl of Object.values(c.costs?.talent || {})) for (const [id] of lvl) if (isBoss(id)) talentMats.add(String(id));
  assert.ok(talentMats.size >= 40);
  for (const id of talentMats) assert.ok(details.materials[id]?.boss?.name, `${id} has a boss`);
  const bosses = allBosses(details);
  assert.ok(bosses.length >= 10);
  const needs = bossNeeds([{ kind: 'talent', char: 'raiden-shogun', from: 9, to: 10 }], details);
  assert.equal(needs.some((n) => n.bossId === 'unknown'), false, 'no Source unknown with real data');
  assert.ok(needs[0].name && String(needs[0].materials[0].id) === '113025');
  const rows = bossList(needs, bosses, []);
  assert.equal(rows[0].state, 'needed');
  assert.equal(rows.filter((r) => r.state === 'needed').length, 1);
});

test('doneThisWeek ignores ticks from another week and missing data', async () => {
  const { doneThisWeek, weekKey } = await import('../src/weeklyBosses.js');
  const now = Date.UTC(2026, 11, 16, 12);
  const week = weekKey(now);
  assert.deepEqual(doneThisWeek({ week, done: ['a', 'b'] }, now), ['a', 'b']);
  assert.deepEqual(doneThisWeek({ week: '2020-W01', done: ['a'] }, now), [], 'old week');
  assert.deepEqual(doneThisWeek({ week }, now), [], 'done missing');
  assert.deepEqual(doneThisWeek(null, now), []);
});

// ---- #151 Echo of War: the widget reads its rules from the game file ----
import { rulesOf, bossesFor, resetText, noteText, DISCOUNTED_RUNS, FULL_PRICE } from '../src/weeklyBosses.js';
import { BOSS_RUN } from '../src/upgrades.js';

const gamesFile = require('../electron/games/index.cjs');
const echo = { runs: 3, cost: 40, after: 0, unit: 'power' };

test('rulesOf reads game.weeklyBosses and is null without it', () => {
  assert.deepEqual(rulesOf({ weeklyBosses: { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power', bosses: [] } }), { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power' });
  assert.deepEqual(rulesOf({ weeklyBosses: { name: 'W', runs: 3, cost: 30, after: 60, unit: 'resin', bosses: null } }), { name: 'W', runs: 3, cost: 30, after: 60, unit: 'resin' });
  assert.equal(rulesOf({}), null);
  assert.equal(rulesOf(null), null);
  assert.equal(rulesOf({ weeklyBosses: 'x' }), null);
});

test('Genshin config equals the built-in constants', () => {
  const g = gamesFile.find((x) => x.id === 'genshin');
  assert.deepEqual(rulesOf(g), { name: 'Weekly bosses', runs: DISCOUNTED_RUNS, cost: BOSS_RUN, after: FULL_PRICE, unit: 'resin' });
  assert.equal(g.weeklyBosses.bosses, null);
});

test('bossesFor uses the config list, or falls back to the details file', () => {
  const list = [{ id: 'a', name: 'A' }];
  assert.deepEqual(bossesFor({ weeklyBosses: { bosses: list } }, details), list);
  assert.deepEqual(bossesFor({ weeklyBosses: { bosses: [] } }, details), []);
  assert.deepEqual(bossesFor({ weeklyBosses: { bosses: null } }, details), allBosses(details));
  assert.deepEqual(bossesFor({}, details), allBosses(details));
  assert.deepEqual(bossesFor({}, null), []);
});

test('discountLeft takes the runs of the game and gives null when unknown', () => {
  assert.equal(discountLeft(2, 3), 1);
  assert.equal(discountLeft(5, 3), 0);
  assert.equal(discountLeft(1, null), null);
  assert.equal(discountLeft(0, 4), 4);
});

test('bossList without a plan gives open rows, never skip, and sorts open before done', () => {
  const bosses = [{ id: 'b', name: 'Beta' }, { id: 'a', name: 'Alpha' }, { id: 'c', name: 'Gamma' }];
  const rows = bossList([], bosses, ['a'], echo, false);
  assert.deepEqual(rows.map((r) => [r.bossId, r.state]), [['b', 'open'], ['c', 'open'], ['a', 'done']]);
  assert.equal(rows.some((r) => r.state === 'skip'), false);
  // Needs are ignored when unknown.
  const withNeeds = bossList(bossNeeds([step('a', 6, 8)], details), allBosses(details), [], echo, false);
  assert.ok(withNeeds.every((r) => r.state === 'open' && r.needs === null));
});

test('prices: cost while runs are left, then after, and null when unknown', () => {
  const bosses = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const rules = { runs: 2, cost: 40, after: 80 };
  const price = (done) => Object.fromEntries(bossList([], bosses, done, rules, false).map((r) => [r.bossId, r.price]));
  assert.deepEqual(price([]), { a: 40, b: 40, c: 40, d: 40 });
  assert.deepEqual(price(['a']), { a: 40, b: 40, c: 40, d: 40 });
  assert.deepEqual(price(['a', 'b']), { a: 40, b: 40, c: 80, d: 80 });
  assert.deepEqual(price(['a', 'b', 'c']), { a: 40, b: 40, c: 80, d: 80 }, 'a tick past the limit pays after');
  const unknown = bossList([], bosses, [], { runs: null, cost: null, after: null }, false);
  assert.ok(unknown.every((r) => r.price === null && r.noRuns === false));
  const noCost = bossList([], bosses, [], { runs: 3, cost: null, after: 60 }, false);
  assert.ok(noCost.every((r) => r.price === null));
  const tickedUnknownRuns = bossList([], bosses, ['a'], { runs: null, cost: 40, after: 0 }, false);
  assert.equal(tickedUnknownRuns.find((r) => r.bossId === 'a').price, null);
});

test('noRuns when after is 0 and no runs are left', () => {
  const bosses = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const rows = bossList([], bosses, ['a', 'b', 'c'], echo, false);
  const open = rows.find((r) => r.bossId === 'd');
  assert.deepEqual([open.noRuns, open.price], [true, null]);
  assert.equal(rows.find((r) => r.bossId === 'a').noRuns, false);
  assert.equal(rows.find((r) => r.bossId === 'a').price, 40);
  const some = bossList([], bosses, ['a'], echo, false);
  assert.ok(some.every((r) => r.noRuns === false));
  // after unknown (null): no "No runs left", just an unknown price.
  const unk = bossList([], bosses, ['a', 'b', 'c'], { runs: 3, cost: 40, after: null }, false).find((r) => r.bossId === 'd');
  assert.deepEqual([unk.noRuns, unk.price], [false, null]);
});

test('a ticked row past the limit with after 0 is free, not unknown', () => {
  const bosses = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const rows = bossList([], bosses, ['a', 'b', 'c', 'd'], echo, false);
  assert.equal(rows.find((r) => r.bossId === 'd').price, 0);
  assert.equal(rows.find((r) => r.bossId === 'c').price, 40);
  const unknownAfter = bossList([], bosses, ['a', 'b', 'c', 'd'], { runs: 3, cost: 40, after: null }, false);
  assert.equal(unknownAfter.find((r) => r.bossId === 'd').price, null, 'null only when after is unknown');
});

test('default arguments give the old Genshin rows', () => {
  const rows = bossList(bossNeeds([step('a', 6, 8)], details), allBosses(details), ['regisvine']);
  assert.equal(rows.find((r) => r.bossId === 'dvalin').price, 30);
  assert.equal(rows.find((r) => r.bossId === 'regisvine').price, 30);
  const four = bossList([], ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id })), ['a', 'b', 'c', 'd']);
  assert.equal(four.find((r) => r.bossId === 'e').price, 60);
  assert.equal(four.find((r) => r.bossId === 'd').price, 60);
  assert.ok(four.every((r) => r.noRuns === false));
});

test('resetText builds "Monday HH:00" from the reset hour', () => {
  assert.equal(resetText({ hour: 4, utcOffset: 1 }), 'Monday 04:00');
  assert.equal(resetText({ hour: 0, utcOffset: 8 }), 'Monday 00:00');
  assert.equal(resetText({ hour: 23 }), 'Monday 23:00');
  assert.equal(resetText({ hour: 24 }), '');
  assert.equal(resetText({ hour: 'x' }), '');
  assert.equal(resetText(null), '');
});

test('noteText has three forms', () => {
  const r = { hour: 4, utcOffset: 1 };
  assert.equal(noteText(2, { runs: 3, after: 60 }, r), '2 of 3 discounted runs left this week · resets Monday 04:00');
  assert.equal(noteText(1, { runs: 3, after: 0 }, r), '1 of 3 runs left this week · resets Monday 04:00');
  assert.equal(noteText(1, { runs: 3, after: null }, r), '1 of 3 runs left this week · resets Monday 04:00');
  assert.equal(noteText(null, { runs: null, after: null }, r), 'Runs per week unknown · resets Monday 04:00');
  assert.equal(noteText(null, { runs: null }, null), 'Runs per week unknown');
});

test('applyToggle for hsr keeps genshin ticks', () => {
  const both = [{ id: 'genshin', checklist: { reset } }, { id: 'hsr', checklist: { reset } }];
  const a = applyToggle({}, both, 'genshin', 'dvalin', MON);
  const b = applyToggle(a, both, 'hsr', 'echo-boss', MON + 1000);
  assert.deepEqual(b.genshin.done, ['dvalin']);
  assert.deepEqual(b.hsr.done, ['echo-boss']);
  assert.deepEqual(applyToggle(b, both, 'hsr', 'echo-boss', MON + 2000).genshin.done, ['dvalin']);
  const real = gamesFile.map((g) => ({ id: g.id, checklist: g.checklist }));
  assert.ok(applyToggle({}, real, 'hsr', 'x', MON));
});

test('discountLeft used directly as a map callback still counts three runs', () => {
  assert.deepEqual([0, 1, 4].map(discountLeft), [3, 2, 0]);
});
