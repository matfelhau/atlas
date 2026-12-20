import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleRows, previewRows, singleRows, changeChip, biggestRows, programRows, dirty, idleHint, idleNote, dayLabel, savedRules } from '../src/trackRules.js';

const MIN = 60_000;
const side = (ms, sessions, median, days) => ({ ms, sessions, median, days });
const report = (o = {}) => ({ from: 0, before: side(64 * 60 * MIN + 5 * MIN, 40, 90 * MIN, 20), after: side(61 * 60 * MIN + 40 * MIN, 38, 95 * MIN, 20), idleRemoved: 15 * MIN, joined: 2, short: 1, withIdle: 3, total: 40, biggest: [], ...o });

test('ruleRows: three pickers with the spec text and choices', () => {
  const rows = ruleRows({ mergeGap: 15, minSession: 1, idleTimeout: 0 });
  assert.deepEqual(rows.map((r) => r.title), ['Join short breaks', 'Minimum session', 'Idle timeout']);
  assert.deepEqual(rows[0].choices.map((c) => c.label), ['Off', 'Under 5 min', 'Under 15 min', 'Under 30 min', 'Under 60 min']);
  assert.deepEqual(rows[1].choices.map((c) => c.label), ['1 min', '2 min', '3 min', '5 min', '10 min']);
  assert.deepEqual(rows[2].choices.map((c) => c.label), ['Off', '5 min', '10 min', '15 min', '30 min']);
  assert.match(rows[2].text, /Controller play may look idle\./);
  assert.deepEqual(rows.map((r) => r.value), [15, 1, 0]);
  for (const r of rows) assert.doesNotMatch(r.text + r.choices.map((c) => c.label).join(), /[+▲→]|—|–/);
});

test('previewRows and singleRows read before and after', () => {
  const rows = previewRows(report());
  assert.deepEqual(rows, [
    { label: 'Sessions', before: '40', after: '38' },
    { label: 'Median session', before: '1h 30m', after: '1h 35m' },
    { label: 'Days played', before: '20', after: '20' },
  ]);
  assert.deepEqual(singleRows(report()), [
    { label: 'Idle time removed', value: '15m' },
    { label: 'Sessions joined', value: '2' },
    { label: 'Short launches left out', value: '1' },
  ]);
  assert.deepEqual(previewRows(null), []);
  assert.deepEqual(singleRows(null), []);
});

test('changeChip: less, more and none', () => {
  assert.equal(changeChip(report({ before: side(100 * MIN, 1, 0, 1), after: side(100 * MIN, 1, 0, 1) })), 'No change');
  assert.equal(changeChip({ before: side(300 * MIN, 1, 0, 1), after: side(155 * MIN, 1, 0, 1) }), '2h 25m less');
  assert.equal(changeChip({ before: side(100 * MIN, 1, 0, 1), after: side(140 * MIN, 1, 0, 1) }), '40m more');
  assert.equal(changeChip({ before: side(100 * MIN, 1, 0, 1), after: side(100 * MIN + 20_000, 1, 0, 1) }), 'No change', 'under half a minute is no change');
  assert.equal(changeChip(null), '');
});

test('biggestRows names the day and game and shows before to after', () => {
  const day = '2026-11-12';
  const rows = biggestRows(report({ biggest: [{ day, game: 'genshin', before: 250 * MIN, after: 205 * MIN }] }), [{ id: 'genshin', name: 'Genshin Impact' }]);
  assert.deepEqual(rows, [{ key: `${day}|genshin`, label: 'Thu 12 Nov · Genshin Impact', value: '4h 10m to 3h 25m' }]);
  assert.equal(biggestRows(report({ biggest: [{ day, game: 'x', before: MIN, after: 0 }] }), [])[0].label, 'Thu 12 Nov · x', 'unknown game falls back to its id');
  assert.deepEqual(biggestRows(report(), []), []);
  assert.deepEqual(biggestRows(null), []);
  assert.equal(dayLabel('2026-12-20'), 'Sun 20 Dec');
});

test('programRows lists every process, switched off games as not counted, and handles no games', () => {
  const games = [{ id: 'genshin', name: 'Genshin Impact', processes: ['GenshinImpact.exe', 'YuanShen.exe'] }, { id: 'hsr', name: 'Honkai: Star Rail', processes: ['StarRail.exe'] }];
  assert.deepEqual(programRows(games, ['hsr']), [
    { exe: 'GenshinImpact.exe', game: 'Genshin Impact', counted: true },
    { exe: 'YuanShen.exe', game: 'Genshin Impact', counted: true },
    { exe: 'StarRail.exe', game: 'Honkai: Star Rail', counted: false },
  ]);
  assert.deepEqual(programRows([], []), []);
  assert.deepEqual(programRows(undefined), []);
});

test('dirty compares the three rules; savedRules reads them from settings', () => {
  const a = { mergeGap: 15, minSession: 1, idleTimeout: 0 };
  assert.equal(dirty(a, { ...a }), false);
  for (const k of Object.keys(a)) assert.equal(dirty(a, { ...a, [k]: 99 }), true, k);
  assert.deepEqual(savedRules({ ...a, density: 'compact' }), a);
});

test('idleHint says so only when a timeout is picked and no session has idle data', () => {
  assert.equal(idleHint(report({ withIdle: 0 }), { idleTimeout: 10 }), 'No session has idle data yet.');
  assert.equal(idleHint(report({ withIdle: 0 }), { idleTimeout: 0 }), '');
  assert.equal(idleHint(report({ withIdle: 2 }), { idleTimeout: 10 }), '');
  assert.equal(idleHint(null, { idleTimeout: 10 }), '');
  assert.equal(idleNote(report()), '3 of 40 sessions have idle data');
  assert.equal(idleNote(null), '');
});
