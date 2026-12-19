import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldCloseForm, draftKey } from '../src/dexForm.js';

test('a reply closes the session it was sent from', () => {
  assert.equal(shouldCloseForm(1, 1), true);
});
test('a late reply does not close a session opened since (other category)', () => {
  assert.equal(shouldCloseForm(2, 1), false);
});
test('same category reopened: save 96, cancel, reopen and type 97 — the first reply does not close it', () => {
  let counter = 0;
  const first = ++counter; // open creatures, save 96
  const reopened = ++counter; // cancel, reopen creatures, draft 97
  assert.equal(shouldCloseForm(reopened, first), false);
  assert.equal(shouldCloseForm(reopened, reopened), true, 'its own reply still closes it');
});
test('a reply after the form was already closed does nothing', () => {
  assert.equal(shouldCloseForm(null, 1), false);
});
test('step clicks (no session) never close a form', () => {
  assert.equal(shouldCloseForm(3, null), false);
  assert.equal(shouldCloseForm(3, undefined), false);
  assert.equal(shouldCloseForm(null, null), false);
});
test('same session, draft changed after sending (save 96, type 98): the reply keeps the form open', () => {
  assert.equal(shouldCloseForm(1, 1, draftKey('98', ''), draftKey('96', '')), false);
  assert.equal(shouldCloseForm(1, 1, draftKey('96', '12'), draftKey('96', '1')), false, 'total changes count too');
});
test('same session, draft unchanged: the reply closes the form', () => {
  assert.equal(shouldCloseForm(1, 1, draftKey('96', '100'), draftKey('96', '100')), true);
});
test('changed draft in another session still never closes', () => {
  assert.equal(shouldCloseForm(2, 1, draftKey('96', ''), draftKey('96', '')), false);
});
