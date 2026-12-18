const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../electron/gear.cjs');

const relic = () => ({ slot: 'circlet', set: 15020, setName: 'Golden Troupe', level: 20, rarity: 5, main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 }, subs: [{ prop: 'FIGHT_PROP_ATTACK', value: 37 }] });
const last = (o = {}) => ({ relic: relic(), char: 'yelan', at: 5, owner: null, ...o });
const IDS = ['genshin'];

test('invalid relic is rejected', () => {
  for (const bad of [{ ...relic(), slot: 'boots' }, { ...relic(), main: null }, { ...relic(), main: { prop: 'x', value: 1 } }, { ...relic(), subs: [1] }, { ...relic(), subs: [1, 2, 3, 4, 5].map(() => relic().main) }, { ...relic(), level: 21 }, { ...relic(), set: 'a' }]) {
    assert.equal(G.applyGear({}, IDS, 'genshin', { last: last({ relic: bad }) }), null);
  }
  assert.equal(G.applyGear({}, IDS, 'genshin', { last: last({ at: 'now' }) }), null);
  assert.equal(G.applyGear({}, IDS, 'genshin', {}), null);
  assert.equal(G.applyGear({}, IDS, 'genshin', null), null);
});

test('a valid scan is stored and input is not changed', () => {
  const all = { genshin: { last: null } };
  const next = G.applyGear(all, IDS, 'genshin', { last: last() });
  assert.deepEqual(next.genshin.last, last());
  assert.equal(all.genshin.last, null);
});

test('owner must be owned and a scan must exist', () => {
  const all = { genshin: { last: last() } };
  assert.equal(G.applyGear(all, IDS, 'genshin', { owner: 'furina' }, ['yelan']), null);
  assert.equal(G.applyGear(all, IDS, 'genshin', { owner: 'furina' }), null);
  assert.equal(G.applyGear({}, IDS, 'genshin', { owner: 'furina' }, ['furina']), null);
  assert.equal(G.applyGear(all, IDS, 'genshin', { owner: 'furina' }, ['furina']).genshin.last.owner, 'furina');
});

test('unknown game returns null', () => {
  assert.equal(G.applyGear({}, IDS, 'nope', { last: last() }), null);
});

test('cleanGear drops bad entries', () => {
  assert.deepEqual(G.cleanGear(null), {});
  assert.deepEqual(G.cleanGear([]), {});
  assert.deepEqual(G.cleanGear({ genshin: { last: { relic: {} } }, hsr: 3 }), { genshin: { last: null, weapons: [] } });
  assert.deepEqual(G.cleanGear({ genshin: { last: last() } }).genshin.last, last());
});

test('recordScan keeps the owner mark for the same piece and clears it for a new one', () => {
  const result = { char: 'yelan', patch: { relic: relic() } };
  const marked = { genshin: { last: last({ owner: 'furina' }) } };
  assert.equal(G.recordScan(marked, IDS, 'genshin', result, 9).genshin.last.owner, 'furina');
  assert.equal(G.recordScan(marked, IDS, 'genshin', result, 9).genshin.last.at, 9);
  const other = { char: 'yelan', patch: { relic: { ...relic(), level: 16 } } };
  assert.equal(G.recordScan(marked, IDS, 'genshin', other, 9).genshin.last.owner, null);
  assert.equal(G.recordScan(marked, IDS, 'genshin', { char: 'yelan', patch: {} }, 9), null);
  assert.equal(G.recordScan({}, IDS, 'genshin', { patch: { relic: relic() } }, 9).genshin.last.char, null);
});
