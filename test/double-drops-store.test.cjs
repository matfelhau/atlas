const test = require('node:test');
const assert = require('node:assert/strict');
const { validateConfig, cleanDoubleDrops, applyUsed, snapshot } = require('../electron/doubledrops.cjs');
const demo = require('../electron/demo.cjs');
const { checkData } = require('../electron/data-check.cjs');

const now = Date.UTC(2026, 11, 18, 8);
const event = { id: 'books', name: 'Bonus', source: 'domain', start: '2026-12-16', end: '2026-12-19', at: '04:00 UTC+1', dailyCap: 3 };
const game = { id: 'genshin', checklist: { reset: { hour: 4, utcOffset: 1 } }, doubleDrops: [event] };

test('notice fields, calendar days, time zone, source ids, cap and ids are checked', () => {
  validateConfig([event, { ...event, id: 'xp', source: 'leyline', dailyCap: null }]);
  for (const bad of [{ id: 'x y' }, { name: ' ' }, { source: 'boss' }, { start: '2026-02-30' }, { end: event.start },
    { at: '24:01 UTC+1' }, { at: '04:60 UTC+1' }, { at: '12:00 UTC+15' }, { dailyCap: 11 }, { dailyCap: 0 },
    { dailyCap: 2.5 }, { sourceIds: [] }, { sourceIds: ['a', 'a'] }, { sourceIds: [''] }]) {
    assert.throws(() => validateConfig([{ ...event, ...bad }]));
  }
  assert.throws(() => validateConfig([event, event]));
  assert.throws(() => validateConfig({}));
});

test('cleaning rejects malformed entries and keeps at most 20 per game', () => {
  const row = { day: '2026-12-18', used: 0 };
  assert.deepEqual(cleanDoubleDrops({ bad: null, g: { a: row, b: { ...row, used: -1 }, c: { ...row, used: 1.5 }, d: { day: 'no', used: 0 } } }), { g: { a: row } });
  assert.deepEqual(cleanDoubleDrops(null), {});
  const list = Object.fromEntries(Array.from({ length: 22 }, (_, i) => ['e' + i, row]));
  assert.equal(Object.keys(cleanDoubleDrops({ g: list }).g).length, 20);
});

test('used applies only to a known active capped notice and null restores Unknown', () => {
  const write = (used, id = 'books', time = now) => applyUsed({}, [game], game.id, id, used, time);
  for (const used of [-1, 4, 1.5, undefined, '1']) assert.equal(write(used), null);
  assert.equal(write(1, 'unknown'), null);
  assert.equal(write(0, 'books', Date.UTC(2026, 11, 19, 3)), null);
  assert.equal(applyUsed({}, [game], 'absent', event.id, 0, now), null);
  assert.deepEqual(write(0), { genshin: { books: { day: '2026-12-18', used: 0 } } });
  assert.deepEqual(applyUsed(write(3), [game], game.id, event.id, null, now), {});
});

test('a numeric event id survives a full store and a reload without evicting newer days', () => {
  const id = '20261221';
  const rows = Object.fromEntries(Array.from({ length: 20 }, (_, i) =>
    ['e' + i, { day: i === 9 ? '2026-12-16' : '2026-12-17', used: 1 }]));
  const current = { ...game, doubleDrops: [{ ...event, id }] };
  const saved = applyUsed({ genshin: rows }, [current], game.id, id, 0, now);
  const loaded = cleanDoubleDrops(JSON.parse(JSON.stringify(saved))).genshin;
  assert.deepEqual(loaded[id], { day: '2026-12-18', used: 0 });
  assert.equal(Object.keys(loaded).length, 20);
  assert.equal(loaded.e9, undefined);
  assert.equal(Object.keys(rows).length, 20);
});

test('the weekly checker reports expired notices as information', () => {
  const results = t => checkData({ games: [game], now: t }).filter(r => r.what === 'doubleDrops');
  assert.equal(results(now).length, 0);
  assert.equal(results(Date.UTC(2026, 11, 19, 3))[0].level, 'info');
});

test('demo only with the sample plan, never with an active real notice or a personal plan', () => {
  const sample = demo.doubleDrops(now);
  const view = (enabled, g, plan) => snapshot([g], {}, enabled, plan, sample, {}, now);
  const empty = { ...game, doubleDrops: [] };
  const plan = { genshin: demo.PLAN };
  assert.equal(view(true, empty, plan).doubleDropsDemo.genshin.id, 'demo-double');
  assert.deepEqual(view(true, game, plan).doubleDropsDemo, {});
  assert.deepEqual(view(false, empty, plan).doubleDropsDemo, {});
  assert.deepEqual(view(true, empty, { genshin: [{ id: 'mine' }] }).doubleDropsDemo, {});
});

test('sample edits never reach disk and a stale sample cannot overwrite a real notice', () => {
  const drops = require('../electron/doubledrops.cjs').createState();
  const real = { genshin: { books: { day: '2026-12-18', used: 1 } } };
  const store = { data: { doubleDrops: real }, saves: 0, save() { this.saves++; } };
  const context = { games: [{ ...game, doubleDrops: [] }], demoOn: true, plan: { genshin: demo.PLAN }, sample: demo.doubleDrops(now), now };
  assert.equal(drops.write(store, context, game.id, 'demo-double', 0), true);
  assert.equal(drops.read(store.data, context).doubleDrops.genshin['demo-double'].used, 0);
  assert.equal(drops.write(store, { ...context, games: [game] }, game.id, 'demo-double', 0), false);
  assert.equal(drops.write(store, { ...context, demoOn: false }, game.id, 'demo-double', 0), false);
  assert.equal(store.saves, 0);
  assert.equal(store.data.doubleDrops, real);
  assert.equal(drops.write(store, { ...context, games: [game] }, game.id, 'books', 2), true);
  assert.equal(store.saves, 1);
  assert.deepEqual(store.data.doubleDrops.genshin, { books: { day: '2026-12-18', used: 2 } });
});

test('a malformed pre-migration plan cannot crash the state sent to the renderer', () => {
  const empty = { ...game, doubleDrops: [] };
  for (const plan of [{ genshin: 'x' }, { genshin: [null] }, { genshin: [{ id: 1 }] }]) {
    assert.deepEqual(snapshot([empty], {}, true, plan, demo.doubleDrops(now), {}, now).doubleDropsDemo, {});
  }
});
