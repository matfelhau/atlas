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
  assert.deepEqual(G.cleanGear({ genshin: { last: { relic: {} } }, hsr: 3 }), { genshin: { last: null, weapons: [], worn: {} } });
  assert.deepEqual(G.cleanGear({ genshin: { last: last() } }).genshin.last, last());
});

const schema = {
  source: 'manual', maxLevel: 15, slots: [{ id: 'alpha' }, { id: 'beta' }],
  props: ['main', 'a', 'b', 'c', 'd', 'e', 'fixed'].map(id => ({ id, sub: id !== 'fixed' })),
};
const games = [{ id: 'test', features: ['rolls'], gear: schema }];
const piece = {
  set: 'One', level: 15, rarity: 5, main: { prop: 'main', value: null },
  subs: [{ prop: 'a', value: 1.5, rolls: 6 }, { prop: 'b', value: null, rolls: 3 }],
  at: 1, src: 'scan',
};
const change = (item, char = 'owned', slot = 'alpha') => ({ worn: { char, slot, piece: item } });
const apply = (all, value, owned = ['owned'], gear = schema) => G.applyGear(all, ['test'], 'test', value, owned, gear);

test('cleanWorn checks schema, stats, levels and roll limits without inventing unknown counts', () => {
  assert.deepEqual(G.cleanWorn(piece, schema), piece);
  const unknown = { ...piece, set: null, level: 0, rarity: null, subs: [{ prop: 'a', value: null, rolls: null }] };
  assert.deepEqual(G.cleanWorn(unknown, schema), unknown);
  for (const bad of [
    { slot: 'other' }, { main: null }, { main: { prop: 'other' } }, { level: 16 }, { level: -1 },
    { set: 'x'.repeat(61) }, { at: -1 }, { src: 'other' }, { subs: [{ prop: 'a', value: Infinity }] },
    { subs: [{ prop: 'a', value: -1 }] }, { main: { prop: 'main', value: -1 } },
    ...['other', 'fixed', 'main'].map(prop => ({ subs: [{ prop }] })),
    { subs: [{ prop: 'a' }, { prop: 'a' }] }, { subs: [...'abcde'].map(prop => ({ prop })) },
    ...[0, 7, 1.5].map(rolls => ({ subs: [{ prop: 'a', rolls }] })),
    { subs: [{ prop: 'a', rolls: 5 }, { prop: 'b', rolls: 5 }] },
  ]) assert.equal(G.cleanWorn({ ...piece, ...bad }, schema), null, JSON.stringify(bad));
});

test('worn survives reload, artifact and weapon changes and removes one slot at a time', () => {
  const old = require('./fixtures/data/0.1.9-gear.json').gear;
  assert.deepEqual(G.cleanGear(old).genshin.worn, {});
  const saved = apply(old, change(piece));
  const first = saved.test.worn.owned.alpha;
  assert.equal(first.src, 'manual');
  assert.ok(first.at > piece.at);
  const both = apply(saved, change(piece, 'owned', 'beta'));
  const scanned = G.recordScan(both, IDS, 'genshin', { patch: { relic: relic() } }, 8);
  const armed = G.recordWeapon(scanned, IDS, 'genshin', { weapon: 1 }, 9);
  const reload = G.cleanGear(JSON.parse(JSON.stringify(armed)));
  assert.deepEqual(reload.test.worn, both.test.worn);
  const single = apply(reload, change(null));
  assert.deepEqual(single.test.worn, { owned: { beta: both.test.worn.owned.beta } });
  assert.ok(reload.test.worn.owned.alpha);
  const empty = apply(single, change(null, 'owned', 'beta'));
  assert.deepEqual(empty.test.worn, {});
  assert.deepEqual(empty.genshin, armed.genshin);
});

test('worn accepts only one valid manual edit for a stored owner, never demo ownership', () => {
  const action = change(piece);
  const saved = G.rendererChange({}, games, 'test', action, ['owned']);
  assert.deepEqual(saved.reply, saved.gear.test.worn);
  assert.ok(saved.reply.owned.alpha);
  for (const owned of [undefined, [], ['other'], 'owned']) {
    for (const item of [piece, null]) assert.equal(G.rendererChange(saved.gear, games, 'test', change(item), owned), null);
  }
  for (const bad of [change(piece, 'demo'), change(piece, 'owned', 'other'), change({}), change(undefined),
    { ...action, owner: 'owned' }, { worn: null }]) assert.equal(apply(saved.gear, bad), null);
  assert.equal(apply({}, action, ['owned'], { ...schema, source: 'builds' }), null);
  assert.equal(G.rendererAction(games, 'test', { owner: 'owned' }), null);
  assert.equal(G.rendererAction([{ ...games[0], features: ['gear'] }], 'test', action), null);
  assert.equal(G.rendererAction([{ ...games[0], gear: { ...schema, source: 'builds' } }], 'test', action), null);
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

test('gear writes keep other collections on disk without exposing unvalidated fields', () => {
  const sibling = { pieces: [{ id: 'kept' }], runs: [{ at: 1 }] };
  const data = { genshin: structuredClone(sibling), test: structuredClone(sibling) };
  const saved = apply(data, change(piece));
  for (const key of ['genshin', 'test']) {
    assert.deepEqual(saved[key].pieces, sibling.pieces);
    assert.deepEqual(saved[key].runs, sibling.runs);
    assert.equal(G.cleanGear(saved)[key].pieces, undefined);
  }
  const updated = G.applyGear(saved, ['genshin'], 'genshin', { last: last() });
  assert.deepEqual(updated.test.worn, saved.test.worn);
  assert.deepEqual(updated.genshin.runs, sibling.runs);
  assert.deepEqual(data.test, sibling);
});
