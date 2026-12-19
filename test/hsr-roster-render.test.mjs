import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const c = { id: 'sample', name: 'Sample', element: 'Wind', path: 'Example', rarity: 5, icon: null };
const mod = { characters: [c], find: (id) => id === c.id ? c : null };
const props = { gameId: 'hsr', mod, owned: [], wish: ['other'], setOwned() {}, setWish() {} };
const page = '../../src/pages/Characters.jsx';

test('a roster without details offers ownership and wishlist actions even with Table saved', async () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => 'table' };
  try {
    const html = await render(page, props);
    assert.match(html, /Sample/);
    assert.match(html, /Mark as owned/);
    assert.match(html, /Add to wishlist/);
    assert.doesNotMatch(html, /<img|href=|Scan status|Friendship/);
    const selected = await render(page, { ...props, owned: [c.id], wish: [c.id] });
    assert.match(selected, /Mark as not owned/);
    assert.match(selected, /Remove from wishlist/);
    assert.match(await render(page, { ...props, query: 'missing' }), /No characters match/);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('buttons and context menu change only the chosen character without opening a detail page', async () => {
  const { RosterEntries } = await import('../src/pages/Characters.jsx');
  const calls = [];
  const rows = (mine, details = false) => RosterEntries({
    ...props, list: [c], have: new Set(mine ? [c.id] : []), wish: mine ? ['other', c.id] : ['other'],
    mod: details ? { ...mod, loadDetails: async () => ({}) } : mod,
    togglePin: (id) => calls.push(['pin', id]),
    setOwned: (...args) => calls.push(args), setWish: (ids) => calls.push(ids),
  });
  const walk = (n) => !n?.props ? [] : [n, ...[].concat(n.props.children ?? []).flat(Infinity).flatMap(walk)];
  const buttons = walk(rows(false)).filter((n) => n.type === 'button');
  buttons.find((b) => b.props.children === 'Mark as owned').props.onClick();
  buttons.find((b) => b.props.children === 'Add to wishlist').props.onClick();
  assert.deepEqual(calls, [[c.id, true], ['other', c.id]]);
  const previous = globalThis.window;
  let menu;
  globalThis.window = { dispatchEvent: (e) => { menu = e.detail; } };
  try {
    const open = (tree) => walk(tree).find((n) => n.props.onContextMenu).props.onContextMenu({ preventDefault() {}, stopPropagation() {} });
    open(rows(true));
    assert.ok(menu.items.every((it) => !it.href && !it.sep));
    for (const id of ['owned', 'wish', 'pin']) menu.run(menu.items.find((it) => it.id === id));
    assert.deepEqual(calls.slice(2), [[c.id, false], ['other'], ['pin', c.id]]);
    open(rows(false, true));
    assert.ok(menu.items.some((it) => it.id === 'open' && it.href.endsWith('/characters/sample')));
    assert.ok(menu.items.some((it) => it.id?.startsWith('tab:')));
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('detail-capable rosters keep character links and omit missing image sources', async () => {
  const html = await render(page, { ...props, gameId: 'example', mod: { ...mod, loadDetails: async () => ({}) } });
  assert.match(html, /href="#\/game\/example\/characters\/sample"/);
  assert.match(html, /Scan status/);
  assert.doesNotMatch(html, /<img/);
});

test('a direct Star Rail link stays on the roster instead of opening Genshin details', async () => {
  const game = { id: 'hsr', name: 'Star Rail', features: ['characters', 'ranks'] };
  const html = await render('../../src/pages/Game.jsx', {
    game, tab: 'characters', item: 'asta', state: { owned: {}, sessions: [], settings: {} },
  });
  assert.match(html, /Mark as owned/);
  assert.match(html, /Asta/);
});

test('a Star Rail link with a dashed id finds the official name', async () => {
  const game = { id: 'hsr', name: 'Star Rail', features: ['characters', 'ranks'] };
  const html = await render('../../src/pages/Game.jsx', {
    game, tab: 'characters', item: 'march-7th', state: { owned: {}, sessions: [], settings: {} },
  });
  assert.match(html, /March 7th/);
  assert.doesNotMatch(html, /No characters match/);
});

test('character notes work with Star Rail names and no portraits', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const html = await render('../../src/pages/CharacterNotes.jsx', {
    gameId: 'hsr', mod: gameModule('hsr'), owned: ['asta'], data: {},
  });
  assert.match(html, /Asta/);
  assert.doesNotMatch(html, /<img/);
});

test('row buttons do not bubble to the row click (no selection toggle)', async () => {
  const { RosterEntries } = await import('../src/pages/Characters.jsx');
  const c = { id: 'a', name: 'A', element: 'Pyro', rarity: 5 };
  const tree = RosterEntries({ gameId: 'hsr', mod: {}, list: [c], have: new Set(), setOwned() {}, wish: [], setWish() {}, pins: {}, togglePin() {}, onCard: () => assert.fail('row click') });
  const walk = (n) => !n?.props ? [] : [n, ...[].concat(n.props.children ?? []).flat(Infinity).flatMap(walk)];
  const btns = walk(tree).filter((n) => n.type === 'button');
  assert.ok(btns.length >= 1);
  for (const b of btns) { let stopped = false; b.props.onClick({ stopPropagation: () => { stopped = true; } }); assert.ok(stopped); }
});

