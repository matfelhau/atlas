// Cooldowns store (spec 126): electron/cooldowns.cjs, shared by main and renderer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../electron/cooldowns.cjs');
const genshin = require('../electron/games/genshin.cjs');

const H = 3600e3;
const NOW = Date.UTC(2026, 11, 18, 13, 20);
const games = [{ id: 'genshin', cooldowns: genshin.cooldowns }, { id: 'hsr' }];
const bad = (why) => { throw new Error(why); };
const WEEKLY = ['bosses', 'bounties'];
const ok = (list) => C.validateConfig(list, WEEKLY, bad);
const no = (list, re) => assert.throws(() => ok(list), re);

test('validateConfig accepts the Genshin list', () => {
  assert.doesNotThrow(() => ok(genshin.cooldowns));
  assert.doesNotThrow(() => ok([{ id: 'x', name: 'X', hours: [] }]), 'hours [] means the length is not confirmed');
});

test('validateConfig rejects bad lists', () => {
  no([], /non-empty/);
  no('x', /non-empty/);
  no([{ id: 'a', name: 'A', hours: [1] }, { id: 'a', name: 'B', hours: [2] }], /twice/);
  no([{ id: 'a', name: 'A', hours: [1], checklist: 'bounties' }], /not both/);
  no([{ id: 'a', name: 'A' }], /either hours or checklist/);
  no([{ id: 'a', name: 'A', checklist: 'nope' }], /not a weekly/);
  no([{ id: 'a', name: 'A', hours: [0] }], /1 to 720/);
  no([{ id: 'a', name: 'A', hours: [721] }], /1 to 720/);
  no([{ id: 'a', name: 'A', hours: [1.5] }], /1 to 720/);
  no([{ id: 'a', name: 'A', hours: [4, 4] }], /unique/);
  no([{ id: 'A b', name: 'A', hours: [1] }], /id must be/);
  no([{ id: 'a', name: '  ', hours: [1] }], /needs a name/);
  no([null], /id must be/);
  assert.throws(() => C.validateConfig([{ id: 'a', name: 'A', checklist: 'bounties' }], undefined, bad), /not a weekly/);
});

test('cleanEntry keeps good readings, including readyAt null', () => {
  assert.deepEqual(C.cleanEntry({ readyAt: NOW + 4 * H, at: NOW, src: 'manual' }, NOW), { readyAt: NOW + 4 * H, at: NOW, src: 'manual' });
  assert.deepEqual(C.cleanEntry({ readyAt: null, at: NOW, src: 'scan' }, NOW), { readyAt: null, at: NOW, src: 'scan' });
  assert.deepEqual(C.cleanEntry({ readyAt: NOW, at: NOW, src: 'manual' }, NOW), { readyAt: NOW, at: NOW, src: 'manual' }, 'ready at once is fine');
  assert.ok(C.cleanEntry({ readyAt: NOW + 720 * H, at: NOW, src: 'manual' }, NOW), 'exactly 720 h');
  assert.ok(C.cleanEntry({ readyAt: NOW + 6 * 60e3, at: NOW + 5 * 60e3, src: 'manual' }, NOW), 'five minutes of clock skew');
});

test('cleanEntry rejects future at, readyAt before at, over 720 h, bad src and junk', () => {
  assert.equal(C.cleanEntry({ readyAt: null, at: NOW + 5 * 60e3 + 1, src: 'manual' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: NOW - 1, at: NOW, src: 'manual' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: NOW + 720 * H + 1, at: NOW, src: 'manual' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: null, at: NOW, src: 'guess' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: null, at: NOW }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: undefined, at: NOW, src: 'manual' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: null, at: 0, src: 'manual' }, NOW), null);
  assert.equal(C.cleanEntry({ readyAt: null, at: NaN, src: 'manual' }, NOW), null);
  for (const x of [null, undefined, 5, 'x', [], true]) assert.equal(C.cleanEntry(x, NOW), null);
});

test('read drops unknown games, unknown ids and checklist ids', () => {
  const e = { readyAt: NOW + H, at: NOW, src: 'manual' };
  const out = C.read({ genshin: { transformer: e, nope: e, bounties: e, expeditions: { bad: 1 } }, ghost: { transformer: e }, hsr: { transformer: e } }, games, NOW);
  assert.deepEqual(out, { genshin: { transformer: e } });
  for (const x of [undefined, null, [], 'x', 5]) assert.deepEqual(C.read(x, games, NOW), {});
  assert.deepEqual(C.read({ genshin: [] }, games, NOW), {});
  assert.deepEqual(C.read({ genshin: { transformer: e } }, undefined, NOW), {});
});

test('applyCooldown starts a timer with a listed length', () => {
  const out = C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 20 }, NOW);
  assert.deepEqual(out, { genshin: { expeditions: { readyAt: NOW + 20 * H, at: NOW, src: 'manual' } } });
  const t = C.applyCooldown(out, games, 'genshin', 'transformer', { start: 166 }, NOW, 'scan');
  assert.equal(t.genshin.transformer.readyAt, NOW + 166 * H);
  assert.equal(t.genshin.transformer.src, 'scan');
  assert.ok(t.genshin.expeditions, 'the other timer stays');
});

test('applyCooldown rejects unlisted lengths, hours [] and bad actions', () => {
  assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 5 }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', { start: '4' }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 4, collected: true }, NOW), null);
  const unconfirmed = [{ id: 'g', cooldowns: [{ id: 'x', name: 'X', hours: [] }] }];
  assert.equal(C.applyCooldown({}, unconfirmed, 'g', 'x', { start: 4 }, NOW), null);
  assert.deepEqual(C.applyCooldown({}, unconfirmed, 'g', 'x', { collected: true }, NOW), { g: { x: { readyAt: null, at: NOW, src: 'manual' } } }, 'collected needs no length');
  for (const a of [undefined, {}, 'start', 4, { collected: false }, []]) assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', a, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 4 }, NOW, 'guess'), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 4 }, NaN), null);
});

test('applyCooldown collected stores readyAt null and starting again overwrites', () => {
  const a = C.applyCooldown({}, games, 'genshin', 'transformer', { collected: true }, NOW);
  assert.deepEqual(a.genshin.transformer, { readyAt: null, at: NOW, src: 'manual' });
  const b = C.applyCooldown(a, games, 'genshin', 'transformer', { start: 166 }, NOW + H);
  assert.deepEqual(b.genshin.transformer, { readyAt: NOW + H + 166 * H, at: NOW + H, src: 'manual' });
});

test('applyCooldown removes a reading, and the game key when it was the last', () => {
  const a = C.applyCooldown({}, games, 'genshin', 'expeditions', { start: 4 }, NOW);
  const b = C.applyCooldown(a, games, 'genshin', 'transformer', { start: 166 }, NOW);
  assert.deepEqual(Object.keys(C.applyCooldown(b, games, 'genshin', 'expeditions', null, NOW).genshin), ['transformer']);
  assert.deepEqual(C.applyCooldown(a, games, 'genshin', 'expeditions', null, NOW), {});
  assert.deepEqual(C.applyCooldown({}, games, 'genshin', 'expeditions', null, NOW), {}, 'removing nothing is fine');
});

test('applyCooldown gives null for unknown game, unknown id, checklist id and a game without cooldowns', () => {
  assert.equal(C.applyCooldown({}, games, 'ghost', 'expeditions', { start: 4 }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'hsr', 'expeditions', { start: 4 }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'nope', { start: 4 }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 'bounties', { collected: true }, NOW), null, 'bounties follow the checklist');
  assert.equal(C.applyCooldown({}, games, 7, 'expeditions', { start: 4 }, NOW), null);
  assert.equal(C.applyCooldown({}, games, 'genshin', 7, { start: 4 }, NOW), null);
  assert.equal(C.applyCooldown({}, undefined, 'genshin', 'expeditions', { start: 4 }, NOW), null);
});

test('applyCooldown never changes its input', () => {
  const all = { genshin: { expeditions: { readyAt: NOW + H, at: NOW, src: 'manual' } } };
  const copy = structuredClone(all);
  C.applyCooldown(all, games, 'genshin', 'transformer', { start: 166 }, NOW);
  C.applyCooldown(all, games, 'genshin', 'expeditions', null, NOW);
  C.applyCooldown(all, games, 'genshin', 'expeditions', { collected: true }, NOW);
  assert.deepEqual(all, copy);
  assert.deepEqual(C.applyCooldown(null, games, 'genshin', 'transformer', { start: 166 }, NOW).genshin.transformer.at, NOW, 'junk input is treated as empty');
});

test('the Genshin game file has the three cooldowns and the feature', () => {
  assert.deepEqual(genshin.cooldowns.map((c) => c.id), ['expeditions', 'transformer', 'bounties']);
  assert.deepEqual(genshin.cooldowns[0].hours, [4, 8, 12, 20]);
  assert.deepEqual(genshin.cooldowns[1].hours, [166]);
  assert.ok(genshin.features.includes('cooldowns'));
});
