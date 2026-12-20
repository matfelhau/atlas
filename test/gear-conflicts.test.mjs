// Gear check on Teams (docs/specs/134.md): pure helpers in src/gearConflicts.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearSources, comparePieces, teamGear, setupCheck, headNote, snapshot, savedText, rowTitle, dateText } from '../src/gearConflicts.js';
import shared from '../electron/gear.cjs';

const st = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });
const relic = (o = {}) => ({ slot: 'sands', set: 15020, setName: 'Golden Troupe', level: 20, rarity: 5, main: st('CHARGE_EFFICIENCY', 51.8),
  subs: [st('CRITICAL', 10.1), st('CRITICAL_HURT', 21.8), st('ATTACK', 47)], ...o });
const read = (r, at = 100, demo = false) => ({ relic: r, at, demo });
const words = { piece: 'Artifact', pieces: 'Artifacts' };
const slots = (a = ['raiden'], b = ['xiangling']) => [{ key: 'abyssA', title: 'First half', ids: a }, { key: 'abyssB', title: 'Second half', ids: b }];
const piece = (r, extra = {}) => ({ id: 'p-1', relic: r, char: 'raiden', at: 1, ...extra });
const build = (relics, scanned, extra = {}) => ({ relics, scanned, ...extra });

test('comparePieces: sample and real gear are never compared (rule 1)', () => {
  assert.equal(comparePieces(read(relic(), 1, true), read(relic(), 2, false), true), 'none');
  assert.equal(comparePieces(read(relic(), 1, true), read(relic(), 2, true), true), 'shared');
});

test('comparePieces: equal signature read at the same moment is two pieces, before inventory (rule 2)', () => {
  assert.equal(comparePieces(read(relic(), 5), read(relic(), 5), true), 'none');
  assert.equal(comparePieces(read(relic({ set: null }), 5), read(relic({ set: null }), 5), true), 'none');
});

test('comparePieces: an unknown read time does not trigger rule 2', () => {
  assert.equal(comparePieces(read(relic(), null), read(relic(), null), true), 'shared');
  assert.equal(comparePieces(read(relic(), null), read(relic(), 5), true), 'shared');
});

test('comparePieces: an incomplete read is check even with an inventory entry (rule 3 before 4)', () => {
  assert.equal(comparePieces(read(relic({ set: null, setName: null }), 1), read(relic({ set: null, setName: null }), 2), true), 'check');
  assert.equal(comparePieces(read(relic({ level: null }), 1), read(relic({ level: null }), 2), true), 'check');
});

test('comparePieces: equal signature with an inventory entry is shared, without it check', () => {
  assert.equal(comparePieces(read(relic(), 1), read(relic(), 2), true), 'shared');
  assert.equal(comparePieces(read(relic(), 1), read(relic(), 2), false), 'check');
});

test('comparePieces: a levelled look-alike is check, in either direction', () => {
  const low = relic({ level: 16 });
  assert.equal(comparePieces(read(low, 1), read(relic(), 2), true), 'check');
  assert.equal(comparePieces(read(relic(), 1), read(low, 2), true), 'check');
});

test('comparePieces: same set, slot and main stat with other substats is none', () => {
  const other = relic({ subs: [st('CRITICAL', 3.9), st('HP', 299), st('ATTACK', 19)] });
  assert.equal(comparePieces(read(relic(), 1), read(other, 2), true), 'none');
});

test('teamGear: saved gear wins, members without gear are left out, non-members are ignored, sample builds are marked', () => {
  const saved = { at: 9, gear: { raiden: { at: 7, relics: [relic({ level: 12 })] }, outsider: { at: 7, relics: [relic()] } } };
  const builds = { raiden: build([relic()], 50), bennett: build([relic()], 60, { demo: true }), empty: build([], 1) };
  const out = teamGear(['raiden', 'bennett', 'nobody', 'empty', null], builds, saved);
  assert.deepEqual(Object.keys(out).sort(), ['bennett', 'raiden']);
  assert.deepEqual(out.raiden, { relics: [relic({ level: 12 })], at: 7, from: 'saved', demo: false });
  assert.deepEqual(out.bennett, { relics: [relic()], at: 60, from: 'scan', demo: true });
  assert.deepEqual(teamGear(['raiden'], builds, null).raiden.from, 'scan');
});

test('setupCheck M18: one confirmed piece gives one shared row', () => {
  const builds = { raiden: build([relic()], 100), xiangling: build([relic()], 200) };
  const r = setupCheck({ slots: slots(), builds, loadouts: {}, pieces: [piece(relic(), { char: 'bennett' })] });
  assert.equal(r.ready, true);
  assert.equal(r.rows.length, 1);
  assert.equal(r.shared, 1);
  assert.equal(r.check, 0);
  assert.equal(r.rows[0].status, 'shared');
  assert.deepEqual([r.rows[0].a, r.rows[0].b], [{ char: 'raiden', slot: 'abyssA' }, { char: 'xiangling', slot: 'abyssB' }]);
  assert.equal(r.rows[0].seenOn, 'bennett');
});

test('setupCheck M18: the same pair without an inventory entry is one check row and no shared', () => {
  const builds = { raiden: build([relic()], 100), xiangling: build([relic()], 200) };
  const r = setupCheck({ slots: slots(), builds, loadouts: {}, pieces: [] });
  assert.equal(r.shared, 0);
  assert.equal(r.check, 1);
  assert.equal(r.rows[0].status, 'check');
  assert.equal(r.rows[0].seenOn, null);
});

test('setupCheck M18: two alike but separate pieces give no row', () => {
  const other = relic({ subs: [st('CRITICAL', 3.9), st('HP', 299), st('ATTACK', 19)] });
  const builds = { raiden: build([relic()], 100), xiangling: build([other], 200) };
  const r = setupCheck({ slots: slots(), builds, loadouts: {}, pieces: [piece(relic())] });
  assert.deepEqual([r.rows.length, r.shared, r.check], [0, 0, 0]);
});

test('setupCheck M18: a levelled look-alike gives one check row and shared 0', () => {
  const builds = { raiden: build([relic({ level: 16 })], 100), xiangling: build([relic()], 200) };
  const r = setupCheck({ slots: slots(), builds, loadouts: {}, pieces: [piece(relic())] });
  assert.deepEqual([r.rows.length, r.shared, r.check], [1, 0, 1]);
});

test('setupCheck: the same read moment gives no row, saved gear still counts after the build changes', () => {
  const same = setupCheck({ slots: slots(), builds: { raiden: build([relic()], 100), xiangling: build([relic()], 100) }, pieces: [piece(relic())] });
  assert.equal(same.rows.length, 0);
  const loadouts = { abyssA: { at: 9, gear: { raiden: { at: 50, relics: [relic()] } } } };
  const moved = { raiden: build([relic({ slot: 'goblet', main: st('PHYSICAL_ADD_HURT', 58.3) })], 300), xiangling: build([relic()], 200) };
  const r = setupCheck({ slots: slots(), builds: moved, loadouts, pieces: [piece(relic())] });
  assert.equal(r.shared, 1);
  assert.equal(setupCheck({ slots: slots(), builds: moved, loadouts: {}, pieces: [piece(relic())] }).shared, 0);
});

test('setupCheck: an empty slot is not ready, no gear sets noGear, unknown lists members without gear', () => {
  assert.equal(setupCheck({ slots: slots([], ['xiangling']), builds: {}, pieces: [] }).ready, false);
  const none = setupCheck({ slots: slots(), builds: {}, pieces: [] });
  assert.deepEqual([none.ready, none.noGear, none.unknown], [true, true, ['raiden', 'xiangling']]);
  const some = setupCheck({ slots: slots(['raiden', 'bennett'], ['xiangling']), builds: { raiden: build([relic()], 1) }, pieces: [] });
  assert.equal(some.noGear, false);
  assert.deepEqual(some.unknown, ['bennett', 'xiangling']);
});

test('setupCheck: rows list shared first, then check, each in gear slot order', () => {
  const goblet = relic({ slot: 'goblet', main: st('HYDRO_ADD_HURT', 46.6) });
  const circlet = relic({ slot: 'circlet', main: st('CRITICAL_HURT', 62.2) });
  const flower = relic({ slot: 'flower', main: st('HP', 4780) });
  const builds = {
    raiden: build([circlet, goblet, flower, relic()], 1),
    xiangling: build([circlet, goblet, flower, relic()], 2),
  };
  const pieces = [piece(circlet, { id: 'p-a' }), piece(relic(), { id: 'p-b' })];
  const r = setupCheck({ slots: slots(), builds, pieces });
  assert.deepEqual(r.rows.map((x) => [x.status, x.relic.slot]), [['shared', 'sands'], ['shared', 'circlet'], ['check', 'flower'], ['check', 'goblet']]);
});

test('setupCheck: seenOn comes from the inventory, null for an unknown wearer', () => {
  const builds = { raiden: build([relic()], 1), xiangling: build([relic()], 2) };
  assert.equal(setupCheck({ slots: slots(), builds, pieces: [piece(relic(), { char: 'bennett' })] }).rows[0].seenOn, 'bennett');
  assert.equal(setupCheck({ slots: slots(), builds, pieces: [piece(relic(), { char: null, unknown: true })] }).rows[0].seenOn, null);
  assert.equal(setupCheck({ slots: slots(), builds, pieces: [piece(relic(), { char: null })] }).rows[0].seenOn, null);
});

test('setupCheck: three slots compare all three pairs', () => {
  const three = [...slots(), { key: 'abyssC', title: 'Third', ids: ['fischl'] }];
  const builds = { raiden: build([relic()], 1), xiangling: build([relic()], 2), fischl: build([relic()], 3) };
  const r = setupCheck({ slots: three, builds, pieces: [piece(relic())] });
  assert.deepEqual(r.rows.map((x) => [x.a.slot, x.b.slot]).sort(), [['abyssA', 'abyssB'], ['abyssA', 'abyssC'], ['abyssB', 'abyssC']]);
});

test('setupCheck: sample pieces never confirm real gear and real pieces never confirm sample gear', () => {
  const real = { raiden: build([relic()], 1), xiangling: build([relic()], 2) };
  assert.equal(setupCheck({ slots: slots(), builds: real, pieces: [piece(relic(), { id: 'demo-p2' })] }).shared, 0);
  const sample = { raiden: build([relic()], 1, { demo: true }), xiangling: build([relic()], 2, { demo: true }) };
  assert.equal(setupCheck({ slots: slots(), builds: sample, pieces: [piece(relic())] }).shared, 0);
  assert.equal(setupCheck({ slots: slots(), builds: sample, pieces: [piece(relic(), { id: 'demo-p2' })] }).shared, 1);
});

test('headNote for 0, 1 and 2 shared, with and without check rows', () => {
  assert.equal(headNote({ shared: 0, check: 0 }, words), 'No shared artifacts');
  assert.equal(headNote({ shared: 1, check: 0 }, words), '1 shared artifact');
  assert.equal(headNote({ shared: 2, check: 0 }, words), '2 shared artifacts');
  assert.equal(headNote({ shared: 0, check: 1 }, words), 'No shared artifacts. 1 to check.');
  assert.equal(headNote({ shared: 2, check: 3 }, words), '2 shared artifacts. 3 to check.');
  assert.equal(headNote({ shared: 1, check: 0 }, { piece: 'Relic', pieces: 'Relics' }), '1 shared relic');
});

test('rowTitle names set, slot and main stat; an unknown set says so', () => {
  assert.equal(rowTitle(relic()), 'Golden Troupe \u00b7 Sands \u00b7 ER');
  assert.match(rowTitle(relic({ set: null, setName: null })), /^Unknown set \u00b7 Sands/);
});

test('snapshot leaves out a member without a build and returns null when nobody has gear', () => {
  const builds = { raiden: build([relic(), relic({ level: 1 }), { slot: 'nope' }], 77), empty: build([], 5) };
  const v = snapshot(['raiden', 'empty', 'nobody', null], builds, 999);
  assert.deepEqual(v, { at: 999, gear: { raiden: { at: 77, relics: [shared.cleanRelic(relic())] } } });
  assert.equal(snapshot(['nobody'], builds, 1), null);
  assert.equal(snapshot([], builds, 1), null);
});

test('snapshot skips demo builds so sample gear is never saved', () => {
  const builds = { raiden: build([relic()], 5, { demo: true }), xiangling: build([relic()], 6) };
  assert.deepEqual(snapshot(['raiden', 'xiangling'], builds, 9), { at: 9, gear: { xiangling: { at: 6, relics: [shared.cleanRelic(relic())] } } });
  assert.equal(snapshot(['raiden'], builds, 9), null);
});

test('savedText: saved with a fixed date, or not saved', () => {
  const at = new Date(2026, 11, 18, 21, 40).getTime();
  assert.equal(dateText(at), '18 Dec 21:40');
  assert.equal(savedText({ at, gear: {} }), 'Saved 18 Dec 21:40.');
  assert.equal(savedText(undefined), 'Not saved. Using the latest scan.');
  assert.equal(dateText(new Date(2026, 0, 3, 4, 5).getTime()), '3 Jan 04:05');
});

test('demo loadouts: two halves, one shared sands and one levelled goblet, never real gear', async () => {
  const { default: demo } = await import('../electron/demo.cjs');
  const l = demo.loadouts(1_000_000_000_000).genshin;
  assert.deepEqual(Object.keys(l), ['abyssA', 'abyssB']);
  const d = demo.TEAMS;
  const r = setupCheck({ slots: [{ key: 'abyssA', title: 'First half', ids: d.abyssA }, { key: 'abyssB', title: 'Second half', ids: d.abyssB }],
    builds: {}, loadouts: l, pieces: demo.gearPieces(1_000_000_000_000) });
  assert.deepEqual(r.rows.map((x) => [x.status, x.relic.slot]), [['shared', 'sands'], ['check', 'goblet']]);
  const real = setupCheck({ slots: [{ key: 'abyssA', title: 'A', ids: ['raiden-shogun'] }, { key: 'abyssB', title: 'B', ids: ['furina'] }],
    builds: { 'raiden-shogun': build([relic()], 1), furina: build([relic()], 2) }, loadouts: {}, pieces: demo.gearPieces(1) });
  assert.equal(real.shared, 0, 'sample pieces never confirm real gear');
  const mixed = setupCheck({ slots: [{ key: 'abyssA', title: 'A', ids: ['raiden-shogun'] }, { key: 'abyssB', title: 'B', ids: ['furina'] }],
    builds: { furina: build([relic()], 2) }, loadouts: { abyssA: l.abyssA }, pieces: [] });
  assert.equal(mixed.rows.length, 0, 'sample saved gear is not compared with real gear');
});

test('gearSources: sample teams ignore the player\'s own builds and saved gear (spec 134)', () => {
  const own = { xiangling: build([relic()], 1), nahida: build([relic()], 2) };
  const inv = [piece(relic(), { char: 'xiangling' })];
  const sl = slots(['xiangling'], ['nahida']);
  // Without the filter the player's own gear on sample teams wrongly gives Shared.
  assert.equal(setupCheck({ slots: sl, builds: own, pieces: inv }).shared, 1);
  const s = gearSources(true, own, { abyssA: { at: 1, gear: { xiangling: { at: 1, relics: [relic()] } } } });
  assert.deepEqual(s.builds, {});
  assert.deepEqual(s.loadouts, {});
  const out = setupCheck({ slots: sl, builds: s.builds, loadouts: s.loadouts, pieces: inv });
  assert.equal(out.shared, 0);
  assert.equal(out.rows.length, 0);
  assert.equal(out.noGear, true);
});

test('gearSources: sample teams keep sample builds and sample saved gear; real teams keep everything', () => {
  const builds = { a: build([relic()], 1, { demo: true }), b: build([relic()], 2) };
  const loadouts = { abyssA: { demo: true, at: 1, gear: {} }, abyssB: { at: 1, gear: {} } };
  const s = gearSources(true, builds, loadouts);
  assert.deepEqual(Object.keys(s.builds), ['a']);
  assert.deepEqual(Object.keys(s.loadouts), ['abyssA']);
  const r = gearSources(false, builds, loadouts);
  assert.equal(r.builds, builds);
  assert.equal(r.loadouts, loadouts);
});
