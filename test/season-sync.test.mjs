// Season board saves (Codex on #307): overlapping changes with delayed, out-of-order IPC replies, checked against the store on disk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createSeasonSync, shownTodoIds } from '../src/seasonSync.js';
import { keepConfirm, defaultSeason } from '../src/seasonBoard.js';

const SB = createRequire(import.meta.url)('../electron/seasonboard.cjs');
const ids = ['pp'];
const A = { id: 'a', name: 'Autumn', start: '2026-11-09', end: '2026-12-06' };
const W = { id: 'w', name: 'Winter', start: '2026-12-10', end: '2027-01-06' };
const td = (id, season, text) => ({ id, season, text, missable: false, doneDay: null });
const start = () => ({ pp: { seasons: [A, W], todos: [td('1', 'a', 'Fish'), td('2', 'a', 'Seeds'), td('3', 'w', 'Skate')] } });

// A fake main: operations are applied in arrival order to the stored value like ipcMain, replies are released later in any order.
function rig(initial) {
  const disk = { board: initial };
  const held = [];
  const call = (gameId, op) => {
    const confirm = SB.removeNeedsConfirm(disk.board, gameId, op); // same order as main.cjs
    if (confirm) return new Promise((resolve) => held.push(() => resolve({ confirm, seen: SB.storedTodoIds(disk.board, gameId, op.id), seasonBoard: JSON.parse(JSON.stringify(disk.board[gameId])) })));
    const next = SB.applyBoardOp(disk.board, ids, gameId, op);
    const reply = next ? (disk.board = next, { seasonBoard: JSON.parse(JSON.stringify(next[gameId])) }) : false;
    return new Promise((resolve) => held.push(() => resolve(reply)));
  };
  let shown = JSON.parse(JSON.stringify(initial)); // the page's own copy, apart from the disk
  const save = createSeasonSync(call, (gameId, board) => { shown = { ...shown, [gameId]: board }; });
  const reload = () => SB.applyBoard({}, ids, 'pp', JSON.parse(JSON.stringify(disk.board.pp))); // what a restart reads back
  return { disk, held, save, shown: () => shown, reload };
}
const done = (t, id) => t.pp.todos.find((x) => x.id === id).doneDay;
const tick = () => new Promise((r) => setImmediate(r));

test('two quick ticks before the first reply both survive a restart', async () => {
  const t = rig(start());
  const p = [t.save('pp', { op: 'toggleTodo', id: '1', day: '2026-11-17' }), t.save('pp', { op: 'toggleTodo', id: '2', day: '2026-11-17' })];
  t.held[0](); t.held[1]();
  assert.deepEqual(await Promise.all(p), [true, true]);
  const back = t.reload();
  assert.equal(done(back, '1'), '2026-11-17');
  assert.equal(done(back, '2'), '2026-11-17');
  assert.deepEqual(t.shown().pp, back.pp, 'the page shows what is on disk');
});

test('out-of-order replies never overwrite a newer one', async () => {
  const t = rig(start());
  const p = [t.save('pp', { op: 'toggleTodo', id: '1', day: '2026-11-17' }), t.save('pp', { op: 'toggleTodo', id: '2', day: '2026-11-17' })];
  t.held[1](); await tick();
  t.held[0]();
  await Promise.all(p);
  assert.equal(done(t.shown(), '1'), '2026-11-17', 'the stale reply did not drop the first tick');
  assert.deepEqual(t.shown().pp, t.disk.board.pp);
});

test('delete then tick does not bring the deleted to-do back', async () => {
  const t = rig(start());
  const p = [t.save('pp', { op: 'removeTodo', id: '1' }), t.save('pp', { op: 'toggleTodo', id: '2', day: '2026-11-17' })];
  t.held[0](); t.held[1]();
  await Promise.all(p);
  const back = t.reload();
  assert.deepEqual(back.pp.todos.map((x) => x.id), ['2', '3']);
  assert.equal(done(back, '2'), '2026-11-17');
  // a tick on the deleted to-do is refused by main, not resurrected
  const late = t.save('pp', { op: 'toggleTodo', id: '1', day: '2026-11-17' }); t.held[2]();
  assert.equal(await late, false);
  assert.deepEqual(t.reload().pp.todos.map((x) => x.id), ['2', '3']);
});

test('add, edit and remove season apply to the stored value', async () => {
  const t = rig(start());
  const p = [
    t.save('pp', { op: 'addSeason', id: 'x', name: 'Spring', start: '2027-02-01', end: '2027-02-28' }),
    t.save('pp', { op: 'editSeason', id: 'w', patch: { name: 'Frost' } }),
    t.save('pp', { op: 'addTodo', id: '9', season: 'x', text: 'Plant', missable: true }),
    t.save('pp', { op: 'removeSeason', id: 'a', seen: ['1', '2'] }),
  ];
  t.held.forEach((r) => r());
  assert.deepEqual(await Promise.all(p), [true, true, true, true]);
  const b = t.reload().pp;
  assert.deepEqual(b.seasons.map((s) => s.name), ['Frost', 'Spring']);
  assert.deepEqual(b.todos.map((x) => x.id), ['3', '9']);
});

test('main refuses unknown operations, unknown games and invalid results', () => {
  const all = start();
  assert.equal(SB.applyBoardOp(all, ids, 'nope', { op: 'removeTodo', id: '1' }), null);
  assert.equal(SB.applyBoardOp(all, ids, 'pp', { op: 'wipe' }), null);
  assert.equal(SB.applyBoardOp(all, ids, 'pp', null), null);
  assert.equal(SB.applyBoardOp(all, ids, 'pp', { op: 'toggleTodo', id: '1', day: '2026-02-30' }), null);
  assert.equal(SB.applyBoardOp(all, ids, 'pp', { op: 'addSeason', id: 'o', name: 'Overlap', start: '2026-12-01', end: '2026-12-12' }), null);
  assert.equal(SB.applyBoardOp(all, ids, 'pp', { op: 'addTodo', id: '7', season: 'zzz', text: 'x' }), null);
  assert.deepEqual(all, start(), 'input is not changed');
  const first = SB.applyBoardOp(undefined, ids, 'pp', { op: 'addSeason', id: 'a', name: 'A', start: '2026-01-01', end: '2026-01-02' });
  assert.equal(first.pp.seasons.length, 1);
});

test('replies are kept per game', async () => {
  const seen = [];
  const save = createSeasonSync((g) => Promise.resolve({ seasonBoard: { g } }), (g, b) => seen.push([g, b]));
  await save('pp', {}); await save('other', {});
  assert.deepEqual(seen.map((x) => x[0]), ['pp', 'other']);
});

test('the Remove confirmation stays on the season it was opened for', () => {
  assert.equal(keepConfirm('w', 'w'), 'w');
  assert.equal(keepConfirm('w', 'a'), null, 'another season is shown');
  assert.equal(keepConfirm(null, 'w'), null);
  // Winter confirmation opened on the last day; after midnight the page defaults to Spring.
  const v = { seasons: [{ id: 'w', name: 'Winter', start: '2026-12-10', end: '2027-01-06' }, { id: 's', name: 'Spring', start: '2027-01-07', end: '2027-03-01' }], todos: [] };
  const before = defaultSeason(v, '2027-01-06');
  const after = defaultSeason(v, '2027-01-07');
  assert.equal(before, 'w'); assert.equal(after, 's');
  assert.equal(keepConfirm(before, after), null, 'confirming can no longer delete Spring');
});

test('a remove that saw fewer to-dos than are stored deletes nothing and asks again (Codex on #307)', async () => {
  const t = rig({ pp: { seasons: [A], todos: [] } });
  // The page showed an empty season and pressed Remove (seen: 0) after a to-do was added whose reply had not arrived yet.
  const add = t.save('pp', { op: 'addTodo', id: '1', season: 'a', text: 'Fish', missable: false });
  const rm = t.save('pp', { op: 'removeSeason', id: 'a', seen: [] });
  t.held.splice(0).forEach((r) => r());
  assert.equal(await add, true);
  assert.deepEqual(await rm, { confirm: 1 });
  assert.equal(t.reload().pp.todos.length, 1);
  assert.equal(t.reload().pp.seasons.length, 1);
  // Confirmed with the count it was told about: now it goes.
  const again = t.save('pp', { op: 'removeSeason', id: 'a', seen: ['1'] });
  t.held.forEach((r) => r());
  assert.equal(await again, true);
  assert.equal(t.reload().pp.seasons.length, 0);
});

test('a delete plus an add with an unchanged count still asks again, with the stored ids (Codex on #307)', async () => {
  const t = rig(start());
  // The page showed to-dos 1 and 2 of Autumn; before Remove arrives, 1 is deleted and 9 added (count stays 2).
  const del = t.save('pp', { op: 'removeTodo', id: '1' });
  const add = t.save('pp', { op: 'addTodo', id: '9', season: 'a', text: 'New', missable: false });
  const rm = t.save('pp', { op: 'removeSeason', id: 'a', seen: ['1', '2'] });
  t.held.forEach((r) => r());
  assert.equal(await del, true); assert.equal(await add, true);
  assert.deepEqual(await rm, { confirm: 2 });
  assert.deepEqual(t.reload().pp.todos.map((x) => x.id).sort(), ['2', '3', '9']);
  const again = t.save('pp', { op: 'removeSeason', id: 'a', seen: ['2', '9'] });
  t.held.forEach((r) => r());
  assert.equal(await again, true);
});

// What the Remove button does on the page, as plain steps: the ids it sends are the to-dos on screen, and a refusal refreshes the screen first.
async function pressRemove(t, seasonId, confirmed) {
  const seen = shownTodoIds(t.shown().pp, seasonId);
  const reply = t.save('pp', { op: 'removeSeason', id: seasonId, seen });
  await tick(); t.held.splice(0).forEach((r) => r());
  const res = await reply;
  return { res, onScreen: shownTodoIds(t.shown().pp, seasonId), confirmed };
}

test('a refused Remove refreshes the shown to-dos, and the confirmation deletes exactly those (Codex on #307)', async () => {
  // The page shows A+B; storage holds B+C (A deleted and C added elsewhere, replies still in flight).
  const t = rig({ pp: { seasons: [A], todos: [td('B', 'a', 'Seeds'), td('C', 'a', 'Rod')] } });
  t.shown().pp.todos = [td('A', 'a', 'Fish'), td('B', 'a', 'Seeds')];
  assert.deepEqual(shownTodoIds(t.shown().pp, 'a'), ['A', 'B']);
  const first = await pressRemove(t, 'a');
  assert.equal(first.res.confirm, 2, 'refused');
  assert.deepEqual(first.onScreen, ['B', 'C'], 'the confirmation lists the stored to-dos, not the old view');
  assert.equal(t.reload().pp.todos.length, 2, 'nothing deleted yet');
  // Confirm: sends what is on screen (B, C) and deletes B and C only.
  const second = await pressRemove(t, 'a');
  assert.equal(second.res, true);
  assert.equal(t.reload().pp.seasons.length, 0);
});

test('a to-do stored after the refusal is not deleted by the confirmation', async () => {
  const t = rig({ pp: { seasons: [A], todos: [td('B', 'a', 'Seeds')] } });
  t.shown().pp.todos = [td('A', 'a', 'Fish')];
  const first = await pressRemove(t, 'a');
  assert.deepEqual(first.onScreen, ['B']);
  // D is added in storage after the confirmation was shown; the confirm still sends [B].
  t.disk.board = { pp: { ...t.disk.board.pp, todos: [...t.disk.board.pp.todos, td('D', 'a', 'New')] } };
  const second = await pressRemove(t, 'a');
  assert.equal(second.res.confirm, 2);
  assert.deepEqual(second.onScreen, ['B', 'D']);
  assert.equal(t.reload().pp.todos.length, 2);
});

// Codex on #307 (cfb9269c): a stored board with todos {} or [null] must not crash the page or the confirmation list.
const BAD = [{ seasons: [A], todos: {} }, { seasons: [A], todos: [null] }, { seasons: [A], todos: 'x' }, { seasons: {}, todos: [] }, { todos: [null, 3] }, null, 5, []];
test('shownTodoIds survives todos: {} and todos: [null] (and other wrong shapes)', () => {
  for (const b of BAD) assert.deepEqual(shownTodoIds(b, 'a'), [], JSON.stringify(b));
  assert.deepEqual(shownTodoIds(start().pp, 'a'), ['1', '2']);
});

test('storedTodoIds survives todos: {} and todos: [null]', () => {
  for (const b of BAD) {
    assert.deepEqual(SB.storedTodoIds({ pp: b }, 'pp', 'a'), [], JSON.stringify(b));
    assert.doesNotThrow(() => SB.removeNeedsConfirm({ pp: b }, 'pp', { op: 'removeSeason', id: 'a', seen: [] }));
  }
  assert.deepEqual(SB.storedTodoIds(start(), 'pp', 'a'), ['1', '2']);
});
