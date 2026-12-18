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
