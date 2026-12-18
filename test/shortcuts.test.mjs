import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHORTCUTS, GROUP_ORDER, shortcut, matchesShortcut, isTypingTarget, groupedShortcuts, shortcutsAsText, keysLabel } from '../src/shortcuts.js';
import { isSearchKey } from '../src/nav.js';
import { switchKey } from '../src/character.js';

const ev = (key, o = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: { tagName: 'BODY' }, ...o });
const input = { tagName: 'INPUT', type: 'text' };

test('registry ids are unique and every entry is complete', () => {
  assert.equal(new Set(SHORTCUTS.map((s) => s.id)).size, SHORTCUTS.length);
  for (const s of SHORTCUTS) {
    assert.ok(s.label && s.group && s.keys.length, s.id);
    assert.ok(s.native || s.spec, `${s.id} needs a spec or native`);
    assert.ok(GROUP_ORDER.includes(s.group), `${s.id} group listed`);
  }
});

test('search matches Ctrl+K and Cmd+K, also while typing, but not plain or shifted k', () => {
  assert.ok(matchesShortcut('search', ev('k', { ctrlKey: true })));
  assert.ok(matchesShortcut('search', ev('K', { metaKey: true })));
  assert.ok(matchesShortcut('search', ev('k', { ctrlKey: true, target: input })));
  assert.ok(!matchesShortcut('search', ev('k')));
  assert.ok(!matchesShortcut('search', ev('k', { ctrlKey: true, shiftKey: true })));
  assert.ok(!matchesShortcut('search', ev('k', { ctrlKey: true, altKey: true })));
  assert.ok(isSearchKey(ev('k', { ctrlKey: true })));
  assert.ok(!isSearchKey(null));
});

test('? works with or without Shift but never while typing', () => {
  assert.ok(matchesShortcut('help', ev('?', { shiftKey: true })));
  assert.ok(matchesShortcut('help', ev('?')));
  assert.ok(!matchesShortcut('help', ev('?', { shiftKey: true, target: input })));
  assert.ok(!matchesShortcut('help', ev('?', { shiftKey: true, target: { tagName: 'TEXTAREA' } })));
  assert.ok(!matchesShortcut('help', ev('?', { shiftKey: true, target: { tagName: 'DIV', isContentEditable: true } })));
  assert.ok(!matchesShortcut('help', ev('?', { ctrlKey: true })));
});

test('isTypingTarget: text fields yes, buttons and checkboxes no', () => {
  assert.ok(isTypingTarget({ tagName: 'input' }));
  assert.ok(isTypingTarget({ tagName: 'INPUT', type: 'search' }));
  assert.ok(isTypingTarget({ tagName: 'SELECT' }));
  assert.ok(!isTypingTarget({ tagName: 'INPUT', type: 'checkbox' }));
  assert.ok(!isTypingTarget({ tagName: 'INPUT', type: 'button' }));
  assert.ok(!isTypingTarget({ tagName: 'BUTTON' }));
  assert.ok(!isTypingTarget(null));
});

test('back/forward need Alt and nothing else', () => {
  assert.ok(matchesShortcut('back', ev('ArrowLeft', { altKey: true })));
  assert.ok(matchesShortcut('forward', ev('ArrowRight', { altKey: true })));
  assert.ok(!matchesShortcut('back', ev('ArrowLeft')));
  assert.ok(!matchesShortcut('back', ev('ArrowLeft', { altKey: true, ctrlKey: true })));
  assert.ok(!matchesShortcut('back', ev('ArrowRight', { altKey: true })));
});

test('character switching keeps its old rules', () => {
  assert.equal(switchKey(ev('ArrowLeft')), -1);
  assert.equal(switchKey(ev('ArrowRight')), 1);
  assert.equal(switchKey(ev('ArrowRight'), true), 0);
  assert.equal(switchKey(ev('ArrowRight', { target: input })), 0);
  assert.equal(switchKey(ev('ArrowRight', { altKey: true })), 0);
  assert.equal(switchKey(ev('ArrowRight', { shiftKey: true })), 0);
  assert.equal(switchKey(ev('a')), 0);
});

test('unknown id and missing event never match', () => {
  assert.ok(!matchesShortcut('nope', ev('k')));
  assert.ok(!matchesShortcut('search', null));
  assert.ok(!matchesShortcut('menu', ev('F10', { shiftKey: true })), 'native entries have no spec');
  assert.equal(shortcut('nope'), null);
});

test('groups come in fixed order and hold every shortcut once', () => {
  const g = groupedShortcuts();
  assert.deepEqual(g.map((x) => x.group), GROUP_ORDER.filter((n) => SHORTCUTS.some((s) => s.group === n)));
  assert.equal(g.flatMap((x) => x.items).length, SHORTCUTS.length);
  const odd = groupedShortcuts([{ id: 'x', group: 'Zed', label: 'X', keys: ['X'] }, { id: 'y', group: 'General', label: 'Y', keys: ['Y'] }]);
  assert.deepEqual(odd.map((x) => x.group), ['General', 'Zed']);
  assert.deepEqual(groupedShortcuts([]), []);
});

test('text export lists every label with its keys', () => {
  const t = shortcutsAsText();
  for (const s of SHORTCUTS) assert.ok(t.includes(s.label) && t.includes(keysLabel(s)), s.id);
  assert.ok(t.startsWith('General'));
});
