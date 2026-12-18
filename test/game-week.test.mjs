import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekWindow, weekKpis, farmLines, weekDays, weekEmpty } from '../src/gameWeek.js';
import { applyCheck } from '../src/checklist.js';
import { stepCost, domainOpen } from '../src/upgrades.js';
import { clock } from '../src/time.js';

const at = (day) => +new Date(2026, 2, day, 12);
const now = at(25);
const { days, to } = weekWindow(now);
const play = (day, minutes) => ({ game: 'x', start: at(day), end: at(day) + minutes * 60000 });
const plain = { id: 'x' };
const game = { ...plain, checklist: { reset: { hour: 4, utcOffset: 1 },
  weekly: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id.toUpperCase() })) } };

test('Monday to Sunday uses local calendar days across March DST and month end', () => {
  for (const day of [23, 25, 29, 30, 32]) {
    const from = day < 30 ? 23 : 30;
    const w = weekWindow(at(day));
    assert.equal(w.from, +new Date(2026, 2, from));
    assert.equal(w.to, +new Date(2026, 2, from + 7));
    assert.deepEqual(w.days, Array.from({ length: 7 }, (_, i) => +new Date(2026, 2, from + i)));
  }
});

test('played compares through the current weekday only', () => {
  const played = (n, last = 20) => weekKpis(plain, [play(18, last), play(19, 70), play(25, n)], {}, [], now)[0];
  assert.deepEqual(played(30).chip, { text: '50% more than last week', tone: 'up' });
  assert.deepEqual(played(15).chip, { text: '25% less than last week', tone: 'down' });
  assert.deepEqual(played(20).chip, { text: 'Same as last week', tone: '' });
  assert.equal(played(20, 0).chip, undefined);
  assert.equal(played(30).value, '30m');
});

test('weekly task counts and three open labels at most', () => {
  let checklist = {};
  const tasks = () => weekKpis(game, [], { checklist }, [], now)[1];
  assert.equal(tasks().note, 'A, B, C');
  for (const id of ['a', 'b', 'c']) checklist = applyCheck(checklist, [game], 'x', id, true, now);
  assert.equal(tasks().value, '3 of 5');
  assert.equal(tasks().note, 'D, E');
  for (const id of ['d', 'e']) checklist = applyCheck(checklist, [game], 'x', id, true, now);
  assert.equal(tasks().note, 'All done');
  assert.equal(weekKpis(plain, [], {}, [], now).length, 1);
});

test('only banner and event ends today through Sunday count', () => {
  const marks = [days[1], days[2], days[6], to].map((day) => ({ day,
    items: ['reset', 'event', 'banner-end', 'patch'].map((kind) => ({ kind, label: kind })) }));
  const ending = weekKpis(plain, [], {}, marks, now)[1];
  assert.equal(ending.value, 4);
  assert.equal(ending.note, 'event, banner-end');
  assert.equal(weekKpis(plain, [], {}, marks.slice(0, 1), now).length, 1);
});

const plan = ['A', 'B', 'C', 'A', 'unknown'].map((char) => ({ kind: 'talent', slot: 1, from: 1, to: 2, char }));
const mod = { plan: { stepCost }, find: (id) => ({ name: 'Name ' + id }), label: (name) => name.slice(5) };
const details = {
  characters: Object.fromEntries(['A','B','C'].map((id) => [id, { costs: { talent: { lvl2: [[33, 3]] } } }])),
  materials: { 33: { name: 'Teachings of Freedom', days: ['Monday', 'Thursday'] } },
};

test('material days group open domains, shorten names, deduplicate and skip unknown costs', () => {
  const lines = farmLines(mod, [...plan, null], details, days);
  const entries = weekDays(plain, mod, { plan: { x: plan } }, [], details, now);
  for (const [i, day] of days.entries()) {
    const open = domainOpen(new Date(day).setHours(12), [1, 4]);
    assert.deepEqual(lines[i], open ? [{ series: 'Freedom books', names: ['A', 'B'], more: 1 }] : []);
    if (open) assert.equal(entries[i].lines[0].text, 'Freedom books for A, B and 1 more');
  }
  assert.ok(!farmLines(mod, plan, null, days).flat().length);
  assert.ok(!farmLines(null, plan, details, days).flat().length);
  assert.ok(!farmLines(mod, [], details, days).flat().length);
});

test('unknown series uses farm item, then Materials', () => {
  const row = (farmItem) => farmLines({ plan: { stepCost: () => ({ days: [1] }), farmItem } }, plan, {}, days).flat()[0];
  assert.equal(row('talent books').series, 'Talent books');
  assert.equal(row().series, 'Materials');
});

test('local times, reset priority, overflow, stamina and foot labels', () => {
  const state = { stamina: { x: { at: now, value: 20 } } };
  const cfg = { ...game, stamina: { max: 200, minutes: 8 } };
  const marks = [{ day: days[2], items: ['event', 'patch', 'reset', 'banner-end', 'reset']
    .map((kind) => ({ kind, label: kind, at: now })) }];
  const cols = weekDays(cfg, null, state, [play(23, 25)], null, now, 4, marks);
  assert.deepEqual(cols.map((d) => d.foot), ['25m', 'No play', 'Not yet', '', '', '', '']);
  assert.deepEqual(cols[2].lines.map((l) => l.kind), ['reset','reset','banner-end','patch']);
  assert.equal(cols[2].lines[0].text, 'reset ' + clock(now));
  assert.equal(cols[2].more, 2);
  const normal = weekDays(cfg, null, state, [], null, now);
  assert.deepEqual(normal.flatMap((d) => d.lines.filter((l) => l.kind === 'stamina').map(() => d.day)), [days[2]]);
  assert.ok(normal.some((d) => d.lines.some((l) => /^Weekly reset \d\d:\d\d$/.test(l.text))));
});

test('empty week changes with a reset or play alone', () => {
  assert.ok(weekEmpty(weekDays(plain, null, {}, [], null, now)));
  assert.ok(!weekEmpty(weekDays(game, null, {}, [], null, now)));
  assert.ok(!weekEmpty(weekDays(plain, null, {}, [play(25, 30)], null, now)));
});
