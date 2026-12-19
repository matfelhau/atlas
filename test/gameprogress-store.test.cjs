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
  assert.deepEqual(cleanProgress({ ach: { x: {}, bad: null } }), { ach: {}, map: {}, log: [], areas: {}, areaLog: [] });
  let data = {};
  for (let day = 1; day <= 135; day++) {
    data = save(data, { ach: { ...ach, done: day, total: 150 } }, +new Date(2026, 0, day));
  }
  assert.equal(data.g.log.length, MAX_LOG);
  assert.equal(data.g.log[0].done, 16);
});

const { setArea, editAreas, MAX_AREAS } = require('../electron/gameprogress.cjs');
const kinds = ['chests', 'landmarks'];
const area = (value, data = {}, time = at) => setArea(data, ['g'], 'g', value, kinds, time);
const harbor = { name: ' Harbor Quarter ', counts: { chests: { done: 31, total: 40 }, landmarks: { done: 8, total: 12 } } };

test('setArea adds, replaces with a lower found, allows an unknown total and logs one entry per day', () => {
  const first = area(harbor);
  assert.deepEqual(first.g.areas['harbor-quarter'], { name: 'Harbor Quarter', counts: harbor.counts, at, src: 'manual' });
  assert.deepEqual(first.g.areaLog, [{ day: '2026-12-04', done: 39 }]);
  const lower = area({ ...harbor, slug: 'harbor-quarter', counts: { chests: { done: 2, total: null } } }, first, at + 1000);
  assert.deepEqual(lower.g.areas['harbor-quarter'].counts, { chests: { done: 2, total: null } });
  assert.deepEqual(lower.g.areaLog, [{ day: '2026-12-04', done: 2 }]);
  assert.equal(area({ name: 'Empty' }).g.areas.empty.counts.chests, undefined);
  const next = area({ name: 'Old Town', counts: { chests: { done: 1, total: 2 } } }, lower, at + 120000);
  assert.deepEqual(next.g.areaLog, [{ day: '2026-12-04', done: 2 }, { day: '2026-12-05', done: 3 }].slice(0, 1).concat([{ day: '2026-12-05', done: 3 }]));
  assert.equal(next.g.areas['harbor-quarter'].counts.chests.done, 2);
});

test('setArea keeps ach, map and log untouched and other games', () => {
  const data = save({ other: { x: 1 } }, { ach });
  const next = area(harbor, data);
  assert.deepEqual(next.g.ach, data.g.ach);
  assert.deepEqual(next.g.log, data.g.log);
  assert.deepEqual(next.other, { x: 1 });
  assert.deepEqual(save(next, { ach: { ...ach, done: 3 } }).g.areas, next.g.areas);
});

test('setArea rejects bad input', () => {
  for (const value of [{ ...harbor, counts: { chests: { done: 41, total: 40 } } }, { ...harbor, counts: { chests: { done: 1, total: 0 } } },
    { ...harbor, counts: { chests: { done: -1, total: 5 } } }, { ...harbor, counts: { chests: { done: 1.5, total: 5 } } },
    { name: '  ' }, { name: '---' }, { name: 'x'.repeat(61) }, { ...harbor, counts: { oculi: { done: 1, total: 2 } } },
    { slug: 'nope', name: 'Nope' }, { slug: 'harbor-quarter', name: 'Other name' }, { slug: 'nope', remove: true }, null, 'x']) {
    assert.equal(area(value), null, JSON.stringify(value));
  }
  const first = area(harbor);
  assert.equal(area({ ...harbor, name: 'harbor quarter' }, first), null, 'duplicate slug on add');
  assert.equal(setArea(first, ['g'], 'x', harbor, kinds, at), null);
  assert.equal(setArea(first, ['g'], 'g', harbor, [], at), null);
  assert.equal(setArea(first, ['g'], 'g', harbor, kinds, NaN), null);
});

test('setArea stops at 40 districts and remove deletes one', () => {
  let data = {};
  for (let i = 0; i < MAX_AREAS; i++) data = area({ name: 'Area ' + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26) }, data);
  assert.equal(Object.keys(data.g.areas).length, MAX_AREAS);
  assert.equal(area({ name: 'One more' }, data), null);
  const removed = area({ slug: 'area-aa', remove: true }, data, at + 1000);
  assert.equal(Object.keys(removed.g.areas).length, MAX_AREAS - 1);
});

test('remove drops the counts and logs the new sum', () => {
  const removed = area({ slug: 'harbor-quarter', remove: true }, area(harbor), at + 1000);
  assert.deepEqual(removed.g.areas, {});
  assert.deepEqual(removed.g.areaLog, [{ day: '2026-12-04', done: 0 }]);
});

test('areaLog keeps one entry per day and at most 120', () => {
  let data = {};
  for (let i = 0; i < 125; i++) data = area({ name: 'A', counts: { chests: { done: i, total: null } }, ...(i ? { slug: 'a' } : {}) }, data, at + i * 86400000);
  assert.equal(data.g.areaLog.length, MAX_LOG);
  assert.equal(data.g.areaLog.at(-1).done, 124);
  assert.equal(new Set(data.g.areaLog.map(r => r.day)).size, MAX_LOG);
});

test('cleanProgress drops kinds outside kindIds, bad area rows and keeps ach, map and log', () => {
  const stored = { ach: {}, map: {}, log: [{ day: '2026-12-04', done: 1 }],
    areas: { a: { name: 'A', at, src: 'manual', counts: { chests: { done: 1, total: 2 }, oculi: { done: 1, total: 2 }, landmarks: { done: 9, total: 3 } } },
      b: { name: 'Wrong key', at, src: 'manual', counts: {} }, c: { name: 'C', at, src: 'scan', counts: {} } },
    areaLog: [{ day: '2026-12-04', done: 1 }, { day: 'bad', done: 1 }] };
  const clean = cleanProgress(stored, kinds);
  assert.deepEqual(clean.areas, { a: { name: 'A', at, src: 'manual', counts: { chests: { done: 1, total: 2 } } } });
  assert.deepEqual(clean.areaLog, [{ day: '2026-12-04', done: 1 }]);
  assert.deepEqual(clean.log, stored.log);
  assert.deepEqual(cleanProgress({ ach: {} }), { ach: {}, map: {}, log: [], areas: {}, areaLog: [] });
});

test('editAreas keeps a removed sample district in memory and never copies the sample into the store', () => {
  const sample = area(harbor).g;
  const real = { g: { ach: {}, map: {}, log: [], areas: {}, areaLog: [] } };
  const removed = editAreas(real, sample, ['g'], 'g', { slug: 'harbor-quarter', remove: true }, kinds, at);
  assert.equal(removed.all, real);
  assert.deepEqual(removed.preview.areas, {});
  const typed = editAreas(real, sample, ['g'], 'g', { name: 'Old Town', counts: {} }, kinds, at);
  assert.deepEqual(Object.keys(typed.all.g.areas), ['old-town']);
  assert.equal(typed.preview, null);
  assert.equal(editAreas(real, null, ['g'], 'g', { slug: 'harbor-quarter', remove: true }, kinds, at), null);
});

test('editAreas refuses an edit of a sample district and never saves or reports it', () => {
  const sample = { areas: { 'harbor-quarter': { name: 'Harbor Quarter', counts: {}, at: 1, src: 'manual' } }, areaLog: [] };
  const real = { g: { ach: {}, map: {}, log: [], areas: {}, areaLog: [] } };
  const edit = editAreas(real, sample, ['g'], 'g', { name: 'Harbor Quarter', slug: 'harbor-quarter', counts: {} }, kinds, at);
  assert.equal(edit, null);
  assert.deepEqual(real.g.areas, {});
});
