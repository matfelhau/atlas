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

test('quick hide preserves the saved order, sizes, other hidden widgets and Week', () => {
  const today = L.setHidden(L.resize(L.defaultLayout('today').reverse(), 'pins', 'L'), 'since', true);
  const saved = { today, week: L.defaultLayout('week').reverse() };
  const before = structuredClone(saved);
  const next = L.hideWidget(saved, 'today', 'pins');
  assert.deepEqual(next, { ...before, today: L.setHidden(before.today, 'pins', true) });
  assert.deepEqual(saved, before);
  assert.ok(shared.layoutOk(next));
  assert.equal(L.hideWidget(next, 'today', 'pins'), next);
  assert.equal(L.hideWidget(saved, 'today', 'ghost'), saved);
  assert.equal(L.hideWidget(saved, 'ghost', 'pins'), saved);
});

test('quick hide starts from defaults and survives reload with new catalogue entries', () => {
  const next = L.hideWidget(undefined, 'today', 'recents');
  assert.deepEqual(next, { today: L.setHidden(L.defaultLayout('today'), 'recents', true) });
  const old = { today: [{ id: 'pins', size: 'M', hidden: true }] };
  const restored = L.fromSettings('today', JSON.parse(JSON.stringify(old)));
  assert.deepEqual(L.hidden(restored), old.today);
  assert.equal(restored.length, L.WIDGETS.today.length);
  assert.equal(L.hideWidget(old, 'today', 'pins'), old);
});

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
  assert.deepEqual(ids(L.move(d, 'calendar', 0)).slice(0, 2), ['calendar', 'today-list']);
  assert.equal(ids(L.move(d, 'status', 99)).at(-1), 'status');
  assert.equal(ids(L.move(d, 'status', -5))[0], 'status');
  assert.equal(L.move(d, 'today-list', 0), d);
  assert.equal(L.move(d, 'ghost', 1), d);
  assert.equal(L.move(d, 'status', 1.5), d);
  assert.equal(d[0].id, 'today-list'); // not mutated
});

test('shift moves one visible step and skips hidden widgets', () => {
  let d = L.defaultLayout('today');
  d = L.setHidden(d, 'recents', true);
  assert.deepEqual(ids(L.shift(d, 'pins', 1)).slice(8), ['since', 'pins', 'recents']);
  assert.equal(L.shift(d, 'today-list', -1), d);
  assert.equal(L.shift(d, 'since', 1), d); // only a hidden widget follows
  assert.equal(L.shift(d, 'recents', 1), d); // hidden widgets are not moved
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
  assert.deepEqual(ids(n), ['calendar', 'status', 'today-list', 'welcome', 'freshness', 'coming', 'rewards', 'checkin', 'pins', 'since', 'recents']);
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
  assert.equal(d[d.findIndex((e) => e.id === 'rewards') + 1].id, 'checkin', 'placed after the rewards widget');
});

test('normalize handles invalid input', () => {
  for (const bad of [undefined, null, 5, 'x', {}, []]) assert.deepEqual(L.normalize('today', bad), L.defaultLayout('today'));
});

test('a widget added in a later version shows up last and visible', () => {
  const saved = L.defaultLayout('today').filter((e) => e.id !== 'rewards').reverse();
  const n = L.normalize('today', saved);
  assert.equal(n.at(-1).id, 'rewards');
  assert.equal(n.at(-1).hidden, false);
  assert.equal(n[0].id, 'recents');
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

test('today catalog includes pins and recents widgets, and no favourites (spec 217)', () => {
  const ids = L.defaultLayout('today').map((e) => e.id);
  for (const id of ['pins', 'recents']) assert.ok(ids.includes(id), id);
  assert.equal(ids.includes('favourites'), false);
  // A layout saved before these existed gets them appended
  const old = L.defaultLayout('today').filter((e) => !['pins', 'recents'].includes(e.id));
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

test('default week order ends in three full rows (spec 221)', () => {
  const end = L.defaultLayout('week').slice(-7);
  assert.deepEqual(ids(end), ['week', 'streaks', 'when', 'records', 'passes', 'time-off', 'wrapped']);
  assert.deepEqual(end.map((e) => e.size), ['M', 'S', 'M', 'S', 'S', 'S', 'S']);
  const spans = end.map((e) => L.SPAN[e.size]);
  assert.deepEqual([spans.slice(0, 2), spans.slice(2, 4), spans.slice(4)].map((r) => r.reduce((a, b) => a + b)), [3, 3, 3]);
  assert.deepEqual(ids(L.WIDGETS.week).sort(), ['games', 'kpis', 'lanes', 'passes', 'pull-runway', 'pull-savings', 'records', 'shelf', 'streaks', 'time-off', 'version-diary', 'week', 'when', 'wrapped']);
  assert.equal(L.isDefault('week', L.defaultLayout('week')), true);
});

test('a week layout saved in the old order is kept as it was', () => {
  const order = ['kpis', 'pull-savings', 'pull-runway', 'lanes', 'games', 'shelf', 'version-diary', 'week', 'when', 'streaks', 'passes', 'time-off', 'records', 'wrapped'];
  const sizes = Object.fromEntries(L.WIDGETS.week.map((w) => [w.id, w.size]));
  const saved = order.map((id) => ({ id, size: id === 'streaks' ? 'M' : sizes[id], hidden: id === 'records' }));
  assert.deepEqual(L.fromSettings('week', { week: saved }), saved);
  assert.equal(shared.layoutOk({ week: saved }), true);
});

test('monthly passes and time off follow records', () => {
  const week = ids(L.WIDGETS.week);
  const start = week.indexOf('records') + 1;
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
  assert.equal(def[def.findIndex((e) => e.id === 'streaks') + 1].id, 'when');
  assert.equal(shared.layoutOk({ week: out }), true);
});

// ---- migrateList: merged widgets (specs 215 and 216) ----
const e = (id, size = 'M', hidden = false) => ({ id, size, hidden });
const OLD = ['streak-warning', 'round', 'checklist'];

test('migrateList: no old id returns the very same list', () => {
  const l = [e('welcome'), e('today-list', 'L'), e('calendar')];
  assert.equal(shared.migrateList('today', l), l);
  assert.equal(shared.migrateList('today', []).length, 0);
});

test('migrateList: three visible old ids give one entry at the first place, size L', () => {
  const l = [e('welcome', 'L'), e('streak-warning', 'L'), e('since'), e('round', 'M'), e('checklist', 'L'), e('calendar', 'L')];
  const m = shared.migrateList('today', l);
  assert.deepEqual(m, [e('welcome', 'L'), e('today-list', 'L'), e('since'), e('calendar', 'L')]);
  assert.deepEqual(l.map((x) => x.id), ['welcome', 'streak-warning', 'since', 'round', 'checklist', 'calendar'], 'input is not mutated');
});

test('migrateList: only round gives size M, and size is the largest of the shown members', () => {
  assert.deepEqual(shared.migrateList('today', [e('round', 'M')]), [e('today-list', 'M')]);
  assert.deepEqual(shared.migrateList('today', [e('streak-warning', 'S'), e('round', 'M')]), [e('today-list', 'M')]);
  assert.deepEqual(shared.migrateList('today', [e('streak-warning', 'S'), e('checklist', 'L', true)]), [e('today-list', 'S')]);
});

test('migrateList: mixed hidden puts a visible entry at the first visible member', () => {
  const l = [e('streak-warning', 'L', true), e('since'), e('round', 'M', true), e('checklist', 'S'), e('calendar')];
  assert.deepEqual(shared.migrateList('today', l), [e('since'), e('today-list', 'S'), e('calendar')]);
});

test('migrateList: all hidden gives one hidden entry at the first member, largest size of all', () => {
  const l = [e('welcome'), e('streak-warning', 'L', true), e('round', 'M', true), e('checklist', 'L', true)];
  assert.deepEqual(shared.migrateList('today', l), [e('welcome'), e('today-list', 'L', true)]);
  assert.deepEqual(shared.migrateList('today', [e('round', 'S', true)]), [e('today-list', 'S', true)]);
});

test('migrateList: today-list plus an old id gives one entry', () => {
  const l = [e('today-list', 'S', true), e('welcome'), e('round', 'M')];
  assert.deepEqual(shared.migrateList('today', l), [e('welcome'), e('today-list', 'M')]);
  assert.deepEqual(shared.migrateList('today', [e('round', 'M'), e('today-list', 'L')]), [e('today-list', 'L')]);
});

test('migrateList: the week tab, unknown tabs and non-lists come back unchanged', () => {
  const w = [e('round'), e('kpis')];
  assert.equal(shared.migrateList('week', w), w);
  assert.equal(shared.migrateList('nope', w), w);
  for (const bad of [undefined, null, 5, 'x', {}, { 0: e('round') }]) assert.equal(shared.migrateList('today', bad), bad);
});

test('migrateList: bad entries inside the list are kept out of the merge and do not throw', () => {
  const m = shared.migrateList('today', [null, 'x', e('round', 'huge'), e('calendar')]);
  assert.deepEqual(m, [null, 'x', { id: 'today-list', hidden: false }, e('calendar')]);
  assert.deepEqual(L.normalize('today', [null, e('round', 'huge')]).find((x) => x.id === 'today-list'), e('today-list', 'L'));
});

test('migrateList works for any merge group in MERGED, so a later merge only adds a line', () => {
  const before = shared.MERGED.today;
  shared.MERGED.today = { ...before, coming: ['next24'] };
  try {
    assert.deepEqual(shared.migrateList('today', [e('next24', 'M'), e('x'), e('coming', 'S', true)]), [e('coming', 'M'), e('x')]);
    assert.deepEqual(shared.migrateList('today', [e('next24', 'M', true), e('coming', 'S')]), [e('coming', 'S')]);
    assert.deepEqual(shared.migrateList('today', [e('next24', 'M', true), e('coming', 'S', true)]), [e('coming', 'M', true)]);
    const both = shared.migrateList('today', [e('round', 'M'), e('next24', 'S')]);
    assert.deepEqual(both, [e('today-list', 'M'), e('coming', 'S')]);
  } finally { shared.MERGED.today = before; }
});

test('normalize migrates old ids first, then treats the rest as before', () => {
  const saved = [e('calendar', 'L'), e('streak-warning', 'L'), e('round', 'M', true), e('checklist', 'L'), e('welcome', 'L')];
  const n = L.normalize('today', saved);
  assert.equal(n.filter((x) => x.id === 'today-list').length, 1);
  assert.ok(!ids(n).some((id) => OLD.includes(id)));
  assert.deepEqual(ids(n).slice(0, 3), ['calendar', 'today-list', 'welcome']);
  assert.deepEqual(L.normalize('today', [e('round', 'M', true), e('checklist', 'L', true), e('streak-warning', 'L', true)]).find((x) => x.id === 'today-list'), e('today-list', 'L', true));
});

test('the 0.1.100 fixture opens with one today-list, none of the old ids, and the rest in saved order', () => {
  const fx = require('./fixtures/data/0.1.100-home-today-list.json');
  assert.equal(shared.layoutOk(fx.settings.homeLayout), true, 'old ids are still valid when stored');
  const n = L.fromSettings('today', fx.settings.homeLayout);
  assert.equal(n.filter((x) => x.id === 'today-list').length, 1);
  assert.ok(!ids(n).some((id) => OLD.includes(id)));
  const saved = fx.settings.homeLayout.today.map((x) => x.id).filter((id) => !OLD.includes(id));
  assert.deepEqual(ids(n).filter((id) => saved.includes(id)), saved);
  assert.equal(ids(n).indexOf('today-list'), fx.settings.homeLayout.today.findIndex((x) => OLD.includes(x.id)));
  assert.equal(n.find((x) => x.id === 'today-list').size, 'L');
});

test('a saved layout with the removed stamina widget drops it and keeps the other ids in order (spec 220)', () => {
  const saved = L.defaultLayout('today');
  const withOld = [...saved.slice(0, 3), { id: 'stamina', size: 'S', hidden: false }, ...saved.slice(3)];
  const n = L.normalize('today', withOld);
  assert.ok(!ids(n).includes('stamina'));
  assert.deepEqual(ids(n), ids(saved));
  assert.notEqual(L.label('today', 'stamina'), 'Stamina');
});

/* ---------- Today columns (#214) ---------- */
const en = (id, size = 'L', hidden = false) => ({ id, size, hidden });
const col = (c, o) => ids(L.columns(c, o).main);
const OLDFX = JSON.parse(fs.readFileSync(new URL('./fixtures/data/0.1.102-home-columns.json', import.meta.url), 'utf8'));

test('column: S is side, M and L are main', () => {
  assert.equal(L.column(en('a', 'S')), 'side');
  assert.equal(L.column(en('a', 'M')), 'main');
  assert.equal(L.column(en('a', 'L')), 'main');
});

test('columns: default layout, hidden left out, list order kept, one flag', () => {
  const d = L.defaultLayout('today');
  const c = L.columns(d);
  assert.deepEqual(ids(c.main), ['today-list', 'welcome', 'status', 'freshness', 'calendar']);
  assert.deepEqual(ids(c.side), ['coming', 'rewards', 'checkin', 'pins', 'since', 'recents']);
  assert.equal(c.one, false);
  const h = d.map((e) => (e.id === 'welcome' ? { ...e, hidden: true } : e));
  assert.deepEqual(col(h), ['today-list', 'status', 'freshness', 'calendar']);
  assert.equal(L.columns(d.filter((e) => e.size !== 'S')).one, true);
  assert.equal(L.columns(d.filter((e) => e.size === 'S')).one, true);
});

test('columns narrow: first widget leads the main column', () => {
  const side = [en('welcome'), en('x', 'S'), en('today-list', 'S')];
  assert.deepEqual(col(side, { narrow: true }), ['today-list', 'welcome']);
  assert.deepEqual(ids(L.columns(side, { narrow: true }).side), ['x']);
  const third = [en('a'), en('b'), en('today-list')];
  assert.deepEqual(col(third, { narrow: true }), ['today-list', 'a', 'b']);
  assert.deepEqual(col(third), ['a', 'b', 'today-list']);
  const hid = [en('a'), en('today-list', 'L', true)];
  assert.deepEqual(col(hid, { narrow: true }), ['a']);
  assert.deepEqual(col([en('a'), en('b')], { narrow: true }), ['a', 'b']);
});

test('setColumn: sets S or L, keeps stored M, ignores bad input', () => {
  const l = [en('a'), en('b', 'S'), en('c', 'M')];
  assert.equal(L.setColumn(l, 'a', 'side')[0].size, 'S');
  assert.equal(L.setColumn(l, 'b', 'main')[1].size, 'L');
  assert.equal(L.setColumn(l, 'c', 'main'), l);
  assert.equal(L.setColumn(l, 'zz', 'main'), l);
  assert.equal(L.setColumn(l, 'a', 'middle'), l);
});

test('shiftIn: moves within the column over other columns and hidden entries', () => {
  const l = [en('m1'), en('s1', 'S'), en('s2', 'S', true), en('m2'), en('s3', 'S')];
  assert.deepEqual(ids(L.shiftIn(l, 'm2', -1)), ['m2', 'm1', 's1', 's2', 's3']);
  assert.deepEqual(ids(L.shiftIn(l, 's3', -1)), ['m1', 's3', 's1', 's2', 'm2']);
  assert.deepEqual(ids(L.shiftIn(l, 's1', 1)), ['m1', 's2', 'm2', 's3', 's1']);
  assert.equal(L.shiftIn(l, 'm1', -1), l);
  assert.equal(L.shiftIn(l, 's3', 1), l);
  assert.equal(L.shiftIn(l, 's2', 1), l);
  assert.equal(L.shiftIn(l, 'm1', 2), l);
  assert.equal(L.shiftIn(l, 'nope', 1), l);
});

test('dropOn: target index and column; dropInColumn: last with new column', () => {
  const l = [en('a'), en('b', 'S'), en('c')];
  const r = L.dropOn(l, 'a', 'b');
  assert.deepEqual(ids(r), ['b', 'a', 'c']);
  assert.equal(r[1].size, 'S');
  assert.equal(L.dropOn(l, 'a', 'a'), l);
  assert.equal(L.dropOn(l, 'zz', 'a'), l);
  assert.equal(L.dropOn(l, 'a', 'zz'), l);
  const d = L.dropInColumn(l, 'a', 'side');
  assert.deepEqual(ids(d), ['b', 'c', 'a']);
  assert.equal(d[2].size, 'S');
});

test('saved layout fixture: columns follow stored sizes, nothing rewritten', () => {
  const lay = L.fromSettings('today', OLDFX.settings.homeLayout);
  assert.equal(lay.find((e) => e.id === 'pins').size, 'M');
  const c = L.columns(lay);
  assert.ok(ids(c.side).includes('calendar'));
  assert.ok(ids(c.main).includes('checkin') && ids(c.main).includes('pins'));
  assert.ok(![...ids(c.main), ...ids(c.side)].includes('rewards'));
  assert.deepEqual(ids(c.main), ids(lay).filter((i) => ids(c.main).includes(i)));
  assert.equal(shared.layoutOk(OLDFX.settings.homeLayout), true);
  const next = L.toSettings(OLDFX.settings.homeLayout, 'today', L.setColumn(lay, 'checkin', 'side'));
  assert.equal(shared.layoutOk(next), true);
});

test('today catalogue: default is default, sizes are S or L', () => {
  assert.equal(L.isDefault('today', L.defaultLayout('today')), true);
  assert.ok(L.WIDGETS.today.every((w) => w.size === 'S' || w.size === 'L'));
});

test('columns: widgets that draw nothing do not count for one, in both directions', () => {
  const d = L.defaultLayout('today');
  const side = d.filter((e) => e.size === 'S').map((e) => e.id);
  const main = d.filter((e) => e.size !== 'S').map((e) => e.id);
  const a = L.columns(d, { empty: side });
  assert.deepEqual([a.one, a.none], [true, { main: false, side: true }]);
  const b = L.columns(d, { empty: new Set(main) });
  assert.deepEqual([b.one, b.none], [true, { main: true, side: false }]);
  const c = L.columns(d, { empty: (id) => id === 'welcome' });
  assert.deepEqual([c.one, c.none], [false, { main: false, side: false }]);
  assert.equal(L.columns(d, { empty: side.slice(1) }).one, false);
});

test('a saved favourites entry is dropped and the rest keeps its order, size and hidden state (spec 217)', () => {
  const raw = [{ id: 'calendar', size: 'L', hidden: false }, { id: 'favourites', size: 'S', hidden: false }, { id: 'status', size: 'M', hidden: true }, { id: 'checkin', size: 'S', hidden: false }];
  const n = L.normalize('today', raw);
  assert.equal(n.some((e) => e.id === 'favourites'), false);
  assert.deepEqual(n.slice(0, 3), [{ id: 'calendar', size: 'L', hidden: false }, { id: 'status', size: 'M', hidden: true }, { id: 'checkin', size: 'S', hidden: false }]);
});

test('the favourites-removed fixture opens with Games still hidden (spec 217)', async () => {
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(new URL('./fixtures/data/0.1.102-home-favourites-removed.json', import.meta.url), 'utf8'));
  const n = L.fromSettings('today', data.settings.homeLayout);
  assert.equal(n.some((e) => e.id === 'favourites'), false);
  assert.deepEqual(n.find((e) => e.id === 'status'), { id: 'status', size: 'M', hidden: true });
  assert.deepEqual(ids(n).slice(0, 3), ['calendar', 'status', 'checkin']);
});

/* ---------- Coming up (spec 216) ---------- */
test('spec 216: next24 is gone from the catalogue and migrates into coming', () => {
  assert.equal(L.WIDGETS.today.some((w) => w.id === 'next24'), false);
  assert.equal(L.label('today', 'coming'), 'Coming up');
  const none = [en('coming', 'S'), en('calendar')];
  assert.equal(shared.migrateList('today', none), none);
  assert.deepEqual(shared.migrateList('today', [en('next24', 'M'), en('x'), en('coming', 'S')]), [en('coming', 'M'), en('x')]);
  assert.deepEqual(shared.migrateList('today', [en('next24', 'M', true), en('x'), en('coming', 'S')]), [en('x'), en('coming', 'S')]);
  assert.deepEqual(shared.migrateList('today', [en('next24', 'M', true), en('coming', 'S', true)]), [en('coming', 'M', true)]);
  assert.deepEqual(shared.migrateList('today', [en('x'), en('next24', 'S')]), [en('x'), en('coming', 'S')]);
  const week = [en('next24', 'S')];
  assert.equal(shared.migrateList('week', week), week);
  assert.equal(shared.migrateList('today', 'next24'), 'next24');
});

test('spec 216: the home-coming-list fixture opens with one coming and the others in saved order', () => {
  const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/data/0.1.104-home-coming-list.json', import.meta.url), 'utf8'));
  assert.equal(shared.layoutOk(fx.settings.homeLayout), true);
  const n = L.fromSettings('today', fx.settings.homeLayout);
  assert.equal(n.filter((x) => x.id === 'coming').length, 1);
  assert.equal(ids(n).includes('next24'), false);
  assert.deepEqual(n.find((x) => x.id === 'coming'), en('coming', 'M'));
  const saved = fx.settings.homeLayout.today.map((x) => x.id).filter((id) => id !== 'coming').map((id) => (id === 'next24' ? 'coming' : id));
  assert.deepEqual(ids(n).slice(0, saved.length), saved);
});

test('Data freshness is a Today widget and an older saved layout gets it (spec 195)', () => {
  assert.equal(L.WIDGETS.today.find((w) => w.id === 'freshness').size, 'L');
  const saved = L.defaultLayout('today').filter((e) => e.id !== 'freshness');
  assert.deepEqual(L.normalize('today', saved).at(-1), { id: 'freshness', size: 'L', hidden: false });
});
