const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanSubject, noteItems, formatNotes, commitFromBody, notesFromInfo, MAX_ITEMS } = require('../electron/release-notes.cjs');

test('cleanSubject drops the PR number and extra spaces', () => {
  assert.equal(cleanSubject('Today: since last time (idea 44) (#99)'), 'Today: since last time (idea 44)');
  assert.equal(cleanSubject('  Fix   tray  '), 'Fix tray');
  assert.equal(cleanSubject(undefined), '');
  assert.equal(cleanSubject('x'.repeat(400)).length, 160);
});

test('noteItems leaves out merges, releases, docs-only rounds and duplicates', () => {
  const items = noteItems([
    'Merge branch main',
    'Release 0.1.3',
    'Bump electron',
    'docs: typo',
    'ci(preview): retry',
    'Idea register: round 6 (117–122) (#97)',
    'Pins and recents (#95)',
    'Pins and recents (#96)',
    '',
    null,
    'Codex per game (#60)',
  ]);
  assert.deepEqual(items, ['Pins and recents', 'Codex per game']);
});

test('noteItems leaves out internal rounds that users do not notice', () => {
  const items = noteItems([
    "Record Maya's input on keyboard shortcuts (M45) (#406)",
    'Add specs for Echo tuning, Data Bank and scanner support (#378)',
    'Update specs 140, 135 and 100 after review findings (#390)',
    'Clarify specs 163 and 71 after review findings (#374)',
    'Add the Busy day and Routine runner test cases from Maya to the specs (#331)',
    'Add missing tests for value history (#165)',
    'Plan team: spec batch 5 (#215)',
    'QA crawler: keep scan views apart (#161)',
    'Codex can contribute ideas and specs too (#211)',
    'Gemini\'s role is written down (#322)',
    'Dependencies: weekly update (2026-12-19) (#328)',
    'Code health: count an export (#136)',
    'test: more cases',
    'Test navigation on Windows with demo and empty profiles (#249)',
    'Update build team status in team overview (#162)',
    'Require tests for new functionality in the Claude review (#27)',
    'Add the hidden-by-filters count to the multi-select spec (#339)',
    'Add Maya M23 to specs 137 and 135 (#325)',
    'Record idea picks 135 to 159 and add specs for batches 6 and 7 (#262)',
    'See how much disk space Atlas uses and clear its cache (#368)',
    'Add your own games from a template (#309)',
  ]);
  assert.deepEqual(items, ['See how much disk space Atlas uses and clear its cache', 'Add your own games from a template']);
});

test('formatNotes lists the changes under a heading', () => {
  const t = formatNotes(['Home: edit layout (#92)', 'Privacy settings (#98)']);
  assert.equal(t, "## What's new\n\n- Home: edit layout\n- Privacy settings\n");
});

test('formatNotes says maintenance when nothing user-facing changed', () => {
  assert.match(formatNotes(['Merge x', 'docs: y']), /- Small fixes and maintenance\./);
  assert.match(formatNotes([]), /- Small fixes and maintenance\./);
});

test('formatNotes caps the list and counts the rest', () => {
  const many = Array.from({ length: MAX_ITEMS + 3 }, (_, i) => `Change ${i}`);
  const t = formatNotes(many);
  assert.equal(t.split('\n').filter((l) => l.startsWith('- Change')).length, MAX_ITEMS);
  assert.match(t, /- …and 3 more changes/);
  assert.match(formatNotes(many.slice(0, MAX_ITEMS + 1)), /- …and 1 more change$/m);
});

test('formatNotes adds the since line and a hidden commit marker', () => {
  const t = formatNotes(['A'], { since: 'v0.1.2', commit: 'abc1234def' });
  assert.match(t, /_Changes since v0\.1\.2\._/);
  assert.match(t, /<!-- atlas-commit: abc1234def -->/);
  assert.equal(commitFromBody(t), 'abc1234def');
});

test('commitFromBody finds the marker or returns null', () => {
  assert.equal(commitFromBody('text <!--atlas-commit:ABCDEF1--> more'), 'abcdef1');
  assert.equal(commitFromBody('no marker'), null);
  assert.equal(commitFromBody('<!-- atlas-commit: xyz -->'), null);
  assert.equal(commitFromBody(null), null);
});

test('notesFromInfo reads markdown bullets from the yml file', () => {
  const md = formatNotes(['Home: edit layout (#92)', 'Codex (#60)'], { commit: 'abcdef1' });
  assert.deepEqual(notesFromInfo(md), ['Home: edit layout', 'Codex']);
});

test('notesFromInfo reads HTML from the GitHub feed and decodes entities', () => {
  const html = "<h2>What's new</h2><ul><li>Pins &amp; recents</li><li><strong>Today</strong> page</li></ul><!-- atlas-commit: abcdef1 -->";
  assert.deepEqual(notesFromInfo(html), ['Pins & recents', 'Today page']);
});

test('notesFromInfo handles the full-changelog list form and junk', () => {
  assert.deepEqual(notesFromInfo([{ version: '0.1.3', note: '- One\n- Two' }, { version: '0.1.2', note: '* Three' }]), ['One', 'Two', 'Three']);
  assert.deepEqual(notesFromInfo(null), []);
  assert.deepEqual(notesFromInfo(''), []);
  assert.deepEqual(notesFromInfo(42), []);
  assert.deepEqual(notesFromInfo('Plain text without bullets'), []);
  assert.deepEqual(notesFromInfo([null, 3, { note: 5 }]), []);
});

test('notesFromInfo caps the number of lines', () => {
  const md = Array.from({ length: 30 }, (_, i) => `- Item ${i}`).join('\n');
  assert.equal(notesFromInfo(md).length, 20);
  assert.equal(notesFromInfo(md, 5).length, 5);
});
