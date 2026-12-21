import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bookGroups, farmGrid, farmToday, stepsFor, unknownSteps, dayChange, todayLines, farmData, serverOf } from '../src/farmDays.js';
import { groupBySource } from '../src/sharedFarming.js';
import { stepCost, SERVER } from '../src/upgrades.js';

const real = createRequire(import.meta.url)('../src/data/genshin-details.json');
const ALL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const books = (name, days) => ({ name: `Teachings of ${name}`, ...(days ? { days } : {}) });
const chars = (id) => ({ costs: { talent: { lvl2: [[id, 4]], lvl3: [[id, 2]] } } });
const details = {
  materials: {
    1: books('Alpha', ['Monday', 'Thursday', 'Sunday']),
    2: books('Beta', ['Wednesday', 'Saturday', 'Sunday']),
    3: books('Gamma', ['Friday']),
    4: books('Any', ALL),
    5: books('Lost'),
    6: books('Empty', []),
  },
  characters: { a: chars(1), b: chars(1), c: chars(2), d: chars(3), e: chars(4), f: chars(5), g: chars(6), half: { costs: { talent: { lvl2: [[1, 3]] } } } },
};
const talent = (char, id = char, extra = {}) => ({ id: `s-${id}`, char, kind: 'talent', slot: 1, from: 1, to: 3, ...extra });
const level = { id: 'lv', char: 'a', kind: 'level', from: 80, to: 90 };
// 2026-12-21 is a Monday.
const at = (day, hour = 12) => Date.UTC(2026, 11, day, hour - SERVER.offset);
const ids = (list) => list.map((g) => g.source.id);

test('bookGroups keeps only book domains, with the numbers of By source', () => {
  const queue = [talent('a'), talent('b'), talent('c'), level];
  const groups = bookGroups(queue, details, at(21));
  assert.deepEqual(ids(groups), ['books-alpha', 'books-beta']);
  const source = groupBySource(queue, details, at(21)).filter((g) => g.source.kind === 'domain');
  assert.deepEqual(groups.map(({ known, ...g }) => g), source);
  assert.deepEqual(groups[0].chars, ['a', 'b']);
});

test('bookGroups says whether the open days are known', () => {
  const of = (char) => bookGroups([talent(char)], details, at(21))[0].known;
  assert.equal(of('a'), 'days');
  assert.equal(of('e'), 'any');
  assert.equal(of('f'), 'unknown');
  assert.equal(of('g'), 'unknown');
});

test('a step with unknown cost is in no group, and bad input gives nothing', () => {
  assert.deepEqual(bookGroups([talent('half')], details, at(21)), []);
  assert.deepEqual(bookGroups([talent('nobody'), { bad: true }, null], details, at(21)), []);
  assert.deepEqual(bookGroups(undefined, details), []);
  assert.deepEqual(bookGroups([talent('a')], null), []);
});

test('farmGrid is Monday first and marks the server day', () => {
  const groups = bookGroups([talent('a'), talent('c'), talent('f'), talent('e')], details, at(23));
  const today = (now, server) => farmGrid(groups, now, server).cols.filter((c) => c.today).map((c) => c.weekday);
  assert.deepEqual(farmGrid(groups, at(23)).cols.map((c) => c.weekday), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(today(at(23)), [3]);
  assert.deepEqual(today(at(27)), [0]);
  assert.deepEqual(today(at(23, 3) + 59 * 60000), [2]);
  assert.deepEqual(today(at(23, 4)), [3]);
  assert.deepEqual(today(at(23, 4), { reset: 4, offset: -5 }), [2], 'a server further west is still on Tuesday');
  const rows = Object.fromEntries(farmGrid(groups, at(23)).rows.map((r) => [r.name, r.cells]));
  assert.deepEqual(rows['Alpha books'], [true, false, false, true, false, false, true]);
  assert.deepEqual(rows['Beta books'], [false, false, true, false, false, true, true]);
  assert.deepEqual(rows['Lost books'], Array(7).fill(false));
  assert.deepEqual(rows['Any books'], Array(7).fill(true));
  assert.ok(farmGrid(groups.filter((g) => g.known !== 'unknown'), at(27)).rows.every((r) => r.cells[6]));
});

test('farmToday splits open and closed and finds the soonest day with every series on it', () => {
  const groups = bookGroups([talent('a'), talent('c'), talent('d'), talent('f')], details, at(21));
  const monday = farmToday(groups, at(21));
  assert.deepEqual(ids(monday.open), ['books-alpha']);
  assert.equal(monday.next.weekday, 3);
  assert.deepEqual(ids(monday.next.groups), ['books-beta']);
  assert.deepEqual(ids(monday.unknown), ['books-lost']);
  const tuesday = farmToday(groups, at(22));
  assert.deepEqual(tuesday.open, []);
  assert.equal(tuesday.next.weekday, 3);
  const two = farmToday(bookGroups([talent('a'), talent('c')], details), at(22));
  assert.equal(two.next.weekday, 3);
  const both = farmToday(bookGroups([talent('a'), talent('b'), talent('d')], details), at(23));
  assert.equal(both.next.weekday, 4);
  assert.deepEqual(ids(both.next.groups), ['books-alpha']);
  const saturday = farmToday(bookGroups([talent('a'), talent('d')], details), at(26));
  assert.equal(saturday.next.weekday, 0);
  assert.deepEqual(ids(saturday.next.groups).sort(), ['books-alpha', 'books-gamma']);
  assert.equal(farmToday(groups, at(27)).next, null);
  assert.deepEqual(farmToday([], at(21)), { open: [], next: null, unknown: [] });
});

test('stepsFor gives the plan items that feed one series', () => {
  const queue = [talent('a'), talent('b'), talent('c'), level, talent('half')];
  assert.deepEqual(stepsFor(queue, 'books-alpha', details, at(21)).map((i) => i.char), ['a', 'b']);
  assert.deepEqual(stepsFor(queue, 'books-none', details, at(21)), []);
});

test('unknownSteps counts talent steps with missing levels', () => {
  assert.equal(unknownSteps([], details, stepCost), 0);
  assert.equal(unknownSteps([talent('a'), level], details, stepCost), 0);
  assert.equal(unknownSteps([talent('a'), talent('half')], details), 1);
  assert.equal(unknownSteps(undefined, details), 0);
});

test('dayChange is the next server reset', () => {
  assert.equal(dayChange(at(21, 3)), at(21, 4));
  assert.equal(dayChange(at(21, 4)), at(22, 4));
  assert.equal(dayChange(at(21, 12), { reset: 4, offset: 8 }), Date.UTC(2026, 11, 21, 20));
});

test('todayLines gives at most three series and two names', () => {
  const g = (name, names) => ({ source: { name }, chars: names });
  const open = [g('A books', ['x', 'y', 'z']), g('B books', ['x']), g('C books', ['y']), g('D books', ['z'])];
  const out = todayLines({ open, next: { weekday: 3, groups: [g('E books', [])] } }, (id) => id.toUpperCase());
  assert.equal(out.lines.length, 3);
  assert.deepEqual(out.lines[0], { series: 'A books', names: ['X', 'Y'], more: 1 });
  assert.equal(out.next, null);
  assert.deepEqual(todayLines({ open: [], next: { weekday: 3, groups: [g('E books', [])] } }, String).next, { weekday: 3, series: 'E books' });
  assert.deepEqual(todayLines({ open: [], next: null }, String), { lines: [], next: null });
  assert.deepEqual(todayLines(undefined, String), { lines: [], next: null });
});

test('farmData names materials, and serverOf reads the game reset', () => {
  const data = farmData([talent('a'), talent('b')], details, at(21));
  assert.equal(data.today.open[0].items[0].name, 'Teachings of Alpha');
  assert.equal(data.steps['books-alpha'][1].mats[0].need, 6);
  assert.equal(data.empty, false);
  assert.equal(farmData([level], details, at(21)).empty, true);
  assert.equal(farmData([], details, at(21)).empty, true);
  assert.deepEqual(serverOf({ checklist: { reset: { hour: 5, utcOffset: 8 } } }), { reset: 5, offset: 8 });
  assert.equal(serverOf({}), SERVER);
});

test('the demo plan gives at least three book series with known days', () => {
  const { PLAN } = createRequire(import.meta.url)('../electron/demo.cjs');
  const groups = bookGroups(PLAN, real, at(21));
  assert.ok(groups.length >= 3);
  assert.ok(groups.every((g) => g.known === 'days'));
});
