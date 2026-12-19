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
  assert.deepEqual(G.cleanGear({ genshin: { last: { relic: {} } }, hsr: 3 }), { genshin: { last: null, weapons: [], worn: {}, companions: [] } });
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

const companion = { id: 'c-1-0', companion: 42, level: null, squad: false, at: 1, src: 'scan' };
const addCompanion = { addCompanion: { companion: 42, level: 30, squad: true } };

test('cleanCompanion checks stored fields and cleanGear keeps only unique valid companions', () => {
  assert.deepEqual(G.cleanCompanion({ ...companion, extra: true }), companion);
  for (const bad of [{ id: '' }, { id: 'x'.repeat(81) }, { companion: 0 }, { companion: 1.5 },
    { level: 0 }, { level: 91 }, { level: 3.5 }, { squad: 1 }, { at: -1 }, { src: 'demo' }]) {
    assert.equal(G.cleanCompanion({ ...companion, ...bad }), null);
  }
  const stored = [null, companion, { ...companion, id: 'duplicate' }, { ...companion, companion: 43 }];
  assert.deepEqual(G.cleanGear({ test: { companions: stored } }).test.companions, [companion]);
});

test('companion IPC gates actions, stamps manual rows and keeps the companion identity on edit', () => {
  const enabled = [{ id: 'test', features: ['companions'] }];
  const send = (gear, value) => G.rendererChange(gear, enabled, 'test', value);
  assert.equal(G.rendererAction(games, 'test', addCompanion), null);
  assert.equal(G.rendererAction([{ id: 'test', features: ['gear'] }], 'test', addCompanion), null);
  assert.equal(G.applyGear({}, [], 'test', addCompanion), null);
  for (const bad of [{ ...addCompanion, owner: 'owned' }, { addCompanion: null },
    { addCompanion: { ...companion, level: 91 } }, { addCompanion: { ...companion, squad: 'no' } },
    { editCompanion: companion }, { removeCompanion: 'missing' }]) assert.equal(send({}, bad), null);
  const first = send({}, { addCompanion: { ...companion, ...addCompanion.addCompanion } });
  assert.deepEqual(first.reply, first.gear.test.companions);
  const [row] = first.reply;
  assert.match(row.id, /^c-\d+-\d+$/);
  assert.ok(row.at > 1);
  assert.deepEqual(row, { ...addCompanion.addCompanion, id: row.id, at: row.at, src: 'manual' });
  assert.equal(send(first.gear, addCompanion), null);
  assert.equal(apply(first.gear, addCompanion), null);
  const edit = send(first.gear, { editCompanion: { id: row.id, companion: 99, level: null, squad: false } });
  assert.deepEqual(edit.reply, [{ ...row, level: null, squad: false, at: edit.reply[0].at }]);
  assert.deepEqual(send(edit.gear, { removeCompanion: row.id }).reply, []);
  assert.equal(first.reply[0].level, 30);
});

test('companion writes and other gear changes keep sibling fields across games and reload', () => {
  const raw = { test: { last: last(), future: [1] }, other: { companions: [companion], future: [2] } };
  const worn = apply(raw, change(piece));
  const armed = apply(worn, { addWeapon: { weapon: 5, refinement: 1, level: 1 } });
  const saved = apply(armed, addCompanion);
  assert.deepEqual(saved.test, { ...armed.test, companions: saved.test.companions });
  assert.deepEqual(saved.other, armed.other);
  const owner = apply(saved, { owner: 'owned' });
  const removed = apply(owner, { removeWeapon: armed.test.weapons[0].id });
  const scanned = G.recordWeapon(removed, ['test'], 'test', { weapon: 7 }, 9);
  const next = apply(scanned, change(null));
  assert.deepEqual(next.test.future, [1]);
  assert.deepEqual(next.other.future, [2]);
  const clean = G.cleanGear(JSON.parse(JSON.stringify(next)));
  assert.deepEqual(clean.test.companions, saved.test.companions);
  assert.deepEqual(clean.other.companions, [companion]);
  assert.equal(clean.test.last.owner, 'owned');
  assert.equal(clean.test.weapons[0].weapon, 7);
  assert.equal(clean.test.future, undefined);
});

test('the 201st companion drops the oldest and same-time additions get unique IDs', t => {
  t.mock.method(Date, 'now', () => 1000);
  const companions = Array.from({ length: 200 }, (_, i) => ({ ...companion, companion: i + 1, at: 200 - i, id: 'old-' + i }));
  const add = (all, n) => apply(all, { addCompanion: { ...addCompanion.addCompanion, companion: n } });
  const first = add({ test: { companions } }, 201);
  assert.equal(first.test.companions.length, 200);
  assert.ok(!first.test.companions.some(c => c.at === 1));
  const second = add(first, 202);
  assert.deepEqual(second.test.companions.slice(-2).map(c => c.id), ['c-1000-0', 'c-1000-1']);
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
