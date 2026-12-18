// Livestream day (spec 104): validation shared by main and the renderer (electron/livestream.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../electron/livestream.cjs');

const fails = (l) => { let why = null; try { L.validateConfig(l, (w) => { throw new Error(w); }); } catch (e) { why = e.message; } return why; };
const game = { id: 'g', patches: { known: [['7.2', '2026-11-04'], ['7.3', '2026-12-16']] }, livestream: { known: [{ version: '7.4', date: '2027-01-15' }] } };
const board = (over = {}) => ({ codes: [{ code: 'ABCDEF', used: false }], reveals: [], ...over });

test('validateConfig accepts date only, date with at, confirmed with at', () => {
  assert.equal(fails({ known: [{ version: '7.4', date: '2027-01-15' }] }), null);
  assert.equal(fails({ known: [{ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8' }] }), null);
  assert.equal(fails({ known: [{ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8', confirmed: true }] }), null);
  assert.equal(fails({ known: [] }), null);
});

test('validateConfig rejects bad input', () => {
  assert.match(fails({}), /array/);
  assert.match(fails({ known: [{ version: 'x', date: '2027-01-15' }] }), /not a version/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-01-15' }, { version: '7.4', date: '2027-01-16' }] }), /twice/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-02-30' }] }), /real day/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-01-15', at: '8pm' }] }), /at must/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-01-15', confirmed: true }] }), /needs at/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8', confirmed: 'yes' }] }), /true or false/);
  assert.match(fails({ known: [null] }), /bad livestream entry/);
  assert.match(fails({ known: [{ version: '7.4', date: '2027-01-15', extra: 1 }] }), /unknown field/);
});

test('cleanBoard uppercases and trims codes, rejects a bad code, drops duplicates', () => {
  assert.deepEqual(L.cleanBoard({ codes: [{ code: '  genshin0115 ', used: true }] }).codes, [{ code: 'GENSHIN0115', used: true }]);
  assert.equal(L.cleanBoard({ codes: [{ code: 'ab' }] }), null);
  assert.equal(L.cleanBoard({ codes: [{ code: 'has space1' }] }), null);
  assert.equal(L.cleanBoard({ codes: [{ code: 'A'.repeat(21) }] }), null);
  assert.equal(L.cleanBoard({ codes: [{ code: 'ABCDEF', used: 'yes' }] }), null);
  assert.equal(L.cleanBoard({ codes: [{ code: 'ABCDEF' }, { code: 'abcdef' }] }), null, 'a duplicate makes the board invalid');
  assert.equal(L.cleanBoard('x'), null);
  assert.equal(L.cleanBoard(null), null);
  assert.equal(L.cleanBoard([]), null);
  assert.deepEqual(L.cleanBoard({}), { codes: [], reveals: [] });
});

test('cleanBoard caps 10 codes and 30 reveals', () => {
  const codes = Array.from({ length: 12 }, (_, i) => ({ code: `CODE${String(i).padStart(4, '0')}`, used: false }));
  const reveals = Array.from({ length: 35 }, (_, i) => ({ id: `r${i}`, name: `Reveal ${i}`, verdict: null, note: '' }));
  const b = L.cleanBoard({ codes, reveals });
  assert.equal(b.codes.length, 10);
  assert.equal(b.reveals.length, 30);
});

test('cleanBoard reveals: verdicts, names, notes and ids', () => {
  const r = (over) => L.cleanBoard({ reveals: [{ id: 'a', name: 'Hero', verdict: null, note: '', ...over }] });
  assert.equal(r({ verdict: 'want' }).reveals[0].verdict, 'want');
  assert.equal(r({ verdict: 'love' }), null, 'unknown verdict');
  assert.equal(r({ verdict: undefined }).reveals[0].verdict, null);
  assert.equal(r({ name: '' }), null);
  assert.equal(r({ name: '   ' }), null);
  assert.equal(r({ name: 'x'.repeat(61) }), null);
  assert.equal(r({ name: 'x'.repeat(60) }).reveals[0].name.length, 60);
  assert.equal(r({ note: 'n'.repeat(200) }).reveals[0].note.length, 140);
  assert.equal(r({ note: '  two   words ' }).reveals[0].note, 'two words');
  assert.equal(r({ note: 5 }), null);
  assert.equal(r({ id: 'Bad Id' }), null);
  assert.equal(r({ id: '' }), null);
  const dup = { reveals: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] };
  assert.equal(L.cleanBoard(dup), null, 'duplicate ids');
});

test('read drops empty boards and keeps the 20 newest versions (7.10 is newer than 7.9)', () => {
  const versions = {};
  for (let i = 0; i < 22; i++) versions[`1.${i}`] = board();
  versions['1.99'] = board();
  versions['7.9'] = board();
  versions['7.10'] = board();
  versions['0.1'] = { codes: [], reveals: [] };
  versions.bad = board();
  const out = L.read({ g: versions, empty: { '1.0': { codes: [], reveals: [] } }, junk: 5 });
  const keys = Object.keys(out.g);
  assert.equal(keys.length, 20);
  assert.ok(keys.includes('7.10') && keys.includes('7.9') && keys.includes('1.99'));
  assert.equal(keys.includes('0.1'), false);
  assert.equal(keys.includes('bad'), false);
  assert.equal(keys.includes('1.0'), false, 'oldest dropped');
  assert.equal(out.empty, undefined);
  assert.equal(out.junk, undefined);
  assert.deepEqual(L.read(null), {});
  assert.deepEqual(L.read([]), {});
});

test('versionList merges patches.known and livestream.known, newest first, without duplicates', () => {
  assert.deepEqual(L.versionList(game), ['7.4', '7.3', '7.2']);
  const dup = { ...game, livestream: { known: [{ version: '7.3', date: '2026-12-10' }, { version: '7.10', date: '2027-09-01' }] } };
  assert.deepEqual(L.versionList(dup), ['7.10', '7.3', '7.2']);
  assert.deepEqual(L.versionList({}), []);
  assert.deepEqual(L.versionList(null), []);
});

test('applyBoard saves, removes on empty, and does not change the input', () => {
  const all = { g: { '7.3': board() } };
  const frozen = JSON.stringify(all);
  const saved = L.applyBoard(all, [game], 'g', '7.4', board({ codes: [{ code: 'newcode1', used: true }] }));
  assert.deepEqual(saved.g['7.4'].codes, [{ code: 'NEWCODE1', used: true }]);
  assert.ok(saved.g['7.3']);
  assert.equal(JSON.stringify(all), frozen);
  const gone = L.applyBoard(all, [game], 'g', '7.3', { codes: [], reveals: [] });
  assert.deepEqual(gone, {});
  assert.deepEqual(L.applyBoard({}, [game], 'g', '7.3', board()).g['7.3'].codes.length, 1);
});

test('applyBoard returns null for an unknown game, an unknown version and an invalid board', () => {
  assert.equal(L.applyBoard({}, [game], 'nope', '7.3', board()), null);
  assert.equal(L.applyBoard({}, [game], 'g', '9.9', board()), null);
  assert.equal(L.applyBoard({}, [game], 'g', '7.3', { codes: [{ code: 'no' }] }), null);
  assert.equal(L.applyBoard({}, [game], 'g', '7.3', 'x'), null);
  assert.equal(L.applyBoard({}, 'x', 'g', '7.3', board()), null);
  assert.equal(L.applyBoard({}, [game], 5, '7.3', board()), null);
  assert.equal(L.applyBoard({}, [game], 'g', 73, board()), null);
});

test('the real game files validate and ship without a livestream field by default', () => {
  const games = require('../electron/games/index.cjs');
  assert.ok(games.every((g) => g.livestream === undefined || Array.isArray(g.livestream.known)));
});

test('stripDemoLivestream keeps demo rows out of a saved board', () => {
  const Demo = require('../electron/demo.cjs');
  const shown = Object.values(Demo.livestream().genshin)[0];
  const saved = Demo.stripDemoLivestream({ codes: [...shown.codes, { code: 'REALCODE1', used: false }], reveals: [...shown.reveals, { id: 'r1', name: 'Real reveal', verdict: 'want', note: '' }] });
  assert.deepEqual(saved.codes, [{ code: 'REALCODE1', used: false }]);
  assert.deepEqual(saved.reveals.map((r) => r.id), ['r1']);
  const g = { ...game, id: 'genshin' };
  const next = L.applyBoard({}, [g], 'genshin', '7.3', Demo.stripDemoLivestream({ codes: shown.codes, reveals: shown.reveals }));
  const stored = JSON.stringify(next || {});
  assert.ok(!stored.includes('DEMOCODE') && !stored.includes('demo-'), 'no demo rows stored');
  assert.equal(Demo.stripDemoLivestream(null), null);
});
