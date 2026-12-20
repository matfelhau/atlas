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
  assert.match(html, /<button type="button" class="card r4"/);
  assert.match(html, /Asta/);
  assert.doesNotMatch(html, /href="#\/game\/hsr\/characters\/asta"/);
});

test('a Star Rail link with a dashed id finds the official name', async () => {
  const game = { id: 'hsr', name: 'Star Rail', features: ['characters', 'ranks'] };
  const html = await render('../../src/pages/Game.jsx', {
    game, tab: 'characters', item: 'march-7th', state: { owned: {}, sessions: [], settings: {} },
  });
  assert.match(html, /March 7th/);
  assert.doesNotMatch(html, /No characters match/);
});

test('character notes work with Star Rail names and portraits', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const html = await render('../../src/pages/CharacterNotes.jsx', {
    gameId: 'hsr', mod: gameModule('hsr'), owned: ['asta'], data: {},
  });
  assert.match(html, /Asta/);
  assert.match(html, /<img src="hsr\/avatars\/asta\.png"/);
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


// Star Rail-figurene vises som Genshin-kort: portrett, elementikon, sjeldenhetsfarge, grå når ikke eid.
const walkTree = (n) => !n?.props ? [] : [n, ...[].concat(n.props.children ?? []).flat(Infinity).flatMap(walkTree)];

test('Star Rail roster shows portrait cards like Genshin, not a plain list', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const mod = gameModule('hsr');
  const html = await render(page, { gameId: 'hsr', mod, owned: ['acheron'], wish: ['aglaea'], setOwned() {}, setWish() {} });
  assert.match(html, /<div class="cards">/);
  assert.doesNotMatch(html, /kv-row|Mark as owned/);
  assert.match(html, /class="card r5 owned"[^>]*aria-pressed="true"[^>]*aria-label="Acheron, Lightning Nihility, owned"/);
  assert.match(html, /aria-label="Aglaea, Lightning Remembrance, not owned, on wishlist"/);
  assert.match(html, /<img src="hsr\/avatars\/acheron\.png"/);
  assert.match(html, /<img class="card-el" src="hsr\/elements\/Lightning\.png" alt="Lightning"\/>/);
  assert.match(html, /Click a portrait to mark it owned/);
  // Elementfilteret har ikoner for alle sju elementene, og Cards/Table vises ikke uten detaljer.
  for (const [e] of mod.elements) assert.match(html, new RegExp(`<img src="hsr/elements/${e}.png" alt="${e}"/>`));
  assert.doesNotMatch(html, />Table</);
  // Navn med hardt mellomrom og mellomrom bak vises ryddet.
  assert.match(html, />March 7th: The Hunt</);
  assert.doesNotMatch(html, /Kafka </);
});

test('a Star Rail card without a portrait yet shows its first letter', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const html = await render(page, { gameId: 'hsr', mod: gameModule('hsr'), owned: [], query: 'hearthlorn', setOwned() {}, setWish() {} });
  assert.match(html, /<span class="card-initial" aria-hidden="true">H<\/span>/);
});

test('clicking a Star Rail card toggles owned, but not in Select mode; right-click keeps wishlist and pin', async () => {
  const { RosterEntries } = await import('../src/pages/Characters.jsx');
  const { gameModule } = await import('../src/games/index.js');
  const mod = gameModule('hsr');
  const acheron = mod.find('acheron');
  const calls = [];
  const tree = (mine, onCard = () => {}) => RosterEntries({
    gameId: 'hsr', mod, list: [acheron], have: new Set(mine ? ['acheron'] : []), wish: [], pins: {}, onCard,
    setOwned: (...a) => calls.push(['owned', ...a]), setWish: (ids) => calls.push(['wish', ids]), togglePin: (id) => calls.push(['pin', id]),
  });
  const card = (t) => walkTree(t).find((n) => n.type === 'button');
  card(tree(false)).props.onClick({ defaultPrevented: false });
  card(tree(true)).props.onClick({ defaultPrevented: false });
  assert.deepEqual(calls, [['owned', 'acheron', true], ['owned', 'acheron', false]]);
  // Valgmodus: Roster sin onCard stopper klikket, så eid endres ikke.
  const ev = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  card(tree(false, (e) => e.preventDefault())).props.onClick(ev);
  assert.equal(calls.length, 2);
  const previous = globalThis.window;
  let menu;
  globalThis.window = { dispatchEvent: (e) => { menu = e.detail; } };
  try {
    card(tree(false)).props.onContextMenu({ preventDefault() {}, stopPropagation() {} });
    assert.ok(menu.items.every((it) => !it.href && !it.sep));
    menu.run(menu.items.find((it) => it.id === 'wish'));
    menu.run(menu.items.find((it) => it.id === 'pin'));
    assert.deepEqual(calls.slice(2), [['wish', ['acheron']], ['pin', 'acheron']]);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('Star Rail cards without setOwned do not toggle anything on click', async () => {
  const { RosterEntries } = await import('../src/pages/Characters.jsx');
  const { gameModule } = await import('../src/games/index.js');
  const mod = gameModule('hsr');
  const tree = RosterEntries({ gameId: 'hsr', mod, list: [mod.find('acheron')], have: new Set(), wish: [] });
  walkTree(tree).find((n) => n.type === 'button').props.onClick({ defaultPrevented: false });
});
