// Angre fjerning av én karakter (Maya M56, idé #88): ren logikk og skjermleserteksten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { removalNotice, undoArgs } from '../src/undoRemove.js';
import { render } from './helpers/render.mjs';

// Etterligner setOwned(id, owned) mot en eid-liste.
const apply = (owned, [id, on]) => (on ? [...new Set([...owned, id])] : owned.filter((x) => x !== id));

test('the notice names the character', () => {
  assert.deepEqual(removalNotice('asta', 'Asta'), { id: 'asta', text: 'Asta removed from the collection' });
});

test('undo re-adds only that id and leaves the others untouched', () => {
  const owned = ['acheron', 'kafka'];
  const after = apply(owned, undoArgs(removalNotice('asta', 'Asta')));
  assert.deepEqual(after.sort(), ['acheron', 'asta', 'kafka']);
  assert.deepEqual(owned, ['acheron', 'kafka']);
});

test('undo works when the character is hidden by the Owned filter, and twice is harmless', () => {
  const notice = removalNotice('asta', 'Asta');
  const visible = ['kafka'].filter((id) => id !== notice.id); // Eid-filteret viser ikke Asta lenger
  const once = apply(visible, undoArgs(notice));
  assert.deepEqual(once, ['kafka', 'asta']);
  assert.deepEqual(apply(once, undoArgs(notice)), once);
});

test('the live region shows the name and an Undo button, and stays empty without a notice', async () => {
  const html = await render('../../src/pages/UndoNotice.jsx', { notice: removalNotice('asta', 'Asta'), onUndo() {} });
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Asta removed from the collection · /);
  assert.match(html, /<button type="button" class="btn small">Undo<\/button>/);
  const empty = await render('../../src/pages/UndoNotice.jsx', { notice: null });
  assert.match(empty, /aria-live="polite"/);
  assert.doesNotMatch(empty, /Undo/);
});

test('Star Rail card click reports a removal only when the character was owned', async () => {
  const { RosterEntries } = await import('../src/pages/Characters.jsx');
  const c = { id: 'asta', name: 'Asta', rarity: 4 };
  const run = (mine) => {
    const seen = [];
    const tree = RosterEntries({ gameId: 'hsr', mod: { portraits: true, characters: [c] }, list: [c], have: new Set(mine ? ['asta'] : []), setOwned() {}, wish: [], setWish() {}, pins: {}, togglePin() {}, onRemoved: (ch, name) => seen.push([ch.id, name]) });
    const card = [].concat(tree.props.children).flat(Infinity)[0];
    card.props.onClick({ defaultPrevented: false });
    return seen;
  };
  assert.deepEqual(run(true), [['asta', 'Asta']]);
  assert.deepEqual(run(false), []);
});
