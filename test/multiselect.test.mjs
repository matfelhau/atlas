import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggle, pickRange, bulkState, applyOwned, applyWish, wishPlan, buildsText, resultText, EXPORT_MAX } from '../src/multiselect.js';

test('toggle adds and removes and returns a new array', () => {
  const a = ['x'];
  assert.deepEqual(toggle(a, 'y'), ['x', 'y']);
  assert.deepEqual(toggle(a, 'x'), []);
  assert.deepEqual(a, ['x']);
});

test('pickRange works in both directions and keeps the old picks', () => {
  const list = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(pickRange(['a'], list, 'a', 'c'), ['a', 'b', 'c']);
  assert.deepEqual(pickRange(['e'], list, 'd', 'b'), ['e', 'b', 'c', 'd']);
  assert.deepEqual(pickRange([], list, 'c', 'c'), ['c']);
});

test('pickRange with an unknown start toggles the target', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(pickRange([], list, 'zz', 'b'), ['b']);
  assert.deepEqual(pickRange(['b'], list, 'zz', 'b'), []);
});

test('bulkState: empty, all owned, mixed, all wished', () => {
  assert.deepEqual(bulkState([], ['a'], ['a']), { allOwned: false, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], ['a', 'b', 'c'], []), { allOwned: true, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], ['a'], ['a']), { allOwned: false, allWished: false });
  assert.deepEqual(bulkState(['a', 'b'], [], ['a', 'b']), { allOwned: false, allWished: true });
});

test('applyOwned adds only the missing ids', () => {
  const r = applyOwned(['a'], ['a', 'b', 'c']);
  assert.deepEqual(r, { ids: ['a', 'b', 'c'], added: ['b', 'c'], removed: [] });
});

test('applyOwned removes all when all are owned', () => {
  const r = applyOwned(['a', 'b', 'z'], ['a', 'b']);
  assert.deepEqual(r, { ids: ['z'], added: [], removed: ['a', 'b'] });
  assert.deepEqual(applyOwned(['a'], []), { ids: ['a'], added: [], removed: [] });
});

test('applyWish skips owned and already wished, in order', () => {
  const r = applyWish(['w'], ['o', 'w', 'n1', 'n2'], ['o']);
  assert.deepEqual(r.ids, ['w', 'n1', 'n2']);
  assert.deepEqual(r.added, ['n1', 'n2']);
  assert.deepEqual(r.skipped, ['o']);
  assert.equal(r.full, false);
});

test('applyWish stops at the limit with full true', () => {
  const wish = Array.from({ length: 49 }, (_, i) => `w${i}`);
  const r = applyWish(wish, ['a', 'b', 'c'], []);
  assert.equal(r.ids.length, 50);
  assert.deepEqual(r.added, ['a']);
  assert.equal(r.full, true);
  assert.equal(applyWish(wish, ['a'], []).full, false);
  assert.equal(applyWish(Array.from({ length: 50 }, (_, i) => `w${i}`), ['a'], []).full, true);
  assert.equal(applyWish([], ['a', 'b', 'c'], [], 2).ids.length, 2);
});

test('applyWish removes all when all are wished', () => {
  const r = applyWish(['a', 'b', 'c'], ['a', 'b'], []);
  assert.deepEqual(r.ids, ['c']);
  assert.deepEqual(r.removed, ['a', 'b']);
  assert.deepEqual(r.added, []);
});

test('buildsText: full build, no weapon, no build', () => {
  const chars = [{ id: 'f', name: 'Furina' }, { id: 'n', name: 'Navia' }, { id: 'x', name: 'Xiangling' }];
  const rows = [
    { id: 'f', level: 90, cons: 2, talents: [9, 9, 10], weapon: 'Splendor of Tranquil Waters', refinement: 1 },
    { id: 'n', level: 80, cons: 0, talents: null, weapon: null, refinement: null },
  ];
  assert.equal(buildsText(['f', 'n', 'x'], chars, rows), [
    'Furina: Lv. 90, C2, talents 9/9/10, Splendor of Tranquil Waters R1',
    'Navia: Lv. 80, C0',
    'Xiangling: Unknown',
  ].join('\n'));
  assert.equal(buildsText([], chars, rows), '');
});

test('resultText gives every line', () => {
  assert.equal(resultText('wish', { added: ['a', 'b'], skipped: [], full: false }), '2 added to wishlist');
  assert.equal(resultText('wish', { added: ['a'], skipped: ['b'], full: false }), '1 added to wishlist. 1 already owned.');
  assert.equal(resultText('wish', { added: [], skipped: [], full: true }), 'Wishlist is full (50). 0 added.');
  assert.equal(resultText('unwish', { removed: ['a', 'b', 'c'] }), '3 removed from wishlist');
  assert.equal(resultText('owned', { added: ['a'] }), '1 marked as owned');
  assert.equal(resultText('unowned', { removed: ['a', 'b'] }), '2 marked as not owned');
  assert.equal(resultText('builds'), 'Builds copied');
  assert.equal(resultText('nope'), '');
  assert.equal(EXPORT_MAX, 40);
});

test('startState: select and the scan modes open the grid with an empty search', async () => {
  const { startState } = await import('../src/multiselect.js');
  assert.deepEqual(startState('select'), { query: '', mode: null, selecting: true });
  assert.deepEqual(startState('scan-status'), { query: '', mode: 'scan', selecting: false });
  assert.deepEqual(startState('friendship'), { query: '', mode: 'friendship', selecting: false });
  assert.deepEqual(startState('Furina'), { query: 'Furina', mode: null, selecting: false });
  assert.deepEqual(startState(), { query: '', mode: null, selecting: false });
  assert.deepEqual(startState(5), { query: '', mode: null, selecting: false });
});

// --- Review fixes (demo flows, unknown scan values, export feedback) ---
import { createRequire } from 'node:module';
import { ownedWrites, exportText } from '../src/multiselect.js';
import { rosterRows } from '../src/roster.js';
const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');

// Renderer-siden av eid-knappen: bruker ownedWrites, og main lagrer hvert kall med changeOwned.
function bulkOwned(stored, sel, demoOn = true) {
  const shown = demo.activity({ owned: stored ? { genshin: stored } : {}, sessions: [] }, demoOn, [], null).owned.genshin || [];
  const w = ownedWrites(shown, sel);
  let next = stored;
  for (const id of w.ids) next = demo.changeOwned(next, id, w.value);
  return next;
}

test('demo: marking Furina (shown as owned) and Amber as owned stores both and flips the button', () => {
  const stored = bulkOwned(undefined, ['furina', 'amber']);
  assert.deepEqual(stored.sort(), ['amber', 'furina']);
  // reload: the stored list now replaces the demo roster
  const shown = demo.activity({ owned: { genshin: stored }, sessions: [] }, true, [], null).owned.genshin;
  assert.equal(bulkState(['furina', 'amber'], shown, []).allOwned, true);
  assert.equal(ownedWrites(shown, ['furina', 'amber']).value, false);
});

test('demo: ownedWrites unmarks all when every pick is owned, and sends every pick when marking', () => {
  assert.deepEqual(ownedWrites(['a', 'b'], ['a', 'b']), { value: false, ids: ['a', 'b'] });
  const w = ownedWrites(['a'], ['a', 'b']);
  assert.equal(w.value, true);
  assert.deepEqual(w.ids, ['a', 'b']);
});

test('demo: successive wishlist actions only ever store the picked characters, also after reload', () => {
  let stored = [];
  const shownOf = () => demo.withDemoLists({ wishlist: { genshin: stored } }, true).wishlist.genshin;
  const act = (sel) => {
    const shown = shownOf();
    const r = applyWish(shown, sel, []);
    stored = demo.storeWishlist(r.ids, stored, 'genshin', true);
  };
  act(['furina']);
  assert.deepEqual(stored, ['furina']);
  act(['amber']);
  assert.deepEqual(stored, ['furina', 'amber']);
  act(['kaeya']);
  assert.deepEqual(stored, ['furina', 'amber', 'kaeya']);
  assert.deepEqual(shownOf(), stored, 'reload shows the same list');
  for (const id of demo.WISHLIST) assert.ok(!stored.includes(id));
});

test('HP-only scans keep level and constellation unknown in copied text', () => {
  const chars = [{ id: 'f', name: 'Furina' }, { id: 'n', name: 'Navia' }];
  // what mergeBuilds gives for a scan that read only HP: defaults 1 and 0, cover says nothing else was read
  const builds = {
    1: { level: 1, cons: 0, stats: { hp: 1234 }, cover: { attributes: false, cons: false, talents: false } },
    2: { level: 80, cons: 0, cover: { attributes: true, cons: true, talents: false } },
  };
  const rows = rosterRows(chars, builds, { enkaOf: (c) => (c.id === 'f' ? 1 : 2) });
  assert.equal(rows[0].level, null);
  assert.equal(rows[0].cons, null);
  assert.equal(rows[1].cons, 0);
  assert.equal(buildsText(['f', 'n'], chars, rows), 'Furina: Unknown\nNavia: Lv. 80, C0');
});

test('exportText: success, clipped, offscreen, canceled and failure', () => {
  assert.equal(exportText({ saved: true }), 'Image saved');
  assert.match(exportText({ saved: true, clipped: true }), /only the visible part/);
  assert.match(exportText({ saved: false, reason: 'offscreen' }), /outside the window/);
  assert.equal(exportText({ saved: false, reason: 'canceled' }), '');
  assert.match(exportText(null), /Could not export/);
});

// Maya M29: the selection survives a search; the bar says how many picked cards the filters hide.
import { hiddenCount, selectedText } from '../src/multiselect.js';
test('M29: selecting Amber and Furina, then searching Amber, shows one hidden; clearing the search hides the note', () => {
  const sel = ['amber', 'furina'];
  const searched = ['amber'];
  assert.equal(hiddenCount(sel, searched), 1);
  assert.equal(selectedText(sel.length, hiddenCount(sel, searched)), '2 selected · 1 hidden by filters');
  const all = ['amber', 'furina', 'nahida'];
  assert.equal(hiddenCount(sel, all), 0);
  assert.equal(selectedText(sel.length, hiddenCount(sel, all)), '2 selected');
  assert.deepEqual(sel, ['amber', 'furina'], 'both stay selected');
  // The action still applies to both picks, with no extra dialog.
  assert.deepEqual(applyOwned(['amber', 'furina', 'nahida'], sel), applyOwned(['amber', 'furina', 'nahida'], ['amber', 'furina']));
  assert.equal(hiddenCount([], searched), 0);
});

import { sheetLayout, sheetAvailHeight, sheetAvailFromRects } from '../src/sheetLayout.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { fitRect } = require('../electron/capture.cjs');

test('40 picked fit in an 860 x 560 window without clipping', () => {
  // Ark-bredde i et 860 px bredt vindu (etter rail, sidemeny og sidemarg) og vinduets høyde minus litt luft.
  for (const width of [480, 540, 620, 780]) {
    const l = sheetLayout({ width, height: 560 - 16 }, 40);
    assert.equal(l.rows, 4);
    assert.ok(l.fits, `width ${width}: ${l.width}x${l.height}`);
    assert.ok(l.height <= 544 && l.width <= width);
    // Det som fanges (arket øverst i vinduet) er ikke klippet av fitRect.
    const r = fitRect({ x: 20, y: 0, width: l.width, height: l.height }, { width: 860, height: 560 });
    assert.equal(r.clipped, false);
    assert.equal(r.height, l.height);
  }
});
test('sheetLayout shrinks cards by height when the window is short, and caps them when it is big', () => {
  const short = sheetLayout({ width: 780, height: 400 }, 40);
  const tall = sheetLayout({ width: 780, height: 900 }, 40);
  assert.ok(short.cell < tall.cell);
  assert.ok(short.height <= 400);
  assert.equal(tall.cell, 67); // bredden: (780 - 32 - 72) / 10 rundet ned
  assert.equal(sheetLayout({ width: 1280, height: 1000 }, 3).cell <= 100, true);
});

test('wishlist: consecutive edits in demo mode before the first reply never store demo characters', async () => {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit } = await import('../src/wishlistSync.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-'));
  const store = new Store(dir);
  const gameIds = ['genshin'];
  // Det vinduet ser (slik main bygger state): demo-lista når brukeren ikke har egen.
  const view = demo.withDemoLists(store.data, true);
  let state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
  assert.deepEqual(state.wishlist.genshin, demo.WISHLIST);
  // Legg til Amber, og fjern henne igjen, før noe IPC-svar har kommet.
  const calls = [];
  const edit = (ids) => { const e = wishlistEdit(state, 'genshin', ids); state = e.state; calls.push({ ids, shown: e.shownDemo }); };
  edit([...state.wishlist.genshin, 'amber']);
  edit(state.wishlist.genshin.filter((id) => id !== 'amber'));
  // Main behandler kallene i rekkefølge; svarene er forsinket, så vinduet har ikke fått ny state mellom.
  for (const c of calls) {
    assert.ok(demo.saveWishlist(store.data, gameIds, 'genshin', c.ids, true, c.shown));
    store.flush();
    const mid = new Store(dir).data.wishlist.genshin;
    for (const id of demo.WISHLIST) assert.ok(!mid.includes(id), `demo character ${id} leaked`);
  }
  // Åpne på nytt fra disk, også med demo av.
  const reopened = new Store(dir);
  assert.deepEqual(reopened.data.wishlist.genshin, []);
  assert.deepEqual(demo.withDemoLists(reopened.data, false).wishlist.genshin || [], []);
});

test('wishlist: a real list the window has already received keeps demo characters the user picked on purpose', () => {
  const demo = require('../electron/demo.cjs');
  const data = { wishlist: { genshin: ['amber'] } };
  assert.ok(demo.saveWishlist(data, ['genshin'], 'genshin', ['amber', 'neuvillette'], true, false));
  assert.deepEqual(data.wishlist.genshin, ['amber', 'neuvillette']);
  // Gammel oppførsel uten flagg: bare tom lagret liste regnes som demo-visning.
  const d2 = { wishlist: {} };
  demo.saveWishlist(d2, ['genshin'], 'genshin', ['neuvillette', 'mavuika', 'amber'], true);
  assert.deepEqual(d2.wishlist.genshin, ['amber']);
});

test('sheet is sized against the content area, not the whole window (860 x 560 and 1400 x 560)', () => {
  const top = 52; // tittellinje/topplinje over innholdsområdet
  assert.equal(sheetAvailHeight(560, top, 16), 492);
  for (const [win, width] of [[{ width: 860, height: 560 }, 620], [{ width: 1400, height: 560 }, 1100]]) {
    const avail = sheetAvailHeight(win.height, top, 16);
    const l = sheetLayout({ width, height: avail }, 40);
    assert.equal(l.rows, 4);
    assert.ok(l.fits && l.height <= avail, `${win.width}: ${l.height} vs ${avail}`);
    const r = fitRect({ x: 20, y: top, width: l.width, height: l.height }, win);
    assert.equal(r.clipped, false);
    assert.equal(r.height, l.height);
  }
  // Mot hele vinduet (gammel regning) ville 1400 x 560 gi 551 px høyde mot 492 tilgjengelig.
  const old = sheetLayout({ width: 1400, height: 560 - 16 }, 40);
  assert.ok(old.height > sheetAvailHeight(560, top, 16));
});
test('sheet that cannot fit even at the smallest card size reports clipped', () => {
  const avail = sheetAvailHeight(300, 52, 16); // 232
  const l = sheetLayout({ width: 1100, height: avail }, 40);
  assert.equal(l.fits, false);
  assert.ok(l.height > avail);
  assert.equal(fitRect({ x: 20, y: 52, width: l.width, height: l.height }, { width: 1400, height: 300 }).clipped, true);
  assert.equal(sheetAvailHeight(10, 52, 16), 0);
});

test('wishlist intent: Amber picked together with demo Neuvillette persists both, also after reload', async () => {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit } = await import('../src/wishlistSync.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-intent-'));
  const store = new Store(dir);
  const view = demo.withDemoLists(store.data, true);
  const state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
  // Flervalg: Amber og Neuvillette (vises allerede fra demo-lista) -> "Add to wishlist".
  const picked = ['amber', 'neuvillette'];
  const r = applyWish(state.wishlist.genshin, picked, []);
  const e = wishlistEdit(state, 'genshin', r.ids, picked.filter((id) => r.ids.includes(id)));
  assert.ok(demo.saveWishlist(store.data, ['genshin'], 'genshin', r.ids, true, e.shownDemo, e.delta));
  store.flush();
  const stored = new Store(dir).data.wishlist.genshin;
  assert.deepEqual([...stored].sort(), ['amber', 'neuvillette'], 'mavuika (not picked) is not stored');
});

test('wishlist intent: rapid add/remove with delayed IPC never stores unselected demo ids', async () => {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit } = await import('../src/wishlistSync.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-rapid-'));
  const store = new Store(dir);
  const view = demo.withDemoLists(store.data, true);
  let state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
  const calls = [];
  const edit = (ids, picked) => { const e = wishlistEdit(state, 'genshin', ids, picked); state = e.state; calls.push(e); };
  edit([...state.wishlist.genshin, 'amber']);
  edit([...state.wishlist.genshin, 'kaeya']);
  edit(state.wishlist.genshin.filter((id) => id !== 'amber'));
  for (const c of calls) {
    demo.saveWishlist(store.data, ['genshin'], 'genshin', state.wishlist.genshin, true, c.shownDemo, c.delta);
    store.flush();
    for (const id of demo.WISHLIST) assert.ok(!new Store(dir).data.wishlist.genshin.includes(id), `leaked ${id}`);
  }
  assert.deepEqual(new Store(dir).data.wishlist.genshin, ['kaeya']);
});

test('wishlist intent: removing from the demo view leaves the real list alone; delta applies on the real list', () => {
  const W = require('../electron/wishlist.cjs');
  const demo = require('../electron/demo.cjs');
  const data = { wishlist: { genshin: ['amber'] } };
  demo.saveWishlist(data, ['genshin'], 'genshin', [], true, true, { add: [], remove: ['neuvillette'] });
  assert.deepEqual(data.wishlist.genshin, ['amber']);
  assert.deepEqual(W.applyWishDelta(['a', 'b'], { add: ['b', 'c', 'x'], remove: ['a', 'x'] }), ['b', 'c']);
  assert.deepEqual(W.applyWishDelta(Array.from({ length: 50 }, (_, i) => 'c' + i), { add: ['z'], remove: [] }).length, 50);
  assert.equal(W.cleanDelta('nope'), null);
  assert.equal(demo.saveWishlist({}, ['genshin'], 'hsr', [], true, false, { add: ['a'], remove: [] }), false);
});

test('sheet avail height is measured from the sheet\'s own top, not .main (top 0, header inside)', () => {
  // 1400 x 560: .main starts at 0, the sheet sits ~68px below it.
  const avail = sheetAvailFromRects(68, 560, 560);
  assert.equal(avail, 492);
  const l = sheetLayout({ width: 1100, height: avail }, 40);
  assert.ok(l.fits && l.height <= 492);
  assert.equal(fitRect({ x: 20, y: 68, width: l.width, height: l.height }, { width: 1400, height: 560 }).clipped, false);
  // Measuring from .main's top (0) overestimates: 560 vs the real 492.
  assert.equal(sheetAvailFromRects(0, 560, 560), 560);
  const wrong = sheetLayout({ width: 1100, height: 560 }, 40);
  assert.equal(fitRect({ x: 20, y: 68, width: wrong.width, height: 560 }, { width: 1400, height: 560 }).clipped, true);
  // Scroll parent shorter than the window, and too-small windows clip.
  assert.equal(sheetAvailFromRects(68, 500, 560), 432);
  const tiny = sheetLayout({ width: 1100, height: sheetAvailFromRects(68, 300, 300) }, 40);
  assert.equal(tiny.fits, false);
  assert.equal(fitRect({ x: 20, y: 68, width: tiny.width, height: tiny.height }, { width: 1400, height: 300 }).clipped, true);
  assert.equal(sheetAvailFromRects(500, 300, 300), 0);
});

test('sheetLayout height matches the real CSS: 40 cards at 1400 x 560 need 499.2px of 492, so the cell shrinks and nothing clips', () => {
  // CSS: .widget 2 + 30 padding, .w-head 26 + 10, .card-name 12px * 1.4 + 15 = 31.8, gap 8.
  const css = (cell, rows) => 2 + 30 + 36 + rows * (cell + 12 * 1.4 + 7 + 8) + (rows - 1) * 8;
  assert.equal(Math.round(css(70, 4) * 10) / 10, 499.2); // gammel regning ga celle 70 og ville klippe mot 492
  const avail = sheetAvailHeight(560, 52, 16);
  assert.equal(avail, 492);
  const l = sheetLayout({ width: 1100, height: avail }, 40);
  assert.ok(css(l.cell, l.rows) <= avail, `${css(l.cell, l.rows)} vs ${avail}`);
  assert.ok(l.height >= css(l.cell, l.rows) && l.height <= avail && l.fits);
  assert.equal(fitRect({ x: 20, y: 52, width: l.width, height: l.height }, { width: 1400, height: 560 }).clipped, false);
});

// Flervalg i demo-modus (Codex 3de994cc): vinduet viser demo-lista, men lagret liste er tom. Hele valget skal lagres.
async function demoBulk(sel, owned = [], opts = {}) {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit } = await import('../src/wishlistSync.js');
  const { wishPlan } = await import('../src/multiselect.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-bulk-'));
  let store = new Store(dir);
  if (opts.stored) { store.data.wishlist = { genshin: opts.stored }; store.flush(); store = new Store(dir); }
  const view = demo.withDemoLists(store.data, true);
  const state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
  const shownDemo = !!state.wishDemo.genshin;
  const { r, picked } = wishPlan(state.wishlist.genshin, sel, owned, shownDemo);
  const e = wishlistEdit(state, 'genshin', r.ids, picked);
  assert.ok(demo.saveWishlist(store.data, ['genshin'], 'genshin', r.ids, true, e.shownDemo, e.delta));
  store.flush();
  return { stored: new Store(dir).data.wishlist.genshin, r, window: e.state.wishlist.genshin };
}

test('demo bulk wishlist: 50 selected new characters all persist, in selection order, also after restart', async () => {
  const sel = Array.from({ length: 50 }, (_, i) => `c${i}`);
  const out = await demoBulk(sel);
  assert.deepEqual(out.stored, sel);
  assert.deepEqual(out.window, sel);
  assert.equal(out.r.full, false);
});

test('demo bulk wishlist: a selected demo character keeps the selection order and the first target', async () => {
  const out = await demoBulk(['amber', 'mavuika', 'barbara', 'neuvillette']);
  assert.deepEqual(out.stored, ['amber', 'mavuika', 'barbara', 'neuvillette']);
});

test('demo bulk wishlist: an owned demo character is never persisted', async () => {
  const out = await demoBulk(['amber', 'neuvillette', 'barbara'], ['neuvillette']);
  assert.deepEqual(out.stored, ['amber', 'barbara']);
});

test('bulk wishlist: own list keeps its order and the selection is appended; owned and listed are skipped', async () => {
  const out = await demoBulk(['z', 'a', 'owned1', 'b'], ['owned1'], { stored: ['b', 'a0'] });
  assert.deepEqual(out.stored, ['b', 'a0', 'z', 'a']);
});

test('wishlistDelta: picked ids come first in picked order, other new ids after', async () => {
  const { wishlistDelta } = await import('../src/wishlistSync.js');
  assert.deepEqual(wishlistDelta(['d1', 'd2'], ['d1', 'x', 'd2', 'y'], ['y', 'd2', 'x']).add, ['y', 'd2', 'x']);
  assert.deepEqual(wishlistDelta(['a'], ['a', 'n'], []).add, ['n']);
});

test('wishlist: two fast picks in demo before the first reply both reach main (delayed IPC)', async () => {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit, listIsDemo } = await import('../src/wishlistSync.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-two-'));
  const store = new Store(dir);
  const view = demo.withDemoLists(store.data, true);
  let state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
  const sent = [];
  // Som vinduet: bygg valget fra lista og demo-flagget vinduet viser nå, send, og vent ikke på svaret.
  const pick = (id) => {
    const { r, picked } = wishPlan(state.wishlist.genshin, [id], [], listIsDemo(state, 'genshin'));
    const e = wishlistEdit(state, 'genshin', r.ids, picked);
    state = e.state;
    sent.push(e);
  };
  pick('amber');
  pick('kaeya');
  for (const e of sent) demo.saveWishlist(store.data, ['genshin'], 'genshin', state.wishlist.genshin, true, e.shownDemo, e.delta);
  store.flush();
  assert.deepEqual([...new Set(new Store(dir).data.wishlist.genshin)].sort(), ['amber', 'kaeya']);
});

test('selected rows have a style using design tokens', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.kv-row\.picked\s*\{[^}]*var\(--select\)/);
});

test('wishlist cap: demo entries never count, so the window never shows more than is saved (pending reply)', async () => {
  const Store = require('../electron/store.cjs');
  const demo = require('../electron/demo.cjs');
  const { wishlistEdit, wishlistReal } = await import('../src/wishlistSync.js');
  const ids = (n, p = 'n') => Array.from({ length: n }, (_, i) => `${p}${i}`);
  // Som vinduet: bygg valget fra lista og demo-flagget, send uten å vente på svar. Så lagre alt i main i rekkefølge.
  const run = (steps) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-wish-cap-'));
    const store = new Store(dir);
    const view = demo.withDemoLists(store.data, true);
    let state = { wishlist: view.wishlist, wishDemo: demo.wishDemo(store.data, true) };
    const sent = [];
    for (const step of steps) {
      let next;
      if (step.remove) next = { r: { ids: state.wishlist.genshin.filter((x) => x !== step.remove) }, picked: [] };
      else next = wishPlan(state.wishlist.genshin, step.add, [], false, undefined, wishlistReal(state, 'genshin'));
      const e = wishlistEdit(state, 'genshin', next.r.ids, next.picked);
      state = e.state;
      sent.push(e);
    }
    for (const e of sent) demo.saveWishlist(store.data, ['genshin'], 'genshin', null, true, e.shownDemo, e.delta);
    store.flush();
    return { shown: state.wishlist.genshin, saved: new Store(dir).data.wishlist.genshin };
  };
  // Fjern én demo-figur, legg til 50 før svaret: vinduet viser nøyaktig det som lagres.
  let o = run([{ remove: demo.WISHLIST[0] }, { add: ids(50) }]);
  assert.equal(o.saved.length, 50);
  assert.deepEqual(o.shown, o.saved);
  // Nøyaktig på maks (50), og en over (51): aldri mer enn 50 i vinduet, og samme som lagres.
  o = run([{ add: ids(50) }]);
  assert.deepEqual([o.shown.length, o.saved.length], [50, 50]);
  o = run([{ add: ids(51) }]);
  assert.deepEqual([o.shown.length, o.saved.length], [50, 50]);
  assert.deepEqual(o.shown, o.saved);
  // To runder med demo-figur igjen og ventende svar: 30 + 30 gir 50.
  o = run([{ add: ids(30) }, { add: ids(30, 'm') }]);
  assert.deepEqual([o.shown.length, o.saved.length], [50, 50]);
  assert.deepEqual(o.shown, o.saved);
  // Under maks: 49 + demo-figur vises ikke lenger.
  o = run([{ remove: demo.WISHLIST[0] }, { add: ids(49) }]);
  assert.deepEqual(o.shown, o.saved);
  assert.equal(o.saved.length, 49);
});

test('wishPlan with real list: capacity counts only the real list', () => {
  const real = Array.from({ length: 49 }, (_, i) => `r${i}`);
  assert.equal(wishPlan(['demoA', ...real], ['x', 'y'], [], false, 50, real).r.ids.length, 50);
  assert.equal(wishPlan(['demoA', ...real], ['x', 'y'], [], false, 50, real).r.full, true);
  assert.equal(wishPlan(['demoA'], ['x'], [], false, 50, []).r.full, false);
});
