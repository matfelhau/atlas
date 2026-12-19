import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusOf, dayOf, seasonList, defaultSeason, todoRows, kpis, seasonError, addSeason, editSeason, removeSeason, addTodo, toggleTodo, toggleTodoAt, removeTodo, newId } from '../src/seasonBoard.js';

const A = { id: 'a', name: 'Autumn', start: '2026-11-09', end: '2026-12-06' };
const W = { id: 'w', name: 'Winter', start: '2026-12-10', end: '2027-01-06' };
const P = { id: 'p', name: 'Summer', start: '2026-08-01', end: '2026-08-28' };
const td = (id, season, text, missable, doneDay = null) => ({ id, season, text, missable, doneDay });
const val = (seasons, todos = []) => ({ seasons, todos });
const frozen = (v) => JSON.parse(JSON.stringify(v));

test('statusOf on the day before start, start day, end day and the day after', () => {
  assert.equal(statusOf(A, '2026-11-08'), 'next');
  assert.equal(statusOf(A, '2026-11-09'), 'now');
  assert.equal(statusOf(A, '2026-12-06'), 'now');
  assert.equal(statusOf(A, '2026-12-07'), 'past');
});

test('dayOf: Autumn on 17 Nov is day 9 of 28', () => {
  assert.deepEqual(dayOf(A, '2026-11-17'), { n: 9, len: 28 });
  assert.deepEqual(dayOf(A, '2026-11-09'), { n: 1, len: 28 });
});

test('dayOf counts calendar days across a daylight saving change', () => {
  const s = { start: '2026-03-20', end: '2026-04-05' }; // Europe and the US change clocks inside this span
  assert.deepEqual(dayOf(s, '2026-04-05'), { n: 17, len: 17 });
  const f = { start: '2026-10-20', end: '2026-11-10' };
  assert.deepEqual(dayOf(f, '2026-11-10'), { n: 22, len: 22 });
});

test('seasonList sorts by start and counts to-dos', () => {
  const v = val([W, A, P], [td('1', 'a', 'x', false, '2026-11-10'), td('2', 'a', 'y', true), td('3', 'w', 'z', false)]);
  const list = seasonList(v, '2026-11-17');
  assert.deepEqual(list.map((s) => [s.id, s.status, s.len, s.done, s.total]), [['p', 'past', 28, 0, 0], ['a', 'now', 28, 1, 2], ['w', 'next', 28, 0, 1]]);
  assert.deepEqual(seasonList(null, '2026-11-17'), []);
});

test('defaultSeason: now, else first next, else last past, else null', () => {
  assert.equal(defaultSeason(val([P, A, W]), '2026-11-17'), 'a');
  assert.equal(defaultSeason(val([P, A, W]), '2026-12-08'), 'w', 'gap day picks the next season');
  assert.equal(defaultSeason(val([W, A]), '2026-01-01'), 'a', 'first next season');
  assert.equal(defaultSeason(val([P, A]), '2027-06-01'), 'a', 'last past season');
  assert.equal(defaultSeason(val([]), '2026-11-17'), null);
});

test('todoRows gives the four states in order, newest done first, ties in stored order', () => {
  const v = val([A], [
    td('d1', 'a', 'done old', false, '2026-11-10'), td('o1', 'a', 'open 1', false), td('m1', 'a', 'missable 1', true),
    td('d2', 'a', 'done new', true, '2026-11-15'), td('o2', 'a', 'open 2', false), td('m2', 'a', 'missable 2', true), td('d3', 'a', 'done same', false, '2026-11-15'),
  ]);
  const rows = todoRows(v, 'a', '2026-11-17');
  assert.deepEqual(rows.map((r) => [r.id, r.state]), [['m1', 'missable'], ['m2', 'missable'], ['o1', 'open'], ['o2', 'open'], ['d2', 'done'], ['d3', 'done'], ['d1', 'done']]);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['doneDay', 'id', 'missable', 'state', 'text']);
  const past = todoRows(v, 'a', '2026-12-07');
  assert.deepEqual(past.map((r) => r.state), ['open', 'open', 'missed', 'missed', 'done', 'done', 'done']);
  assert.equal(todoRows(v, 'a', '2026-11-01').find((r) => r.id === 'm1').state, 'missable', 'next season');
  assert.deepEqual(todoRows(v, 'nope', '2026-11-17'), []);
});

test('kpis with a now season, on a gap day, with no next season and for a past season', () => {
  const v = val([A, W], [td('1', 'a', 'x', true), td('2', 'a', 'y', false, '2026-11-12'), td('3', 'a', 'z', true)]);
  assert.deepEqual(kpis(v, 'a', '2026-11-17'), { now: { name: 'Autumn', n: 9, len: 28 }, next: { name: 'Winter', start: '2026-12-10' }, done: 1, total: 3, missable: 2, missed: 0, end: '2026-12-06' });
  const gap = kpis(v, 'w', '2026-12-08');
  assert.equal(gap.now, null);
  assert.deepEqual(gap.next, { name: 'Winter', start: '2026-12-10' });
  assert.equal(kpis(v, 'w', '2026-12-20').next, null);
  const past = kpis(v, 'a', '2026-12-08');
  assert.deepEqual([past.missed, past.missable, past.done, past.end], [2, 0, 1, '2026-12-06']);
  assert.deepEqual(kpis(val([]), null, '2026-11-17'), { now: null, next: null, done: 0, total: 0, missable: 0, missed: 0, end: null });
});

test('seasonError gives the form messages', () => {
  const v = val([A]);
  assert.equal(seasonError(v, { name: ' ', start: '2027-01-01', end: '2027-01-05' }), 'Give the season a name.');
  assert.equal(seasonError(v, { name: 'X', start: '2027-01-05', end: '2027-01-01' }), 'The last day is before the first day.');
  assert.equal(seasonError(v, { name: 'X', start: '2026-12-06', end: '2026-12-20' }), 'These dates overlap Autumn.');
  assert.equal(seasonError(v, { name: 'X', start: '2026-12-07', end: '2026-12-20' }), null);
  assert.equal(seasonError(v, { name: 'Autumn', start: '2026-11-10', end: '2026-12-01' }, 'a'), null, 'editing itself is no overlap');
  assert.match(seasonError(v, { name: 'X', start: '', end: '' }), /first and last day/);
});

test('addSeason rejects overlap, end before start, a bad name and a 13th season', () => {
  const v = val([A]);
  assert.equal(addSeason(v, { name: 'X', start: '2026-12-01', end: '2026-12-20' }), null);
  assert.equal(addSeason(v, { name: 'X', start: '2027-01-05', end: '2027-01-01' }), null);
  assert.equal(addSeason(v, { name: '', start: '2027-01-01', end: '2027-01-05' }), null);
  const next = addSeason(v, { name: ' Winter ', start: '2026-12-10', end: '2027-01-06' });
  assert.deepEqual(next.seasons.map((s) => s.name), ['Autumn', 'Winter']);
  assert.equal(addSeason(null, { name: 'First', start: '2026-01-01', end: '2026-01-10' }).seasons.length, 1);
  let full = val([]);
  for (let i = 0; i < 12; i++) full = addSeason(full, { name: `S${i}`, start: `2026-${String(i + 1).padStart(2, '0')}-01`, end: `2026-${String(i + 1).padStart(2, '0')}-10` });
  assert.equal(full.seasons.length, 12);
  assert.equal(addSeason(full, { name: 'S12', start: '2027-01-01', end: '2027-01-10' }), null);
});

test('editSeason changes a season and rejects overlap or an unknown id', () => {
  const v = val([A, W], [td('1', 'a', 'x', false)]);
  assert.equal(editSeason(v, 'w', { start: '2026-12-05' }), null);
  assert.equal(editSeason(v, 'zzz', { name: 'x' }), null);
  assert.equal(editSeason(v, 'a', { end: '2026-11-01' }), null);
  const next = editSeason(v, 'a', { name: 'Fall', end: '2026-12-08' });
  assert.deepEqual([next.seasons[0].name, next.seasons[0].end, next.todos.length], ['Fall', '2026-12-08', 1]);
});

test('removeSeason drops its to-dos and keeps the rest', () => {
  const v = val([A, W], [td('1', 'a', 'x', false), td('2', 'a', 'y', true), td('3', 'w', 'z', false)]);
  const next = removeSeason(v, 'a');
  assert.deepEqual(next.seasons.map((s) => s.id), ['w']);
  assert.deepEqual(next.todos.map((x) => x.id), ['3']);
  assert.equal(removeSeason(v, 'zzz'), null);
});

test('addTodo rejects an empty text, an unknown season and a 61st to-do', () => {
  const v = val([A]);
  assert.equal(addTodo(v, 'a', { text: '  ', missable: false }), null);
  assert.equal(addTodo(v, 'zzz', { text: 'x', missable: false }), null);
  const one = addTodo(v, 'a', { text: ' Fish ', missable: true });
  assert.deepEqual([one.todos[0].text, one.todos[0].missable, one.todos[0].doneDay, one.todos[0].season], ['Fish', true, null, 'a']);
  assert.equal(addTodo(v, 'a', { text: 'x' }).todos[0].missable, false);
  let full = v;
  for (let i = 0; i < 60; i++) full = addTodo(full, 'a', { text: `t${i}`, missable: false });
  assert.equal(full.todos.length, 60);
  assert.equal(addTodo(full, 'a', { text: 'one more', missable: false }), null);
});

test('toggleTodo sets doneDay to today, also in a past season, and clears it', () => {
  const v = val([A], [td('1', 'a', 'x', true)]);
  const done = toggleTodo(v, '1', '2026-12-20');
  assert.equal(done.todos[0].doneDay, '2026-12-20');
  assert.equal(toggleTodo(done, '1', '2026-12-21').todos[0].doneDay, null);
  assert.equal(toggleTodo(v, 'zzz', '2026-12-20'), null);
  assert.equal(toggleTodo(v, '1', 'not a day'), null);
});

test('removeTodo removes one to-do', () => {
  const v = val([A], [td('1', 'a', 'x', true), td('2', 'a', 'y', false)]);
  assert.deepEqual(removeTodo(v, '1').todos.map((x) => x.id), ['2']);
  assert.equal(removeTodo(v, 'zzz'), null);
});

test('no function changes its input and ids are unique', () => {
  const v = val([A, W], [td('1', 'a', 'x', true)]);
  const before = frozen(v);
  addSeason(v, { name: 'X', start: '2027-02-01', end: '2027-02-10' }); editSeason(v, 'a', { name: 'Y' }); removeSeason(v, 'a');
  addTodo(v, 'a', { text: 'n', missable: false }); toggleTodo(v, '1', '2026-11-17'); removeTodo(v, '1');
  seasonList(v, '2026-11-17'); todoRows(v, 'a', '2026-11-17'); kpis(v, 'a', '2026-11-17');
  assert.deepEqual(v, before);
  assert.notEqual(newId(), newId());
});

test('adding the first real season over sample seasons keeps only the real one', async () => {
  const { stripDemo } = await import('../src/seasonBoard.js');
  const next = addSeason(null, { name: 'Mine', start: '2026-11-09', end: '2026-12-06' });
  assert.deepEqual(stripDemo(next), next);
  assert.equal(next.seasons.length, 1);
  assert.ok(!next.seasons.some((s) => s.id.startsWith('demo-')));
});

test('toggleTodoAt stamps the day of the click, not the day the page was opened (midnight)', () => {
  const v = val([A], [td('1', 'a', 'x', true)]);
  const before = new Date(2026, 11, 18, 23, 59).getTime();
  const after = new Date(2026, 11, 19, 0, 1).getTime();
  assert.equal(toggleTodoAt(v, '1', before).todos[0].doneDay, '2026-12-18');
  assert.equal(toggleTodoAt(v, '1', after).todos[0].doneDay, '2026-12-19');
});
