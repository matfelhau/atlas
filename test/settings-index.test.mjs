import test from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, countBySection, jumpSection, SECTION_LABELS, EXTRA_ROWS } from '../src/settingsIndex.js';
import { SETTINGS_SECTIONS } from '../src/nav.js';

const rows = [
  { id: 'a', section: 'general', title: 'Start with Windows', text: 'Atlas starts minimised in the tray' },
  { id: 'b', section: 'tracking', title: 'Pause tracking', text: 'No new sessions are recorded' },
  { id: 'c', section: 'data', title: 'Export data', text: 'Sessions as one JSON file' },
];

test('empty query keeps every row in order', () => {
  assert.equal(filterRows(rows, ''), rows);
  assert.equal(filterRows(rows, '   '), rows);
});

test('filter matches title or text, case-insensitive, all words', () => {
  assert.deepEqual(filterRows(rows, 'PAUSE').map((r) => r.id), ['b']);
  assert.deepEqual(filterRows(rows, 'sessions').map((r) => r.id), ['b', 'c']);
  assert.deepEqual(filterRows(rows, 'sessions json').map((r) => r.id), ['c']);
  assert.deepEqual(filterRows(rows, 'zzz'), []);
});

test('filter tolerates missing text and non-string titles', () => {
  assert.deepEqual(filterRows([{ id: 'x', section: 'data' }], 'x'), []);
  assert.deepEqual(filterRows([{ id: 'x', section: 'data', title: 'Hello' }], 'hel').length, 1);
});

test('countBySection counts hits per section', () => {
  assert.deepEqual(countBySection(rows), { general: 1, tracking: 1, data: 1 });
  assert.deepEqual(countBySection([]), {});
});

test('jumpSection stays when the current section has hits, else first section with hits', () => {
  const hits = filterRows(rows, 'sessions');
  assert.equal(jumpSection(hits, 'data', SETTINGS_SECTIONS), 'data');
  assert.equal(jumpSection(hits, 'general', SETTINGS_SECTIONS), 'tracking');
  assert.equal(jumpSection([], 'general', SETTINGS_SECTIONS), 'general');
});

test('every section has a label and extra rows point at real sections', () => {
  for (const id of SETTINGS_SECTIONS) assert.ok(SECTION_LABELS[id], id);
  for (const r of EXTRA_ROWS) assert.ok(SETTINGS_SECTIONS.includes(r.section));
});

test('privacy section exists and is searchable', () => {
  assert.equal(SECTION_LABELS.privacy, 'Privacy');
  assert.ok(SETTINGS_SECTIONS.includes('privacy'));
  assert.deepEqual(filterRows(EXTRA_ROWS, 'friend').map((r) => r.section), ['privacy']);
});

test('screenshot privacy and automatic capture are searchable in Games', async () => {
  const { GALLERY_ROW } = await import('../src/settingsIndex.js');
  assert.equal(filterRows([GALLERY_ROW], 'screenshots UID')[0].section, 'games');
});

test('searching Settings for join, idle or minimum lands on Tracking through the tracking-rules entry', () => {
  const entry = EXTRA_ROWS.find((r) => r.id === 'tracking-rules');
  assert.equal(entry.section, 'tracking');
  for (const word of ['join', 'idle', 'minimum']) assert.deepEqual(filterRows(EXTRA_ROWS, word).map((r) => r.id), ['tracking-rules'], word);
  assert.equal(jumpSection(filterRows(EXTRA_ROWS, 'join'), 'general', SETTINGS_SECTIONS), 'tracking');
});

test('searching for "day starts" finds a Games entry, since the row moved into Server and resets (spec 194)', () => {
  const hits = filterRows(EXTRA_ROWS, 'day starts');
  assert.deepEqual(hits.map((r) => [r.id, r.section]), [['day-starts', 'games']]);
  assert.equal(jumpSection(hits, 'tracking', SETTINGS_SECTIONS), 'games');
});
