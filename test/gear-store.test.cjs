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
  assert.deepEqual(G.cleanGear({ genshin: { last: { relic: {} } }, hsr: 3 }), { genshin: { last: null, weapons: [], pieces: [], runs: [], worn: {}, companions: [], tracked: [] } });
  assert.deepEqual(G.cleanGear({ genshin: { last: last() } }).genshin.last, last());
});

const schema = {
  source: 'manual', maxLevel: 15, slots: [{ id: 'alpha' }, { id: 'beta' }],
  props: ['main', 'a', 'b', 'c', 'd', 'e', 'fixed'].map(id => ({ id, sub: id !== 'fixed' })),
};
const games = [{ id: 'test', features: ['rolls'], gear: schema }];
const wornPiece = {
  set: 'One', level: 15, rarity: 5, main: { prop: 'main', value: null },
  subs: [{ prop: 'a', value: 1.5, rolls: 6 }, { prop: 'b', value: null, rolls: 3 }],
  at: 1, src: 'scan',
};
const change = (item, char = 'owned', slot = 'alpha') => ({ worn: { char, slot, piece: item } });
const apply = (all, value, owned = ['owned'], gear = schema) => G.applyGear(all, ['test'], 'test', value, owned, gear);

test('cleanWorn checks schema, stats, levels and roll limits without inventing unknown counts', () => {
  assert.deepEqual(G.cleanWorn(wornPiece, schema), wornPiece);
  const unknown = { ...wornPiece, set: null, level: 0, rarity: null, subs: [{ prop: 'a', value: null, rolls: null }] };
  assert.deepEqual(G.cleanWorn(unknown, schema), unknown);
  for (const bad of [
    { slot: 'other' }, { main: null }, { main: { prop: 'other' } }, { level: 16 }, { level: -1 },
    { set: 'x'.repeat(61) }, { at: -1 }, { src: 'other' }, { subs: [{ prop: 'a', value: Infinity }] },
    { subs: [{ prop: 'a', value: -1 }] }, { main: { prop: 'main', value: -1 } },
    ...['other', 'fixed', 'main'].map(prop => ({ subs: [{ prop }] })),
    { subs: [{ prop: 'a' }, { prop: 'a' }] }, { subs: [...'abcde'].map(prop => ({ prop })) },
    ...[0, 7, 1.5].map(rolls => ({ subs: [{ prop: 'a', rolls }] })),
    { subs: [{ prop: 'a', rolls: 5 }, { prop: 'b', rolls: 5 }] },
  ]) assert.equal(G.cleanWorn({ ...wornPiece, ...bad }, schema), null, JSON.stringify(bad));
});

test('worn survives reload, artifact and weapon changes and removes one slot at a time', () => {
  const old = require('./fixtures/data/0.1.9-gear.json').gear;
  assert.deepEqual(G.cleanGear(old).genshin.worn, {});
  const saved = apply(old, change(wornPiece));
  const first = saved.test.worn.owned.alpha;
  assert.equal(first.src, 'manual');
  assert.ok(first.at > wornPiece.at);
  const both = apply(saved, change(wornPiece, 'owned', 'beta'));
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
  const action = change(wornPiece);
  const saved = G.rendererChange({}, games, 'test', action, ['owned']);
  assert.deepEqual(saved.reply, saved.gear.test.worn);
  assert.ok(saved.reply.owned.alpha);
  for (const owned of [undefined, [], ['other'], 'owned']) {
    for (const item of [wornPiece, null]) assert.equal(G.rendererChange(saved.gear, games, 'test', change(item), owned), null);
  }
  for (const bad of [change(wornPiece, 'demo'), change(wornPiece, 'owned', 'other'), change({}), change(undefined),
    { ...action, owner: 'owned' }, { worn: null }]) assert.equal(apply(saved.gear, bad), null);
  assert.equal(apply({}, action, ['owned'], { ...schema, source: 'builds' }), null);
  assert.equal(G.rendererAction(games, 'test', { owner: 'owned' }), null);
  assert.equal(G.rendererAction([{ ...games[0], features: ['gear'] }], 'test', action), null);
  assert.equal(G.rendererAction([{ ...games[0], gear: { ...schema, source: 'builds' } }], 'test', action), null);
});

test('recordScan keeps the owner mark for the same wornPiece and clears it for a new one', () => {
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
  const worn = apply(raw, change(wornPiece));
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

// --- Artifact inventory and domain runs (idea 96 and 123, docs/specs/96.md) ---
const rel = (o = {}) => ({ ...relic(), ...o });
const sub = (prop, value) => ({ prop: 'FIGHT_PROP_' + prop, value });
const piece = (o = {}) => ({ id: 'p-1', relic: relic(), char: null, at: 5, ...o });
const scan = (r, char = null) => ({ char, patch: { relic: r } });

test('cleanPiece keeps a valid piece and drops bad ones', () => {
  assert.deepEqual(G.cleanPiece(piece()), piece());
  assert.deepEqual(G.cleanPiece(piece({ char: 'yelan' })).char, 'yelan');
  assert.equal(G.cleanPiece(piece({ char: 7 })).char, null);
  for (const bad of [null, [], piece({ id: '' }), piece({ id: 'x'.repeat(81) }), piece({ at: -1 }), piece({ at: 'now' }), piece({ relic: { ...relic(), slot: 'boots' } }), piece({ relic: null })]) assert.equal(G.cleanPiece(bad), null);
});

test('cleanRun validates domain, tiles and time', () => {
  assert.deepEqual(G.cleanRun({ at: 5, domain: ' Ridge Watch ', five: 2, four: 1 }), { at: 5, domain: 'Ridge Watch', five: 2, four: 1 });
  assert.equal(G.cleanRun({ at: 5, domain: null, five: 0, four: 0 }).domain, null);
  assert.equal(G.cleanRun({ at: 5, five: 0, four: 0 }).domain, null);
  assert.equal(G.cleanRun({ at: 5, domain: 'x'.repeat(60), five: 20, four: 20 }).five, 20);
  for (const bad of [null, [], { at: 5, domain: '', five: 1, four: 0 }, { at: 5, domain: '  ', five: 1, four: 0 }, { at: 5, domain: 'x'.repeat(61), five: 1, four: 0 }, { at: 5, domain: 3, five: 1, four: 0 },
    { at: 5, five: 21, four: 0 }, { at: 5, five: 1, four: -1 }, { at: 5, five: 1.5, four: 0 }, { at: 5, five: '1', four: 0 }, { at: -1, five: 1, four: 0 }, { at: 'x', five: 1, four: 0 }]) assert.equal(G.cleanRun(bad), null);
});

test('cleanGear keeps valid pieces and runs, drops invalid ones and duplicate ids, sorts runs oldest first', () => {
  const g = G.cleanGear({ genshin: { last: null, pieces: [piece(), piece({ at: 9 }), { id: 'bad' }, piece({ id: 'p-2' })], runs: [{ at: 9, domain: null, five: 1, four: 0 }, { at: 3, domain: 'A domain', five: 0, four: 2 }, { at: 1, five: 99, four: 0 }] } }).genshin;
  assert.deepEqual(g.pieces.map((p) => [p.id, p.at]), [['p-1', 9], ['p-2', 5]]);
  assert.deepEqual(g.runs.map((r) => r.at), [3, 9]);
});

test('the old shape without pieces or runs loads as empty lists', () => {
  const g = G.cleanGear({ genshin: { last: last(), weapons: [] }, hsr: { last: null } });
  assert.deepEqual([g.genshin.pieces, g.genshin.runs, g.hsr.pieces, g.hsr.runs], [[], [], [], []]);
  assert.deepEqual(G.cleanGear({ genshin: { pieces: 'x', runs: {} } }).genshin.runs, []);
});

test('pieceId is stable per signature and differs between pieces and levels', () => {
  assert.equal(G.pieceId(relic()), G.pieceId(relic()));
  assert.notEqual(G.pieceId(relic()), G.pieceId(rel({ level: 16 })));
  assert.match(G.pieceId(relic()), /^p-[0-9a-f]{16}$/);
});

test('upsertPiece: the same piece twice gives one row with a new time and wearer', () => {
  const one = G.upsertPiece([], relic(), 'yelan', 5);
  assert.equal(one.length, 1);
  assert.deepEqual([one[0].char, one[0].at, one[0].id], ['yelan', 5, G.pieceId(relic())]);
  const two = G.upsertPiece(one, relic(), null, 9);
  assert.equal(two.length, 1);
  assert.deepEqual([two[0].char, two[0].at], [null, 9]);
});

test('upsertPiece: a levelled piece replaces the old one', () => {
  const old = rel({ level: 12, main: { prop: 'FIGHT_PROP_CRITICAL', value: 25.7 }, subs: [sub('ATTACK', 37), sub('HP', 100)] });
  const up = rel({ level: 16, main: { prop: 'FIGHT_PROP_CRITICAL', value: 28.8 }, subs: [sub('ATTACK', 45), sub('HP', 100), sub('CRITICAL_HURT', 7)] });
  const list = G.upsertPiece(G.upsertPiece([], old, null, 1), up, 'yelan', 2);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].relic.level, list[0].char, list[0].at, list[0].id], [16, 'yelan', 2, G.pieceId(up)]);
});

test('upsertPiece: not a level-up when the set, slot, main stat or rarity differs, the level is not higher, or a substat fell', () => {
  const old = rel({ level: 12, subs: [sub('ATTACK', 37)] });
  const base = G.upsertPiece([], old, null, 1);
  const cases = [rel({ level: 16, set: 15021, subs: [sub('ATTACK', 40)] }), rel({ level: 16, slot: 'sands', subs: [sub('ATTACK', 40)] }),
    rel({ level: 16, main: { prop: 'FIGHT_PROP_HP', value: 1 }, subs: [sub('ATTACK', 40)] }), rel({ level: 16, rarity: 4, subs: [sub('ATTACK', 40)] }),
    rel({ level: 12, subs: [sub('ATTACK', 40)] }), rel({ level: 8, subs: [sub('ATTACK', 40)] }), rel({ level: 16, subs: [sub('ATTACK', 30)] }), rel({ level: 16, subs: [sub('HP', 40)] }), rel({ level: null, subs: [sub('ATTACK', 40)] })];
  for (const c of cases) assert.equal(G.upsertPiece(base, c, null, 2).length, 2, JSON.stringify(c));
});

test('upsertPiece: two possible old copies are not guessed, a different piece adds, a bad relic gives null', () => {
  const a = rel({ level: 4, subs: [sub('ATTACK', 10), sub('HP', 5)] });
  const b = rel({ level: 4, subs: [sub('ATTACK', 10), sub('HP', 6)] });
  const list = G.upsertPiece(G.upsertPiece([], a, null, 1), b, null, 2);
  assert.equal(list.length, 2);
  assert.equal(G.upsertPiece(list, rel({ level: 8, subs: [sub('ATTACK', 12), sub('HP', 7)] }), null, 3).length, 3);
  assert.equal(G.upsertPiece(list, { slot: 'boots' }, null, 3), null);
  assert.equal(G.upsertPiece(list, relic(), null, -1), null);
});

test('the cap drops the oldest unused pieces first, then the oldest worn ones', () => {
  const mk = (n, char, at) => ({ id: 'p-' + n, relic: rel({ level: n % 21 }), char, at });
  const list = [mk(1, 'yelan', 1), mk(2, null, 5), mk(3, null, 3), ...Array.from({ length: G.MAX_PIECES - 3 }, (_, i) => ({ id: 'q-' + i, relic: relic(), char: 'furina', at: 100 + i }))];
  assert.equal(list.length, G.MAX_PIECES);
  const cleaned = G.cleanGear({ genshin: { pieces: [...list, mk(9, null, 50)] } }).genshin.pieces;
  assert.equal(cleaned.length, G.MAX_PIECES);
  assert.ok(!cleaned.some((p) => p.id === 'p-3'), 'oldest unused is gone');
  assert.ok(cleaned.some((p) => p.id === 'p-1'), 'worn piece stays');
  const worn = G.cleanGear({ genshin: { pieces: Array.from({ length: G.MAX_PIECES + 2 }, (_, i) => ({ id: 'w-' + i, relic: relic(), char: 'furina', at: i })) } }).genshin.pieces;
  assert.deepEqual([worn.length, worn[0].id], [G.MAX_PIECES, 'w-2']);
  const added = G.upsertPiece(list, rel({ level: 3, main: { prop: 'FIGHT_PROP_HP', value: 7 } }), null, 200);
  assert.equal(added.length, G.MAX_PIECES);
  assert.ok(!added.some((p) => p.id === 'p-3'));
});

test('recordScan fills last and pieces, and a second read of the same piece keeps one row', () => {
  const first = G.recordScan({}, IDS, 'genshin', scan(relic(), 'yelan'), 5);
  assert.deepEqual([first.genshin.last.char, first.genshin.pieces.length, first.genshin.pieces[0].char], ['yelan', 1, 'yelan']);
  const again = G.recordScan(first, IDS, 'genshin', { ...scan(relic()), screen: 'inventory' }, 9);
  assert.equal(again.genshin.pieces.length, 1);
  assert.deepEqual([again.genshin.pieces[0].at, again.genshin.pieces[0].char, again.genshin.last.at], [9, null, 9]);
  const other = G.recordScan(again, IDS, 'genshin', scan(rel({ slot: 'sands' })), 10);
  assert.equal(other.genshin.pieces.length, 2);
  assert.equal(G.recordScan({}, IDS, 'genshin', scan({ slot: 'boots' }), 5), null);
  assert.equal(G.recordScan({}, IDS, 'hsr', scan(relic()), 5), null);
});

test('recordRun adds a valid run and keeps other fields', () => {
  const all = { genshin: { last: last(), pieces: [piece()] } };
  const next = G.recordRun(all, IDS, 'genshin', { domain: 'Ridge Watch', five: 2, four: 1 }, 1000);
  assert.deepEqual(next.genshin.runs, [{ at: 1000, domain: 'Ridge Watch', five: 2, four: 1 }]);
  assert.deepEqual([next.genshin.last, next.genshin.pieces.length], [last(), 1]);
  assert.equal(all.genshin.runs, undefined);
  assert.equal(G.recordRun({}, IDS, 'genshin', { domain: null, five: 1, four: 0 }, 1).genshin.runs[0].domain, null);
});

test('recordRun ignores a read with no tiles, a bad run and an unknown game', () => {
  assert.equal(G.recordRun({}, IDS, 'genshin', { domain: 'A domain', five: 0, four: 0 }, 1), null);
  assert.equal(G.recordRun({}, IDS, 'genshin', { five: 21, four: 0 }, 1), null);
  assert.equal(G.recordRun({}, IDS, 'genshin', null, 1), null);
  assert.equal(G.recordRun({}, IDS, 'hsr', { five: 1, four: 0 }, 1), null);
  assert.equal(G.recordRun({}, IDS, 'genshin', { five: 1, four: 0 }, 'now'), null);
});

test('recordRun ignores an identical read within 15 seconds and keeps one after that or with other counts', () => {
  const t = 1_000_000;
  const one = G.recordRun({}, IDS, 'genshin', { five: 2, four: 1 }, t);
  assert.equal(G.recordRun(one, IDS, 'genshin', { five: 2, four: 1 }, t + 14_999), null);
  assert.equal(G.recordRun(one, IDS, 'genshin', { five: 2, four: 1 }, t + 15_000).genshin.runs.length, 2);
  assert.equal(G.recordRun(one, IDS, 'genshin', { five: 1, four: 1 }, t + 1000).genshin.runs.length, 2);
  assert.equal(G.recordRun(one, IDS, 'genshin', { five: 2, four: 2 }, t + 1000).genshin.runs.length, 2);
});

test('the run cap keeps the newest 1,000', () => {
  const runs = Array.from({ length: G.MAX_RUNS }, (_, i) => ({ at: i + 1, domain: null, five: 1, four: 0 }));
  const next = G.recordRun({ genshin: { runs } }, IDS, 'genshin', { five: 2, four: 0 }, 10_000_000);
  assert.equal(next.genshin.runs.length, G.MAX_RUNS);
  assert.deepEqual([next.genshin.runs[0].at, next.genshin.runs.at(-1).five], [2, 2]);
  assert.equal(G.cleanGear({ genshin: { runs: [...runs, { at: 99, five: 1, four: 0 }] } }).genshin.runs.length, G.MAX_RUNS);
});

test('removePiece deletes one piece, removeRun deletes the run with that time, both give null when nothing matches', () => {
  const all = { genshin: { last: last(), pieces: [piece(), piece({ id: 'p-2' })], runs: [{ at: 1, domain: null, five: 1, four: 0 }, { at: 2, domain: null, five: 0, four: 1 }] } };
  assert.deepEqual(G.applyGear(all, IDS, 'genshin', { removePiece: 'p-1' }).genshin.pieces.map((p) => p.id), ['p-2']);
  assert.equal(G.applyGear(all, IDS, 'genshin', { removePiece: 'nope' }), null);
  assert.deepEqual(G.applyGear(all, IDS, 'genshin', { removeRun: 2 }).genshin.runs.map((r) => r.at), [1]);
  assert.equal(G.applyGear(all, IDS, 'genshin', { removeRun: 3 }), null);
  assert.equal(G.applyGear(all, IDS, 'genshin', { removeRun: 2 }).genshin.pieces.length, 2);
  assert.equal(all.genshin.runs.length, 2);
});

test('set-gear takes one key: two keys in one value are rejected', () => {
  const all = { genshin: { last: last(), pieces: [piece()], runs: [{ at: 1, domain: null, five: 1, four: 0 }] } };
  assert.equal(G.applyGear(all, IDS, 'genshin', { removePiece: 'p-1', removeRun: 1 }), null);
  const games = [{ id: 'genshin', features: ['gear'] }];
  assert.equal(G.rendererChange(all, games, 'genshin', { removePiece: 'p-1', removeRun: 1 }, []), null);
  assert.ok(G.rendererChange(all, games, 'genshin', { removePiece: 'p-1' }, []).gear.genshin.pieces.length === 0);
  assert.ok(G.rendererChange(all, games, 'genshin', { removeRun: 1 }, []).gear.genshin.runs.length === 0);
  for (const bad of [{ removePiece: 5 }, { removePiece: '' }, { removeRun: '1' }, { removeRun: -1 }, { removeRun: null }]) assert.equal(G.rendererChange(all, games, 'genshin', bad, []), null);
  // The renderer cannot write pieces, runs or last directly.
  for (const key of ['pieces', 'runs', 'last', 'addPiece', 'addRun']) assert.equal(G.rendererChange(all, games, 'genshin', { [key]: [] }, []), null);
});

// Integration with #371 (worn gear): every write keeps the sibling collections it does not touch.
const WORN = { yelan: { flower: { set: 'Golden Troupe', level: 20, rarity: 5, main: { prop: 'FIGHT_PROP_HP', value: 4780 }, subs: [], at: 3, src: 'manual' } } };
const stored = () => ({ genshin: { last: last(), weapons: [], pieces: [], runs: [], worn: structuredClone(WORN), companions: [], tracked: [] },
  hsr: { last: null, weapons: [], pieces: [{ id: 'p-x', relic: relic(), char: null, at: 1 }], runs: [{ at: 2, domain: null, five: 1, four: 0 }], worn: structuredClone(WORN), companions: [], tracked: [] } });

test('every gear write keeps worn and the other collections it does not touch', () => {
  const all = stored();
  const ids = ['genshin', 'hsr'];
  const keep = (next, id) => assert.deepEqual(next[id].worn, WORN, 'worn kept after ' + id);
  const scan = G.recordScan(all, ids, 'genshin', { char: 'yelan', patch: { relic: relic() } }, 50);
  keep(scan, 'genshin');
  assert.equal(scan.genshin.pieces.length, 1);
  assert.deepEqual(scan.hsr, all.hsr, 'the other game is untouched');
  keep(G.recordRun(all, ids, 'genshin', { domain: 'Cinder', five: 1, four: 2 }, 60), 'genshin');
  keep(G.applyGear(all, ids, 'genshin', { addWeapon: { weapon: 11501, level: 90, refinement: 1 } }), 'genshin');
  keep(G.applyGear(all, ids, 'genshin', { owner: 'yelan' }, ['yelan']), 'genshin');
  keep(G.recordWeapon(all, ids, 'genshin', { weapon: 11501, level: 90, refinement: 1 }, 5), 'genshin');
  const hsr = G.applyGear(all, ids, 'hsr', { removePiece: 'p-x' });
  keep(hsr, 'hsr');
  assert.equal(hsr.hsr.runs.length, 1);
  const run = G.applyGear(all, ids, 'hsr', { removeRun: 2 });
  keep(run, 'hsr');
  assert.equal(run.hsr.pieces.length, 1);
  // The renderer projection stays validated: unknown keys are not handed out.
  assert.deepEqual(Object.keys(G.cleanGear(all).genshin).sort(), ['companions', 'last', 'pieces', 'runs', 'tracked', 'weapons', 'worn']);
});

test('a write that edits only worn (as #371 does through gearForWrite) keeps pieces, runs and weapons', () => {
  const all = stored();
  all.hsr.weapons = [{ id: 'w-1', weapon: 20001, refinement: 1, level: 80, at: 1, src: 'manual' }];
  const base = G.gearForWrite(all);
  base.hsr.worn = {};
  assert.equal(base.hsr.pieces.length, 1);
  assert.equal(base.hsr.runs.length, 1);
  assert.equal(base.hsr.weapons.length, 1);
  assert.equal(base.genshin.worn.yelan.flower.at, 3);
  assert.deepEqual(all.hsr.worn, WORN, 'the stored data is not mutated');
  // A bad value in a known collection is still cleaned; a game with no entry gets the full default shape.
  assert.deepEqual(G.gearForWrite({ genshin: { weapons: 'x', pieces: [1] } }).genshin.pieces, []);
  assert.deepEqual(G.gearForWrite(null), {});
});

test('gear writes keep other collections on disk without exposing unvalidated fields', () => {
  // pieces and runs are validated collections now (idea 96); only keys this build does not know are carried over unvalidated.
  const sibling = { futureList: [{ id: 'kept' }], extras: [{ at: 1 }] };
  const data = { genshin: structuredClone(sibling), test: structuredClone(sibling) };
  const saved = apply(data, change(wornPiece));
  for (const key of ['genshin', 'test']) {
    assert.deepEqual(saved[key].futureList, sibling.futureList);
    assert.deepEqual(saved[key].extras, sibling.extras);
    assert.equal(G.cleanGear(saved)[key].futureList, undefined);
  }
  const updated = G.applyGear(saved, ['genshin'], 'genshin', { last: last() });
  assert.deepEqual(updated.test.worn, saved.test.worn);
  assert.deepEqual(updated.genshin.extras, sibling.extras);
  assert.deepEqual(data.test, sibling);
});

test('unlisted Equipped name keeps a known owner and never turns the piece into confirmed unused', () => {
  const known = G.recordScan({}, IDS, 'genshin', { char: 'yelan', patch: { relic: relic() } }, 1);
  const after = G.recordScan(known, IDS, 'genshin', { char: null, unknownOwner: true, patch: { relic: relic() } }, 2);
  assert.equal(after.genshin.pieces.length, 1);
  assert.equal(after.genshin.pieces[0].char, 'yelan');
  assert.equal(after.genshin.pieces[0].at, 2);
  assert.equal(after.genshin.last.char, 'yelan');
});

test('unlisted Equipped name with no prior owner is stored as unknown owner', () => {
  const r = G.recordScan({}, IDS, 'genshin', { char: null, unknownOwner: true, patch: { relic: relic() } }, 1);
  assert.equal(r.genshin.pieces[0].char, null);
  assert.equal(r.genshin.pieces[0].unknown, true);
  assert.equal(r.genshin.last.unknown, true);
  assert.equal(G.cleanGear(r).genshin.pieces[0].unknown, true, 'survives a reload');
});

test('no Equipped line is confirmed unused and clears an earlier unknown or owner', () => {
  const unknown = G.recordScan({}, IDS, 'genshin', { char: null, unknownOwner: true, patch: { relic: relic() } }, 1);
  const plain = G.recordScan(unknown, IDS, 'genshin', { char: null, unknownOwner: false, patch: { relic: relic() } }, 2);
  assert.equal(plain.genshin.pieces[0].char, null);
  assert.equal(plain.genshin.pieces[0].unknown, undefined);
  assert.equal(plain.genshin.last.unknown, undefined);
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
