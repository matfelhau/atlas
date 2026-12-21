const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../electron/gear.cjs');

test('companion edits and scanner writes preserve inventory, runs and worn gear across reloads', () => {
  const games = [{ id: 'test', features: ['gear', 'companions'], characters: ['ann'],
    gear: { maxLevel: 15, slots: [{ id: 'head', label: 'Head' }],
      props: [{ id: 'hp', label: 'HP', percent: false, sub: true }] } }];
  const relic = { slot: 'circlet', set: 15020, setName: 'Golden Troupe', level: 20, rarity: 5,
    main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 }, subs: [] };
  const pieces = [{ id: 'p-1', relic, char: null, at: 1 }];
  const runs = [{ at: 2, domain: null, five: 1, four: 0 }];
  const reload = gear => G.cleanGear(JSON.parse(JSON.stringify(gear)));
  const added = G.rendererChange({ test: { pieces, runs } }, games, 'test',
    { addCompanion: { companion: 42, level: 30, squad: true } });
  const saved = reload(added.gear);
  assert.deepEqual(saved.test.pieces, pieces);
  assert.deepEqual(saved.test.runs, runs);
  const piece = { slot: 'head', set: null, level: 12, rarity: null, main: { prop: 'hp', value: 700 }, subs: [] };
  const scanned = G.recordWorn(saved, games, 'test', { char: 'ann', slot: 'head', piece }, 95, 3);
  const withRun = G.recordRun(scanned.all, ['test'], 'test', { domain: 'Cinder', five: 2, four: 0 }, 900000);
  const after = reload(G.recordScan(withRun, ['test'], 'test', { char: 'ann', patch: { relic } }, 900001));
  assert.deepEqual(after.test.companions, added.reply);
  assert.equal(after.test.runs.length, 2);
  assert.equal(after.test.worn.ann.head.level, 12);
  assert.equal(after.test.last.char, 'ann');
  const removed = G.rendererChange(after, games, 'test', { removeCompanion: added.reply[0].id });
  assert.deepEqual(reload(removed.gear).test, { ...after.test, companions: [] });
});
