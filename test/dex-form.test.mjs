import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldCloseForm } from '../src/dexForm.js';

test('a reply closes the form it was sent from', () => {
  assert.equal(shouldCloseForm('creatures', 'creatures'), true);
});
test('a late reply does not close a form opened since', () => {
  assert.equal(shouldCloseForm('plants', 'creatures'), false);
});
test('a reply after the form was already closed does nothing', () => {
  assert.equal(shouldCloseForm(null, 'creatures'), false);
});
test('step clicks (no form) never close a form', () => {
  assert.equal(shouldCloseForm('plants', null), false);
  assert.equal(shouldCloseForm(null, null), false);
});
