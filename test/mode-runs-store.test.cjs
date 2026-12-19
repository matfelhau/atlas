const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MAX_RUNS, cleanRun, read, applyAction } = require('../electron/moderuns.cjs');

const now = Date.parse('2026-12-21T03:00:00Z'); // Monday 04:00 on the server
const reset = { hour: 4, utcOffset: 1 };
const alpha = { id: 'a', name: 'Alpha', pointsLabel: 'Points', pointsMax: 10, levels: ['Easy'], stages: [{ id: 'one', name: 'One' }] };
const beta = { id: 'b', name: 'Beta', pointsLabel: 'Points', pointsMax: null, levels: [], stages: [] };
const config = { modes: [alpha, beta], paths: ['Road'] };
const game = { id: 'first', checklist: { reset }, modeRuns: config };
const games = [game, { ...game, id: 'second' }, { id: 'off' }];
const run = { id: 'old', at: now - 1, mode: 'a', level: 'Easy', stage: 'one', path: 'Road', score: 0, cleared: true };
const act = (all, action) => applyAction(all, games, 'first', action, now);
const points = (mode, value) => ({ points: { mode, value } });

test('cleanRun validates stored fields, drops extra fields and keeps failed runs and zero scores', () => {
  assert.deepEqual(cleanRun({ ...run, extra: 1, cleared: false }, config), { ...run, cleared: false });
  for (const bad of [
    { id: '' }, { at: -1 }, { at: Infinity }, { mode: 1 }, { level: '' }, { level: 0 }, { level: 100 },
    { level: 1.5 }, { stage: [] }, { path: 'x'.repeat(61) }, { score: 10000000 }, { score: -1 },
    { score: '1' }, { score: 1.5 }, { cleared: 1 },
  ]) assert.equal(cleanRun({ ...run, ...bad }, config), null);
  assert.equal(cleanRun(null, config), null);
});

test('read filters unsupported games, invalid points and runs without mutating the input', () => {
  const a = { week: '2026-12-21', points: 0 };
  const entry = { weekly: { a, b: { ...a, points: -1 }, gone: a }, log: [null, run, { ...run, score: -1 }] };
  const all = { first: entry, off: entry, gone: entry };
  const before = structuredClone(all);
  assert.deepEqual(read(all, games, now), { first: { weekly: { a }, log: [run] } });
  assert.deepEqual(all, before);
  assert.deepEqual(read(null, games, now), {});
});

test('a changed or removed mode keeps historic levels, stages and paths through read, save and restart', () => {
  const saved = { first: { weekly: {}, log: [run] } };
  for (const modes of [[beta], [{ ...alpha, levels: ['New'], stages: [] }, beta]]) {
    const changed = [{ ...game, modeRuns: { modes, paths: [] } }];
    assert.deepEqual(read(saved, changed, now), saved);
    const updated = applyAction(saved, changed, 'first', points('b', 1), now);
    assert.deepEqual(read(JSON.parse(JSON.stringify(updated)), changed, now).first.log, [run]);
    assert.equal(applyAction(saved, changed, 'first', { add: run }, now), null);
    assert.deepEqual(applyAction(saved, changed, 'first', { remove: run.id }, now), {});
  }
});

test('numeric runs survive a switch to named levels and a missing reset never creates points', () => {
  const initial = act({}, { add: { mode: 'b', level: 99, cleared: true } });
  const changed = [{ ...game, checklist: {}, modeRuns: { ...config, modes: [{ ...beta, levels: ['New'] }] } }];
  assert.deepEqual(read(initial, changed, now), initial);
  assert.equal(applyAction(initial, changed, 'first', points('b', 1), now), null);
  const next = applyAction(initial, changed, 'first', { add: { mode: 'b', level: 'New', cleared: false } }, now + 1);
  assert.deepEqual(next.first.log.map(row => row.level), ['New', 99]);
});

test('points are per mode and game, reset on Monday and distinguish zero from missing', () => {
  const other = applyAction({}, games, 'second', points('a', 10), now);
  const both = act(act(other, points('a', 0)), points('b', 999999));
  assert.deepEqual(both.first.weekly.a, { week: '2026-12-21', points: 0 });
  assert.equal(both.first.weekly.b.points, 999999);
  assert.deepEqual(act(act(both, points('b', null)), points('a', null)), other);
  assert.equal(both.first.weekly.a.points, 0);
  const old = applyAction({ first: { log: [run] } }, games, 'first', points('a', 5), now - 1);
  assert.equal(read(old, games, now - 1).first.weekly.a.points, 5);
  assert.deepEqual(read(old, games, now), { first: { log: [run], weekly: {} } });
});

test('new runs use server-side time and distinct ids even within a millisecond, removal is selective', () => {
  const one = act({}, { add: run });
  const first = one.first.log[0];
  assert.notEqual(first.id, run.id);
  assert.deepEqual(first, { ...run, id: first.id, at: now });
  const two = act(one, { add: { mode: 'b', level: 99, cleared: false } });
  const second = two.first.log[0];
  assert.notEqual(second.id, first.id);
  assert.deepEqual([second.path, second.stage, second.score], [null, null, null]);
  assert.equal(one.first.log.length, 1);
  assert.deepEqual(act(two, { remove: second.id }), one);
  assert.equal(two.first.log.length, 2);
});

test('invalid actions, unknown modes and out-of-config additions return null', () => {
  for (const invalid of [
    null, [], {}, { bad: 1 }, { remove: 'missing' }, { add: run, remove: 'old' }, { add: null },
    points('gone', 0), points('a', 11), points('a', -1), points('a', 0.5), points('a', '1'),
    points('b', 1000000), points('b', undefined), { points: null },
    ...[{ mode: 'gone' }, { level: 1 }, { level: 'Hard' }, { stage: 'two' }, { path: 'Other' },
      { mode: 'b', stage: null, level: 'Easy' }, { mode: 'b', level: 1, stage: 'one' },
      { score: 10000000 }, { cleared: 'true' }].map(change => ({ add: { ...run, ...change } })),
  ]) assert.equal(act({}, invalid), null, JSON.stringify(invalid));
  for (const id of ['off', 'gone']) assert.equal(applyAction({}, games, id, points('a', 0), now), null);
  const hidden = { ...game, modeRuns: { ...config, modes: [{ ...alpha, pointsLabel: null }] } };
  assert.equal(applyAction({}, [hidden], 'first', points('a', 0), now), null);
});

test('the cap drops the oldest by timestamp per game even when input is unordered', () => {
  assert.equal(MAX_RUNS, 500);
  const log = Array.from({ length: 501 }, (_, i) => ({ ...run, id: 'r' + i, at: now - 501 + i }));
  const all = { first: { log }, second: { log: [run] } };
  assert.equal(read(all, games, now).first.log.length, 500);
  const saved = act(all, { add: { mode: 'b', level: 1, score: 9999999, cleared: true } });
  assert.equal(saved.first.log.length, 500);
  assert.equal(saved.first.log[0].score, 9999999);
  assert.equal(saved.first.log.at(-1).id, 'r2');
  assert.deepEqual(saved.second.log, [run]);
  assert.equal(log[0].id, 'r0');
});

test('clock rollback does not report a save that would immediately be evicted', () => {
  const log = Array.from({ length: 500 }, (_, i) => ({ ...run, id: String(i), at: now + 1 + i }));
  const data = { first: { weekly: {}, log } };
  const before = structuredClone(data);
  assert.equal(act(data, { add: { mode: 'b', level: 1, cleared: true } }), null);
  assert.deepEqual(data, before);
});
