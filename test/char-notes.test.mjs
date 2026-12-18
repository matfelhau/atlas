import test from 'node:test';
import assert from 'node:assert/strict';
import { tierRows, firstPick, noteFor, writtenText } from '../src/charNotes.js';

test('only owned characters, highest tier first, then rarity and name', () => {
  const chars = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, rarity: id === 'a' ? 4 : 5 })).reverse();
  const owned = ['a', 'b', 'c', 'd'];
  const rows = tierRows(chars, owned, { d: 'B', e: 'S', missing: 'A' });
  assert.deepEqual(rows.map(r => r.tier), ['S', 'A', 'B', 'C', null]);
  assert.deepEqual(rows.map(r => r.chars.map(c => c.id)), [[], [], ['d'], [], ['b', 'c', 'a']]);
  assert.equal(firstPick(rows), 'd');
  assert.equal(firstPick(tierRows(chars, owned, {})), 'b');
  assert.equal(firstPick(tierRows(chars, [])), null);
});

test('only dated notes have a written date', () => {
  const at = new Date(2026, 11, 14).getTime();
  const n = { at, text: 'Keep' };
  assert.deepEqual(noteFor({ a: n }, 'a'), n);
  assert.equal(noteFor({}, 'a'), null);
  assert.equal(writtenText(at), 'Written 14 Dec');
  assert.equal(writtenText(null), '');
});

test('edits to sample rankings stay on the sample list', async () => {
  const { editCharNotes } = await import('../src/charNotes.js');
  const other = { tiers: { x: 'B' }, notes: {} };
  const state = { games: [{ id: 'g' }], charNotesDemo: 'g',
    charNotes: { g: { tiers: { a: 'S' }, notes: {} }, other } };
  const next = editCharNotes(state, 'g', { note: { char: 'b', text: 'Mine' } }, 123, true);
  assert.equal(next.charNotesDemo, 'g');
  assert.deepEqual(next.charNotes.g, { tiers: { a: 'S' }, notes: { b: { text: 'Mine', at: 123 } } });
  assert.deepEqual(next.charNotes.other, other);
  const second = editCharNotes(next, 'g', { tier: { char: 'b', tier: 'A' } }, 124, true);
  assert.equal(second.charNotes.g.notes.b.text, 'Mine');
  const reset = editCharNotes(second, 'g', { resetTiers: true }, 125, true);
  assert.deepEqual(reset.charNotes.g.tiers, {});
  assert.equal(reset.charNotesDemo, 'g');
  assert.deepEqual(reset.charNotes.other, other);
});

test('queued edits cannot cross between a sample and a personal roster', async () => {
  const { editCharNotes } = await import('../src/charNotes.js');
  for (const sample of [false, true]) {
    const current = { games: [{ id: 'g' }], charNotesDemo: sample ? 'g' : null,
      charNotes: { g: { tiers: { a: 'A' }, notes: {} } } };
    assert.equal(editCharNotes(current, 'g', { resetTiers: true }, 123, !sample), current);
  }
});
