import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldClearTodoForm } from '../src/seasonForm.js';

// A tiny model of the form: the same sequence the page runs (add reads the fields, the reply decides).
function form() {
  const f = { text: '', missable: false, latest: 0, fields() { return { text: f.text, missable: f.missable }; } };
  f.add = () => { const id = ++f.latest; const sent = f.fields(); return () => { if (shouldClearTodoForm(f.latest, id, f.fields(), sent)) { f.text = ''; f.missable = false; } }; };
  return f;
}

test('save A, type B, reply A: B and the missable box are kept (spec 69)', () => {
  const f = form();
  f.text = 'A'; f.missable = false;
  const reply = f.add();
  f.text = 'B'; f.missable = true;
  reply();
  assert.deepEqual(f.fields(), { text: 'B', missable: true });
});

test('save A, tick missable, reply A: the box stays ticked and the text stays', () => {
  const f = form();
  f.text = 'A';
  const reply = f.add();
  f.missable = true;
  reply();
  assert.deepEqual(f.fields(), { text: 'A', missable: true });
});

test('save A, reply A with no further typing: the form is cleared as before', () => {
  const f = form();
  f.text = 'A'; f.missable = true;
  f.add()();
  assert.deepEqual(f.fields(), { text: '', missable: false });
});

test('an older reply never clears the form after a newer save, even if the text is the same again', () => {
  const f = form();
  f.text = 'A';
  const first = f.add();
  f.text = 'B';
  const second = f.add();
  f.text = 'A';
  first();
  assert.equal(f.text, 'A', 'reply to the first save is stale');
  second();
  assert.equal(f.text, 'A', 'reply to the second save: the field no longer holds B');
});

test('the page decides with shouldClearTodoForm and never clears the form unconditionally', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/pages/SeasonBoard.jsx', import.meta.url), 'utf8');
  assert.match(src, /shouldClearTodoForm\(todoSave\.current, saveId, draft\.current, sent\)/);
  assert.doesNotMatch(src, /\(\) => \{ setText\(''\); setMissable\(false\); \}\)/);
});
