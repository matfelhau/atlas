// Collections (idea 70): overlapping Add one clicks with delayed IPC replies, checked against the store on disk. Codex on #308.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createDexSync } from '../src/dexSync.js';
import { rows } from '../src/dex.js';

const Dex = createRequire(import.meta.url)('../electron/dex.cjs');
const cats = [{ id: 'creatures', label: 'Creatures' }, { id: 'plants', label: 'Plants' }];
const game = { id: 'pp', collections: { categories: cats } };

// A fake main process: set-dex handled in arrival order like ipcMain, replies released later in any order.
function rig(start) {
  const disk = { dex: start };
  const held = [];
  const call = (gameId, value) => {
    const next = (value.by !== undefined ? Dex.stepCount : Dex.setCount)(disk.dex, game, value, 5);
    const reply = next ? (disk.dex = next, { dex: JSON.parse(JSON.stringify(disk.dex)) }) : false;
    return new Promise((resolve) => held.push(() => resolve(reply)));
  };
  let shown = start;
  const save = createDexSync(call, (dex) => { shown = dex; });
  return { disk, held, save, shown: () => shown };
}
const start = () => Dex.setCount(Dex.setCount({}, game, { cat: 'creatures', have: 96, total: 160 }, 1), game, { cat: 'plants', have: 44, total: 45 }, 1);
const have = (all, id = 'creatures') => rows(all.pp, cats).find((r) => r.id === id).have;
const tick = () => new Promise((r) => setImmediate(r));

test('three overlapping Add one clicks end at 99 on screen and on disk', async () => {
  const t = rig(start());
  const done = [t.save('pp', { cat: 'creatures', by: 1 }), t.save('pp', { cat: 'creatures', by: 1 }), t.save('pp', { cat: 'creatures', by: 1 })];
  t.held[0](); t.held[1](); t.held[2]();
  assert.deepEqual(await Promise.all(done), [true, true, true]);
  assert.equal(have(t.disk.dex), 99);
  assert.deepEqual(t.shown(), t.disk.dex, 'the page shows what is on disk');
});

test('replies that arrive out of order never overwrite a newer one', async () => {
  const t = rig(start());
  const done = [t.save('pp', { cat: 'creatures', by: 1 }), t.save('pp', { cat: 'creatures', by: 1 })];
  t.held[1](); await tick(); // the second reply (98) first
  t.held[0](); // the first, stale reply (97) last
  await Promise.all(done);
  assert.equal(have({ pp: t.shown().pp }), 98);
  assert.deepEqual(t.shown(), t.disk.dex);
  // the next click does not lose an increment
  const more = t.save('pp', { cat: 'creatures', by: 1 }); t.held[2](); await more;
  assert.equal(have(t.shown()), 99);
  assert.equal(have(t.disk.dex), 99);
});

test('a typed save and an Add one that overlap both land', async () => {
  const t = rig(start());
  const a = t.save('pp', { cat: 'plants', have: 10, total: 45 });
  const b = t.save('pp', { cat: 'creatures', by: 1 });
  t.held[1](); t.held[0]();
  await Promise.all([a, b]);
  assert.equal(have(t.shown()), 97);
  assert.equal(have(t.shown(), 'plants'), 10);
  assert.deepEqual(t.shown(), t.disk.dex);
});

test('a refused step resolves false and leaves the page alone', async () => {
  const t = rig(start());
  const before = t.shown();
  const p = t.save('pp', { cat: 'plants', by: 1 }); t.held[0](); await p; // 45 of 45 now
  const q = t.save('pp', { cat: 'plants', by: 1 }); t.held[1]();
  assert.equal(await q, false);
  assert.equal(have(t.disk.dex, 'plants'), 45);
  assert.notEqual(t.shown(), before);
  assert.equal(have(t.shown(), 'plants'), 45);
});

test('stepCount works from the stored count and refuses bad steps', () => {
  const all = start();
  assert.equal(have(Dex.stepCount(all, game, { cat: 'creatures', by: 1 }, 2)), 97);
  assert.equal(have(Dex.stepCount(all, game, { cat: 'creatures', by: -1 }, 2)), 95);
  assert.deepEqual(Dex.stepCount(all, game, { cat: 'creatures', by: 1 }, 2).pp.log, [{ at: 2, cat: 'creatures', from: 96, to: 97 }]);
  for (const bad of [{ cat: 'creatures', by: 2 }, { cat: 'creatures', by: 0 }, { cat: 'nope', by: 1 }, { cat: 'creatures' }, null, 'x']) assert.equal(Dex.stepCount(all, game, bad, 2), null);
  assert.equal(Dex.stepCount({}, game, { cat: 'creatures', by: 1 }, 2), null, 'no stored count, no step');
  assert.equal(Dex.stepCount(Dex.setCount({}, game, { cat: 'plants', have: 45, total: 45 }, 1), game, { cat: 'plants', by: 1 }, 2), null, 'not past the total');
  assert.equal(Dex.stepCount(Dex.setCount({}, game, { cat: 'plants', have: 0, total: null }, 1), game, { cat: 'plants', by: -1 }, 2), null, 'not below 0');
});
