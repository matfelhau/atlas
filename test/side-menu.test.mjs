import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedExcept, closedFor, menuModel, toggleSection, menuMaxHeight, scrollToShow, MENU_BREAK, menuWidth, pickerLabel, pickerNext } from '../src/sideMenu.js';
import { readFileSync } from 'node:fs';
import { menuFor } from '../src/workspace.js';

const game = { id: 'g', genre: 'gacha' };
const menu = menuFor(game, ['characters', 'teams', 'gear'], { characters: 3 });
const sec = (m, k) => m.sections.find((s) => s.key === k);

test('closedFor applies the same rules as electron/sidemenu.cjs (invalid ids, duplicates, too many keys give [])', async () => {
  const { closedOk } = (await import('../electron/sidemenu.cjs')).default;
  const many = Array.from({ length: 13 }, (_, i) => `s${i}`);
  for (const keys of [['account', '../x'], ['account', 'account'], ['Account'], [''], ['a'.repeat(31)], many]) {
    assert.equal(closedOk({ g: keys }), false, 'main refuses it');
    assert.deepEqual(closedFor({ g: keys }, 'g'), [], JSON.stringify(keys));
  }
  assert.deepEqual(closedFor({ g: [] }, 'g'), []);
  assert.deepEqual(closedFor({ g: ['account', 'pulls'] }, 'g'), ['account', 'pulls']);
});

test('closedFor reads a valid map and gives [] otherwise', () => {
  assert.deepEqual(closedFor({ g: ['play', 'account'] }, 'g'), ['play', 'account']);
  assert.deepEqual(closedFor({ g: ['play'] }, 'other'), []);
  for (const bad of [undefined, null, 'x', 5, []]) assert.deepEqual(closedFor(bad, 'g'), []);
  assert.deepEqual(closedFor({ g: 'play' }, 'g'), []);
  assert.deepEqual(closedFor({ g: ['play', 3] }, 'g'), [], 'any non-string entry makes the list invalid');
});

test('menuModel: nothing closed shows everything', () => {
  const m = menuModel(menu, { current: 'characters' });
  assert.ok(menu.length >= 2);
  for (const s of m.sections) { assert.equal(s.open, true); assert.equal(s.shown, s.items); }
  assert.deepEqual(m.sections.map((s) => s.key), menu.map((s) => s.key));
});

test('menuModel: closed sections', () => {
  const key = menu[1].key;
  const other = menu[1].items[0].key;
  const closedNo = menuModel(menu, { current: 'nope', closed: [key] });
  assert.equal(sec(closedNo, key).open, false);
  assert.deepEqual(sec(closedNo, key).shown, []);
  assert.equal(sec(closedNo, key).pages, menu[1].items.length);
  const closedOn = menuModel(menu, { current: other, closed: [key] });
  assert.deepEqual(sec(closedOn, key).shown.map((i) => i.key), [other]);
  assert.equal(sec(closedOn, key).shown[0].on, true);
  assert.deepEqual(closedOn.active, { section: key, item: other });
});

test('menuModel: external items are never on, active is null when unknown or empty', () => {
  const ext = [{ key: 's', label: 'S', items: [{ key: 'x', label: 'X', href: 'https://e', external: true }] }];
  const m = menuModel(ext, { current: 'x' });
  assert.equal(m.sections[0].items[0].on, false);
  assert.equal(m.active, null);
  assert.equal(menuModel(menu, { current: 'unknown' }).active, null);
  assert.deepEqual(menuModel([]), { sections: [], active: null });
  assert.deepEqual(menuModel(undefined), { sections: [], active: null });
});

test('menuModel passes extra item fields through', () => {
  const m = menuModel([{ key: 's', label: 'S', items: [{ key: 'a', label: 'A', href: '#', icon: 'star', count: 2 }] }], { current: 'a' });
  assert.equal(m.sections[0].items[0].icon, 'star');
  assert.equal(m.sections[0].items[0].count, 2);
});

test('toggleSection closes, opens, keeps menu order and drops unknown keys', () => {
  const keys = menu.map((s) => s.key);
  assert.deepEqual(toggleSection(menu, [], keys[1]), [keys[1]]);
  assert.deepEqual(toggleSection(menu, [keys[1]], keys[0]), [keys[0], keys[1]]);
  assert.deepEqual(toggleSection(menu, [keys[1], keys[0]], keys[1]), [keys[0]]);
  assert.deepEqual(toggleSection(menu, ['gone', keys[0]], keys[1]), [keys[0], keys[1]]);
  assert.deepEqual(toggleSection(menu, ['gone', keys[0]], 'unknown'), [keys[0]]);
  assert.deepEqual(toggleSection([], ['a'], 'a'), []);
});

test('menuMaxHeight keeps a gap and a floor', () => {
  assert.equal(menuMaxHeight({ viewport: 532, top: 278 }), 242);
  assert.equal(menuMaxHeight({ viewport: 200, top: 190 }), 120);
  assert.equal(menuMaxHeight({ viewport: NaN, top: 10 }), 120);
  assert.equal(menuMaxHeight({}), 120);
  assert.equal(menuMaxHeight({ viewport: 500.9, top: 100, pad: 20, min: 50 }), 380);
});

test('scrollToShow', () => {
  assert.equal(scrollToShow({ scrollTop: 100, height: 200, itemTop: 40, itemHeight: 30 }), 40);
  assert.equal(scrollToShow({ scrollTop: 0, height: 200, itemTop: 250, itemHeight: 30 }), 80);
  assert.equal(scrollToShow({ scrollTop: 50, height: 200, itemTop: 100, itemHeight: 30 }), 50);
  assert.equal(scrollToShow({ scrollTop: 0, height: 200, itemTop: NaN, itemHeight: 30 }), 0);
});

// Spec 208: the picker in small windows.
const { default: genshinGame } = await import('../electron/games/genshin.cjs');
const genshin = menuFor({ id: 'genshin', genre: 'gacha', pulls: { banners: [] } }, genshinGame.features);

test('menuWidth: narrow only below the limit, wide for anything that is not a number', () => {
  assert.equal(MENU_BREAK, 1000);
  assert.equal(menuWidth(999), 'narrow');
  assert.equal(menuWidth(860), 'narrow');
  assert.equal(menuWidth(1000), 'wide');
  assert.equal(menuWidth(1280), 'wide');
  for (const bad of [NaN, undefined, null, '900', -Infinity]) assert.equal(menuWidth(bad), 'wide', String(bad));
  assert.equal(menuWidth(700, 600), 'wide');
  assert.equal(menuWidth(599, 600), 'narrow');
});

test('pickerLabel names the active section and page, else Menu', () => {
  assert.deepEqual(pickerLabel(menuModel(genshin, { current: 'gear' })), { section: 'Account', page: 'Gear' });
  assert.deepEqual(pickerLabel(menuModel(genshin, { current: 'gear', closed: ['account'] })), { section: 'Account', page: 'Gear' });
  const none = { section: '', page: 'Menu' };
  assert.deepEqual(pickerLabel(menuModel(genshin, { current: 'nope' })), none);
  assert.deepEqual(pickerLabel(menuModel([], { current: 'gear' })), none);
  const external = [{ key: 's', label: 'S', items: [{ key: 'x', label: 'X', href: 'https://e', external: true }] }];
  assert.deepEqual(pickerLabel(menuModel(external, { current: 'x' })), none);
  assert.deepEqual(pickerLabel(undefined), none);
});

test('pickerNext: every event', () => {
  const cases = [
    [false, 'toggle', true, 'active'], [true, 'toggle', false, 'button'],
    [true, 'escape', false, 'button'], [false, 'escape', false, null],
    [true, 'navigate', false, 'button'], [true, 'outside', false, null], [true, 'blur', false, null],
    [true, 'route', false, null], [true, 'wide', false, null],
    [true, 'nope', true, null], [false, 'nope', false, null],
  ];
  for (const [from, event, open, focus] of cases) assert.deepEqual(pickerNext(from, event), { open, focus }, `${from} ${event}`);
});

test('one model for both widths (M41): same input, same result, closed sections survive a toggle', () => {
  const state = { current: 'gear', closed: ['play', 'progress'] };
  assert.deepEqual(menuModel(genshin, state), menuModel(genshin, state));
  assert.deepEqual(genshin.map((s) => s.key), ['play', 'account', 'pulls', 'progress']);
  const after = menuModel(genshin, { current: 'gear', closed: toggleSection(genshin, state.closed, 'play') });
  assert.equal(sec(after, 'play').open, true);
  assert.equal(sec(after, 'progress').open, false);
  assert.equal(menuModel.length, 1, 'only the menu is a required argument, there is no width');
});

test('the side menu has no media query: the width is decided by menuWidth alone', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const line of css.split('\n').filter((l) => l.includes('@media'))) assert.doesNotMatch(line, /\.ws(-menu|-sec|-label)?[ .:{>,]/, line);
});

// Spec 241
test('closedExcept: only the section of the page is open, and a flip opens or closes one', () => {
  const m = [{ key: 'play', items: [{ key: 'overview' }, { key: 'plan', external: true }] }, { key: 'account', items: [{ key: 'gear' }] }, { key: 'progress', items: [{ key: 'plan' }] }];
  assert.deepEqual(closedExcept(m, 'gear'), ['play', 'progress']);
  assert.deepEqual(closedExcept(m, 'plan'), ['play', 'account'], 'an external link does not own the page');
  assert.deepEqual(closedExcept(m, 'gear', ['play']), ['progress'], 'opened by hand');
  assert.deepEqual(closedExcept(m, 'gear', ['account']), ['play', 'account', 'progress'], 'closed by hand');
  assert.deepEqual(closedExcept(m, 'gone'), ['account', 'progress'], 'unknown page: the first section');
  assert.deepEqual(closedExcept(m, 'gear', null), ['play', 'progress']);
  assert.deepEqual(closedExcept([], 'gear'), []);
  assert.deepEqual(closedExcept(null, 'gear'), []);
});
