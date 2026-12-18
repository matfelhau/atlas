const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanProgress, slug, setValue, applyRead, MAX_CATEGORIES, MAX_LOG } = require('../electron/gameprogress.cjs');

const regions = [{ id: 'west', name: 'West' }];
const at = +new Date(2026, 11, 4, 23, 59);
const ach = { name: ' Wonders of the World ', done: 44, total: 58 };
const key = 'wonders-of-the-world';
const save = (data, value, time = at) => setValue(data, ['g'], 'g', value, time, regions);
const read = (data, patch, time = at) => applyRead(data, ['g'], 'g', { ...ach, kind: 'ach', conf: 70, ...patch }, time, regions);

test('manual counts may decrease, update the local day and remove without touching other games', () => {
  assert.equal(slug(ach.name), key);
  assert.equal(slug('  Îles & 历史! '), 'îles-历史');
  const data = save({ other: {} }, { ach });
  const less = save(data, { ach: { ...ach, done: 2 } });
  assert.deepEqual(data.g.ach[key], { ...ach, name: ach.name.trim(), at, src: 'manual', conf: null });
  assert.deepEqual(less.g.log, [{ day: '2026-12-04', done: 2 }]);
  const removed = save(less, { ach: { slug: key, remove: true } }, at + 120000);
  assert.deepEqual(removed.g.ach, {});
  assert.deepEqual(removed.other, {});
  assert.deepEqual(removed.g.log.at(-1), { day: '2026-12-05', done: 0 });
});

test('distinct category names with the same slug cannot overwrite one another', () => {
  const first = save({}, { ach: { ...ach, name: 'Chapter 1' } });
  assert.equal(save(first, { ach: { ...ach, name: 'Chapter 2', done: 50 } }), null);
  assert.equal(read(first, { name: 'Chapter 2', done: 50 }).status, 'unsure');
  assert.equal(first.g.ach.chapter.done, 44);
  assert.equal(save(first, { ach: { ...ach, name: 'Chapter 1', done: 51 } }).g.ach.chapter.done, 51);
});

test('reject malformed counts, names, ambiguous commands and unknown games', () => {
  for (const patch of [{ done: 59 }, { done: -1 }, { done: 1.5 }, { done: '4' }, { total: 10000 },
    { name: '' }, { name: '---' }, { name: 'x'.repeat(61) }]) assert.equal(save({}, { ach: { ...ach, ...patch } }), null);
  assert.equal(save({}, { ach, map: { region: 'west', pct: 0 } }), null);
  assert.equal(setValue({}, ['g'], 'x', { ach }, at), null);
  assert.equal(save({}, null), null);
});

test('sample removals stay in memory and manual edits never copy the rest of a preview', () => {
  const { editProgress } = require('../electron/gameprogress.cjs');
  const preview = save(save({}, { ach }), { map: { region: 'west', pct: 80 } }).g;
  const store = { other: {} };
  const edit = value => editProgress(store, preview, ['g'], 'g', value, at, regions);
  const removed = edit({ ach: { slug: key, remove: true } });
  assert.equal(removed.all, store);
  assert.deepEqual(removed.preview.ach, {});
  assert.deepEqual(edit({ map: { region: 'west', pct: null } }).preview.map, {});
  assert.equal(edit({ map: { region: 'unknown', pct: null } }), null);
  const typed = edit({ map: { region: 'west', pct: 42 } });
  assert.equal(typed.preview, null);
  assert.equal(typed.all.g.map.west.pct, 42);
  assert.deepEqual(typed.all.g.ach, {});
  assert.deepEqual(typed.all.g.log, []);
  assert.equal(preview.map.west.pct, 80);
  const real = editProgress(typed.all, null, ['g'], 'g', { map: { region: 'west', pct: null } }, at, regions);
  assert.deepEqual(real.all.g.map, {});
});

test('map changes validate the codex, distinguish zero from missing and allow clearing', () => {
  const data = save({}, { map: { region: 'west', pct: 0 } });
  assert.equal(data.g.map.west.pct, 0);
  assert.deepEqual(save(data, { map: { region: 'west', pct: null } }).g.map, {});
  for (const pct of [-1, 101, 3.4, '4']) assert.equal(save({}, { map: { region: 'west', pct } }), null);
  assert.equal(save({}, { map: { region: 'unknown', pct: 10 } }), null);
  const scan = read({}, { kind: 'map', region: 'west', pct: 84 });
  assert.equal(scan.field, 'map.west');
  assert.equal(scan.all.g.map.west.pct, 84);
  assert.equal(read({}, { kind: 'map', region: 'x', pct: 50 }), null);
});

test('sure reads save, refresh or ignore without mutating stored data', () => {
  const initial = read({}, {});
  assert.equal(initial.status, 'saved');
  assert.equal(initial.field, 'ach.' + key);
  const same = read(initial.all, {}, at + 1);
  assert.equal(same.status, 'unchanged');
  assert.equal(same.all.g.ach[key].at, at + 1);
  assert.equal(initial.all.g.ach[key].at, at);
  const more = read(initial.all, { done: 45, conf: null });
  assert.equal(more.status, 'saved');
  assert.equal(more.all.g.ach[key].done, 45);
  for (const patch of [{ done: 43 }, { done: 59 }, { done: 55, conf: 69 }, { conf: 101 }]) {
    const result = read(initial.all, patch);
    assert.equal(result.status, 'unsure');
    assert.equal(result.all, initial.all);
  }
});

test('cleaner validates rows and caps category count and daily history', () => {
  const good = save({}, { ach }).g;
  const rows = Object.fromEntries(Array.from({ length: 90 }, (_, i) => {
    const name = 'Category ' + String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26));
    return [slug(name), { ...good.ach[key], name }];
  }));
  const capped = cleanProgress({ ach: rows, map: { east: { pct: -3 } }, log: [{ day: '2026-02-31', done: 3 }] });
  assert.equal(Object.keys(capped.ach).length, MAX_CATEGORIES);
  assert.deepEqual(capped.map, {});
  assert.deepEqual(capped.log, []);
  assert.equal(save({ g: capped }, { ach }), null);
  assert.deepEqual(cleanProgress({ ach: { x: {}, bad: null } }), { ach: {}, map: {}, log: [] });
  let data = {};
  for (let day = 1; day <= 135; day++) {
    data = save(data, { ach: { ...ach, done: day, total: 150 } }, +new Date(2026, 0, day));
  }
  assert.equal(data.g.log.length, MAX_LOG);
  assert.equal(data.g.log[0].done, 16);
});
