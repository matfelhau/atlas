// Hall of fame (src/records.js): rangering, rekordlogg, karakterrekorder og spill uten stat-oppsett.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entriesFor, rank, podium, bestPiece, recordLog, recordSeries, holdingSince, characterRecord, characterRecords, recordLine, acrossGames, formatValue } from '../src/records.js';
import { RECORDS } from '../src/games/genshin-records.js';
import { menuFor } from '../src/workspace.js';
import { features } from '../src/games/registry.js';

const DEF = { key: 'v', label: 'Crit value', unit: '', digits: 1, value: (b) => b?.v ?? null, piece: (r) => r?.v ?? null };
const ER = { key: 'er', label: 'ER', unit: '%', digits: 1, value: (b) => b?.er ?? null };
const entry = (id, v, snaps = [], extra = {}) => ({ id, name: id.toUpperCase(), build: v === null ? null : { v, ...extra }, snaps: snaps.map(([at, sv]) => ({ at, build: { v: sv } })) });
const at = (d) => Date.UTC(2026, 10, d);
const fmt = (ms) => new Date(ms).toISOString().slice(0, 10);

test('rank orders by value, ties share a place, ties sort by name', () => {
  const r = rank([entry('b', 50), entry('a', 50), entry('c', 40), entry('d', 60)], DEF);
  assert.deepEqual(r.map((x) => [x.id, x.rank]), [['d', 1], ['a', 2], ['b', 2], ['c', 4]]);
});

test('rank skips empty, zero and unread values; empty roster gives nothing', () => {
  assert.deepEqual(rank([], DEF), []);
  assert.deepEqual(rank(undefined, DEF), []);
  assert.deepEqual(rank([entry('a', null), entry('b', 0), entry('c', NaN), entry('d', 12)], DEF).map((x) => x.id), ['d']);
  assert.deepEqual(podium(rank([], DEF)), []);
});

test('podium holds places 1-3, including ties at the edge (max five)', () => {
  const r = rank([entry('a', 9), entry('b', 8), entry('c', 7), entry('d', 7), entry('e', 6)], DEF);
  assert.deepEqual(podium(r).map((x) => x.id), ['a', 'b', 'c', 'd']);
});

test('best single piece needs def.piece and relics', () => {
  const e = [entry('a', 1, [], { relics: [{ slot: 'flower', v: 10 }, { slot: 'circlet', v: 21.8 }] }), entry('b', 1, [], { relics: [{ v: 5 }] })];
  const p = bestPiece(e, DEF);
  assert.equal(p.id, 'a');
  assert.equal(p.slot, 'circlet');
  assert.equal(p.value, 21.8);
  assert.equal(bestPiece(e, ER), null);
  assert.equal(bestPiece([entry('a', 1)], DEF), null);
});

test('record log: first scan, a take-over, an own improvement', () => {
  const e = [entry('xq', 1, [[at(1), 40], [at(20), 45]]), entry('ay', 1, [[at(5), 30], [at(10), 50]])];
  const log = recordLog(e, DEF);
  assert.deepEqual(log.map((l) => [fmt(l.at), l.id, l.kind, l.delta]), [
    ['2026-11-01', 'xq', 'first', null],
    ['2026-11-10', 'ay', 'took', 10],
  ]);
  assert.equal(log[1].fromName, 'XQ');
  const e2 = [entry('xq', 1, [[at(1), 40], [at(3), 44]])];
  assert.deepEqual(recordLog(e2, DEF).map((l) => [l.kind, l.delta]), [['first', null], ['improved', 4]]);
});

test('record log: leader falling hands the lead over; a tie keeps the sitting leader', () => {
  const e = [entry('a', 1, [[at(1), 50], [at(9), 20]]), entry('b', 1, [[at(2), 50], [at(3), 30]])];
  const log = recordLog(e, DEF);
  // a leads from day 1; b ties on day 2 (a keeps it); a falls on day 9 so b (30) inherits.
  assert.deepEqual(log.map((l) => [l.id, l.kind]), [['a', 'first'], ['b', 'inherited']]);
  assert.equal(log[1].delta, null);
});

test('record log: same-time snapshots count once, empty history gives an empty log', () => {
  assert.deepEqual(recordLog([], DEF), []);
  assert.deepEqual(recordLog([entry('a', 5)], DEF), []);
  const log = recordLog([entry('a', 1, [[at(1), 10]]), entry('b', 1, [[at(1), 12]])], DEF);
  assert.deepEqual(log.map((l) => [l.id, l.kind]), [['b', 'first']]);
  assert.deepEqual(recordSeries(log), [{ at: at(1), value: 12 }]);
});

test('record log ignores snapshots without a value', () => {
  const e = [entry('a', 1, [[at(1), 0], [at(2), 18]])];
  assert.deepEqual(recordLog(e, DEF).map((l) => [fmt(l.at), l.value]), [['2026-11-02', 18]]);
});

test('holdingSince: start of the current unbroken reign, null for non-leaders', () => {
  const e = [entry('a', 1, [[at(1), 40], [at(15), 55]]), entry('b', 1, [[at(5), 45], [at(8), 70]]), entry('c', 1, [])];
  const log = recordLog(e, DEF);
  assert.equal(holdingSince(log, 'b'), at(5)); // took over on day 5, improved on day 8
  assert.equal(holdingSince(log, 'a'), null);
  assert.equal(holdingSince(log, 'c'), null);
  assert.equal(holdingSince([], 'a'), null);
  // improving while leading keeps the original date
  const own = recordLog([entry('a', 1, [[at(1), 40], [at(4), 45]])], DEF);
  assert.equal(holdingSince(own, 'a'), at(1));
});

test('characterRecord: leader, runner-up with gap, no value, no history', () => {
  const e = [entry('a', 60, [[at(1), 60]]), entry('b', 48.5, [[at(2), 48.5]]), entry('n', null), entry('h', 30)];
  const a = characterRecord(e, DEF, 'a');
  assert.equal(a.first, true);
  assert.equal(a.since, at(1));
  assert.equal(a.gap, 0);
  const b = characterRecord(e, DEF, 'b');
  assert.deepEqual([b.rank, b.first, b.gap, b.leader.id, b.since], [2, false, 11.5, 'a', null]);
  assert.equal(characterRecord(e, DEF, 'n'), null);
  assert.equal(characterRecord(e, DEF, 'missing'), null);
  // a character with a build but no history: still ranked, no date
  const h = characterRecord([entry('h', 30)], DEF, 'h');
  assert.deepEqual([h.first, h.since], [true, null]);
});

test('recordLine: crown text with date, gap text, nothing when alone or no stats', () => {
  const e = [entry('a', 60, [[at(1), 60]]), entry('b', 48.5, [[at(2), 48.5]])];
  assert.equal(recordLine(characterRecords(e, [DEF], 'a'), fmt).text, 'Best crit value in your roster since 2026-11-01');
  const b = recordLine(characterRecords(e, [DEF], 'b'), fmt);
  assert.equal(b.first, false);
  assert.equal(b.text, '#2 for crit value in your roster, 11.5 from the record');
  assert.equal(recordLine(characterRecords([entry('a', 60)], [DEF], 'a'), fmt), null);
  assert.equal(recordLine(characterRecords(e, [], 'a'), fmt), null);
  assert.equal(recordLine(characterRecords(e, undefined, 'a'), fmt), null);
  const er = [{ ...entry('a', 1), build: { er: 250 } }, { ...entry('b', 1), build: { er: 200 } }];
  assert.equal(recordLine(characterRecords(er, [ER], 'a'), fmt).text, 'Best ER in your roster');
});

test('entriesFor merges builds and history by game id and alt ids, oldest snapshot first', () => {
  const chars = [{ id: 'raiden', name: 'Raiden', icon: 'r.png' }, { id: 'ghost', name: 'Ghost' }, { id: 'old', name: 'Old' }];
  const det = { raiden: { enka: 7 }, ghost: { enka: 9 }, old: { enka: 5, alt: [6] } };
  const builds = { chars: { 7: { v: 3 } } };
  const history = { 7: [{ at: 20, build: { v: 3 } }, { at: 10, build: { v: 2 } }], 6: [{ at: 1, build: { v: 1 } }] };
  const e = entriesFor(chars, builds, history, (c) => det[c.id]);
  assert.deepEqual(e.map((x) => x.id), ['raiden', 'old']);
  assert.deepEqual(e[0].snaps.map((s) => s.at), [10, 20]);
  assert.equal(e[0].icon, 'r.png');
  assert.equal(e[1].build, null);
  assert.deepEqual(entriesFor(undefined, undefined, undefined, undefined), []);
});

test('acrossGames skips games without stat config or builds', () => {
  const a = acrossGames([
    { game: { id: 'g1' }, stats: [DEF, ER], entries: [entry('a', 5), entry('b', 5)] },
    { game: { id: 'g2' }, stats: undefined, entries: [entry('a', 5)] },
    { game: { id: 'g3' }, stats: [DEF], entries: [] },
    { game: { id: 'g4' }, stats: [], entries: [entry('a', 5)] },
  ]);
  assert.equal(a.length, 1);
  assert.equal(a[0].game.id, 'g1');
  assert.deepEqual(a[0].champions.map((c) => [c.def.key, c.tied, c.count]), [['v', 2, 2]]);
  assert.deepEqual(acrossGames(undefined), []);
});

test('formatValue: decimals, thousands, unit, unread', () => {
  assert.equal(formatValue(DEF, 42.84), '42.8');
  assert.equal(formatValue({ digits: 0 }, 51204), '51,204');
  assert.equal(formatValue(ER, 268), '268.0%');
  assert.equal(formatValue(ER, null), '–');
});

test('genshin stat config reads crit value, ATK and ER; unread stats are not ranked', () => {
  const build = { relics: [{ subs: [{ prop: 'FIGHT_PROP_CRITICAL', value: 10 }, { prop: 'FIGHT_PROP_CRITICAL_HURT', value: 20 }] }], stats: { atk: 2100, er: 120.5 } };
  const by = Object.fromEntries(RECORDS.stats.map((s) => [s.key, s]));
  assert.equal(by.cv.value(build), 40);
  assert.equal(by.atk.value(build), 2100);
  assert.equal(by.er.value(build), 120.5);
  assert.equal(by.em.value(build), null);
  assert.equal(by.cv.value({ relics: [], stats: {} }), null);
  assert.equal(by.cv.piece(build.relics[0]), 40);
});

test('hall of fame sits in the Progress section only for games with the records feature', () => {
  const game = { id: 'g', genre: 'gacha', pulls: null };
  const mods = { g: { characters: [], loadDetails() {}, records: RECORDS } };
  const withIt = features({ ...game, features: ['records'] }, mods);
  assert.deepEqual(withIt, ['records']);
  const menu = menuFor(game, withIt);
  const prog = menu.find((s) => s.key === 'progress');
  assert.ok(prog.items.some((i) => i.key === 'hall-of-fame' && i.href === '#/game/g/hall-of-fame'));
  // a module without stat config hides the page
  assert.deepEqual(features({ ...game, features: ['records'] }, { g: { characters: [], loadDetails() {} } }), []);
  assert.equal(menuFor(game, []).some((s) => s.items.some((i) => i.key === 'hall-of-fame')), false);
});
