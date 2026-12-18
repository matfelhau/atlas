import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slotValue, fitScore, rankFits, ownerStatus, teamConflict, fourPiece, conflictText, abyssTeams } from '../src/gear.js';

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
