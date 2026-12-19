// What the scanner read for games without scans.json (electron/scanned.cjs). Made-up game and stats, no game data.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../electron/scanned.cjs');

const GAMES = [
  { id: 'alpha', characters: ['ann', 'bob'], gear: { props: [{ id: 'zed' }, { id: 'zed-percent' }] } },
  { id: 'beta', characters: new Set(['cy']) },
  { id: 'nolist' },
];
const entry = (over = {}) => ({ level: 80, levelMax: 80, stats: { zed: 100 }, weapon: { name: 'Cone', id: 5, level: 70, rank: 2 }, at: 1000, ...over });

test('cleanScanned keeps a valid entry and fills the optional parts', () => {
  assert.deepEqual(S.cleanScanned({ alpha: { ann: entry() } }, GAMES), { alpha: { ann: entry() } });
  assert.deepEqual(S.cleanScanned({ alpha: { ann: { at: 5 } } }, GAMES), { alpha: { ann: { level: null, levelMax: null, stats: {}, weapon: null, at: 5 } } });
  assert.deepEqual(S.cleanScanned({ beta: { cy: entry({ stats: {} }) } }, GAMES).beta.cy.stats, {}, 'a Set works as the roster');
  assert.deepEqual(S.read({ alpha: { ann: entry() } }, GAMES), { alpha: { ann: entry() } });
});

test('cleanScanned drops unknown games, unknown characters and games without a list', () => {
  assert.deepEqual(S.cleanScanned({ gamma: { ann: entry() }, nolist: { ann: entry() } }, GAMES), {});
  assert.deepEqual(S.cleanScanned({ alpha: { zed: entry(), ann: entry(), __proto__: entry() } }, GAMES), { alpha: { ann: entry() } });
  for (const bad of [null, undefined, [], 'x', 5]) assert.deepEqual(S.cleanScanned(bad, GAMES), {});
  assert.deepEqual(S.cleanScanned({ alpha: { ann: entry() } }, null), {});
  assert.deepEqual(S.cleanScanned({ alpha: [entry()] }, GAMES), {});
});

test('cleanScanned drops entries with a stat outside the schema, a bad level, a bad weapon or a bad time', () => {
  const bad = [
    entry({ stats: { nope: 1 } }), entry({ stats: { zed: -1 } }), entry({ stats: { zed: NaN } }), entry({ stats: { zed: '5' } }), entry({ stats: [] }),
    entry({ level: 0 }), entry({ level: 101 }), entry({ level: 1.5 }), entry({ levelMax: 0 }), entry({ levelMax: 101 }),
    entry({ weapon: { name: 'x'.repeat(61), id: null, level: null, rank: null } }), entry({ weapon: { name: '', id: null } }), entry({ weapon: 'Cone' }),
    entry({ weapon: { name: 'C', id: 0 } }), entry({ weapon: { name: 'C', id: 1.5 } }), entry({ weapon: { name: 'C', level: 101 } }), entry({ weapon: { name: 'C', rank: 10 } }), entry({ weapon: { name: 'C', rank: 0 } }),
    entry({ at: -1 }), entry({ at: 1.5 }), entry({ at: 'now' }), null, 'x',
  ];
  for (const b of bad) assert.deepEqual(S.cleanScanned({ alpha: { ann: b, bob: entry() } }, GAMES), { alpha: { bob: entry() } }, JSON.stringify(b));
  assert.deepEqual(S.cleanScanned({ alpha: { ann: entry({ level: 1, levelMax: 100, weapon: { name: 'x'.repeat(60), id: null, level: 100, rank: 9 } }) } }, GAMES).alpha.ann.level, 1, 'the edges are accepted');
  assert.deepEqual(S.cleanScanned({ beta: { cy: entry() } }, GAMES), {}, 'stats need a schema, and beta has none');
});

const attrs = (o = {}) => ({ attributes: { level: 80, levelMax: 90, stats: { zed: 120 }, ...o } });

test('applyRead saves a first read and keeps the input untouched', () => {
  const all = {};
  const r = S.applyRead(all, GAMES, 'alpha', 'ann', attrs(), 95, 2000);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.alpha.ann, { level: 80, levelMax: 90, stats: { zed: 120 }, weapon: null, at: 2000 });
  assert.deepEqual(all, {});
  assert.equal(S.applyRead(all, GAMES, 'alpha', 'ann', attrs(), null, 2000).status, 'saved', 'no confidence word is not unsure');
});

test('applyRead: equal to the stored read is unchanged, even when unsure, and nothing is rewritten', () => {
  const all = { alpha: { ann: entry({ level: 80, levelMax: 90, stats: { zed: 120 } }) } };
  const same = S.applyRead(all, GAMES, 'alpha', 'ann', attrs(), 95, 3000);
  assert.deepEqual([same.status, same.all === all], ['unchanged', true]);
  assert.equal(S.applyRead(all, GAMES, 'alpha', 'ann', attrs(), 10, 3000).status, 'unchanged');
  assert.equal(S.applyRead(all, GAMES, 'alpha', 'ann', attrs({ stats: {} }), 10, 3000).status, 'unchanged', 'a read of fewer stats that all match');
});

test('applyRead: an unsure read that differs stores nothing', () => {
  const all = { alpha: { ann: entry({ level: 80, levelMax: 90, stats: { zed: 120 } }) } };
  const r = S.applyRead(all, GAMES, 'alpha', 'ann', attrs({ level: 81 }), 69, 3000);
  assert.deepEqual([r.status, r.all === all], ['unsure', true]);
  assert.equal(S.applyRead(all, GAMES, 'alpha', 'ann', attrs({ level: 81 }), 70, 3000).status, 'saved', '70 is sure enough');
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', attrs(), 30, 3000).status, 'unsure', 'a first read can be unsure too');
});

test('applyRead: attributes then the equipped item merge into one entry, and a stat read later keeps the others', () => {
  const a = S.applyRead({}, GAMES, 'alpha', 'ann', attrs(), 90, 1000);
  const b = S.applyRead(a.all, GAMES, 'alpha', 'ann', { weapon: { name: 'Cone', id: 5, level: 70, rank: 2 } }, 90, 2000);
  assert.equal(b.status, 'saved');
  assert.deepEqual(b.all.alpha.ann, { level: 80, levelMax: 90, stats: { zed: 120 }, weapon: { name: 'Cone', id: 5, level: 70, rank: 2 }, at: 2000 });
  const c = S.applyRead(b.all, GAMES, 'alpha', 'ann', { attributes: { level: 80, levelMax: 90, stats: { 'zed-percent': 5 } } }, 90, 3000);
  assert.deepEqual(c.all.alpha.ann.stats, { zed: 120, 'zed-percent': 5 });
  assert.equal(S.applyRead(b.all, GAMES, 'alpha', 'ann', { weapon: { name: 'Cone', id: 5, level: 70, rank: 2 } }, 10, 4000).status, 'unchanged');
});

test('applyRead refuses what cannot be stored', () => {
  const ok = attrs();
  assert.equal(S.applyRead({}, GAMES, 'gamma', 'ann', ok, 90, 1), null, 'unknown game');
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'zed', ok, 90, 1), null, 'unknown character');
  assert.equal(S.applyRead({}, GAMES, 'nolist', 'ann', ok, 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', { piece: {} }, 90, 1), null, 'not an attributes or weapon read');
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', { ...ok, weapon: null }, 90, 1), null, 'one key at a time');
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', attrs({ stats: { nope: 1 } }), 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', attrs({ level: 0 }), 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', { weapon: { name: '' } }, 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', ok, 90, -1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', ok, 90, NaN), null);
  assert.equal(S.applyRead({}, null, 'alpha', 'ann', ok, 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', null, 90, 1), null);
  assert.equal(S.applyRead({}, GAMES, 'alpha', 'ann', { attributes: null }, 90, 1), null);
});

test('applyRead keeps the other games and characters', () => {
  const all = { alpha: { bob: entry() }, other: { x: 1 } };
  const r = S.applyRead(all, GAMES, 'alpha', 'ann', attrs(), 90, 5000);
  assert.deepEqual(Object.keys(r.all.alpha).sort(), ['ann', 'bob']);
  assert.equal(r.all.other, undefined, 'unknown games are cleaned away when something is saved');
});
