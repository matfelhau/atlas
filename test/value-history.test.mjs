import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rows, restoreValues, allConflicts, lockable, valueText, fieldLabel, conflictText, SOURCE } from '../src/valueHistory.js';
import { badge } from '../src/scanReview.js';
import { CHAR_TABS, charTab } from '../src/character.js';

const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const at = (days, h, m = 0) => new Date(2026, 11, 18 - days, h, m).getTime();
const hist = { mualani: [
  { at: at(2, 9), field: 'level', from: null, to: 80, src: 'scan' },
  { at: at(1, 23, 59), field: 'level', from: 80, to: 90, src: 'manual' },
  { at: at(0, 0, 1), field: 'weapon.id', from: 1, to: 2, src: 'scan' },
  { at: at(0, 9), field: 'level', from: 90, to: 70, src: 'scan', ignored: true },
  { at: at(0, 10), field: 'talents', from: [8, 8, 8], to: [9, 9, 9], src: 'restore' },
] };

test('rows group by local day across midnight, newest first', () => {
  const g = rows(hist, 'mualani', NOW);
  assert.deepEqual(g.map((x) => [x.label, x.rows.length]), [['Today', 3], ['Yesterday', 1], [new Date(at(2, 9)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), 1]]);
  assert.deepEqual(g[0].rows.map((r) => r.field), ['talents', 'level', 'weapon.id']);
  assert.deepEqual(rows(hist, 'nobody', NOW), []);
  assert.deepEqual(rows(undefined, 'mualani', NOW), []);
});

test('rows say what can be restored and what was ignored', () => {
  const r = Object.fromEntries(rows(hist, 'mualani', NOW).flatMap((g) => g.rows).map((x) => [x.ignored ? 'level:ignored' : `${x.field}:${x.src}`, x]));
  assert.equal(r['level:manual'].canRestore, true);
  assert.equal(r['level:ignored'].canRestore, true, 'the ignored row has a from value');
  assert.equal(r['level:scan'].canRestore, false, 'the first read has no earlier value');
  assert.equal(r['weapon.id:scan'].canRestore, false, 'weapons cannot be restored');
  assert.equal(r['talents:restore'].canRestore, true);
  assert.equal(r['level:ignored'].ignored, true);
  assert.equal(rows({ a: [{ at: 5, field: 'level', from: null, to: 80, src: 'scan' }] }, 'a', NOW)[0].rows[0].canRestore, false, 'unknown before: nothing to restore');
  assert.equal(r['level:manual'].label, 'Level');
});

test('restoreValues gives the manual values for level, cons and talents and null otherwise', () => {
  assert.deepEqual(restoreValues({ field: 'level', from: 80 }), { level: 80 });
  assert.deepEqual(restoreValues({ field: 'cons', from: 0 }), { cons: 0 });
  assert.deepEqual(restoreValues({ field: 'talents', from: [8, 8, 8] }), { talents: [8, 8, 8] });
  assert.equal(restoreValues({ field: 'level', from: null }), null);
  assert.equal(restoreValues({ field: 'weapon.level', from: 80 }), null);
  assert.equal(restoreValues({ field: 'relic.sands', from: 'x' }), null);
  assert.equal(restoreValues(null), null);
});

test('texts: unknown, talents, constellations and weapon names; sources are the four labels', () => {
  assert.equal(valueText('level', null), 'Unknown');
  assert.equal(valueText('talents', [8, 8, 9]), '8 / 8 / 9');
  assert.equal(valueText('cons', 2), 'C2');
  assert.equal(valueText('weapon.id', 5, { 5: { name: 'Surf\'s Up' } }), 'Surf\'s Up');
  assert.equal(valueText('weapon.id', 5, {}), 'Unknown weapon');
  assert.equal(fieldLabel('relic.circlet'), 'Circlet');
  assert.deepEqual(Object.values(SOURCE), ['Scanner', 'You', 'Review', 'Restore']);
  assert.equal(conflictText({ field: 'level', scanned: 80, mine: 90 }), 'Scanner read 80, you set 90');
  assert.equal(`${[...Object.values(SOURCE), conflictText({ field: 'level', scanned: 80, mine: 90 })].join(' ')}`.includes('+'), false);
});

test('allConflicts and the menu badge count open misreads plus conflicts', () => {
  const manuals = { mualani: { level: 80, cons: 1, talents: [8, 8, 8], updated: 200, manual: { level: 90, cons: 2, at: 100 } }, furina: { level: 5, updated: 1, manual: { level: 6, at: 5 } } };
  const c = allConflicts(manuals);
  assert.deepEqual(c.map((x) => [x.char, x.field]), [['mualani', 'level'], ['mualani', 'cons']]);
  assert.deepEqual(allConflicts(undefined), []);
  const review = { items: [{ char: 'a', field: 'level', screen: 'attributes', at: 1, raw: '5', value: 5, conf: 10, options: [] }], choices: {} };
  assert.equal(badge(review, c), 3);
  assert.equal(badge(review), 1);
  assert.equal(badge(undefined, c), 2);
  assert.equal(badge(undefined, undefined), 0);
});

test('lockable lists your values with their lock state', () => {
  assert.deepEqual(lockable({ manual: { level: 90, talents: [8, 8, 8], locked: ['talents'] } }), [{ field: 'level', value: 90, locked: false }, { field: 'talents', value: [8, 8, 8], locked: true }]);
  assert.deepEqual(lockable(undefined), []);
  assert.deepEqual(lockable({ manual: { at: 1 } }), []);
});

test('History is a character tab after About', () => {
  assert.deepEqual(CHAR_TABS.map(([k]) => k).slice(-2), ['about', 'history']);
  assert.equal(CHAR_TABS.at(-1)[1], 'History');
  assert.equal(charTab('history'), 'history');
});
