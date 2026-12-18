// Livestream day (spec 104): pure helpers in src/livestream.js.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamInfo, sortReveals, addCode, addReveal, setVerdict, setNote, toggleUsed, removeCode, removeReveal, counts, emptyBoard } from '../src/livestream.js';

const game = { id: 'g', patches: { known: [['7.3', '2026-12-16']] }, livestream: { known: [
  { version: '7.4', date: '2027-01-15' },
  { version: '7.5', date: '2027-02-26', at: '20:00 UTC+8' },
  { version: '7.6', date: '2027-04-09', at: '20:00 UTC+8', confirmed: true },
] } };

test('streamInfo: no entry is unknown and nothing is guessed', () => {
  assert.deepEqual(streamInfo(game, '7.3'), { state: 'unknown', date: null, at: null, server: null });
  assert.equal(streamInfo({}, '7.3').state, 'unknown');
  assert.equal(streamInfo(null, '7.3').state, 'unknown');
});

test('streamInfo: date only, unconfirmed time, confirmed time', () => {
  assert.deepEqual(streamInfo(game, '7.4'), { state: 'date', date: '2027-01-15', at: null, server: null });
  assert.equal(streamInfo(game, '7.5').state, 'estimated');
  assert.equal(streamInfo(game, '7.6').state, 'confirmed');
  assert.equal(streamInfo(game, '7.6').server, '20:00 UTC+8');
});

test('streamInfo: 20:00 UTC+8 is 12:00 UTC', () => {
  assert.equal(streamInfo(game, '7.6').at, Date.UTC(2027, 3, 9, 12, 0));
  const late = { livestream: { known: [{ version: '1.0', date: '2027-01-01', at: '02:30 UTC+8', confirmed: true }] } };
  assert.equal(streamInfo(late, '1.0').at, Date.UTC(2026, 11, 31, 18, 30), 'the UTC day can differ from the server day');
});

test('sortReveals: want, maybe, none, skip, stable inside a group', () => {
  const r = (id, verdict) => ({ id, name: id, verdict, note: '' });
  const list = [r('a', 'skip'), r('b', null), r('c', 'maybe'), r('d', 'want'), r('e', null), r('f', 'want'), r('g', 'skip')];
  assert.deepEqual(sortReveals(list).map((x) => x.id), ['d', 'f', 'c', 'b', 'e', 'a', 'g']);
  assert.deepEqual(sortReveals([]), []);
  assert.equal(list[0].id, 'a', 'input unchanged');
});

test('addCode: valid, invalid, duplicate, at the limit', () => {
  let b = addCode(emptyBoard(), ' genshin0115 ');
  assert.deepEqual(b.codes, [{ code: 'GENSHIN0115', used: false }]);
  assert.equal(addCode(b, 'GENSHIN0115'), b, 'duplicate adds nothing');
  assert.equal(addCode(b, 'genshin0115'), b, 'duplicate ignoring case');
  assert.equal(addCode(b, 'ab'), b);
  assert.equal(addCode(b, ''), b);
  assert.equal(addCode(b, 5), b);
  for (let i = 0; i < 9; i++) b = addCode(b, `CODE${i}XYZ`);
  assert.equal(b.codes.length, 10);
  assert.equal(addCode(b, 'ONEMORE1'), b);
});

test('toggleUsed and removeCode', () => {
  const b = addCode(emptyBoard(), 'ABCDEF');
  assert.equal(toggleUsed(b, 'ABCDEF').codes[0].used, true);
  assert.equal(toggleUsed(toggleUsed(b, 'ABCDEF'), 'ABCDEF').codes[0].used, false);
  assert.deepEqual(removeCode(b, 'ABCDEF').codes, []);
  assert.equal(b.codes[0].used, false, 'input unchanged');
});

test('addReveal: empty name and the limit', () => {
  const b = addReveal(emptyBoard(), '  Demo hero ');
  assert.deepEqual(b.reveals, [{ id: 'demo-hero', name: 'Demo hero', verdict: null, note: '' }]);
  assert.equal(addReveal(b, ''), b);
  assert.equal(addReveal(b, '   '), b);
  assert.equal(addReveal(b, 5), b);
  assert.equal(addReveal(b, 'Demo hero').reveals[1].id, 'demo-hero-2', 'same name gets a unique id');
  assert.match(addReveal(emptyBoard(), '???').reveals[0].id, /^[a-z0-9-]{1,40}$/);
  let full = emptyBoard();
  for (let i = 0; i < 30; i++) full = addReveal(full, `Reveal ${i}`);
  assert.equal(full.reveals.length, 30);
  assert.equal(addReveal(full, 'One more'), full);
  assert.equal(addReveal(emptyBoard(), 'x'.repeat(100)).reveals[0].name.length, 60);
});

test('setVerdict sets, switches and clears', () => {
  const b = addReveal(emptyBoard(), 'Hero');
  const want = setVerdict(b, 'hero', 'want');
  assert.equal(want.reveals[0].verdict, 'want');
  assert.equal(setVerdict(want, 'hero', 'maybe').reveals[0].verdict, 'maybe');
  assert.equal(setVerdict(want, 'hero', 'want').reveals[0].verdict, null, 'pressing again clears');
  assert.equal(setVerdict(want, 'other', 'skip').reveals[0].verdict, 'want', 'unknown id changes nothing');
});

test('setNote cuts at 140 characters and removeReveal removes', () => {
  const b = addReveal(emptyBoard(), 'Hero');
  assert.equal(setNote(b, 'hero', 'n'.repeat(300)).reveals[0].note.length, 140);
  assert.equal(setNote(b, 'hero', '  hi ').reveals[0].note, 'hi');
  assert.equal(setNote(b, 'hero', null).reveals[0].note, '');
  assert.deepEqual(removeReveal(b, 'hero').reveals, []);
});

test('counts: verdicts, open reveals and codes left', () => {
  let b = emptyBoard();
  assert.deepEqual(counts(b), { want: 0, maybe: 0, skip: 0, open: 0, codesLeft: 0 });
  assert.deepEqual(counts(undefined), { want: 0, maybe: 0, skip: 0, open: 0, codesLeft: 0 });
  b = addCode(addCode(b, 'AAAAAA'), 'BBBBBB');
  b = toggleUsed(b, 'AAAAAA');
  for (const n of ['A', 'B', 'C', 'D']) b = addReveal(b, `Hero ${n}`);
  b = setVerdict(setVerdict(setVerdict(b, 'hero-a', 'want'), 'hero-b', 'maybe'), 'hero-c', 'skip');
  assert.deepEqual(counts(b), { want: 1, maybe: 1, skip: 1, open: 1, codesLeft: 1 });
});
