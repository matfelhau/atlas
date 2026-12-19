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

// ---- recordWorn: the scanner wrote a piece worn by a character (games with sink 'emit') ----
const WORN_GAME = {
  id: 'rpg', characters: ['ann', 'bob'],
  gear: {
    maxLevel: 15, source: 'manual', slots: [{ id: 'head', label: 'Head' }, { id: 'body', label: 'Body' }],
    props: [{ id: 'hp', label: 'HP', percent: false, sub: true }, { id: 'spd', label: 'SPD', percent: false, sub: true }, { id: 'crit', label: 'CRIT', percent: true, sub: true }],
  },
};
const GAMES = [WORN_GAME];
const read = (o = {}) => ({ slot: 'head', set: null, level: 12, rarity: null, main: { prop: 'hp', value: 700 }, subs: [{ prop: 'spd', value: 4, rolls: null }, { prop: 'crit', value: 5.8, rolls: null }], ...o });
const rec = (all, piece = read(), conf = 90, now = 100, char = 'ann', slot = piece.slot) => G.recordWorn(all, GAMES, 'rpg', { char, slot, piece }, conf, now);

test('recordWorn stores a new piece with src scan and leaves the input alone', () => {
  const all = {};
  const r = rec(all);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.rpg.worn.ann.head, { set: null, level: 12, rarity: null, main: { prop: 'hp', value: 700 }, subs: [{ prop: 'spd', value: 4, rolls: null }, { prop: 'crit', value: 5.8, rolls: null }], at: 100, src: 'scan' });
  assert.deepEqual(all, {});
  assert.ok(G.cleanGear(r.all).rpg.worn.ann.head, 'it survives a reload');
});

test('recordWorn on the same piece keeps the typed rolls and the source, and updates level and time', () => {
  const stored = { rpg: { last: null, weapons: [], worn: { ann: { head: { set: null, level: 5, rarity: null, main: { prop: 'hp', value: 700 }, subs: [{ prop: 'spd', value: 4, rolls: 2 }, { prop: 'crit', value: 5.8, rolls: 1 }], at: 50, src: 'manual' } } } } };
  const r = rec(stored, read({ level: 12 }), 90, 200);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.rpg.worn.ann.head, { ...stored.rpg.worn.ann.head, level: 12, at: 200 });
  assert.equal(r.all.rpg.worn.ann.head.src, 'manual');
  assert.deepEqual(r.all.rpg.worn.ann.head.subs.map((s) => s.rolls), [2, 1]);
});

test('recordWorn: an identical piece is unchanged and nothing is written', () => {
  const first = rec({}).all;
  const again = rec(first, read(), 90, 999);
  assert.deepEqual([again.status, again.all === first], ['unchanged', true]);
  assert.equal(rec(first, read(), 5, 999).status, 'unchanged', 'unsure but equal is unchanged');
});

test('recordWorn: a different piece replaces the stored one with src scan', () => {
  const stored = rec({}, read(), 90, 50).all;
  const r = rec(stored, read({ main: { prop: 'hp', value: 800 } }), 90, 300);
  assert.equal(r.status, 'saved');
  assert.deepEqual([r.all.rpg.worn.ann.head.main.value, r.all.rpg.worn.ann.head.at, r.all.rpg.worn.ann.head.src], [800, 300, 'scan']);
  const other = rec(stored, read({ subs: [{ prop: 'spd', value: 5, rolls: null }] }), 90, 300);
  assert.equal(other.all.rpg.worn.ann.head.subs.length, 1);
});

test('recordWorn: an unsure read that differs from the stored piece stores nothing', () => {
  const stored = rec({}).all;
  const r = rec(stored, read({ main: { prop: 'hp', value: 800 } }), 69, 300);
  assert.deepEqual([r.status, r.all === stored], ['unsure', true]);
  assert.equal(rec({}, read(), 10).status, 'unsure', 'a first reading is a difference from nothing, so it is held too');
  assert.equal(rec(stored, read({ level: 13 }), 69, 300).status, 'unsure', 'a changed level is a difference too');
});

test('recordWorn refuses an unknown slot, character, game or a piece that fails cleanWorn', () => {
  assert.equal(rec({}, read(), 90, 1, 'ann', 'feet'), null, 'unknown slot');
  assert.equal(rec({}, read(), 90, 1, 'zed'), null, 'unknown character');
  assert.equal(rec({}, read(), 90, 1, '__proto__'), null);
  assert.equal(G.recordWorn({}, GAMES, 'nope', { char: 'ann', slot: 'head', piece: read() }, 90, 1), null);
  assert.equal(G.recordWorn({}, [{ id: 'rpg', characters: ['ann'] }], 'rpg', { char: 'ann', slot: 'head', piece: read() }, 90, 1), null, 'no schema');
  assert.equal(G.recordWorn({}, [{ ...WORN_GAME, characters: undefined }], 'rpg', { char: 'ann', slot: 'head', piece: read() }, 90, 1), null, 'no character list');
  assert.equal(rec({}, read({ main: { prop: 'nope', value: 1 } })), null);
  assert.equal(rec({}, read({ level: 16 })), null, 'over the schema maximum');
  assert.equal(rec({}, read({ subs: [{ prop: 'hp', value: 1, rolls: null }] })), null, 'the main stat again as a substat');
  assert.equal(rec({}, null, 90, 1, 'ann', 'head'), null);
  assert.equal(rec({}, read(), 90, -1), null);
  assert.equal(G.recordWorn({}, null, 'rpg', { char: 'ann', slot: 'head', piece: read() }, 90, 1), null);
});

test('recordWorn keeps other characters, slots and the other collections', () => {
  const all = { rpg: { last: null, weapons: [{ id: 'w-1-0', weapon: 5, refinement: 1, level: 1, at: 1, src: 'manual' }], worn: {} } };
  const a = rec(all, read(), 90, 10, 'ann');
  const b = rec(a.all, read({ slot: 'body' }), 90, 20, 'ann');
  const c = rec(b.all, read(), 90, 30, 'bob');
  assert.deepEqual(Object.keys(c.all.rpg.worn).sort(), ['ann', 'bob']);
  assert.deepEqual(Object.keys(c.all.rpg.worn.ann).sort(), ['body', 'head']);
  assert.equal(c.all.rpg.weapons.length, 1);
});

test('recordWorn: a first reading under UNSURE is not saved, at or above it is', () => {
  const low = rec({}, read(), 10);
  assert.deepEqual([low.status, low.all], ['unsure', {}]);
  assert.equal(rec({}, read(), 69).status, 'unsure');
  assert.equal(rec({}, read(), 70).status, 'saved');
  assert.equal(rec({}, read(), null).status, 'saved', 'no confidence known');
});
