import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeOf, startView } from '../src/rosterMode.js';

const withBond = { loadDetails() {}, bond: { name: 'Trust' } };
const noBond = { loadDetails() {} };

test('friendship route without bond opens Cards even with a saved Table choice', () => {
  assert.equal(modeOf(noBond, 'friendship'), null);
  assert.equal(startView(noBond, 'friendship', 'table'), 'grid');
});

test('saved view is kept for plain routes and for games with bond', () => {
  assert.equal(startView(noBond, '', 'table'), 'table');
  assert.equal(startView(noBond, 'abc', 'table'), 'table');
  assert.equal(modeOf(withBond, 'friendship'), 'friendship');
  assert.equal(startView(withBond, 'friendship', 'table'), 'table');
});
