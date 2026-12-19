const test = require('node:test');
const assert = require('node:assert/strict');
const { removeNeedsConfirm, storedTodoIds, applyBoardOp, cleanBoard, applyBoard, stripDemo, MAX_SEASONS, MAX_TODOS } = require('../electron/seasonboard.cjs');

const s = (id, start, end, name = id) => ({ id, name, start, end });
const t = (id, season, text = 'x', missable = false, doneDay = null) => ({ id, season, text, missable, doneDay });
const ok = { seasons: [s('a', '2026-11-09', '2026-12-06', ' Autumn '), s('b', '2026-12-10', '2027-01-06')], todos: [t('1', 'a', ' Fish ', true, '2026-11-20'), t('2', 'b')] };

test('cleanBoard accepts a full value and trims names and texts', () => {
  const c = cleanBoard(ok);
  assert.equal(c.seasons[0].name, 'Autumn');
  assert.equal(c.todos[0].text, 'Fish');
  assert.equal(c.todos[1].doneDay, null);
  assert.deepEqual(cleanBoard({}), { seasons: [], todos: [] });
  assert.equal(JSON.stringify(ok).includes(' Autumn '), true, 'input is not changed');
});

test('cleanBoard rejects bad values', () => {
  const bad = (v) => assert.equal(cleanBoard(v), null);
  bad(null); bad([]); bad('x');
  bad({ seasons: 'x' });
  bad({ seasons: [s('a', '2026-02-30', '2026-03-01')] });
  bad({ seasons: [s('a', '2026-12-06', '2026-12-05')] });
  bad({ seasons: [s('a', '2026-11-01', '2026-11-10'), s('b', '2026-11-10', '2026-11-20')] });
  bad({ seasons: [s('a', '2026-11-01', '2026-11-30'), s('b', '2026-11-10', '2026-11-20')] });
  bad({ seasons: [s('a', '2026-11-01', '2026-11-10'), s('a', '2026-12-01', '2026-12-10')] });
  bad({ seasons: [s('', '2026-11-01', '2026-11-10')] });
  bad({ seasons: [s('a', '2026-11-01', '2026-11-10', 'x'.repeat(31))] });
  bad({ seasons: [s('a', '2026-11-01', '2026-11-10', '  ')] });
  const one = [s('a', '2026-11-01', '2026-11-10')];
  bad({ seasons: one, todos: [t('1', 'zzz')] });
  bad({ seasons: one, todos: [t('1', 'a', 'x'.repeat(81))] });
  bad({ seasons: one, todos: [t('1', 'a', '  ')] });
  bad({ seasons: one, todos: [t('1', 'a'), t('1', 'a')] });
  bad({ seasons: one, todos: [t('1', 'a', 'x', 'yes')] });
  bad({ seasons: one, todos: [t('1', 'a', 'x', false, '2026-13-01')] });
});

test('cleanBoard keeps the limits', () => {
  const seasons = (n) => Array.from({ length: n }, (_, i) => s(`s${i}`, `2026-${String(i + 1).padStart(2, '0')}-01`, `2026-${String(i + 1).padStart(2, '0')}-10`));
  assert.ok(cleanBoard({ seasons: seasons(MAX_SEASONS) }));
  assert.equal(cleanBoard({ seasons: seasons(MAX_SEASONS + 1) }), null);
  const todos = (n) => Array.from({ length: n }, (_, i) => t(`t${i}`, 's0'));
  assert.ok(cleanBoard({ seasons: seasons(1), todos: todos(MAX_TODOS) }));
  assert.equal(cleanBoard({ seasons: seasons(1), todos: todos(MAX_TODOS + 1) }), null);
});

test('applyBoard rejects an unknown game or a bad value and keeps other games', () => {
  const all = { other: { seasons: [], todos: [] } };
  assert.equal(applyBoard(all, ['pp'], 'nope', ok), null);
  assert.equal(applyBoard(all, ['pp'], 'pp', { seasons: 1 }), null);
  const next = applyBoard(all, ['pp', 'other'], 'pp', ok);
  assert.equal(next.pp.seasons.length, 2);
  assert.deepEqual(next.other, all.other);
  assert.deepEqual(Object.keys(applyBoard(undefined, ['pp'], 'pp', {})), ['pp']);
  assert.deepEqual(all, { other: { seasons: [], todos: [] } });
});

test('stripDemo drops demo rows and the to-dos of demo seasons', () => {
  const v = { seasons: [s('demo-a', '2026-01-01', '2026-01-10'), s('m', '2026-02-01', '2026-02-10')], todos: [t('demo-1', 'm'), t('x', 'demo-a'), t('y', 'm')] };
  const out = stripDemo(v);
  assert.deepEqual(out.seasons.map((x) => x.id), ['m']);
  assert.deepEqual(out.todos.map((x) => x.id), ['y']);
  assert.equal(stripDemo(5), 5);
});

test('removeSeason is decided on the stored to-do ids, not what the page saw (Codex on #307)', () => {
  const one = [s('a', '2026-11-01', '2026-11-10')];
  const all = { pp: { seasons: one, todos: [t('1', 'a'), t('2', 'a')] } };
  const rm = (seen) => ({ op: 'removeSeason', id: 'a', ...(seen === undefined ? {} : { seen }) });
  assert.equal(removeNeedsConfirm(all, 'pp', rm([])), 2);
  assert.equal(removeNeedsConfirm(all, 'pp', rm(['1'])), 2);
  assert.equal(removeNeedsConfirm(all, 'pp', rm()), 2);
  assert.equal(removeNeedsConfirm(all, 'pp', rm(2)), 2, 'a bare count is no longer proof');
  assert.equal(removeNeedsConfirm(all, 'pp', rm(['1', '2'])), 0);
  assert.equal(applyBoardOp(all, ['pp'], 'pp', rm([])), null, 'applyBoardOp refuses it too');
  assert.equal(applyBoardOp(all, ['pp'], 'pp', rm(['1'])), null);
  assert.deepEqual(applyBoardOp(all, ['pp'], 'pp', rm(['1', '2'])).pp, { seasons: [], todos: [] });
  const empty = { pp: { seasons: one, todos: [] } };
  assert.equal(removeNeedsConfirm(empty, 'pp', rm([])), 0);
  assert.deepEqual(applyBoardOp(empty, ['pp'], 'pp', rm([])).pp.seasons, []);
  assert.equal(removeNeedsConfirm(all, 'pp', { op: 'removeSeason', id: 'zzz', seen: [] }), 0);
});

test('a delete plus an add leaves the count unchanged but the ids differ, so Remove asks again (Codex on #307)', () => {
  const one = [s('a', '2026-11-01', '2026-11-10')];
  // The page saw A and B (seen: ids). Meanwhile A was deleted and C added: stored is B and C, still two.
  const stored = { pp: { seasons: one, todos: [t('B', 'a'), t('C', 'a')] } };
  const op = { op: 'removeSeason', id: 'a', seen: ['A', 'B'] };
  assert.equal(removeNeedsConfirm(stored, 'pp', op), 2);
  assert.equal(applyBoardOp(stored, ['pp'], 'pp', op), null, 'C is not deleted without a new confirmation');
  assert.deepEqual(applyBoardOp(stored, ['pp'], 'pp', { ...op, seen: ['B', 'C'] }).pp.todos, []);
  // A to-do the page saw that is already gone is harmless.
  assert.equal(removeNeedsConfirm(stored, 'pp', { ...op, seen: ['A', 'B', 'C'] }), 0);
});

test('a confirmation is bound to the exact to-do ids: A+B -> B+C needs a new one, A+B -> A+B stays confirmed (Codex on #307, 1cd5f85d)', () => {
  const one = [s('a', '2026-11-01', '2026-11-10')];
  const op = { op: 'removeSeason', id: 'a', seen: ['A', 'B'] };
  const same = { pp: { seasons: one, todos: [t('A', 'a'), t('B', 'a')] } };
  assert.equal(removeNeedsConfirm(same, 'pp', op), 0, 'same set stays confirmed');
  assert.deepEqual(applyBoardOp(same, ['pp'], 'pp', op).pp, { seasons: [], todos: [] });
  const changed = { pp: { seasons: one, todos: [t('B', 'a'), t('C', 'a')] } };
  assert.equal(removeNeedsConfirm(changed, 'pp', op), 2, 'B+C overlaps A+B and has the same size, but C was never shown');
  assert.equal(applyBoardOp(changed, ['pp'], 'pp', op), null);
  assert.deepEqual(changed.pp.todos.map((x) => x.id), ['B', 'C'], 'nothing was removed');
  assert.deepEqual(storedTodoIds(changed, 'pp', 'a'), ['B', 'C'], 'the refusal hands back the stored ids');
});
