const { test } = require('node:test');
const assert = require('node:assert/strict');
const sm = require('../electron/sidemenu.cjs');
const settings = require('../electron/settings.cjs');

const many = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`g${i}`, ['play']]));

test('closedOk accepts valid maps and refuses the rest', () => {
  assert.equal(sm.closedOk({}), true);
  assert.equal(sm.closedOk({ genshin: ['account', 'progress'], insights: ['play'] }), true);
  for (const bad of [null, [], 'x', 5, { a: 'play' }, { a: [1] }, { a: ['../x'] }, { a: ['Play'] }, { a: ['play', 'play'] }, { '': ['play'] }, { ['x'.repeat(61)]: ['play'] }, { a: ['k'.repeat(31)] }]) assert.equal(sm.closedOk(bad), false);
  assert.equal(sm.closedOk({ a: Array.from({ length: 12 }, (_, i) => `k${i}`) }), true);
  assert.equal(sm.closedOk({ a: Array.from({ length: 13 }, (_, i) => `k${i}`) }), false);
  assert.equal(sm.closedOk(many(60)), true);
  assert.equal(sm.closedOk(many(61)), false);
});

test('withClosed adds, replaces, removes and returns the same map when unchanged', () => {
  const m = { a: ['play'] };
  assert.deepEqual(sm.withClosed(undefined, 'a', ['play']), { a: ['play'] });
  assert.deepEqual(sm.withClosed(m, 'b', ['pulls']), { a: ['play'], b: ['pulls'] });
  assert.deepEqual(sm.withClosed(m, 'a', ['play', 'pulls']), { a: ['play', 'pulls'] });
  assert.deepEqual(sm.withClosed(m, 'a', []), {});
  assert.equal(sm.withClosed(m, 'a', ['play']), m);
  assert.equal(sm.withClosed(m, 'zz', []), m);
  assert.deepEqual(m, { a: ['play'] });
});

test('withClosed returns null for bad id, bad key and a full map', () => {
  assert.equal(sm.withClosed({}, '', ['play']), null);
  assert.equal(sm.withClosed({}, 5, ['play']), null);
  assert.equal(sm.withClosed({}, 'a', ['../x']), null);
  assert.equal(sm.withClosed({}, 'a', 'play'), null);
  assert.equal(sm.withClosed(many(60), 'new', ['play']), null);
  assert.deepEqual(Object.keys(sm.withClosed(many(60), 'g1', ['pulls'])).length, 60);
});

test('settings.menuClosed defaults to {} and refuses bad values', () => {
  assert.deepEqual(settings.DEFAULTS.menuClosed, {});
  assert.deepEqual(settings.read({}).menuClosed, {});
  assert.equal(settings.valid('menuClosed', { genshin: ['account'] }), true);
  const d = { settings: { menuClosed: { genshin: ['account'] } } };
  for (const bad of ['x', [], null, { a: ['../x'] }, { a: Array.from({ length: 13 }, (_, i) => `k${i}`) }, many(61)]) {
    assert.equal(settings.valid('menuClosed', bad), false);
    assert.equal(settings.write(d, 'menuClosed', bad), false);
    assert.deepEqual(d.settings.menuClosed, { genshin: ['account'] });
  }
  assert.equal(settings.write(d, 'menuClosed', { hsr: ['play'] }), true);
  assert.deepEqual(settings.read(d).menuClosed, { hsr: ['play'] });
});

test('withClosed does not throw on a corrupt stored value and replaces it', () => {
  for (const bad of ['play', 5, null, { length: 1 }]) {
    assert.deepEqual(sm.withClosed({ a: bad }, 'a', ['play']), { a: ['play'] });
  }
});
