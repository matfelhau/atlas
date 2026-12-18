// Render-test for Shared farming (#111): delte klasser og tekster fra docs/specs/111.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/SharedFarming.jsx';
const mod = { find: (id) => ({ id, name: id }), plan: { weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] } };
const groups = [
  { source: { kind: 'domain', id: 'books-justice', name: 'Justice books', weekdays: [0, 2, 5] }, chars: ['furina', 'neuvillette'], items: [{ materialId: 104341, need: 6 }], runs: 2, resin: 40, separate: 80, openToday: true },
  { source: { kind: 'weekly-boss', id: 'weekly-1', name: 'Stormterror' }, chars: ['neuvillette'], items: [{ materialId: 113003, need: 1 }], runs: 1, resin: 30, separate: 30, openToday: true },
  { source: { kind: 'other', id: 'other', name: 'Other' }, chars: ['odd'], items: [{ materialId: 999, need: 2 }], runs: 0, resin: 0, separate: 0, openToday: true },
];
const details = { materials: { 104341: { name: 'Teachings of Justice' }, 113003: { name: "Dvalin's Plume" } } };

test('each source is its own widget, Helps n is a plain chip in the w-note, Open today is chip up', async () => {
  const html = await render(page, { gameId: 'genshin', mod, empty: false, groups, details, left: 2 }, 'SourceGroups');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal([...c].some((k) => ['sf-row', 'sf-stat', 'sf-head', 'sf-meta', 'sf-what'].includes(k)), false, 'no one-off row or stat classes');
  assert.equal((html.match(/<section class="widget">/g) || []).length, 3);
  assert.match(html, /<div class="w-head">Justice books · Sun, Tue, Fri<span class="w-note"><span class="chip">Helps 2<\/span><\/span><\/div>/);
  assert.match(html, /<span class="chip up">Open today<\/span>/);
  assert.equal((html.match(/Open today/g) || []).length, 1, 'only domains say Open today');
  assert.match(html, /<div class="w-head">Stormterror · Weekly boss<\/div>/, 'a single-character group has no Helps chip');
  assert.match(html, /<div class="w-head">Other · source unknown<\/div>/);
  assert.match(html, /<div class="big">~40<\/div><div class="label">Resin saved by doing shared runs first<\/div>/);
  assert.match(html, /2 runs · ~40 resin/);
  assert.match(html, /your 2 discounted runs left this week/);
});

test('empty state is .empty with one line, a muted hint and one plain button', async () => {
  const html = await render(page, { gameId: 'genshin', mod, empty: true, groups: [], details: null, left: 3 }, 'SourceGroups');
  assert.match(html, /^<div class="empty"><span>Add a build target to see shared runs\.<\/span><span class="muted">[^<]+<\/span><span><a class="btn" href="#\/game\/genshin\/characters">Open characters<\/a><\/span><\/div>$/);
});

// Bag hint (#99): a muted line with the count and its scan date. Numbers stay the same.
const at = Date.UTC(2026, 11, 18, 12);
const bag = { items: { 104341: { count: 12, at, conf: 95, src: 'scan' } }, held: { 113003: { value: 4, conf: 30, at } } };

test('bag hint: one muted line under the materials line for a saved count, none for held or unread materials', async () => {
  const html = await render(page, { gameId: 'genshin', mod, empty: false, groups, details, left: 2, bag }, 'SourceGroups');
  assert.match(html, /<span class="muted">In bag 12 \(scanned 18 Dec\)<\/span>/);
  assert.equal((html.match(/In bag/g) || []).length, 1, 'held (113003) and unread (999) give no line');
  assert.equal((html.match(/class="chip/g) || []).length, (await render(page, { gameId: 'genshin', mod, empty: false, groups, details, left: 2 }, 'SourceGroups').then((h) => h.match(/class="chip/g) || [])).length, 'the hint is not a chip');
});

test('bag hint: the material name leads when the group has more than one item', async () => {
  const two = [{ ...groups[0], items: [{ materialId: 104341, need: 6 }, { materialId: 104342, need: 2 }] }];
  const d = { materials: { ...details.materials, 104342: { name: 'Guide to Justice' } } };
  const b = { items: { 104342: { count: 1234, at, conf: null, src: 'scan' } }, held: {} };
  const html = await render(page, { gameId: 'genshin', mod, empty: false, groups: two, details: d, left: 2, bag: b }, 'SourceGroups');
  assert.match(html, /Guide to Justice: in bag 1,234 \(scanned 18 Dec\)/);
});

test('bag counts change no numbers in the groups', async () => {
  const strip = (h) => h.replace(/<div class="kv-row"><span class="muted">[^<]*In bag[^<]*<\/span><\/div>/g, '');
  const withBag = await render(page, { gameId: 'genshin', mod, empty: false, groups, details, left: 2, bag }, 'SourceGroups');
  const without = await render(page, { gameId: 'genshin', mod, empty: false, groups, details, left: 2 }, 'SourceGroups');
  assert.equal(strip(withBag), without);
});
