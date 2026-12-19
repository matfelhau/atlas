import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pointsThisWeek, runsThisWeek, levelRank, bestRun, stageBest, pathCounts, recent,
  resetLine, runError, pointsError, cleanRun, read, applyAction, MAX_RUNS,
} from '../src/modeRuns.js';

const reset = { hour: 4, utcOffset: 1 };
const monday = Date.UTC(2026, 11, 21, 3);
const mode = {
  id: 'a', name: 'Alpha', levels: ['Intro', 'Expert'], pointsMax: 9000, pointsLabel: 'Points',
  stages: [{ id: 'one', name: 'First' }, { id: 'two', name: 'Second' }],
};
const numeric = { ...mode, id: 'b', levels: [], stages: [], pointsMax: null };
const config = { modes: [mode, numeric], paths: ['East', 'West'] };
const run = (extra = {}) => ({ id: 'r', mode: 'a', level: 'Intro', at: monday, cleared: true, score: null, path: null, stage: null, ...extra });

test('weekly points distinguish a saved zero from missing input and expire through the shared reader', () => {
  const games = [{ id: 'sample', modeRuns: config, checklist: { reset } }];
  assert.equal(MAX_RUNS, 500);
  assert.ok(cleanRun(run(), config));
  const saved = applyAction({}, games, 'sample', { points: { mode: 'a', value: 0 } }, monday - 1);
  assert.equal(pointsThisWeek(read(saved, games, monday - 1).sample, 'a'), 0);
  assert.equal(pointsThisWeek(read(saved, games, monday).sample, 'a'), null);
  assert.equal(pointsThisWeek({ weekly: { a: { points: 9000 } } }, 'a'), 9000);
  assert.equal(pointsThisWeek(undefined, 'a'), null);
  assert.equal(pointsThisWeek(saved.sample, 'b'), null);
});

test('the Monday server reset separates weeks, including failed runs but excluding other modes', () => {
  const log = [run({ at: monday - 1 }), run(), run({ at: monday + 1, cleared: false }), run({ mode: 'b', level: 1 })];
  assert.equal(runsThisWeek(log, 'a', reset, monday - 1), 1);
  assert.equal(runsThisWeek(log, 'a', reset, monday + 1), 2);
  assert.equal(runsThisWeek(log, 'a', reset, monday + 7 * 86400000), 0);
  assert.equal(runsThisWeek([], 'a', reset, monday), 0);
});

test('level rank uses config order or numeric difficulty, with retired names below known levels', () => {
  assert.equal(levelRank('Expert', mode.levels), 1);
  assert.equal(levelRank('Intro', mode.levels), 0);
  assert.equal(levelRank('Retired', mode.levels), -1);
  assert.equal(levelRank(12, []), 12);
});

test('best cleared run ranks by difficulty, score, then time without changing the log', () => {
  const higher = run({ level: 'Expert', score: 0 });
  const winner = run({ level: 'Expert', score: 2, at: monday + 1 });
  const log = Object.freeze([run({ score: 999 }), run({ level: 'Expert', score: 999, cleared: false }),
    run({ mode: 'b', level: 99 }), higher, run({ level: 'Expert', at: monday + 5 })]);
  assert.equal(bestRun(log, mode), higher);
  assert.equal(bestRun([...log, winner, run({ level: 'Expert', score: 2 })], mode), winner);
  assert.equal(bestRun([run({ mode: 'b', level: 2 }), run({ mode: 'b', level: 10 })], numeric).level, 10);
  assert.equal(bestRun([run({ cleared: false })], mode), null);
  assert.equal(bestRun([], mode), null);
});

test('stage best lists every configured stage and only clears of that mode count', () => {
  const log = [run({ stage: 'one', level: 'Expert' }), run({ stage: 'one' }),
    run({ stage: 'two', cleared: false }), run({ stage: 'two', mode: 'b', level: 7 })];
  assert.deepEqual(stageBest(log, mode), [
    { id: 'one', name: 'First', level: 'Expert' }, { id: 'two', name: 'Second', level: null },
  ]);
  assert.deepEqual(stageBest(log, numeric), []);
});

test('paths span all modes and outcomes, excluding missing paths and breaking ties by name', () => {
  const log = ['West', 'East', null, 'North', 'West', 'South', 'A', 'B', 'C'].map((path, i) =>
    run({ path, mode: i ? 'a' : 'b', cleared: i !== 0 }));
  assert.deepEqual(pathCounts(log, 3), [{ name: 'West', runs: 2 }, { name: 'A', runs: 1 }, { name: 'B', runs: 1 }]);
  assert.equal(pathCounts(log).length, 6);
  assert.deepEqual(pathCounts([]), []);
});

test('recent returns newest first and keeps stored names even when config has changed', () => {
  const oldMode = run({ mode: 'retired', path: 'Former', at: monday + 20 });
  const log = Object.freeze([...Array.from({ length: 12 }, (_, i) => run({ at: monday + i })), oldMode]);
  assert.deepEqual(recent(log, 2), [oldMode, log[11]]);
  assert.equal(recent(log).length, 10);
  assert.equal(recent(log, 20).length, 13);
});

test('removing one of two simultaneous runs updates every summary and leaves the other run intact', () => {
  const games = [{ id: 'sample', modeRuns: config, checklist: { reset } }];
  const add = (all, level, path) => applyAction(all, games, 'sample', {
    add: { mode: 'a', level, path, stage: 'one', cleared: true },
  }, monday);
  const both = add(add({}, 'Intro', 'West'), 'Expert', 'East');
  const log = read(both, games, monday).sample.log;
  const [last, first] = recent(log);
  assert.equal(last.level, 'Expert');
  assert.equal(bestRun(log, mode).id, last.id);
  assert.equal(runsThisWeek(log, mode.id, reset, monday), 2);
  const after = applyAction(both, games, 'sample', { remove: last.id }, monday).sample.log;
  assert.deepEqual(recent(after), [first]);
  assert.equal(bestRun(after, mode).id, first.id);
  assert.equal(stageBest(after, mode)[0].level, 'Intro');
  assert.deepEqual(pathCounts(after), [{ name: 'West', runs: 1 }]);
  assert.equal(runsThisWeek(after, mode.id, reset, monday), 1);
  assert.equal(both.sample.log.length, 2);
});

test('reset line uses the next Monday in local time, including the DST change', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'Europe/Oslo';
    assert.equal(resetLine(reset, monday - 86400000), 'Resets Monday 04:00');
    assert.equal(resetLine(reset, monday + 1), 'Resets Monday 04:00');
    assert.equal(resetLine(reset, Date.UTC(2026, 2, 23, 3)), 'Resets Monday 05:00');
    process.env.TZ = 'America/New_York';
    assert.equal(resetLine(reset, monday), 'Resets Sunday 22:00');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('run validation handles named and numeric levels, blank scores and integer boundaries', () => {
  assert.equal(runError({ mode: 'unknown' }, config), 'Pick a mode');
  assert.equal(runError({ mode: 'a', level: 'Expert', score: '' }, config), null);
  assert.equal(runError({ mode: 'a', level: 'Retired' }, config), 'Difficulty must be 1 to 99');
  for (const level of ['', 0, 100, '1.5', '1e1']) assert.equal(runError({ mode: 'b', level }, config), 'Difficulty must be 1 to 99');
  for (const score of [-1, '3.5', '1e2', 10000000]) assert.equal(runError({ mode: 'b', level: 1, score }, config), 'Score must be a whole number');
  for (const score of [0, '9999999', null]) assert.equal(runError({ mode: 'b', level: '99', score }, config), null);
});

test('points allow clearing, zero, the exact cap and an unknown maximum', () => {
  for (const text of ['', '  ', '0', '9000']) assert.equal(pointsError(text, mode), null);
  for (const text of ['9001', '-1', '0.1', 'bad']) assert.equal(pointsError(text, mode), 'Points must be 0 to 9,000');
  assert.equal(pointsError('999999', numeric), null);
  assert.equal(pointsError('1000000', numeric), 'Points must be 0 to 999,999');
});
