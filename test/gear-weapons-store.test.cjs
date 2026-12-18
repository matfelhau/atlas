const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../electron/gear.cjs');
const read = { weapon: 11501, level: 40, refinement: 1 };
const w = { ...read, id: 'w-1-0', at: 1, src: 'manual' };
const apply = (all, value) => G.applyGear(all, ['genshin'], 'genshin', value, ['a']);

test('weapon validation preserves unknown values and rejects invalid fields', () => {
  assert.deepEqual(G.cleanWeapon({ ...w, level: null }), { ...w, level: null });
  for (const bad of [{ id: '' }, { id: 'x'.repeat(81) }, { weapon: -1 }, { level: 91 }, { refinement: 6 }, { src: 'other' }])
    assert.equal(G.cleanWeapon({ ...w, ...bad }), null);
});

test('manual copies survive artifact changes and reload independently', () => {
  const old = require('./fixtures/data/0.1.9-gear.json').gear;
  assert.deepEqual(G.cleanGear(old).genshin.weapons, []);
  const add = { addWeapon: { ...read, src: 'scan' } };
  const a = apply(apply(old, add), add);
  const b = G.cleanGear(JSON.parse(JSON.stringify(apply(a, { owner: 'a' }))));
  assert.equal(b.genshin.last.owner, 'a');
  const [one, two] = b.genshin.weapons;
  assert.notEqual(one.id, two.id);
  assert.equal(one.src, 'manual');
  const c = apply(b, { editWeapon: { id: one.id, level: 90, refinement: 5 } });
  assert.equal(c.genshin.weapons[0].level, 90);
  assert.deepEqual(apply(c, { removeWeapon: one.id }).genshin.weapons, [two]);
  assert.equal(apply(c, { editWeapon: { ...read, id: 'bad' } }), null);
  assert.equal(G.applyGear({}, [], 'bad', add), null);
  assert.equal(apply(c, { ...add, owner: 'a' }), null);
});

test('scan updates, upgrades, ambiguity, equipped removal and oldest eviction', () => {
  const higher = { ...read, level: 60 };
  assert.deepEqual(G.upsertWeapon([w], read, 2), [{ ...w, at: 2 }]);
  assert.deepEqual(G.upsertWeapon([w], higher, 3), [{ ...w, ...higher, at: 3, src: 'scan' }]);
  const copies = [w, { ...w, id: 'b' }];
  assert.equal(G.upsertWeapon(copies, higher, 4).length, 3);
  assert.equal(G.recordWeapon({ g: { weapons: copies } }, ['g'], 'g', { ...read, char: 'x' }, 5).g.weapons.length, 1);
  const full = Array.from({ length: 500 }, (_, i) => ({ ...w, id: String(i), at: 500 - i }));
  const next = G.upsertWeapon(full, higher, 501);
  assert.equal(next.length, 500);
  assert.ok(!next.some(x => x.at === 1));
});

test('renderer IPC accepts only one manual operation on a gear-enabled game and returns persisted IDs', () => {
  const games = [{ id: 'g', features: ['gear'] }, { id: 'other', features: [] }];
  const change = { addWeapon: read };
  const send = (value, game = 'g', gear = {}) => G.rendererChange(gear, games, game, value, []);
  const last = require('./fixtures/data/0.1.9-gear.json').gear.genshin.last;
  for (const bad of [null, [], {}, { last }, { scan: read }, { ...change, owner: 'a' }, { addWeapon: null }, { removeWeapon: 4 }])
    assert.equal(send(bad), null);
  assert.equal(send(change, 'other'), null);
  assert.equal(send(change, 'unknown'), null);
  const { gear, reply } = send(change);
  assert.deepEqual(reply, gear.g.weapons);
  assert.match(reply[0].id, /^w-/);
  const id = reply[0].id;
  const edited = send({ editWeapon: { id, level: 90, refinement: 3 } }, 'g', gear);
  assert.equal(edited.reply[0].level, 90);
  assert.deepEqual(send({ removeWeapon: id }, 'g', edited.gear).reply, []);
  assert.equal(G.rendererChange({ g: { last } }, games, 'g', { owner: 'a' }, ['a']).gear.g.last.owner, 'a');
});
