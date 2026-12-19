// Idea 77: value history, conflicts, locks and keeps.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const V = require('../electron/valuehist.cjs');
const Scanner = require('../electron/scanner.cjs');
const genshin = require('../electron/scan/genshin.cjs');
const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');

const ch = (field, from, to, over = {}) => ({ field, from, to, ...over });

test('record adds entries with the source and time, oldest first', () => {
  let h = V.record(undefined, 'mualani', [ch('level', null, 80)], 'scan', 100);
  h = V.record(h, 'mualani', [ch('level', 80, 90)], 'manual', 200);
  assert.deepEqual(h.mualani.map((e) => [e.at, e.field, e.from, e.to, e.src]), [[100, 'level', null, 80, 'scan'], [200, 'level', 80, 90, 'manual']]);
});

test('record ignores identical consecutive entries and returns the same object', () => {
  const h = V.record(undefined, 'a', [ch('level', 1, 2)], 'scan', 1);
  assert.equal(V.record(h, 'a', [ch('level', 1, 2)], 'scan', 2), h, 'same field, same to, same source');
  assert.notEqual(V.record(h, 'a', [ch('level', 1, 2)], 'manual', 2), h, 'another source is recorded');
  assert.notEqual(V.record(h, 'a', [ch('level', 2, 3)], 'scan', 2), h);
  assert.equal(V.record(h, 'b', [ch('level', 1, 2)], 'scan', 2) === h, false, 'another character is separate');
});

test('record rejects bad values, fields, sources and times', () => {
  const h = V.record(undefined, 'a', [ch('level', 1, 2)], 'scan', 1);
  for (const bad of [[ch('stats', 1, 2)], [ch('sets', 1, 2)], [ch('level', 1, {})], [ch('level', 1, 'x'.repeat(61))], [ch('level', 1, [1, 2, 3, 4])], [ch('level', 1, NaN)], [ch('level', 1, [1, 'a'])], [null], 'x']) {
    assert.equal(V.record(h, 'a', bad, 'scan', 5), h, JSON.stringify(bad));
  }
  assert.equal(V.record(h, 'a', [ch('level', 2, 3)], 'nope', 5), h);
  assert.equal(V.record(h, 'a', [ch('level', 2, 3)], 'scan', NaN), h);
  assert.equal(V.record(h, '', [ch('level', 2, 3)], 'scan', 5), h);
});

test('record turns an artifact into a short text and keeps talents as a list', () => {
  const h = V.record(undefined, 'a', [ch('relic.sands', null, { slot: 'sands', setName: 'Golden Troupe', level: 20, main: {} }), ch('talents', [1, 1, 1], [9, 9, 9]), ch('weapon.id', 5, 6)], 'scan', 1);
  const by = Object.fromEntries(h.a.map((e) => [e.field, e]));
  assert.equal(by['relic.sands'].to, 'Golden Troupe, level 20');
  assert.deepEqual(by.talents.to, [9, 9, 9]);
  assert.equal(by['relic.sands'].from, null);
});

test('record keeps the ignored flag only when it is true', () => {
  const h = V.record(undefined, 'a', [ch('level', 80, 70, { ignored: true }), ch('cons', 1, 2, { ignored: 'yes' })], 'scan', 1);
  assert.equal(h.a.find((e) => e.field === 'level').ignored, true);
  assert.equal('ignored' in h.a.find((e) => e.field === 'cons'), false);
});

test('record caps at 200 per character and drops the oldest', () => {
  let h;
  for (let i = 0; i < 210; i++) h = V.record(h, 'a', [ch('level', i, i + 1)], 'scan', i + 1);
  assert.equal(h.a.length, 200);
  assert.equal(h.a[0].to, 11);
  assert.equal(h.a.at(-1).to, 210);
});

test('read drops bad entries and characters and tolerates junk', () => {
  for (const v of [null, undefined, 3, 'x', []]) assert.deepEqual(V.read(v), {});
  const r = V.read({ a: [{ at: 2, field: 'level', from: 1, to: 2, src: 'scan' }, { at: 1, field: 'nope', from: 1, to: 2, src: 'scan' }, { at: 'x', field: 'level', from: 1, to: 2, src: 'scan' }, { at: 3, field: 'level', from: 1, to: 2, src: 'who' }, null], b: 'x', c: [] });
  assert.deepEqual(Object.keys(r), ['a']);
  assert.equal(r.a.length, 1);
});

const rec = (over = {}, m = {}) => ({ level: 80, cons: 1, talents: [8, 8, 8], updated: 200, manual: { level: 90, at: 100, ...m }, ...over });

test('conflicts: your value against a newer, different scan', () => {
  assert.deepEqual(V.conflicts(rec()), [{ field: 'level', mine: 90, scanned: 80 }]);
});

test('conflicts: none without a manual value, with equal values or with an older scan', () => {
  assert.deepEqual(V.conflicts(undefined), []);
  assert.deepEqual(V.conflicts({ level: 80, updated: 5 }), []);
  assert.deepEqual(V.conflicts(rec({ level: 90 })), []);
  assert.deepEqual(V.conflicts(rec({ updated: 100 })), [], 'scan not after the manual value');
  assert.deepEqual(V.conflicts(rec({ updated: 50 })), []);
  assert.deepEqual(V.conflicts(rec({ level: null })), [], 'nothing scanned for that field');
  assert.deepEqual(V.conflicts(rec({ updated: undefined })), []);
});

test('conflicts: a locked field never conflicts', () => {
  assert.deepEqual(V.conflicts(rec({}, { locked: ['level'] })), []);
  assert.equal(V.conflicts(rec({}, { locked: ['cons'] })).length, 1);
});

test('conflicts: keep hides it for that scanned value only', () => {
  assert.deepEqual(V.conflicts(rec({}, { keep: { level: 80 } })), []);
  assert.deepEqual(V.conflicts(rec({ level: 70 }, { keep: { level: 80 } })), [{ field: 'level', mine: 90, scanned: 70 }]);
});

test('conflicts compare talents as lists, and find several fields', () => {
  const r = rec({}, { talents: [8, 8, 9], cons: 3 });
  assert.deepEqual(V.conflicts(r).map((c) => c.field), ['level', 'cons', 'talents']);
  assert.deepEqual(V.conflicts(rec({}, { level: undefined, talents: [8, 8, 8] })), [], 'equal lists');
  assert.deepEqual(V.conflicts(rec({}, { level: undefined, talents: [8, 8, 8], keep: { talents: [8, 8, 8] } })), []);
});

// ---- the scanner side ----
const data = genshin.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
const make = (opts = {}) => new Scanner(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vh-')), { layout: genshin, game, capture: async () => [], encode: (b) => b, ocr: async () => '', data, ...opts });
const seed = (s, patch = { level: 80, cons: 1 }) => s.apply({ char: 'mualani', enka: 10000102, patch }, 1);

test('cleanManual accepts locked and keep for fields that are set, and rejects bad ones', () => {
  const c = genshin.cleanManual;
  assert.deepEqual(c({ level: 90, locked: ['level'] }), { level: 90, locked: ['level'] });
  assert.deepEqual(c({ level: 90, keep: { level: 80 } }), { level: 90, keep: { level: 80 } });
  assert.deepEqual(c({ level: 90, locked: ['cons'], keep: { cons: 2 } }), { level: 90 }, 'a lock for an unset field is dropped');
  assert.deepEqual(c({ level: 90, locked: ['level', 'level'] }), { level: 90, locked: ['level'] });
  for (const bad of [{ level: 90, locked: 'level' }, { level: 90, locked: ['weapon'] }, { level: 90, keep: { level: 500 } }, { level: 90, keep: { level: 'x' } }, { level: 90, keep: [] }, { level: 90, keep: { stat: 1 } }]) assert.equal(c(bad), false, JSON.stringify(bad));
  assert.equal(c({ locked: ['level'] }), null, 'a lock alone is not a value');
});

test('setManual keeps a lock for a field that stays and drops it for a removed field', () => {
  const s = make();
  seed(s);
  s.setManual('mualani', { level: 90, cons: 2 }, 10);
  assert.equal(s.setMeta('mualani', { locked: ['level', 'cons'], keep: { cons: 1 } }), true);
  s.setManual('mualani', { level: 95, cons: 2 }, 20);
  assert.deepEqual([s.chars.mualani.manual.locked, s.chars.mualani.manual.keep], [['level', 'cons'], { cons: 1 }]);
  s.setManual('mualani', { level: 95 }, 30);
  assert.deepEqual([s.chars.mualani.manual.locked, s.chars.mualani.manual.keep], [['level'], undefined]);
  s.setManual('mualani', null, 40);
  assert.equal(s.chars.mualani.manual, undefined);
});

test('setMeta changes lock and keep without moving the manual time, and refuses bad input', () => {
  const s = make();
  seed(s);
  assert.equal(s.setMeta('mualani', { locked: ['level'] }), false, 'no manual value yet');
  s.setManual('mualani', { level: 90 }, 10);
  assert.equal(s.setMeta('mualani', { locked: ['level'] }), true);
  assert.equal(s.chars.mualani.manual.at, 10);
  assert.equal(s.setMeta('mualani', { keep: { level: 80 } }), true);
  assert.deepEqual([s.chars.mualani.manual.locked, s.chars.mualani.manual.keep], [['level'], { level: 80 }], 'the other part is kept');
  assert.equal(s.setMeta('mualani', { locked: [] }), true);
  assert.equal(s.chars.mualani.manual.locked, undefined);
  for (const bad of [null, 'x', { locked: ['nope'] }, { keep: { level: 999 } }]) assert.equal(s.setMeta('mualani', bad), false);
  assert.equal(s.setMeta('nobody', { locked: [] }), false);
  assert.equal(s.chars.mualani.manual.at, 10);
});

test('onValues fires for a scan and for a manual change with the right from values', () => {
  const got = [];
  const s = make({ onValues: (id, changes, src, at) => got.push([id, src, at, changes.map((c) => [c.field, c.from, c.to])]) });
  seed(s, { level: 80, ascension: 5 });
  assert.deepEqual(got[0].slice(0, 3), ['mualani', 'scan', 1]);
  assert.deepEqual(got[0][3], [['level', null, 80], ['ascension', null, 5]]);
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 85 } }, 2);
  assert.deepEqual(got[1][3].find(([f]) => f === 'level'), ['level', 80, 85]);
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 85 } }, 3);
  assert.equal(got.length, 2, 'an unchanged read is not a change');
  s.setManual('mualani', { level: 90 }, 4);
  assert.deepEqual(got[2], ['mualani', 'manual', 4, [['level', 85, 90]]]);
  s.setManual('mualani', { level: 90 }, 5);
  assert.equal(got.length, 3, 'the same manual value again is no change');
  s.setManual('mualani', { level: 90, cons: 2 }, 6);
  assert.deepEqual(got[3][3], [['cons', null, 2]]);
  s.setManual('mualani', null, 7);
  assert.deepEqual(got[4][3], [['level', 90, 85], ['cons', 2, null]], 'reset goes back to the scanned value or unknown');
});

test('a scan on a locked field is recorded as ignored', () => {
  const got = [];
  const s = make({ onValues: (id, changes, src) => got.push(changes) });
  seed(s);
  s.setManual('mualani', { level: 90 }, 5);
  s.setMeta('mualani', { locked: ['level'] });
  got.length = 0;
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 70, cons: 3 } }, 6);
  assert.deepEqual(got[0].map((c) => [c.field, c.ignored === true]), [['level', true], ['cons', false]]);
  assert.equal(s.chars.mualani.level, 70, 'the scan record is still updated');
});

test('a read after a manual value is stamped even when nothing changed, so a conflict can be found', () => {
  const s = make();
  seed(s, { level: 80 });
  s.setManual('mualani', { level: 90 }, 50);
  assert.deepEqual(V.conflicts(s.chars.mualani), [], 'nothing read since');
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 60);
  assert.equal(s.chars.mualani.updated, 1);
  assert.equal(s.chars.mualani.lastRead, 60);
  assert.equal(Scanner.read(s.file).mualani.lastRead, 60);
  assert.deepEqual(V.conflicts(s.chars.mualani), [{ field: 'level', mine: 90, scanned: 80 }]);
  s.setMeta('mualani', { keep: { level: 80 } });
  assert.deepEqual(V.conflicts(s.chars.mualani), []);
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 75 } }, 70);
  assert.equal(V.conflicts(s.chars.mualani).length, 1, 'a different scanned value asks again');
});

test('accepting a held read after a manual edit refreshes the roster and surfaces conflicts', () => {
  const s = make();
  seed(s, { level: 80 });
  s.setManual('mualani', { level: 90 }, 50);
  assert.equal(s.resolveField('mualani', 'level', 85, '85', 60), true);
  const chars = Scanner.read(s.file);
  assert.equal(genshin.mergeBuilds({}, chars)[10000102].scanned, 60);
  assert.deepEqual(V.conflicts(chars.mualani), [{ field: 'level', mine: 90, scanned: 85 }]);
  assert.equal(V.readTime({ updated: 60, lastRead: 'bad' }), 60);
  assert.equal(V.readTime({ updated: Infinity, lastRead: 70 }), 70);
  assert.equal(V.readTime({ updated: -1, lastRead: NaN }), null);
});

test('useScanned removes only that manual field and logs it as scan; restore sets it as restore', () => {
  const got = [];
  const s = make({ onValues: (id, changes, src) => got.push([src, changes.map((c) => [c.field, c.from, c.to])]) });
  seed(s, { level: 80, cons: 1 });
  s.setManual('mualani', { level: 90, cons: 3 }, 5);
  got.length = 0;
  assert.equal(s.useScanned('mualani', 'level', 6), true);
  assert.deepEqual(s.chars.mualani.manual.level, undefined);
  assert.equal(s.chars.mualani.manual.cons, 3);
  assert.deepEqual(got[0], ['scan', [['level', 90, 80]]]);
  assert.equal(s.restore('mualani', 'level', 90, 7), true);
  assert.equal(s.chars.mualani.manual.level, 90);
  assert.equal(s.chars.mualani.manual.cons, 3, 'other manual values are kept');
  assert.deepEqual(got[1], ['restore', [['level', 80, 90]]]);
  assert.equal(s.useScanned('mualani', 'weapon', 8), false);
  assert.equal(s.useScanned('nobody', 'level', 8), false);
  assert.equal(s.restore('mualani', 'level', 500, 8), false);
  assert.equal(s.restore('mualani', 'weapon.level', 5, 8), false);
  assert.equal(s.restore('mualani', 'level', null, 8), false);
});

test('resolveField from Review is recorded as review', () => {
  const got = [];
  const s = make({ onValues: (id, changes, src) => got.push([src, changes.map((c) => [c.field, c.from, c.to])]) });
  seed(s, { level: 80 });
  got.length = 0;
  s.resolveField('mualani', 'level', 85, '90', 9);
  assert.deepEqual(got[0], ['review', [['level', 80, 85], ['ascension', null, 6]]]);
});

test('record stores nothing for demo data and returns the same object', () => {
  assert.equal(V.record(undefined, 'a', [ch('level', 1, 2)], 'scan', 1, true), undefined);
  const h = V.record(undefined, 'a', [ch('level', 1, 2)], 'scan', 1);
  assert.equal(V.record(h, 'b', [ch('level', 1, 2)], 'manual', 2, true), h);
  assert.deepEqual(Object.keys(V.record(h, 'b', [ch('level', 1, 2)], 'manual', 2, false)), ['a', 'b']);
});
