const { test } = require('node:test');
const assert = require('node:assert/strict');
const settings = require('../electron/settings.cjs');
const ov = require('../electron/overview.cjs');

test('overviewMode and lastPage round-trip through settings', () => {
  const d = {};
  assert.deepEqual(settings.read(d).overviewMode, {});
  assert.equal(settings.write(d, 'overviewMode', { genshin: 'compact' }), true);
  assert.equal(settings.write(d, 'lastPage', { genshin: 'plan/prep' }), true);
  const s = settings.read(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(s.overviewMode, { genshin: 'compact' });
  assert.deepEqual(s.lastPage, { genshin: 'plan/prep' });
  assert.equal(s.paused, false);
});

test('settings reject bad overview values and keep the old ones', () => {
  const d = { settings: { overviewMode: { a: 'rich' } } };
  for (const bad of [{ a: 'big' }, [], 'rich', null, { '': 'rich' }, { a: 1 }]) assert.equal(settings.write(d, 'overviewMode', bad), false);
  for (const bad of [{ a: '../x' }, { a: 'a/b/c' }, [], null]) assert.equal(settings.write(d, 'lastPage', bad), false);
  assert.deepEqual(d.settings.overviewMode, { a: 'rich' });
  const many = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`g${i}`, 'rich']));
  assert.equal(ov.modesOk(many), false);
  assert.equal(ov.withMode(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`g${i}`, 'rich'])), 'new', 'rich'), null);
});
