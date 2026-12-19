import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slotValue, fitScore, rankFits, ownerStatus, teamConflict, fourPiece, conflictText, abyssTeams } from '../src/gear.js';
import { rollsFor, wornPieces, rollMatrix, setCounts, critSummary, pieceError } from '../src/gear.js';

const P = (k) => `FIGHT_PROP_${k}`;
const relic = (o = {}) => ({ slot: 'circlet', set: 1, setName: 'A', level: 20, rarity: 5, main: { prop: P('CRITICAL'), value: 31.1 }, subs: [{ prop: P('CRITICAL_HURT'), value: 14 }], ...o });
const worn = (o) => ({ relics: [relic(o)] });

test('slotValue sums main and subs, ignores percent ATK/HP/DEF', () => {
  const r = relic({ subs: [{ prop: P('CRITICAL'), value: 3.9 }, { prop: P('ATTACK_PERCENT'), value: 5 }, { prop: P('ATTACK'), value: 30 }] });
  assert.equal(Math.round(slotValue(r, 'cr') * 10), 350);
  assert.equal(slotValue(r, 'atk'), 30);
  assert.equal(slotValue(null, 'cr'), 0);
  assert.equal(slotValue(r, 'nope'), 0);
});

test('score is 0 when the piece equals the current one', () => {
  assert.deepEqual(fitScore(relic(), relic(), { cr: { min: 70 }, cd: { min: 140 } }), { score: 0, counted: 2 });
});

test('gain is clamped to 1 and -1', () => {
  assert.equal(fitScore(relic(), null, { cr: { min: 10 } }).score, 100);
  assert.equal(fitScore(null, relic(), { cr: { min: 10 } }).score, -100);
});

test('percent ATK, HP and DEF are not scored, and targets without min are skipped', () => {
  const r = relic({ main: { prop: P('ATTACK_PERCENT'), value: 46.6 }, subs: [] });
  assert.deepEqual(fitScore(r, null, { atk: { min: 1900 } }), { score: 0, counted: 1 });
  assert.deepEqual(fitScore(r, null, { cr: { max: 80 } }), { score: 0, counted: 0 });
  assert.deepEqual(fitScore(r, null, null), { score: 0, counted: 0 });
});

test('score averages the gains and rounds', () => {
  assert.equal(fitScore(relic(), null, { cr: { min: 62.2 }, cd: { min: 1000 } }).score, Math.round(((31.1 / 62.2) + 0.014) / 2 * 100));
});

const name = (id) => id;
const T = { cr: { min: 70 } };
test('no targets excludes the character', () => {
  const out = rankFits(relic(), { a: worn() }, ['a', 'b'], (id) => (id === 'a' ? T : {}), 3, name);
  assert.deepEqual(out.map((x) => x.char), ['a']);
});

test('no relics gives Not scanned and sorts last', () => {
  const out = rankFits(relic(), { a: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }) }, ['a', 'b', 'c'], () => T, 3, name);
  assert.equal(out.at(-1).label, 'Not scanned');
  assert.equal(out.at(-1).score, null);
  assert.equal(out.length, 3);
});

test('Wears it now, Wrong set, Upgrade and No gain labels', () => {
  const builds = {
    w: worn(), // same piece
    s: { relics: [1, 2, 3, 4].map((n) => ({ ...relic({ set: 9, slot: ['flower', 'plume', 'sands', 'goblet'][n - 1] }) })).concat(relic({ set: 9, main: { prop: P('HP'), value: 1 }, subs: [] })) },
    u: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }),
    n: worn({ main: { prop: P('CRITICAL'), value: 60 } }),
  };
  const out = Object.fromEntries(rankFits(relic(), builds, ['w', 's', 'u', 'n'], () => T, 10, name).map((x) => [x.char, x]));
  assert.equal(out.w.label, 'Wears it now');
  assert.equal(out.s.label, 'Wrong set');
  assert.equal(out.u.label, `Upgrade of ${out.u.score} points`);
  assert.ok(out.u.score > 0);
  assert.equal(out.n.label, 'No gain');
});

test('order is score descending then name, limited to 3', () => {
  const builds = { b: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), a: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), c: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), d: worn() };
  const out = rankFits(relic(), builds, ['d', 'c', 'b', 'a'], () => T, 3, name);
  assert.deepEqual(out.map((x) => x.char), ['a', 'b', 'c']);
  assert.deepEqual(rankFits(null, builds, ['a'], () => T), []);
});

test('fourPiece reads build.sets or counts relics', () => {
  assert.equal(fourPiece({ sets: [{ id: 5, pieces: 4 }] }), 5);
  assert.equal(fourPiece({ sets: [{ id: 5, pieces: 2 }], relics: [] }), null);
  assert.equal(fourPiece({ relics: [1, 2, 3, 4].map(() => ({ set: 7 })) }), 7);
  assert.equal(fourPiece(null), null);
});

test('owner is unknown after the slot piece changed', () => {
  const last = { relic: relic(), char: 'yelan', at: 1, owner: null };
  assert.deepEqual(ownerStatus(last, { yelan: worn() }), { owner: 'yelan', known: true });
  assert.deepEqual(ownerStatus(last, { yelan: worn({ level: 16 }) }), { owner: null, known: false });
  assert.deepEqual(ownerStatus(last, {}), { owner: null, known: false });
  assert.deepEqual(ownerStatus(null, {}), { owner: null, known: false });
  assert.deepEqual(ownerStatus({ ...last, owner: 'furina' }, {}), { owner: 'furina', known: true });
});

test('conflict shows with both teams and is gone after removal', () => {
  const teams = { abyssA: ['furina', null], abyssB: ['yelan'] };
  assert.deepEqual(teamConflict('furina', 'yelan', teams), { team: 2, half: 'second' });
  assert.equal(conflictText('Yelan', { team: 2, half: 'second' }), 'Yelan uses it in team 2, Spiral Abyss second half');
  assert.deepEqual(teamConflict('furina', 'yelan', { abyssA: ['furina'], abyssB: [] }), null);
  assert.deepEqual(teamConflict('furina', 'yelan', { abyssA: ['furina', 'yelan'] }), { team: 1, half: 'first' });
  assert.equal(teamConflict('bennett', 'yelan', teams), null);
  assert.equal(teamConflict('furina', 'furina', teams), null);
});

test('unknown owner gives no conflict', () => {
  assert.equal(teamConflict('furina', null, { abyssA: ['furina'] }), null);
});

test('abyssTeams lists both halves', () => {
  assert.deepEqual(abyssTeams({ abyssA: ['a', null] }), [{ team: 1, half: 'first', ids: ['a'] }, { team: 2, half: 'second', ids: [] }]);
});

const schema = {
  source: 'manual', maxLevel: 15, steps: null,
  slots: ['A', 'B', 'C', 'D'].map(id => ({ id, label: 'Slot ' + id })),
  props: [
    { id: 'm', label: 'Main', sub: false },
    { id: 'x', label: 'X', sub: true, crit: true, percent: true },
    { id: 'y', label: 'Y', sub: true, crit: true },
    { id: 'z', label: 'Z', sub: true },
  ],
};
const piece = (...subs) => ({ main: { prop: 'm' }, subs, level: 0, set: 'North' });
const sub = (prop, rolls, value = null) => ({ prop, rolls, value });

test('rollsFor requires one matching count in 1..6, including half-unit display tolerance', () => {
  assert.equal(rollsFor(7.8, [3.1, 3.9]), 2);
  assert.equal(rollsFor(6, [2, 3]), null);
  assert.equal(rollsFor(7, [10, 12]), null);
  assert.equal(rollsFor(60.5, [10]), 6);
  assert.equal(rollsFor(60.51, [10]), null);
  assert.equal(rollsFor(70, [10]), null);
  assert.equal(rollsFor(3.05, [3.1, 3.9]), 1);
  assert.equal(rollsFor(3.04, [3.1, 3.9]), null);
  for (const steps of [null, undefined, [], [0], [NaN]]) assert.equal(rollsFor(4, steps), null);
  assert.equal(rollsFor(null, [3]), null);
});

test('wornPieces uses build slot ids, scanned set names and unknown counts without steps', () => {
  const scan = { ...schema, source: 'builds' };
  const build = { relics: [
    { slot: 'B', set: 42, main: null, subs: [] },
    { slot: 'A', set: 42, setName: 'Sky', level: 0, main: { prop: 'm', value: 55 }, subs: [{ prop: 'x', value: 3.9 }] },
  ] };
  const pieces = wornPieces('id', scan, build, { id: { C: piece() } });
  assert.deepEqual(pieces.map(p => p.slot), ['A', 'B']);
  assert.equal(pieces[0].set, 'Sky');
  assert.equal(pieces[0].level, 0);
  assert.deepEqual(pieces[0].subs, [sub('x', null, 3.9)]);
  assert.deepEqual(setCounts(pieces), [{ name: 'Sky', pieces: 2 }]);
  assert.deepEqual(wornPieces('id', scan, null, {}), []);
  assert.deepEqual(wornPieces('other', schema, build, { id: { A: piece() } }), []);
});

test('manual counts beat steps, rarity and prop must match, percent flag overrides integer steps', () => {
  const rules = { ...schema, steps: { 5: { x: [3], y: [10] } } };
  const A = { ...piece(sub('x', 4, 3), sub('y', null, 20), sub('z', null, 10)), rarity: 5 };
  const B = { ...piece(sub('x', null, 3.2)), rarity: 5 };
  const C = { ...piece(sub('y', null, 20)), rarity: 4 };
  const pieces = wornPieces('id', rules, null, { id: { C, A, B } });
  assert.deepEqual(pieces.map(p => p.subs.map(s => s.rolls)), [[4, 2, null], [null], [null]]);
  assert.equal(A.subs[1].rolls, null);
});

test('normalizing for the matrix preserves manual editor values and scan timestamps', () => {
  const A = { ...piece(), main: { prop: 'm', value: 10 }, rarity: 4, at: 123, src: 'manual' };
  const [manual] = wornPieces('id', schema, null, { id: { A } });
  assert.deepEqual(manual, { ...A, slot: 'A' });
  const [scan] = wornPieces('id', { ...schema, source: 'builds' },
    { scanned: 123, relics: [{ slot: 'A', set: 42, subs: [] }] });
  assert.equal(scan.at, 123);
  assert.equal(scan.src, 'scan');
  assert.equal(scan.set, null);
  assert.equal(rollMatrix([scan], schema).cols[0].main, null);
});

test('matrix keeps schema columns, orders ties by schema, distinguishes unknown from missing', () => {
  const A = piece(sub('z', 3), sub('y', null, 12), sub('x', 1));
  const C = piece(sub('x', 2), sub('y', 1));
  const matrix = rollMatrix(wornPieces('id', schema, null, { id: { C, A } }), schema);
  assert.deepEqual(matrix.cols[0], { slot: 'A', label: 'Slot A', main: 'm', level: 0, filled: true });
  assert.deepEqual(matrix.cols[1], { slot: 'B', label: 'Slot B', main: null, level: null, filled: false });
  assert.deepEqual(matrix.rows.map(r => [r.prop, r.total]), [['x', 3], ['z', 3], ['y', null]]);
  assert.deepEqual(matrix.rows[1].cells, [3, null, null, null]);
  assert.deepEqual(matrix.rows[2].cells, ['unknown', null, 1, null]);
  assert.deepEqual(matrix.rows[2].values, [12, null, null, null]);
  assert.equal(matrix.rows[0].crit, true);
  assert.deepEqual(critSummary(matrix), { crit: null, total: null, most: null, weakest: null });
});

test('summary counts both crit stats, skips empty slots and breaks ties by slot order', () => {
  const A = piece(sub('x', 2), sub('y', 1));
  const C = piece(sub('z', 5));
  const D = piece(sub('z', 5));
  const matrix = rollMatrix(wornPieces('id', schema, null, { id: { D, C, A } }), schema);
  assert.deepEqual(matrix.rows.map(r => r.prop), ['z', 'x', 'y']);
  assert.deepEqual(critSummary(matrix), { crit: 3, total: 13,
    most: { slot: 'C', label: 'Slot C', count: 5 }, weakest: { slot: 'C', label: 'Slot C', count: 0 } });
  assert.equal(critSummary(rollMatrix([], schema)).weakest, null);
});

test('set counts use actual size for sorting before rounding to bonus tiers', () => {
  const parts = (set, n) => Array.from({ length: n }, () => ({ set }));
  assert.deepEqual(setCounts([...parts('A', 2), ...parts('B', 3), ...parts('C', 4), ...parts('D', 5)]),
    [{ name: 'D', pieces: 4 }, { name: 'C', pieces: 4 }, { name: 'B', pieces: 2 }, { name: 'A', pieces: 2 }]);
  assert.deepEqual(setCounts([...parts(null, 4), ...parts('Solo', 1)]), []);
});

test('pieceError validates editor fields including duplicates, budget and blank optional fields', () => {
  assert.equal(pieceError({}, schema), 'Pick a main stat');
  assert.equal(pieceError(piece(sub('m', 1)), schema), 'A stat can only be used once');
  assert.equal(pieceError(piece(sub('x', 1), sub('x', 2)), schema), 'A stat can only be used once');
  for (const rolls of [0, 7, 1.5, 'bad']) assert.equal(pieceError(piece(sub('x', rolls)), schema), 'Rolls must be 1 to 6');
  assert.equal(pieceError({ ...piece(), level: 16 }, schema), 'Level must be 0 to 15');
  assert.ok(pieceError(piece(sub('x', 6), sub('y', 4)), schema));
  assert.ok(pieceError(piece(...Array(5).fill(sub('x', 1))), schema));
  assert.ok(pieceError(piece(sub('bad', 1)), schema));
  assert.ok(pieceError({ ...piece(), main: { prop: 'x' }, subs: [sub('m', 1)] }, schema));
  assert.ok(pieceError(piece(sub('x', 1, -1)), schema));
  assert.ok(pieceError({ ...piece(), set: 'a'.repeat(61) }, schema));
  assert.equal(pieceError({ ...piece(sub('x', '6'), sub('z', '3'), sub('', '')), level: '15' }, schema), null);
  assert.equal(pieceError({ ...piece(sub('x', null, 3.9)), level: null }, schema), null);
});

test('correcting an unknown roll and removing a piece recalculates both totals', () => {
  const schema = {
    slots: ['alpha', 'beta', 'gamma'].map(id => ({ id, label: id })),
    props: [{ id: 'speed', label: 'Speed', crit: false }],
  };
  const pieces = schema.slots.map(({ id }, i) => ({
    slot: id, main: { prop: 'health' }, subs: [{ prop: 'speed', rolls: [4, null, 2][i] }],
  }));
  const totals = () => {
    const matrix = rollMatrix(pieces, schema);
    return [matrix.rows[0].total, critSummary(matrix).total];
  };
  assert.deepEqual(totals(), [null, null]);
  pieces[1].subs[0].rolls = 1;
  assert.deepEqual(totals(), [7, 7]);
  pieces.pop();
  assert.deepEqual(totals(), [5, 5]);
});

test('editing a piece keeps the draft open until a write succeeds', async () => {
  const { savePiece } = await import('../src/gear.js');
  const calls = [];
  const attempt = save => savePiece(save, () => calls.push('close'), msg => calls.push(msg));
  await attempt(async () => false);
  await attempt(async () => { throw new Error('offline'); });
  assert.deepEqual(calls, ['Could not save changes. Try again.', 'Could not save changes. Try again.']);
  await attempt(async () => true);
  assert.equal(calls.at(-1), 'close');
});
