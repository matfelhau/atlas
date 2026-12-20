import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as L from '../src/layout.js';

const require = createRequire(import.meta.url);
const settings = require('../electron/settings.cjs');
const Store = require('../electron/store.cjs');
const shared = require('../electron/layout.cjs');
const ids = (l) => l.map((e) => e.id);

test('default layout lists every widget in catalog order, all visible', () => {
  for (const tab of L.TABS) {
    const d = L.defaultLayout(tab);
    assert.deepEqual(ids(d), L.WIDGETS[tab].map((w) => w.id));
    assert.ok(d.every((e) => !e.hidden && L.SIZES.includes(e.size)));
    assert.equal(L.isDefault(tab, d), true);
  }
  assert.deepEqual(L.defaultLayout('nope'), []);
});

test('move reorders, clamps, and ignores unknown ids', () => {
  const d = L.defaultLayout('today');
  assert.deepEqual(ids(L.move(d, 'calendar', 0)).slice(0, 2), ['calendar', 'streak-warning']);
  assert.equal(ids(L.move(d, 'status', 99)).at(-1), 'status');
  assert.equal(ids(L.move(d, 'status', -5))[0], 'status');
  assert.equal(L.move(d, 'streak-warning', 0), d);
  assert.equal(L.move(d, 'ghost', 1), d);
  assert.equal(L.move(d, 'status', 1.5), d);
  assert.equal(d[0].id, 'streak-warning'); // not mutated
});

test('shift moves one visible step and skips hidden widgets', () => {
  let d = L.defaultLayout('today');
  d = L.setHidden(d, 'checklist', true);
  assert.deepEqual(ids(L.shift(d, 'status', 1)).slice(8, 11), ['checklist', 'checkin', 'status']);
  assert.equal(L.shift(d, 'streak-warning', -1), d);
  assert.equal(L.shift(d, 'calendar', 1), d);
  assert.equal(L.shift(d, 'checklist', 1), d); // hidden widgets are not moved
  assert.equal(L.shift(d, 'status', 2), d);
});

test('resize accepts S/M/L only', () => {
  const d = L.defaultLayout('today');
  assert.equal(L.resize(d, 'checkin', 'L').find((e) => e.id === 'checkin').size, 'L');
  assert.equal(L.resize(d, 'checkin', 'XL'), d);
  assert.equal(L.resize(d, 'checkin', 'S'), d);
  assert.equal(L.resize(d, 'ghost', 'L'), d);
});

test('hide and show keep the position and are idempotent', () => {
  const d = L.defaultLayout('week');
  const h = L.setHidden(d, 'records', true);
  assert.deepEqual(ids(h), ids(d));
  assert.deepEqual(ids(L.hidden(h)), ['records']);
  assert.equal(L.visible(h).length, d.length - 1);
  assert.equal(L.setHidden(h, 'records', true), h);
  assert.equal(L.setHidden(h, 'records', false).find((e) => e.id === 'records').hidden, false);
  assert.equal(L.setHidden(d, 'ghost', true), d);
});

test('normalize drops unknown ids and duplicates, fixes sizes, appends new widgets', () => {
  const raw = [
    { id: 'calendar', size: 'S', hidden: true },
    { id: 'removed-widget', size: 'M', hidden: false },
    { id: 'calendar', size: 'L', hidden: false },
    { id: 'status', size: 'huge', hidden: 'yes' },
    null, 'x', { size: 'M' },
  ];
  const n = L.normalize('today', raw);
  assert.deepEqual(ids(n), ['calendar', 'status', 'streak-warning', 'welcome', 'round', 'since', 'next24', 'pins', 'recents', 'favourites', 'checklist', 'checkin', 'coming', 'rewards']);
  assert.deepEqual(n[0], { id: 'calendar', size: 'S', hidden: true });
  assert.deepEqual(n[1], { id: 'status', size: 'L', hidden: false });
});

test('a saved layout without the check-in widget gets it appended (spec 129)', () => {
  const saved = L.defaultLayout('today').filter((e) => e.id !== 'checkin');
  const n = L.normalize('today', saved);
  assert.equal(n.at(-1).id, 'checkin');
  assert.deepEqual(n.at(-1), { id: 'checkin', size: 'S', hidden: false });
  assert.ok(L.defaultLayout('today').some((e) => e.id === 'checkin' && e.size === 'S'));
  const d = L.defaultLayout('today');
  assert.equal(d[d.findIndex((e) => e.id === 'checklist') + 1].id, 'checkin', 'placed after the checklist');
});

test('normalize handles invalid input', () => {
  for (const bad of [undefined, null, 5, 'x', {}, []]) assert.deepEqual(L.normalize('today', bad), L.defaultLayout('today'));
});

test('a widget added in a later version shows up last and visible', () => {
  const saved = L.defaultLayout('today').filter((e) => e.id !== 'rewards').reverse();
  const n = L.normalize('today', saved);
  assert.equal(n.at(-1).id, 'rewards');
  assert.equal(n.at(-1).hidden, false);
  assert.equal(n[0].id, 'calendar');
});

test('settings validation accepts a layout and rejects bad shapes', () => {
  const ok = { today: L.defaultLayout('today') };
  assert.equal(shared.layoutOk(ok), true);
  assert.equal(shared.layoutOk({}), true);
  const e = { id: 'a', size: 'S', hidden: false };
  for (const bad of [null, [], 'x', { other: [] }, { today: 'x' }, { today: [{ id: 'a', size: 'XL', hidden: false }] },
    { today: [{ id: 'A b', size: 'S', hidden: false }] }, { today: [{ id: 'a', size: 'S' }] }, { today: [e, e] },
    { today: Array.from({ length: 31 }, (_, i) => ({ id: `w${i}`, size: 'S', hidden: false })) }]) {
    assert.equal(shared.layoutOk(bad), false, JSON.stringify(bad));
  }
});

test('layout round-trips through settings and the store', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const a = new Store(dir);
  assert.deepEqual(settings.read(a.data).homeLayout, {});
  let t = L.setHidden(L.move(L.defaultLayout('today'), 'calendar', 0), 'rewards', true);
  t = L.resize(t, 'checkin', 'M');
  assert.equal(settings.write(a.data, 'homeLayout', L.toSettings(settings.read(a.data).homeLayout, 'today', t)), true);
  assert.equal(settings.write(a.data, 'homeLayout', L.toSettings(settings.read(a.data).homeLayout, 'week', L.defaultLayout('week'))), true);
  a.flush();
  const b = new Store(dir);
  const saved = settings.read(b.data).homeLayout;
  assert.deepEqual(L.fromSettings('today', saved), t);
  assert.deepEqual(Object.keys(saved).sort(), ['today', 'week']);
  assert.equal(settings.write(b.data, 'homeLayout', { today: 'nope' }), false);
  assert.deepEqual(L.fromSettings('today', settings.read(b.data).homeLayout), t);
});

test('toSettings keeps other tabs and tolerates a bad base', () => {
  const base = { week: L.defaultLayout('week') };
  const out = L.toSettings(base, 'today', L.defaultLayout('today'));
  assert.deepEqual(Object.keys(out).sort(), ['today', 'week']);
  assert.deepEqual(Object.keys(L.toSettings(null, 'today', null)), ['today']);
  assert.deepEqual(L.fromSettings('week', null), L.defaultLayout('week'));
});

test('reset restores the default and isDefault notices changes', () => {
  const changed = L.resize(L.defaultLayout('today'), 'status', 'S');
  assert.equal(L.isDefault('today', changed), false);
  assert.equal(L.isDefault('today', L.defaultLayout('today')), true);
  assert.equal(L.label('today', 'coming'), 'Coming up');
  assert.equal(L.label('today', 'zzz'), 'zzz');
});

test('draft belongs to its tab and is dropped on another tab', () => {
  const d = L.startDraft('today', L.defaultLayout('today'));
  assert.equal(d.tab, 'today');
  assert.deepEqual(L.draftLayout(d, 'today'), L.defaultLayout('today'));
  assert.equal(L.draftLayout(d, 'week'), null);
  assert.equal(L.draftLayout(null, 'week'), null);
});

test('week catalog includes reset lanes', () => {
  assert.ok(L.defaultLayout('week').some((e) => e.id === 'lanes'));
  // A saved layout from before lanes existed gets it appended
  const old = L.defaultLayout('week').filter((e) => e.id !== 'lanes');
  assert.ok(L.normalize('week', old).some((e) => e.id === 'lanes'));
});

test('today catalog includes pins, recents and favourites widgets', () => {
  const ids = L.defaultLayout('today').map((e) => e.id);
  for (const id of ['pins', 'recents', 'favourites']) assert.ok(ids.includes(id), id);
  // A layout saved before these existed gets them appended
  const old = L.defaultLayout('today').filter((e) => !['pins', 'recents', 'favourites'].includes(e.id));
  assert.ok(L.normalize('today', old).some((e) => e.id === 'pins'));
});

test('week has pull-savings right after kpis, size L, and normalize appends it for old layouts', () => {
  const d = L.defaultLayout('week');
  const i = d.findIndex((e) => e.id === 'kpis');
  assert.deepEqual(d[i + 1], { id: 'pull-savings', size: 'L', hidden: false });
  const saved = d.filter((e) => e.id !== 'pull-savings');
  const n = L.normalize('week', saved);
  assert.deepEqual(n[n.length - 1], { id: 'pull-savings', size: 'L', hidden: false });
});

test('week has pull-runway right after pull-savings, size L, and normalize appends it for old layouts', () => {
  const d = L.defaultLayout('week');
  const i = d.findIndex((e) => e.id === 'pull-savings');
  assert.deepEqual(d[i + 1], { id: 'pull-runway', size: 'L', hidden: false });
  const n = L.normalize('week', d.filter((e) => e.id !== 'pull-runway'));
  assert.deepEqual(n[n.length - 1], { id: 'pull-runway', size: 'L', hidden: false });
});

test('monthly passes and time off follow streaks', () => {
  const week = ids(L.WIDGETS.week);
  const start = week.indexOf('streaks') + 1;
  assert.deepEqual(week.slice(start, start + 2), ['passes', 'time-off']);
  const old = L.defaultLayout('week').filter(x => x.id !== 'passes');
  assert.equal(L.normalize('week', old).at(-1).id, 'passes');
});

test('a saved week layout without "when" gets it appended, visible, size M', () => {
  const saved = L.defaultLayout('week').filter((e) => e.id !== 'when');
  const out = L.normalize('week', saved);
  assert.equal(out.at(-1).id, 'when');
  assert.deepEqual(out.at(-1), { id: 'when', size: 'M', hidden: false });
  assert.equal(L.label('week', 'when'), 'When you play');
  const def = L.defaultLayout('week');
  assert.equal(def[def.findIndex((e) => e.id === 'week') + 1].id, 'when');
  assert.equal(shared.layoutOk({ week: out }), true);
});

test('a saved layout with the removed stamina widget drops it and keeps the other ids in order (spec 220)', () => {
  const saved = L.defaultLayout('today');
  const withOld = [...saved.slice(0, 3), { id: 'stamina', size: 'S', hidden: false }, ...saved.slice(3)];
  const n = L.normalize('today', withOld);
  assert.ok(!ids(n).includes('stamina'));
  assert.deepEqual(ids(n), ids(saved));
  assert.notEqual(L.label('today', 'stamina'), 'Stamina');
});
